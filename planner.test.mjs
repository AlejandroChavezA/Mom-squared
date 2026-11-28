import test from 'node:test';
import assert from 'node:assert/strict';
import { DAYS, DEMO_DATE, GARDENS } from './demo-data.js';
import { ageInMonths, capacityLabel, createInitialState, evaluateGarden, nextAction, TASKS, transitionTask } from './planner.js';

test('el perfil inicial es independiente y los tres ejemplos conservan sus fuentes', () => {
  const first = createInitialState();
  const other = createInitialState();
  first.profile.schedule.mar = '08:00';
  assert.equal(other.profile.schedule.mar, '07:00');
  assert.equal(other.savedGardenId, null);
  assert.equal(new Set(GARDENS.map(g => g.id)).size, 3);
  for (const garden of GARDENS) {
    assert.ok(garden.sourceLabel);
    assert.equal(garden.capacity.asOf, DEMO_DATE);
    assert.ok(garden.capacity.sourceLabel);
  }
});

test('la hora de apertura, la entrega y el segundo traslado explican la llegada más temprana', () => {
  const { profile } = createInitialState();
  const early = evaluateGarden(GARDENS[0], profile, 'lun');
  assert.equal(early.status, 'fit');
  assert.equal(early.departureTime, '06:09');
  assert.equal(early.arrivalTime, '06:45');
  assert.equal(early.marginMinutes, 15);
  const close = evaluateGarden(GARDENS[1], profile, 'lun');
  assert.equal(close.travelToGarden, 5);
  assert.equal(close.status, 'no-fit');
  assert.equal(close.arrivalTime, '07:17');
  assert.equal(close.marginMinutes, -17);
});

test('cambiar el martes modifica exclusivamente los resultados de ese día', () => {
  const { profile } = createInitialState();
  const schedule = { ...profile.schedule, mar: '08:00' };
  for (const day of DAYS) {
    const before = evaluateGarden(GARDENS[1], profile, day);
    const after = evaluateGarden(GARDENS[1], { ...profile, schedule }, day.key);
    if (day.key === 'mar') {
      assert.equal(before.status, 'no-fit');
      assert.equal(after.status, 'fit');
      assert.equal(after.marginMinutes, 43);
    } else {
      assert.deepEqual(after, before);
    }
  }
});

test('un cupo desconocido sigue separado de un horario compatible', () => {
  const { profile } = createInitialState();
  assert.equal(evaluateGarden(GARDENS[2], profile, 'lun').status, 'fit');
  assert.equal(capacityLabel(GARDENS[2]), 'Cupo por confirmar');
  assert.equal(capacityLabel(GARDENS[0]), '2 lugares publicados · ejemplo');
});

test('al inicio del turno debe seguir abierta, incluso en el límite exacto de cierre', () => {
  const { profile } = createInitialState();
  for (const start of ['17:00', '20:00']) {
    const result = evaluateGarden(GARDENS[0], { ...profile, schedule: { lun: start } }, 'lun');
    assert.equal(result.status, 'no-fit');
    assert.match(result.reason, /cierra a las 17:00/);
  }
  const lastMinute = evaluateGarden(GARDENS[0], { ...profile, schedule: { lun: '16:59' } }, 'lun');
  assert.equal(lastMinute.status, 'fit');
  assert.equal(evaluateGarden({ ...GARDENS[0], closesAt: null }, profile, 'lun').status, 'unknown');
});

test('con todas las sedes demasiado tarde hay cero coincidencias, y margen cero sí llega', () => {
  const { profile } = createInitialState();
  profile.schedule.lun = '06:00';
  assert.ok(GARDENS.every(garden => evaluateGarden(garden, profile, 'lun').status === 'no-fit'));
  profile.schedule.lun = '06:45';
  assert.equal(evaluateGarden(GARDENS[0], profile, 'lun').status, 'fit');
  assert.equal(evaluateGarden(GARDENS[0], profile, 'lun').marginMinutes, 0);
});

test('la fecha fija y los meses cumplidos determinan los límites de edad ficticios', () => {
  const { profile } = createInitialState();
  assert.equal(ageInMonths('2026-05-28'), 6);
  assert.equal(ageInMonths('2026-05-29'), 5);
  assert.equal(ageInMonths('2026-11-28'), 0);
  assert.equal(ageInMonths('2026-11-29'), null);
  assert.equal(ageInMonths('2026-02-31'), null);
  assert.equal(evaluateGarden(GARDENS[2], { ...profile, birthDate: '2026-05-29' }, 'lun').status, 'no-fit');
  assert.equal(evaluateGarden(GARDENS[2], { ...profile, birthDate: '2023-11-28' }, 'lun').status, 'no-fit');
  assert.equal(evaluateGarden(GARDENS[2], { ...profile, birthDate: '' }, 'lun').status, 'unknown');
});

test('se recalculan ambas zonas y el motor señala cuándo le faltan datos', () => {
  const { profile } = createInitialState();
  const garden = GARDENS[0];
  assert.equal(evaluateGarden(garden, { ...profile, homeZone: 'Nombre de Dios' }, 'lun').departureTime, '06:01');
  assert.equal(evaluateGarden(garden, { ...profile, workZone: 'Centro' }, 'lun').arrivalTime, '06:47');
  assert.equal(evaluateGarden(garden, { ...profile, workZone: 'Otra zona' }, 'lun').status, 'unknown');
  assert.equal(evaluateGarden(garden, { ...profile, schedule: { lun: '07:70' } }, 'lun').status, 'unknown');
  assert.equal(evaluateGarden(garden, profile, 'sab').status, 'unknown');
});

test('sólo se ofrece la solicitud tras el alta y cada transición es repetible sin duplicados', () => {
  const initial = createInitialState();
  const firstId = TASKS[0].id;
  const secondId = TASKS[1].id;
  assert.equal(nextAction(initial).id, firstId);
  const snoozed = transitionTask(initial, firstId, 'snoozed');
  assert.equal(nextAction(snoozed).id, null);
  assert.equal(transitionTask(snoozed, firstId, 'snoozed'), snoozed);
  assert.equal(nextAction(transitionTask(snoozed, firstId, 'pending')).id, firstId);
  const done = transitionTask(snoozed, firstId, 'done');
  assert.equal(transitionTask(done, firstId, 'done'), done);
  assert.deepEqual(done.tasks, { [firstId]: 'done' });
  assert.deepEqual(initial.tasks, {});
  assert.equal(nextAction(done).id, secondId);
  assert.equal(nextAction(transitionTask(done, secondId, 'done')).id, null);
  assert.equal(transitionTask(done, 'fuera-del-catálogo', 'done'), done);
  assert.equal(transitionTask(done, firstId, 'otro'), done);
});

test('la ruta IMSS se puede omitir y cada paso enlaza a la fuente oficial', () => {
  const state = createInitialState();
  state.profile.usesIMSS = false;
  assert.equal(nextAction(state).id, null);
  for (const task of TASKS) assert.equal(new URL(task.sourceUrl).host, 'www.imss.gob.mx');
});
