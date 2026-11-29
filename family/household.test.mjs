import test from 'node:test';
import assert from 'node:assert/strict';
import {FAMILY_KEY, LEGACY_KEY, loadFamily, saveFamily, newMember} from './household.js';
import {reminderKey, updateReminders} from './reminders.js';
import {capacityLabel, createInitialState, gardenReplyLabel, recordGardenReply} from '../planner.js';
import {GARDENS} from '../demo-data.js';

function storage() {
  const values = new Map();
  return {getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k)};
}
test('al migrar un perfil conserva horario, selección y trámites y separa a dos hermanos', () => {
  const store = storage(), old = createInitialState();
  old.profile.schedule.mar = '08:00'; old.savedGardenId = 'patio-del-sol'; old.tasks['imss-alta'] = 'done';
  store.setItem(LEGACY_KEY, JSON.stringify(old));
  const family = loadFamily(store);
  const original = family.members[0];
  assert.equal(original.savedGardenId, 'patio-del-sol');
  assert.equal(original.tasks['imss-alta'], 'done');
  const sibling = newMember('other','Lía','2026-03-10',original.profile);
  family.members.push(sibling); family.active = sibling.id;
  assert.equal(sibling.profile.schedule.mar,'08:00');
  sibling.profile.schedule.mar = '09:00';
  assert.equal(original.profile.schedule.mar,'08:00');
  assert.deepEqual(sibling.tasks, {}); assert.equal(sibling.savedGardenId, null);
  saveFamily(store, family);
  assert.equal(store.getItem(LEGACY_KEY), null);
  assert.equal(loadFamily(store).active, 'other');
  assert.ok(store.getItem(FAMILY_KEY));
});
test('corregir fecha invalida la notificación anterior y su posposición', () => {
  const m = newMember('a','Ana','2024-01-01',{});
  const event = {id: 'salida', date: '2026-11-27'};
  const old = reminderKey(event); m.snoozes[old] = 123; m.sent.push(old);
  const now = new Date('2026-11-28T09:00:00');
  const next = {...event, date:'2026-11-28'};
  assert.equal(updateReminders(m, [next], now)[0].eligible, true);
  assert.deepEqual(m.snoozes,{}); assert.deepEqual(m.sent,[]);
  m.sent.push(reminderKey(next)); assert.equal(updateReminders(m,[next],now)[0].eligible,false);
  m.sent = []; m.muted = true; assert.equal(updateReminders(m,[next],now)[0].eligible,false);
});

test('cada sede conserva la respuesta familiar por menor al cambiar de favorita y al volver a abrir', () => {
  const disk = storage();
  const family = loadFamily(disk);
  const leo = family.members[0];
  const sibling = newMember('other', 'Lía', '2026-03-10', leo.profile);
  let updated = recordGardenReply(leo, 'casa-nube', 'waitlisted', '2026-11-27');
  updated = recordGardenReply(updated, 'patio-del-sol', 'confirmed', '2026-11-28');
  assert.deepEqual(leo.gardenReplies, {});
  assert.equal(recordGardenReply(updated, 'patio-del-sol', 'confirmed', '2026-11-29'), updated);
  assert.equal(recordGardenReply(updated, 'fuera-del-catalogo', 'confirmed'), updated);
  assert.equal(recordGardenReply(updated, 'casa-nube', 'confirmed', '2026-02-30'), updated);
  family.members = [{ ...updated, savedGardenId: 'luz-de-luna' }, sibling];
  saveFamily(disk, family);
  const [restored, other] = loadFamily(disk).members;
  assert.equal(gardenReplyLabel(restored, 'luz-de-luna'), 'Sin respuesta registrada');
  assert.equal(gardenReplyLabel(other, 'patio-del-sol'), 'Sin respuesta registrada');
  assert.match(gardenReplyLabel(restored, 'patio-del-sol'), /Plaza confirmada.*familia/);
  assert.match(gardenReplyLabel(restored, 'casa-nube'), /En lista de espera/);
  assert.equal(capacityLabel(GARDENS.find(g => g.id === 'casa-nube')), 'Cupo por confirmar');
  const cleared = recordGardenReply(restored, 'patio-del-sol', 'pending');
  assert.deepEqual(cleared.gardenReplies, { 'casa-nube': { status: 'waitlisted', recordedOn: '2026-11-27' } });
});
