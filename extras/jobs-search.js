function normalize(value = '') {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// Employers use multiple spellings for the same Mexican locality.
const aliases = {
  'mexico city': 'ciudad de mexico', cdmx: 'ciudad de mexico', 'ciudad mexico': 'ciudad de mexico',
  'cd de mexico': 'ciudad de mexico', 'state of mexico': 'estado de mexico',
  'edo de mexico': 'estado de mexico', mex: 'estado de mexico',
  ciudadjuarez: 'ciudad juarez', juarez: 'ciudad juarez', 'cd juarez': 'ciudad juarez',
  'celaya planta': 'celaya', 'ciudad apodaca': 'apodaca',
  ags: 'aguascalientes', bc: 'baja california', bcs: 'baja california sur', camp: 'campeche',
  chih: 'chihuahua', chis: 'chiapas', coah: 'coahuila', col: 'colima', dgo: 'durango',
  gto: 'guanajuato', gro: 'guerrero', hgo: 'hidalgo', jal: 'jalisco', mich: 'michoacan',
  mor: 'morelos', nay: 'nayarit', nl: 'nuevo leon', oax: 'oaxaca', pue: 'puebla', qro: 'queretaro',
  qr: 'quintana roo', slp: 'san luis potosi', sin: 'sinaloa', son: 'sonora', tab: 'tabasco',
  tamps: 'tamaulipas', tlax: 'tlaxcala', ver: 'veracruz', yuc: 'yucatan', zac: 'zacatecas',
};

export function placeName(value) {
  const name = normalize(value).replace(/\./g, '').replace(/\s+/g, ' ');
  return Object.hasOwn(aliases, name) ? aliases[name] : name;
}

export function filterJobs(jobs, { query = '', location = '', mode = '', schedule = '' } = {}) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const areas = location.split(',').map(placeName).filter(Boolean);
  return jobs.filter(job => {
    const name = normalize(job.title + ' ' + job.company);
    const places = job.location.split(',').map(placeName);
    return terms.every(term => name.includes(term)) &&
      areas.every(area => places.some(part => part.includes(area))) &&
      (!mode || job.mode === mode) &&
      (!schedule || job.schedule === schedule);
  });
}

export function jobSearchLinks({ query = '', location = '', mode = '', schedule = '' } = {}) {
  const modes = { remote: 'remoto', hybrid: 'híbrido', onsite: 'presencial' };
  const schedules = { part: 'medio tiempo', full: 'tiempo completo' };
  const indeed = new URL('https://mx.indeed.com/jobs');
  const keywords = [query.trim(), modes[mode], schedules[schedule]].filter(Boolean).join(' ');
  if (keywords) indeed.searchParams.set('q', keywords);
  if (location.trim()) indeed.searchParams.set('l', location.trim());

  const linkedIn = new URL('https://www.linkedin.com/jobs/search/');
  linkedIn.searchParams.set('location', location.trim() ? location.trim() + ', México' : 'México');
  if (query.trim()) linkedIn.searchParams.set('keywords', query.trim());
  const workplace = { onsite: '1', remote: '2', hybrid: '3' }[mode];
  if (workplace) linkedIn.searchParams.set('f_WT', workplace);
  if (schedules[schedule]) linkedIn.searchParams.set('f_JT', schedule === 'part' ? 'P' : 'F');
  return [
    { label: 'Indeed México', url: indeed.href },
    { label: 'LinkedIn Empleos', url: linkedIn.href },
  ];
}

export function jobMapLinks({ workplace = '', daycare = '', location = '' } = {}) {
  const city = location.trim();
  function withCity(address) {
    const name = address.trim();
    if (!name) return city;
    if (!city || normalize(name).includes(normalize(city)) || /,\s*m[eé]xico\s*$/i.test(name)) return name;
    return name + ', ' + city;
  }
  const nearby = new URL('https://www.google.com/maps/search/');
  nearby.searchParams.set('api', '1');
  nearby.searchParams.set('query', 'guarderías cerca de ' + (withCity(workplace) || 'México'));
  if (!daycare.trim() || !workplace.trim()) return { nearbyUrl: nearby.href, directionsUrl: null };
  const route = new URL('https://www.google.com/maps/dir/');
  route.searchParams.set('api', '1');
  route.searchParams.set('origin', withCity(daycare));
  route.searchParams.set('destination', withCity(workplace));
  return { nearbyUrl: nearby.href, directionsUrl: route.href };
}

export function isJobSearchIntent(text) {
  const q = normalize(text);
  const findingWork = /\b(?:busc(?:o|ar|ando|amos)|busqueda de|encontrar|conseguir|necesito|quiero|hay)\s+(?:(?:un|una|otro|otra|nuevo|nueva|primer|nuev[oa]s|otros|otras|mi)\s+)*(?:trabajos?|empleos?|vacantes?|chamba|oportunidades laborales)\b/;
  const careerReturn = /\b(?:reinsercion laboral|reincorporacion laboral|retomar mi (?:carrera|vida laboral)|regresar al mercado laboral|reincorporarme al mercado laboral|volver al mercado laboral|quiero volver a trabajar|quiero regresar a trabajar)\b/;
  if (findingWork.test(q)) return true;
  if (/\bguarderias?\b/.test(q) && /\b(?:vacantes?|ofertas? de (?:trabajo|empleo)|sueldo|salario|ingreso neto)\b/.test(q)) return true;
  if (/\b(?:guarderia|escuela|kinder|tramite|recoger|recogida)\b/.test(q)) return false;
  return careerReturn.test(q) || /\b(?:vacantes?|bolsa de (?:trabajo|empleo)|ofertas? (?:de (?:trabajo|empleo)|laborales?))\b/.test(q) ||
    (/\b(?:maternidad|pausa (?:profesional|laboral)|ser mama)\b/.test(q) &&
      /\b(?:trabajar|(?:vuelvo|volver|regreso|regresar) al trabajo|retomar|reincorporarme|empleos?)\b/.test(q));
}
