import { DAYS, DEMO_DATE, GARDENS } from './demo-data.js';
import { capacityLabel, createInitialState, evaluateGarden, nextAction, transitionTask } from './planner.js';

const STORAGE_KEY = 'mom2-demo-v1';
const VALID_VIEWS = new Set(['hoy', 'guarderias', 'perfil']);
const dayKeys = DAYS.map(day => day.key);
const dayNames = Object.fromEntries(DAYS.map(day => [day.key, day.label]));
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const normalize = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const $ = (selector) => document.querySelector(selector);
let state = restore();
let selectedDay = 'lun';
let proposal = null;
let clarification = '';
let requestNumber = 0;
let storageUnavailable = false;

function restore() {
  const initial = createInitialState();
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!raw || raw.schemaVersion !== initial.schemaVersion || !raw.profile) return initial;
    const profile = { ...initial.profile };
    for (const key of ['childName', 'birthDate', 'homeZone', 'workZone']) {
      if (typeof raw.profile[key] === 'string' && raw.profile[key].length <= 100) profile[key] = raw.profile[key];
    }
    if (typeof raw.profile.usesIMSS === 'boolean') profile.usesIMSS = raw.profile.usesIMSS;
    profile.schedule = { ...initial.profile.schedule };
    for (const day of dayKeys) {
      if (timePattern.test(raw.profile.schedule?.[day])) profile.schedule[day] = raw.profile.schedule[day];
    }
    return {
      ...initial,
      profile,
      tasks: raw.tasks && typeof raw.tasks === 'object' && !Array.isArray(raw.tasks) ? raw.tasks : {},
      savedGardenId: GARDENS.some((g) => g.id === raw.savedGardenId) ? raw.savedGardenId : null,
    };
  } catch {
    return initial;
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
}

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function button(label, className, handler) {
  const el = node('button', className, label);
  el.type = 'button';
  el.addEventListener('click', handler);
  return el;
}

function sourceLink(label, url) {
  const link = node('a', 'source-link', label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function visit(view) {
  if (!VALID_VIEWS.has(view)) view = 'hoy';
  if (location.hash !== '#' + view) location.hash = view;
  else showView(view);
}

function showView(view) {
  view = VALID_VIEWS.has(view) ? view : 'hoy';
  for (const section of document.querySelectorAll('[data-view]')) {
    section.hidden = section.dataset.view !== view;
  }
  for (const link of document.querySelectorAll('[data-nav]')) {
    const active = link.dataset.nav === view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (view === 'perfil') renderProfile();
  document.title = ({ hoy: 'Hoy', guarderias: 'Guarderías', perfil: 'Mi familia' })[view] + ' · Mom²';
  window.scrollTo(0, 0);
}

function renderHome() {
  $('#greeting').textContent = 'Chihuahua, México';
  $('#hero-title').textContent = 'Hoy con ' + state.profile.childName;
  $('#hero-copy').textContent = 'Tus próximos pasos y las opciones de cuidado que se ajustan a tu día.';

  const next = nextAction(state);
  const content = node('div', 'card-body');
  if (next?.id) {
    content.append(node('h3', 'card-title', next.title), node('p', '', next.detail));
    const actions = node('div', 'action-links');
    actions.append(button('Marcar como hecho', 'primary-button', () => updateTask(next.id, 'done')));
    actions.append(button('Ver después', 'quiet-button', () => updateTask(next.id, 'snoozed')));
    content.append(actions);
    if (next.sourceUrl) content.append(sourceLink(next.sourceLabel || 'Consultar requisito', next.sourceUrl));
  } else {
    content.append(node('h3', 'card-title', next?.title || 'Todo revisado por ahora'), node('p', '', next?.detail || 'Puedes retomar tus pendientes de guardería cuando quieras.'));
  }
  if (Object.keys(state.tasks).length) {
    const snoozed = Object.keys(state.tasks).filter(id => state.tasks[id] === 'snoozed');
    content.append(button(snoozed.length ? 'Retomar lo pospuesto' : 'Volver a revisar mis pasos', 'quiet-button', () => {
      if (snoozed.length) {
        for (const id of snoozed) state = transitionTask(state, id, 'pending');
      } else state = { ...state, tasks: {} };
      persist();
      renderAll();
    }));
  }
  $('#today-next').replaceChildren(content);
  renderSaved();
}

function updateTask(id, status) {
  state = transitionTask(state, id, status);
  persist();
  renderAll();
}

function renderSaved() {
  const garden = GARDENS.find((g) => g.id === state.savedGardenId);
  const current = node('div', 'card-body saved-item');
  if (garden) {
    const result = evaluateGarden(garden, state.profile, selectedDay);
    current.append(node('h3', 'card-title', garden.name), node('p', '', dayNames[selectedDay] + ' · ' + result.reason));
  } else {
    current.append(node('h3', 'card-title', 'Encuentra tu guardería'), node('p', '', 'Compara las opciones según tu trayecto y la hora a la que entras a trabajar.'));
  }
  current.append(button(garden ? 'Revisar mi opción' : 'Comparar guarderías', 'secondary-button', () => visit('guarderias')));
  $('#today-saved').replaceChildren(current);
}

function fact(label, value) {
  const line = node('div', 'garden-fact');
  line.append(node('dt', '', label), node('dd', '', value));
  return line;
}

function renderGardens() {
  const select = $('#day-select');
  select.replaceChildren(...dayKeys.map((key) => new Option(dayNames[key], key)));
  select.value = selectedDay;
  const ranked = GARDENS.map((garden) => ({ garden, result: evaluateGarden(garden, state.profile, selectedDay) }));
  const priority = { fit: 0, unknown: 1, 'no-fit': 2 };
  function commute(result) {
    if (result.travelToGarden == null || result.travelToWork == null) return Infinity;
    return result.travelToGarden + result.travelToWork;
  }
  ranked.sort((a, b) => priority[a.result.status] - priority[b.result.status] ||
    commute(a.result) - commute(b.result) || (b.result.marginMinutes ?? 0) - (a.result.marginMinutes ?? 0));
  const matching = ranked.filter(({ result }) => result.status === 'fit').length;
  $('#schedule-summary').textContent = dayNames[selectedDay] + ' · Entras a las ' + state.profile.schedule[selectedDay] + '.';
  $('#gardens-status').textContent = matching
    ? matching + (matching === 1 ? ' opción encaja' : ' opciones encajan') + ' con tu entrada. Se muestra primero el trayecto más corto entre las compatibles.'
    : 'Con los datos actuales, ninguna opción tiene llegada a tiempo confirmada.';
  const cards = ranked.map(({ garden, result }) => {
    const card = node('article', 'garden-card');
    const label = { fit: 'Alcanzas a llegar', 'no-fit': 'No encaja', unknown: 'Por verificar' }[result.status];
    const saved = state.savedGardenId === garden.id;
    card.append(node('span', 'status-pill ' + ({ fit: 'fit', 'no-fit': 'not-fit', unknown: 'uncertain' })[result.status], label));
    card.append(node('h3', 'card-title', garden.name), node('p', 'meta', garden.area));
    card.append(node('p', 'reason', result.reason));
    const facts = node('dl', 'garden-facts');
    facts.append(fact('Abre a las', garden.opensAt));
    if (result.arrivalTime) facts.append(fact('Llegada al trabajo', result.arrivalTime));
    facts.append(fact('Cupo de ejemplo', capacityLabel(garden)));
    if (garden.capacity?.asOf) {
      const date = new Date(garden.capacity.asOf + 'T12:00:00Z');
      if (Number.isFinite(date.getTime())) facts.append(fact('Fecha del dato', date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })));
    }
    if (result.travelToGarden != null && result.travelToWork != null) {
      facts.append(fact('Recorrido estimado', result.travelToGarden + ' min desde casa + ' + result.travelToWork + ' min al empleo'));
    }
    card.append(facts);
    const controls = node('div', 'garden-actions');
    const toggle = button(saved ? 'Quitar de guardadas' : 'Guardar esta opción', saved ? 'quiet-button' : 'secondary-button', () => {
      state = { ...state, savedGardenId: saved ? null : garden.id };
      persist();
      renderAll();
      $('#gardens-status').textContent = saved ? 'Opción retirada de tus guardadas.' : garden.name + ' quedó guardada. El cupo debe confirmarse.';
    });
    toggle.setAttribute('aria-pressed', String(saved));
    controls.append(toggle);
    card.append(controls);
    return card;
  });
  $('#gardens-list').replaceChildren(...cards);
}

function renderProfile() {
  const form = $('#profile-form');
  for (const key of ['childName', 'birthDate', 'homeZone', 'workZone']) {
    form.elements.namedItem(key).value = state.profile[key];
  }
  const insurance = form.elements.namedItem('usesIMSS');
  if (insurance) insurance.checked = state.profile.usesIMSS !== false;
  form.elements.namedItem('birthDate').max = DEMO_DATE;
  const inputs = dayKeys.map((key) => {
    const label = node('label', 'weekday-row');
    const input = node('input', 'day-input');
    input.name = 'schedule-' + key;
    input.type = 'time';
    input.required = true;
    input.value = state.profile.schedule[key];
    label.append(node('span', 'day-label', dayNames[key]), input);
    return label;
  });
  $('#workdays').replaceChildren(...inputs);
}

function renderAll() {
  renderHome();
  renderGardens();
  if (storageUnavailable) $('#ask-status').textContent = 'Los cambios duran esta sesión. El navegador no permitió guardarlos en este equipo.';
}

function resetProposal() {
  proposal = null;
  $('#interpretation').replaceChildren();
  $('#interpretation').hidden = true;
}

function presentProposal(changes, mode) {
  proposal = changes;
  const box = node('div', 'proposal');
  box.append(node('h3', 'card-title', '¿Actualizo tu horario?'));
  const list = node('ul', 'summary-days');
  for (const [key, time] of Object.entries(changes)) list.append(node('li', '', dayNames[key] + ' · ' + state.profile.schedule[key] + ' → ' + time));
  box.append(list);
  const actions = node('div', 'proposal-actions');
  actions.append(button('Confirmar y comparar', 'primary-button', () => {
    if (!proposal) return;
    selectedDay = Object.keys(proposal)[0];
    state = { ...state, profile: { ...state.profile, schedule: { ...state.profile.schedule, ...proposal } } };
    persist();
    resetProposal();
    renderAll();
    $('#ask-status').textContent = 'Horario actualizado.';
    visit('guarderias');
  }));
  actions.append(button('Descartar', 'quiet-button', () => {
    resetProposal();
    $('#ask-status').textContent = 'Conservé tu horario anterior.';
  }));
  box.append(actions);
  $('#interpretation').hidden = false;
  $('#interpretation').replaceChildren(box);
  $('#ask-status').textContent = mode === 'model' ? 'Interpretado con el modelo local.' : 'Interpretado con las reglas de la demo.';
}

async function ask(text) {
  text = text.trim();
  if (!text) return;
  const simpleReply = /^(?:(?:por|de)\s+la\s+)?(mañana|tarde|noche|am|pm|a\.?\s*m\.?|p\.?\s*m\.?)\s*[.!]?$/i.exec(text);
  if (clarification && simpleReply) {
    const period = (/^(mañana|tarde|noche)$/i.test(simpleReply[1]) ? 'de la ' : '') + simpleReply[1];
    const timeMention = /\b(?:a\s+las?\s+|desde\s+las?\s+|entro\s+)(?:\d{1,2}(?::\d{2})?|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?:\s+y\s+(?:media|cuarto))?\b/gi;
    const mentions = [...clarification.matchAll(timeMention)];
    if (mentions.length === 1) text = clarification.replace(timeMention, (match) => match + ' ' + period);
    else {
      $('#ask-status').textContent = 'Escribe el día y la hora completos, por ejemplo: «el martes entro a las ocho de la mañana».';
      $('#ask').select();
      return;
    }
  }
  clarification = '';
  const counter = ++requestNumber;
  resetProposal();
  $('#ask-status').textContent = 'Revisando tu pregunta…';
  try {
    const response = await fetch('/api/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, schedule: state.profile.schedule }),
      signal: AbortSignal.timeout(35000),
    });
    if (!response.ok) throw new Error('unavailable');
    const data = await response.json();
    if (counter !== requestNumber) return;
    if (data.question) {
      clarification = text;
      $('#ask-status').textContent = data.question;
      $('#ask').focus();
      $('#ask').select();
      return;
    }
    const updates = Object.fromEntries(dayKeys.filter(k => timePattern.test(data.changes?.[k]) && state.profile.schedule[k] !== data.changes[k]).map(k => [k, data.changes[k]]));
    if (Object.keys(updates).length) return presentProposal(updates, data.mode);
    const wantsPaperwork = /tr[aá]mite|beneficiari|adelant|pendiente|\balta\b|preparar/i.test(text);
    const wantsComparison = /qu[eé] guarder[ií]a me|cu[aá]l (?:guarder[ií]a|me)|compar|opciones|buscar guarder/i.test(text);
    if (wantsPaperwork && !wantsComparison) {
      $('#ask-status').textContent = nextAction(state)?.title || 'Tus pasos ya están revisados.';
      $('#today-next').scrollIntoView({ block: 'center' });
    } else if (/guarder|horar|trabaj|entro|llegar|opci[oó]n|opciones|trayecto|entrada|cu[aá]l/i.test(text) ||
        /^(?:[¿?¡!\s]*y\s+)?[¿?¡!\s]*(?:(?:el|los)\s+)?(?:lunes|martes|miercoles|jueves|viernes)[?.!\s]*$/.test(normalize(text)) ||
        Object.keys(data.changes ?? {}).length) {
      const mentioned = dayKeys.find(k => normalize(text).includes(normalize(dayNames[k])));
      if (mentioned) selectedDay = mentioned;
      renderAll();
      if (wantsPaperwork) {
        const action = nextAction(state);
        if (action) $('#gardens-status').append(document.createTextNode(' También puedes adelantar este paso: ' + action.title + '.'));
      }
      $('#ask-status').textContent = 'Usé tu horario actual para hacer la comparación.';
      visit('guarderias');
    } else {
      $('#ask-status').textContent = 'En esta demo puedo comparar guarderías, revisar un cambio de horario o mostrarte el siguiente trámite.';
    }
  } catch {
    if (counter === requestNumber) $('#ask-status').textContent = 'No pude interpretar la frase. Puedes editar tu horario en Mi perfil y comparar desde Guarderías.';
  }
}

document.addEventListener('click', (event) => {
  const nav = event.target.closest('[data-nav]');
  if (nav) {
    event.preventDefault();
    visit(nav.dataset.nav);
    return;
  }
  const chip = event.target.closest('[data-query]');
  if (chip) {
    $('#ask').value = chip.dataset.query;
    ask(chip.dataset.query);
  }
});

$('#ask-form').addEventListener('submit', (e) => { e.preventDefault(); ask($('#ask').value); });
$('#day-select').addEventListener('change', (e) => {
  selectedDay = e.target.value;
  renderGardens();
  renderSaved();
});
$('#profile-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const name = String(data.get('childName') || '').trim();
  if (!name) {
    $('#save-profile-status').textContent = 'Escribe un apodo para guardar el perfil.';
    return;
  }
  const profile = { ...state.profile, childName: name };
  if (form.elements.namedItem('usesIMSS')) profile.usesIMSS = data.has('usesIMSS');
  for (const key of ['birthDate', 'homeZone', 'workZone']) profile[key] = String(data.get(key)).trim();
  profile.schedule = Object.fromEntries(dayKeys.map((key) => [key, String(data.get('schedule-' + key))]));
  requestNumber++;
  clarification = '';
  resetProposal();
  state = { ...state, profile };
  persist();
  renderAll();
  $('#save-profile-status').textContent = storageUnavailable ? 'Cambios aplicados solo en esta sesión.' : 'Perfil guardado. Tus opciones ya están actualizadas.';
});
$('#reset-demo').addEventListener('click', () => {
  if (!window.confirm('¿Borrar los cambios guardados en este navegador y volver a la familia de ejemplo?')) return;
  requestNumber++;
  clarification = '';
  state = createInitialState();
  selectedDay = 'lun';
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* El estado en memoria ya fue reiniciado. */ }
  resetProposal();
  $('#ask').value = '';
  $('#ask-status').textContent = 'Demo reiniciada.';
  $('#save-profile-status').textContent = '';
  renderAll();
  renderProfile();
  visit('hoy');
});
window.addEventListener('hashchange', () => showView(location.hash.slice(1)));
resetProposal();
renderAll();
showView(location.hash.slice(1));
