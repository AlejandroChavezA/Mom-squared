import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { clerkSessionKey, lookupConvexFamily } from './account-lookup.js';

function disk() {
  const entries = new Map();
  return {
    async getItem(key) { return entries.get(key) ?? null; },
    async setItem(key, value) { entries.set(key, value); },
    async removeItem(key) { entries.delete(key); },
  };
}

test('la pantalla se desmonta al salir, cambiar de usuario o renovar la sesión', () => {
  const auth = { isLoaded: true, isSignedIn: true, userId: 'ana', sessionId: 'uno' };
  const first = clerkSessionKey(auth);
  assert.ok(first);
  assert.equal(clerkSessionKey({ ...auth, isLoaded: false }), null);
  assert.equal(clerkSessionKey({ ...auth, isSignedIn: false }), null);
  assert.notEqual(clerkSessionKey({ ...auth, sessionId: 'dos' }), first);
  assert.notEqual(clerkSessionKey({ ...auth, userId: 'bea' }), first);
});

test('al cambiar de cuenta se ignora una respuesta tardía de la anterior', async () => {
  const storage = disk();
  let view;
  const onChange = next => { view = next; };
  const readA = Promise.withResolvers();
  const closeA = lookupConvexFamily({ storage, userId: 'ana', canConnect: true, onChange,
    client: { mutation: () => readA.promise } });
  closeA();
  const closeB = lookupConvexFamily({ storage, userId: 'bea', canConnect: true, onChange,
    client: { mutation: async () => 'familia-bea' } });
  await setImmediate();
  readA.resolve('familia-ana');
  await setImmediate();
  assert.equal(view.familyId, 'familia-bea');
  assert.equal(await storage.getItem('mom2-convex-family-v1:ana'), null);
  closeB();
});

test('prevalece la familia confirmada aunque llegue después una lectura local obsoleta', async () => {
  const cached = Promise.withResolvers();
  const storage = { ...disk(), getItem: () => cached.promise };
  const views = [];
  const close = lookupConvexFamily({ storage, userId: 'ana', canConnect: true,
    client: { mutation: async () => 'familia-confirmada' }, onChange: view => views.push(view.familyId) });
  await setImmediate();
  cached.resolve('familia-anterior');
  await setImmediate();
  assert.deepEqual(views, ['familia-confirmada']);
  close();
});

test('una familia rechazada queda fuera de la vista también al reabrir sin red', async () => {
  for (const denied of [false, true]) {
    const storage = disk();
    const key = 'mom2-convex-family-v1:ana';
    await storage.setItem(key, 'familia-anterior');
    const rejected = Promise.withResolvers();
    const seen = [];
    const options = { storage, userId: 'ana', onChange: view => seen.push(view.familyId) };
    const close = lookupConvexFamily({ ...options, denied, canConnect: !denied,
      client: { mutation: () => rejected.promise } });
    if (!denied) {
      await setImmediate();
      rejected.reject(new Error('Sesión no autorizada'));
    }
    await setImmediate();
    assert.equal(seen.at(-1), null);
    assert.equal(await storage.getItem(key), null);
    close();
    seen.length = 0;
    const closeOffline = lookupConvexFamily({ ...options, canConnect: false });
    await setImmediate();
    assert.deepEqual(seen, []);
    closeOffline();
  }
});

test('la primera conexión se recupera al volver la red y después abre la familia sin conexión', async () => {
  const storage = disk();
  const options = { storage, userId: 'ana', client: { mutation: async () => 'familia-ana' } };
  const seen = [];
  const open = canConnect => lookupConvexFamily({ ...options, canConnect, onChange: view => seen.push(view.familyId) });
  const closeOffline = open(false);
  await setImmediate();
  assert.deepEqual(seen, []);
  closeOffline();
  const closeOnline = open(true);
  await setImmediate();
  assert.equal(seen.at(-1), 'familia-ana');
  closeOnline();
  seen.length = 0;
  const closeAgain = open(false);
  await setImmediate();
  assert.deepEqual(seen, ['familia-ana']);
  closeAgain();
});
