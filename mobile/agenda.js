import { validDay } from '../school/notices.js';

export const TITLE_LIMIT = 160;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const dayIsValid = value => typeof value === 'string' && validDay(value);

export function reminderProblem(draft) {
  const { title, date, time = '' } = draft || {};
  if (typeof title !== 'string' || !title.trim()) return 'Escribe un título para el recordatorio.';
  if (title.trim().length > TITLE_LIMIT) return 'Usa hasta ' + TITLE_LIMIT + ' caracteres para el título.';
  if (!dayIsValid(date)) return 'Escribe una fecha válida con el formato AAAA-MM-DD.';
  if (time !== '' && (typeof time !== 'string' || !timePattern.test(time))) {
    return 'Escribe una hora de 00:00 a 23:59 o deja el campo vacío.';
  }
  return '';
}

function validReminder(item) {
  return item != null && typeof item.id === 'string' && item.id.trim().length > 0 &&
    typeof item.done === 'boolean' && !reminderProblem(item);
}

export function validAgenda(items) {
  if (!Array.isArray(items)) return false;
  const ids = new Set();
  for (const item of items) {
    if (!validReminder(item) || ids.has(item.id)) return false;
    ids.add(item.id);
  }
  return true;
}

export function addReminder(items, draft, id) {
  const { title, date, time = '' } = draft || {};
  const item = { id, title: typeof title === 'string' ? title.trim() : '', date, time, done: false };
  if (!validAgenda(items) || !validReminder(item) || items.some(row => row.id === id)) return items;
  return [...items, item];
}

export function setReminderDone(items, id, done) {
  if (typeof done !== 'boolean' || !validAgenda(items)) return items;
  const found = items.find(row => row.id === id);
  if (!found || found.done === done) return items;
  return items.map(row => row.id === id ? { ...row, done } : row);
}

export function removeReminder(items, id) {
  if (!validAgenda(items) || !items.some(row => row.id === id)) return items;
  return items.filter(row => row.id !== id);
}

// Inputs are local calendar dates. UTC arithmetic keeps day steps independent of daylight-saving time.
export function shiftAgendaDay(day, offset) {
  if (!dayIsValid(day) || !Number.isSafeInteger(offset)) return null;
  const cursor = new Date(day + 'T12:00:00Z');
  cursor.setUTCDate(cursor.getUTCDate() + offset);
  if (!Number.isFinite(cursor.getTime()) || cursor.getUTCFullYear() < 0 || cursor.getUTCFullYear() > 9999) {
    return null;
  }
  return cursor.toISOString().slice(0, 10);
}

export function agendaWeek(day) {
  if (!dayIsValid(day)) return [];
  const weekday = (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => shiftAgendaDay(day, index - weekday)).filter(Boolean);
}

export function agendaForDay(member, day) {
  if (!dayIsValid(day) || !member?.id) return [];
  const items = [];
  const personal = member.growth?.agenda;
  if (Array.isArray(personal)) {
    for (const item of personal) {
      if (item?.date === day && validReminder(item)) {
        items.push({ ...item, time: item.time || '', source: 'personal' });
      }
    }
  }
  // Only the current actions are confirmed. Documents can also contain superseded versions.
  const actions = member.growth?.schoolNotices?.actions;
  if (Array.isArray(actions)) {
    for (const action of actions) {
      if (action?.childId !== member.id || action.date !== day || typeof action.id !== 'string' ||
          typeof action.instruction !== 'string' || !action.instruction.trim()) continue;
      items.push({ id: action.id, title: action.instruction, date: day, time: '', done: false, source: 'school' });
    }
  }
  return items.sort((a, b) => Number(a.done) - Number(b.done) ||
    (a.time || '24:00').localeCompare(b.time || '24:00') || a.title.localeCompare(b.title, 'es'));
}
