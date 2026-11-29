import { validDate } from '../growth.js';

// Earlier game and web entries used the local Mexican date format.
export function memoryDay(date) {
  if (validDate(date)) return date;
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
  if (!match) return '';
  const day = [match[3], match[2].padStart(2, '0'), match[1].padStart(2, '0')].join('-');
  return validDate(day) ? day : '';
}

const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const monthLabel = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function memorySections(memories, query = '') {
  const search = fold(query.trim());
  const rows = memories.map((entry, index) => {
    const day = memoryDay(entry.date);
    const month = day ? monthLabel.format(new Date(day + 'T12:00:00Z')) : 'Otras fechas';
    return { entry, day, month, key: entry.id || 'legacy-' + index };
  });
  rows.sort((a, b) => b.day.localeCompare(a.day));
  const sections = [];
  for (const row of rows) {
    const { entry, day, month } = row;
    if (search && !fold([entry.note, entry.game, entry.date, day, month].join(' ')).includes(search)) continue;
    if (sections.at(-1)?.title !== month) sections.push({ title: month, data: [] });
    sections.at(-1).data.push(row);
  }
  return sections;
}

export function saveMemory(entries, original, item) {
  if (original) return entries.map(entry => entry === original ? { ...entry, ...item } : entry);
  return entries.some(entry => entry.id === item.id) ? entries : [item, ...entries];
}
