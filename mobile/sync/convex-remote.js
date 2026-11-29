import { anyApi } from 'convex/server';

// Convex espera a tener red para entregar una consulta o un cambio. Si tarda, la sesión
// familiar lo trata como sin conexión y reintenta con el mismo operationId.
const WAIT = 12000;

function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('Sin conexión con la familia.'), { code: 'OFFLINE_TIMEOUT' })), WAIT);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function connectConvexFamily(client) {
  const id = await withTimeout(client.mutation(anyApi.families.connect, {}));
  if (typeof id !== 'string' || !id.trim()) throw new Error('No se pudo identificar tu familia.');
  return id;
}

// Adaptador `remote` de mobile/sync/README.md sobre las funciones de convex/families.js.
export function convexRemote(client, familyId) {
  return {
    read: () => withTimeout(client.query(anyApi.families.read, { familyId })),
    async write({ baseRevision, operationId, records }) {
      const reply = await withTimeout(
        client.mutation(anyApi.families.write, { familyId, baseRevision, operationId, records })
      );
      if (reply?.conflict) throw Object.assign(new Error('La familia cambió en otro dispositivo.'), { code: 'CONFLICT' });
      return reply;
    },
  };
}
