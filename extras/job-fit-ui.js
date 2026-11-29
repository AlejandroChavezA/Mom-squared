import { evaluateJobFit } from './job-fit.js';
import { jobMapLinks } from './jobs-search.js';
import { daycaresForJob } from './daycare-directory.js';

const dialog = document.querySelector('#job-fit');
const form = document.querySelector('#fit-form');
const close = document.querySelector('#close-fit');
const near = document.querySelector('#nearby-care');
const route = document.querySelector('#care-route');
const daycareSelect = document.querySelector('#fit-daycares');
const directoryStatus = document.querySelector('#fit-directory-status');
const recheck = document.querySelector('#fit-recheck');
const fieldLabels = {
  commuteMinutes: 'el traslado por sentido', transportCost: 'el gasto de transporte',
  careCost: 'el costo de guardería', dropoffMinutes: 'el tiempo de entrega',
  pickupMinutes: 'el tiempo de recogida', careOpen: 'la apertura', careClose: 'el cierre',
};
const routeFields = ['commuteMinutes', 'transportCost'];
const careFields = [...routeFields, 'careCost', 'dropoffMinutes', 'pickupMinutes'];
const drafts = new Map();
const pesos = new Intl.NumberFormat('es-MX', {
  style: 'currency', currency: 'MXN', maximumFractionDigits: 2, minimumFractionDigits: 0,
});
let active;

function summaryText(result) {
  const time = {
    fits: 'Horario compatible', conflict: 'Conflicto de horario',
    unknown: 'Horario por confirmar', invalid: 'Revisa el horario',
  }[result.time.status];
  const money = result.money;
  if (money.status === 'invalid') return time + ' · Revisa los importes';
  if (money.available == null) return time + ' · Ingreso por confirmar';
  const remaining = money.available < 0
    ? 'Faltan ' + pesos.format(-money.available) + ' al mes para cubrir los gastos'
    : 'Quedan ' + pesos.format(money.available) + ' al mes';
  return time + ' · ' + remaining + (money.status === 'conflict' ? ' (por debajo de tu meta)' : '');
}

function readFields() {
  return Object.fromEntries(new FormData(form));
}

function clearEstimates(names) {
  for (const name of names) {
    const input = form.elements.namedItem(name);
    if (input.value !== '') active.recheck.add(name);
    input.value = '';
  }
}

function daycareKey(daycare) {
  return daycare.name + '\n' + daycare.address;
}

function showResults(fields) {
  const result = evaluateJobFit(fields);
  for (const section of ['time', 'money']) {
    const message = document.querySelector('#fit-' + section);
    message.textContent = result[section].message;
    message.dataset.state = result[section].status;
  }
  return result;
}

function updateMap(fields) {
  const location = active.job.location || '';
  const { nearbyUrl, directionsUrl } = jobMapLinks({ ...fields, location });
  near.hidden = !nearbyUrl;
  if (nearbyUrl) near.href = nearbyUrl;
  else near.removeAttribute('href');
  route.hidden = !directionsUrl;
  if (directionsUrl) route.href = directionsUrl;
  else route.removeAttribute('href');
  const place = fields.workplace.trim() ? ''
    : location ? 'Sin la dirección de la sede, el mapa busca cerca de la ubicación publicada (' + location + '). Es una aproximación. '
    : 'Agrega la dirección del trabajo para buscar en el mapa. ';
  document.querySelector('#fit-map-note').textContent = place + 'Confirma el horario y el cupo directamente con la guardería.';
}

async function loadDaycares(evaluation) {
  daycareSelect.replaceChildren(new Option('Escribir otra guardería', ''));
  daycareSelect.disabled = true;
  directoryStatus.textContent = 'Consultando guarderías de la zona…';
  let daycares;
  try {
    daycares = await daycaresForJob(evaluation.job.location || '', evaluation.job.postalCode);
  } catch {
    daycares = [];
  }
  if (active !== evaluation || !dialog.open) return;
  evaluation.daycares = daycares;
  daycares.forEach((care, index) => {
    const postal = care.samePostalCode ? ' · Mismo código postal' : '';
    daycareSelect.add(new Option(care.name + postal + ' · ' + care.address, String(index)));
  });
  const chosen = evaluation.selectedDaycare;
  const index = chosen == null ? -1 : daycares.findIndex((care) => daycareKey(care) === chosen);
  daycareSelect.value = index < 0 ? '' : String(index);
  daycareSelect.disabled = !daycares.length;
  directoryStatus.textContent = daycares.length
    ? 'Las sugerencias usan la localidad y el código postal publicados en la vacante. Verifica el trayecto en el mapa.'
    : 'Sin opciones del directorio para la ubicación publicada en la vacante. Puedes escribir una guardería.';
}

function openEvaluation(job, summary) {
  const fields = drafts.get(job.id) || {
    workplace: job.address, jobStart: job.startTime, jobEnd: job.endTime, netPay: job.netMonthlyPay,
  };
  active = { job, summary, daycares: [], selectedDaycare: fields.selectedDaycare, recheck: new Set() };
  recheck.textContent = '';
  for (const input of form.querySelectorAll('input')) input.value = fields[input.name] ?? '';
  document.querySelector('#fit-job').textContent =
    [job.title, job.company, job.location].filter(Boolean).join(' · ');
  const values = readFields();
  showResults(values);
  updateMap(values);
  dialog.showModal();
  dialog.scrollTop = 0;
  close.focus();
  loadDaycares(active);
}

export function jobFitControls(job) {
  const group = document.createElement('div');
  group.className = 'job-fit-controls';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary-button';
  button.textContent = 'Evaluar guardería y sueldo';
  button.setAttribute('aria-haspopup', 'dialog');
  const summary = document.createElement('p');
  summary.className = 'job-fit-summary';
  const draft = drafts.get(job.id);
  if (draft) summary.textContent = summaryText(evaluateJobFit(draft));
  button.addEventListener('click', () => openEvaluation(job, summary));
  group.append(button, summary);
  return group;
}

function saveDraft(refreshMap) {
  if (!active) return;
  const fields = readFields();
  fields.selectedDaycare = active.selectedDaycare;
  for (const name of active.recheck) if (fields[name] !== '') active.recheck.delete(name);
  recheck.textContent = active.recheck.size
    ? 'Cambió la ubicación. Vuelve a indicar ' + [...active.recheck].map(name => fieldLabels[name]).join(', ') + '.'
    : '';
  drafts.set(active.job.id, fields);
  const result = showResults(fields);
  active.summary.textContent = summaryText(result);
  if (refreshMap) updateMap(fields);
}
form.addEventListener('input', (event) => {
  if (event.target === daycareSelect || !active) return;
  const { name, value } = event.target;
  const locationField = name === 'daycare' || name === 'workplace';
  if (locationField) {
    const previous = drafts.get(active.job.id)?.[name] ?? (name === 'workplace' ? active.job.address : '');
    if (value.trim() !== (previous || '').trim()) {
      clearEstimates(name === 'daycare' ? [...careFields, 'careOpen', 'careClose'] : routeFields);
    }
  }
  if (['daycare', 'careOpen', 'careClose'].includes(name)) {
    active.selectedDaycare = null;
    daycareSelect.value = '';
  }
  saveDraft(locationField);
});
daycareSelect.addEventListener('change', () => {
  if (!active) return;
  const daycare = active.daycares[daycareSelect.value];
  const selected = daycare ? daycareKey(daycare) : null;
  if (selected !== active.selectedDaycare) clearEstimates(careFields);
  active.selectedDaycare = selected;
  form.elements.daycare.value = daycare?.address || '';
  form.elements.careOpen.value = daycare?.open || '';
  form.elements.careClose.value = daycare?.close || '';
  saveDraft(true);
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  dialog.close();
});
close.addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { if (!dialog.open) active = null; });
