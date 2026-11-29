import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MOBILE_KEY, initialStore } from '../state.js';
import { newMember } from '../../family/household.js';
import { createLinkedFamily } from './linked-family.js';

function localStorage(guest) {
  const data = new Map(guest ? [[MOBILE_KEY, JSON.stringify(guest)]] : []);
  return {
    getItem: async key => data.get(key) ?? null,
    setItem: async (key, value) => { data.set(key, value); },
  };
}
function familyRemote() {
  let head = { revision: null, records: {} };
  return {
    online: true,
    writes: 0,
    async read() {
      if (!this.online) throw Error('Sin conexión');
      return structuredClone(head);
    },
    async write(op) {
      assert.equal(op.baseRevision, head.revision);
      head = { revision: String(++this.writes), records: structuredClone(op.records) };
      return structuredClone(head);
    },
  };
}
async function open(t, storage, familyId, remote) {
  let last;
  const service = createLinkedFamily({ storage, familyId, remote, makeId: randomUUID, onChange: view => { last = view; } });
  t.after(() => service.close());
  await service.open();
  return { service, view: () => last };
}
function editedGuest() {
  const guest = initialStore();
  const first = guest.family.members[0];
  first.profile.childName = 'Lucía';
  guest.family.members.push(newMember('hermano', 'Bruno', '2020-11-01', first.profile));
  return guest;
}

test('la familia sincronizada empieza vacía al visitar el ejemplo intacto o al declinar la importación', async t => {
  for (const guest of [initialStore(), editedGuest()]) {
    const disk = localStorage(guest), api = familyRemote();
    const { service, view } = await open(t, disk, 'familia', api);
    assert.equal(view().canImport, guest.family.members.length === 2);
    await service.sync();
    assert.equal(view().initialized, true);
    assert.deepEqual(view().store.family.members, []);
    assert.deepEqual((await api.read()).records, {});
    assert.equal(api.writes, 0);
    assert.deepEqual(JSON.parse(await disk.getItem(MOBILE_KEY)), guest);
  }
});

test('sólo la cuenta autorizada incorpora los perfiles locales y un cierre entre escrituras no los duplica', async t => {
  const guest = editedGuest();
  const disk = localStorage(guest), api = familyRemote();
  const write = disk.setItem;
  let failOnce = true;
  disk.setItem = async (key, value) => {
    if (failOnce && JSON.parse(value)?.done === true) {
      failOnce = false;
      throw Error('Cierre antes de confirmar la importación');
    }
    return write(key, value);
  };
  let current = await open(t, disk, 'familia-a', api);
  await current.service.importDevice();
  assert.ok(current.view().error);
  const childIds = Object.keys(current.view().records);
  assert.equal(childIds.length, 2);
  assert.ok(childIds.includes('hermano') && !childIds.includes('first'));
  current.service.close();

  const other = await open(t, disk, 'familia-b', familyRemote());
  assert.equal(other.view().canImport, false);
  await other.service.importDevice();
  await other.service.sync();
  assert.deepEqual(other.view().records, {});
  other.service.close();

  current = await open(t, disk, 'familia-a', api);
  assert.equal(current.view().canImport, true);
  await current.service.importDevice();
  await current.service.importDevice();
  await current.service.sync();
  assert.deepEqual(Object.keys(current.view().records), childIds);
  assert.equal(current.view().canImport, false);
  assert.equal(current.view().status, 'saved');
  assert.equal(api.writes, 1);
  assert.deepEqual(Object.keys((await api.read()).records), childIds);
  assert.deepEqual(JSON.parse(await disk.getItem(MOBILE_KEY)), guest);
});

test('queda visible el cambio pendiente tras salir sin red y sólo lo recupera la misma cuenta', async t => {
  const guest = editedGuest(), disk = localStorage(guest), api = familyRemote();
  const first = await open(t, disk, 'familia-a', api);
  await first.service.importDevice();
  await first.service.sync();
  api.online = false;
  await first.service.update(store => ({
    ...store, family: { ...store.family, members: store.family.members.map(m => m.id !== 'hermano' ? m :
      { ...m, tasks: { ...m.tasks, 'imss-alta': 'done' }, openQuestion: 'Texto privado de la familia A' }) },
  }));
  await first.service.sync();
  assert.equal(first.view().status, 'pending');
  assert.ok(first.view().error);
  first.service.close();
  const other = await open(t, disk, 'familia-b', familyRemote());
  assert.equal(other.view().canImport, false);
  assert.deepEqual(other.view().store.family.members, []);
  assert.deepEqual(other.view().store.shared, {});
  const again = await open(t, disk, 'familia-a', api);
  assert.equal(again.view().status, 'pending');
  assert.equal(again.view().store.family.members.find(m => m.id === 'hermano').openQuestion, 'Texto privado de la familia A');
  api.online = true;
  await again.service.sync();
  assert.equal(again.view().status, 'saved');
  assert.equal((await api.read()).records.hermano.tasks['imss-alta'], 'done');
  assert.equal((await api.read()).records.hermano.openQuestion, undefined);
});

test('una copia de invitada ilegible no bloquea el acceso a una cuenta válida', async t => {
  const guest = editedGuest();
  guest.family.members[0].growth.schoolNotices = { version: 1, actions: [{}], documents: [] };
  const disk = localStorage(guest), api = familyRemote();
  const { service, view } = await open(t, disk, 'familia', api);
  await service.sync();
  assert.equal(view().initialized, true);
  assert.equal(view().canImport, false);
  assert.deepEqual(view().records, {});
  assert.deepEqual(JSON.parse(await disk.getItem(MOBILE_KEY)), guest);
});

test('una importación interrumpida por cierre de sesión no reclama los datos de la siguiente cuenta', async t => {
  const disk = localStorage(editedGuest());
  const a = await open(t, disk, 'cuenta-a', familyRemote());
  const read = disk.getItem;
  let release, entered;
  const blocked = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  let pauseNextRead = true;
  disk.getItem = async key => {
    if (key === MOBILE_KEY && pauseNextRead) {
      pauseNextRead = false;
      entered();
      await blocked;
    }
    return read(key);
  };
  const interrupted = a.service.importDevice();
  await started;
  a.service.close();
  const b = await open(t, disk, 'cuenta-b', familyRemote());
  await b.service.importDevice();
  assert.equal(b.view().canImport, false);
  release();
  await interrupted;
  const nextA = await open(t, disk, 'cuenta-a', familyRemote());
  assert.equal(nextA.view().canImport, false);
  await nextA.service.importDevice();
  assert.deepEqual(nextA.view().records, {});
});

test('incorporar un hijo con el mismo identificador permite revisar ambas versiones', async t => {
  const guest = editedGuest();
  guest.family.members = guest.family.members.filter(child => child.id === 'hermano');
  guest.family.active = 'hermano';
  const api = familyRemote();
  const { service: original } = await open(t, localStorage(guest), 'familia', api);
  await original.importDevice();
  await original.sync();
  original.close();

  const disk = localStorage(guest);
  guest.family.members[0].profile.childName = 'Bruno Andrés';
  await disk.setItem(MOBILE_KEY, JSON.stringify(guest));
  const { service, view } = await open(t, disk, 'familia', api);
  await service.sync();
  await service.importDevice();
  assert.equal(view().status, 'conflict');
  assert.deepEqual(view().conflicts, ['hermano']);
  assert.equal(view().records.hermano.profile.childName, 'Bruno Andrés');
  assert.equal(view().remoteConflicts.hermano.profile.childName, 'Bruno');
  await service.resolve('local');
  await service.sync();
  const saved = await api.read();
  assert.deepEqual(Object.keys(saved.records), ['hermano']);
  assert.equal(saved.records.hermano.profile.childName, 'Bruno Andrés');
});
