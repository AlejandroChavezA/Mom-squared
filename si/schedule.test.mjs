import test from 'node:test';
import assert from 'node:assert/strict';
import {readSchedule} from './schedule.mjs';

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

test('preserves a daycare question and other people’s schedules without edits', () => {
  assert.deepEqual(readSchedule('¿Qué guardería me sirve?').changes, {});
  assert.deepEqual(readSchedule('Mi pareja empieza el lunes a las 8 am').changes, {});
});

test('a grounded model interpretation can extend the rules vocabulary', () => {
  const text = 'Tomo mi puesto de trabajo los miércoles a las nueve de la mañana.';
  assert.deepEqual(readSchedule(text).changes, {});
  assert.deepEqual(readSchedule(text, text).changes, {mie: '09:00'});
});
