import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { newMember } from '../family/household.js';
import { initialStore, MOBILE_KEY } from '../mobile/state.js';
import { analyzeNotice, confirmNotice, emptyNotices } from '../school/notices.js';

const expo = new URL(process.env.MOM2_EXPO_QA_URL || 'http://localhost:8081');
const today = '2026-11-25';
const nextWeek = '2026-12-02';
const oldMemory = 'Leo siguió el sonajero.';
const otherMemory = 'Mara terminó su cuento.';
const reminder = 'Preparar la bolsa azul';
const journalEntry = 'Leo dibujó un caracol.';
const revisedEntry = 'Leo dibujó un caracol verde.';

function schoolNote(member, date, gate) {
  const child = { id: member.id, name: member.profile.childName };
  const text = 'La salida de ' + child.name + ' el ' + date + ' será por la puerta ' + gate + '.';
  const draft = analyzeNotice({ text, child, children: [child], receivedOn: today, source: 'texto' });
  const result = confirmNotice(member.growth.schoolNotices || emptyNotices(), draft, { confirmedFor: child.id });
  assert.equal(result.status, 'saved');
  member.growth.schoolNotices = result.state;
  return result.action.instruction;
}

const store = initialStore();
const leo = store.family.members[0];
const mara = newMember('second', 'Mara', '2018-03-08', leo.profile);
store.family.members.push(mara);
// These two memories have the original game format, without journal IDs.
leo.growth.memories = [{ date: '22/11/2026', note: oldMemory, game: 'Una voz conocida' }];
mara.growth.memories = [{ date: '22/11/2026', note: otherMemory }];
const noticeToday = schoolNote(leo, today, 'A');
const noticeNextWeek = schoolNote(leo, nextWeek, 'C');
const noticeSibling = schoolNote(mara, today, 'B');

async function checkWidth(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'La vista tiene desbordamiento horizontal.');
}

const browser = await chromium.launch({ channel: process.env.MOM2_BROWSER || 'chrome', headless: true });
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const context = await browser.newContext({ viewport, locale: 'es-MX', timezoneId: 'America/Chihuahua' });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.setDefaultTimeout(30000);
      await page.clock.setFixedTime(new Date(today + 'T12:00:00-06:00'));
      await page.addInitScript(({ origin, key, raw }) => {
        if (location.origin === origin && !sessionStorage.getItem('qa-agenda')) {
          localStorage.setItem(key, raw);
          sessionStorage.setItem('qa-agenda', '1');
        }
      }, { origin: expo.origin, key: MOBILE_KEY, raw: JSON.stringify(store) });
      const button = (name) => page.getByRole('button', { name, exact: true });
      const text = (value) => page.getByText(value, { exact: true });
      const field = (label) => page.getByRole('textbox', { name: label, exact: true });
      const back = () => button('‹ Volver a Hoy').click();
      const openAgenda = () => button('Abrir agenda').click();
      const openMemories = () => button('Mis recuerdos').click();
      const editMemory = () => page.getByRole('button', { name: /^Editar recuerdo\b/ }).click();

      await page.goto(expo.href);
      await page.getByRole('heading', { name: 'Hoy con Leo', exact: true }).waitFor();
      await checkWidth(page);
      await openAgenda();
      await text(noticeToday).waitFor();
      assert.equal(await text(noticeSibling).count(), 0);
      assert.equal(await text(noticeNextWeek).count(), 0);
      await checkWidth(page);
      await button('Semana siguiente').click();
      await text(noticeNextWeek).waitFor();
      assert.equal(await text(noticeToday).count(), 0);
      await button('Ver avisos escolares').click();
      await page.getByRole('heading', { name: 'Avisos de la escuela', exact: true }).waitFor();
      await button('‹ Volver a la agenda').click();
      await text(noticeNextWeek).waitFor();
      assert.equal(await text(noticeToday).count(), 0);
      await button('Semana anterior').click();
      await text(noticeToday).waitFor();
      const thursday = page.getByRole('button', { name: /^jueves,? 26 de noviembre/i });
      await thursday.focus();
      await page.keyboard.press('Enter');
      await text('Sin actividades para este día.').waitFor();
      assert.equal(await thursday.getAttribute('aria-pressed'), 'true');
      await button('Hoy').click();
      await text(noticeToday).waitFor();
      await field('Título del recordatorio').fill(reminder);
      await field('Fecha (AAAA-MM-DD)').fill(today);
      await field('Hora opcional (HH:MM)').fill('08:15');
      await button('Guardar recordatorio').click();
      const done = page.getByRole('checkbox', { name: reminder, exact: true });
      await text('Recordatorio agregado para Leo.').waitFor();
      await done.scrollIntoViewIfNeeded();
      await done.click();
      const checked = page.getByRole('checkbox', { name: reminder, exact: true, checked: true });
      await checked.waitFor();
      await back();
      await openMemories();
      await text(oldMemory).waitFor();
      assert.equal(await text(otherMemory).count(), 0);
      await checkWidth(page);
      await button('Nuevo recuerdo').click();
      await field('Qué quieres recordar').fill(journalEntry);
      await button('Guardar recuerdo').click();
      await text(journalEntry).waitFor();
      await field('Buscar en mis recuerdos').fill('caracol');
      assert.equal(await text(oldMemory).count(), 0);
      await editMemory();
      await field('Qué quieres recordar').fill(revisedEntry);
      await button('Guardar recuerdo').click();
      await text(revisedEntry).waitFor();
      await page.reload();
      await openMemories();
      await text(revisedEntry).waitFor();
      await text(oldMemory).waitFor();
      await back();
      await openAgenda();
      assert.equal(await done.isChecked(), true);
      await back();
      await page.getByRole('tab', { name: 'Ver el día de Mara', exact: true }).click();
      await openAgenda();
      await text(noticeSibling).waitFor();
      assert.equal(await text(noticeToday).count(), 0);
      assert.equal(await done.count(), 0);
      await back();
      await openMemories();
      await text(otherMemory).waitFor();
      assert.equal(await text(revisedEntry).count(), 0);
      assert.equal(await text(oldMemory).count(), 0);
      await back();
      await page.getByRole('tab', { name: 'Ver el día de Leo', exact: true }).click();
      await openAgenda();
      await button('Eliminar ' + reminder).click();
      await button('Cancelar').click();
      assert.equal(await done.isChecked(), true);
      await button('Eliminar ' + reminder).click();
      await button('Confirmar eliminación').click();
      await done.waitFor({ state: 'detached' });
      await page.reload();
      await openAgenda();
      await text(noticeToday).waitFor();
      assert.equal(await done.count(), 0);
      assert.deepEqual(errors, []);
      console.log('Expo Web a ' + viewport.width + ' px: agenda, avisos por fecha, recuerdos anteriores, búsqueda, edición, recarga y aislamiento de hermanos.');
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
