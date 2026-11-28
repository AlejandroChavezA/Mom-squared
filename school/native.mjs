import {execFile} from 'node:child_process';
import {rmSync} from 'node:fs';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

export function run(file,args,data,timeout = 20000) {
  return new Promise((resolve,reject) => {
    const child = execFile(file,args,{timeout,killSignal:'SIGKILL',maxBuffer:50000},(error,out)=>error ? reject(error) : resolve(out));
    child.stdin.on('error',()=>{});
    child.stdin.end(data);
  });
}

const builds = new Map();
const folders = new Set();
process.once('exit',()=>{
  for (const path of folders) rmSync(path,{recursive:true,force:true});
});

export function localTool(filename) {
  if (!builds.has(filename)) {
    const build = (async()=>{
      const folder = await mkdtemp(join(tmpdir(),'mom2-school-'));
      folders.add(folder);
      const binary = join(folder,'tool');
      const script = fileURLToPath(new URL(filename,import.meta.url));
      await run('/usr/bin/xcrun',['swiftc','-module-cache-path',join(folder,'modules'),script,'-o',binary],null,40000);
      return binary;
    })();
    builds.set(filename,build);
  }
  return builds.get(filename);
}

export function sameOrigin(req) {
  if (!req.headers.origin) return true;
  try {
    const origin = new URL(req.headers.origin);
    return ['http:','https:'].includes(origin.protocol) && origin.host === req.headers.host;
  } catch { return false; }
}
