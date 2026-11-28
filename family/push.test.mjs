import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublicKey, randomBytes, verify} from 'node:crypto';
import {mkdtempSync, rmSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {createPushService} from './push-server.mjs';
import {getPushTimes} from './push-client.js';

const endpoint = 'https://fcm.googleapis.com/fcm/send/demo_ONLY';
const key = () => randomBytes(32).toString('base64url');
const device = '/api/push/device';
async function call(server, method, route, token, payload, origin='https://mom.example') {
  const req = Readable.from(payload === undefined ? [] : [Buffer.from(JSON.stringify(payload))]);
  req.method = method;
  req.headers = {host:'mom.example',origin,'content-type':'application/json'};
  if (token) req.headers.authorization = 'Bearer ' + token;
  const result = {};
  const res = {
    setHeader(){}, writeHead(status){result.status=status;},
    end(body){result.data=JSON.parse(body);},
  };
  assert.equal(await server.handle(req,res,route),true);
  return result;
}
function fixture(t, options={}) {
  const dir = mkdtempSync(join(tmpdir(),'mom2-push-test-'));
  let current = Date.now();
  const packets = [];
  const config = {dir, now:() => current, deliver:async (url,headers,signal,stillDue) => {
    assert.equal(signal.aborted,false); assert.equal(stillDue(),true);
    packets.push({url,headers}); return 201;
  },...options};
  let service = createPushService(config);
  t.after(() => { service.close(); rmSync(dir,{recursive:true,force:true}); });
  return {dir,packets,get service(){return service;},time:() => current,
    advance(ms){current+=ms;},restart(){service.close();service=createPushService(config);}};
}

test('persiste fechas y clave VAPID, agrupa horas idénticas y firma entrega genérica sin payload', async t => {
  const f=fixture(t), token=key(), at=f.time()+1000;
  const pub=(await call(f.service,'GET','/api/push/key')).data.publicKey;
  assert.equal(Buffer.from(pub,'base64url').length,65);
  assert.equal(statSync(join(f.dir,'device-schedule.sqlite')).mode & 0o777,0o600);
  assert.equal((await call(f.service,'PUT',device,token,{endpoint,times:[at,at]})).status,200);
  assert.equal((await call(f.service,'POST',device,token,{endpoint})).status,200);
  await f.service.tick(); assert.equal(f.packets.length,0);
  f.restart();
  assert.equal((await call(f.service,'GET','/api/push/key')).data.publicKey,pub);
  f.advance(1100);
  await Promise.all([f.service.tick(),f.service.tick()]);
  const {url,headers}=f.packets[0];
  assert.equal(url,endpoint);
  assert.deepEqual(Object.keys(headers).sort(),['authorization','topic','ttl','urgency']);
  const [,jwt,encodedKey]=/^vapid t=([^,]+), k=(.+)$/.exec(headers.authorization);
  assert.equal(encodedKey,pub);
  const [head,claims,sig]=jwt.split('.');
  const point=Buffer.from(pub,'base64url');
  const keyObject=createPublicKey({key:{kty:'EC',crv:'P-256',x:point.subarray(1,33).toString('base64url'),y:point.subarray(33).toString('base64url')},format:'jwk'});
  assert.ok(verify('sha256', Buffer.from(head+'.'+claims),{key:keyObject,dsaEncoding:'ieee-p1363'}, Buffer.from(sig,'base64url')));
  const decoded=JSON.parse(Buffer.from(claims,'base64url').toString());
  assert.equal(decoded.aud,'https://fcm.googleapis.com');
  assert.ok(decoded.exp>f.time()/1000 && decoded.exp<f.time()/1000+86400);
  await call(f.service,'PUT',device,token,{endpoint,times:[at]});
  await f.service.tick();
  assert.equal(f.packets.length,1);
});

test('corregir, silenciar o revocar sustituye pendientes sin mandar solicitudes externas', async t => {
  const f=fixture(t), token=key(), other=key(), at=f.time()+2000;
  await call(f.service,'PUT',device,token,{endpoint,times:[at]});
  assert.equal((await call(f.service,'PUT',device,other,{endpoint,times:[]})).status,409);
  await call(f.service,'DELETE',device,other);
  await call(f.service,'PUT',device,token,{endpoint,times:[at+3000]});
  f.advance(2100); await f.service.tick();
  assert.equal(f.packets.length,0);
  await call(f.service,'PUT',device,token,{endpoint,times:[]});
  f.advance(5000); await f.service.tick();
  assert.equal(f.packets.length,0);
  await call(f.service,'PUT',device,token,{endpoint,times:[f.time()+1000]});
  await call(f.service,'DELETE',device,token);
  f.advance(1100); await f.service.tick();
  assert.equal(f.packets.length,0);
});

test('valida origen, autorización, tamaño del calendario y destinos conocidos', async t => {
  const f=fixture(t), token=key(), data={endpoint,times:[f.time()+5000]};
  assert.equal((await call(f.service,'PUT',device,null,data)).status,401);
  assert.equal((await call(f.service,'PUT',device,token,data,'https://otro.example')).status,403);
  for (const invalid of ['http://fcm.googleapis.com/fcm/send/foo','https://example.com/fcm/send/foo','https://fcm.googleapis.com:8181/fcm/send/foo','https://fcm.googleapis.com/fcm/send/foo?target=other','https://fcm.googleapis.com/foo']) {
    assert.equal((await call(f.service,'PUT',device,token,{...data,endpoint:invalid})).status,400);
  }
  assert.equal((await call(f.service,'PUT',device,token,{endpoint,times:Array(65).fill(f.time())})).status,400);
  assert.equal((await call(f.service,'PUT',device,token,{endpoint,times:[f.time()-86400001]})).status,400);
  assert.equal((await call(f.service,'PUT',device,token,{endpoint:'https://updates.push.services.mozilla.com/wpush/v2/demo',times:[]})).status,200);
  assert.equal((await call(f.service,'PUT',device,token,{endpoint:'https://web.push.apple.com/demo',times:[]})).status,200);
});

test('un error transitorio reintenta después y un servicio caducado elimina la suscripción', async t => {
  let attempts=0;
  const f=fixture(t,{deliver:async () => ++attempts === 1 ? 503 : 410}), token=key(), at=f.time();
  await call(f.service,'PUT',device,token,{endpoint,times:[at,at+2000]});
  await f.service.tick(); await f.service.tick(); assert.equal(attempts,1);
  f.advance(60001); await f.service.tick(); assert.equal(attempts,2);
  f.restart(); f.advance(90000); await f.service.tick(); assert.equal(attempts,2);
  assert.equal((await call(f.service,'PUT',device,key(),{endpoint,times:[]})).status,200);
});

test('el cliente envía horas únicas y respeta preferencias, posposiciones y entrega previa por hijo', () => {
  const now=new Date(2026,10,28,7).getTime(), date='2026-11-28';
  const original = new Date(date+'T08:00:00').getTime(), later=original+5000;
  const action={id:'puerta',date,instruction:'Texto de ejemplo'};
  const member={id:'1',notify:true,muted:false,snoozes:{},sent:[]};
  const others=[
    {...member,id:'2',snoozes:{['puerta@'+date]:later}},
    {...member,id:'3',notify:false}, {...member,id:'4',muted:true},
    {...member,id:'5',sent:['puerta@'+date]}, {...member,id:'6'},
  ];
  assert.deepEqual(getPushTimes({members:[member,...others]},()=>[action],now),[original,later]);
});

test('una corrección aborta la conexión en curso antes de enviar el aviso anterior', async t => {
  const token=key();
  let opened, transmit, sent=0, signal;
  const started = new Promise(resolve => { opened=resolve; });
  const f=fixture(t,{deliver:async (endpoint,headers,controller,stillDue) => {
    signal=controller; opened();
    await new Promise(resolve => { transmit=resolve; });
    if (!signal.aborted && stillDue()) sent++;
    return 201;
  }});
  const at=f.time();
  await call(f.service,'PUT',device,token,{endpoint,times:[at]});
  const dispatch=f.service.tick();
  await started;
  await call(f.service,'PUT',device,token,{endpoint,times:[at+86400000]});
  assert.equal(signal.aborted,true);
  transmit(); await dispatch;
  assert.equal(sent,0);
});
