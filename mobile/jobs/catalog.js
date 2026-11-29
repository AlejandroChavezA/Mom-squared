import { fetchJobs } from '../../extras/jobs-source.mjs';

export function loadCatalog(signal) {
  return fetchJobs(fetch, signal);
}
