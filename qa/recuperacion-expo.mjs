import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { newMember } from '../family/household.js';
import { initialStore, MOBILE_KEY } from '../mobile/state.js';

const expo = new URL(process.env.MOM2_EXPO_QA_URL || 'http://localhost:8081');
const saved = initialStore();
saved.family.members.push(newMember('second', 'Alicia', '2018-09-12', saved.family.members[0].profile));
saved.family.active = 'second';
const familySnapshot = JSON.stringify(saved);
const damagedSnapshot = '{"family":';

// Runs before the Expo bundle, including on reload. Only the Expo storage key is affected.
function installFaults({ origin, key, initialValue, interruptRead }) {
  if (location.origin !== origin) return;
  const get = Storage.prototype.getItem;
  const set = Storage.prototype.setItem;
  const firstLoad = !sessionStorage.getItem('recuperacion-qa');
  if (firstLoad) {
    if (initialValue !== null) set.call(localStorage, key, initialValue);
    sessionStorage.setItem('recuperacion-qa', '1');
  }
  let failRead = firstLoad && interruptRead;
  const disk = {
    writes: 0,
    blockWrite: false,
    read: () => get.call(localStorage, key),
    restore: (value) => set.call(localStorage, key, value),
  };
  window.testDisk = disk;
  Storage.prototype.getItem = function (name) {
    if (this === localStorage && name === key && failRead) {
      failRead = false;
      throw new DOMException('Lectura interrumpida en la prueba', 'NotReadableError');
    }
    return get.call(this, name);
  };
  Storage.prototype.setItem = function (name, value) {
    if (this === localStorage && name === key) {
      if (disk.blockWrite) throw new DOMException('Guardado interrumpido en la prueba', 'QuotaExceededError');
      disk.writes++;
    }
    return set.call(this, name, value);
  };
}

const browser = await chromium.launch({ channel: process.env.MOM2_BROWSER || 'chrome', headless: true });
async function runCase(initialValue, interruptRead, verify) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-MX' });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(installFaults, { origin: expo.origin, key: MOBILE_KEY, initialValue, interruptRead });
    await page.goto(expo.href);
    const button = (name) => page.getByRole('button', { name, exact: true });
    await verify(page, button);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function checkRecoveryScreen(page, button, original) {
  await button('Reintentar lectura').waitFor();
  assert.deepEqual(await page.evaluate(() => [window.testDisk.writes, window.testDisk.read()]), [0, original]);
}

try {
  await runCase(familySnapshot, true, async (page, button) => {
    await checkRecoveryScreen(page, button, familySnapshot);
    await button('Reintentar lectura').click();
    await page.getByRole('heading', { name: 'Hoy con Alicia', exact: true }).waitFor();
    await page.evaluate(() => { window.testDisk.blockWrite = true; });
    await button('Abrir mi perfil').click();
    await page.getByLabel('Nombre o apodo', { exact: true }).fill('Alicia Nora');
    await button('Guardar cambios').click();
    await button('Reintentar guardado').waitFor();
    assert.equal(await page.evaluate(() => window.testDisk.read()), familySnapshot);
    await page.evaluate(() => { window.testDisk.blockWrite = false; });
    await button('Reintentar guardado').click();
    await button('Reintentar guardado').waitFor({ state: 'hidden' });
    await page.reload();
    await page.getByRole('heading', { name: 'Hoy con Alicia Nora', exact: true }).waitFor();
    await page.getByRole('tab', { name: 'Ver el día de Leo', exact: true }).waitFor();
  });
  await runCase(damagedSnapshot, false, async (page, button) => {
    await checkRecoveryScreen(page, button, damagedSnapshot);
    await button('Reintentar lectura').click();
    await checkRecoveryScreen(page, button, damagedSnapshot);
    await page.evaluate((raw) => window.testDisk.restore(raw), familySnapshot);
    await button('Reintentar lectura').click();
    await page.getByRole('heading', { name: 'Hoy con Alicia', exact: true }).waitFor();
    await page.getByRole('tab', { name: 'Ver el día de Leo', exact: true }).waitFor();
  });
  await runCase(null, false, async (page) => {
    await page.getByRole('heading', { name: 'Hoy con Leo', exact: true }).waitFor();
  });
  console.log('Expo Web conserva los perfiles tras una lectura fallida o dañada, reintenta el guardado y admite el primer uso.');
} finally {
  await browser.close();
}
