import {sampleJobs, defaultConditions, matchJob} from './encaje-model.js';
const storageKey = 'mom2-encaje-v1';
const conditionsForm = document.querySelector('#conditions');
const feedbackForm = document.querySelector('#feedback');
const labels = {yes:'Compatible',unknown:'Por confirmar',conflict:'En conflicto',unfiltered:'Sin condiciones'};
const order = {yes:0,unknown:1,unfiltered:2,conflict:3};
let saved;
try {saved = JSON.parse(localStorage.getItem(storageKey) || '{}') || {};} catch {saved = {};}
function write() {try {localStorage.setItem(storageKey,JSON.stringify(saved));return true;} catch{return false;}}
function element(tag,text) {const node = document.createElement(tag);node.textContent = text;return node;}
function setFields(form,data) {
  for (const field of form.elements) if (Object.hasOwn(data,field.name)) {
    if (field.type === 'checkbox') field.checked = data[field.name] === true;
    else field.value = data[field.name];
  }
}
let prior = [];
function render(compare) {
  const entries = sampleJobs.map(job=>({job,...matchJob(job,saved.conditions)})).sort((a,b)=>order[a.state] - order[b.state]);
  const changed = entries.filter(({job,state})=>prior.some(r=>r.job.id === job.id && r.state !== state));
  if (compare) document.querySelector('#encaje-status').textContent = changed.length ? 'Cambió la compatibilidad de ' + changed.map(e=>e.job.title).join(', ') + '.' : 'Las vacantes conservan su clasificación.';
  const cards = entries.map(({job,state,results})=>{
    const card = element('article',''); card.className = 'form-card extra-offer';
    card.append(element('h3',job.title),element('p',job.company + ' · Oferta ficticia'),element('strong',labels[state]));
    for (const result of results) {
      const group = element('div',''); group.className = 'extra-result';
      group.append(element('h4',result.label + ' · ' + labels[result.state]),element('p',result.reason),element('blockquote',result.quote));
      if (result.question) group.append(element('p',result.question));
      card.append(group);
    }
    const source = element('details','');
    source.append(element('summary','Leer el anuncio y el trayecto de ejemplo'));
    const quotes = new Set([job.schedule.quote,job.mode.quote,job.pay.quote,job.commute.quote]);
    for (const quote of quotes) source.append(element('p',quote));
    card.append(source);
    return card;
  });
  document.querySelector('#offers').replaceChildren(...cards);
  prior = entries;
}
function load() {
  saved.conditions = {...defaultConditions,...saved.conditions};
  setFields(conditionsForm,saved.conditions);
  setFields(feedbackForm,saved.feedback || {});
  render(false);
}
conditionsForm.addEventListener('submit',event=>{
  event.preventDefault();
  const conditions = Object.fromEntries(new FormData(conditionsForm));
  conditions.remote = conditionsForm.elements.remote.checked;
  if (conditions.start && conditions.end && conditions.start >= conditions.end) {
    document.querySelector('#encaje-status').textContent = 'La hora de regreso debe ser posterior a la de salida para este turno diurno.';return;
  }
  saved.conditions = conditions;
  render(true);
  if (!write()) document.querySelector('#encaje-status').textContent += ' Puedes usar el resultado durante esta visita.';
});
feedbackForm.addEventListener('submit',event=>{
  event.preventDefault();
  const feedback = Object.fromEntries(new FormData(feedbackForm));
  const status = document.querySelector('#feedback-status');
  if (!feedback.candidate || !feedback.expected) {status.textContent = 'Elige una respuesta en cada campo.';return;}
  saved.feedback = feedback;
  status.textContent = write()?'Resultado guardado en este navegador.':'El navegador no permitió guardar el resultado.';
});
document.querySelector('#clear').addEventListener('click',()=>{
  try {localStorage.removeItem(storageKey);} catch {}
  saved = {}; feedbackForm.reset(); load();
  document.querySelector('#feedback-status').textContent = 'Se borraron tus respuestas y se restablecieron las condiciones.';
  document.querySelector('#encaje-status').textContent = '';
});
load();
