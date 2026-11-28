import {analyzeNotice, confirmNotice, emptyNotices, familyDraft, localDay, reviewNotice} from './notices.js';
import {attachDictation} from '../family/voice.js';

const prefix = 'mom2-school-v1:';
const memory = new Map();
const unsaved = new Set();
const mounted = new WeakMap();
const keyFor = id => prefix + encodeURIComponent(id);
function read(id) {
  if (unsaved.has(id)) return memory.get(id);
  try {
    const raw = localStorage.getItem(keyFor(id));
    if (!raw) return emptyNotices();
    const state = JSON.parse(raw);
    if (state.version === 1 && Array.isArray(state.documents) && Array.isArray(state.actions)) return state;
  } catch { /* Continue with the last state available in this tab. */ }
  return memory.get(id) || emptyNotices();
}

function save(id, state) {
  memory.set(id, state);
  let stored = true;
  try { localStorage.setItem(keyFor(id),JSON.stringify(state)); unsaved.delete(id); }
  catch { stored = false; unsaved.add(id); }
  window.dispatchEvent(new Event('mom2-school-change'));
  return stored;
}

export function clearSchoolChild(id) {
  memory.delete(id);
  unsaved.delete(id);
  try { localStorage.removeItem(keyFor(id)); } catch {}
}

export function clearSchoolData() {
  memory.clear();
  unsaved.clear();
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key);
  } catch {}
}

export function getSchoolActions(childId) {
  return read(childId).actions.filter(action => action.childId === childId);
}

function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(text, onClick, className = 'secondary-button') {
  const element = el('button',text,className);
  element.type = 'button';
  element.addEventListener('click', onClick);
  return element;
}

function field(title, input) {
  const label = el('label',title,'school-field');
  label.append(input);
  return label;
}

function input(type, value = '') {
  const element = el('input');
  element.type = type;
  element.value = value;
  return element;
}

function statusNode() {
  const node = el('p','','school-status');
  node.setAttribute('role','status');
  return node;
}

export function mountSchool(container, context) {
  mounted.get(container)?.abort();
  const lifecycle = new AbortController();
  mounted.set(container,lifecycle);
  const child = {...context.getChild()};
  if (!child.id) return;
  const children = () => context.getChildren?.() || [child];
  const wrapper = el('div','','school-module');
  const current = () => wrapper.isConnected && context.getChild().id === child.id;
  const panel = el('section','','form-card school-panel');
  const title = el('h3','Avisos de la escuela');
  const text = el('textarea');
  text.rows = 3; text.maxLength = 5000;
  text.placeholder = 'Ej. Mañana la salida de '+child.name+' será por la puerta A.';
  const voice = el('div');
  const received = input('date',localDay());
  received.required = true;
  const sourceField = el('details','','school-import');
  sourceField.append(el('summary','Leer una captura de la escuela'));
  const imageFile = input('file');
  imageFile.accept = 'image/png,image/jpeg';
  const imageStatus = statusNode();
  sourceField.append(field('Captura JPG o PNG, hasta 4 MB',imageFile),el('p','Al elegir la captura, el servidor de esta demo extrae el texto y descarta la imagen.'),imageStatus);
  const draftArea = el('div','','school-review');
  const notesArea = el('div','','school-saved');
  const noticeStatus = statusNode();
  let source = 'texto';
  let imageRequest = 0;
  let interpretRequest = 0;
  imageFile.addEventListener('change', async () => {
    const request = ++imageRequest;
    const file = imageFile.files[0];
    if (!file) return;
    draftArea.replaceChildren();
    if (file.size > 4*1024*1024) {imageStatus.textContent = 'La captura supera 4 MB. Prueba una imagen más pequeña o escribe el aviso.';return;}
    imageStatus.textContent = 'Leyendo la captura…';
    try {
      const response = await fetch('/api/school/ocr',{method:'POST', headers:{'Content-Type':file.type}, body:file, signal:AbortSignal.timeout(90000)});
      const result = await response.json();
      if (!current() || request !== imageRequest) return;
      if (!response.ok || !result.text) throw new Error();
      text.value = result.text;
      source = 'captura revisada'; imageStatus.textContent = 'Revisa y corrige la transcripción antes de interpretar.'; text.focus();
    } catch {
      if (current() && request === imageRequest) imageStatus.textContent = 'No pude leer la captura. Puedes pegar o escribir lo que dice.';
    }
  });
  text.addEventListener('input', () => {imageRequest++;interpretRequest++; draftArea.replaceChildren(); noticeStatus.textContent='';});
  received.addEventListener('change', () => {interpretRequest++;draftArea.replaceChildren();noticeStatus.textContent='';});
  const controls = el('div','','school-controls');
  controls.append(button('Revisar aviso', async () => {
    noticeStatus.textContent = '';
    if (!text.value.trim()) {noticeStatus.textContent = 'Pega o escribe el aviso escolar.'; text.focus(); return;}
    if (!received.reportValidity()) return;
    const token = ++interpretRequest;
    const original = text.value;
    noticeStatus.textContent = 'Interpretando el mensaje…';
    let selection;
    try {
      const response = await fetch('/api/school/interpret',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:original}),signal:AbortSignal.timeout(20000)});
      if (response.ok) selection=await response.json();
    } catch { /* The browser can interpret and review without a server. */ }
    if (!current() || token!==interpretRequest) return;
    const draft = analyzeNotice({text:original, child, children:children(), receivedOn:received.value, source, selection});
    noticeStatus.textContent = 'Propuesta preparada con '+draft.mode+'.';
    draftArea.replaceChildren();
    if (draft.question || draft.childMatch === 'other') {
      noticeStatus.textContent = draft.question ? 'Encontré una pregunta. Espera la respuesta de la escuela antes de crear un pendiente.' : 'Este aviso menciona a otro menor. Cambia de perfil para registrarlo.';
      return;
    }
    renderReview(draft);
  }, 'primary-button'),voice);
  panel.append(title,field('Mensaje original',text),el('p','Al revisar el mensaje, lo envías al servidor de Mom² para que alfre.si lo interprete.'),sourceField,field('Fecha en que se envió el aviso',received),controls,noticeStatus,draftArea);
  wrapper.append(panel,notesArea);
  container.replaceChildren(wrapper);
  attachDictation(text,voice);
  window.addEventListener('storage', event=>{
    if (current() && (event.key===keyFor(child.id) || event.key===null)) {
      renderSaved();
      window.dispatchEvent(new Event('mom2-school-change'));
    }
  },{signal:lifecycle.signal});
  renderSaved();

  function renderReview(draft) {
    const form = el('form','','school-review-form');
    const sourceQuote = el('select');
    // Use exact lines from the source when manual review is needed.
    const lines = draft.original.split(/\n|(?<=[.!?])\s+/).map(s=>s.trim()).filter(Boolean);
    const quotes = [...new Set([draft.evidence,...lines].filter(Boolean))];
    for (const line of quotes) sourceQuote.append(new Option(line,line));
    const eventDate = input('date',draft.date);
    eventDate.required = true;
    const instruction = el('textarea'); instruction.rows=2; instruction.required=true; instruction.maxLength=1500; instruction.value=draft.instruction;
    const topic = el('select'); topic.append(new Option('Salida o recogida','salida'),new Option('Encargo escolar','encargo')); topic.value=draft.kind;
    const gate = input('text',draft.gate); gate.maxLength=50;
    const gateField = field('Puerta vigente, si se conoce',gate); gateField.hidden = topic.value !== 'salida';
    topic.addEventListener('change',()=>{gateField.hidden=topic.value !== 'salida';});
    const target = el('select'); target.append(new Option('Según el tipo y la fecha del aviso',''));
    const state = read(child.id);
    for (const action of state.actions) target.append(new Option(action.date+' · '+action.instruction,action.id));
    const targetField = field('Si corrige un pendiente, elige cuál',target);
    targetField.hidden = state.actions.length === 0;
    const confirmFor = input('checkbox'); confirmFor.required=true;
    const affirm = el('label','','school-check'); affirm.append(confirmFor,document.createTextNode('Confirmo que corresponde a '+child.name+'.'));
    const warning = statusNode();
    const resolve = el('div','','school-controls');
    const submit = el('button','Guardar pendiente','primary-button'); submit.type='submit';
    sourceQuote.addEventListener('change',()=>{
      const part=analyzeNotice({text:sourceQuote.value,child,receivedOn:draft.receivedOn});
      instruction.value=sourceQuote.value;eventDate.value=part.date;gate.value=part.gate;topic.value=part.kind;gateField.hidden=topic.value!=='salida';
    });
    form.append(el('h4','Revisar para '+child.name));
    if (draft.uncertain) form.append(el('p','Hay instrucciones que requieren aclaración. Elige la frase que la escuela confirmó y comprueba la fecha y la puerta.'));
    if (draft.childMatch !== 'selected') form.append(el('p',draft.childMatch === 'ambiguous' ? 'El nombre es ambiguo. Comprueba a quién iba dirigido.' : 'Comprueba a quién iba dirigido el mensaje.'));
    form.append(field('Frase de origen',sourceQuote),field('Instrucción',instruction),field('Fecha de la actividad',eventDate),field('Tipo de aviso',topic),gateField,targetField,affirm,submit,warning,resolve);
    form.addEventListener('input',()=>{resolve.replaceChildren(); warning.textContent='';});
    form.addEventListener('submit', event=>{
      event.preventDefault();
      resolve.replaceChildren();
      if (!current() || !form.reportValidity()) return;
      const revised = {...draft,date:eventDate.value,instruction:instruction.value.trim(), kind:topic.value,gate:gate.value.trim(), evidence:sourceQuote.value};
      const review = reviewNotice(read(child.id),revised,target.value);
      const finish = async version => {
        const apply = () => {
          if (!current()) return;
          const result = confirmNotice(read(child.id),revised,{targetId:target.value,replaceVersion:version, confirmedFor:child.id});
          if (result.status === 'duplicate') {warning.textContent='Este aviso ya se registró. Se conserva el plan vigente.'; return;}
          if (result.status === 'conflict') {warning.textContent='El pendiente cambió. Revisa la versión vigente antes de volver a confirmar.';resolve.replaceChildren();return;}
          if (result.status !== 'saved') {warning.textContent='Comprueba la fecha, el destinatario y la frase de origen.';return;}
          const stored = save(child.id,result.state);
          text.value=''; source='texto';imageFile.value='';imageStatus.textContent='';draftArea.replaceChildren();
          noticeStatus.textContent=stored ? 'El plan de '+child.name+' está actualizado.' : 'El cambio está disponible solo en esta pestaña.';
          renderSaved();
        };
        notesArea.inert = true;
        form.inert = true;
        try {
          if (navigator.locks?.request) await navigator.locks.request(keyFor(child.id),apply);
          else apply();
        } catch { warning.textContent='No pude coordinar el cambio. Reintenta para revisar la versión vigente.'; }
        finally { notesArea.inert=false;form.inert=false; }
      };
      if (review.status === 'existing') {
        warning.textContent='Ya hay un pendiente: «'+review.action.instruction+'» ('+review.action.date+'). ¿La escuela confirmó que este mensaje lo sustituye?';
        resolve.append(button('Sustituir con este aviso',()=>finish(review.action.documentId)),button('Conservar el vigente',()=>{resolve.replaceChildren();warning.textContent='El pendiente conserva su versión anterior.';},'quiet-button'));
      } else finish('');
    });
    draftArea.replaceChildren(form);
    instruction.focus();
  }

  function renderSaved() {
    const state=read(child.id);
    notesArea.replaceChildren();
    if (!state.actions.length) return;
    const list=el('section','','form-card school-panel');
    list.append(el('h3','Pendientes de '+child.name));
    for (const action of [...state.actions].sort((a,b)=>a.date.localeCompare(b.date))) {
      const item=el('article','','school-action');
      item.append(el('strong',action.instruction),el('p',action.date+(action.gate ? ' · Puerta '+action.gate : '')));
      const sources=el('details');sources.append(el('summary','Ver avisos originales'));
      for (const doc of state.documents.filter(doc=>doc.actionId===action.id)) {
        sources.append(el('p',(doc.id===action.documentId?'Vigente':'Anterior')+' · '+doc.receivedOn+' · '+doc.source),el('blockquote',doc.original));
      }
      item.append(sources);list.append(item);
    }
    const share=el('section','','form-card school-panel');
    const day=el('select');
    for (const date of [...new Set(state.actions.map(a=>a.date))].sort()) day.append(new Option(date,date));
    const person=input('text');person.maxLength=80;person.placeholder='Ej. la abuela Rosa';
    const buttons=el('div','','school-controls');
    const result=el('div');
    const feedback=statusNode();
    const generate = mode=>{
      const value=familyDraft(getSchoolActions(child.id),{child,date:day.value,person:person.value,mode});
      if (!value) {feedback.textContent='Escribe el nombre o parentesco de quien va a recogerle.';person.focus();return;}
      feedback.textContent='';
      const output=el('textarea');output.rows=4;output.value=value;
      const actions=el('div','','school-controls');
      actions.append(button('Copiar borrador',async()=>{
        try {await navigator.clipboard.writeText(output.value);feedback.textContent='Borrador copiado.';}
        catch {output.select();feedback.textContent='Seleccioné el borrador para que lo copies.';}
      }));
      if (typeof navigator.share==='function') actions.append(button('Compartir borrador', async()=>{
        try {await navigator.share({text:output.value});}
        catch(error) {if(error.name!=='AbortError') feedback.textContent='Puedes copiar el borrador.';}
      }));
      result.replaceChildren(field('Borrador editable',output),actions);
    };
    day.addEventListener('change',()=>result.replaceChildren());person.addEventListener('input',()=>result.replaceChildren());
    buttons.append(button('Preparar relevo',()=>generate('relevo')),button('Cuéntaselo conmigo',()=>generate('cuento')));
    share.append(el('h3','Preparar la recogida'),field('Día',day),field('¿Quién recoge a '+child.name+'?',person),buttons,result,feedback);
    notesArea.append(list,share);
  }
}
