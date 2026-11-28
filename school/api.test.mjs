import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {handleSchoolOCR} from './ocr.mjs';
import {handleSchoolInterpret} from './interpret.mjs';

async function request(handler, {method='POST', type='application/json', body='', origin, declaredLength}={}) {
  const req=Readable.from([Buffer.from(body)]);
  req.method=method;
  req.headers={host:'127.0.0.1:4173','content-type':type};
  if (origin) req.headers.origin=origin;
  if (declaredLength) req.headers['content-length']=String(declaredLength);
  const res={headers:{},setHeader(key,value){this.headers[key]=value;},
    writeHead(status,headers){this.status=status;Object.assign(this.headers,headers);},
    end(json){this.json=JSON.parse(json);}};
  await handler(req,res);
  return res;
}

test('explica la captura ilegible y permite seguir por texto',async()=>{
  const invalid=await request(handleSchoolOCR,{type:'image/png',body:'esto no es un PNG'});
  assert.equal(invalid.status,422);
  assert.equal(invalid.headers['Cache-Control'],'no-store');
  assert.equal((await request(handleSchoolOCR,{type:'video/mp4'})).status,415);
  assert.equal((await request(handleSchoolOCR,{type:'image/jpeg',declaredLength:5*1024*1024})).status,413);
});

test('limita la interpretación al mensaje que envía la propia demo',async()=>{
  assert.equal((await request(handleSchoolInterpret,{method:'GET'})).status,405);
  assert.equal((await request(handleSchoolInterpret,{origin:'https://example.org',body:'{}'})).status,403);
  assert.equal((await request(handleSchoolInterpret,{body:'!'})).status,400);
  assert.equal((await request(handleSchoolInterpret,{body:JSON.stringify({text:' '.repeat(5001)})})).status,400);
});
