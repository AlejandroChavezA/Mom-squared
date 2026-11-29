import { FAMILY_KEY, loadFamily, readFamilyRecord } from '../family/household.js';
import { validDay } from '../school/notices.js';
import { outingPlan } from '../extras/model.js';
import { validAgenda } from './agenda.js';

export const MOBILE_KEY = 'mom2-expo-v1';
const schoolPrefix = 'mom2-school-v1:';
const extraKey = 'mom2-extras-v1';
const extraFields = ['game', 'memories', 'plan', 'history'];
const allowed = (key) =>
  typeof key === 'string' &&
  ([extraKey, 'mom2-encaje-v1', 'mom2-welcome-seen'].includes(key) || key.startsWith(schoolPrefix));
const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const listOf = (items, check = () => true) =>
  Array.isArray(items) && items.every((item) => record(item) && check(item));

function validNotices(notices, id) {
  return (
    notices?.version === 1 &&
    listOf(notices.actions, (a) =>
      a.childId === id && typeof a.id === 'string' && typeof a.instruction === 'string' &&
      typeof a.date === 'string' && validDay(a.date)
    ) &&
    listOf(notices.documents, (d) =>
      d.childId === id && typeof d.original === 'string' && typeof d.observation?.evidence === 'string'
    )
  );
}

function validGrowth(data, id) {
  if (!record(data)) return false;
  if (data.agenda != null && !validAgenda(data.agenda)) return false;
  if (data.game != null && !Number.isSafeInteger(data.game)) return false;
  if (data.plan != null && (!record(data.plan) || typeof data.plan.arrival !== 'string' || !outingPlan(data.plan))) {
    return false;
  }
  if (data.memories != null && !listOf(data.memories, (m) => typeof m.date === 'string' && typeof m.note === 'string')) {
    return false;
  }
  if (data.history != null && !listOf(data.history, (h) =>
    typeof h.date === 'string' && Number.isFinite(h.prep) && Number.isFinite(h.travel)
  )) return false;
  if (data.checklists != null) {
    if (!record(data.checklists)) return false;
    for (const list of Object.values(data.checklists)) {
      if (!listOf(list, (item) => typeof item.id === 'string' && typeof item.text === 'string')) return false;
    }
  }
  return data.schoolNotices == null || validNotices(data.schoolNotices, id);
}

function decodeFamily(data) {
  return validateActivities(readFamilyRecord(data));
}

function validateActivities(family) {
  for (const member of family.members) {
    if (!validGrowth(member.growth, member.id)) throw new Error('Actividades ilegibles');
  }
  return family;
}

function decodeShared(key, raw) {
  if (typeof raw !== 'string') throw new Error('Valor de herramienta ilegible');
  if (key === 'mom2-welcome-seen') return raw;
  const data = JSON.parse(raw);
  if (!record(data)) throw new Error('Formato de herramienta desconocido');
  if (key === extraKey) {
    if (data.children != null) {
      if (!record(data.children)) throw new Error('Actividades ilegibles');
      for (const [id, child] of Object.entries(data.children)) {
        if (!validGrowth(child, id)) throw new Error('Actividades ilegibles');
      }
    }
    if (data.moments != null && !listOf(data.moments)) throw new Error('Actividad ilegible');
    if (data.links != null && !listOf(data.links)) throw new Error('Encargo ilegible');
  } else if (key.startsWith(schoolPrefix) && !validNotices(data, key.slice(schoolPrefix.length))) {
    throw new Error('Avisos escolares ilegibles');
  }
  return data;
}
function readGrowth(member, shared) {
  const growth = { ...member.growth },
    extras = JSON.parse(shared[extraKey] ?? '{}').children?.[member.id] || {};
  for (const key of extraFields) if (Object.hasOwn(extras, key)) growth[key] = extras[key];
  if (shared[schoolPrefix + member.id])
    growth.schoolNotices = JSON.parse(shared[schoolPrefix + member.id]);
  return { ...member, growth };
}
export function initialStore() {
  return { family: loadFamily({ getItem: () => null }), shared: {} };
}
export function restoreStore(raw, browser) {
  let family, shared;
  if (raw != null) {
    const saved = JSON.parse(raw);
    family = decodeFamily(saved?.family);
    shared = saved.shared ?? {};
    if (!record(shared)) throw new Error('Datos compartidos ilegibles');
  } else if (browser) {
    family = validateActivities(loadFamily(browser));
    shared = Object.fromEntries(Object.keys(browser).filter(allowed).map((k) => [k, browser.getItem(k)]));
  } else {
    return initialStore();
  }
  for (const [key, value] of Object.entries(shared)) if (allowed(key)) decodeShared(key, value);
  if (raw == null) family.members = family.members.map((m) => readGrowth(m, shared));
  return { family, shared };
}
export function toolSnapshot({ family, shared }) {
  const snapshot = { ...shared, [FAMILY_KEY]: JSON.stringify(family), 'mom2-welcome-seen': '1' };
  const extras = JSON.parse(shared[extraKey] ?? '{}');
  extras.children = { ...extras.children };
  for (const m of family.members) {
    if (m.growth?.schoolNotices) snapshot[schoolPrefix + m.id] = JSON.stringify(m.growth.schoolNotices);
    const child = { ...extras.children[m.id] };
    for (const key of extraFields) if (m.growth?.[key] !== undefined) child[key] = m.growth[key];
    extras.children[m.id] = child;
  }
  snapshot[extraKey] = JSON.stringify(extras);
  return snapshot;
}
export function applyToolChange(store, key, value, { linked = false } = {}) {
  // El reinicio de la demo borra varias claves. Una baja intencional de un hijo
  // llega con la lista familiar actualizada, que elimina también sus avisos.
  if (linked && value === null && typeof key === 'string' &&
      (key === FAMILY_KEY || key === extraKey || key.startsWith(schoolPrefix))) return store;
  if (key === FAMILY_KEY) {
    if (value === null) return initialStore();
    let family;
    try {
      family = decodeFamily(JSON.parse(value));
    } catch {
      return store;
    }
    for (const m of family.members) {
      const old = store.family.members.find((item) => item.id === m.id);
      // A profile write can follow a document or outing write in the same embedded session.
      if (old) m.growth = { ...m.growth, ...old.growth };
    }
    return { ...store, family };
  }
  if (!allowed(key) || (value !== null && typeof value !== 'string')) return store;
  let data;
  try {
    data = value === null ? null : decodeShared(key, value);
  } catch {
    return store;
  }
  // Every extras write from the tool includes its full children dictionary.
  if (key === extraKey && value !== null && !record(data.children)) return store;
  const shared = { ...store.shared };
  if (value === null) delete shared[key];
  else shared[key] = value;
  if (key === extraKey) {
    const children = data?.children || {};
    const members = store.family.members.map((m) => {
      const growth = { ...m.growth },
        child = children[m.id] || {};
      for (const k of extraFields) {
        if (Object.hasOwn(child, k)) growth[k] = child[k];
        else delete growth[k];
      }
      return { ...m, growth };
    });
    return { shared, family: { ...store.family, members } };
  }
  if (!key.startsWith(schoolPrefix)) return { ...store, shared };
  const schoolNotices = data;
  return {
    shared,
    family: {
      ...store.family,
      members: store.family.members.map((m) =>
        key === schoolPrefix + m.id ? { ...m, growth: { ...m.growth, schoolNotices } } : m
      ),
    },
  };
}
