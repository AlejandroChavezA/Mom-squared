import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';

const require = createRequire(import.meta.url);
const port = process.env.MOM2_API_PORT || '4173';
const cliArgs = process.argv.slice(2);
const portFlag = cliArgs.indexOf('--port');
const metroPort = portFlag >= 0 ? cliArgs[portFlag + 1] : '8081';
const processes = [];
function finish(code) {
  for (const child of processes) if (child.exitCode === null) child.kill('SIGTERM');
  process.exit(code);
}
process.once('SIGINT', () => finish(0));
process.once('SIGTERM', () => finish(0));
async function health() {
  try {
    const res = await fetch('http://127.0.0.1:' + port + '/api/health', {
      signal: AbortSignal.timeout(900),
    });
    return (await res.json()).bridge === 1;
  } catch {
    return false;
  }
}
if (!process.env.EXPO_PUBLIC_API_URL && !(await health())) {
  const server = spawn(process.execPath, ['--watch', 'server.mjs'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      HOST: process.env.MOM2_API_HOST || '0.0.0.0',
      PORT: port,
      MOM2_METRO_PORT: metroPort,
    },
  });
  processes.push(server);
  server.once('exit', (code) => {
    if (code) finish(code);
  });
  for (let attempt = 0; attempt < 25 && !(await health()); attempt++)
    await new Promise((done) => setTimeout(done, 150));
  if (!(await health())) {
    console.error(
      'No se pudo iniciar el servidor de herramientas en el puerto ' +
        port +
        '. Puedes elegir otro con MOM2_API_PORT.'
    );
    finish(1);
  }
}
const expo = spawn(process.execPath, [require.resolve('expo/bin/cli'), 'start', ...cliArgs], {
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_API_PORT: port },
});
processes.push(expo);
const [code] = await once(expo, 'exit');
finish(code ?? 0);
