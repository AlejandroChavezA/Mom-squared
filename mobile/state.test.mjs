import test from 'node:test';
import assert from 'node:assert/strict';
import { initialStore, toolSnapshot, applyToolChange, restoreStore } from './state.js';
import { FAMILY_KEY, LEGACY_KEY, newMember } from '../family/household.js';
test('perfil, etapa, recuerdos y aviso escolar viajan con el mismo menor entre Expo y las herramientas', () => {
  const store = initialStore(),
    leo = store.family.members[0];
  leo.growth.memories = [{ note: 'Rió', date: '2026-11-01' }];
  const school = {
    version: 1,
    documents: [],
    actions: [{ id: 'test', childId: 'first', date: '2026-11-20', instruction: 'Recoger su mochila.' }],
  };
  const sibling = newMember('second', 'Mara', '2018-01-16', leo.profile);
  sibling.profile.stageOverride = 'primaria';
  store.family.members.push(sibling);
  const snapshot = toolSnapshot(store);
  const extras = JSON.parse(snapshot['mom2-extras-v1']);
  assert.equal(extras.children.first.memories[0].note, 'Rió');
  extras.children.first.memories.push({ note: 'Jugó', date: '2026-11-02' });
  let changed = applyToolChange(store, 'mom2-extras-v1', JSON.stringify(extras));
  changed = applyToolChange(changed, 'mom2-school-v1:first', JSON.stringify(school));
  changed = applyToolChange(changed, FAMILY_KEY, snapshot[FAMILY_KEY]);
  changed = restoreStore(JSON.stringify(changed));
  assert.equal(changed.family.members[0].growth.memories.length, 2);
  assert.equal(changed.family.members[1].growth.memories, undefined);
  assert.equal(changed.family.members[1].profile.stageOverride, 'primaria');
  assert.deepEqual(changed.family.members[0].growth.schoolNotices, school);
  assert.deepEqual(applyToolChange(changed, 'unrelated', 'x'), changed);
});

test('solo un almacén vacío abre la familia inicial; los datos ilegibles y los de otra versión se conservan', () => {
  const store = initialStore();
  const classic = {
    [FAMILY_KEY]: JSON.stringify(store.family),
    getItem(key) { return this[key] ?? null; },
  };
  assert.deepEqual(restoreStore(null), store);
  assert.deepEqual(restoreStore(null, classic), store);
  for (const raw of ['', '{', 'null', '{}', '{"family":{"version":3}}']) {
    assert.throws(() => restoreStore(raw, classic));
  }
  const sibling = newMember('second', 'Mara', '2018-01-16', store.family.members[0].profile);
  store.family.members.push(sibling);
  const valid = JSON.stringify(store);
  assert.deepEqual(restoreStore(valid), store);
  sibling.growth.memories = {};
  assert.throws(() => restoreStore(JSON.stringify(store)));
  assert.throws(() => restoreStore(null, { getItem() { throw new Error('Lectura bloqueada'); } }));
});

test('restablecer el ejemplo desde las herramientas locales vuelve al perfil inicial', () => {
  const store = initialStore();
  store.family.members[0].profile.childName = 'Otro nombre';
  store.family.members.push(newMember('second', 'Mara', '2018-01-16', store.family.members[0].profile));
  assert.deepEqual(applyToolChange(store, FAMILY_KEY, null), initialStore());
});

test('se conserva la migración web de un perfil anterior y sus recuerdos', () => {
  const store = initialStore(), legacy = store.family.members[0];
  legacy.profile.childName = 'Lía';
  const memories = [{ date: '20/11/2026', note: 'Sonrió' }];
  const local = {
    [LEGACY_KEY]: JSON.stringify(legacy),
    'mom2-extras-v1': JSON.stringify({ children: { first: { memories } } }),
    getItem(key) { return this[key] ?? null; },
  };
  const loaded = restoreStore(null, local);
  assert.equal(loaded.family.members[0].profile.childName, 'Lía');
  assert.deepEqual(loaded.family.members[0].growth.memories, memories);
});

test('un cambio ilegible en herramientas conserva los recuerdos, avisos y perfiles vigentes', () => {
  const store = initialStore();
  const member = store.family.members[0];
  member.growth.memories = [{ date: '2026-11-20', note: 'Dijo sí' }];
  member.growth.schoolNotices = { version: 1, documents: [], actions: [] };
  const extrasKey = 'mom2-extras-v1', schoolKey = 'mom2-school-v1:first';
  for (const [key, raw] of [
    [extrasKey, '{'], [extrasKey, '42'], [extrasKey, '{"children":{"first":{"memories":{}}}}'],
    [extrasKey, '{}'], [extrasKey, '{"version":900}'], [extrasKey, '{"children":null}'],
    [schoolKey, '{'], [schoolKey, '{"version":1,"documents":{},"actions":[]}'],
    [schoolKey, '{"version":1,"documents":[],"actions":[null]}'],
    [FAMILY_KEY, '{"version":2,"members":[{}]}'],
  ]) assert.equal(applyToolChange(store, key, raw), store);
  assert.equal(applyToolChange(store, schoolKey, null).family.members[0].growth.schoolNotices, null);
  assert.equal(applyToolChange(store, extrasKey, null).family.members[0].growth.memories, undefined);
});
