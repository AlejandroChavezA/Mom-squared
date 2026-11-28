import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHelpStore} from './help-server.mjs';
import {gameFor, outingPlan, actualOuting, recentEstimate, availableMoments, momentQuery} from './model.js';
import {defaultConditions, matchJob, sampleJobs} from './encaje-model.js';

test('Cada etapa ofrece dos juegos; el cambio de etapa respeta el cumpleaños',()=>{
  const day = '2026-11-28';
  for (const birth of ['2026-11-28','2026-08-28','2026-05-28','2026-02-28','2025-11-28','2024-11-28']) {
    const one = gameFor(birth,0,day),two = gameFor(birth,1,day);
    assert.ok(one.alt && one.observation && one.play && one.range);
    assert.notEqual(one.title,two.title);
  }
  assert.equal(gameFor('2026-05-29',0,day).range,'3 a 6 meses');
  assert.equal(gameFor('2026-05-28',0,day).range,'6 a 9 meses');
  assert.equal(gameFor('2026-11-29',0,day),null);
});
test('La salida distingue preparación, trayecto y margen aun al cruzar medianoche',()=>{
  assert.deepEqual(outingPlan({arrival:'00:10',prep:12,travel:8,margin:5}),
    {start:'23:45',startPrevious:true,depart:'23:57',departPrevious:true,expected:'00:05'});
  assert.deepEqual(actualOuting({start:'23:44',depart:'23:58',arrived:'00:06',expected:'00:05'}),{prep:14,travel:8,difference:1});
  assert.equal(actualOuting({start:'08:00',depart:'07:55',arrived:'08:10',expected:'08:15'}),null);
  assert.equal(outingPlan({arrival:'42:00',prep:-1,travel:20,margin:3}),null);
  assert.deepEqual(recentEstimate([{prep:80,travel:90},{prep:10,travel:20},{prep:20,travel:30},{prep:30,travel:40}]),{prep:20,travel:30});
});
test('El tiempo disponible recupera el punto personal guardado',()=>{
  const story = {minutes:10,checkpoint:'página 23'};
  assert.deepEqual(availableMoments([story,{minutes:20}], momentQuery('Tengo quince minutos para mí')), [story]);
  assert.deepEqual(availableMoments([story], 8),[]);
  assert.equal(momentQuery('Tengo dos hijos'),null);
});
test('Una sola condición modifica únicamente las vacantes afectadas',()=>{
  const states = conditions => sampleJobs.map(job=>matchJob(job,conditions).state);
  assert.deepEqual(states(defaultConditions), ['yes','yes','unknown']);
  assert.deepEqual(states({...defaultConditions,remote:true}),['conflict','yes','conflict']);
  assert.deepEqual(states({...defaultConditions,minimum:11000}),['conflict','yes','unknown']);
  const turnos = matchJob(sampleJobs[2],defaultConditions);
  assert.ok(turnos.results.every(r=>r.quote && r.question));
  assert.ok(turnos.results.some(r=>r.quote.includes('turnos rotativos')));
  assert.equal(matchJob(sampleJobs[0],{...defaultConditions,start:'08:50'}).state,'conflict');
  assert.equal(matchJob(sampleJobs[0],{start:'',end:'',minimum:'',remote:false,maxCommute:''}).state,'unfiltered');
});
test('Una segunda instancia ve el encargo y solo una reclamación gana; la lectura no expone datos privados',async(t)=>{
  const path = mkdtempSync(join(tmpdir(),'mom2-help-test-'));t.after(()=>rmSync(path,{force:true,recursive:true}));
  let time = Date.now();
  const first = createHelpStore(path,()=>time),other = createHelpStore(path,()=>time);
  const ref = first.create('Llevar una muda'); const {publicKey,ownerKey} = ref;
  assert.notEqual(publicKey,ownerKey);
  assert.deepEqual(other.view(publicKey),{task:'Llevar una muda',taken:false,expires:ref.expires});
  const claims = await Promise.allSettled([Promise.resolve().then(()=>first.claim(publicKey)),Promise.resolve().then(()=>other.claim(publicKey))]);
  assert.deepEqual(claims.map(r=>r.status).sort(),['fulfilled','rejected']);
  assert.equal(claims.find(r=>r.status==='rejected').reason.status,409);
  assert.equal(other.view(publicKey).taken,true);
  assert.throws(()=>other.revoke(publicKey,publicKey),e=>e.status===404);
  first.revoke(publicKey,ownerKey);
  assert.throws(()=>other.view(publicKey),e=>e.status===404);
  assert.throws(()=>other.claim(publicKey),e=>e.status===404);
  const next = other.create('Preparar pañales');time = next.expires;
  assert.throws(()=>first.view(next.publicKey),e=>e.status===404);
  assert.throws(()=>first.create('  '),e=>e.status===400);
});
