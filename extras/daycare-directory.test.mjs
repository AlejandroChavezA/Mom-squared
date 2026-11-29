import test from 'node:test';
import assert from 'node:assert/strict';
import { matchDaycares } from './daycare-directory.js';
import { filterJobs } from './jobs-search.js';

const rows = [
  ['CHIHUAHUA', 'JUÁREZ', 'CIUDAD JUÁREZ', 'A', 'Calle A', '32000', '08:00', '16:00'],
  ['CHIHUAHUA', 'JUÁREZ', 'CIUDAD JUÁREZ', 'B', 'Calle B', '32557', '06:30', '18:00'],
  ['NUEVO LEÓN', 'JUÁREZ', 'JUÁREZ', 'C', 'Calle C', '67250', '07:00', '19:00'],
  ['Ciudad de México', 'BENITO JUÁREZ', 'BENITO JUÁREZ', 'D', 'Calle D', '03100', '07:00', '16:00'],
];
test('Ordena por el C.P. publicado dentro de la entidad correcta y conserva el horario de la sede', () => {
  const matches = matchDaycares(rows, 'Cd. Juarez, Chih., México', '32557');
  assert.deepEqual(matches.map(site => [site.name, site.samePostalCode]), [['B', true], ['A', false]]);
  assert.equal(matches[0].open, '06:30');
  assert.equal(matches[0].address, 'Calle B');
});
test('Una localidad ambigua requiere entidad o C.P. y una búsqueda nacional no sugiere cercanía', () => {
  assert.deepEqual(matchDaycares(rows, 'Juárez, México'), []);
  assert.deepEqual(matchDaycares(rows, 'México'), []);
  assert.deepEqual(matchDaycares(rows, 'Juárez, México', '32557').map(site => site.name), ['B']);
  assert.deepEqual(matchDaycares(rows, 'Mexico City, CDMX, México').map(site => site.name), ['D']);
});
test('La búsqueda incluye variantes de Juárez publicadas por la empresa y excluye Benito Juárez', () => {
  const jobs = ['CiudadJuarez, CHIHUAHUA', 'Juárez, Chih.', 'Cd. Juárez, Chih.', 'Benito Juárez, CDMX']
    .map(location => ({ location, title: 'Auxiliar', company: 'Empresa' }));
  assert.deepEqual(filterJobs(jobs, { location: 'Ciudad Juárez, Chihuahua' }), jobs.slice(0, 3));
});
