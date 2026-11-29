import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { newMember } from '../family/household.js';
import { initialStore, MOBILE_KEY } from '../mobile/state.js';

const expo = new URL(process.env.MOM2_EXPO_QA_URL || 'http://localhost:8081');
const tabs = ['Hoy', 'Guarderías', 'Familia', 'Mi perfil'];
const store = initialStore();
store.family.members.push(newMember('second', 'Mara', '2018-03-08', store.family.members[0].profile));

// Check where a user can actually tap after scrolling, including screens with a long form.
async function checkReachable(control, bar) {
  await control.scrollIntoViewIfNeeded();
  const controlBox = await control.boundingBox(), barBox = await bar.boundingBox();
  assert.ok(controlBox && barBox);
  assert.ok(controlBox.y >= -1 && controlBox.y + controlBox.height <= barBox.y + 1,
    'El contenido debe quedar por encima de la navegación inferior.');
  assert.ok(await control.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  }), 'El control debe recibir el toque en su centro.');
}

async function checkNavigation(page, bar, active, viewport) {
  await bar.getByRole('tab', { name: active, exact: true, selected: true }).waitFor();
  assert.equal(await bar.count(), 1);
  assert.equal(await bar.getByRole('tab', { selected: true }).count(), 1);
  const controls = bar.getByRole('tab');
  assert.deepEqual(await controls.allTextContents(), tabs);
  const bounds = await bar.boundingBox();
  assert.ok(bounds && Math.abs(bounds.y + bounds.height - viewport.height) <= 2, 'La barra debe quedar al pie de la ventana.');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  let right = 0;
  for (const title of tabs) {
    const tab = bar.getByRole('tab', { name: title, exact: true });
    const box = await tab.boundingBox();
    assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= right - 1 && box.x + box.width <= viewport.width + 1);
    right = box.x + box.width;
  }
}

const browser = await chromium.launch({ channel: process.env.MOM2_BROWSER || 'chrome', headless: true });
try {
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const context = await browser.newContext({ viewport, locale: 'es-MX', timezoneId: 'America/Chihuahua' });
    try {
      const page = await context.newPage(), errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.setDefaultTimeout(30000);
      await page.clock.setFixedTime(new Date('2026-11-28T12:00:00-06:00'));
      await page.addInitScript(({ origin, key, raw }) => {
        if (location.origin === origin && localStorage.getItem(key) === null) localStorage.setItem(key, raw);
      }, { origin: expo.origin, key: MOBILE_KEY, raw: JSON.stringify(store) });
      const bar = page.getByRole('tablist', { name: 'Navegación principal', exact: true });
      const tab = (name) => bar.getByRole('tab', { name, exact: true });
      const button = (name) => page.getByRole('button', { name, exact: true });
      const heading = (name) => page.getByRole('heading', { name, exact: true });
      const check = (name) => checkNavigation(page, bar, name, viewport);
      async function roundTripTools(label, section, returnHeading) {
        const link = button(label);
        await checkReachable(link, bar);
        await link.click();
        const frame = page.frameLocator('iframe[title="Herramientas de Mom²"]');
        await frame.locator('body.expo-embedded').waitFor();
        assert.equal(await frame.locator('.bottom-nav:visible').count(), 0);
        await check(section);
        await page.getByRole('button', { name: /Volver a Mom²/ }).click();
        await heading(returnHeading).waitFor();
        await check(section);
      }

      await page.goto(expo.href);
      await heading('Hoy con Leo').waitFor();
      await check('Hoy');
      await checkReachable(page.getByRole('link', { name: 'Buscar empleo', exact: true }), bar);
      await check('Hoy');

      await tab('Guarderías').click();
      await heading('Guarderías').waitFor();
      await check('Guarderías');
      await roundTripTools('Abrir todas las herramientas', 'Guarderías', 'Guarderías');

      await tab('Familia').click();
      await heading('Familia').waitFor();
      await check('Familia');
      await button('Ver perfil de Mara').click();
      await heading('Para Mara').waitFor();
      assert.equal(await button('Ver perfil de Mara').getAttribute('aria-pressed'), 'true');
      for (const [label, screen] of [['Agenda', 'Agenda de Mara'], ['Mis recuerdos', 'Mis recuerdos'], ['Avisos de la escuela', 'Avisos de la escuela']]) {
        await button(label).click();
        await heading(screen).waitFor();
        await check('Familia');
        await button('‹ Volver a Familia').click();
        await heading('Para Mara').waitFor();
      }
      await roundTripTools('Herramientas familiares', 'Familia', 'Para Mara');

      await tab('Mi perfil').click();
      await heading('Perfil de Mara').waitFor();
      await check('Mi perfil');
      await roundTripTools('Abrir herramientas y datos guardados', 'Mi perfil', 'Perfil de Mara');
      await tab('Mi perfil').focus();
      await page.keyboard.press('Home');
      await heading('Hoy con Mara').waitFor();
      await check('Hoy');
      assert.equal(await tab('Hoy').evaluate((node) => node === document.activeElement), true);
      assert.deepEqual(errors, []);
      console.log('Expo Web a ' + viewport.width + ' px: las cuatro pestañas permanecen al pie, el contenido es accesible al desplazarse y Familia conserva el perfil y el retorno.');
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
