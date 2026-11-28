import {localTool,run,sameOrigin} from './native.mjs';

const maxBytes = 4 * 1024 * 1024;
let busy = false;

async function recognize(image) {
  if (process.platform === 'darwin') {
    return run(await localTool('./Recognize.swift'),[],image,45000);
  }
  return run('tesseract',['stdin','stdout','-l','spa'],image);
}

export async function handleSchoolOCR(req,res) {
  function respond(code,body) {
    res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(body));
  }
  if (req.method !== 'POST') {res.setHeader('Allow','POST');return respond(405,{error:'Se requiere POST.'});}
  if (!sameOrigin(req)) return respond(403,{error:'Origen distinto.'});
  const type = req.headers['content-type']?.split(';')[0];
  if (!['image/png','image/jpeg'].includes(type)) return respond(415,{error:'Elige un archivo JPG o PNG.'});
  if (Number(req.headers['content-length']) > maxBytes) return respond(413,{error:'La captura supera 4 MB.'});
  if (busy) return respond(429,{error:'Hay una captura en proceso. Vuelve a intentar.'});
  busy=true;
  try {
    const chunks=[];let length=0;
    for await (const chunk of req) {
      length+=chunk.length;
      if (length>maxBytes) return respond(413,{error:'La captura supera 4 MB.'});
      chunks.push(chunk);
    }
    const data=Buffer.concat(chunks);
    const magic=type==='image/png' ? Buffer.from([137,80,78,71,13,10,26,10]) : Buffer.from([255,216,255]);
    if (!data.subarray(0,magic.length).equals(magic)) return respond(422,{error:'La imagen no es legible.'});
    const text=(await recognize(data)).trim().slice(0,5000);
    if (!text) return respond(422,{error:'No se encontró texto legible.'});
    return respond(200,{text});
  } catch {return respond(503,{error:'Reconocimiento local no disponible. Puedes transcribir el aviso.'});}
  finally {busy=false;}
}
