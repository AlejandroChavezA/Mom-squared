import { evaluateJobFit } from '../../extras/job-fit.js';

const emptyDraft = {
  workplace: '', daycare: '', selectedDaycare: '', jobStart: '', jobEnd: '',
  careOpen: '', careClose: '', commuteMinutes: '', dropoffMinutes: '', pickupMinutes: '',
  netPay: '', careCost: '', transportCost: '', target: '',
};

const routeEstimates = ['commuteMinutes', 'transportCost'];
const careEstimates = [...routeEstimates, 'careCost', 'dropoffMinutes', 'pickupMinutes'];

export function initialFitDraft(job, draft) {
  const initial = {
    ...emptyDraft, workplace: job.address ?? '', jobStart: job.startTime ?? '',
    jobEnd: job.endTime ?? '', netPay: job.netMonthlyPay ?? '',
  };
  for (const key of Object.keys(initial)) initial[key] = String(draft?.[key] ?? initial[key]);
  return initial;
}

export const daycareKey = (care) => care.name + '\n' + care.address;

function clearEstimates(fields, estimates) {
  const cleared = estimates.filter(name => fields[name] !== '');
  for (const name of cleared) fields[name] = '';
  return cleared;
}

export function editFitField(previous, name, value) {
  const fields = { ...previous, [name]: value };
  let cleared = [];
  if (value.trim() !== previous[name].trim()) {
    if (name === 'workplace') cleared = clearEstimates(fields, routeEstimates);
    if (name === 'daycare') cleared = clearEstimates(fields, [...careEstimates, 'careOpen', 'careClose']);
    if (['daycare', 'careOpen', 'careClose'].includes(name)) fields.selectedDaycare = '';
  }
  return { fields, cleared };
}

export function selectFitDaycare(previous, daycare) {
  const selectedDaycare = daycare ? daycareKey(daycare) : '';
  const fields = { ...previous, selectedDaycare };
  const changed = selectedDaycare !== previous.selectedDaycare || (!daycare && previous.daycare.trim() !== '');
  const cleared = changed ? clearEstimates(fields, careEstimates) : [];
  fields.daycare = daycare?.address || '';
  fields.careOpen = daycare?.open || '';
  fields.careClose = daycare?.close || '';
  return { fields, cleared };
}

const statusLabel = {
  fits: 'Horario compatible', conflict: 'Conflicto de horario',
  unknown: 'Horario por confirmar', invalid: 'Revisa el horario',
};
const moneyFormat = new Intl.NumberFormat('es-MX', {
  style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export function jobFitSummary(draft) {
  if (!draft) return '';
  const { time, money } = evaluateJobFit(draft);
  let balance = 'Ingreso por confirmar';
  if (money.status === 'invalid') balance = 'Revisa los importes';
  if (money.available != null) {
    balance = money.available < 0
      ? 'Faltan ' + moneyFormat.format(-money.available) + ' para cubrir los gastos al mes'
      : 'Quedan ' + moneyFormat.format(money.available) + ' al mes';
    if (money.status === 'conflict') balance += ' (por debajo de tu meta)';
  }
  return statusLabel[time.status] + ' · ' + balance;
}
