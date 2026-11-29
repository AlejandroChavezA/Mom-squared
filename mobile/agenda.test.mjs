import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addReminder, agendaForDay, agendaWeek, reminderProblem, removeReminder, setReminderDone, shiftAgendaDay, validAgenda,
} from './agenda.js';
import { analyzeNotice, confirmNotice, emptyNotices } from '../school/notices.js';
import { initialStore, restoreStore, toolSnapshot, applyToolChange } from './state.js';
import { FAMILY_KEY, newMember } from '../family/household.js';

const date = '2026-11-28';
const draft = { title: '  Llevar la mochila  ', date, time: '07:15' };

test('alta con hora opcional, reintento idempotente y cambios de estado inmutables', () => {
  const empty = [];
  const items = addReminder(empty, draft, 'r1');
  assert.deepEqual(empty, []);
  assert.deepEqual(items, [{ id: 'r1', title: 'Llevar la mochila', date, time: '07:15', done: false }]);
  assert.equal(addReminder(items, draft, 'r1'), items);
  const both = addReminder(items, { title: 'Regresar libro', date }, 'r2');
  assert.ok(validAgenda(both));
  assert.equal(both[1].time, '');
  const done = setReminderDone(both, 'r1', true);
  assert.equal(done[0].done, true);
  assert.equal(both[0].done, false);
  assert.equal(setReminderDone(done, 'r1', true), done);
  assert.equal(setReminderDone(done, 'fantasma', false), done);
  assert.deepEqual(setReminderDone(done, 'r1', false), both);
  assert.deepEqual(removeReminder(done, 'r1'), [both[1]]);
  assert.equal(removeReminder(done, 'otro'), done);
});

test('las fechas y horas imposibles, los campos inválidos y los datos dañados quedan fuera', () => {
  const empty = [];
  for (const bad of [null, { ...draft, title: '  ' }, { ...draft, title: 'x'.repeat(161) },
    { ...draft, date: '2026-02-29' }, { ...draft, date: '2026-04-31' }, { ...draft, date: ['2026-11-28'] },
    { ...draft, time: '24:00' }, { ...draft, time: '08:60' }, { ...draft, time: ['07:14'] }]) {
    assert.ok(reminderProblem(bad));
    assert.equal(addReminder(empty, bad, 'id'), empty);
  }
  for (const time of ['', '00:00', '23:59']) assert.equal(reminderProblem({ ...draft, date: '2024-02-29', time }), '');
  const [one] = addReminder(empty, draft, 'r1');
  for (const broken of [null, {}, [null], [one, one], [{ ...one, done: 'sí' }]]) {
    assert.equal(validAgenda(broken), false);
    assert.equal(addReminder(broken, draft, 'r2'), broken);
  }
  assert.deepEqual(agendaForDay({ id: 'first', growth: { agenda: [null, {}, one], schoolNotices: { actions: {} } } }, date),
    [{ ...one, source: 'personal' }]);
});

test('las semanas empiezan el lunes y mantienen el día al cruzar año, bisiesto y horario de verano', () => {
  assert.deepEqual(agendaWeek('2027-01-01'), [
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
  ]);
  assert.equal(shiftAgendaDay('2024-03-01', -1), '2024-02-29');
  assert.equal(shiftAgendaDay('2026-03-07', 7), '2026-03-14');
  assert.equal(shiftAgendaDay('2026-11-01', -7), '2026-10-25');
  assert.equal(shiftAgendaDay('2026-02-30', 1), null);
  assert.equal(shiftAgendaDay('9999-12-31', 1), null);
  assert.equal(shiftAgendaDay('0000-01-01', -1), null);
  assert.deepEqual(agendaWeek(''), []);
});

test('los recordatorios y solo el aviso escolar vigente se reúnen por fecha y por hijo', () => {
  const child = { id: 'first', name: 'Leo' };
  let seq = 0;
  const options = { confirmedFor: child.id, makeId: () => String(++seq), now: date + 'T12:00:00Z' };
  const schoolDraft = text => analyzeNotice({ text, child, children: [child], receivedOn: date, source: 'texto' });
  const first = confirmNotice(emptyNotices(), schoolDraft('Hoy la salida de Leo será por la puerta A.'), options);
  const next = confirmNotice(first.state, schoolDraft('Hoy la salida de Leo será por la puerta B.'),
    { ...options, replaceVersion: first.action.documentId });
  assert.equal(next.status, 'saved');
  const siblingNotice = { ...next.action, childId: 'second', instruction: 'Privado', id: 'otro' };
  const early = addReminder([], draft, 'r1');
  const items = setReminderDone(addReminder(early, { ...draft, title: 'Primer paso', time: '06:00' }, 'r2'), 'r2', true);
  const member = { id: child.id, growth: { agenda: items, schoolNotices: {
    ...next.state, actions: [...next.state.actions, siblingNotice],
  } } };
  const entries = agendaForDay(member, date);
  assert.deepEqual(entries.map(e => e.id), ['r1', next.action.id, 'r2']);
  assert.deepEqual(entries.map(e => e.source), ['personal', 'school', 'personal']);
  assert.match(entries[1].title, /puerta B/);
  assert.deepEqual(agendaForDay(member, '2026-11-29'), []);
});

test('un segundo perfil y una escritura de herramientas conservan la agenda de cada hijo al volver a abrir', () => {
  const store = initialStore();
  const first = store.family.members[0];
  first.growth.agenda = addReminder([], draft, 'r1');
  const second = newMember('second', 'Lía', '2018-01-01', first.profile);
  store.family.members.push(second);
  const mirrored = toolSnapshot(store);
  const restored = restoreStore(JSON.stringify(applyToolChange(store, FAMILY_KEY, mirrored[FAMILY_KEY])));
  assert.equal(agendaForDay(restored.family.members[0], date)[0].title, 'Llevar la mochila');
  assert.deepEqual(agendaForDay(restored.family.members[1], date), []);
});
