const week = ['lun', 'mar', 'mie', 'jue', 'vie'];
const names = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'];
const words = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];
const digits = '(?:[0-9]{1,2}|' + words.join('|') + '|uno)';
const period = '(?:(?:de|por) la (?:manana|tarde|noche|madrugada)|am|pm)';
const timeExpression = new RegExp('(?:\\b(?:a las?|las?|es|desde las?)\\s+|(?=\\b\\d{1,2}:))(' + digits + ')(?::(\\d{2})|\\s+y\\s+(media|cuarto))?\\s*(' + period + ')?\\b', 'g');
const periodQuestion = '¿Esa hora de entrada es de la mañana o de la tarde/noche?';
const ownWork = /\b(entro|entraria|regreso a trabajar|vuelvo a trabajar|empiezo (?:a trabajar|mi (?:jornada|turno))|comienzo (?:a trabajar|mi (?:jornada|turno))|trabajo (?:a|desde|de)|mi (?:jornada|trabajo|turno|horario de (?:trabajo|entrada)|hora de entrada))\b/;
const uncertain = /\b(no|quiza|quizas|tal vez|a veces|depende|puede que|podria|entraria|supongamos|imagina|ejemplo|en vez de|ya no|antes entraba|esta semana|proximo|proxima|este (?:lunes|martes|miercoles|jueves|viernes)|si (?:entro|entrara|trabajo)|sabado|domingo)\b/;
const otherContext = /\b(guarderia|escuela|kinder|colegio|bebe|mi (?:hija|hijo|pareja|esposo|esposa|mama)|salgo|termino|recogo|recojo|salida|dejo a)\b/;
const noChange = () => ({changes: {}, explanation: 'No identifiqué un cambio explícito de tu hora de entrada al trabajo.'});
const clarify = (question = '¿Qué días y a qué hora entras habitualmente a trabajar?') => ({
  changes: {}, explanation: 'Necesito aclarar tu horario antes de proponer cambios.', question
});

export function isScheduleAnswer(answer) {
  return !!answer && ['rules', 'model'].includes(answer.mode) &&
    (answer.question === undefined || typeof answer.question === 'string') &&
    !!answer.changes && typeof answer.changes === 'object' && !Array.isArray(answer.changes) &&
    Object.entries(answer.changes).every(([key, value]) => week.includes(key) &&
      typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value));
}

function clean(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/\b([ap])\s*\.\s*m\.?/g, '$1m').replace(/[\t ]+/g, ' ').trim();
}
function clock(match) {
  const [, word, minutes, fraction, meridiem] = match;
  const hh = word === 'uno' ? 1 : /^\d/.test(word) ? Number(word) : words.indexOf(word);
  const mm = minutes ? Number(minutes) : fraction === 'media' ? 30 : fraction === 'cuarto' ? 15 : 0;
  if (hh < 0 || hh > 23 || mm > 59 || (meridiem && (hh < 1 || hh > 12))) return null;
  const explicit24 = hh === 0 || hh > 12 || (word.startsWith('0') && word.length === 2);
  if (!meridiem && !explicit24) return {ambiguous: true};
  const pm = meridiem && /tarde|noche|pm/.test(meridiem);
  const value = meridiem ? (hh % 12) + (pm ? 12 : 0) : hh;
  return String(value).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

export function completeSchedulePeriod(previous, reply) {
  if (previous?.question !== periodQuestion || typeof previous.text !== 'string') return null;
  const periodReply = /^(?:(?:por|de) la )?(manana|madrugada|tarde|noche|am|pm)[.!]?$/.exec(clean(reply));
  if (!periodReply) return null;
  const times = [...clean(previous.text).matchAll(timeExpression)];
  const originalTimes = [...previous.text.matchAll(new RegExp(timeExpression.source, 'gi'))];
  if (times.length !== 1 || !clock(times[0])?.ambiguous || originalTimes.length !== 1) {
    return {question: 'Escribe el día y la hora completos, por ejemplo «el martes entro a las ocho de la mañana».'};
  }
  const match = originalTimes[0];
  const end = match.index + match[0].trimEnd().length;
  const word = periodReply[1];
  const periodText = word === 'am' || word === 'pm' ? word : 'de la ' + (word === 'manana' ? 'mañana' : word);
  return {text: previous.text.slice(0, end) + ' ' + periodText + previous.text.slice(end)};
}
function weekdays(clause) {
  const range = /\b(lunes|martes|miercoles|jueves|viernes) (?:a|al|hasta(?: el)?) (lunes|martes|miercoles|jueves|viernes)\b/.exec(clause);
  const days = week.filter((_, i) => new RegExp('\\b' + names[i] + '\\b').test(clause));
  if (!range) return days;
  const lo = names.indexOf(range[1]), hi = names.indexOf(range[2]);
  return lo > hi ? null : [...new Set([...days, ...week.slice(lo, hi + 1)])];
}

export function readSchedule(text, evidence = '') {
  const normalized = clean(text);
  const grounded = clean(evidence);
  // A question about one's schedule does not itself establish a recurring work time.
  const questions = normalized.match(/[^.!?¿]*\?/g) || [];
  if (questions.some(q => ownWork.test(q))) return clarify();
  if ((ownWork.test(normalized) || grounded) &&
      /(?:^|[.!?¿;,])\s*(?:si |supongamos |imagina |por ejemplo|quizas? |tal vez |no se si |y si )/.test(normalized)) return clarify();
  const day = '(?:lunes|martes|miercoles|jueves|viernes)';
  const joinedDays = normalized
    .replace(new RegExp('(' + day + '),\\s*(?=(?:el |los )?' + day + ')', 'g'), '$1 y ')
    .replace(new RegExp('(' + day + '),\\s*(?=(?:entro|empiezo|comienzo|regreso|trabajo|mi |vuelvo)\\b)', 'g'), '$1 ');
  const withBoundaries = joinedDays.replace(new RegExp('\\s+y\\s+(?=(?:(?:el|los) )?' + day + '\\b)', 'g'), (joiner, at) => {
    const before = joinedDays.slice(0, at).split(/[.!?¿;,\n]/).pop();
    return [...before.matchAll(timeExpression)].length ? ';' : joiner;
  });
  // Keep substantive qualifications with the assertion. Independent questions can navigate in the controller.
  const clauses = withBoundaries.split(/[.!?¿;\n]+|,\s*|\b(?:excepto|salvo|pero)\s+(?=los |el |lunes|martes|miercoles|jueves|viernes)/)
    .map(s => s.trim()).filter(Boolean);
  let defaultTime;
  const specific = {};
  let seenWork = false;
  for (const clause of clauses) {
    const times = [...clause.matchAll(timeExpression)];
    const daySet = weekdays(clause);
    const hasWork = ownWork.test(clause);
    const contextFromPrevious = seenWork && daySet?.length;
    const relevant = hasWork || contextFromPrevious || (grounded.includes(clause) && times.length);
    if (!relevant) continue;
    if (otherContext.test(clause)) {
      if (hasWork && times.length) return clarify();
      continue;
    }
    if (uncertain.test(clause) || /^\s*(?:cuando|como|a que hora|que hora|que pasaria|que pasa)\b/.test(clause)
      || /\b(?:manana|hoy)\s+(?:entro|regreso|empiezo)/.test(clause)
      || /\b(?:menos|a partir (?:del?|de la)|cada dos|alternos|alternados)\b/.test(clause) || !daySet) return clarify();
    seenWork = true;
    if (times.length !== 1) return clarify();
    if (/\b(?:o|menos|treinta|veinte|quince|diez minutos)\b/.test(clause)) return clarify();
    const time = clock(times[0]);
    if (!time) return clarify();
    if (time.ambiguous) return clarify(periodQuestion);
    if (!daySet.length) {
      if (defaultTime && defaultTime !== time) return clarify();
      defaultTime = time;
    } else {
      for (const day of daySet) {
        if (specific[day] && specific[day] !== time) return clarify();
        specific[day] = time;
      }
    }
  }
  if (!seenWork) return noChange();
  if (defaultTime && !Object.keys(specific).length && names.some(name => normalized.includes(name))) return clarify();
  const changes = {...(defaultTime ? Object.fromEntries(week.map(d => [d, defaultTime])) : {}), ...specific};
  return {changes, explanation: 'Reconocí la hora de entrada que indicaste. Revisa los días antes de actualizar tu horario.'};
}
