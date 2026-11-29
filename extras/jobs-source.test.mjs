import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchJobs, withRequestDeadline } from './jobs-source.mjs';

const listing = {
  id: '101', name: ' Ventas ', visibility: 'PUBLIC', releasedDate: '2026-02-01',
  location: { country: 'mx', city: 'Chihuahua', region: 'Chihuahua', hybrid: false, remote: false },
  typeOfEmployment: { id: 'part-time' },
};
const json = (content, totalFound = content.length) => Response.json({ content, totalFound });

test('Conserva los datos anunciados y solo incorpora puestos públicos ubicados en México', async () => {
  const request = async address => {
    const url = new URL(address);
    assert.equal(url.searchParams.get('country'), 'mx');
    assert.equal(url.searchParams.get('destination'), 'PUBLIC');
    if (!url.pathname.includes('/HMGroup/')) return json([]);
    return json([
      listing,
      { ...listing, id: '102', name: 'Catálogo', location: { country: 'MX', remote: true }, typeOfEmployment: { id: 'permanent' } },
      { ...listing, id: '103', location: { country: 'mx', remote: false }, typeOfEmployment: { id: 'contract' } },
      { ...listing, id: '104', location: { country: 'mx', hybrid: true } },
      { ...listing, id: '105', location: { country: 'us', city: 'Mexico' } },
      { ...listing, id: '106', visibility: 'INTERNAL' },
      { ...listing, id: 'javascript:alert(1)' },
      { ...listing, id: '108', location: { country: 1 } },
    ]);
  };
  const { jobs, partial } = await fetchJobs(request);
  assert.equal(partial, false);
  assert.equal(jobs.length, 4);
  assert.deepEqual(jobs[0], {
    id: 'HMGroup-101', title: 'Ventas', company: 'H&M Group', location: 'Chihuahua, México',
    url: 'https://jobs.smartrecruiters.com/HMGroup/101', mode: 'onsite', schedule: 'part',
  });
  assert.deepEqual(jobs.map(job => [job.mode, job.schedule]), [
    ['onsite', 'part'], ['remote', 'full'], ['unknown', 'unknown'], ['hybrid', 'part'],
  ]);
});

test('Recorre páginas, elimina duplicados y ordena por publicación entre empresas', async () => {
  const request = async address => {
    const url = new URL(address);
    if (url.pathname.includes('/BoschGroup/')) return json([{ ...listing, releasedDate: '2026-02-02' }]);
    if (!url.pathname.includes('/HMGroup/')) return json([]);
    if (url.searchParams.get('offset') === '0') return json([listing], 3);
    assert.equal(url.searchParams.get('offset'), '1');
    return json([listing, { ...listing, id: '107', releasedDate: '2026-01-01' }], 3);
  };
  const { jobs, partial } = await fetchJobs(request);
  assert.equal(partial, false);
  assert.deepEqual(jobs.map(job => job.id), ['BoschGroup-101', 'HMGroup-101', 'HMGroup-107']);
});

test('Usa sedes publicadas y descarta referencias que solo ubican la ciudad, la calle o el código postal', async () => {
  const location = { country: 'mx', city: 'Ciudad Juárez', region: 'Chihuahua', postalCode: '32557' };
  const source = [
    { address: 'Av. Robert Bosch #1150 Parque Ind. Rio Bravo' },
    { address: 'Las Plazas Outlet Lerma' },
    { address: 'Ciudad Juárez, Chihuahua' },
    { address: 'Centro, CP 32557' },
    { address: 'Avenida 5 de Mayo' },
    { address: 'Calle Montes Urales' },
    { address: 'Av. Robert Bosch #1150', remote: true },
    { latitude: '31.999', longitude: '-106.100' },
  ].map((fields, index) => ({ ...listing, id: String(index + 1), location: { ...location, ...fields } }));
  const { jobs } = await fetchJobs(async url => json(url.includes('/BoschGroup/') ? source : []));
  assert.equal(jobs[0].address, 'Av. Robert Bosch #1150 Parque Ind. Rio Bravo, 32557, Ciudad Juárez, Chihuahua, México');
  assert.equal(jobs[0].postalCode, '32557');
  assert.match(jobs[1].address, /^Las Plazas Outlet Lerma,/);
  for (const job of jobs.slice(2)) {
    assert.equal(job.address, undefined);
    assert.equal(job.postalCode, undefined);
  }
});

test('Una caída conserva las páginas disponibles y se distingue de una búsqueda vacía', async () => {
  const request = async address => {
    const url = new URL(address);
    if (url.pathname.includes('/HMGroup/') && url.searchParams.get('offset') === '0') {
      return json([listing], 2);
    }
    return new Response(null, { status: 503 });
  };
  const result = await fetchJobs(request);
  assert.equal(result.partial, true);
  assert.equal(result.jobs[0].title, 'Ventas');
  assert.deepEqual(await fetchJobs(async () => json([])), { jobs: [], partial: false });
  await assert.rejects(fetchJobs(async () => { throw new Error('sin conexión'); }), /no están disponibles/);
});

test('Cancelar desde la pantalla detiene las consultas a todas las bolsas', async () => {
  const control = new AbortController();
  const stopped = [];
  const request = (url, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => {
      stopped.push(url);
      reject(new Error('Interrumpida'));
    });
  });
  const pending = fetchJobs(request, control.signal);
  control.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(stopped.length, 3);
  await assert.rejects(fetchJobs(() => assert.fail('Se inició otra consulta'), control.signal), { name: 'AbortError' });
});

test('El límite de espera cancela la petición sin depender de AbortSignal.timeout', async () => {
  await assert.rejects(withRequestDeadline(undefined, 5, signal => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('Tiempo agotado')));
  })), /Tiempo agotado/);
});
