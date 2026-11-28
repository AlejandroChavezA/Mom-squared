import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: process.env.MOM2_BROWSER || 'chrome', headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-MX' });
  const p = await ctx.newPage();
  // Keep the sample child in the first-year stage when a teammate reruns this months later.
  await p.clock.setFixedTime(new Date('2026-11-28T12:00:00-06:00'));
  const jsErrors = [];
  p.on('pageerror', (e) => jsErrors.push(e.message));
  const b = (name) => p.getByRole('button', { name, exact: true });
  const back = () => b('‹ Volver a Hoy').click();
  await p.goto(process.env.MOM2_EXPO_QA_URL || 'http://localhost:8081');
  p.setDefaultTimeout(45000);
  await b('Comparar guarderías').click();
  await b('Martes').click();
  await p.getByLabel('Entrada al trabajo (HH:MM)').fill('08:00');
  await b('Guardar horario del día').click();
  await p
    .getByText(/43 min de margen/)
    .first()
    .waitFor();
  await b('Guardar Patio del Sol').click();
  await b('Quitar guardería guardada').waitFor();
  await p.getByText(/Cupo por confirmar/).waitFor();
  await back();
  await b('Preparar el siguiente trámite').click();
  await b('Marcar como listo').click();
  await p.getByRole('heading', { name: 'Prepara la solicitud de guardería' }).waitFor();
  await back();
  await b('Elegir un juego para hoy').click();
  await b('Cambiar de juego').click();
  await p.getByLabel('Qué quieres recordar').fill('Me pasó la taza');
  await b('Guardar recuerdo').click();
  await p.getByText('Me pasó la taza', { exact: true }).waitFor();
  await back();
  await b('Abrir mi perfil').click();
  await b('Agregar otro hijo o hija').click();
  await p.getByLabel('Nombre o apodo').fill('Mara');
  await p.getByLabel('Fecha de nacimiento').fill('2018-03-08');
  await b('Crear perfil').click();
  await b('Revisar un aviso escolar').click();
  await p.getByRole('heading', { name: 'Preparar el paso a secundaria' }).waitFor();
  await p.getByLabel('Un paso que queremos agregar').fill('Preguntar por el turno matutino');
  await b('Agregar paso').click();
  await p.getByRole('checkbox', { name: 'Preguntar por el turno matutino' }).click();
  await p.getByLabel('Texto del aviso').fill('Mañana la salida de Mara será por la puerta B.');
  await b('Revisar aviso').click();
  await b('Confirmar aviso para Mara').click();
  await p.getByText('Aviso confirmado para Mara.').waitFor();
  await back();
  await b('Abrir mi perfil').click();
  await b('Secundaria').click();
  await b('Guardar cambios').click();
  await b('Acordar una tarea propia').click();
  await p.getByRole('heading', { name: 'Acuerdos de autonomía' }).waitFor();
  await back();
  await p.reload();
  await b('Acordar una tarea propia').waitFor();
  await p.getByRole('tab', { name: 'Ver el día de Leo' }).click();
  await b('Comparar guarderías').click();
  await b('Martes').click();
  assert.equal(await p.getByLabel('Entrada al trabajo (HH:MM)').inputValue(), '08:00');
  await b('Quitar guardería guardada').waitFor();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await back();
  await p.getByRole('tab', { name: 'Ver el día de Mara' }).click();
  await b('Revisar un aviso escolar').click();
  await p.getByText('Mañana la salida de Mara será por la puerta B.', { exact: true }).waitFor();
  assert.deepEqual(jsErrors, []);
  console.log(
    'Expo Web a 390 px: guardería y horario persistentes, trámite, juego, perfil independiente, avisos con evidencia, checklist y cambio manual a secundaria tras recargar.'
  );
} finally {
  await browser.close();
}
