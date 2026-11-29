import { MOBILE_KEY, applyToolChange, initialStore, restoreStore } from '../state.js';
import { FAMILY_KEY, LEGACY_KEY, newMember } from '../../family/household.js';
import { createFamilySession, sameFamilyData } from './family-session.js';
import { applyFamilyRecords, importGuestRecords, toFamilyRecords, validateFamilyRecords } from './family-records.js';

const importKey = 'mom2-expo-guest-import-v1';
const emptyStore = () => ({ family: { version: 2, active: null, members: [] }, shared: {} });

async function guestStore(storage, browser) {
  const raw = await storage.getItem(MOBILE_KEY);
  if (raw === null && !browser?.getItem(FAMILY_KEY) && !browser?.getItem(LEGACY_KEY)) return null;
  const store = restoreStore(raw, browser);
  const records = toFamilyRecords(store);
  // Visiting the example on a fresh installation does not create a real child.
  return sameFamilyData(records, toFamilyRecords(initialStore())) ? null : store;
}

// The connection belongs to an authenticated family. Only its adapter knows the credentials.
export function createLinkedFamily({ storage, browser, familyId, remote, makeId, onChange }) {
  const session = createFamilySession({ storage, familyId, remote, makeId, validateRecords: validateFamilyRecords });
  const viewKey = 'mom2-expo-family-view-v1:' + encodeURIComponent(familyId);
  let store = emptyStore();
  let tail = Promise.resolve();
  let closed = false;
  let syncing = false;
  let canImport = false;
  let error = '';
  let ready = false;
  let refreshTimer;
  let cacheDirty = false;
  let importIssue = '';

  function publish() {
    if (!closed) onChange({ store, ready, syncing, canImport, importIssue, error, ...session.snapshot() });
  }
  function serial(task) {
    const next = tail.then(() => { if (!closed) return task(); });
    tail = next.catch(() => {});
    return next;
  }
  async function cacheView() {
    // The journal owns the synced records. This cache preserves device-only preferences and tools.
    cacheDirty = true;
    await storage.setItem(viewKey, JSON.stringify(store));
    cacheDirty = false;
  }
  async function open() {
    return serial(async () => {
      await session.open();
      const raw = await storage.getItem(viewKey);
      const cached = raw === null ? emptyStore() : JSON.parse(raw);
      store = applyFamilyRecords(cached, session.snapshot().records);
      // A damaged unlinked profile must not prevent recovery of the signed-in family.
      try {
        const claim = JSON.parse(await storage.getItem(importKey));
        canImport = (!claim || (claim.familyId === familyId && !claim.done)) &&
          Boolean(await guestStore(storage, browser));
      } catch {
        importIssue = 'No se pudieron leer los perfiles anteriores de este dispositivo para incorporarlos.';
      }
      ready = true;
      publish();
    });
  }
  function scheduleSync() {
    clearTimeout(refreshTimer);
    if (!closed) refreshTimer = setTimeout(sync, 750);
  }
  async function sync() {
    if (closed || !ready || syncing) return;
    syncing = true;
    error = '';
    publish();
    try {
      await tail;
      if (closed) return;
      await session.sync();
      await serial(async () => {
        const nextRecords = session.snapshot().records;
        if (!sameFamilyData(toFamilyRecords(store), nextRecords)) {
          store = applyFamilyRecords(store, nextRecords);
          await cacheView();
        } else if (cacheDirty) await cacheView();
      });
    } catch {
      error = 'No se pudo sincronizar. Puedes seguir usando los datos de este dispositivo.';
    } finally {
      syncing = false;
      publish();
    }
  }
  async function saveView(next, before = toFamilyRecords(store), after = toFamilyRecords(next)) {
    await session.replaceLocal(after, before);
    store = applyFamilyRecords(next, session.snapshot().records);
    await cacheView();
  }
  function change(task) {
    return serial(async () => {
      error = '';
      try { await task(); }
      catch { error = 'No se pudo completar el cambio. Revisa los datos y vuelve a intentarlo.'; }
      publish();
      if (!error) scheduleSync();
      return !error;
    });
  }
  return {
    open, sync,
    flushLocal: () => tail,
    update: (updater) => change(() => saveView(updater(store))),
    receiveTool: (key, value, previousStore) => change(async () => {
      // A tool can stay open while another device updates a sibling. Apply only
      // the delta from what this tool last saw, then overlay the current records.
      const fromTool = applyToolChange(previousStore, key, value, { linked: true });
      if (fromTool === previousStore) return;
      const next = applyToolChange(store, key, value, { linked: true });
      await saveView(next, toFamilyRecords(previousStore), toFamilyRecords(fromTool));
    }),
    createProfile: (profile) => change(async () => {
      const child = newMember(makeId(), profile.childName, profile.birthDate, profile);
      child.profile = { ...child.profile, ...profile };
      await saveView({ ...store, family: { ...store.family, active: child.id, members: [...store.family.members, child] } });
    }),
    importDevice: () => change(async () => {
      if (!canImport) return;
      let claim = JSON.parse(await storage.getItem(importKey));
      if (closed) return;
      if (claim && (claim.familyId !== familyId || claim.done)) { canImport = false; return; }
      const source = await guestStore(storage, browser);
      if (closed) return;
      if (!source) { canImport = false; return; }
      if (!claim) {
        claim = { familyId, firstId: makeId(), done: false };
        await storage.setItem(importKey, JSON.stringify(claim));
      }
      // Persist the legacy ID mapping before adding any child so a retry cannot duplicate the import.
      if (closed) return;
      const imported = importGuestRecords(source, () => claim.firstId);
      const head = session.snapshot();
      const current = head.records;
      const beforeImport = { ...current };
      for (const [id, record] of Object.entries(imported)) {
        if (!Object.hasOwn(current, id) || sameFamilyData(current[id], record)) continue;
        if (!head.initialized || head.status !== 'saved') {
          importIssue = 'Un perfil ya tiene cambios pendientes. Sincronízalos y vuelve a incorporar los datos.';
          return;
        }
        // The copies have the same identity but no shared edit history. Show
        // both to the family using the same resolution flow as two devices.
        delete beforeImport[id];
      }
      importIssue = '';
      await session.replaceLocal({ ...current, ...imported }, beforeImport);
      store = applyFamilyRecords(store, session.snapshot().records);
      await cacheView();
      if (closed) return;
      await storage.setItem(importKey, JSON.stringify({ ...claim, done: true }));
      canImport = false;
    }),
    resolve: (choice) => change(async () => {
      await session.resolve(choice);
      store = applyFamilyRecords(store, session.snapshot().records);
      await cacheView();
    }),
    close() {
      closed = true;
      clearTimeout(refreshTimer);
      session.close();
    },
  };
}
