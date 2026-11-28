// Run against the local Mom² server on a Mac with the Spanish speech model installed.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const base = process.env.MOM2_QA_URL || 'http://127.0.0.1:4173';
const temp = await mkdtemp(join(tmpdir(),'mom2-asr-eval-'));
let browser;
try {
  const recording = join(temp,'horario.wav');
  execFileSync('/usr/bin/say',['-v','Paulina','-o',recording,'--data-format=LEI16@44100','Los martes entro a trabajar a las ocho de la mañana.']);
  browser = await chromium.launch({
    channel:process.env.MOM2_BROWSER || 'chrome',headless:true,
    args:['--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+recording],
  });
  const context = await browser.newContext({viewport:{width:390,height:844},locale:'es-MX',permissions:['microphone']});
  const page = await context.newPage();
  let uploads = 0;
  page.on('request',req=>{if (req.url().endsWith('/api/voice/transcribe')) uploads++;});
  await page.goto(base);
  await page.getByRole('button',{name:'Explorar el ejemplo'}).click();
  const area = page.locator('#home-dictation');
  const start = area.getByRole('button',{name:'Dictar por voz'});
  const status = area.getByRole('status');
  await page.locator('#ask').fill('Mi horario.');
  await start.click();
  await status.getByText(/Grabando/).waitFor({timeout:45000});
  await area.getByRole('button',{name:'Cancelar dictado'}).click();
  assert.equal(uploads,0);
  assert.equal(await page.locator('#ask').inputValue(),'Mi horario.');
  await start.click();
  await status.getByText(/Grabando/).waitFor();
  // Capture one full utterance from Chrome's virtual microphone, which loops the clip.
  await new Promise(resolve=>setTimeout(resolve,4300));
  assert.equal(uploads,0);
  await area.getByRole('button',{name:'Terminar dictado'}).click();
  await status.getByText(/Revisa y corrige/).waitFor({timeout:60000});
  const text = await page.locator('#ask').inputValue();
  assert.match(text,/martes/i);assert.match(text,/ocho|8/i);
  assert.equal(uploads,1);
  await page.locator('#ask').fill('Los martes entro a las ocho de la mañana.');
  assert.equal(await page.locator('#interpretation').innerText(),'');
  await page.getByRole('button',{name:'Enviar consulta'}).click();
  await page.getByRole('button',{name:'Confirmar y comparar'}).waitFor();
  await area.getByRole('button',{name:'Dictar por voz'}).click();
  await status.getByText(/Grabando/).waitFor();
  await page.getByRole('button',{name:'Familia',exact:true}).click();
  assert.equal(uploads,1);
  const denied = await browser.newContext({viewport:{width:390,height:844},locale:'es-MX'});
  await denied.grantPermissions([],{origin:new URL(base).origin});
  const other = await denied.newPage();
  await other.goto(base);
  await other.getByRole('button',{name:'Explorar el ejemplo'}).click();
  await other.locator('#home-dictation button').getByText('Dictar por voz').click();
  await other.getByText(/Micrófono sin permiso/).waitFor();
  await other.locator('#ask').fill('Puedo escribir sin micrófono');
  console.log('Chrome móvil emulado, audio local en español, revisión y confirmación, cancelación sin envío y permiso denegado. Transcripción de prueba:',text);
} finally {
  await browser?.close();await rm(temp,{recursive:true,force:true});
}
