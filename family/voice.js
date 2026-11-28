const controls = new WeakMap();
let recording = null;
export function cancelDictation() { recording?.(); }

export function attachDictation(field, container) {
  if (controls.has(field)) return;
  const area = document.createElement('div');
  area.className = 'dictation-controls';
  controls.set(field, area);
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const message = document.createElement('span');
  message.setAttribute('role', 'status');
  const control = (label, fn) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quiet-button';
    button.textContent = label;
    button.addEventListener('click', fn);
    return button;
  };
  let session;
  let base;
  let transcript;
  let cancelled;
  function finish(abort) {
    if (!session) return;
    cancelled = abort;
    try { abort ? session.abort() : session.stop(); } catch { /* Puede haber terminado al soltar el micrófono. */ }
    if (abort) {
      field.value = base;
      message.textContent = 'Dictado cancelado.';
      idle();
    }
  }
  function idle() {
    session = null;
    if (recording === cancel) recording = null;
    start.hidden = false;
    stop.hidden = discard.hidden = true;
    field.readOnly = false;
  }
  const cancel = () => finish(true);
  const start = control('Dictar por voz', () => {
    if (!Recognition) return;
    cancelDictation();
    const recognizer = new Recognition();
    session = recognizer;
    recording = cancel;
    base = field.value;
    transcript = '';
    cancelled = false;
    recognizer.lang = 'es-MX';
    recognizer.interimResults = true;
    recognizer.continuous = false;
    recognizer.onresult = event => {
      if (session !== recognizer || cancelled) return;
      transcript = Array.from(event.results, result => result[0]?.transcript || '').join(' ').trim();
      field.value = [base.trimEnd(), transcript].filter(Boolean).join(' ');
    };
    recognizer.onerror = e => {
      if (session !== recognizer) return;
      field.value = base;
      message.textContent = e.error === 'not-allowed' ? 'Micrófono sin permiso. Puedes escribir aquí.' : 'No se pudo transcribir. Puedes reintentar o escribir.';
      idle();
    };
    recognizer.onend = () => {
      if (session !== recognizer || cancelled) return;
      message.textContent = transcript ? 'Revisa y corrige el texto antes de enviarlo.' : 'No se escuchó texto. Puedes reintentar.';
      idle();
      field.dispatchEvent(new Event('input', {bubbles:true}));
      field.focus();
    };
    try {
      recognizer.start();
      start.hidden = true;
      stop.hidden = discard.hidden = false;
      field.readOnly = true;
      message.textContent = 'Escuchando…';
    } catch { idle(); message.textContent = 'No se pudo abrir el micrófono. Puedes escribir.'; }
  });
  const stop = control('Terminar dictado', () => finish(false));
  const discard = control('Cancelar dictado', cancel);
  idle();
  if (Recognition) {
    const privacy = document.createElement('small');
    privacy.textContent = 'El dictado usa el servicio de voz de tu navegador, que puede procesar audio en línea.';
    area.append(start, stop, discard, privacy, message);
  } else {
    message.textContent = 'Puedes escribir o usar el micrófono de tu teclado.';
    area.append(message);
  }
  container.append(area);
}
