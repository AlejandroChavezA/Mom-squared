import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.MOM2_EXPO_QA_URL || 'http://localhost:8081';
const job = {
  id: 'qa-juarez', title: 'Auxiliar de compras', company: 'Empresa de prueba',
  location: 'Ciudad Juárez, Chihuahua, México', address: 'Sede de prueba, Ciudad Juárez, México',
  mode: 'onsite', schedule: 'part', url: 'https://example.org/vacante-qa',
};
const browser = await chromium.launch({ channel: process.env.MOM2_BROWSER || 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-MX' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/empleos', route => route.fulfill({ json: { jobs: [job], partial: false } }));
  const button = name => page.getByRole('button', { name, exact: true });
  const input = name => page.getByRole('textbox', { name, exact: true });
  await page.goto(origin);
  await button('Buscar empleo').click();
  await input('Ciudad o estado').fill('Cd. Juárez');
  await button('Buscar vacantes').click();
  await page.getByRole('heading', { name: job.title }).waitFor();
  await button('Evaluar guardería y sueldo').click();
  await button('Elegir guardería del IMSS').click();
  await input('Buscar por nombre, colonia o código postal').fill('G-0001');
  await page.getByRole('button', { name: /^G-0001 / }).click();
  assert.ok(await input('Apertura de la guardería').inputValue());
  assert.ok(await input('Cierre de la guardería').inputValue());
  for (const [label, value] of [
    ['Sueldo neto al mes', '16000'], ['Costo mensual de guardería', '2800'],
    ['Gasto mensual de transporte', '1200'], ['¿Cuánto necesitas que te quede al mes?', '11500'],
  ]) await input(label).fill(value);
  await page.getByText(/Superarías tu meta por/).waitFor();
  await button('Volver a las vacantes').click();
  await page.getByText(/Quedan.*12[,.]?000/).waitFor();
  assert.equal(await input('Ciudad o estado').inputValue(), 'Cd. Juárez');
  await button('‹ Volver a Mom²').click();
  await button('Hablar con alfre.si').click();
  const question = 'Quiero buscar empleo después de la maternidad.';
  await input('Tu pregunta para alfre.si').fill(question);
  await button('Enviar pregunta').click();
  await button('Buscar empleo').click();
  await page.getByRole('heading', { name: 'Volver al trabajo' }).waitFor();
  await button('‹ Volver a Mom²').click();
  assert.equal(await input('Tu pregunta para alfre.si').inputValue(), question);
  assert.equal(page.context().pages().length, 1);
  assert.deepEqual(errors, []);
  console.log('ENCAJE en Expo: búsqueda, guardería IMSS, sueldo, resumen y regreso a la consulta correctos.');
} finally {
  await browser.close();
}
