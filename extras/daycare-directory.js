import { placeName } from './jobs-search.js';

export function matchDaycares(rows, location, postalCode) {
  const areas = location.split(',').map(placeName).filter(value => value && value !== 'mexico');
  const hasPostal = /^\d{5}$/.test(postalCode);
  if (!areas.length && !hasPostal) return [];
  const states = new Set(rows.map(row => placeName(row[0])));
  // A lone city such as Chihuahua can have the same name as the state.
  let state = areas.slice(1).find(name => states.has(name) || name === 'baja california sur');
  if (!state && areas.length > 1 && states.has(areas[0])) state = areas[0];
  const city = state ? areas.find(name => name !== state) || areas[0] : areas[0];
  const capitalWide = city === 'ciudad de mexico' && (!state || state === city);
  const matches = [];
  for (const [region, municipality, town, name, address, postal, open, close] of rows) {
    const regionKey = placeName(region);
    if (state && state !== regionKey) continue;
    const samePostalCode = hasPostal && postal === postalCode;
    const sameCity = placeName(municipality) === city || placeName(town) === city || (capitalWide && regionKey === city);
    if (samePostalCode || sameCity) matches.push({ name, address, open, close, samePostalCode, regionKey });
  }
  // Without a state, a homonymous town alone cannot identify the correct locality.
  const ambiguous = !state && new Set(matches.map(match => match.regionKey)).size > 1;
  return matches.filter(match => !ambiguous || match.samePostalCode)
    .sort((a, b) => Number(b.samePostalCode) - Number(a.samePostalCode) || a.name.localeCompare(b.name, 'es-MX'));
}

let directory;
export async function daycaresForJob(location = '', postalCode = '') {
  try {
    directory ??= fetch('/extras/daycares-imss.json').then(async response => {
      if (!response.ok) throw new Error('Directorio no disponible');
      const { rows } = await response.json();
      if (!Array.isArray(rows)) throw new Error('Directorio incompleto');
      return rows;
    });
    return matchDaycares(await directory, location, postalCode);
  } catch {
    directory = undefined;
    return [];
  }
}
