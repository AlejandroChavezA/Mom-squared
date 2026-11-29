import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { FAMILY_KEY, newMember } from '../../family/household.js';
import { analyzeNotice, confirmNotice, emptyNotices } from '../../school/notices.js';
import { toolSnapshot } from '../state.js';
import { applyFamilyRecords, toFamilyRecords } from './family-records.js';
import { createFamilySession } from './family-session.js';
import { createLinkedFamily } from './linked-family.js';

function deviceStorage() {
  const entries = new Map();
  return {
    async getItem(key) { return entries.get(key) ?? null; },
    async setItem(key, value) { entries.set(key, value); },
    async removeItem(key) { entries.delete(key); },
  };
}

function emptyStore() {
  return { family: { version: 2, active: null, members: [] }, shared: {} };
}

// Test transport for one authenticated family. Each installation has its own connection.
function familyServer() {
  const receipts = new Map();
  let current = { revision: null, records: {} };
  return {
    get commits() { return receipts.size; },
    connect() {
      return {
        offline: false,
        loseNextReceipt: false,
        async read() {
          if (this.offline) throw new Error('Sin conexión');
          return structuredClone(current);
        },
        async write(request) {
          if (this.offline) throw new Error('Sin conexión');
          const previous = receipts.get(request.operationId);
          if (previous) {
            assert.deepEqual(request, previous.request, 'Un reintento debe enviar la misma operación');
            return structuredClone(previous.response);
          }
          if (request.baseRevision !== current.revision) {
            throw Object.assign(new Error('La familia cambió'), { code: 'CONFLICT' });
          }
          current = { revision: String(receipts.size + 1), records: structuredClone(request.records) };
          receipts.set(request.operationId, { request: structuredClone(request), response: current });
          if (this.loseNextReceipt) {
            this.loseNextReceipt = false;
            throw new Error('Acuse perdido');
          }
          return structuredClone(current);
        },
      };
    },
  };
}

async function openSession(storage, remote, familyId = 'familia-1') {
  const session = createFamilySession({ storage, familyId, remote, makeId: randomUUID });
  await session.open();
  return session;
}

async function openLinkedDevice(t, server) {
  let view;
  const client = createLinkedFamily({
    storage: deviceStorage(), familyId: 'familia-1', remote: server.connect(),
    makeId: randomUUID, onChange: (next) => { view = next; },
  });
  t.after(() => client.close());
  await client.open();
  await client.sync();
  return { client, view: () => view };
}

function confirmSchoolMessage(store, text) {
  const children = store.family.members.map(({ id, profile }) => ({ id, name: profile.childName }));
  const member = store.family.members.find(({ id }) => id === 'leo-1');
  const notices = member.growth.schoolNotices ?? emptyNotices();
  const draft = analyzeNotice({
    text, child: children.find(({ id }) => id === member.id), children, receivedOn: '2026-11-28',
  });
  const result = confirmNotice(notices, draft, {
    confirmedFor: member.id,
    replaceVersion: notices.actions[0]?.documentId,
    makeId: randomUUID,
  });
  assert.equal(result.status, 'saved');
  member.growth.schoolNotices = result.state;
  return result.action;
}

test('un aviso corregido sin red llega al otro dispositivo una sola vez y sigue en la familia correcta', async () => {
  const server = familyServer();
  const connectionA = server.connect();
  const connectionB = server.connect();
  const diskA = deviceStorage();
  const diskB = deviceStorage();
  const first = await openSession(diskA, connectionA);
  let second = await openSession(diskB, connectionB);
  await first.sync();
  const local = emptyStore();
  const leo = newMember('leo-1', 'Leo', '2019-01-08', {});
  const mara = newMember('mara-2', 'Mara', '2018-04-09', {});
  mara.tasks['imss-alta'] = 'done';
  local.family = { version: 2, active: leo.id, members: [leo, mara] };
  const original = confirmSchoolMessage(local, 'Mañana la salida de Leo será por la puerta A.');
  await first.replaceLocal(toFamilyRecords(local));
  await first.sync();
  assert.deepEqual(second.snapshot().records, {}, 'Los dispositivos no comparten disco');

  const downloaded = applyFamilyRecords(emptyStore(), (await second.sync()).records);
  assert.equal(downloaded.family.members.length, 2);
  const received = downloaded.family.members.find(({ id }) => id === leo.id);
  assert.equal(received.growth.schoolNotices.actions[0].gate, 'A');
  const siblingBefore = toFamilyRecords(downloaded)[mara.id];
  connectionB.offline = true;
  const correction = confirmSchoolMessage(downloaded, 'Corrección: mañana la salida de Leo cambia de la puerta A a la B.');
  assert.equal(correction.id, original.id);
  await second.replaceLocal(toFamilyRecords(downloaded));
  await assert.rejects(second.sync(), /Sin conexión/);
  second = await openSession(diskB, connectionB);
  assert.equal(second.snapshot().status, 'pending');

  connectionB.offline = false;
  connectionB.loseNextReceipt = true;
  await assert.rejects(second.sync(), /Acuse perdido/);
  second = await openSession(diskB, connectionB);
  assert.equal((await second.sync()).status, 'saved');
  const synced = await first.sync();
  assert.equal(server.commits, 2, 'Altas y corrección; el reintento no creó una tercera revisión');
  assert.deepEqual(synced.records[mara.id], siblingBefore);
  const restored = applyFamilyRecords(emptyStore(), synced.records);
  const notices = restored.family.members.find(({ id }) => id === leo.id).growth.schoolNotices;
  assert.deepEqual(notices.actions.map(({ id, gate }) => ({ id, gate })), [{ id: original.id, gate: 'B' }]);
  assert.equal(notices.documents.length, 2);

  const otherAccount = await openSession(diskB, familyServer().connect(), 'familia-2');
  assert.deepEqual(otherAccount.snapshot().records, {});
  assert.deepEqual((await otherAccount.sync()).records, {});
  assert.deepEqual((await openSession(diskB, connectionB)).snapshot().records, synced.records);
});

test('una herramienta abierta conserva los cambios que otro dispositivo guardó para el hermano', async (t) => {
  const server = familyServer();
  const local = emptyStore();
  local.family.members = [
    newMember('leo-1', 'Leo', '2019-01-08', {}),
    newMember('mara-2', 'Mara', '2018-04-09', {}),
  ];
  local.family.active = 'leo-1';
  await server.connect().write({ baseRevision: null, operationId: randomUUID(), records: toFamilyRecords(local) });

  const first = await openLinkedDevice(t, server);
  const second = await openLinkedDevice(t, server);
  const previousStore = structuredClone(first.view().store);
  const frameFamily = JSON.parse(toolSnapshot(previousStore)[FAMILY_KEY]);
  await second.client.update((store) => {
    const next = structuredClone(store);
    next.family.members.find(({ id }) => id === 'mara-2').profile.stageOverride = 'primaria';
    return next;
  });
  await second.client.sync();
  await first.client.sync();
  assert.equal(first.view().records['mara-2'].profile.stageOverride, 'primaria');

  // The iframe sends all profiles, even though its user edited only Leo.
  frameFamily.members.find(({ id }) => id === 'leo-1').profile.childName = 'Leonardo';
  await first.client.receiveTool(FAMILY_KEY, JSON.stringify(frameFamily), previousStore);
  await first.client.sync();
  await second.client.sync();
  const { records, status } = second.view();
  assert.equal(status, 'saved');
  assert.equal(records['leo-1'].profile.childName, 'Leonardo');
  assert.equal(records['mara-2'].profile.stageOverride, 'primaria');
});

test('las eliminaciones del reinicio de ejemplo conservan la familia vinculada y sus avisos en ambos dispositivos', async t => {
  const server = familyServer();
  const family = emptyStore();
  family.family.members.push(newMember('leo-1', 'Leo', '2019-01-08', {}), newMember('mara-2', 'Mara', '2018-04-09', {}));
  family.family.active = 'leo-1';
  confirmSchoolMessage(family, 'Mañana la salida de Leo será por la puerta A.');
  family.family.members[1].tasks['imss-alta'] = 'done';
  const records = toFamilyRecords(family);
  await server.connect().write({ baseRevision: null, operationId: randomUUID(), records });
  const first = await openLinkedDevice(t, server);
  const second = await openLinkedDevice(t, server);
  await first.client.update(store => {
    const next = structuredClone(store);
    next.family.members[0].growth.memories = [{ date: '2026-11-28', note: 'Jugó con su hermana' }];
    return next;
  });

  const before = first.view().store;
  for (const key of ['mom2-extras-v1', 'mom2-encaje-v1', 'mom2-school-v1:leo-1', 'mom2-school-v1:mara-2', 'mom2-demo-v1', FAMILY_KEY]) {
    await first.client.receiveTool(key, null, before);
  }
  await first.client.sync();
  await second.client.sync();
  assert.equal(server.commits, 1);
  assert.deepEqual(first.view().records, records);
  assert.deepEqual(second.view().records, records);
  assert.deepEqual(first.view().store.family.members[0].growth.memories, before.family.members[0].growth.memories);

  // El botón «Eliminar este perfil» sí guarda una selección explícita de miembros.
  const remaining = { ...before.family, members: before.family.members.filter(member => member.id === 'mara-2'), active: 'mara-2' };
  await first.client.receiveTool(FAMILY_KEY, JSON.stringify(remaining), before);
  await first.client.sync();
  await second.client.sync();
  assert.deepEqual(second.view().records, { 'mara-2': records['mara-2'] });
});
