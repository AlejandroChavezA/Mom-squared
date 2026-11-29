import http from 'node:http';
import {execFile} from 'node:child_process';
import {rmSync} from 'node:fs';
import {mkdtemp, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readSchedule} from './si/schedule.mjs';
import {handleSchoolOCR} from './school/ocr.mjs';
import {handleSchoolInterpret} from './school/interpret.mjs';
import {sameOrigin} from './school/native.mjs';
import {handleHelp} from './extras/help-server.mjs';
import {fetchJobs} from './extras/jobs-source.mjs';
import {handleTranscription} from './family/transcribe.mjs';
import {createPushService} from './family/push-server.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const backgroundPush = createPushService();
const publicFiles = [
  'index.html', 'styles.css', 'hero.jpg', 'app.js', 'planner.js', 'demo-data.js', 'si/schedule.mjs',
  'landing/index.html', 'landing/landing.css', 'landing/landing.js',
  'manifest.webmanifest','brand/app-192.png','brand/app-512.png',
  'brand-mark.svg', 'brand/welcome.js', 'fonts/fonts.css',
  'fonts/plus-jakarta-sans.woff2', 'fonts/inter.woff2',
  'growth.js', 'growth-web.js', 'growth.css', 'family/entry.js', 'family/household.js', 'family/voice.js', 'family/push-client.js', 'family/reminders.js', 'family/family.css',
  'school/ui.js', 'school/notices.js', 'school/school.css', 'extras/family.js',
  'extras/model.js', 'extras/extra.css', 'extras/ayuda.html', 'extras/ayuda.js',
  'extras/encaje.html', 'extras/encaje.js', 'extras/encaje-model.js',
  'extras/empleo.html', 'extras/empleo.js', 'extras/empleo.css', 'extras/jobs-search.js',
  'extras/job-fit.js', 'extras/job-fit-ui.js',
  'extras/daycare-directory.js', 'extras/daycares-imss.json',
];
const staticFiles = new Map(publicFiles.map(file => ['/' + file, file]));
staticFiles.set('/', 'index.html');
staticFiles.set('/landing/', 'landing/index.html');
staticFiles.set('/sw.js', 'family/sw.js');
const mime = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', jpg: 'image/jpeg',
  png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', woff2: 'font/woff2' };
const weekdays = new Set(['lun','mar','mie','jue','vie']);
const rulesStatus = reason => ({mode: 'rules', reason});
let binary;
let temporaryBuild;
let status = rulesStatus('Comprobando disponibilidad del modelo local.');
let running = false;

function run(file, args, input, timeout) {
  return new Promise((resolve, reject) => {
    const child = execFile(file, args, {timeout, killSignal: 'SIGKILL', maxBuffer: 65536}, (error, out) => {
      if (error) reject(error);
      else resolve(out);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input || '');
  });
}

async function initModel() {
  if (process.env.MOM2_SI_MODE === 'rules') {
    status = rulesStatus('Las reglas de la demo están seleccionadas.');
    return;
  }
  if (process.platform !== 'darwin') {
    status = rulesStatus('El modelo local de Apple requiere macOS compatible.');
    return;
  }
  try {
    temporaryBuild = await mkdtemp(join(tmpdir(), 'mom2-model-'));
    binary = join(temporaryBuild, 'interpreter');
    await run('/usr/bin/xcrun', ['swiftc', '-module-cache-path', join(temporaryBuild, 'modules'),
      join(root, 'si/LocalInterpreter.swift'), '-o', binary], '', 45000);
    const probe = JSON.parse(await run(binary, ['status'], '', 5000));
    status = probe.available ? {mode: 'model', reason: 'Modelo local de Apple disponible en español.'}
                             : rulesStatus(probe.reason || 'Modelo de Apple no disponible.');
  } catch {
    status = rulesStatus('No se pudo iniciar el intérprete local de Apple en este entorno.');
  }
}
const initialized = initModel();
process.on('exit', () => {
  if (temporaryBuild) rmSync(temporaryBuild, {force: true, recursive: true});
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(0));

function json(res, code, body) {
  res.writeHead(code, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  res.end(JSON.stringify(body));
}

// Share the public catalog across visitors; their search criteria stay on the device.
let catalog, catalogExpiry = 0, catalogRequest;
async function jobCatalog() {
  if (catalog && Date.now() < catalogExpiry) return catalog;
  if (!catalogRequest) {
    catalogRequest = fetchJobs().then(result => {
      catalog = result;
      catalogExpiry = Date.now() + (result.partial ? 30_000 : 300_000);
      return result;
    }).finally(() => { catalogRequest = undefined; });
  }
  return catalogRequest;
}

async function getPayload(req) {
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 8192) throw {status: 413};
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw {status: 400}; }
}

function validPayload(body) {
  if (!body || typeof body !== 'object' || typeof body.text !== 'string' || !body.text.trim()
      || body.text.length > 1200) return false;
  if (body.schedule === undefined) return true;
  return body.schedule !== null && typeof body.schedule === 'object' && !Array.isArray(body.schedule) &&
    Object.entries(body.schedule).every(([day, time]) => weekdays.has(day) &&
      typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time));
}

async function interpret(text) {
  const ruled = readSchedule(text);
  const fallback = {mode: 'rules', ...ruled};
  await initialized;
  if (status.mode !== 'model' || running) return fallback;
  running = true;
  try {
    const result = JSON.parse(await run(binary, ['interpret'], text, 15000));
    if (!result.available) return fallback;
    if (result.intent === 'schedule' && typeof result.evidence === 'string' &&
        result.evidence.trim() && text.includes(result.evidence.trim())) {
      // Keep the complete statement, including exceptions the extractor might omit.
      const answer = readSchedule(text, result.evidence.trim());
      if (Object.keys(ruled.changes).length && JSON.stringify(ruled.changes) !== JSON.stringify(answer.changes)) return fallback;
      return {mode: 'model', ...answer};
    }
    if (result.intent === 'unrelated' || result.intent === 'ambiguous') {
      if (!Object.keys(ruled.changes).length && (result.intent === 'unrelated' || ruled.question)) {
        return {mode: 'model', ...ruled};
      }
      return {mode: 'model', changes: {}, explanation: 'No pude confirmar un nuevo horario habitual.',
        question: '¿Qué días y a qué hora empiezas tu jornada habitual de trabajo?'};
    }
    return fallback;
  } catch { return fallback; }
  finally { running = false; }
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const hostname = (req.headers.host || '').split(':')[0];
  const expoParent = /^[a-z0-9.-]+$/i.test(hostname) ? 'http://' + hostname + ':' + (process.env.MOM2_METRO_PORT || '8081') : '';
  const embedded = req.url?.startsWith('/?expo=1');
  const parents = embedded ? ["'self'", expoParent, process.env.MOM2_WEB_ORIGIN].filter(Boolean).join(' ') : "'none'";
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors " + parents + "; base-uri 'none'; form-action 'self'");
  try {
    const route = (req.url || '').split('?')[0];
    if (route === '/landing') {
      res.writeHead(308, {Location: '/landing/' + req.url.slice(route.length)});
      return res.end();
    }
    const fromExpoWeb = req.headers.origin && [expoParent, process.env.MOM2_WEB_ORIGIN].includes(req.headers.origin);
    if ((route === '/api/interpret' || route === '/api/empleos') && fromExpoWeb) {
      res.setHeader('Access-Control-Allow-Origin',req.headers.origin);
      res.setHeader('Vary','Origin');
      if(req.method==='OPTIONS') {
        res.writeHead(204,{'Access-Control-Allow-Methods':route === '/api/empleos' ? 'GET' : 'POST','Access-Control-Allow-Headers':'content-type'});return res.end();
      }
    }
    if (route === '/api/health' && req.method === 'GET') return json(res,200,{app:'mom-squared', bridge:1});
    if (route === '/api/empleos') {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return json(res, 405, {error: 'Se requiere GET.'});
      }
      try { return json(res, 200, await jobCatalog()); }
      catch { return json(res, 503, {error: 'Las bolsas de empleo no respondieron. Intenta de nuevo en un momento.'}); }
    }
    if (route === '/api/school/ocr') return await handleSchoolOCR(req, res);
    if (route === '/api/school/interpret') return await handleSchoolInterpret(req, res);
    if (route === '/api/voice/status' || route === '/api/voice/transcribe') return await handleTranscription(req, res, route);
    if (await backgroundPush.handle(req, res, route)) return;
    if (await handleHelp(req, res, route)) return;
    if (route === '/api/interpret') {
      if (req.method !== 'POST') {res.setHeader('Allow', 'POST'); return json(res, 405, {error: 'Se requiere POST.'});}
      if (!sameOrigin(req) && !fromExpoWeb) return json(res, 403, {error: 'Origen distinto.'});
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') return json(res, 415, {error: 'Se requiere JSON.'});
      if (Number(req.headers['content-length']) > 8192) return json(res, 413, {error: 'Entrada demasiado grande.'});
      const body = await getPayload(req);
      if (!validPayload(body)) return json(res, 400, {error: 'Revisa el texto o el formato de los horarios.'});
      return json(res, 200, await interpret(body.text.trim()));
    }
    if (route !== '/api/status' && !staticFiles.has(route)) return json(res, 404, {error: 'Ruta no encontrada.'});
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return json(res, 405, {error: 'Se requiere GET.'});
    }
    if (route === '/api/status') {await initialized; return json(res, 200, status);}
    const filename = staticFiles.get(route);
    const content = await readFile(join(root, filename));
    const type = mime[filename.split('.').at(-1)];
    res.writeHead(200, {'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''), 'Cache-Control': 'no-cache'});
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (err) {
    const code = err.status || (err.code === 'ENOENT' ? 404 : 500);
    if (!res.headersSent) json(res, code, {error: code === 413 ? 'Entrada demasiado grande.' : 'No se pudo completar la solicitud.'});
  }
});
server.headersTimeout = 10000;
server.requestTimeout = 25000;
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
server.listen(port, host, () => {
  const stopPush = backgroundPush.start();
  server.once('close', () => { stopPush(); backgroundPush.close(); });
  console.log('Mom² en http://' + host + ':' + server.address().port);
});
