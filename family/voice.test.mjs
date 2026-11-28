import test from 'node:test';
import assert from 'node:assert/strict';
import {attachDictation, cancelDictation} from './voice.js';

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
