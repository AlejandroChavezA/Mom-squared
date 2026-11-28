import { STAGES, FAMILY_PRIORITIES, stageForChild, dateKey } from './growth.js';

const $ = (selector) => document.querySelector(selector);
export const usesDaycare = (stage) => stage.actions.some((action) => action.id === 'guarderias');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function actionButton(action, className = 'secondary-button') {
  const button = element('button', action.title, className);
  button.type = 'button';
  button.dataset.growthAction = action.id;
  return button;
}

function stageLabel(stage) {
  if (stage.source === 'sin-fecha') return 'Elige una etapa en Mi perfil.';
  return stage.title + (stage.source === 'familia' ? ' · elegida por la familia' : ' · sugerida por edad');
}

export function fillStageSelector(form, profile) {
  const priorities = form.elements.familyPriority;
  if (!priorities.options.length) {
    priorities.append(new Option('Sugerencias por etapa', ''));
    for (const p of FAMILY_PRIORITIES) priorities.append(new Option(p.label, p.id));
  }
  priorities.value = profile.familyPriority || '';
  const select = form.elements.stageOverride;
  if (!select.options.length) {
    select.append(new Option('Sugerir según la fecha de nacimiento', ''));
    for (const stage of STAGES) select.append(new Option(stage.title, stage.id));
  }
  select.value = profile.stageOverride || '';
  $('#stage-profile-summary').textContent = stageLabel(stageForChild(profile));
}

function schoolCard(action, buttonLabel = action.title) {
  const card = element('div', '', 'card-body');
  card.append(
    element('h3', action.title, 'card-title'),
    element('p', action.detail),
    actionButton({ ...action, title: buttonLabel })
  );
  return card;
}

function paintHome(state, stage, schoolActions) {
  const early = usesDaycare(stage);
  $('.today-view').classList.toggle('school-age', !early);
  $('#growth-stage-caption').textContent = stageLabel(stage);
  $('#hero-copy').textContent = stage.summary;
  $('#ask').placeholder = early
    ? 'Regreso al trabajo a las siete de la mañana. ¿Qué guardería me sirve?'
    : '¿Qué sigue para ' + state.profile.childName + ' en esta etapa?';
  $('#care-suggestions').hidden = !early;
  $('#stage-suggestions').replaceChildren(
    ...(early ? [] : stage.actions.slice(0, 2).map((a) => actionButton(a, 'growth-chip')))
  );
  $('#saved-title').textContent = early ? 'Guardería guardada' : 'Siguiente etapa';
  if (!early) {
    const current = schoolActions
      .filter((action) => action.date >= dateKey())
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const main = current
      ? {
          id: 'escuela',
          title: current.instruction,
          detail: 'Aviso escolar confirmado para el ' + current.date + '.',
        }
      : stage.actions[0];
    $('#today-next').replaceChildren(schoolCard(main, current ? 'Ver aviso original' : 'Abrir este paso'));
    if (stage.next)
      $('#today-saved').replaceChildren(schoolCard({ id: 'etapa', ...stage.next }, 'Ver mi etapa'));
    else {
      $('#saved-title').textContent = 'Plan familiar';
      $('#today-saved').replaceChildren(
        schoolCard(
          {
            id: 'familia',
            title: 'Acuerdos y avisos',
            detail: 'Consulta los planes que guardaron para ' + state.profile.childName + '.',
          },
          'Abrir Familia'
        )
      );
    }
  }
}

export function renderGrowth(state, schoolActions, careName) {
  const stage = stageForChild(state.profile);
  const early = usesDaycare(stage);
  paintHome(state, stage, schoolActions);
  for (const label of document.querySelectorAll('nav [data-nav="guarderias"] span'))
    label.textContent = early ? 'Guarderías' : 'Escuela';
  $('#gardens-title').textContent = early ? 'Guarderías' : 'Escuela';
  $('#gardens-intro').textContent = early
    ? 'Compara las opciones con la edad de tu peque, tu horario y el trayecto al trabajo.'
    : stageLabel(stage) + ' · ' + state.profile.childName;
  $('#growth-school').hidden = early;
  $('#growth-school-plan').hidden = early;
  const history = $('#care-history');
  const token = state.id + '|' + stage.id;
  if (history.dataset.profile !== token) {
    history.open = false;
    delete history.dataset.showComparison;
  }
  history.dataset.profile = token;
  history.hidden = early;
  $('#care-comparison').hidden = !early && history.dataset.showComparison !== 'yes';
  if (early) return;
  $('#growth-school-actions').replaceChildren(
    ...stage.actions.filter((a) => a.id !== 'preescolar').map((a) => actionButton(a))
  );
  $('#care-history-text').textContent = careName
    ? 'Sede guardada para ' + state.profile.childName + ': ' + careName + '.'
    : 'Este perfil no tiene una sede de cuidado guardada.';
  const projects = stage.actions.filter((action) => ['aprendizaje', 'autonomia'].includes(action.id));
  const list = $('#growth-projects');
  list.replaceChildren();
  for (const project of projects) {
    const form = element('form', '', 'growth-project');
    form.dataset.project = project.id;
    const label = element('label', project.title);
    const field = element('input');
    field.name = 'agreement';
    field.maxLength = 180;
    field.value = state.growthPlans?.[project.id] || '';
    field.placeholder =
      project.id === 'autonomia'
        ? 'Ej. preparar el material del martes'
        : 'Ej. descubrir cómo germina una semilla';
    label.append(field);
    const submit = element('button', 'Guardar acuerdo', 'secondary-button');
    submit.type = 'submit';
    const status = element('p', null, 'live-status');
    status.setAttribute('role', 'status');
    form.append(label, submit, status);
    list.append(form);
  }
}

function focusPanel(id) {
  const target = document.querySelector(id);
  if (!target) return;
  if (target.tagName === 'DETAILS') target.open = true;
  const heading = target.matches('input,textarea,button,select,h2')
    ? target
    : target.querySelector('summary,h2,h3,label input,button');
  if (heading) {
    if (!heading.matches('input,textarea,button,select,summary')) heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  target.scrollIntoView({ block: 'start' });
}

export function openGrowthAction(id, visit, showFamily) {
  if (id === 'historial') {
    visit('guarderias');
    $('#care-history').open = true;
    $('#care-history').dataset.showComparison = 'yes';
    $('#care-comparison').hidden = false;
    requestAnimationFrame(() => focusPanel('#care-history'));
    return;
  }
  if (id === 'tramites') {
    visit('hoy');
    requestAnimationFrame(() => focusPanel('#today-next'));
    return;
  }
  if (id === 'etapa') {
    visit('perfil');
    requestAnimationFrame(() => focusPanel('#stage-select'));
    return;
  }
  if (['preescolar', 'guarderias', 'aprendizaje', 'autonomia'].includes(id)) {
    visit('guarderias');
    if (id === 'preescolar') $('#growth-school').hidden = false;
    const target = ['aprendizaje', 'autonomia'].includes(id)
      ? '[data-project="' + id + '"]'
      : id === 'preescolar'
        ? '#growth-directory'
        : '#gardens-title';
    requestAnimationFrame(() => focusPanel(target));
    return;
  }
  showFamily();
  visit('familia');
  const handoff = document.querySelector('#school-tools .school-saved .school-panel:last-child')
    ? '#school-tools .school-saved .school-panel:last-child'
    : '#school-tools';
  const target = {
    juego: '[data-game]',
    relevo: handoff,
    salida: '[data-outing]',
    escuela: '#school-tools',
    familia: '#family-title',
  }[id];
  if (target) requestAnimationFrame(() => focusPanel(target));
}

export function growthAnswer(text, stage) {
  if (
    /preinscri|(?:inscri|entrar|busc).{0,30}(?:escuela|kinder|preescolar|primaria|secundaria)|\bpre[ -]?k\b|escuela.{0,15}cerca/.test(
      text
    )
  )
    return {
      message:
        'Puedes consultar planteles y turnos por municipio. La convocatoria de cada ciclo determina las fechas de ingreso.',
      action: { id: 'preescolar', title: 'Explorar escuelas' },
    };
  if (/\b(?:etapa|crecimiento|siguiente grado|que sigue)\b/.test(text)) {
    return {
      message: [stage.summary, stage.next?.detail].filter(Boolean).join(' '),
      action: { id: 'etapa', title: 'Revisar la etapa en mi perfil' },
    };
  }
  if (usesDaycare(stage)) return;
  if (/guarderia/.test(text))
    return {
      message: 'Puedes retomar la sede guardada y consultar las opciones de cuidado anteriores.',
      action: { id: 'historial', title: 'Ver historial de cuidado' },
    };
  if (/\bimss\b|\bbeneficiari/.test(text))
    return {
      message:
        'Consulta los requisitos oficiales del IMSS para el registro de tu familia en una unidad de medicina familiar.',
      source: ['Alta en Clínica o UMF · IMSS', 'https://www.imss.gob.mx/tramites/registro-umf'],
    };
  if (/\btramite/.test(text))
    return {
      message: 'En Escuela puedes consultar el sistema de Chihuahua para documentos escolares.',
      action: { id: 'preescolar', title: 'Abrir recursos escolares' },
    };
  if (/\b(?:proyecto|aprender|aprendizaje|autonomia|responsabilidad)\b/.test(text)) {
    const id = /autonomia|responsabilidad/.test(text) ? 'autonomia' : 'aprendizaje';
    const action =
      stage.actions.find((a) => a.id === id) ||
      stage.actions.find((a) => a.id === 'juego') ||
      stage.actions[0];
    return { message: action.detail, action };
  }
}
