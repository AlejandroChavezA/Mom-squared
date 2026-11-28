import test from 'node:test';
import assert from 'node:assert/strict';
import {attachDictation, cancelDictation, pcmWave} from './voice.js';

class Element extends EventTarget {
  constructor() { super(); this.children = []; this.value = ''; }
  append(...children) { this.children.push(...children); }
  setAttribute() {}
  focus() {}
  click() { this.dispatchEvent(new Event('click')); }
}
test('el dictado admite corrección, cancelación y captura manual ante ruido o permiso denegado', () => {
  let microphone;
  class Recognition {
    start() { microphone = this; }
    stop() { this.onend(); }
    abort() { this.onend(); }
  }
  Recognition.prototype.processLocally = false;
  globalThis.document = {createElement: () => new Element()};
  globalThis.window = {SpeechRecognition: Recognition};
  try {
    const field = new Element(), container = new Element();
    field.value = 'El martes';
    attachDictation(field,container);
    const [start,stop,discard,,status] = container.children[0].children;
    start.click(); microphone.onresult({results:[[{transcript:'entro temprano'}]]}); stop.click();
    assert.equal(field.value,'El martes entro temprano'); assert.equal(field.readOnly,false);
    field.value = 'El martes entro a las ocho';
    start.click(); microphone.onresult({results:[[{transcript:'inaudible'}]]}); discard.click();
    assert.equal(field.value,'El martes entro a las ocho'); assert.match(status.textContent,/cancelado/);
    start.click(); microphone.onerror({error:'not-allowed'}); assert.match(status.textContent,/permiso/);
    start.click(); microphone.onerror({error:'no-speech'}); assert.match(status.textContent,/escribir/);
    start.click(); cancelDictation(); assert.equal(field.readOnly,false);
    assert.equal(field.value,'El martes entro a las ocho');
  } finally { delete globalThis.document; delete globalThis.window; }
});

test('la grabación para dictado tiene PCM mono a 16 kHz y rechaza un formato o duración inválidos',async()=>{
  const {validWav} = await import('./transcribe.mjs');
  const buf = Buffer.from(await pcmWave(new Float32Array([-2,0,2])).arrayBuffer());
  assert.ok(validWav(buf));
  assert.equal(buf.readInt16LE(44),-32768);
  assert.equal(buf.readInt16LE(48),32767);
  assert.equal(validWav(buf.subarray(0,40)),false);
  assert.equal(validWav(Buffer.alloc(44+16000*2*46)),false);
  buf.writeUInt32LE(48000,24);assert.equal(validWav(buf),false);
});
