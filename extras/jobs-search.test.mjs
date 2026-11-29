import test from 'node:test';
import assert from 'node:assert/strict';
import { filterJobs, isJobSearchIntent, jobMapLinks, jobSearchLinks } from './jobs-search.js';

test('Combina filtros y reconoce CDMX aunque el anuncio use el nombre en inglés', () => {
  const job = { title: 'Agente de Atención', company: 'Ejemplo', location: 'Mexico City, México', mode: 'hybrid', schedule: 'part' };
  const other = { ...job, mode: 'unknown' };
  assert.deepEqual(filterJobs([other, job], { query: 'atencion agente', location: 'CDMX', mode: 'hybrid', schedule: 'part' }), [job]);
  assert.deepEqual(filterJobs([job], { schedule: 'full' }), []);
  assert.deepEqual(filterJobs([other, job]), [other, job]);
});

test('Los portales externos reciben la búsqueda y las condiciones seleccionadas', () => {
  const [indeed, linkedin] = jobSearchLinks({ query: 'Diseño & ventas', location: 'Juárez', mode: 'remote', schedule: 'part' });
  const first = new URL(indeed.url), second = new URL(linkedin.url);
  assert.equal(first.searchParams.get('q'), 'Diseño & ventas remoto medio tiempo');
  assert.equal(first.searchParams.get('l'), 'Juárez');
  assert.equal(second.searchParams.get('keywords'), 'Diseño & ventas');
  assert.equal(second.searchParams.get('f_WT'), '2');
  assert.equal(second.searchParams.get('f_JT'), 'P');
});

test('Usa la ciudad para explorar y necesita ambas sedes para trazar la ruta', () => {
  const location = 'Juárez, Chihuahua, México';
  const approximate = jobMapLinks({ location, daycare: 'Estancia A' });
  assert.equal(approximate.directionsUrl, null);
  assert.match(new URL(approximate.nearbyUrl).searchParams.get('query'), /guarderías cerca de Juárez/);
  const workplace = 'Calle A & B, ' + location;
  const links = jobMapLinks({ workplace, location, daycare: 'Estancia 2' });
  assert.equal(new URL(links.nearbyUrl).searchParams.get('query'), 'guarderías cerca de ' + workplace);
  const params = new URL(links.directionsUrl).searchParams;
  assert.equal(params.get('origin'), 'Estancia 2, ' + location);
  assert.equal(params.get('destination'), workplace);
  assert.equal(params.get('api'), '1');
});

test('Distingue buscar empleo de ajustar el horario o buscar cuidado para un empleo actual', () => {
  for (const query of ['busco un nuevo empleo', '¿Hay vacantes?', 'quiero retomar mi carrera', 'regreso al trabajo después de mi maternidad', '¿Cuánto sueldo me queda después de la guardería?', '¿Qué vacantes tienen guarderías cerca?']) {
    assert.equal(isJobSearchIntent(query), true, query);
  }
  for (const query of ['Los martes entro al trabajo a las ocho', '¿Qué guardería está cerca del trabajo?', 'Regreso al trabajo a las siete. ¿Qué guardería me sirve?']) {
    assert.equal(isJobSearchIntent(query), false, query);
  }
});
