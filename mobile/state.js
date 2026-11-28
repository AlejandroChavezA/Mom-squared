import { FAMILY_KEY, LEGACY_KEY, loadFamily } from '../family/household.js';

export const MOBILE_KEY = 'mom2-expo-v1';
const schoolPrefix = 'mom2-school-v1:';
const extraKey = 'mom2-extras-v1';
const extraFields = ['game', 'memories', 'plan', 'history'];
const allowed = (key) =>
  typeof key === 'string' &&
  ([extraKey, 'mom2-encaje-v1', 'mom2-welcome-seen'].includes(key) || key.startsWith(schoolPrefix));
function familyFrom(raw, legacy) {
  return loadFamily({ getItem: (key) => (key === FAMILY_KEY ? (raw ?? null) : (legacy ?? null)) });
}
function parse(raw, fallback) {
  try {
    return JSON.parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}
function readGrowth(member, shared) {
  const growth = { ...member.growth },
    extras = parse(shared[extraKey], {}).children?.[member.id] || {};
  for (const key of extraFields) if (Object.hasOwn(extras, key)) growth[key] = extras[key];
  if (shared[schoolPrefix + member.id])
    growth.schoolNotices = parse(shared[schoolPrefix + member.id], growth.schoolNotices);
  return { ...member, growth };
}
export function initialStore() {
  return { family: familyFrom(), shared: {} };
}
export function restoreStore(raw, browser) {
  const saved = parse(raw, null);
  if (saved?.family?.version === 2)
    return { family: familyFrom(JSON.stringify(saved.family)), shared: saved.shared || {} };
  try {
    if (browser) {
      const shared = Object.fromEntries(
        Object.keys(browser)
          .filter(allowed)
          .map((k) => [k, browser.getItem(k)])
      );
      const family = familyFrom(browser.getItem(FAMILY_KEY), browser.getItem(LEGACY_KEY));
      family.members = family.members.map((m) => readGrowth(m, shared));
      return { family, shared };
    }
  } catch {
    /* El navegador puede bloquear su almacenamiento. */
  }
  return initialStore();
}
export function toolSnapshot({ family, shared }) {
  const snapshot = { ...shared, [FAMILY_KEY]: JSON.stringify(family), 'mom2-welcome-seen': '1' };
  const extras = parse(shared[extraKey], {});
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
export function applyToolChange(store, key, value) {
  if (key === FAMILY_KEY) {
    if (value === null) return initialStore();
    const raw = parse(value, null);
    if (raw?.version !== 2 || !Array.isArray(raw.members) || !raw.members.length) return store;
    const family = familyFrom(value);
    for (const m of family.members) {
      const old = store.family.members.find((item) => item.id === m.id);
      // A profile write can follow a document or outing write in the same embedded session.
      if (old) m.growth = { ...m.growth, ...old.growth };
    }
    return { ...store, family };
  }
  if (!allowed(key) || (value !== null && typeof value !== 'string')) return store;
  const shared = { ...store.shared };
  if (value === null) delete shared[key];
  else shared[key] = value;
  if (key === extraKey) {
    const data = parse(value, {}),
      children = data.children || {};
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
  const schoolNotices = parse(value, null);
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
