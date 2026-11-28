// Run on macOS 26 with the es_MX speech model installed. The clip is synthetic.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localTool,run} from '../native.mjs';
import {analyzeNotice,confirmNotice,emptyNotices} from '../notices.js';

const directory=await mkdtemp(join(tmpdir(),'mom2-voice-eval-'));
try {
  const wav=join(directory,'aviso.wav');
  await run('/usr/bin/say',['-v','Paulina','-o',wav,'--data-format=LEI16@16000',
    'Mañana la salida de Leo será por la puerta principal.']);
  const bytes=await readFile(wav);
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  let start=12;
  while (start+8<bytes.length && bytes.toString('ascii',start,start+4)!=='data') {
    const length=bytes.readUInt32LE(start+4);
    start+=8+length+(length%2);
  }
  assert.equal(bytes.toString('ascii',start,start+4),'data');
  const samples=bytes.readUInt32LE(start+4)/2;
  const offset=start+8;
  let energy=0;
  for (let i=0;i<samples;i++) energy+=bytes.readInt16LE(offset+i*2)**2;
  // Add repeatable white noise 12 dB below the measured speech energy.
  const noiseAmplitude=Math.sqrt(energy/samples)*Math.sqrt(3)/10**(12/20);
  let random=71823;
  for (let i=0;i<samples;i++) {
    random=(Math.imul(1664525,random)+1013904223)>>>0;
    const value=bytes.readInt16LE(offset+i*2)+(random/2**32*2-1)*noiseAmplitude;
    bytes.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(value))),offset+i*2);
  }
  await writeFile(wav,bytes);
  const transcript=await run(await localTool('../family/transcribe.swift'),[wav],null,60000);
  const child={id:'voice-test',name:'Leo'};
  const draft=analyzeNotice({text:transcript,child,receivedOn:'2026-11-28',source:'dictado'});
  assert.equal(draft.date,'2026-11-29',transcript);
  // Recognition can turn «puerta» into «cuesta». Never fill the gate from
  // the fixture's expected answer: the parent can correct that text first.
  assert.ok(draft.gate==='' || draft.gate==='principal',transcript);
  assert.equal(draft.kind,'salida');
  assert.equal(confirmNotice(emptyNotices(),draft).status,'confirm-child');
  const reviewed=analyzeNotice({text:'Mañana la salida de Leo será por la puerta principal.',child,receivedOn:'2026-11-28',source:'dictado revisado'});
  const result=confirmNotice(emptyNotices(),reviewed,{confirmedFor:child.id});
  assert.equal(result.status,'saved');
  assert.equal(result.action.gate,'principal');
  console.log('Audio sintético con ruido (12 dB):',transcript);
} finally {await rm(directory,{recursive:true,force:true});}
