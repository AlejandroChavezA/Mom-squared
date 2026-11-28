import test from 'node:test';
import assert from 'node:assert/strict';
import { initialStore, toolSnapshot, applyToolChange, restoreStore } from './state.js';
import { FAMILY_KEY, newMember } from '../family/household.js';
test('perfil, etapa, recuerdos y aviso escolar viajan con el mismo menor entre Expo y las herramientas', () => {
  const store = initialStore(),
    leo = store.family.members[0];
  leo.growth.memories = [{ note: 'Rió', date: '2026-11-01' }];
  const school = { version: 1, documents: [], actions: [{ id: 'test', childId: 'first' }] };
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
