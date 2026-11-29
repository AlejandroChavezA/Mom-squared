import { fetchJobs, withRequestDeadline } from '../../extras/jobs-source.mjs';
import { backendURL } from '../backend';

export async function loadCatalog(signal) {
  const base = backendURL();
  if (base) {
    try {
      return await withRequestDeadline(signal, 9500, async requestSignal => {
        const response = await fetch(base + '/api/empleos', { signal: requestSignal });
        if (!response.ok) throw new Error('No se pudo leer el catálogo.');
        const catalog = await response.json();
        if (!Array.isArray(catalog?.jobs) || typeof catalog.partial !== 'boolean') {
          throw new Error('El catálogo recibido es inválido.');
        }
        return catalog;
      });
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  return fetchJobs(fetch, signal);
}
