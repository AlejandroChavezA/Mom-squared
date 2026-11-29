const companies = [
  { board: 'HMGroup', name: 'H&M Group' },
  { board: 'BoschGroup', name: 'Bosch' },
  { board: 'AccorHotel', name: 'Accor' },
];
const pageSize = 100; // Maximum accepted by the public SmartRecruiters Posting API.
const maxPages = 5;

function workplace(location) {
  if (location.hybrid === true) return 'hybrid';
  if (location.remote === true) return 'remote';
  if (location.remote === false && location.hybrid === false) return 'onsite';
  return 'unknown';
}

function publishedAddress(location, place, postalCode) {
  if (typeof location.address !== 'string' || workplace(location) === 'remote') {
    return null;
  }
  const street = location.address.trim().replace(/^fill:\s*/i, '');
  // Some listings put only a city, postal code or unnumbered avenue in the address field.
  const site = street.replace(/\b(?:c\.?\s*p\.?|código postal)\s*[:,]?\s*\d{5}\b/gi, '')
    .replace(postalCode, '').replace(/(?:^|,)\s*\d{5}(?=\s*(?:,|$))/g, '').trim();
  const hasStreetNumber = /\p{L}/u.test(site) &&
    /(?:#\s*|\b(?:km|no|número)\.?\s*|\s)\d+[\p{L}\d-]*(?=$|[\s,.])(?!\s+de\s)/iu.test(site) &&
    !/^(?:calle|avenida)\s+\d+$/iu.test(site);
  const hasNamedSite = /\b(?:plazas?|centro comercial|parque industrial)\s+[\p{L}]/iu.test(site);
  if (!hasStreetNumber && !hasNamedSite) return null;
  const parts = [street];
  if (postalCode && !street.includes(postalCode)) parts.push(postalCode);
  parts.push(...place);
  return [...new Set(parts)].join(', ');
}

function normalize(posting, company) {
  const location = posting?.location;
  if (typeof location?.country !== 'string' || location.country.toLowerCase() !== 'mx') return null;
  if (!/^\d+$/.test(posting.id)) return null;
  if (posting.visibility && posting.visibility !== 'PUBLIC') return null;
  const title = typeof posting.name === 'string' ? posting.name.trim() : '';
  if (!title) return null;
  const place = [location.city, location.region, 'México']
    .filter(value => typeof value === 'string' && value.trim())
    .map(value => value.trim());
  const { id: type } = posting.typeOfEmployment || {};
  const postalCode = /^\d{5}$/.test(location.postalCode) ? String(location.postalCode) : '';
  const address = publishedAddress(location, place, postalCode);
  return {
    id: company.board + '-' + posting.id,
    title,
    company: company.name,
    location: [...new Set(place)].join(', '),
    ...(address ? { address } : {}),
    ...(address && postalCode ? { postalCode } : {}),
    url: 'https://jobs.smartrecruiters.com/' + company.board + '/' + posting.id,
    mode: workplace(location),
    // SmartRecruiters defines "permanent" as its Full-time employment type.
    schedule: type === 'permanent' ? 'full' : type === 'part-time' ? 'part' : 'unknown',
  };
}

async function readBoard(company, request, signal) {
  const url = 'https://api.smartrecruiters.com/v1/companies/' + company.board +
    '/postings?country=mx&destination=PUBLIC&limit=' + pageSize;
  const records = [];
  let offset = 0;
  for (let page = 0; page < maxPages; page++) {
    try {
      const response = await request(url + '&offset=' + offset, { signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Fuente de empleo sin respuesta.');
      const { content, totalFound } = await response.json();
      if (!Array.isArray(content) || !Number.isSafeInteger(totalFound) || totalFound < 0) {
        throw new Error('Respuesta de empleo inválida.');
      }
      for (const posting of content) {
        const job = normalize(posting, company);
        if (job) records.push({ job, date: Date.parse(posting.releasedDate) || 0 });
      }
      offset += content.length;
      if (offset >= totalFound) return { records, partial: false };
      if (!content.length) break;
    } catch (error) {
      if (!page) throw error;
      break;
    }
  }
  return { records, partial: true };
}

export async function withRequestDeadline(signal, timeout, operation) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const cancelled = () => Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' });
  if (signal?.aborted) throw cancelled();
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, timeout);
  try {
    return await operation(controller.signal);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    if (signal?.aborted) throw cancelled();
  }
}

export async function fetchJobs(request = fetch, signal) {
  const responses = await withRequestDeadline(signal, 8000, (requestSignal) =>
    Promise.allSettled(companies.map(company => readBoard(company, request, requestSignal)))
  );
  const available = responses.filter(result => result.status === 'fulfilled').map(result => result.value);
  if (!available.length) throw new Error('Las bolsas de empleo no están disponibles.');
  const ordered = available.flatMap(result => result.records).sort((a, b) => b.date - a.date);
  const jobs = new Map();
  for (const { job } of ordered) {
    if (!jobs.has(job.id)) jobs.set(job.id, job);
  }
  return {
    jobs: [...jobs.values()],
    partial: available.length < companies.length || available.some(result => result.partial),
  };
}
