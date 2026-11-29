import { filterJobs, jobSearchLinks } from './jobs-search.js';
import { jobFitControls } from './job-fit-ui.js';

const form = document.querySelector('#buscador');
const status = document.querySelector('#search-status');
const list = document.querySelector('#job-list');
const more = document.querySelector('#more');
const retry = document.querySelector('#retry');
const portals = document.querySelector('#portal-links');
const pageSize = 8;
const modes = { remote: 'Remoto', hybrid: 'Híbrido', onsite: 'Presencial' };
const schedules = { part: 'Medio tiempo', full: 'Tiempo completo' };
let jobs = [];
let matches = [];
let filters = {};
let phase = 'loading';
let partial = false;
let shown = 0;

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function makeLink(text, url) {
  const link = element('a', text);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const arrow = element('span', '↗');
  arrow.setAttribute('aria-hidden', 'true');
  link.append(arrow);
  return link;
}

function jobCard(job) {
  const card = document.createElement('article');
  card.className = 'job-card';
  const facts = document.createElement('ul');
  facts.className = 'job-facts';
  facts.setAttribute('aria-label', 'Condiciones publicadas');
  for (const fact of [
    job.location || 'Ubicación sin publicar',
    modes[job.mode] || 'Modalidad sin publicar',
    schedules[job.schedule] || 'Jornada sin publicar',
  ]) {
    facts.append(element('li', fact));
  }
  const link = makeLink('Ver anuncio original', job.url);
  link.className = 'job-source';
  link.setAttribute('aria-label', 'Ver anuncio original de ' + job.title);
  card.append(
    element('p', job.company || 'Empresa sin publicar', 'job-company'),
    element('h3', job.title),
    facts,
    link,
    jobFitControls(job),
  );
  return card;
}

function appendPage() {
  const next = matches.slice(shown, shown + pageSize);
  const cards = next.map(jobCard);
  list.append(...cards);
  shown += next.length;
  more.hidden = shown >= matches.length;
  return cards;
}

function resultSummary() {
  let message;
  if (matches.length) {
    message = matches.length === 1 ? '1 vacante encontrada.' : matches.length + ' vacantes encontradas.';
    if (shown < matches.length) message += ' Mostrando ' + shown + '.';
  } else {
    message = jobs.length
      ? 'Ninguna vacante coincide con estos filtros. Prueba otra palabra, amplía la ubicación o busca en otros portales.'
      : 'Las fuentes consultadas no publican vacantes para México en este momento. Puedes buscar en otros portales.';
  }
  if (partial) message += ' Los resultados de algunas fuentes están incompletos.';
  return message;
}

function render() {
  const links = jobSearchLinks(filters).map(({ label, url }) => makeLink(label, url));
  portals.replaceChildren(...links);
  list.replaceChildren();
  shown = 0;
  more.hidden = true;
  retry.hidden = phase !== 'error' && !partial;
  if (phase === 'loading') {
    status.textContent = 'Consultando vacantes…';
  } else if (phase === 'error') {
    status.textContent = 'No se pudieron consultar las vacantes. Vuelve a intentar o continúa en otro portal con tus filtros.';
  } else {
    matches = filterJobs(jobs, filters);
    appendPage();
    status.textContent = resultSummary();
  }
}

function readFilters() {
  return Object.fromEntries(Array.from(new FormData(form), ([key, value]) => [key, value.trim()]));
}

function applyFilters() {
  filters = readFilters();
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(filters)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  window.history.replaceState(null, '', url);
  render();
}

async function load() {
  phase = 'loading';
  partial = false;
  render();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch('/api/empleos', { signal: controller.signal });
    if (!response.ok) throw new Error('No se pudo consultar el servicio.');
    const data = await response.json();
    if (!Array.isArray(data.jobs)) throw new Error('Respuesta incompleta.');
    jobs = data.jobs;
    partial = data.partial === true;
    phase = 'ready';
  } catch {
    phase = 'error';
  } finally {
    clearTimeout(timeout);
    render();
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  applyFilters();
  document.querySelector('#results-title').focus();
});
form.addEventListener('reset', (event) => {
  event.preventDefault();
  for (const name of Object.keys(filters)) form.elements.namedItem(name).value = '';
  applyFilters();
});
more.addEventListener('click', () => {
  const cards = appendPage();
  status.textContent = resultSummary();
  cards[0]?.querySelector('a')?.focus();
});
retry.addEventListener('click', load);

const params = new URLSearchParams(window.location.search);
for (const name of ['query', 'location', 'mode', 'schedule']) {
  if (params.has(name)) form.elements.namedItem(name).value = params.get(name);
}
filters = readFilters();
load();
