import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
import {mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const lifetime = 7 * 24 * 60 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const defaultDir = join(tmpdir(), 'mom2-help-' + digest(process.cwd() + ':' + (process.getuid?.() ?? '')).slice(0,16));
const unavailable = () => Object.assign(new Error('El enlace caducó, se revocó o es incorrecto.'), {status:404});

export function createHelpStore(dir = process.env.MOM2_HELP_DIR || defaultDir, now = Date.now) {
  function pathFor(key) {
    if (!tokenPattern.test(key)) throw unavailable();
    return join(dir, digest(key));
  }
  function read(key) {
    const path = pathFor(key);
    try {
      const data = JSON.parse(readFileSync(join(path, 'info'), 'utf8'));
      if (data.expires <= now()) {rmSync(path,{recursive:true,force:true}); throw unavailable();}
      return {path, data};
    } catch (error) {
      if (error.code === 'ENOENT') throw unavailable();
      throw error;
    }
  }
  function prune() {
    mkdirSync(dir,{recursive:true,mode:0o700});
    for (const entry of readdirSync(dir,{withFileTypes:true})) {
      if (!entry.isDirectory() || !/^[0-9a-f]{64}$/.test(entry.name)) continue;
      const path = join(dir,entry.name);
      try {
        const info = JSON.parse(readFileSync(join(path,'info'),'utf8'));
        if (info.expires <= now()) rmSync(path,{recursive:true,force:true});
      } catch (error) {if (error.code !== 'ENOENT') throw error;}
    }
  }
  return {
    create(task) {
      if (typeof task !== 'string' || task.trim().length < 1 || task.length > 160) throw Object.assign(new Error('Escribe un encargo de hasta 160 caracteres.'), {status:400});
      prune();
      const publicKey = token();
      const ownerKey = token();
      const path = pathFor(publicKey);
      mkdirSync(path, {mode:0o700});
      const data = {task:task.trim(), expires:now() + lifetime, owner:digest(ownerKey)};
      try {writeFileSync(join(path,'info'),JSON.stringify(data),{mode:0o600,flag:'wx'});}
      catch (err) {rmSync(path,{recursive:true,force:true}); throw err;}
      return {publicKey,ownerKey,expires:data.expires};
    },
    view(key) {
      const {path,data} = read(key);
      let taken = true;
      try {readFileSync(join(path,'claimed'));} catch (err) {if (err.code !== 'ENOENT') throw err; taken = false;}
      return {task:data.task, taken, expires:data.expires};
    },
    claim(key) {
      const {path} = read(key);
      try {writeFileSync(join(path,'claimed'),'1',{flag:'wx',mode:0o600});}
      catch (err) {
        if (err.code === 'EEXIST') throw Object.assign(new Error('Alguien ya tomó este encargo.'),{status:409});
        if (err.code === 'ENOENT') throw unavailable();
        throw err;
      }
    },
    revoke(key, ownerKey) {
      const {path,data} = read(key);
      if (!tokenPattern.test(ownerKey) || !timingSafeEqual(Buffer.from(digest(ownerKey),'hex'),Buffer.from(data.owner,'hex'))) throw unavailable();
      const tombstone = path + '.' + token();
      try {renameSync(path,tombstone);} catch (err) {if (err.code === 'ENOENT') throw unavailable(); throw err;}
      rmSync(tombstone,{recursive:true,force:true});
    },
  };
}

const store = createHelpStore();
function reply(res,status,body) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  res.end(JSON.stringify(body));
}
async function body(req) {
  if ((req.headers['content-type'] || '').split(';')[0].trim() !== 'application/json') throw Object.assign(new Error('Se requiere JSON.'),{status:415});
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 2048) throw Object.assign(new Error('Encargo demasiado grande.'),{status:413});
    chunks.push(chunk);
  }
  try {const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;}
  catch { /* Empty or malformed JSON. */ }
  throw Object.assign(new Error('Revisa el encargo.'),{status:400});
}
export async function handleHelp(req,res,route) {
  if (!['/api/help','/api/help/shared'].includes(route)) return false;
  try {
    // Accept either local HTTP or an HTTPS origin behind a trusted reverse proxy.
    if (req.headers.origin) {
      let origin;
      try {origin = new URL(req.headers.origin);} catch {}
      if (!origin || !['http:','https:'].includes(origin.protocol) || origin.host !== req.headers.host) {
        reply(res,403,{error:'Origen distinto.'});
        return true;
      }
    }
    if (route === '/api/help' && req.method === 'POST') {
      const data = await body(req);
      reply(res,201,store.create(data.task));
    } else if (route === '/api/help/shared') {
      const key = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization || '')?.[1];
      if (!key) throw unavailable();
      if (req.method === 'GET') reply(res,200,store.view(key));
      else if (req.method === 'POST') {store.claim(key); reply(res,200,{taken:true});}
      else if (req.method === 'DELETE') {store.revoke(key,(await body(req)).ownerKey); reply(res,200,{revoked:true});}
      else {res.setHeader('Allow','GET, POST, DELETE'); reply(res,405,{error:'Método no permitido.'});}
    } else {res.setHeader('Allow','POST'); reply(res,405,{error:'Método no permitido.'});}
  } catch (error) {reply(res,error.status || 500,{error:error.status ? error.message : 'No se pudo guardar el cambio.'});}
  return true;
}
