// Lógica de la base familiar, separada de Convex para poder probarla con `node --test`.
// Contrato con Expo (mobile/sync/README.md):
//   read()  -> { revision: string | null, records }
//   write({ baseRevision, operationId, records }) -> { revision, records } o { conflict: true }
import { validateFamilyRecords } from '../mobile/sync/family-records.js';

export const SCHEMA_VERSION = 1;
export const RECORDS_LIMIT = 600_000;
const operationPattern = /^[A-Za-z0-9-]{1,80}$/;

export class FamilyAccessError extends Error {}

const toRevision = (n) => (n === 0 ? null : String(n));
function fromRevision(value) {
  if (value === null) return 0;
  if (typeof value !== 'string' || !/^[1-9]\d{0,15}$/.test(value)) throw new FamilyAccessError('Revisión ilegible.');
  return Number(value);
}

// La familia del usuario. La primera vez crea una familia nueva con su membresía.
export async function connectFamily(db, userId, now = Date.now()) {
  if (!userId) throw new FamilyAccessError('Inicia sesión para abrir tu familia.');
  const membership = await db
    .query('memberships')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .first();
  if (membership) return membership.familyId;
  const familyId = await db.insert('families', {
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert('memberships', { familyId, userId, role: 'owner', createdAt: now });
  return familyId;
}

// Conocer el identificador de otra familia no basta: siempre se exige la membresía.
async function requireFamily(db, userId, familyId) {
  if (!userId) throw new FamilyAccessError('Inicia sesión para abrir tu familia.');
  const membership = await db
    .query('memberships')
    .withIndex('by_family_user', (q) => q.eq('familyId', familyId).eq('userId', userId))
    .unique();
  const family = membership ? await db.get(familyId) : null;
  if (!family) throw new FamilyAccessError('No tienes acceso a esta familia.');
  return family;
}

const rowsOf = (db, table, familyId) =>
  db
    .query(table)
    .withIndex('by_family_child', (q) => q.eq('familyId', familyId))
    .collect();

async function loadRecords(db, familyId) {
  const [children, notices, pendings] = await Promise.all([
    rowsOf(db, 'children', familyId),
    rowsOf(db, 'notices', familyId),
    rowsOf(db, 'pendings', familyId),
  ]);
  const records = {};
  for (const child of children) {
    records[child.childKey] = {
      profile: { ...child.profile, stageOverride: child.stage, familyPriority: child.familyPriority },
      tasks: child.tasks,
      growthPlans: child.growthPlans,
      checklists: child.checklists,
      schoolNotices: { version: 1, documents: [], actions: [] },
    };
  }
  for (const row of notices) records[row.childKey]?.schoolNotices.documents.push(row.data);
  for (const row of pendings) records[row.childKey]?.schoolNotices.actions.push(row.data);
  return records;
}

export async function readFamily(db, userId, familyId) {
  const family = await requireFamily(db, userId, familyId);
  return { revision: toRevision(family.revision), records: await loadRecords(db, familyId) };
}

function sameJson(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && sameJson(a[k], b[k]));
}

async function replaceChildRows(db, table, familyId, childKey, idField, items) {
  const existing = await db
    .query(table)
    .withIndex('by_family_child', (q) => q.eq('familyId', familyId).eq('childKey', childKey))
    .collect();
  for (const row of existing) await db.delete(row._id);
  for (const data of items) await db.insert(table, { familyId, childKey, [idField]: data.id, data });
}

export async function writeFamily(db, userId, familyId, { baseRevision, operationId, records }, now = Date.now()) {
  const family = await requireFamily(db, userId, familyId);
  if (typeof operationId !== 'string' || !operationPattern.test(operationId))
    throw new FamilyAccessError('Identificador de cambio ilegible.');
  const base = fromRevision(baseRevision);

  // Reintento: se responde con el acuse original aunque la familia haya avanzado.
  const previous = await db
    .query('operations')
    .withIndex('by_family_operation', (q) => q.eq('familyId', familyId).eq('operationId', operationId))
    .unique();
  if (previous) {
    if (previous.baseRevision !== base || !sameJson(previous.records, records))
      throw new FamilyAccessError('El identificador de cambio ya se usó con otros datos.');
    return { revision: toRevision(previous.revision), records: previous.records };
  }

  if (base !== family.revision) return { conflict: true };
  if (JSON.stringify(records ?? null).length > RECORDS_LIMIT)
    throw new FamilyAccessError('La familia es demasiado grande para guardarse.');
  try {
    validateFamilyRecords(records);
  } catch {
    throw new FamilyAccessError('Los perfiles de la familia no son válidos.');
  }

  const children = await rowsOf(db, 'children', familyId);
  for (const child of children) {
    if (Object.hasOwn(records, child.childKey)) continue;
    await replaceChildRows(db, 'notices', familyId, child.childKey, 'noticeId', []);
    await replaceChildRows(db, 'pendings', familyId, child.childKey, 'pendingId', []);
    await db.delete(child._id);
  }
  const byKey = new Map(children.map((child) => [child.childKey, child]));
  for (const [childKey, record] of Object.entries(records)) {
    const { stageOverride, familyPriority, ...profile } = record.profile;
    const fields = {
      profile,
      stage: stageOverride,
      familyPriority,
      tasks: record.tasks,
      growthPlans: record.growthPlans,
      checklists: record.checklists,
    };
    const current = byKey.get(childKey);
    if (current) await db.patch(current._id, fields);
    else await db.insert('children', { familyId, childKey, ...fields });
    await replaceChildRows(db, 'notices', familyId, childKey, 'noticeId', record.schoolNotices.documents);
    await replaceChildRows(db, 'pendings', familyId, childKey, 'pendingId', record.schoolNotices.actions);
  }

  const revision = family.revision + 1;
  await db.patch(familyId, { revision, updatedAt: now });
  await db.insert('operations', { familyId, operationId, baseRevision: base, revision, records, createdAt: now });
  return { revision: toRevision(revision), records };
}
