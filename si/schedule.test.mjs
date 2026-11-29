import test from 'node:test';
import assert from 'node:assert/strict';
import {completeSchedulePeriod, isScheduleAnswer, readSchedule} from './schedule.mjs';

test('validates the response before using remote schedule changes or clarification text', () => {
  const answer = {mode: 'rules', changes: {mar: '08:00'}};
  assert.equal(isScheduleAnswer(answer), true);
  assert.equal(isScheduleAnswer({mode: 'model', changes: {}, question: '¿Qué día?'}), true);
  for (const invalid of [null, [], {}, {...answer, changes: []}, {...answer, question: {}},
      {...answer, changes: {mar: '25:00'}}, {...answer, changes: {sab: '09:00'}}]) {
    assert.equal(isScheduleAnswer(invalid), false);
  }
});

test('updates a single weekday or an explicitly grouped set', () => {
  assert.deepEqual(readSchedule('Los martes, entro a las ocho de la mañana').changes, {mar: '08:00'});
  assert.deepEqual(readSchedule('Lunes y jueves entro a las siete y media am').changes, {lun: '07:30', jue: '07:30'});
});

test('applies a general work-start statement with a recurring exception', () => {
  assert.deepEqual(readSchedule('Regreso a trabajar a las siete de la mañana, excepto los martes que entro a las ocho am.').changes,
    {lun: '07:00', mar: '08:00', mie: '07:00', jue: '07:00', vie: '07:00'});
});

test('clarifies ambiguous, hypothetical and one-time changes', () => {
  for (const text of ['Entro a las siete', 'Entro a las 7 am excepto los martes',
    'Hoy entro a las 8 am', 'Si me ofrecieran un turno, entro a las ocho am', '¿Entro a las ocho am?']) {
    const answer = readSchedule(text);
    assert.deepEqual(answer.changes, {});
    assert.ok(answer.question);
  }
});

test('resolves a short period reply only for one ambiguous work time', () => {
  const context = (text) => ({text, question: readSchedule(text).question});
  const single = context('Los miércoles entro A LAS NUEVE Y MEDIA en el trabajo.');
  const morning = completeSchedulePeriod(single, 'Por la mañana');
  assert.deepEqual(readSchedule(morning.text).changes, {mie: '09:30'});
  assert.deepEqual(readSchedule(completeSchedulePeriod(single, 'p. m.').text).changes, {mie: '21:30'});
  assert.equal(completeSchedulePeriod(single, 'Los viernes a las seis'), null);
  assert.equal(completeSchedulePeriod(null, 'de la tarde'), null);
  assert.equal(completeSchedulePeriod(context('Si entro a las ocho el lunes'), 'por la tarde'), null);
  const multiple = context('Los martes entro a las siete y los jueves entro a las nueve.');
  assert.match(completeSchedulePeriod(multiple, 'de la mañana').question, /día y la hora completos/);
});

test('preserves a daycare question and other people’s schedules without edits', () => {
  assert.deepEqual(readSchedule('¿Qué guardería me sirve?').changes, {});
  assert.deepEqual(readSchedule('Mi pareja empieza el lunes a las 8 am').changes, {});
});

test('a grounded model interpretation can extend the rules vocabulary', () => {
  const text = 'Tomo mi puesto de trabajo los miércoles a las nueve de la mañana.';
  assert.deepEqual(readSchedule(text).changes, {});
  assert.deepEqual(readSchedule(text, text).changes, {mie: '09:00'});
});
