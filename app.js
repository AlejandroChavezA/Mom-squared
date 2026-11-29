import {dateKey,stageForChild} from './growth.js';
import {fillStageSelector, growthAnswer, openGrowthAction, renderGrowth, usesDaycare} from './growth-web.js';
import { DAYS, GARDENS } from './demo-data.js';
import { capacityLabel, evaluateGarden, gardenReplyLabel, GARDEN_REPLIES, nextAction, recordGardenReply, transitionTask } from './planner.js';

import {FAMILY_KEY, LEGACY_KEY, loadFamily, newMember, saveFamily} from './family/household.js';
import {attachDictation, cancelDictation} from './family/voice.js';
import {disableBackgroundPush, enableBackgroundPush, prepareBackgroundPush, syncBackgroundPush} from './family/push-client.js';
import {refreshDeviceReminders, updateReminders} from './family/reminders.js';
import {mountSchool, getSchoolActions, clearSchoolData, clearSchoolChild} from './school/ui.js';
import {mountExtras, clearExtrasData, clearChildExtras, showMomentsForRequest} from './extras/family.js';
import {isJobSearchIntent} from './extras/jobs-search.js';

const VALID_VIEWS = new Set(['hoy', 'guarderias', 'familia', 'perfil']);
const dayKeys = DAYS.map(day => day.key);
const dayNames = Object.fromEntries(DAYS.map(day => [day.key, day.label]));
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const $ = selector => document.querySelector(selector);
const local = {getItem: key => localStorage.getItem(key), setItem: (key,v) => localStorage.setItem(key,v), removeItem: key => localStorage.removeItem(key)};
async function openFamily() {
  const panel = $('#family-read-error');
  const retry = $('#retry-family-read');
  const surfaces = [...document.querySelectorAll('.app-shell, .bottom-nav, .skip-link')].filter(el => !el.hidden);
  while (true) {
    try {
      const loaded = loadFamily(local);
      panel.hidden = true;
      for (const el of surfaces) el.hidden = false;
      return loaded;
    } catch {
      for (const el of surfaces) el.hidden = true;
      panel.hidden = false;
      retry.focus();
      await new Promise(resolve => retry.addEventListener('click', resolve, {once:true}));
    }
  }
}
let family = await openFamily();
let state = family.members.find(member => member.id === family.active);
let selectedDay = state.lastDay;
let proposal = null;
let clarification = '';
let requestNumber = 0;
let storageUnavailable = false;
let retryRemoval = false;
let registration;
let refreshing = false;
let remindersChanged = false;
let gardenOrder = ['home','work'].includes(state.conversation) ? state.conversation : 'route';
let familyToolsFor;
let pendingMoment = '';

function persist(remove = false) {
  state.lastDay = selectedDay;
  family.members[family.members.findIndex(member => member.id === state.id)] = state;
  try {
    if (remove) {
      local.removeItem(LEGACY_KEY);
      local.removeItem(FAMILY_KEY);
    } else {
      saveFamily(local, family);
    }
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
  retryRemoval = remove && storageUnavailable;
  $('#family-write-error').hidden = !storageUnavailable;
}
$('#retry-family-write').addEventListener('click', () => {
  const removing = retryRemoval;
  persist(removing);
  if (storageUnavailable) return;
  renderGardens();
  const view = $('[data-view]:not([hidden])').dataset.view;
  const status = {hoy:'#ask-status', guarderias:'#gardens-status', perfil:'#save-profile-status', familia:'#reminder-status'};
  $(status[view]).textContent = removing ? 'Datos guardados eliminados.' : 'Cambios guardados en este navegador.';
});

function childOf(member) {
  return {id: member.id, name: member.profile.childName, birthDate: member.profile.birthDate, stageOverride:member.profile.stageOverride, stage:stageForChild(member.profile)};
}
const context = {getChild: () => childOf(state), getChildren: () => family.members.map(childOf), getProfile: () => state.profile};

function switchChild(id) {
  const child = family.members.find(member => member.id === id);
  if (!child || child === state) return;
  cancelDictation();
  state = child;
  family.active = child.id;
  requestNumber++;
  clarification = '';
  pendingMoment = '';
  selectedDay = state.lastDay;
  gardenOrder = ['home','work'].includes(state.conversation) ? state.conversation : 'route';
  resetProposal();
  $('#ask').value = '';
  for (const id of ['ask-status','save-profile-status','reminder-status']) $('#'+id).textContent = '';
  persist();
  renderAll();
  renderProfile();
  if (location.hash === '#familia') renderFamily();
}

function fillPickers() {
  for (const select of [$('#family-picker'), $('#child-picker')]) {
    select.replaceChildren(...family.members.map(member => new Option(member.profile.childName, member.id)));
    select.value = state.id;
  }
}

function renderFamily() {
  fillPickers();
  $('#family-intro').textContent = 'Avisos, actividades y apoyos para ' + state.profile.childName + '.';
  if (familyToolsFor !== state.id) {
    mountSchool($('#school-tools'), context);
    mountExtras($('#extra-tools'), context);
    familyToolsFor = state.id;
  }
  if (pendingMoment) {
    const text = pendingMoment; pendingMoment = '';
    showMomentsForRequest($('#extra-tools'), text);
  }
  renderReminders();
}
function renderReminders() {
  const items = updateReminders(state, getSchoolActions(state.id));
  const box = $('#family-reminders');
  const controls = node('div','family-row');
  controls.append(button(state.muted ? 'Reactivar avisos' : 'Silenciar avisos', 'secondary-button', () => {
    state.muted = !state.muted; persist(); renderReminders(); checkReminders();
  }));
  controls.append(button(state.notify ? 'Desactivar en este dispositivo' : 'Activar en este dispositivo', 'quiet-button', async () => {
    const id = state.id;
    if (state.notify) { state.notify = false; persist(); renderReminders(); checkReminders(); return; }
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      $('#reminder-status').textContent = 'Este navegador admite los recordatorios dentro de Mom². Para avisos del sistema prueba un navegador compatible con HTTPS.'; return;
    }
    try {
      const background = registration?.pushManager && await enableBackgroundPush(registration);
      const result = background || Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (id !== state.id) return;
      state.notify = result === 'granted';
      $('#reminder-status').textContent = state.notify ? (background ? 'Avisos activados, incluso con Mom² cerrada.' : 'Avisos activados mientras Mom² está abierta.') : 'Puedes consultar los recordatorios aquí.';
      persist(); renderReminders(); checkReminders();
    } catch { $('#reminder-status').textContent = 'El permiso no está disponible. Puedes consultar los avisos aquí.'; }
  }));
  box.replaceChildren(controls);
  if (!items.length) box.append(node('p','family-note','Aquí aparecerán los avisos escolares que confirmes con fecha.'));
  for (const item of items) {
    const line = node('div','family-row');
    line.append(node('span','',item.action.instruction + ' · ' + new Date(item.due).toLocaleString('es-MX', {dateStyle:'medium',timeStyle:'short'})));
    line.append(button('Posponer un día', 'quiet-button', () => {
      const until = new Date(Math.max(Date.now(),item.due)); until.setDate(until.getDate()+1);
      state.snoozes[item.key] = until.getTime(); state.sent = state.sent.filter(key => key !== item.key);
      persist(); renderReminders(); checkReminders();
    }));
    box.append(line);
  }
}
async function checkReminders() {
  if (refreshing) { remindersChanged = true; return; }
  refreshing = true;
  remindersChanged = false;
  try {
    if (!registration) return;
    if (!(await syncBackgroundPush(registration, family, getSchoolActions))) {
      await refreshDeviceReminders(family, getSchoolActions, registration, persist);
    }
  }
  catch { /* Los avisos siguen disponibles en Familia si el sistema revoca el permiso. */ }
  finally {
    refreshing = false;
    if (remindersChanged) queueMicrotask(checkReminders);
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
  if (view !== 'hoy') {
    requestNumber++;
    clarification = '';
    resetProposal();
    $('#ask-status').textContent = '';
  }
  for (const section of document.querySelectorAll('[data-view]')) {
    section.hidden = section.dataset.view !== view;
  }
  for (const link of document.querySelectorAll('[data-nav]')) {
    const active = link.dataset.nav === view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  cancelDictation();
  if (view === 'hoy') renderAll();
  if (view === 'perfil') renderProfile();
  if (view === 'familia') renderFamily();
  document.title = ({ hoy: 'Hoy', guarderias: usesDaycare(stageForChild(state.profile)) ? 'Guarderías' : 'Escuela', familia: 'Familia', perfil: 'Mi perfil' })[view] + ' · Mom²';
  window.scrollTo(0, 0);
}

function renderHome() {
  $('#greeting').textContent = 'Chihuahua, México';
  $('#hero-title').textContent = 'Hoy con ' + state.profile.childName;
  $('#hero-copy').textContent = 'Tus próximos pasos y las opciones de cuidado que se ajustan a tu día.';

  if (!usesDaycare(stageForChild(state.profile))) return;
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
  if (!usesDaycare(stageForChild(state.profile))) return;
  const garden = GARDENS.find((g) => g.id === state.savedGardenId);
  const current = node('div', 'card-body saved-item');
  if (garden) {
    const result = evaluateGarden(garden, state.profile, selectedDay, dateKey());
    current.append(node('h3', 'card-title', garden.name), node('p', '', dayNames[selectedDay] + ' · ' + result.reason));
    current.append(node('p', 'meta', gardenReplyLabel(state, garden.id)));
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

function replyControl(garden) {
  const group = node('div', 'garden-reply');
  const label = node('label', '', 'Respuesta de la sede para ' + state.profile.childName);
  const select = node('select');
  select.id = 'reply-' + garden.id;
  label.htmlFor = select.id;
  for (const [value, text] of Object.entries(GARDEN_REPLIES)) select.add(new Option(text, value));
  select.value = state.gardenReplies[garden.id]?.status || 'pending';
  const note = node('p', 'meta');
  const describe = () => {
    note.textContent = storageUnavailable
      ? 'El navegador solo pudo conservar este cambio durante la sesión.'
      : state.gardenReplies[garden.id] ? gardenReplyLabel(state, garden.id) : 'Anota aquí lo que te comunique la guardería.';
  };
  describe();
  note.setAttribute('role', 'status');
  select.addEventListener('change', () => {
    state = recordGardenReply(state, garden.id, select.value);
    persist();
    describe();
    renderSaved();
  });
  group.append(label, select, note);
  return group;
}

function rankGardens() {
  const ranked = GARDENS.map((garden) => ({ garden, result: evaluateGarden(garden, state.profile, selectedDay, dateKey()) }));
  const priority = { fit: 0, unknown: 1, 'no-fit': 2 };
  function commute(result) {
    if (result.travelToGarden == null || result.travelToWork == null) return Infinity;
    if (gardenOrder === 'home') return result.travelToGarden;
    if (gardenOrder === 'work') return result.travelToWork;
    return result.travelToGarden + result.travelToWork;
  }
  ranked.sort((a, b) => priority[a.result.status] - priority[b.result.status] ||
    commute(a.result) - commute(b.result) || (b.result.marginMinutes ?? 0) - (a.result.marginMinutes ?? 0));
  return ranked;
}

function renderGardens() {
  const select = $('#day-select');
  select.replaceChildren(...dayKeys.map((key) => new Option(dayNames[key], key)));
  select.value = selectedDay;
  const ranked = rankGardens();
  const matching = ranked.filter(({ result }) => result.status === 'fit').length;
  $('#schedule-summary').textContent = dayNames[selectedDay] + ' · Entras a las ' + state.profile.schedule[selectedDay] + '.';
  $('#gardens-status').textContent = matching
    ? matching + (matching === 1 ? ' opción encaja' : ' opciones encajan') + ' con tu entrada. ' + (({home:'Ordenadas por el tiempo desde casa.',work:'Ordenadas por la cercanía al empleo.',route:'Se muestra primero el trayecto más corto entre las compatibles.'})[gardenOrder])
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
    card.append(facts, replyControl(garden));
    const controls = node('div', 'garden-actions');
    const toggle = button(saved ? 'Quitar de guardadas' : 'Guardar esta opción', saved ? 'quiet-button' : 'secondary-button', () => {
      state = { ...state, savedGardenId: saved ? null : garden.id };
      persist();
      renderAll();
      $('#gardens-status').textContent = storageUnavailable ? 'El cambio solo se conserva durante esta sesión.'
        : saved ? 'Opción retirada de tus guardadas.' : garden.name + ' quedó guardada.';
    });
    toggle.setAttribute('aria-pressed', String(saved));
    controls.append(toggle);
    card.append(controls);
    return card;
  });
  $('#gardens-list').replaceChildren(...cards);
}

function renderProfile() {
  fillPickers();
  $('#memory-status').textContent = ({home:'Última búsqueda: cerca de casa.',work:'Última búsqueda: cerca del empleo.',route:'Última búsqueda: trayecto al trabajo.',school:'Última consulta: avisos escolares.',paperwork:'Última consulta: trámites.'})[state.conversation] || 'Aún no hay un asunto guardado.';
  const panel = $('#open-question-form');
  panel.hidden = !state.openQuestion;
  panel.elements.question.value = state.openQuestion;
  $('#delete-child').hidden = family.members.length < 2;
  const form = $('#profile-form');
  for (const key of ['childName', 'birthDate', 'homeZone', 'workZone']) {
    form.elements.namedItem(key).value = state.profile[key];
  }
  fillStageSelector(form,state.profile);
  const insurance = form.elements.namedItem('usesIMSS');
  if (insurance) insurance.checked = state.profile.usesIMSS !== false;
  form.elements.namedItem('birthDate').max = dateKey();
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
  renderGrowth(state,getSchoolActions(state.id),GARDENS.find(g=>g.id===state.savedGardenId)?.name);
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
  actions.append(button(usesDaycare(stageForChild(state.profile)) ? 'Confirmar y comparar' : 'Confirmar horario', 'primary-button', () => {
    if (!proposal) return;
    selectedDay = Object.keys(proposal)[0];
    state.conversation = gardenOrder;
    state = { ...state, profile: { ...state.profile, schedule: { ...state.profile.schedule, ...proposal } } };
    persist();
    resetProposal();
    renderAll();
    $('#ask-status').textContent = 'Horario actualizado.';
    if (usesDaycare(stageForChild(state.profile))) visit('guarderias');
  }));
  actions.append(button('Descartar', 'quiet-button', () => {
    resetProposal();
    $('#ask-status').textContent = 'Conservé tu horario anterior.';
  }));
  box.append(actions);
  $('#interpretation').hidden = false;
  $('#interpretation').replaceChildren(box);
  $('#ask-status').textContent = mode === 'model' ? 'alfre.si interpretó tu consulta con el modelo local.' : 'Interpretado con las reglas de la demo.';
}

function growthNavigate(id) { openGrowthAction(id,visit,renderFamily); }

function respondInContext(text) {
  const q = normalize(text);
  const stage = stageForChild(state.profile);
  const growth = growthAnswer(q,stage);
  let message, source, action, label;
  if (/\b(?:emergencia|no (?:puede respirar|respira)|ahogando|perdio el conocimiento|inconsciente)\b/.test(q)) {
    message = 'Si necesitas ayuda de emergencia en México, puedes llamar al 911.';
    source = ['Servicio nacional de emergencias', 'https://www.gob.mx/911/'];
    action = () => { location.href = 'tel:911'; };
    label = 'Llamar al 911';
  } else if (isJobSearchIntent(text)) {
    message = 'En ENCAJE puedes buscar vacantes por puesto, ciudad, modalidad y jornada.';
    source = ['Buscar empleo con ENCAJE', '/extras/empleo.html'];
  } else if (growth) {
    message=growth.message;source=growth.source;
    if (growth.action) {label=growth.action.title;action=()=>growthNavigate(growth.action.id);}
  } else if (/\btengo (?:\d+|cinco|diez|quince|veinte|treinta|sesenta) minutos?\b/.test(q)) {
    pendingMoment = text; visit('familia'); return true;
  } else if (/\b(?:cerca|cercana|cercano|cercanas) (?:de |del |a |a la |de mi |de la )?(?:mi )?(casa|empleo|trabajo)\b/.test(q)) {
    if (!usesDaycare(stage)) {growthNavigate('preescolar');return true;}
    gardenOrder = /\bcasa\b/.test(q) ? 'home' : 'work';
    state.conversation = gardenOrder;
    persist(); renderGardens(); visit('guarderias'); return true;
  } else if (/\bpor que\b/.test(q) && state.conversation) {
    if (state.conversation === 'school') {
      const actions = getSchoolActions(state.id);
      message = actions.length ? 'Usé los avisos escolares que confirmaste para ' + state.profile.childName + '. Puedes revisar el texto original en Familia.' : 'Todavía no hay avisos escolares confirmados para este perfil.';
      action = () => visit('familia'); label = 'Revisar avisos';
    } else if (state.conversation === 'paperwork') {
      const step = nextAction(state);
      message = 'Tu perfil indica ' + (state.profile.usesIMSS ? 'que usan el IMSS. ' : 'otro servicio médico. ') + step.detail;
      if (step.sourceUrl) source = [step.sourceLabel,step.sourceUrl];
    } else {
      const top = rankGardens().find(({result}) => result.status === 'fit');
      message = 'Comparé la edad de ' + state.profile.childName + ', tu salida desde ' + state.profile.homeZone +
        ', tu trabajo en ' + state.profile.workZone + ' y tu entrada el ' + dayNames[selectedDay].toLowerCase() +
        ' a las ' + state.profile.schedule[selectedDay] + '. ' + (top
          ? top.garden.name + ' aparece primero. ' + top.result.reason + ' Fuente de horarios y trayectos: ' + top.garden.sourceLabel + '.'
          : 'Ninguna sede tiene una llegada a tiempo confirmada en los ejemplos de Chihuahua.');
      action = () => visit('guarderias'); label = 'Ver comparación';
    }
  } else if (/\b(?:aviso|escuela|recoge|recogida|puerta|relevo|cuento)\b/.test(q) && !/\b(?:busco|buscar|cercana|inscri)/.test(q)) {
    const actions = getSchoolActions(state.id);
    state.conversation = 'school'; persist();
    message = actions.length ? actions.map(a => a.date + ' · ' + a.instruction).join(' / ') : 'Aún no hay avisos escolares confirmados para ' + state.profile.childName + '.';
    action = () => visit('familia'); label = 'Abrir avisos escolares';
  } else return false;
  requestNumber++; clarification = ''; resetProposal();
  $('#ask-status').textContent = message;
  const box = $('#interpretation');
  const buttons = node('div','action-links');
  if (action) buttons.append(button(label, 'secondary-button', action));
  if (source) buttons.append(sourceLink(...source));
  box.replaceChildren(buttons); box.hidden = !buttons.childElementCount;
  return true;
}

async function interpretSchedule(text, { isScheduleAnswer, readSchedule }) {
  try {
    const response = await fetch('/api/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, schedule: state.profile.schedule }),
      signal: AbortSignal.timeout(18000),
    });
    if (response.ok) {
      const data = await response.json();
      if (isScheduleAnswer(data)) return data;
    }
  } catch { /* Sin servidor, usa las reglas que se guardan con la app. */ }
  return { ...readSchedule(text), mode: 'rules' };
}

async function ask(text) {
  cancelDictation();
  text = text.trim();
  if (!text) return;
  const counter = ++requestNumber;
  resetProposal();
  if (respondInContext(text)) {
    clarification = '';
    return;
  }
  $('#ask-status').textContent = 'Revisando tu pregunta…';
  try {
    const interpreter = await import('./si/schedule.mjs');
    if (counter !== requestNumber) return;
    const reply = interpreter.completeSchedulePeriod(clarification, text);
    if (reply?.question) {
      $('#ask-status').textContent = reply.question;
      $('#ask').select();
      return;
    }
    if (reply?.text) text = reply.text;
    clarification = '';
    const data = await interpretSchedule(text, interpreter);
    if (counter !== requestNumber) return;
    if (data.question) {
      clarification = { text, question: data.question };
      $('#ask-status').textContent = data.question;
      $('#ask').focus();
      $('#ask').select();
      return;
    }
    const updates = Object.fromEntries(dayKeys.filter(k => timePattern.test(data.changes?.[k]) && state.profile.schedule[k] !== data.changes[k]).map(k => [k, data.changes[k]]));
    if (Object.keys(updates).length) return presentProposal(updates, data.mode);
    const wantsPaperwork = /tr[aá]mite|beneficiari|adelant|pendiente|\balta\b|preparar/i.test(text);
    const wantsComparison = /qu[eé] guarder[ií]a me|cu[aá]l (?:guarder[ií]a|me)|compar|opciones|buscar guarder/i.test(text);
    if (!usesDaycare(stageForChild(state.profile)) && !wantsComparison && /pendiente|opciones|horario|trabajo|llegar|trayecto/i.test(text)) {
      const stage=stageForChild(state.profile);
      $('#ask-status').textContent=stage.actions[0].detail;
      const box=$('#interpretation');
      box.replaceChildren(button(stage.actions[0].title,'secondary-button',()=>growthNavigate(stage.actions[0].id)));box.hidden=false;
    } else if (wantsPaperwork && !wantsComparison) {
      state.conversation = 'paperwork'; persist();
      $('#ask-status').textContent = nextAction(state)?.title || 'Tus pasos ya están revisados.';
      $('#today-next').scrollIntoView({ block: 'center' });
    } else if (/guarder|horar|trabaj|entro|llegar|opci[oó]n|opciones|trayecto|entrada/i.test(text) ||
        /^(?:[¿?¡!\s]*y\s+)?[¿?¡!\s]*(?:(?:el|los)\s+)?(?:lunes|martes|miercoles|jueves|viernes)[?.!\s]*$/.test(normalize(text)) ||
        Object.keys(data.changes ?? {}).length) {
      const mentioned = dayKeys.find(k => normalize(text).includes(normalize(dayNames[k])));
      if (mentioned) selectedDay = mentioned;
      state.conversation = gardenOrder; persist();
      renderAll();
      if (wantsPaperwork) {
        const action = nextAction(state);
        if (action) $('#gardens-status').append(document.createTextNode(' También puedes adelantar este paso: ' + action.title + '.'));
      }
      $('#ask-status').textContent = 'Usé tu horario actual para hacer la comparación.';
      visit('guarderias');
    } else {
      $('#ask-status').textContent = 'No tengo una fuente suficiente para responder esa pregunta. Puedes revisar tus avisos en Familia o los pasos del IMSS en Hoy.';
      const box = $('#interpretation');
      box.replaceChildren(button(state.openQuestion ? 'Reemplazar mi pregunta pendiente' : 'Guardar como pregunta pendiente', 'secondary-button', () => {
        state.openQuestion = text.slice(0,1200);
        persist(); resetProposal();
        $('#ask-status').textContent = 'Pregunta pendiente. Puedes editarla o borrarla en Mi perfil.';
      }));
      box.hidden = false;
    }
  } catch {
    if (counter === requestNumber) $('#ask-status').textContent = 'No pude interpretar la frase. Puedes editar tu horario en Mi perfil y comparar desde Guarderías.';
  }
}

document.addEventListener('click', (event) => {
  if (event.target.closest('.skip-link')) {
    event.preventDefault(); $('#main').focus(); return;
  }
  const growth=event.target.closest('[data-growth-action]');
  if (growth) {growthNavigate(growth.dataset.growthAction);return;}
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

$('#show-care-comparison').addEventListener('click',()=>{
  $('#care-history').dataset.showComparison='yes';
  $('#care-comparison').hidden=false;
  $('#care-comparison').scrollIntoView({block:'start'});
});
$('#growth-projects').addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target;
  if (!['aprendizaje','autonomia'].includes(form.dataset.project)) return;
  const value=form.elements.agreement.value.trim();
  state.growthPlans={...state.growthPlans,[form.dataset.project]:value};
  persist();
  form.querySelector('[role=status]').textContent=storageUnavailable ? 'Cambio disponible en esta sesión.' : value ? 'Acuerdo guardado.' : 'Acuerdo eliminado.';
});
$('#ask-form').addEventListener('submit', (e) => { e.preventDefault(); ask($('#ask').value); });
$('#ask').addEventListener('input', () => {
  requestNumber++;
  resetProposal();
  $('#ask-status').textContent = '';
});
$('#day-select').addEventListener('change', (e) => {
  selectedDay = e.target.value;
  state.conversation = gardenOrder; persist();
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
  const profile = { ...state.profile, childName: name, stageOverride: String(data.get('stageOverride') || ''), familyPriority:String(data.get('familyPriority') || '') };
  if (form.elements.namedItem('usesIMSS')) profile.usesIMSS = data.has('usesIMSS');
  for (const key of ['birthDate', 'homeZone', 'workZone']) profile[key] = String(data.get(key)).trim();
  profile.schedule = Object.fromEntries(dayKeys.map((key) => [key, String(data.get('schedule-' + key))]));
  requestNumber++;
  clarification = '';
  resetProposal();
  state = { ...state, profile };
  familyToolsFor = null;
  persist();
  renderAll();
  $('#save-profile-status').textContent = storageUnavailable ? 'Cambios aplicados solo en esta sesión.' : 'Perfil guardado. Tus opciones ya están actualizadas.';
});
$('#reset-demo').addEventListener('click', async () => {
  if (!window.confirm('¿Borrar los cambios guardados en este navegador y volver a la familia de ejemplo?')) return;
  requestNumber++;
  clarification = '';
  try { await disableBackgroundPush(registration); await clearExtrasData(); }
  catch { $('#save-profile-status').textContent = 'Quedó un servicio compartido por desconectar. Vuelve a intentar con conexión para terminar el borrado.'; return; }
  cancelDictation();
  clearSchoolData();
  family = loadFamily({getItem: () => null});
  state = family.members[0];
  gardenOrder = 'route';
  familyToolsFor = null;
  pendingMoment = '';
  selectedDay = 'lun';
  persist(true);
  resetProposal();
  $('#ask').value = '';
  $('#ask-status').textContent = 'Demo reiniciada.';
  $('#save-profile-status').textContent = '';
  renderAll();
  renderProfile();
  visit('hoy');
});
$('#open-question-form').addEventListener('submit', e => {
  e.preventDefault();
  state.openQuestion = e.currentTarget.elements.question.value.trim().slice(0,1200);
  persist(); renderProfile();
  $('#save-profile-status').textContent = 'Pregunta actualizada.';
});
$('#forget-question').addEventListener('click', () => {
  state.openQuestion = ''; persist(); renderProfile();
  $('#save-profile-status').textContent = 'Pregunta eliminada.';
});
$('#delete-child').addEventListener('click', async () => {
  if (family.members.length < 2 || !window.confirm('¿Eliminar el perfil de ' + state.profile.childName + ', sus avisos, recuerdos y enlaces de ayuda?')) return;
  const id = state.id;
  try { await clearChildExtras(id); }
  catch { $('#save-profile-status').textContent = 'Queda un enlace por revocar. Reintenta con conexión.'; return; }
  clearSchoolChild(id);
  family.members = family.members.filter(member => member.id !== id);
  switchChild(family.members[0].id);
  checkReminders();
  $('#save-profile-status').textContent = 'Perfil eliminado.';
});
$('#forget-topic').addEventListener('click', () => {
  state.conversation = null; gardenOrder = 'route'; clarification = ''; requestNumber++;
  resetProposal(); $('#ask').value = ''; $('#ask-status').textContent = '';
  persist(); renderAll(); renderProfile();
});
$('#family-picker').addEventListener('change', e => switchChild(e.target.value));
$('#child-picker').addEventListener('change', e => switchChild(e.target.value));
$('#add-child-form').elements.birthDate.max = dateKey();
$('#add-child-form').addEventListener('submit', e => {
  e.preventDefault();
  const form = e.currentTarget;
  const name = form.elements.name.value.trim();
  if (!name || !form.reportValidity()) return;
  const id = [...crypto.getRandomValues(new Uint8Array(12))].map(n => n.toString(16).padStart(2,'0')).join('');
  const child = newMember(id, name, form.elements.birthDate.value, state.profile);
  family.members.push(child); switchChild(id);
  form.reset(); $('#add-child').open = false;
  $('#save-profile-status').textContent = 'Perfil creado.';
});
attachDictation($('#ask'), $('#home-dictation'));
window.addEventListener('mom2-school-change', () => { renderReminders(); persist(); checkReminders(); });
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(reg => { registration = reg; prepareBackgroundPush().catch(() => {}); checkReminders(); }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkReminders(); });
setInterval(checkReminders, 60000);
let renderedDate = dateKey();
function refreshAge() {
  const today=dateKey();
  if (today===renderedDate) return;
  renderedDate=today;
  familyToolsFor=null;
  $('#add-child-form').elements.birthDate.max=today;
  renderAll();
  if (location.hash==='#familia') renderFamily();
  if (location.hash==='#perfil') renderProfile();
}
setInterval(refreshAge,60000);
document.addEventListener('visibilitychange',()=>{if (!document.hidden) refreshAge();});
window.addEventListener('hashchange', () => showView(location.hash.slice(1)));
resetProposal();
renderAll();
showView(location.hash.slice(1));
