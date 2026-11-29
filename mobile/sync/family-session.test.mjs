import test from 'node:test';
import assert from 'node:assert/strict';
import { createFamilySession } from './family-session.js';

function device() {
  const disk = new Map();
  return {
    disk,
    getItem: async key => disk.get(key) ?? null,
    setItem: async (key, data) => { disk.set(key, data); },
  };
}

function server() {
  let head = { revision: null, records: {} };
  const receipts = new Map();
  return {
    read: async () => structuredClone(head),
    write: async op => {
      if (receipts.has(op.operationId)) return receipts.get(op.operationId);
      if (op.baseRevision !== head.revision) throw Object.assign(new Error('Revision changed'), { code: 'CONFLICT' });
      head = { revision: String(receipts.size + 1), records: structuredClone(op.records) };
      receipts.set(op.operationId, head);
      return structuredClone(head);
    },
  };
}

let sequence = 0;
function client(storage, remote, familyId = 'familia') {
  return createFamilySession({ storage, familyId, remote, makeId: () => 'op-' + ++sequence });
}

function pause() {
  let go;
  const promise = new Promise(resolve => { go = resolve; });
  return { promise, go };
}

test('conserva una operación hasta recibir un acuse válido, incluso al reiniciar', async () => {
  const disk = device(), api = server();
  const writes = [];
  const remote = {
    read: api.read,
    async write(op) {
      // The request must already be replayable if the process is killed here.
      assert.deepEqual(JSON.parse([...disk.disk.values()][0]).pending, op);
      writes.push(op);
      const reply = await api.write(op);
      if (writes.length === 1) throw Error('Sin conexión después de guardar');
      return reply;
    },
  };
  const records = { primero: { name: 'Leo' } };
  const a = client(disk, remote);
  assert.equal((await a.open()).initialized, false);
  await a.replaceLocal(records);
  await assert.rejects(a.sync(), /Sin conexión/);
  assert.equal(a.snapshot().status, 'pending');
  a.close();
  const restarted = client(disk, remote);
  assert.deepEqual((await restarted.open()).records, records);
  assert.equal((await restarted.sync()).status, 'saved');
  assert.deepEqual(writes[0], writes[1]);
  assert.equal((await api.read()).revision, '1');
});

test('acepta ediciones durante la subida y sincroniza la versión más reciente', async () => {
  const api = server(), arrived = pause(), resume = pause();
  const sent = [];
  const remote = {
    read: api.read,
    async write(op) {
      sent.push(op);
      if (sent.length === 1) { arrived.go(); await resume.promise; }
      return api.write(op);
    },
  };
  const session = client(device(), remote);
  await session.open();
  await session.replaceLocal({ primero: { task: 'Mirar el aviso' } });
  const syncing = session.sync();
  assert.equal(session.sync(), syncing);
  await arrived.promise;
  await session.replaceLocal({ primero: { task: 'Revisar la corrección' } });
  resume.go();
  assert.equal((await syncing).status, 'saved');
  assert.deepEqual((await api.read()).records, { primero: { task: 'Revisar la corrección' } });
  assert.equal(sent.length, 2);
  assert.notEqual(sent[0].operationId, sent[1].operationId);
});

test('resuelve colisiones por menor y conserva los cambios independientes', async () => {
  for (const choice of ['local', 'remote']) {
    const api = server(), disk = device(), a = client(disk, api);
    await a.open();
    await a.replaceLocal({ leo: { gate: 'A' }, mara: { stage: 'Primaria' } });
    await a.sync();
    await a.replaceLocal({ leo: { gate: 'B' }, mara: { stage: 'Secundaria' } });
    await api.write({ baseRevision: '1', operationId: 'desde-otra-instalacion',
      records: { leo: { gate: 'C' }, mara: { stage: 'Primaria' }, jos: { stage: 'Kínder' } } });
    const collision = await a.sync();
    assert.equal(collision.status, 'conflict');
    assert.deepEqual(collision.conflicts, ['leo']);
    assert.deepEqual(collision.remoteConflicts.leo, { gate: 'C' });
    assert.equal(collision.records.leo.gate, 'B');
    a.close();
    const reopened = client(disk, api);
    assert.deepEqual(await reopened.open(), collision);
    const resolved = await reopened.resolve(choice);
    assert.equal(resolved.status, 'pending');
    const result = await reopened.sync();
    assert.deepEqual(result.records, {
      leo: { gate: choice === 'local' ? 'B' : 'C' }, mara: { stage: 'Secundaria' }, jos: { stage: 'Kínder' },
    });
    assert.deepEqual((await api.read()).records, result.records);
  }
});

test('un documento inválido, una escritura local fallida o un acuse incompleto conservan el trabajo', async () => {
  const disk = device(), api = server();
  const session = client(disk, { read: api.read, write: async () => ({ revision: 'r1', records: {} }) });
  await session.open();
  const records = { leo: { name: 'Leo' } };
  await session.replaceLocal(records);
  await assert.rejects(session.sync(), /no confirmó/);
  assert.deepEqual(session.snapshot().records, records);
  assert.equal(session.snapshot().status, 'pending');
  const saved = [...disk.disk.values()][0];
  disk.setItem = async () => { throw Error('Disco lleno'); };
  await assert.rejects(session.replaceLocal({}), /Disco lleno/);
  assert.equal([...disk.disk.values()][0], saved);
  assert.deepEqual(session.snapshot().records, records);
  const broken = client(device(), { read: async () => ({ revision: null, records }) });
  await broken.open();
  await broken.replaceLocal(records);
  await assert.rejects(broken.sync(), /revisión/);
  assert.deepEqual(broken.snapshot().records, records);
  const key = [...disk.disk.keys()][0];
  disk.disk.set(key, '{');
  await assert.rejects(client(disk, api).open());
  assert.equal(disk.disk.get(key), '{');
});

test('salir impide que una lectura tardía sobrescriba la copia de la familia', async () => {
  const disk = device(), api = server(), entered = pause(), resume = pause();
  const a = client(disk, {
    async read() { entered.go(); await resume.promise; return { revision: 'r', records: { leo: { stage: 'Primaria' } } }; },
    write: api.write,
  });
  await a.open();
  const loading = a.sync();
  await entered.promise;
  a.close();
  const b = client(disk, api, 'segunda-familia');
  await b.open();
  await b.replaceLocal({ sol: { stage: 'Kínder' } });
  resume.go();
  await assert.rejects(loading, /cerrada/);
  const newA = client(disk, api);
  assert.deepEqual((await newA.open()).records, {});
  assert.deepEqual(b.snapshot().records, { sol: { stage: 'Kínder' } });
});

test('una edición basada en una vista anterior no borra al hermano recién descargado', async () => {
  const api = server(), session = client(device(), api);
  await session.open();
  const prior = { leo: { stage: 'Primaria' } };
  await session.replaceLocal(prior);
  await session.sync();
  await api.write({ baseRevision: '1', operationId: 'hermano', records: { ...prior, mara: { stage: 'Kínder' } } });
  await session.sync();
  const result = await session.replaceLocal({ leo: { stage: 'Secundaria' } }, prior);
  assert.deepEqual(result.records, { leo: { stage: 'Secundaria' }, mara: { stage: 'Kínder' } });
  assert.equal(result.status, 'pending');
});

test('si cambia la revisión justo antes de escribir, combina hermanos y vuelve a enviar', async () => {
  const api = server(), attempts = [];
  const initial = { leo: { gate: 'A' }, mara: { stage: 'Primaria' } };
  await api.write({ baseRevision: null, operationId: 'seed', records: initial });
  const remote = {
    read: api.read,
    async write(op) {
      attempts.push(op);
      if (attempts.length === 1) await api.write({
        baseRevision: '1', operationId: 'sibling', records: { ...initial, mara: { stage: 'Secundaria' } },
      });
      return api.write(op);
    },
  };
  const session = client(device(), remote);
  await session.open();
  await session.sync();
  await session.replaceLocal({ ...initial, leo: { gate: 'B' } });
  const result = await session.sync();
  assert.equal(result.status, 'saved');
  assert.deepEqual(result.records, { leo: { gate: 'B' }, mara: { stage: 'Secundaria' } });
  assert.notEqual(attempts[0].operationId, attempts[1].operationId);
  assert.equal(attempts[1].baseRevision, '2');
});
