import test from 'node:test';
import assert from 'node:assert/strict';
import { initialStore, toolSnapshot } from '../state.js';
import { newMember } from '../../family/household.js';
import { analyzeNotice, confirmNotice, emptyNotices, reviewNotice } from '../../school/notices.js';
import { applyFamilyRecords, importGuestRecords, toFamilyRecords, validateFamilyRecords } from './family-records.js';

function household() {
  const store = initialStore();
  const leo = store.family.members[0];
  const child = { id: leo.id, name: 'Leo' };
  const draft = analyzeNotice({ text: 'Mañana la salida es por la puerta B.', child, receivedOn: '2026-11-28' });
  leo.growth.schoolNotices = confirmNotice(emptyNotices(), draft, { confirmedFor: child.id }).state;
  const hermana = newMember('mara-id', 'Mara', '2018-04-09', leo.profile);
  hermana.tasks['imss-alta'] = 'done';
  hermana.profile.stageOverride = 'primaria';
  hermana.profile.familyPriority = 'aprender';
  hermana.growth.checklists = { 'aprendizaje-primaria': [{ id: 'paso-0', text: 'Elegir una pregunta', done: true }] };
  store.family.members.push(hermana);
  return { store, draft };
}

test('comparte perfil, avisos confirmados y pendientes, y conserva preferencias privadas en cada dispositivo', () => {
  const { store } = household();
  const leo = store.family.members[0];
  leo.openQuestion = 'Pregunta privada';
  leo.notify = true;
  leo.sent = ['aviso local'];
  leo.growth.memories = [{ note: 'Recuerdo privado' }];
  leo.profile.extra = 'campo privado';
  leo.growth.schoolNotices.documents[0].rawAudio = 'audio privado';
  store.shared['mom2-extras-v1'] = JSON.stringify({ moments: [{ note: 'Momento privado' }], links: [{ childId: 'first', publicKey: 'Llave privada' }] });
  const records = toFamilyRecords(store);
  validateFamilyRecords(records);
  assert.doesNotMatch(JSON.stringify(records), /privad[ao]|aviso local/i);
  const remote = applyFamilyRecords({ family: { version: 2, members: [], active: null }, shared: {} }, records);
  assert.deepEqual(toFamilyRecords(remote), records);
  assert.equal(remote.family.members[0].notify, false);
  assert.equal(remote.family.members[1].profile.stageOverride, 'primaria');
  assert.equal(remote.family.members[1].growth.schoolNotices.actions.length, 0);
  records.first.profile.childName = 'Leopoldo';
  const restored = applyFamilyRecords(store, records);
  assert.equal(restored.family.members[0].notify, true);
  assert.deepEqual(restored.family.members[0].sent, ['aviso local']);
  assert.equal(restored.family.members[0].openQuestion, leo.openQuestion);
  assert.equal(restored.family.members[0].growth.memories[0].note, 'Recuerdo privado');
  assert.equal(restored.family.members[0].profile.childName, 'Leopoldo');
  assert.equal(leo.profile.childName, 'Leo');
});

test('la importación sustituye el id local compartido entre instalaciones y conserva el historial y la deduplicación', () => {
  const { store, draft } = household();
  const records = importGuestRecords(store, () => 'leo-uuid');
  validateFamilyRecords(records);
  assert.deepEqual(Object.keys(records), ['leo-uuid', 'mara-id']);
  const notices = records['leo-uuid'].schoolNotices;
  assert.equal(notices.actions[0].childId, 'leo-uuid');
  assert.equal(notices.documents[0].confirmation.childId, 'leo-uuid');
  assert.equal(reviewNotice(notices, { ...draft, childId: 'leo-uuid' }).status, 'duplicate');
  assert.equal(store.family.members[0].growth.schoolNotices.actions[0].childId, 'first');
  assert.throws(() => importGuestRecords(store, () => 'mara-id'));
  assert.throws(() => importGuestRecords(store, () => 'constructor'));
});

test('rechaza un aviso de otro hermano, referencias rotas, estados incompletos y campos ajenos antes de guardarlos', () => {
  const { store } = household();
  for (const mutate of [
    record => { record.schoolNotices.documents[0].confirmation.childId = 'mara-id'; },
    record => { record.schoolNotices.actions[0].childId = 'mara-id'; },
    record => { record.schoolNotices.actions[0].documentId = 'ausente'; },
    record => { record.schoolNotices.documents[0].observation.evidence = 'Información ajena'; },
    record => { record.schoolNotices.actions.push(record.schoolNotices.actions[0]); },
    record => { record.profile.birthDate = '2022-02-31'; },
    record => { delete record.profile.schedule.mar; },
    record => { record.schoolNotices.documents[0].rawAudio = 'privado'; },
  ]) {
    const records = toFamilyRecords(store);
    mutate(records.first);
    assert.throws(() => applyFamilyRecords(store, records), /no se puede leer/);
  }
  store.family.members[0].growth.schoolNotices.actions[0].childId = 'mara-id';
  assert.throws(() => toFamilyRecords(store), /Revisa/);
});

test('limpia las copias de las herramientas al eliminar un menor o aviso y admite una familia realmente vacía', () => {
  const { store } = household();
  const old = store.family.members[0].growth.schoolNotices;
  store.shared['mom2-school-v1:first'] = JSON.stringify(old);
  store.shared['mom2-school-v1:mara-id'] = JSON.stringify(old);
  store.shared['mom2-extras-v1'] = JSON.stringify({
    children: { 'mara-id': { history: [] } },
    links: [{ childId: 'mara-id', publicKey: 'enlace-antiguo' }],
  });
  const records = toFamilyRecords(store);
  delete records['mara-id'];
  records.first.schoolNotices = emptyNotices();
  const updated = applyFamilyRecords(store, records);
  const snapshot = toolSnapshot(updated);
  assert.deepEqual(JSON.parse(snapshot['mom2-school-v1:first']), emptyNotices());
  assert.equal(Object.hasOwn(snapshot, 'mom2-school-v1:mara-id'), false);
  assert.doesNotMatch(snapshot['mom2-extras-v1'], /mara-id|enlace-antiguo/);
  const cleared = applyFamilyRecords(updated, {});
  assert.deepEqual(cleared.family.members, []);
  assert.equal(cleared.family.active, null);
  assert.deepEqual(toFamilyRecords(cleared), {});
});
