import test from 'node:test';
import assert from 'node:assert/strict';
import { daycareKey, editFitField, initialFitDraft, jobFitSummary, selectFitDaycare } from './job-fit-draft.js';

const job = { address: 'Avenida Norte 100', startTime: '09:00', endTime: '17:00', netMonthlyPay: 16000 };
const care = { name: 'Guardería 1', address: 'Calle Uno 1', open: '07:00', close: '18:00' };
function completed() {
  return { ...selectFitDaycare(initialFitDraft(job), care).fields,
    commuteMinutes: '15', dropoffMinutes: '10', pickupMinutes: '10',
    careCost: '2800', transportCost: '1200', target: '11500' };
}

test('El borrador conserva el valor publicado, un cero real y los campos borrados por la persona', () => {
  const fields = initialFitDraft({ ...job, netMonthlyPay: 0 });
  assert.equal(fields.netPay, '0');
  assert.equal(fields.jobStart, '09:00');
  assert.equal(fields.careCost, '');
  assert.equal(initialFitDraft(job, { jobStart: '' }).jobStart, '');
  assert.equal(initialFitDraft(job, completed()).selectedDaycare, daycareKey(care));
});

test('Editar la sede invalida solo el tiempo y costo de la ruta', () => {
  const original = completed();
  const { fields, cleared } = editFitField(original, 'workplace', 'Avenida Sur 35');
  assert.deepEqual(cleared, ['commuteMinutes', 'transportCost']);
  assert.equal(fields.commuteMinutes, '');
  assert.equal(fields.transportCost, '');
  assert.equal(fields.careOpen, care.open);
  assert.equal(fields.careCost, '2800');
  assert.equal(fields.selectedDaycare, daycareKey(care));
  assert.equal(original.commuteMinutes, '15');
  assert.deepEqual(editFitField(original, 'workplace', ' ' + job.address + ' ').cleared, []);
});

test('Cambiar de guardería, incluso en el mismo domicilio, invalida las estimaciones anteriores', () => {
  const original = completed();
  const next = { ...care, name: 'Guardería 2', open: '08:30' };
  assert.deepEqual(selectFitDaycare(original, care).fields, original);
  const changed = selectFitDaycare(original, next).fields;
  for (const name of ['commuteMinutes', 'transportCost', 'dropoffMinutes', 'pickupMinutes', 'careCost']) {
    assert.equal(changed[name], '');
  }
  assert.equal(changed.selectedDaycare, daycareKey(next));
  assert.equal(changed.careOpen, '08:30');
  assert.equal(changed.netPay, '16000');
  assert.equal(changed.target, '11500');
  const manual = editFitField(original, 'daycare', 'Otra dirección').fields;
  assert.equal(manual.selectedDaycare, '');
  assert.equal(manual.careOpen, '');
  assert.equal(manual.careClose, '');
  const amended = editFitField(original, 'careOpen', '08:00').fields;
  assert.equal(amended.selectedDaycare, '');
  assert.equal(amended.commuteMinutes, '15');
});

test('Al regresar a las vacantes, el resumen diferencia saldo mensual, meta y datos pendientes', () => {
  assert.equal(jobFitSummary(), '');
  assert.match(jobFitSummary(completed()), /Horario compatible · Quedan \$12,000 al mes/);
  assert.match(jobFitSummary({ ...completed(), target: '12500' }), /debajo de tu meta/);
  assert.match(jobFitSummary({ ...completed(), careClose: '17:00' }), /Conflicto de horario/);
  assert.match(jobFitSummary({ ...completed(), careCost: '' }), /Ingreso por confirmar/);
  assert.match(jobFitSummary({ ...completed(), netPay: '100' }), /Faltan \$3,900/);
});
