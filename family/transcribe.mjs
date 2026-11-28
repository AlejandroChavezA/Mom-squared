import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localTool,run,sameOrigin} from '../school/native.mjs';

const rate = 16000;
const maxBytes = 44 + 45 * rate * 2;
let busy = false;

export function validWav(data) {
  if (data.length <= 44 || data.length > maxBytes || data.length % 2) return false;
  const tag = position => data.toString('ascii',position,position+4);
  return tag(0) === 'RIFF' && data.readUInt32LE(4) === data.length - 8 && tag(8) === 'WAVE' &&
    tag(12) === 'fmt ' && data.readUInt32LE(16) === 16 && data.readUInt16LE(20) === 1 &&
    data.readUInt16LE(22) === 1 && data.readUInt32LE(24) === rate && data.readUInt32LE(28) === rate * 2 &&
    data.readUInt16LE(32) === 2 && data.readUInt16LE(34) === 16 &&
    tag(36) === 'data' && data.readUInt32LE(40) === data.length - 44;
}
async function tool() {
  if (process.platform !== 'darwin') return null;
  const binary = await localTool('../family/transcribe.swift');
  return (await run(binary,['--status'],null,6000)).trim() === 'available' ? binary : null;
}
export async function handleTranscription(req,res,route) {
  function reply(code,body) {
    res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(body));
  }
  if (!sameOrigin(req)) return reply(403,{error:'Origen distinto.'});
  if (route === '/api/voice/status') {
    if (req.method !== 'GET') {res.setHeader('Allow','GET');return reply(405,{error:'Se requiere GET.'});}
    try {return reply(200,{available:Boolean(await tool())});}
    catch {return reply(200,{available:false});}
  }
  if (req.method !== 'POST') {res.setHeader('Allow','POST');return reply(405,{error:'Se requiere POST.'});}
  if (req.headers['content-type']?.split(';')[0] !== 'audio/wav') return reply(415,{error:'Se requiere audio WAV.'});
  if (Number(req.headers['content-length']) > maxBytes) return reply(413,{error:'El dictado supera 45 segundos.'});
  if (busy) return reply(429,{error:'Ya hay un dictado en curso. Inténtalo en un momento.'});
  busy = true;
  let temp;
  try {
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > maxBytes) return reply(413,{error:'El dictado supera 45 segundos.'});
      chunks.push(chunk);
    }
    const pcm = Buffer.concat(chunks);
    if (!validWav(pcm)) return reply(422,{error:'El audio no tiene el formato esperado.'});
    const binary = await tool();
    if (!binary) return reply(503,{error:'No hay un modelo de voz en español en el servidor de la demo.'});
    temp = await mkdtemp(join(tmpdir(),'mom2-audio-'));
    const file = join(temp,'dictado.wav');
    await writeFile(file,pcm,{mode:0o600});
    const text = (await run(binary,[file],null,35000)).trim().slice(0,1200);
    return text ? reply(200,{text}) : reply(422,{error:'No se distinguieron palabras en el audio.'});
  } catch {
    return reply(503,{error:'El dictado no pudo terminar en este servidor. Puedes volver a intentar o escribir.'});
  } finally {
    if (temp) await rm(temp,{recursive:true,force:true}).catch(()=>{});
    busy = false;
  }
}
