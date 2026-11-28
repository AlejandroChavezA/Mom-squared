import {localTool,run,sameOrigin} from './native.mjs';

let busy = false;
export async function handleSchoolInterpret(req,res) {
  function json(status,body) {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(body));
  }
  if (req.method!=='POST') {res.setHeader('Allow','POST');return json(405,{error:'Se requiere POST.'});}
  if (!sameOrigin(req)) return json(403,{error:'Origen distinto.'});
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return json(415,{error:'Se requiere JSON.'});
  if (Number(req.headers['content-length'])>24000) return json(413,{error:'Mensaje demasiado extenso.'});
  let payload;
  try {
    const chunks=[];let length=0;
    for await (const chunk of req) {
      length+=chunk.length;
      if (length>24000) return json(413,{error:'Mensaje demasiado extenso.'});
      chunks.push(chunk);
    }
    payload=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {return json(400,{error:'Revisa el mensaje.'});}
  if (typeof payload?.text!=='string' || !payload.text.trim() || payload.text.length>5000) return json(400,{error:'Revisa el mensaje.'});
  if (process.platform!=='darwin' || busy || process.env.MOM2_SI_MODE==='rules') return json(200,{mode:'rules'});
  busy=true;
  try {
    const binary=await localTool('./Interpret.swift');
    const result=JSON.parse(await run(binary,[],payload.text,15000));
    if (result.mode==='model' && ['salida','encargo','pregunta','incierto'].includes(result.kind) &&
        typeof result.quote==='string' && result.quote.trim() && payload.text.includes(result.quote)) return json(200,result);
  } catch { /* Manual review and the local parser remain available. */ }
  finally {busy=false;}
  return json(200,{mode:'rules'});
}
