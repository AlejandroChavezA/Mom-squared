import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { newMember } from '../../family/household.js';
import { analyzeNotice, confirmNotice, emptyNotices } from '../../school/notices.js';
import { connectFamily, readFamily, writeFamily } from '../../convex/familyStore.js';
import { applyFamilyRecords, toFamilyRecords } from './family-records.js';
import { createFamilySession } from './family-session.js';

// Imita la parte de ctx.db que usa convex/familyStore.js. Los índices filtran por prefijo de campos.
function memoryDb() {
  const tables = new Map();
  const rows = (table) => tables.get(table) ?? tables.set(table, new Map()).get(table);
  let next = 0;
  const copy = (value) => structuredClone(value);
  return {
    tables,
    async insert(table, doc) {
      const _id = table + ':' + ++next;
      rows(table).set(_id, { ...copy(doc), _id, _table: table });
      return _id;
    },
    async get(id) {
      for (const map of tables.values()) if (map.has(id)) return copy(map.get(id));
      return null;
    },
    async patch(id, fields) {
      for (const map of tables.values()) if (map.has(id)) map.set(id, { ...map.get(id), ...copy(fields) });
    },
    async delete(id) {
      for (const map of tables.values()) map.delete(id);
    },
    query(table) {
      return {
        withIndex(_name, build) {
          const filters = [];
          const q = { eq: (field, value) => (filters.push([field, value]), q) };
          build(q);
          const found = () =>
            [...rows(table).values()].filter((row) => filters.every(([f, v]) => row[f] === v)).map(copy);
          return {
            collect: async () => found(),
            first: async () => found()[0] ?? null,
            unique: async () => {
              const list = found();
              if (list.length > 1) throw new Error('unique() con más de un resultado');
              return list[0] ?? null;
            },
          };
        },
      };
    },
  };
}

// El adaptador que usa Expo, apuntando a la base en memoria en lugar de Convex.
function remoteFor(db, userId, familyId) {
  return {
    offline: false,
    loseNextReceipt: false,
    async read() {
      if (this.offline) throw new Error('Sin conexión');
      return readFamily(db, userId, familyId);
    },
    async write(op) {
      if (this.offline) throw new Error('Sin conexión');
      const reply = await writeFamily(db, userId, familyId, structuredClone(op));
      if (reply.conflict) throw Object.assign(new Error('La familia cambió'), { code: 'CONFLICT' });
      if (this.loseNextReceipt) {
        this.loseNextReceipt = false;
        throw new Error('Acuse perdido');
      }
      return reply;
    },
  };
}

function deviceStorage() {
  const entries = new Map();
  return {
    async getItem(key) {
      return entries.get(key) ?? null;
    },
    async setItem(key, value) {
      entries.set(key, value);
    },
  };
}

const emptyStore = () => ({ family: { version: 2, active: null, members: [] }, shared: {} });

function addNotice(store, childId, text) {
  const children = store.family.members.map(({ id, profile }) => ({ id, name: profile.childName }));
  const member = store.family.members.find(({ id }) => id === childId);
  const notices = member.growth.schoolNotices ?? emptyNotices();
  const draft = analyzeNotice({ text, child: children.find(({ id }) => id === childId), children, receivedOn: '2026-11-28' });
  const result = confirmNotice(notices, draft, {
    confirmedFor: childId,
    replaceVersion: notices.actions[0]?.documentId,
    makeId: randomUUID,
  });
  assert.equal(result.status, 'saved');
  member.growth.schoolNotices = result.state;
  return result.action;
}

function twoChildren() {
  const store = emptyStore();
  const leo = newMember('leo-1', 'Leo', '2019-01-08', {});
  const mara = newMember('mara-2', 'Mara', '2018-04-09', {});
  mara.tasks['imss-alta'] = 'done';
  store.family = { version: 2, active: leo.id, members: [leo, mara] };
  return store;
}

test('dos dispositivos de la misma cuenta comparten avisos sin mezclar hermanos', async () => {
  const db = memoryDb();
  const familyId = await connectFamily(db, 'clerk|mama');
  assert.equal(await connectFamily(db, 'clerk|mama'), familyId, 'La misma cuenta abre la misma familia');

  const remoteA = remoteFor(db, 'clerk|mama', familyId);
  const remoteB = remoteFor(db, 'clerk|mama', familyId);
  const first = createFamilySession({ storage: deviceStorage(), familyId, remote: remoteA, makeId: randomUUID });
  const diskB = deviceStorage();
  let second = createFamilySession({ storage: diskB, familyId, remote: remoteB, makeId: randomUUID });
  await first.open();
  await second.open();

  const local = twoChildren();
  const original = addNotice(local, 'leo-1', 'Mañana la salida de Leo será por la puerta A.');
  await first.replaceLocal(toFamilyRecords(local));
  assert.equal((await first.sync()).status, 'saved');

  // Las filas quedan separadas por tabla y ligadas a la familia y al hijo.
  assert.equal(db.tables.get('children').size, 2);
  const [notice] = db.tables.get('notices').values();
  const [pending] = db.tables.get('pendings').values();
  assert.equal(notice.childKey, 'leo-1');
  assert.equal(pending.pendingId, original.id);
  assert.equal(pending.familyId, familyId);

  const downloaded = applyFamilyRecords(emptyStore(), (await second.sync()).records);
  assert.equal(downloaded.family.members.find(({ id }) => id === 'leo-1').growth.schoolNotices.actions[0].gate, 'A');
  const siblingBefore = toFamilyRecords(downloaded)['mara-2'];

  // Corrección sin red, y luego una respuesta perdida: el reintento no duplica nada.
  remoteB.offline = true;
  const correction = addNotice(downloaded, 'leo-1', 'Corrección: mañana la salida de Leo cambia de la puerta A a la B.');
  assert.equal(correction.id, original.id);
  await second.replaceLocal(toFamilyRecords(downloaded));
  await assert.rejects(second.sync(), /Sin conexión/);
  second = createFamilySession({ storage: diskB, familyId, remote: remoteB, makeId: randomUUID });
  assert.equal((await second.open()).status, 'pending');
  remoteB.offline = false;
  remoteB.loseNextReceipt = true;
  await assert.rejects(second.sync(), /Acuse perdido/);
  assert.equal((await second.sync()).status, 'saved');

  const back = await first.sync();
  const leo = back.records['leo-1'].schoolNotices;
  assert.equal(leo.actions.length, 1);
  assert.equal(leo.actions[0].gate, 'B');
  assert.deepEqual(back.records['mara-2'], siblingBefore, 'La hermana conserva sus datos');
  assert.equal(db.tables.get('pendings').size, 1, 'La corrección no duplica el pendiente');
  assert.equal((await readFamily(db, 'clerk|mama', familyId)).revision, '2');
});

test('una familia no puede leer ni modificar otra aunque conozca su identificador', async () => {
  const db = memoryDb();
  const familyA = await connectFamily(db, 'clerk|ana');
  const familyB = await connectFamily(db, 'clerk|bea');
  assert.notEqual(familyA, familyB);

  const records = toFamilyRecords(twoChildren());
  await writeFamily(db, 'clerk|ana', familyA, { baseRevision: null, operationId: 'op-a1', records });

  await assert.rejects(readFamily(db, 'clerk|bea', familyA), /No tienes acceso/);
  await assert.rejects(
    writeFamily(db, 'clerk|bea', familyA, { baseRevision: '1', operationId: 'op-b1', records: {} }),
    /No tienes acceso/
  );
  await assert.rejects(readFamily(db, null, familyA), /Inicia sesión/);

  // Bea usa los mismos identificadores de hijo en su familia: las filas de Ana no cambian.
  const mine = toFamilyRecords(twoChildren());
  mine['leo-1'].profile.childName = 'Leonor';
  await writeFamily(db, 'clerk|bea', familyB, { baseRevision: null, operationId: 'op-b2', records: mine });
  assert.equal((await readFamily(db, 'clerk|ana', familyA)).records['leo-1'].profile.childName, 'Leo');
  assert.equal((await readFamily(db, 'clerk|bea', familyB)).records['leo-1'].profile.childName, 'Leonor');
});

test('distingue un reintento de una modificación más reciente', async () => {
  const db = memoryDb();
  const familyId = await connectFamily(db, 'clerk|ana');
  const records = toFamilyRecords(twoChildren());
  const op = { baseRevision: null, operationId: 'op-1', records };
  const ack = await writeFamily(db, 'clerk|ana', familyId, op);
  assert.equal(ack.revision, '1');

  // Otra edición avanza la familia.
  const newer = structuredClone(records);
  newer['mara-2'].tasks['imss-alta'] = 'snoozed';
  await writeFamily(db, 'clerk|ana', familyId, { baseRevision: '1', operationId: 'op-2', records: newer });

  // El reintento de op-1 recibe su acuse original, no la revisión 2.
  assert.deepEqual(await writeFamily(db, 'clerk|ana', familyId, op), ack);
  // Una operación nueva sobre una revisión vieja es un conflicto.
  assert.deepEqual(
    await writeFamily(db, 'clerk|ana', familyId, { baseRevision: '1', operationId: 'op-3', records }),
    { conflict: true }
  );
  // Reusar un operationId con otros datos se rechaza.
  await assert.rejects(
    writeFamily(db, 'clerk|ana', familyId, { ...op, records: newer }),
    /ya se usó con otros datos/
  );
  // Datos que no cumplen el modelo familiar se rechazan.
  await assert.rejects(
    writeFamily(db, 'clerk|ana', familyId, { baseRevision: '2', operationId: 'op-4', records: { 'x-1': { profile: {} } } }),
    /no son válidos/
  );
});
