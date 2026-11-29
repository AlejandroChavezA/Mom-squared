import {gameFor,outingPlan,actualOuting,recentEstimate,availableMoments,momentQuery} from './model.js';

const storeKey = 'mom2-extras-v1';
function read() {
  let data;
  try {data = JSON.parse(localStorage.getItem(storeKey)) || {};} catch {data = {};}
  return {children:data.children || {},moments:Array.isArray(data.moments)?data.moments:[],links:Array.isArray(data.links)?data.links:[]};
}
function write(data) {localStorage.setItem(storeKey,JSON.stringify(data));}
function el(tag,text,cls) {const n = document.createElement(tag);if (text) n.textContent = text;if (cls) n.className = cls;return n;}
function command(label,act,cls='quiet-button') {
  const b = el('button',label,cls);b.type = 'button';b.addEventListener('click',act);return b;
}
async function helpApi(method,key,payload) {
  const headers = key?{Authorization:'Bearer ' + key}:{};
  if (payload) headers['Content-Type'] = 'application/json';
  const res = await fetch(key?'/api/help/shared':'/api/help',{method,cache:'no-store',headers,body:payload?JSON.stringify(payload):undefined});
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || 'No se pudo completar el cambio.'),{status:res.status});
  return data;
}
async function revoke(link) {
  try {await helpApi('DELETE',link.publicKey,{ownerKey:link.ownerKey});}
  catch (error) {if (error.status !== 404) throw error;}
}
export async function clearExtrasData() {
  const data = read();
  for (const link of data.links) await revoke(link);
  localStorage.removeItem(storeKey);
  localStorage.removeItem('mom2-encaje-v1');
}
export async function clearChildExtras(id) {
  const data = read();
  for (const link of data.links.filter(link => link.childId === id)) await revoke(link);
  data.links = data.links.filter(link => link.childId !== id);
  delete data.children[id];
  write(data);
}

export function mountExtras(container,context) {
  const child = context.getChild();
  if (!child?.id) {container.replaceChildren();return;}
  const id = child.id;
  container.innerHTML = `
    <div class="extra-list">
      <details class="form-card extra-detail" data-game><summary>Sus pequeños estrenos</summary>
      <div class="extra-inside"><p data-age></p><div class="extra-activity"><div data-picture role="img"></div><div><h3 data-game-title></h3><p data-observe></p><p data-play></p></div></div>
      <p class="extra-source">Ideas de juego de <a class="source-link" href="https://www.unicef.org/peru/crianza/orientacion-padres-crecer-aprender-jugando" target="_blank" rel="noopener noreferrer">UNICEF Perú</a> y del <a class="source-link" href="https://www.unicef.org/parenting/es/desarrollo-infantil/consejos-crianza" target="_blank" rel="noopener noreferrer">portal de crianza de UNICEF</a>.</p>
      <button type="button" class="secondary-button" data-next-game>Probar otra actividad</button>
      <form data-memory-form><div class="field-grid"><label>Un recuerdo que quiero guardar<input name="note" maxlength="220" required placeholder="Hoy volvió a buscar la pelota"></label></div><button class="quiet-button">Guardar recuerdo</button></form>
      <div data-memories></div><p role="status" data-game-status></p></div></details>
      <details class="form-card extra-detail" data-outing><summary>¿A qué hora empezamos a salir?</summary>
      <div class="extra-inside"><form data-plan><div class="field-grid">
      <label>Hora a la que queremos llegar<input name="arrival" type="time" value="08:00" required></label>
      <label>Prepararnos (min)<input name="prep" type="number" min="0" max="240" required value="20"></label>
      <label>Trayecto (min)<input name="travel" type="number" min="0" max="240" required value="15"></label>
      <label>Margen que quiero (min)<input name="margin" type="number" min="0" max="240" required value="5"></label></div>
      <div class="profile-actions"><button class="primary-button">Calcular salida</button><button type="button" class="quiet-button" data-use-history hidden>Usar mis tiempos recientes</button></div></form>
      <p data-plan-result role="status"></p><form data-actual hidden><h3>Así nos fue</h3><div class="field-grid">
      <label>Empezamos a prepararnos<input type="time" name="start" required></label>
      <label>Salimos de casa<input type="time" name="depart" required></label>
      <label>Llegamos a destino<input type="time" name="arrived" required></label></div>
      <button class="secondary-button">Guardar esta salida</button></form><p data-actual-status role="status"></p><div data-history></div></div></details>
      <details class="form-card extra-detail" data-moments><summary>Un ratito para mí</summary><div class="extra-inside">
      <form data-moment-form><div class="field-grid"><label>Qué quiero retomar<input name="title" required maxlength="85" placeholder="Leer mi novela"></label>
      <label>Dónde me quedé<input name="checkpoint" maxlength="180" placeholder="En el capítulo tres"></label>
      <label>Cuántos minutos me sirven<input type="number" name="minutes" min="1" max="1440" value="10" required></label></div>
      <button class="primary-button">Guardar para mí</button></form>
      <form data-time-form><div class="field-grid"><label>Tiempo que tengo ahora (min)<input type="number" name="available" min="1" max="1440" value="15" required></label></div><button class="secondary-button">Ver qué puedo retomar</button></form>
      <p data-moment-status role="status"></p><div data-moment-list></div></div></details>
      <details class="form-card extra-detail" data-help><summary>¿Cómo te echo la mano?</summary><div class="extra-inside"><p>Comparte un encargo con quien elijas. Cualquier persona que tenga ese enlace puede leerlo y aceptarlo una vez. Caduca en siete días.</p>
      <form data-help-form><div class="field-grid"><label>Encargo para compartir<input name="task" maxlength="160" required placeholder="Llevar una muda limpia el viernes"></label></div>
      <button class="primary-button">Crear enlace privado</button></form><p role="status" data-help-status></p><div data-links></div></div></details>
      <a class="extra-lab" href="/extras/empleo.html">ENCAJE · Buscar empleo después de la maternidad <span aria-hidden="true">↗</span></a>
    </div>`;
  const q = selector=>container.querySelector(selector);
  // A newly created profile may contain only the field last changed in Expo.
  function scoped(data) {
    const entry = data.children[id] ||= {};
    if (!Number.isInteger(entry.game)) entry.game = 0;
    if (!Array.isArray(entry.memories)) entry.memories = [];
    if (!Array.isArray(entry.history)) entry.history = [];
    return entry;
  }
  const state = ()=>scoped(read());
  function update(action,status) {
    try {const data = read();action(data,scoped(data));write(data);return true;}
    catch {q(status).textContent = 'El navegador no permitió guardar el cambio. Revisa el espacio y vuelve a intentar.';return false;}
  }
  const values = form => Object.fromEntries(new FormData(form));
  function form(selector,handler) {
    const target = q(selector);
    target.addEventListener('submit',event=>{event.preventDefault();handler(target,values(target));});
  }
  function showGame() {
    const data = state();
    const game = gameFor(child.birthDate || context.getProfile?.().birthDate,data.game);
    q('[data-age]').textContent = game?'Edad orientativa · ' + game.range:'Guarda la fecha de nacimiento en el perfil para ver una actividad.';
    q('.extra-activity').hidden = !game;
    q('[data-next-game]').hidden = !game;
    if (game) {
      q('[data-picture]').className = 'extra-picture ' + game.picture;
      q('[data-picture]').setAttribute('aria-label',game.alt);
      q('[data-game-title]').textContent = game.title;q('[data-observe]').textContent = game.observation;q('[data-play]').textContent = game.play;
    }
    const notes = data.memories.map(m=>el('li',m.date + ' · ' + m.note));
    const list = el('ul');list.append(...notes);q('[data-memories]').replaceChildren(list);
  }
  q('[data-next-game]').addEventListener('click',()=>{
    if (update((d,c)=>c.game++, '[data-game-status]')) {
      showGame();q('[data-game-status]').textContent = 'Nueva actividad: ' + q('[data-game-title]').textContent + '.';
    }
  });
  form('[data-memory-form]',(f,{note})=>{
    if (!note.trim()) return;
    if (update((d,c)=>c.memories.unshift({date:new Date().toLocaleDateString('es-MX'),note:note.trim()}),'[data-game-status]')) {
      f.reset();showGame();q('[data-game-status]').textContent = 'Recuerdo guardado para ' + child.name + '.';
    }
  });
  const planForm = q('[data-plan]');
  const targetDay = context.getProfile?.().schedule?.lun;
  if (targetDay) planForm.elements.arrival.value = targetDay;
  function drawHistory() {
    const history = state().history;
    q('[data-use-history]').hidden = !history.length;
    const ul = el('ul');
    for (const item of history.slice(-3).reverse()) ul.append(el('li',item.date + ' · ' + item.prep + ' min de preparación y ' + item.travel + ' min de trayecto. ' + differenceText(item.difference)));
    q('[data-history]').replaceChildren(ul);
  }
  function differenceText(diff) {
    return diff === 0?'Llegamos a la hora estimada.':'Llegamos ' + Math.abs(diff) + ' min ' + (diff>0?'después':'antes') + ' de lo estimado.';
  }
  function showPlan(saved) {
    if (!saved) return;
    for (const [k,v] of Object.entries(saved)) if (planForm.elements.namedItem(k)) planForm.elements[k].value = v;
    const plan = outingPlan(saved); if (!plan) return;
    q('[data-plan-result]').textContent = 'Empiecen a prepararse a las ' + plan.start + (plan.startPrevious?' del día anterior':'') + '. Salgan a las ' + plan.depart + (plan.departPrevious?' del día anterior':'') + '. Llegada estimada a las ' + plan.expected + '.';
    q('[data-actual]').hidden = false;
  }
  q('[data-use-history]').addEventListener('click',()=>{
    const e = recentEstimate(state().history,{prep:20,travel:15});
    planForm.elements.prep.value = e.prep;planForm.elements.travel.value = e.travel;
    planForm.requestSubmit();
  });
  form('[data-plan]',(f,v)=>{
    const plan = {arrival:v.arrival,prep:Number(v.prep),travel:Number(v.travel),margin:Number(v.margin)};
    if (!outingPlan(plan)) return;
    if (update((d,c)=>c.plan=plan,'[data-plan-result]')) showPlan(plan);
  });
  form('[data-actual]',(f,actual)=>{
    const c = state();const plan = c.plan && outingPlan(c.plan);
    if (!plan) return;
    const sample = actualOuting({...actual,expected:plan.expected});
    if (!sample) {q('[data-actual-status]').textContent = 'Revisa las tres horas. Cada tramo puede durar hasta cuatro horas.'; return;}
    const day = new Date().toLocaleDateString('es-MX');
    const key = [day,actual.start,actual.depart,actual.arrived].join('/');
    if (c.history.some(i=>i.key === key)) {q('[data-actual-status]').textContent = 'Esta salida ya está guardada.';return;}
    if (update((d,c)=>c.history.push({...sample,key,date:day}),'[data-actual-status]')) {f.reset();drawHistory();q('[data-actual-status]').textContent = 'Salida guardada. ' + differenceText(sample.difference);}
  });
  showGame();showPlan(state().plan);drawHistory();
  let editing;
  function showMoments() {
    const minutes = Number(q('[data-time-form]').elements.available.value);
    const items = read().moments;
    const results = availableMoments(items,minutes);
    q('[data-moment-status]').textContent = !items.length?'Aquí aparecerán las cosas que quieras retomar.':results.length?'Puedes retomar ' + results.length + (results.length === 1?' actividad.':' actividades.'):'Por ahora, tus actividades guardadas necesitan más tiempo.';
    const list = q('[data-moment-list]');list.replaceChildren();
    for (const item of results) {
      const row = el('div','','extra-row');
      row.append(el('h3',item.title),el('p',item.minutes + ' min' + (item.checkpoint?' · ' + item.checkpoint:'')));
      row.append(command('Actualizar dónde me quedé',()=>{
        const f = q('[data-moment-form]');editing = item.id;f.elements.title.value = item.title;f.elements.checkpoint.value = item.checkpoint;
        f.elements.minutes.value = item.minutes;f.elements.checkpoint.focus();
      }),command('Quitar actividad',()=>{
        if (update(d=>d.moments=d.moments.filter(i=>i.id !== item.id),'[data-moment-status]')) {
          if (editing === item.id) {editing = null;q('[data-moment-form]').reset();}
          showMoments();
        }
      }));list.append(row);
    }
  }
  form('[data-moment-form]',(f,v)=>{
    if (!v.title.trim()) return;
    const item = {id:editing || crypto.randomUUID?.() || String(Date.now()),title:v.title.trim(),checkpoint:v.checkpoint.trim(),minutes:Number(v.minutes)};
    if (update(d=>{d.moments = d.moments.filter(i=>i.id !== item.id);d.moments.unshift(item);},'[data-moment-status]')) {
      editing = null;f.reset();showMoments();
      q('[data-moment-status]').textContent = 'Actividad guardada. ' + q('[data-moment-status]').textContent;
    }
  });
  form('[data-time-form]',()=>showMoments());showMoments();
  const helpStatus = q('[data-help-status]');
  function showLinks() {
    const list = q('[data-links]');list.replaceChildren();
    for (const link of read().links.filter(l=>l.childId === id)) {
      const row = el('div','','extra-row');
      const url = new URL('/extras/ayuda.html',location.origin);url.hash = link.publicKey;
      row.append(el('h3',link.task));
      const field = el('label','Enlace del encargo');const input = el('input');input.type = 'url';input.readOnly = true;input.value = url.href;
      field.append(input);row.append(field);
      row.append(command('Copiar enlace',async()=>{
        try {await navigator.clipboard.writeText(url.href);helpStatus.textContent = 'Enlace copiado.';}
        catch {input.focus();input.select();helpStatus.textContent = 'Selecciona y copia el enlace.';}
      }),command('Consultar estado',async()=>{
        try {const result = await helpApi('GET',link.publicKey);helpStatus.textContent = result.taken?'Alguien tomó este encargo.':'El encargo sigue disponible.';}
        catch (error) {helpStatus.textContent = error.message;}
      }),command('Revocar enlace',async()=>{
        try {await revoke(link);if (update(d=>d.links=d.links.filter(l=>l.publicKey !== link.publicKey),'[data-help-status]')) {showLinks();helpStatus.textContent = 'Enlace revocado.';}}
        catch {helpStatus.textContent = 'No se pudo revocar el enlace. Vuelve a intentarlo con conexión.';}
      }));
      list.append(row);
    }
  }
  form('[data-help-form]',async(f,v)=>{
    const task = v.task.trim();if (!task) return;
    const submit = f.querySelector('button');submit.disabled = true;helpStatus.textContent = 'Preparando enlace…';
    try {
      const link = {...await helpApi('POST',null,{task}),task,childId:id};
      try {const d = read();d.links.push(link);write(d);} catch {await revoke(link);throw new Error('Este navegador no permite conservar la llave para revocarlo.');}
      showLinks();f.reset();helpStatus.textContent = 'Enlace creado. Puedes copiarlo cuando quieras.';
    } catch(error) {helpStatus.textContent = error.message || 'No se pudo crear el enlace.';}
    finally {submit.disabled = false;}
  });showLinks();
}
export function showMomentsForRequest(container,text) {
  const value = momentQuery(text);
  const section = container?.querySelector('[data-moments]');
  if (!value || !section) return false;
  section.open = true;
  const f = section.querySelector('[data-time-form]');
  f.elements.available.value = value;f.requestSubmit();f.elements.available.focus();
  return true;
}
