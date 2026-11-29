// Each adapter instance belongs to the authenticated family. The server compares
// baseRevision and replays the original acknowledgement for repeated operationIds.
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const childId = value => typeof value === 'string' && /^[A-Za-z0-9-]{1,80}$/.test(value);
const copy = value => JSON.parse(JSON.stringify(value));
const at = (map, key) => Object.hasOwn(map, key) ? map[key] : undefined;

export function sameFamilyData(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameFamilyData(a[key], b[key]));
}

function isJson(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJson);
  return isObject(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Object.values(value).every(isJson);
}

function reconcile(base, local, remote) {
  const records = { ...remote };
  const conflicts = [];
  for (const id of new Set([...Object.keys(base), ...Object.keys(local)])) {
    const before = at(base, id), edit = at(local, id), other = at(remote, id);
    if (sameFamilyData(edit, before) || sameFamilyData(edit, other)) continue;
    if (!sameFamilyData(other, before)) conflicts.push(id);
    if (edit === undefined) delete records[id];
    else records[id] = edit;
  }
  return { records, conflicts };
}

export function createFamilySession({ storage, familyId, remote, makeId, validateRecords }) {
  if (typeof familyId !== 'string' || !familyId.trim()) throw new Error('Falta la familia de la sesión.');
  const key = 'mom2-family-sync-v1:' + encodeURIComponent(familyId);
  let journal = null;
  let closed = false;
  let queue = Promise.resolve();
  let syncing = null;

  function checkRecords(records) {
    if (!isObject(records) || !isJson(records) || !Object.entries(records).every(([id, value]) => childId(id) && isObject(value)) ||
        validateRecords?.(records) === false) throw new Error('Los perfiles de la familia son ilegibles.');
  }
  function checkRemote(value) {
    if (!isObject(value)) throw new Error('Respuesta de familia ilegible.');
    checkRecords(value.records);
    if (!(typeof value.revision === 'string' && value.revision.length) &&
        !(value.revision === null && Object.keys(value.records).length === 0)) {
      throw new Error('Falta la revisión de la familia.');
    }
    return { revision: value.revision, records: value.records };
  }
  function checkJournal(value) {
    if (value?.version !== 1) throw new Error('Versión de la copia familiar desconocida.');
    checkRecords(value.records);
    if (value.base !== null) checkRemote(value.base);
    if (!Array.isArray(value.conflicts) || !value.conflicts.every(childId) ||
        (value.conflicts.length && !value.base)) throw new Error('Conflictos familiares ilegibles.');
    if (value.pending !== null) {
      const op = value.pending;
      if (!value.base || value.conflicts.length || op?.baseRevision !== value.base.revision ||
          typeof op.operationId !== 'string' || !op.operationId) throw new Error('Cambio pendiente ilegible.');
      checkRecords(op.records);
    }
  }
  function requireLive() {
    if (closed) throw new Error('La sesión familiar está cerrada.');
  }
  function snapshot() {
    requireLive();
    if (!journal) throw new Error('Abre la copia familiar antes de usarla.');
    const { base, records, conflicts, pending } = journal;
    return copy({
      records, initialized: base !== null, conflicts,
      remoteConflicts: Object.fromEntries(conflicts.map(id => [id, at(base.records, id) ?? null])),
      status: conflicts.length ? 'conflict' : pending || !sameFamilyData(records, base?.records ?? {}) ? 'pending' : 'saved',
    });
  }
  function enqueue(work) {
    const task = queue.then(() => { requireLive(); return work(); });
    queue = task.catch(() => {});
    return task;
  }
  async function open() {
    return enqueue(async () => {
      if (!journal) {
        const raw = await storage.getItem(key);
        requireLive();
        const data = raw === null
          ? { version: 1, base: null, records: {}, pending: null, conflicts: [] }
          : JSON.parse(raw);
        checkJournal(data);
        journal = data;
      }
      return snapshot();
    });
  }
  function change(update) {
    return enqueue(async () => {
      if (!journal) throw new Error('Abre la copia familiar antes de editarla.');
      const next = update(journal);
      if (next !== journal) {
        await storage.setItem(key, JSON.stringify(next));
        requireLive();
        journal = next;
      }
      return snapshot();
    });
  }
  function replaceLocal(records, previousRecords) {
    checkRecords(records);
    const edit = copy(records);
    if (previousRecords !== undefined) checkRecords(previousRecords);
    const previous = previousRecords === undefined ? undefined : copy(previousRecords);
    return change(current => {
      if (!previous) return sameFamilyData(edit, current.records) ? current : { ...current, records: edit };
      // A render can still display the previous snapshot when a pull finishes.
      const merged = reconcile(previous, edit, current.records);
      const conflicts = new Set(current.conflicts);
      for (const id of merged.conflicts) {
        if (!current.pending && current.base && sameFamilyData(at(current.records, id), at(current.base.records, id))) conflicts.add(id);
      }
      return sameFamilyData(merged.records, current.records) && conflicts.size === current.conflicts.length
        ? current : { ...current, records: merged.records, conflicts: [...conflicts] };
    });
  }
  async function pull() {
    requireLive();
    const head = copy(checkRemote(await remote.read()));
    return change(current => {
      if (current.base?.revision === head.revision && !sameFamilyData(current.base.records, head.records)) {
        throw new Error('La misma revisión contiene datos distintos.');
      }
      const merged = reconcile(current.base?.records ?? {}, current.records, head.records);
      if (current.base?.revision === head.revision && !current.pending && !current.conflicts.length) return current;
      const conflicts = new Set(merged.conflicts);
      for (const id of current.conflicts) {
        if (!sameFamilyData(at(merged.records, id), at(head.records, id))) conflicts.add(id);
      }
      return { ...current, records: merged.records, conflicts: [...conflicts], base: head, pending: null };
    });
  }
  async function push(op) {
    let reply;
    try {
      requireLive();
      reply = await remote.write(copy(op));
    } catch (error) {
      if (error?.code === 'CONFLICT') return pull();
      throw error;
    }
    const ack = checkRemote(reply);
    if (ack.revision === op.baseRevision || !sameFamilyData(ack.records, op.records)) {
      throw new Error('El servidor no confirmó los cambios enviados.');
    }
    // Keep any local edits made while this particular operation was in flight.
    return change(current => ({ ...current, base: copy(ack), pending: null }));
  }
  async function synchronize() {
    const loaded = await change(current => current);
    if (loaded.conflicts.length) return loaded;
    // If a previous attempt lost its response, replay it *before* fetching a
    // newer revision. Its durable operationId makes a second delivery safe.
    if (journal.pending) {
      const recovered = await push(journal.pending);
      if (recovered.conflicts.length) return recovered;
    }
    let view = await pull();
    // Retry a changing revision without monopolizing the device on a busy family.
    for (let attempt = 0; view.status === 'pending' && attempt < 3; attempt++) {
      view = await change(current => {
        if (current.conflicts.length || sameFamilyData(current.records, current.base.records)) return current;
        const operationId = makeId();
        if (typeof operationId !== 'string' || !operationId) throw new Error('Falta el identificador del cambio.');
        return { ...current, pending: { operationId, baseRevision: current.base.revision, records: current.records } };
      });
      if (!journal.pending) return view;
      view = await push(journal.pending);
    }
    return view;
  }
  function sync() {
    if (!syncing) syncing = synchronize().finally(() => { syncing = null; });
    return syncing;
  }
  function resolve(choice) {
    if (choice !== 'local' && choice !== 'remote') throw new Error('Elige la copia del dispositivo o la de la familia.');
    return change(current => {
      if (!current.conflicts.length) return current;
      const records = { ...current.records };
      if (choice === 'remote') {
        for (const id of current.conflicts) {
          if (Object.hasOwn(current.base.records, id)) records[id] = current.base.records[id];
          else delete records[id];
        }
      }
      return { ...current, records, conflicts: [] };
    });
  }
  return { open, replaceLocal, sync, resolve, snapshot, close: () => { closed = true; } };
}
