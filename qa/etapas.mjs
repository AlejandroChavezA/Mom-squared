import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const base = new URL(
  'index.html',
  (process.env.MOM2_QA_URL || 'http://127.0.0.1:4173').replace(/\/?$/, '/')
).href;
const browser = await chromium.launch({ channel: process.env.MOM2_BROWSER || 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'es-MX' });
  page.setDefaultTimeout(7000);
  const log = [];
  page.on('pageerror', (e) => {
    console.log(e.message);
    log.push(e.message);
  });
  await page.clock.install({ time: new Date(2026, 10, 28, 11) });
  await page.goto(base + '#hoy');
  await page.getByRole('heading', { name: 'Hoy con Leo' }).waitFor();
  await page.getByRole('button', { name: 'Explorar el ejemplo' }).click();
  await page.getByRole('button', { name: 'Guarderías', exact: true }).click();
  await page
    .locator('#gardens-list .garden-card')
    .first()
    .getByRole('button', { name: 'Guardar esta opción' })
    .click();
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  const profile = page.locator('#profile-form');
  await profile.locator('[name=birthDate]').fill('2013-05-30');
  await profile.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  await page.locator('#growth-stage-caption').filter({ hasText: 'Secundaria' }).waitFor();
  assert.equal(await page.locator('#care-suggestions').isVisible(), false);
  assert.equal(await page.getByRole('button', { name: 'Guarderías', exact: true }).count(), 0);
  assert.doesNotMatch(await page.locator('[data-view=hoy]').innerText(), /guardería/i);
  await page
    .locator('#stage-suggestions')
    .getByRole('button', { name: 'Acordar una tarea propia' })
    .click();
  const form = page.locator('#growth-projects [data-project=autonomia]');
  await form.locator('input').fill('Acuerdo de Leo');
  await form.getByRole('button').click();
  await form.getByRole('status').filter({ hasText: 'guardado' }).waitFor();
  await page.reload();
  await page.locator('#gardens-title').filter({ hasText: 'Escuela' }).waitFor();
  assert.equal(await form.locator('input').inputValue(), 'Acuerdo de Leo');
  await page.locator('#care-history summary').click();
  assert.match(await page.locator('#care-history-text').innerText(), /Sede guardada/);
  await page.locator('#show-care-comparison').click();
  assert.equal(await page.locator('#gardens-list').isVisible(), true);
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await profile.locator('[name=stageOverride]').selectOption('primaria');
  await profile.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  await page
    .locator('#growth-stage-caption')
    .filter({ hasText: 'Primaria · elegida por la familia' })
    .waitFor();
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await page.locator('#add-child summary').click();
  const newChild = page.locator('#add-child-form');
  await newChild.locator('[name=name]').fill('Alma');
  await newChild.locator('[name=birthDate]').fill('2026-05-30');
  await newChild.getByRole('button', { name: 'Crear perfil' }).click();
  await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  await page.getByRole('heading', { name: 'Hoy con Alma' }).waitFor();
  assert.match(await page.locator('#growth-stage-caption').innerText(), /Primer año · sugerida/);
  assert.equal(await page.getByRole('button', { name: 'Guarderías', exact: true }).count(), 1);
  assert.doesNotMatch(await page.locator('#today-saved').innerText(), /Guardada en tu lista/);
  // A birthday also changes the plan if the app stays open overnight.
  await page.clock.setSystemTime(new Date(2026, 10, 27, 23, 59, 40));
  await page.getByRole('button', { name: 'Mi perfil', exact: true }).click();
  await profile.locator('[name=birthDate]').fill('2020-11-28');
  await profile.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  await page.locator('#growth-stage-caption').filter({ hasText: 'Preescolar' }).waitFor();
  // Reload at the controlled hour to install the app timer under the test clock.
  await page.reload();
  await page.clock.fastForward(61000);
  await page.locator('#growth-stage-caption').filter({ hasText: 'Primaria' }).waitFor();
  assert.deepEqual(log, []);
  console.log(
    'Pasaron los cambios de etapa, el cumpleaños, los acuerdos y el historial por perfil en móvil.'
  );
} finally {
  await browser.close();
}
