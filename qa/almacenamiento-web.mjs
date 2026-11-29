import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createInitialState } from '../planner.js';
import { FAMILY_KEY, LEGACY_KEY, newMember } from '../family/household.js';

const base = process.env.MOM2_QA_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ channel: process.env.MOM2_BROWSER || 'chrome', headless: true });
const member = newMember('first', 'Lía', '2018-04-15', {});
const current = JSON.stringify({ version: 2, active: member.id, members: [member] });
const legacy = createInitialState();
legacy.profile.childName = 'Mara';

async function verifyRead(key, raw, recovered, name, blockRead) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(({ key, raw, blockRead }) => {
      localStorage.setItem(key, raw);
      const originalRead = Storage.prototype.getItem;
      const originalWrite = Storage.prototype.setItem;
      window.blockFamilyRead = blockRead;
      window.blockFamilyWrite = false;
      window.readOriginal = key => originalRead.call(localStorage, key);
      Storage.prototype.getItem = function(k) {
        if (window.blockFamilyRead && k === key) throw new Error('Lectura interrumpida');
        return originalRead.call(this, k);
      };
      Storage.prototype.setItem = function(k, value) {
        if (window.blockFamilyWrite && k === 'mom2-family-v2') throw new Error('Escritura interrumpida');
        return originalWrite.call(this, k, value);
      };
    }, { key, raw, blockRead });
    await page.goto(base + '/#perfil', { waitUntil: 'commit' });
    const retry = page.getByRole('button', {name:'Reintentar lectura'});
    await retry.waitFor();
    await retry.click();
    assert.equal(await page.locator('.app-shell').isVisible(), false);
    assert.equal(await page.evaluate(k => window.readOriginal(k), key), raw);
    await page.evaluate(({key, recovered}) => {
      window.blockFamilyRead = false;
      localStorage.setItem(key, recovered);
    }, { key, recovered });
    await retry.click();
    const field = page.getByLabel('Nombre o apodo de tu peque');
    await field.waitFor();
    assert.equal(await field.inputValue(), name);

    await page.evaluate(() => { window.blockFamilyWrite = true; });
    await field.fill(name + ' Sol');
    await page.getByRole('button', {name:'Guardar cambios', exact:true}).click();
    const save = page.getByRole('button', {name:'Reintentar guardado'});
    await save.waitFor();
    assert.equal(await page.evaluate(k => window.readOriginal(k), key), recovered);
    await page.evaluate(() => { window.blockFamilyWrite = false; });
    await save.click();
    await save.waitFor({ state:'hidden' });
    await page.getByText('Cambios guardados en este navegador.', { exact:true }).waitFor();
    const family = await page.evaluate(k => JSON.parse(window.readOriginal(k)), FAMILY_KEY);
    assert.equal(family.members[0].profile.childName, name + ' Sol');
    assert.equal(await page.evaluate(k => window.readOriginal(k), LEGACY_KEY), null);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

try {
  await verifyRead(FAMILY_KEY, current, current, 'Lía', true);
  await verifyRead(FAMILY_KEY, '{', current, 'Lía', false);
  await verifyRead(LEGACY_KEY, 'null', JSON.stringify(legacy), 'Mara', false);
  console.log('Web independiente: un fallo de lectura y dos archivos ilegibles conservaron sus bytes. Tras reintentar se recuperaron v1 y v2, y se guardaron los cambios pendientes.');
} finally {
  await browser.close();
}
