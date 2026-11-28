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
  if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder && window.OfflineAudioContext) {
    const start = control('Dictar por voz', begin);
    const stop = control('Terminar dictado', finish);
    const discard = control('Cancelar dictado', cancel);
    const privacy = document.createElement('small');
    privacy.textContent = 'Al terminar, el servidor de Mom² transcribe el audio en español y lo elimina. Puedes cancelar antes de enviarlo.';
    area.append(start, stop, discard, privacy, message);
    container.append(area);
    let current = null;
    function idle() {
      start.hidden = false; stop.hidden = discard.hidden = true;
      field.readOnly = false;
      if (recording === cancel) recording = null;
    }
    function release(s) {
      clearTimeout(s.limit);
      if (s.recorder?.state === 'recording') s.recorder.stop();
      for (const track of s.stream?.getTracks() || []) track.stop();
    }
    function cancel() {
      if (!current) return;
      const s = current; current = null;
      s.abort.abort();release(s);s.parts.length = 0;
      message.textContent = 'Dictado cancelado.';field.value = s.base;idle();
    }
    function failure(s,text) {
      if (current !== s) return;
      release(s);s.parts.length = 0;current = null;
      field.value = s.base;message.textContent = text;idle();
    }
    async function begin() {
      cancelDictation();
      const s = {base:field.value,parts:[],abort:new AbortController()};
      current = s;recording = cancel;
      start.hidden = true;discard.hidden = false;stop.hidden = true;field.readOnly = true;
      message.textContent = 'Comprobando el dictado local…';
      try {
        const status = await fetch('/api/voice/status',{signal:s.abort.signal,cache:'no-store'});
        if (!status.ok || !(await status.json()).available) throw new Error('El servidor de Mom² no tiene dictado local en español. Puedes escribir o usar el teclado.');
        if (current !== s) return;
        message.textContent = 'Esperando permiso del micrófono…';
        const stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
        if (current !== s) {for (const track of stream.getTracks()) track.stop();return;}
        s.stream = stream;
        const recorder = new MediaRecorder(stream);s.recorder = recorder;
        s.stopped = new Promise((resolve,reject)=>{
          recorder.onstop = resolve;
          recorder.onerror = () => reject(new Error('El micrófono dejó de grabar.'));
        });
        // A recording can fail before the user presses Finish.
        s.stopped.catch(()=>failure(s,'El micrófono dejó de grabar. Puedes escribir o reintentar.'));
        recorder.ondataavailable = event=>{if (current === s && event.data.size) s.parts.push(event.data);};
        recorder.start(1000);
        stop.hidden = false;stop.disabled = false;
        message.textContent = 'Grabando. Puedes terminar o cancelar.';
        s.limit = setTimeout(()=>{
          if (current !== s || s.submitted) return;
          release(s);
          message.textContent = 'Se alcanzó el límite de 45 segundos. Termina para transcribir o cancela.';
        },45000);
      } catch (err) {
        const denied = err.name === 'NotAllowedError' || err.name === 'SecurityError';
        failure(s,denied?'Micrófono sin permiso. Puedes escribir aquí.':err.message || 'No se pudo abrir el micrófono.');
      }
    }
    async function finish() {
      const s = current;
      if (!s?.recorder || s.submitted) return;
      s.submitted = true;stop.disabled = true;
      message.textContent = 'Transcribiendo en el servidor de Mom²…';
      try {
        release(s);await s.stopped;
        if (current !== s) return;
        const recordingBlob = new Blob(s.parts,{type:s.recorder.mimeType});
        s.parts.length = 0;
        const wave = await toWav(recordingBlob);
        if (current !== s) return;
        const response = await fetch('/api/voice/transcribe',{method:'POST',body:wave,headers:{'Content-Type':'audio/wav'},signal:s.abort.signal});
        const data = await response.json();
        if (current !== s) return;
        if (!response.ok || !data.text) throw new Error(data.error || 'No se distinguieron palabras. Puedes reintentar o escribir.');
        field.value = [s.base.trimEnd(),data.text.trim()].filter(Boolean).join(' ');
        field.dispatchEvent(new Event('input',{bubbles:true}));
        message.textContent = 'Revisa y corrige el texto antes de enviarlo.';
        current = null;idle();field.focus();
      } catch (err) {failure(s,err.message || 'No se pudo transcribir. Puedes reintentar o escribir.');}
    }
    idle();
    return;
  }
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
    if (!Recognition || !('processLocally' in Recognition.prototype)) return;
    cancelDictation();
    const recognizer = new Recognition();
    session = recognizer;
    recording = cancel;
    base = field.value;
    transcript = '';
    cancelled = false;
    recognizer.processLocally = true;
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
  if (Recognition && 'processLocally' in Recognition.prototype) {
    const privacy = document.createElement('small');
    privacy.textContent = 'El dictado usa el modelo de voz instalado en tu navegador.';
    area.append(start, stop, discard, privacy, message);
  } else {
    message.textContent = 'Puedes escribir o usar el micrófono de tu teclado.';
    area.append(message);
  }
  container.append(area);
}

// OfflineAudioContext decodes browser-specific MediaRecorder formats and mixes to mono.
// Its samplerate fixes both the duration cap and the format expected by Apple Speech.
async function toWav(blob) {
  if (!blob.size || blob.size > 5000000) throw new Error('El audio quedó vacío o superó el límite de grabación.');
  const rate = 16000;
  const decoder = new OfflineAudioContext(1,1,rate);
  const decoded = await decoder.decodeAudioData(await blob.arrayBuffer());
  const frames = Math.min(Math.ceil(decoded.duration * rate),45 * rate);
  if (!frames) throw new Error('No se grabó audio.');
  const mixer = new OfflineAudioContext(1,frames,rate);
  const source = mixer.createBufferSource();
  source.buffer = decoded;source.connect(mixer.destination);source.start();
  const mono = (await mixer.startRendering()).getChannelData(0);
  return pcmWave(mono);
}

export function pcmWave(samples) {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  function label(offset,text) {
    for (let i=0;i<text.length;i++) view.setUint8(offset+i,text.charCodeAt(i));
  }
  label(0,'RIFF');view.setUint32(4,bytes.byteLength-8,true);
  label(8,'WAVE');label(12,'fmt ');view.setUint32(16,16,true);
  view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,16000,true);view.setUint32(28,32000,true);
  view.setUint16(32,2,true);view.setUint16(34,16,true);
  label(36,'data');view.setUint32(40,samples.length*2,true);
  for (let i=0;i<samples.length;i++) {
    const amplitude = Math.max(-1,Math.min(1,samples[i]));
    view.setInt16(44+i*2,Math.round(amplitude * (amplitude < 0 ? 32768 : 32767)),true);
  }
  return new Blob([bytes],{type:'audio/wav'});
}
