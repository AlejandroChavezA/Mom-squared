import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeNotice, confirmNotice, emptyNotices, familyDraft, reviewNotice} from './notices.js';

const leo={id:'child-1',name:'Leo García'}, lena={id:'child-2',name:'Lena García'};
const analyze = (text,options={})=>analyzeNotice({text,child:leo,children:[leo,lena],receivedOn:'2026-11-28',...options});
const confirm = (state,draft,extra={})=>confirmNotice(state,draft,{confirmedFor:leo.id,...extra});
const initial=analyze('Mañana la salida de Leo será por la puerta A.');
const update=analyze('Corrección: mañana la salida de Leo cambia de la puerta A a la B.');

test('resuelve fechas relativas a la fecha de emisión y exige una fecha válida',()=>{
  assert.equal(initial.date,'2026-11-29');
  assert.equal(analyze('Pasado mañana deben llevar tenis.').date,'2026-11-30');
  assert.equal(analyze('El lunes deben traer una botella.').date,'2026-11-30');
  assert.equal(analyze('El 30 de febrero de 2026 deben llevar libreta.').date,'');
  assert.equal(analyze('Traer la libreta por la mañana.').date,'');
  assert.equal(reviewNotice(emptyNotices(),{...initial,date:''}).status,'incomplete');
});

test('una pregunta o un fragmento sin evidencia nunca genera un pendiente',()=>{
  const question=analyze('¿Mañana la salida será por la puerta A?');
  assert.equal(question.question,true);
  assert.equal(confirm(emptyNotices(),{...question,instruction:'Salida'}).status,'incomplete');
  assert.equal(reviewNotice(emptyNotices(),{...initial,evidence:'A las nueve.'}).status,'incomplete');
  const noisy=analyze('eh mmm eh ... [ruido] maaa ña güita');
  assert.equal(noisy.evidence,'');
  assert.equal(confirm(emptyNotices(),noisy).state.actions.length,0);
});

test('identifica el menor sin decidir por un apellido compartido',()=>{
  assert.equal(initial.childMatch,'selected');
  assert.equal(analyze('Mañana Lena recoge su diploma.').childMatch,'other');
  assert.equal(analyze('Mañana la salida de García es por la puerta B.').childMatch,'ambiguous');
  assert.equal(confirmNotice(emptyNotices(),initial).status,'confirm-child');
  assert.equal(confirmNotice(emptyNotices(),analyze('Mañana Lena recoge su diploma.'),{confirmedFor:leo.id}).status,'incomplete');
});

test('deduplica el reenvío aun después de una corrección y conserva cada fuente',()=>{
  const first=confirm(emptyNotices(),initial);
  assert.equal(first.status,'saved');
  const changed=confirm(first.state,update);
  assert.equal(changed.status,'conflict');
  assert.equal(changed.state.actions[0].gate,'A');
  const resolved=confirm(first.state,update,{replaceVersion:first.action.documentId});
  assert.equal(resolved.action.id,first.action.id);
  assert.equal(resolved.action.gate,'B');
  assert.equal(resolved.state.actions.length,1);
  assert.equal(resolved.state.documents.length,2);
  assert.equal(resolved.state.documents[0].original,initial.original);
  assert.equal(resolved.state.documents[1].observation.evidence,update.evidence);
  assert.equal(resolved.state.documents[1].confirmation.childId,leo.id);
  const forwarded=analyze('Reenviado:\n'+initial.original);
  assert.equal(confirm(resolved.state,forwarded).status,'duplicate');
  assert.equal(confirm(resolved.state,update).status,'duplicate');
  const stale=confirm(resolved.state,analyze('Mañana la salida de Leo es por la puerta C.'),{replaceVersion:first.action.documentId});
  assert.equal(stale.status,'conflict');
});

test('permite elegir el mismo pendiente al corregir la fecha y evita cruzar menores',()=>{
  const first=confirm(emptyNotices(),initial);
  const shifted=analyze('La salida de Leo cambia al 1 de diciembre de 2026 por la puerta C.');
  const changed=confirm(first.state,shifted,{targetId:first.action.id,replaceVersion:first.action.documentId});
  assert.equal(changed.action.id, first.action.id);
  assert.equal(changed.action.date,'2026-12-01');
  assert.equal(reviewNotice(changed.state,{...shifted,original:'Lena: puerta A',evidence:'puerta A',childId:lena.id},first.action.id).status,'incomplete');
});

test('la interpretación del modelo exige una cita literal y conserva la puerta de origen',()=>{
  const indirect='El lunes corresponde uniforme de gala.';
  const right=analyze(indirect,{selection:{mode:'model',kind:'encargo',quote:indirect}});
  assert.equal(right.instruction,indirect);
  assert.equal(right.mode,'modelo local');
  assert.equal(analyze(indirect,{selection:{mode:'model',kind:'salida',quote:'Puerta D'}}).mode,'lectura por reglas');
  assert.equal(analyze('Mañana la salida será por la puerta A. La salida será por la puerta B.').uncertain,true);
});

test('el relevo y el cuento sólo usan actividades confirmadas del menor y el día seleccionados',()=>{
  const saved=confirm(emptyNotices(),initial);
  const recent=confirm(saved.state,update,{replaceVersion:saved.action.documentId});
  const other={...recent.action,childId:lena.id, instruction:'Entrega privada de Lena',kind:'encargo'};
  const own={...recent.action,id:'material',instruction:'Llevar un sombrero.',kind:'encargo'};
  const actions=[...recent.state.actions,other,own];
  for (const mode of ['relevo','cuento']) {
    const draft=familyDraft(actions,{child:leo,date:recent.action.date,person:'la abuela Rosa',mode});
    assert.match(draft,/abuela Rosa/);
    assert.match(draft,/puerta B/);
    assert.match(draft,/sombrero/);
    assert.doesNotMatch(draft,/puerta A|Lena|regresa mamá/);
    assert.equal(familyDraft(actions,{child:leo,date:'2026-12-01',person:'Rosa',mode}),'');
  }
});

test('dos encargos del mismo mensaje conservan citas e identidad distintas',()=>{
  const original='El lunes deben llevar la libreta. El lunes deben entregar la foto.';
  const first=confirm(emptyNotices(),analyze(original));
  const evidence='El lunes deben entregar la foto.';
  const second=analyze(original,{selection:{mode:'model',kind:'encargo',quote:evidence}});
  const saved=confirm(first.state,second);
  assert.equal(saved.status,'saved');
  assert.equal(saved.state.actions.length,2);
  assert.equal(confirm(saved.state,second).status,'duplicate');
});
