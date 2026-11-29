import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const expo = new URL(process.env.MOM2_EXPO_QA_URL || 'http://localhost:8081');
const api = new URL(process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4173');
const browser = await chromium.launch({ channel: process.env.MOM2_BROWSER || 'chrome', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-MX' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(30000);
  await page.clock.setFixedTime(new Date('2026-11-28T12:00:00-06:00'));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const openGame = () => button('Elegir un juego para hoy').click();
  const backToHome = () => button('‹ Volver a Hoy').click();
  const backFromTools = () => page.getByRole('button', { name: /Volver a Mom²/ }).click();

  async function openFamilyTools() {
    await button('Abrir todas las herramientas').click();
    const frameElement = page.locator('iframe[title="Herramientas de Mom²"]');
    const iframeURL = new URL(await frameElement.getAttribute('src'));
    assert.equal(new URL(page.url()).origin, expo.origin);
    assert.equal(iframeURL.origin, api.origin);
    assert.equal(iframeURL.searchParams.get('parent'), expo.origin);
    assert.ok(iframeURL.searchParams.get('session'));
    const frame = page.frameLocator('iframe[title="Herramientas de Mom²"]');
    await frame.locator('body.expo-embedded').waitFor();
    const game = frame.locator('[data-game]');
    await game.locator('summary').click();
    return game;
  }

  await page.goto(expo.href);
  await openGame();
  await page.getByLabel('Qué quieres recordar').fill('Leo jugó en Expo');
  await button('Guardar recuerdo').click();
  await page.getByText('Leo jugó en Expo', { exact: true }).waitFor();
  let game = await openFamilyTools();
  await game.getByText(/Leo jugó en Expo/).waitFor();
  await game.getByLabel('Un recuerdo que quiero guardar').fill('Leo jugó en herramientas');
  await game.getByRole('button', { name: 'Guardar recuerdo' }).click();
  await game.getByText(/Leo jugó en herramientas/).waitFor();

  // Install the regular worker from this already embedded origin, as if the family
  // had used the classic shell before. No top-level navigation leaves Expo.
  let frame = page.frames().find((f) => f !== page.mainFrame() && new URL(f.url()).origin === api.origin);
  assert.ok(frame);
  await frame.evaluate(() => navigator.serviceWorker.register('/sw.js').then(() => true));
  await frame.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30000 });
  await backFromTools();
  await openGame();
  await page.getByText('Leo jugó en herramientas', { exact: true }).waitFor();
  await backToHome();

  await button('Abrir mi perfil').click();
  await button('Agregar otro hijo o hija').click();
  await page.getByLabel('Nombre o apodo').fill('Lía');
  await page.getByLabel('Fecha de nacimiento').fill('2026-06-28');
  await button('Crear perfil').click();
  await openGame();
  assert.equal(await page.getByText(/Leo jugó/).count(), 0);
  game = await openFamilyTools();
  assert.equal(await game.getByText(/Leo jugó/).count(), 0);
  await game.getByLabel('Un recuerdo que quiero guardar').fill('Lía siguió el sonajero');
  await game.getByRole('button', { name: 'Guardar recuerdo' }).click();
  await game.getByText(/Lía siguió el sonajero/).waitFor();

  // A cached stand-alone shell must retain its original embedding policy.
  frame = page.frames().find((f) => f !== page.mainFrame() && new URL(f.url()).origin === api.origin);
  const cachedPolicy = await frame.evaluate(async () => {
    const names = (await caches.keys()).filter((n) => n.startsWith('mom2-shell-'));
    for (const name of names) {
      const res = await (await caches.open(name)).match('/');
      if (res) return res.headers.get('content-security-policy');
    }
    return null;
  });
  assert.match(cachedPolicy, /frame-ancestors 'none'/);
  await backFromTools();
  await openGame();
  await page.getByText('Lía siguió el sonajero', { exact: true }).waitFor();
  assert.equal(await page.getByText(/Leo jugó/).count(), 0);
  await backToHome();
  await page.getByRole('tab', { name: 'Ver el día de Leo' }).click();

  await button('Abrir mi perfil').click();
  await button('Abrir herramientas y datos guardados').click();
  const advanced = page.frameLocator('iframe[title="Herramientas de Mom²"]');
  await advanced.locator('#profile-form [name=schedule-mar]').fill('08:32');
  await advanced.getByRole('button', { name: 'Guardar cambios' }).click();
  await advanced
    .locator('#save-profile-status')
    .getByText(/Perfil guardado/)
    .waitFor();
  await backFromTools();
  await page.reload();
  await button('Comparar guarderías').click();
  await button('Martes').click();
  assert.equal(await page.getByLabel('Entrada al trabajo (HH:MM)').inputValue(), '08:32');
  await button('Editar respuesta de Casa Nube').click();
  await button('En lista de espera').click();
  await button('Abrir todas las herramientas').click();
  const gardens = page.frameLocator('iframe[title="Herramientas de Mom²"]');
  const casaNube = gardens.locator('#gardens-list article').filter({hasText: 'Casa Nube'});
  const response = casaNube.getByLabel('Respuesta de la sede para Leo');
  await response.waitFor();
  assert.equal(await response.inputValue(), 'waitlisted');
  await response.selectOption('confirmed');
  await casaNube.getByText(/Plaza confirmada · Anotado por la familia/).waitFor();
  await backFromTools();
  await page.reload();
  await button('Comparar guarderías').click();
  await page.getByText(/Plaza confirmada · Anotado por la familia/).waitFor();
  await page.getByText(/Cupo por confirmar/).waitFor();
  await backToHome();
  await openGame();
  await page.getByText('Leo jugó en Expo', { exact: true }).waitFor();
  await page.getByText('Leo jugó en herramientas', { exact: true }).waitFor();
  assert.equal(await page.getByText('Lía siguió el sonajero', { exact: true }).count(), 0);
  assert.equal(new URL(page.url()).origin, expo.origin);
  assert.equal(context.pages().length, 1);
  assert.deepEqual(errors, []);
  console.log(
    'Expo ⇄ herramientas en un iframe: dos menores aislados, recuerdos en ambas direcciones, cambio de horario persistente y shell independiente conservada con un worker activo.'
  );
} finally {
  await browser.close();
}
