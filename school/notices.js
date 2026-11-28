const fold = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = value => fold(value).replace(/[^a-z0-9]+/g, ' ').trim();
const months = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const weekdays = 'domingo lunes martes miercoles jueves viernes sabado'.split(' ');

export function localDay(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

export function validDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) return false;
  const epoch = Date.parse(day + 'T12:00:00Z');
  return Number.isFinite(epoch) && new Date(epoch).toISOString().slice(0, 10) === day;
}

function extractDay(text, receivedOn) {
  if (!validDay(receivedOn)) return '';
  const normalized = fold(text);
  const exact = normalized.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (exact) return validDay(exact[0]) ? exact[0] : '';
  const written = normalized.match(/\b(\d{1,2})\s+de\s+([a-z]+)(?:\s+(?:de(?:l)?\s+)?(\d{4}))?\b/);
  const numeric = normalized.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (written || numeric) {
    const match = written || numeric;
    const month = written ? months.indexOf(match[2]) + 1 : Number(match[2]);
    const day = [match[3] || receivedOn.slice(0,4), String(month).padStart(2,'0'), match[1].padStart(2,'0')].join('-');
    return validDay(day) ? day : '';
  }
  const base = new Date(receivedOn + 'T12:00:00Z');
  let offset;
  if (/\bpasado manana\b/.test(normalized)) offset = 2;
  else if (/\bmanana\b/.test(normalized.replace(/\b(?:de|por) la manana\b/g, ''))) offset = 1;
  else if (/\bhoy\b/.test(normalized)) offset = 0;
  else {
    const day = weekdays.findIndex(d => normalized.includes(d));
    if (day < 0) return '';
    offset = (day - base.getUTCDay() + 7) % 7;
    if (!offset && /\bproximo\b/.test(normalized)) offset = 7;
  }
  base.setUTCDate(base.getUTCDate() + offset);
  return base.toISOString().slice(0,10);
}

function attribution(text, children, selectedId) {
  const tokens = new Set(words(text).split(' '));
  const names = children.map(child => ({id:child.id, parts:words(child.name).split(' ').filter(Boolean)}));
  const named = names.filter(({parts}) => parts.length && tokens.has(parts[0]));
  if (named.length === 1) return named[0].id === selectedId ? 'selected' : 'other';
  if (named.length > 1) return 'ambiguous';
  const surnames = names.filter(({parts}) => parts.slice(1).some(part => tokens.has(part)));
  return surnames.length ? 'ambiguous' : 'unspecified';
}

function extractGate(text) {
  const gates = [...text.matchAll(/\bpuerta\s+([a-z]\b|\d{1,3}\b|principal\b|lateral\b|norte\b|sur\b|oriente\b|poniente\b)/gi)];
  const abbreviatedChange = text.match(/\bpuerta\s+(?:[a-z]|\d+)\s+a\s+(?:la\s+)?([a-z]\b|\d{1,3}\b)/i);
  const gate = abbreviatedChange?.[1] || gates.at(-1)?.[1] || '';
  return gate.length === 1 ? gate.toUpperCase() : gate.toLowerCase();
}

export function analyzeNotice({text, child, children = [child], receivedOn = localDay(), source = 'texto', selection = null}) {
  const original = String(text ?? '').trim().slice(0, 5000);
  const sentences = original.replace(/^(?:(?:reenviado(?: muchas veces)?|fwd|fw)\s*[:\n]\s*)+/i,'').match(/[^.!?\n]+[.!?]?/g) || [];
  const statements = sentences.map(line => line.trim()).filter(line => line && !/[¿?]/.test(line));
  const simple = statements.find(line => /salida|recog|recoj|recib|traer|llevar|entregar|presentar|necesita|favor de|material|uniforme|reuni[oó]n/i.test(line)) || '';
  const grounded = selection?.mode === 'model' && typeof selection.quote === 'string' && selection.quote.trim() && original.includes(selection.quote);
  const actionable = grounded && ['salida','encargo'].includes(selection.kind) && !/[¿?]/.test(selection.quote);
  // Retain the whole source sentence so a short model quote cannot omit
  // the weekday, addressee or destination of a correction.
  const evidence = actionable ? statements.find(line => line.includes(selection.quote)) || selection.quote : simple;
  const kind = actionable ? selection.kind : /\b(?:salida|recog\w*|recoj\w*)\b/i.test(evidence) ? 'salida' : 'encargo';
  return {
    childId: child.id, childMatch: attribution(original, children, child.id), original, source, receivedOn,
    question: !evidence && (/[¿?]/.test(original) || (grounded && selection.kind === 'pregunta')), evidence, kind,
    uncertain: Boolean(grounded && selection.kind === 'incierto') || new Set(statements.map(extractGate).filter(Boolean)).size > 1,
    mode: grounded ? 'modelo local' : 'lectura por reglas',
    date: extractDay(evidence || original, receivedOn), gate: kind === 'salida' ? extractGate(evidence) : '',
    instruction: evidence, correction: /correcci[oó]n|se corrige|cambi[óoa]|ahora|en lugar de/i.test(evidence),
  };
}

export function emptyNotices() {
  return {version:1, documents:[], actions:[]};
}

function fingerprint(draft) {
  const text = words(draft.original.replace(/^(?:(?:reenviado(?: muchas veces)?|fwd|fw)\s*[:\n]\s*)+/i,''));
  return [draft.childId, text, words(draft.evidence), draft.date].join('|');
}

export function reviewNotice(state, draft, explicitTarget = '') {
  if (!draft.childId || !draft.original || !draft.instruction?.trim() || !draft.evidence?.trim() || !draft.original.includes(draft.evidence) ||
      !validDay(draft.date) || draft.childMatch === 'other' || draft.question || !['salida','encargo'].includes(draft.kind)) return {status:'incomplete'};
  const signature = fingerprint(draft);
  const duplicate = state.documents.find(doc => doc.childId === draft.childId && (doc.fingerprint === signature ||
    fingerprint({childId:doc.childId,original:doc.original,evidence:doc.observation.evidence,date:doc.observation.date}) === signature));
  if (duplicate) return {status:'duplicate', action:state.actions.find(a => a.id === duplicate.actionId)};
  const familyActions = state.actions.filter(action => action.childId === draft.childId);
  const target = explicitTarget ? familyActions.find(action => action.id === explicitTarget) :
    draft.kind === 'salida' ? familyActions.find(action => action.kind === 'salida' && action.date === draft.date) :
    familyActions.find(action => action.kind === draft.kind && action.date === draft.date && words(action.instruction) === words(draft.instruction));
  if (explicitTarget && !target) return {status:'incomplete'};
  return target ? {status:'existing', action:target} : {status:'new'};
}

function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2,'0')).join('');
}

export function confirmNotice(state, draft, {targetId = '', replaceVersion = '', confirmedFor, makeId = newId, now = new Date().toISOString()} = {}) {
  const review = reviewNotice(state,draft,targetId);
  if (review.status === 'duplicate' || review.status === 'incomplete') return {state,...review};
  if (draft.childId !== confirmedFor) return {state,status:'confirm-child'};
  if (review.action && replaceVersion !== review.action.documentId) return {state,status:'conflict',action:review.action};
  const actionId = review.action?.id ?? makeId();
  const documentId = makeId();
  const doc = {id:documentId, childId:draft.childId, actionId, original:draft.original, source:draft.source,
    receivedOn:draft.receivedOn, fingerprint:fingerprint(draft), observation:{evidence:draft.evidence, instruction:draft.instruction.trim(), date:draft.date, kind:draft.kind, gate:draft.gate},
    confirmation:{at:now, childId:confirmedFor}};
  const action = {id:actionId, childId:draft.childId, date:draft.date, kind:draft.kind, instruction:draft.instruction.trim(),
    gate:draft.kind === 'salida' ? draft.gate.trim() : '', documentId, confirmedAt:now};
  return {state:{...state, documents:[...state.documents,doc], actions:[...state.actions.filter(a => a.id !== actionId),action]},action,status:'saved'};
}

export function familyDraft(actions, {child, date, person, mode}) {
  const selected = actions.filter(a => a.childId === child.id && a.date === date);
  if (!selected.length || !person?.trim()) return '';
  const caregiver = person.trim();
  const renderedDay = new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
  const pickup = selected.find(a => a.kind === 'salida');
  const errands = selected.filter(a => a.kind !== 'salida');
  const plans = [];
  if (pickup) plans.push(pickup.gate ? 'La salida es por la puerta '+pickup.gate+'.' : pickup.instruction);
  plans.push(...errands.map(a => a.instruction));
  if (mode === 'cuento') {
    const sentences=['¿Jugamos a contar el día del '+renderedDay+', '+child.name+'?', 'Cuando llegue la hora de salir, ¿quién irá por ti? ¡'+caregiver+'!'];
    if (pickup) sentences.push(pickup.gate ? '¿Y por dónde será la salida? Por la puerta '+pickup.gate+'.' : pickup.instruction);
    if (errands.length) sentences.push('La escuela también dejó este mensaje:',...errands.map(a=>a.instruction));
    sentences.push('Ahora te toca a ti: ¿cómo empieza la historia?');
    return sentences.join(' ');
  }
  return ['Relevo de '+child.name+' · '+renderedDay, 'Recoge: '+caregiver+'.', ...plans].join('\n');
}
