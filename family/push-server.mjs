import {createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign} from 'node:crypto';
import {chmodSync, existsSync, mkdirSync} from 'node:fs';
import {connect} from 'node:http2';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';

const require = createRequire(import.meta.url);
const day = 86400000;
const maxTimes = 64;
const providers = new Map([
  ['fcm.googleapis.com', /^\/(?:fcm\/send|wp)\/[A-Za-z0-9_:%.-]+$/],
  ['updates.push.services.mozilla.com', /^\/wpush\/v[12]\/[A-Za-z0-9_:%.-]+$/],
  ['web.push.apple.com', /^\/[A-Za-z0-9_:%.-]+$/],
]);
const serviceContact = 'https://github.com/AlejandroChavezA/Mom-squared';
const fail = (status, message) => Object.assign(new Error(message), {status});

function providerURL(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 3000) return null;
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) return null;
  const path = providers.get(url.hostname) || (/^(?:[a-z0-9-]+\.)+push\.apple\.com$/.test(url.hostname) && providers.get('web.push.apple.com'));
  return path && path.test(url.pathname) ? url : null;
}

function publicPart(privateKey) {
  const {x,y} = createPublicKey(privateKey).export({format:'jwk'});
  return Buffer.concat([Buffer.from([4]), Buffer.from(x,'base64url'), Buffer.from(y,'base64url')]).toString('base64url');
}

function authorization(endpoint, privateKey, contact, now) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const payload = encode({typ:'JWT', alg:'ES256'}) + '.' + encode({
    aud:new URL(endpoint).origin, exp:Math.floor(now / 1000) + 43200, sub:contact,
  });
  const signature = sign('sha256', Buffer.from(payload), {key:privateKey, dsaEncoding:'ieee-p1363'});
  return 'vapid t=' + payload + '.' + signature.toString('base64url') + ', k=' + publicPart(privateKey);
}

function deliverEmpty(endpoint, headers, signal, stillDue) {
  const url = providerURL(endpoint);
  if (!url || signal.aborted) throw new Error('Entrega cancelada.');
  return new Promise((resolve, reject) => {
    const session = connect(url.origin);
    const timer = setTimeout(() => finish(new Error('Tiempo de entrega agotado.')), 10000);
    const cancel = () => finish(new Error('La fecha ya cambió.'));
    let finished = false;
    function finish(err,status) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      session.destroy();
      if (err) reject(err); else resolve(status);
    }
    signal.addEventListener('abort',cancel,{once:true});
    session.once('error',err => finish(err));
    session.once('connect',() => {
      try {
        if (signal.aborted || !stillDue()) return cancel();
        const stream = session.request({':method':'POST', ':path':url.pathname, ...headers, 'content-length':'0'});
        stream.once('error',err => finish(err));
        stream.once('response',response => finish(null,response[':status']));
        stream.end();
      } catch (error) { finish(error); }
    });
  });
}

function reply(res, code, data) {
  res.writeHead(code, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw fail(415, 'Se requiere JSON.');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 8192) throw fail(413, 'La solicitud es demasiado grande.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw fail(400, 'La solicitud debe contener JSON válido.'); }
}

export function createPushService({
  dir = process.env.MOM2_PUSH_DIR || join(homedir(),'.mom2','push'),
  contact = process.env.MOM2_PUSH_CONTACT || serviceContact,
  now = Date.now, deliver = deliverEmpty,
} = {}) {
  const file = join(dir,'device-schedule.sqlite');
  let db, privateKey, ticking = false;
  const signed = new Map();
  const active = new Map();
  function due(flight) {
    return Boolean(db.prepare(`SELECT 1 FROM reminders JOIN devices USING(owner)
      WHERE owner=? AND claim=? AND endpoint=?`).get(flight.owner,flight.claim,flight.endpoint));
  }
  function cancelObsolete(owner) {
    const flight = active.get(owner);
    if (flight && !due(flight)) flight.controller.abort();
  }
  function signedHeader(endpoint,current) {
    const origin = new URL(endpoint).origin;
    let entry = signed.get(origin);
    if (!entry || current >= entry.refresh) {
      entry = {value:authorization(endpoint,privateKey,contact,current), refresh:current + 2 * 3600000};
      signed.set(origin,entry);
    }
    return entry.value;
  }
  function open() {
    if (db) return db;
    const {DatabaseSync} = require('node:sqlite');
    mkdirSync(dir, {recursive:true, mode:0o700});
    const next = new DatabaseSync(file);
    try {
      chmodSync(file,0o600);
      next.exec(`PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON;
        CREATE TABLE IF NOT EXISTS identity (id INTEGER PRIMARY KEY CHECK(id=1), pem TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS devices (owner TEXT PRIMARY KEY, endpoint TEXT NOT NULL UNIQUE, updated INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS reminders (
          owner TEXT REFERENCES devices(owner) ON DELETE CASCADE, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0,
          retry INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, claim TEXT,
          PRIMARY KEY (owner,at));
        CREATE INDEX IF NOT EXISTS pending_times ON reminders (done,at,retry);`);
      if (!next.prepare('SELECT id FROM identity WHERE id=1').get()) {
        const keys = generateKeyPairSync('ec',{namedCurve:'prime256v1'});
        next.prepare('INSERT OR IGNORE INTO identity VALUES(1,?)').run(keys.privateKey.export({format:'pem',type:'pkcs8'}));
      }
      privateKey = createPrivateKey(next.prepare('SELECT pem FROM identity WHERE id=1').get().pem);
      db = next;
      return db;
    } catch (error) { next.close(); throw error; }
  }

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function replace(owner, data, registerOnly = false) {
    const url = providerURL(data?.endpoint);
    if (!url || (!registerOnly && (!Array.isArray(data?.times) || data.times.length > maxTimes))) throw fail(400,'Revisa el proveedor o el número de recordatorios.');
    const current = now();
    if (!registerOnly && !data.times.every(at => Number.isSafeInteger(at) && at >= current - day && at <= current + 730 * day)) {
      throw fail(400,'Las fechas quedan fuera del periodo admitido.');
    }
    const times = new Set(registerOnly ? [] : data.times);
    open();
    transaction(() => {
      const existing = db.prepare('SELECT owner FROM devices WHERE endpoint=?').get(url.href);
      if (existing && existing.owner !== owner) throw fail(409,'La suscripción pertenece a otro dispositivo.');
      if (!db.prepare('SELECT 1 FROM devices WHERE owner=?').get(owner) &&
          db.prepare('SELECT COUNT(*) AS total FROM devices').get().total >= 1000) throw fail(429,'El servidor alcanzó su límite de dispositivos.');
      db.prepare('INSERT INTO devices VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET endpoint=excluded.endpoint,updated=excluded.updated').run(owner,url.href,current);
      if (registerOnly) return;
      for (const row of db.prepare('SELECT at FROM reminders WHERE owner=?').all(owner)) {
        if (!times.has(row.at)) db.prepare('DELETE FROM reminders WHERE owner=? AND at=?').run(owner,row.at);
      }
      for (const at of times) db.prepare('INSERT OR IGNORE INTO reminders(owner,at) VALUES(?,?)').run(owner,at);
    });
    cancelObsolete(owner);
  }

  async function handle(req,res,route) {
    if (!['/api/push/key','/api/push/device'].includes(route)) return false;
    try {
      if (req.headers.origin) {
        let origin;
        try { origin = new URL(req.headers.origin); } catch {}
        if (!origin || !['http:','https:'].includes(origin.protocol) || origin.host !== req.headers.host) throw fail(403,'Origen distinto.');
      }
      if (route.endsWith('/key') && req.method === 'GET') {
        open(); reply(res,200,{publicKey:publicPart(privateKey)});
      } else if (route.endsWith('/device') && ['POST','PUT','DELETE'].includes(req.method)) {
        const secret = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization || '')?.[1];
        if (!secret) throw fail(401,'Falta la clave privada de este dispositivo.');
        const owner = createHash('sha256').update(secret).digest('hex');
        if (req.method !== 'DELETE') replace(owner,await readBody(req),req.method === 'POST');
        else {
          open().prepare('DELETE FROM devices WHERE owner=?').run(owner);
          cancelObsolete(owner);
        }
        reply(res,200,{ok:true});
      } else {
        res.setHeader('Allow', route.endsWith('/key') ? 'GET' : 'POST, PUT, DELETE');
        throw fail(405,'Método no permitido.');
      }
    } catch (error) { reply(res,error.status || 503,{error:error.status ? error.message : 'Los avisos en segundo plano están temporalmente sin servicio.'}); }
    return true;
  }

  async function tick() {
    if (ticking || (!db && !existsSync(file))) return;
    ticking = true;
    try {
      open();
      const current = now();
      db.prepare('DELETE FROM reminders WHERE at<?').run(current - day);
      db.prepare('DELETE FROM devices WHERE updated<? AND NOT EXISTS (SELECT 1 FROM reminders WHERE owner=devices.owner)').run(current - 90 * day);
      for (let count=0; count<20; count++) {
        const claim = randomBytes(12).toString('hex');
        const item = transaction(() => {
          const row = db.prepare(`SELECT devices.owner,devices.endpoint FROM reminders JOIN devices USING(owner)
            WHERE done=0 AND at<=? AND retry<=? ORDER BY at LIMIT 1`).get(current,current);
          if (row) db.prepare('UPDATE reminders SET claim=?,retry=?,attempts=attempts+1 WHERE owner=? AND done=0 AND at<=? AND retry<=?')
            .run(claim,current+60000,row.owner,current,current);
          return row;
        });
        if (!item) break;
        let status;
        const flight = {...item,claim,controller:new AbortController()};
        active.set(item.owner,flight);
        try {
          status = await deliver(item.endpoint,{
            authorization:signedHeader(item.endpoint,current),
            ttl:'3600', urgency:'normal', topic:'mom2-familia',
          },flight.controller.signal,() => due(flight));
        } catch { status = 503; }
        finally { active.delete(item.owner); }
        if (status === 404 || status === 410) {
          db.prepare('DELETE FROM devices WHERE owner=? AND endpoint=?').run(item.owner,item.endpoint);
        } else if (status >= 200 && status < 300) {
          db.prepare('UPDATE reminders SET done=1,claim=NULL WHERE claim=?').run(claim);
        } else {
          db.prepare('UPDATE reminders SET retry=? + MIN(3600000,60000 * (1 << MIN(6,attempts-1))),claim=NULL WHERE claim=?').run(now(),claim);
        }
      }
    } finally { ticking = false; }
  }
  function start() {
    const check = () => { tick().catch(() => {}); };
    check();
    const timer = setInterval(check,15000);
    timer.unref();
    return () => clearInterval(timer);
  }
  return {handle, tick, start, close:() => { db?.close(); db=undefined; }};
}
