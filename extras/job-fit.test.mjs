import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateJobFit } from './job-fit.js';

const routine = {
  jobStart: '09:00', jobEnd: '17:00', careOpen: '08:00', careClose: '18:00',
  commuteMinutes: '30', dropoffMinutes: '10', pickupMinutes: 15,
};
const budget = { netPay: '15100.45', careCost: '2000.40', transportCost: '1100.05', target: 12000 };

test('Incluye dos traslados distintos, entrega y recogida, y admite llegar justo a la hora', () => {
  const { time } = evaluateJobFit(routine);
  assert.equal(time.status, 'fits');
  assert.equal(time.earlyMargin, 20);
  assert.equal(time.lateMargin, 15);
  const exact = evaluateJobFit({ ...routine, careOpen: '08:20', careClose: '17:45' }).time;
  assert.equal(exact.status, 'fits');
  assert.equal(exact.earlyMargin, 0);
  assert.equal(exact.lateMargin, 0);
});

test('Mide por separado el retraso al entrar y el retraso al recoger', () => {
  const { time } = evaluateJobFit({ ...routine, careOpen: '08:35', careClose: '17:33' });
  assert.equal(time.status, 'conflict');
  assert.equal(time.earlyMargin, -15);
  assert.equal(time.lateMargin, -12);
  assert.match(time.message, /15 min tarde/);
  assert.match(time.message, /12 min después/);
  for (const changes of [{ careOpen: '08:21' }, { careClose: '17:44' }]) {
    assert.equal(evaluateJobFit({ ...routine, ...changes }).time.status, 'conflict');
  }
});

test('Los turnos de noche usan un solo periodo continuo de cuidado', () => {
  const overnight = { ...routine, careOpen: '21:00', careClose: '07:00', jobStart: '22:00', jobEnd: '06:00' };
  const night = evaluateJobFit(overnight).time;
  assert.equal(night.status, 'fits');
  assert.equal(night.earlyMargin, 20);
  assert.equal(night.lateMargin, 15);
  assert.match(night.message, /noche/);
  const dawn = evaluateJobFit({ ...overnight, jobStart: '01:00' }).time;
  assert.equal(dawn.status, 'fits');
  assert.equal(dawn.earlyMargin, 200);
  assert.equal(dawn.lateMargin, 15);
  assert.equal(evaluateJobFit({ ...routine, jobStart: '22:00', jobEnd: '06:00' }).time.status, 'conflict');
  assert.equal(evaluateJobFit({ ...routine, jobStart: '17:00', jobEnd: '17:00' }).time.status, 'unknown');
  assert.equal(evaluateJobFit({ ...routine, careOpen: '00:00', careClose: '00:00' }).time.status, 'unknown');
});

test('El presupuesto usa centavos y la meta de la persona, incluidos ingresos y gastos de cero', () => {
  const { money } = evaluateJobFit(budget);
  assert.equal(money.available, 12000);
  assert.equal(money.difference, 0);
  assert.equal(money.status, 'fits');
  const surplus = evaluateJobFit({ ...budget, target: '11999.99' }).money;
  assert.equal(surplus.difference, 0.01);
  assert.equal(surplus.status, 'fits');
  const deficit = evaluateJobFit({ ...budget, target: '12500.25' }).money;
  assert.equal(deficit.status, 'conflict');
  assert.equal(deficit.difference, -500.25);
  const zero = evaluateJobFit({ netPay: 0, careCost: '0', transportCost: 0, target: '0' }).money;
  assert.equal(zero.available, 0);
  assert.equal(zero.status, 'fits');
  const costly = evaluateJobFit({ ...budget, netPay: '100' }).money;
  assert.equal(costly.available, -3000.45);
  assert.match(costly.message, /superarían tu sueldo/);
});

test('Los campos ausentes mantienen lo conocido sin convertir falta de información en una coincidencia', () => {
  const incomplete = evaluateJobFit({ ...routine, ...budget, commuteMinutes: '  ', target: '' });
  assert.equal(incomplete.time.status, 'unknown');
  assert.match(incomplete.time.message, /traslado/);
  assert.equal(incomplete.time.earlyMargin, null);
  assert.equal(incomplete.money.status, 'unknown');
  assert.equal(incomplete.money.available, 12000);
  assert.equal(incomplete.money.difference, null);
  const unknownCost = evaluateJobFit({ ...budget, transportCost: null }).money;
  assert.equal(unknownCost.available, null);
  assert.match(unknownCost.message, /transporte/);
  const empty = evaluateJobFit();
  assert.equal(empty.time.status, 'unknown');
  assert.equal(empty.money.status, 'unknown');
});

test('Los valores fuera de rango no contaminan el otro cálculo', () => {
  for (const changes of [{ jobStart: '24:01' }, { careOpen: '8:75' }, { pickupMinutes: -1 }, { dropoffMinutes: 1.5 }, { commuteMinutes: Infinity }]) {
    const { time, money } = evaluateJobFit({ ...routine, ...budget, ...changes });
    assert.equal(time.status, 'invalid');
    assert.equal(time.earlyMargin, null);
    assert.equal(money.status, 'fits');
  }
  for (const value of ['mal', -10, false, [], Infinity, NaN, 0.001, Number.MAX_VALUE]) {
    const { time, money } = evaluateJobFit({ ...routine, ...budget, netPay: value });
    assert.equal(time.status, 'fits');
    assert.equal(money.status, 'invalid');
    assert.equal(money.available, null);
    assert.doesNotMatch(money.message, /NaN|Infinity/);
  }
});
