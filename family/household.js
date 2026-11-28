import {STAGES,FAMILY_PRIORITIES} from '../growth.js';
import { createInitialState } from '../planner.js';
import { DAYS, GARDENS, ZONES } from '../demo-data.js';

export const FAMILY_KEY = 'mom2-family-v2';
export const LEGACY_KEY = 'mom2-demo-v1';
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(id);
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function readMember(raw, id) {
  const defaults = createInitialState();
  const data = raw?.profile || {};
  const profile = { ...defaults.profile, stageOverride:STAGES.some(stage=>stage.id===data.stageOverride) ? data.stageOverride : '' };
  profile.familyPriority = FAMILY_PRIORITIES.some(p => p.id === data.familyPriority) ? data.familyPriority : '';
  if (typeof data.childName === 'string' && data.childName.trim()) profile.childName = data.childName.trim().slice(0,60);
  if (/^\d{4}-\d{2}-\d{2}$/.test(data.birthDate)) profile.birthDate = data.birthDate;
  for (const key of ['homeZone', 'workZone']) if (ZONES.includes(data[key])) profile[key] = data[key];
  if (typeof data.usesIMSS === 'boolean') profile.usesIMSS = data.usesIMSS;
  for (const {key} of DAYS) if (time.test(data.schedule?.[key])) profile.schedule[key] = data.schedule[key];
  return { ...defaults, id, profile,
    growth: raw?.growth && typeof raw.growth === 'object' && !Array.isArray(raw.growth) ? raw.growth : {}, growthPlans:Object.fromEntries(
    ['aprendizaje','autonomia'].filter(key=>typeof raw?.growthPlans?.[key]==='string').map(key=>[key,raw.growthPlans[key].slice(0,180)])) ,
    tasks: Object.fromEntries(Object.entries(raw?.tasks || {}).filter(([key, value]) =>
      ['imss-alta','imss-solicitud'].includes(key) && ['done','snoozed'].includes(value))),
    savedGardenId: GARDENS.some(g => g.id === raw?.savedGardenId) ? raw.savedGardenId : null,
    conversation: ['home','work','route','paperwork','school'].includes(raw?.conversation) ? raw.conversation : null,
    openQuestion: typeof raw?.openQuestion === 'string' ? raw.openQuestion.slice(0,1200) : '',
    lastDay: DAYS.some(day => day.key === raw?.lastDay) ? raw.lastDay : 'lun',
    notify: raw?.notify === true, muted: raw?.muted === true,
    snoozes: Object.fromEntries(Object.entries(raw?.snoozes || {}).filter(([k,v]) => k.length < 250 && Number.isSafeInteger(v))),
    sent: Array.isArray(raw?.sent) ? raw.sent.filter(s => typeof s === 'string').slice(-200) : [],
  };
}

export function loadFamily(storage) {
  let members = [];
  let active;
  try {
    const raw = JSON.parse(storage.getItem(FAMILY_KEY));
    if (raw?.version === 2 && Array.isArray(raw.members)) {
      const ids = new Set();
      for (const item of raw.members) {
        if (!validId(item?.id) || ids.has(item.id)) continue;
        ids.add(item.id);
        members.push(readMember(item, item.id));
      }
      active = raw.active;
    }
    if (!members.length) members = [readMember(JSON.parse(storage.getItem(LEGACY_KEY)), 'first')];
  } catch { /* El perfil de ejemplo permite iniciar si el navegador niega almacenamiento. */ }
  if (!members.length) members = [readMember(null, 'first')];
  return { version: 2, active: members.some(m => m.id === active) ? active : members[0].id, members };
}

export function newMember(id, name, birthDate, householdProfile) {
  const member = readMember({ profile: { ...householdProfile, childName: name, birthDate, stageOverride:'', usesIMSS: true } }, id);
  return member;
}

export function saveFamily(storage, family) {
  storage.setItem(FAMILY_KEY, JSON.stringify(family));
  storage.removeItem(LEGACY_KEY);
}
