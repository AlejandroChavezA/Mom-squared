import test from 'node:test';
import assert from 'node:assert/strict';
import {FAMILY_KEY, LEGACY_KEY, loadFamily, saveFamily, newMember} from './household.js';
import {reminderKey, updateReminders} from './reminders.js';
import {createInitialState} from '../planner.js';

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
