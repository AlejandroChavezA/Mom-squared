const dayMinutes = 24 * 60;
const pesos = new Intl.NumberFormat('es-MX', {
  style: 'currency', currency: 'MXN', currencyDisplay: 'code', minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function clock(value) {
  if (typeof value !== 'string' || !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function quantity(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(value))) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function minutes(value) {
  const number = quantity(value);
  return Number.isInteger(number) && number < dayMinutes ? number : null;
}

function cents(value) {
  const number = quantity(value);
  if (number === null) return null;
  const amount = Math.round(number * 100);
  return Number.isSafeInteger(amount) && amount / 100 === number ? amount : null;
}

const timeFields = [
  ['jobStart', 'la entrada al trabajo', clock], ['jobEnd', 'la salida del trabajo', clock],
  ['careOpen', 'la apertura de la guardería', clock], ['careClose', 'el cierre de la guardería', clock],
  ['commuteMinutes', 'el traslado por sentido', minutes], ['dropoffMinutes', 'el tiempo de entrega', minutes],
  ['pickupMinutes', 'el tiempo de recogida', minutes],
];
const moneyFields = [
  ['netPay', 'el sueldo neto mensual', cents], ['careCost', 'el costo mensual de la guardería', cents],
  ['transportCost', 'el gasto mensual en transporte', cents], ['target', 'el monto que necesitas conservar al mes', cents],
];

function readFields(input, fields) {
  const values = {};
  const missing = [];
  const invalid = [];
  for (const [key, name, parse] of fields) {
    const raw = input?.[key];
    const value = typeof raw === 'string' ? raw.trim() : raw;
    if (value == null || value === '') {
      missing.push(name);
    } else {
      values[key] = parse(value);
      if (values[key] === null) invalid.push(name);
    }
  }
  return { values, missing, invalid };
}

function evaluateTime(input) {
  const { values, missing, invalid } = readFields(input, timeFields);
  const empty = { earlyMargin: null, lateMargin: null };
  if (invalid.length) return {
    ...empty, status: 'invalid',
    message: 'Revisa ' + invalid.join(', ') + '. Usa el formato de 24 horas y duraciones en minutos enteros de menos de un día.',
  };
  if (missing.length) return {
    ...empty, status: 'unknown', message: 'Para comparar el horario, indica ' + missing.join(', ') + '.',
  };

  const { jobStart, jobEnd, careOpen, careClose, commuteMinutes, dropoffMinutes, pickupMinutes } = values;
  if (jobStart === jobEnd || careOpen === careClose) return {
    ...empty, status: 'unknown',
    message: 'Confirma cuánto dura el turno o el servicio de guardería. La misma hora de inicio y fin puede indicar un horario de 24 horas.',
  };

  const nightShift = jobEnd < jobStart;
  const nightCare = careClose < careOpen;
  const neededFrom = jobStart - dropoffMinutes - commuteMinutes;
  const neededUntil = jobEnd + (nightShift ? dayMinutes : 0) + commuteMinutes + pickupMinutes;
  const careEnd = careClose + (nightCare ? dayMinutes : 0);
  // Align a night service to the shift. An early-morning drop-off can belong to the previous night's opening.
  const shiftMidpoint = (neededFrom + neededUntil) / 2;
  const careMidpoint = (careOpen + careEnd) / 2;
  const offset = nightCare || nightShift ? Math.round((shiftMidpoint - careMidpoint) / dayMinutes) * dayMinutes : 0;
  const earlyMargin = neededFrom - (careOpen + offset);
  const lateMargin = (careEnd + offset) - neededUntil;
  const fits = earlyMargin >= 0 && lateMargin >= 0;
  const entry = earlyMargin < 0 ? 'Llegarías al trabajo ' + -earlyMargin + ' min tarde.' :
    'Tendrías ' + earlyMargin + ' min de margen al llegar al trabajo.';
  const pickup = lateMargin < 0 ? 'Terminarías la recogida ' + -lateMargin + ' min después del cierre.' :
    'Tendrías ' + lateMargin + ' min de margen al terminar la recogida.';
  const overnight = nightShift || nightCare ? ' Confirma que la guardería atienda durante esa noche.' : '';
  return { status: fits ? 'fits' : 'conflict', earlyMargin, lateMargin,
    message: entry + ' ' + pickup + overnight };
}

function evaluateMoney(input) {
  const { values, missing, invalid } = readFields(input, moneyFields);
  const empty = { available: null, difference: null };
  if (invalid.length) return {
    ...empty, status: 'invalid',
    message: 'Revisa ' + invalid.join(', ') + '. Indica montos mensuales en pesos, desde cero y con hasta dos decimales.',
  };
  const { netPay, careCost, transportCost, target } = values;
  if ([netPay, careCost, transportCost].some(value => value === undefined)) {
    return {
      ...empty, status: 'unknown',
      message: 'Para comparar el ingreso, indica ' + missing.join(', ') + '. Si un servicio es gratuito, escribe 0.',
    };
  }
  const availableCents = netPay - careCost - transportCost;
  const differenceCents = target === undefined ? null : availableCents - target;
  if (!Number.isSafeInteger(availableCents) || (differenceCents !== null && !Number.isSafeInteger(differenceCents))) {
    return { ...empty, status: 'invalid', message: 'Revisa los montos mensuales. El total supera el límite del cálculo.' };
  }
  const available = availableCents / 100;
  const balance = available < 0 ? 'Los gastos de guardería y transporte superarían tu sueldo por ' + pesos.format(-available) + ' al mes.' :
    'Después de guardería y transporte te quedarían ' + pesos.format(available) + ' al mes.';
  if (target === undefined) return { available, difference: null, status: 'unknown',
    message: balance + ' Indica cuánto necesitas conservar cada mes para comparar.' };
  const difference = differenceCents / 100;
  let comparison = 'Alcanzas exactamente tu meta mensual.';
  if (difference < 0) comparison = 'Te faltarían ' + pesos.format(-difference) + ' para alcanzar tu meta.';
  if (difference > 0) comparison = 'Superarías tu meta por ' + pesos.format(difference) + '.';
  return { available, difference, status: difference < 0 ? 'conflict' : 'fits', message: balance + ' ' + comparison };
}

export function evaluateJobFit(input) {
  return { time: evaluateTime(input), money: evaluateMoney(input) };
}
