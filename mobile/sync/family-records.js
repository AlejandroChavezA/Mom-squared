import { DAYS, ZONES } from '../../demo-data.js';
import { newMember } from '../../family/household.js';
import { FAMILY_PRIORITIES, STAGES } from '../../growth.js';
import { TASKS } from '../../planner.js';
import { emptyNotices, validDay } from '../../school/notices.js';

const schoolPrefix = 'mom2-school-v1:';
const extraKey = 'mom2-extras-v1';
const days = DAYS.map(day => day.key);
const profileFields = ['childName', 'birthDate', 'homeZone', 'workZone', 'usesIMSS', 'stageOverride', 'familyPriority'];
const actionFields = ['id', 'childId', 'documentId', 'date', 'kind', 'instruction', 'gate', 'confirmedAt'];
const docFields = ['id', 'childId', 'actionId', 'original', 'source', 'receivedOn'];
const observationFields = ['evidence', 'instruction', 'date', 'kind', 'gate'];

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const id = value => typeof value === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(value) &&
  !Object.hasOwn(Object.prototype, value) && value !== 'prototype';
const schoolKind = value => value === 'salida' || value === 'encargo';
const allowedKeys = (value, keys) => object(value) && Object.keys(value).every(key => keys.includes(key));
const pick = (source, keys) => Object.fromEntries(keys.map(key => [key, source[key]]));
const uniqueIds = rows => new Set(rows.map(row => row.id)).size === rows.length;

function validNotices(notices, childId) {
  if (!object(notices) || notices.version !== 1 ||
    !Array.isArray(notices.documents) || !Array.isArray(notices.actions)) return false;
  const { documents, actions } = notices;
  if (!actions.every(a => object(a) && id(a.id) && a.childId === childId && id(a.documentId) &&
    validDay(a.date) && schoolKind(a.kind) && text(a.instruction) && typeof a.gate === 'string' &&
    text(a.confirmedAt))) return false;
  if (!documents.every(d => object(d) && id(d.id) && d.childId === childId && id(d.actionId) &&
    validDay(d.receivedOn) && text(d.source) && text(d.original) &&
    d.confirmation?.childId === childId && text(d.confirmation.at) &&
    text(d.observation?.evidence) && d.original.includes(d.observation.evidence) &&
    validDay(d.observation.date) && schoolKind(d.observation.kind) &&
    text(d.observation.instruction) && typeof d.observation.gate === 'string')) return false;
  const latest = new Map(documents.map(doc => [doc.id, doc.actionId]));
  const actionIds = new Set(actions.map(action => action.id));
  return uniqueIds(actions) && uniqueIds(documents) &&
    actions.every(action => latest.get(action.documentId) === action.id) &&
    documents.every(doc => actionIds.has(doc.actionId));
}

function validRecord(record, childId) {
  if (!id(childId) || !object(record) || !object(record.profile)) return false;
  const { profile, tasks, growthPlans, checklists, schoolNotices } = record;
  return text(profile.childName) && profile.childName.length <= 60 && validDay(profile.birthDate) &&
    ZONES.includes(profile.homeZone) && ZONES.includes(profile.workZone) &&
    typeof profile.usesIMSS === 'boolean' &&
    (profile.stageOverride === '' || STAGES.some(stage => stage.id === profile.stageOverride)) &&
    (profile.familyPriority === '' || FAMILY_PRIORITIES.some(p => p.id === profile.familyPriority)) &&
    allowedKeys(profile.schedule, days) && days.every(day => typeof profile.schedule[day] === 'string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(profile.schedule[day])) &&
    allowedKeys(tasks, TASKS.map(task => task.id)) &&
    Object.values(tasks).every(status => status === 'done' || status === 'snoozed') &&
    allowedKeys(growthPlans, ['aprendizaje', 'autonomia']) &&
    Object.values(growthPlans).every(value => typeof value === 'string' && value.length <= 180) &&
    object(checklists) && Object.entries(checklists).every(([key, items]) =>
      /^(escuela|aprendizaje|autonomia)-(preescolar|primaria|secundaria|adolescencia)$/.test(key) &&
      Array.isArray(items) && items.every(item => object(item) && id(item.id) && text(item.text) && typeof item.done === 'boolean') &&
      uniqueIds(items)) &&
    validNotices(schoolNotices, childId);
}

function wireFields(record) {
  const { schoolNotices, checklists } = record;
  return allowedKeys(record, ['profile', 'tasks', 'growthPlans', 'checklists', 'schoolNotices']) &&
    allowedKeys(record.profile, [...profileFields, 'schedule']) &&
    allowedKeys(schoolNotices, ['version', 'documents', 'actions']) &&
    schoolNotices.actions.every(action => allowedKeys(action, actionFields)) &&
    schoolNotices.documents.every(doc => allowedKeys(doc, [...docFields, 'observation', 'confirmation']) &&
      allowedKeys(doc.observation, observationFields) && allowedKeys(doc.confirmation, ['at', 'childId'])) &&
    Object.values(checklists).every(items => items.every(item => allowedKeys(item, ['id', 'text', 'done'])));
}

export function validateFamilyRecords(records) {
  if (!object(records) || !Object.entries(records).every(([key, record]) => validRecord(record, key) && wireFields(record)))
    throw new Error('La copia familiar contiene un perfil o aviso que no se puede leer.');
}

function copyNotices(notices, childId) {
  // The fingerprint duplicates two passages of the original. reviewNotice can reconstruct it.
  return {
    version: 1,
    documents: notices.documents.map(doc => ({
      ...pick(doc, docFields), childId,
      observation: pick(doc.observation, observationFields),
      confirmation: { at: doc.confirmation.at, childId },
    })),
    actions: notices.actions.map(action => ({ ...pick(action, actionFields), childId })),
  };
}

function copyRecord(record, childId) {
  return {
    profile: { ...pick(record.profile, profileFields), schedule: pick(record.profile.schedule, days) },
    tasks: { ...record.tasks },
    growthPlans: { ...record.growthPlans },
    checklists: Object.fromEntries(Object.entries(record.checklists).map(([key, items]) =>
      [key, items.map(item => pick(item, ['id', 'text', 'done']))])),
    schoolNotices: copyNotices(record.schoolNotices, childId),
  };
}

export function toFamilyRecords(store) {
  const { members } = store.family;
  if (!uniqueIds(members)) throw new Error('Dos perfiles tienen el mismo identificador.');
  return Object.fromEntries(members.map(member => {
    const record = {
      profile: { ...member.profile, stageOverride: member.profile.stageOverride || '', familyPriority: member.profile.familyPriority || '' },
      tasks: member.tasks ?? {}, growthPlans: member.growthPlans ?? {},
      checklists: member.growth?.checklists ?? {},
      schoolNotices: member.growth?.schoolNotices ?? emptyNotices(),
    };
    if (!validRecord(record, member.id)) throw new Error('Revisa el perfil y sus avisos antes de incorporarlo.');
    return [member.id, copyRecord(record, member.id)];
  }));
}

export function importGuestRecords(store, makeId) {
  const records = toFamilyRecords(store);
  if (!Object.hasOwn(records, 'first')) return records;
  const newId = makeId();
  if (!id(newId) || Object.hasOwn(records, newId)) throw new Error('Identificador de importación inválido.');
  return Object.fromEntries(Object.entries(records).map(([key, record]) =>
    key === 'first' ? [newId, { ...record, schoolNotices: copyNotices(record.schoolNotices, newId) }] : [key, record]
  ));
}

export function applyFamilyRecords(store, records) {
  validateFamilyRecords(records);
  const local = new Map(store.family.members.map(member => [member.id, member]));
  const members = Object.entries(records).map(([childId, record]) => {
    const { profile, tasks, growthPlans, checklists, schoolNotices } = copyRecord(record, childId);
    const previous = local.get(childId) || newMember(childId, profile.childName, profile.birthDate, profile);
    return {
      ...previous, profile: { ...previous.profile, ...profile }, tasks, growthPlans,
      growth: { ...previous.growth, checklists, schoolNotices },
    };
  });
  const active = Object.hasOwn(records, store.family.active) ? store.family.active : (members[0]?.id ?? null);

  // Embedded tools receive current notices from the members in toolSnapshot.
  const shared = Object.fromEntries(Object.entries(store.shared).filter(([key]) => !key.startsWith(schoolPrefix)));
  if (shared[extraKey]) {
    const extras = JSON.parse(shared[extraKey]);
    if (extras.children) extras.children = Object.fromEntries(Object.entries(extras.children).filter(([key]) => Object.hasOwn(records, key)));
    if (extras.links) extras.links = extras.links.filter(link => Object.hasOwn(records, link.childId));
    shared[extraKey] = JSON.stringify(extras);
  }
  return { ...store, family: { ...store.family, active, members }, shared };
}
