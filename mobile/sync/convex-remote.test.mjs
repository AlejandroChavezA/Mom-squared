import assert from 'node:assert/strict';
import test from 'node:test';
import { getFunctionName } from 'convex/server';
import { connectConvexFamily } from './convex-remote.js';

test('la familia se obtiene de la sesión validada en Convex', async () => {
  const client = {
    async mutation(operation, args) {
      assert.equal(getFunctionName(operation), 'families:connect');
      assert.deepEqual(args, {});
      return 'familia-confirmada';
    },
  };
  assert.equal(await connectConvexFamily(client), 'familia-confirmada');
  await assert.rejects(connectConvexFamily({ mutation: async () => '' }), /identificar tu familia/);
});

test('una primera conexión sin respuesta permite reintentar y descarta la respuesta tardía', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let finish;
  const unavailable = connectConvexFamily({ mutation: () => new Promise(resolve => { finish = resolve; }) });
  t.mock.timers.tick(12000);
  await assert.rejects(unavailable, { code: 'OFFLINE_TIMEOUT' });
  assert.equal(await connectConvexFamily({ mutation: async () => 'familia-vigente' }), 'familia-vigente');
  finish('familia-anterior');
});
