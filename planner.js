import { DAYS, DEMO_DATE, GARDENS } from './demo-data.js';
import { dateKey, validDate } from './growth.js';

export function createInitialState() {
  return {
    schemaVersion: 1,
    profile: {
      childName: 'Leo',
      birthDate: '2026-05-28',
      homeZone: 'Centro',
      workZone: 'San Felipe',
      usesIMSS: true,
      schedule: Object.fromEntries(DAYS.map(({ key }) => [key, '07:00'])),
    },
    savedGardenId: null,
    gardenReplies: {},
    tasks: {},
  };
}

function toMinutes(time) {
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function fromMinutes(minutes) {
  if (minutes < 0 || minutes >= 24 * 60) return null;
  return [Math.floor(minutes / 60), minutes % 60].map(value => String(value).padStart(2, '0')).join(':');
}

export function ageInMonths(birthDate, referenceDate = DEMO_DATE) {
  if (typeof birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const birth = new Date(birthDate + 'T00:00:00Z');
  if (!Number.isFinite(birth.getTime()) || birth.toISOString().slice(0, 10) !== birthDate) return null;
  if (birthDate > referenceDate) return null;
  const [year, month, day] = referenceDate.split('-').map(Number);
  const completedMonths = (year - birth.getUTCFullYear()) * 12 + month - birth.getUTCMonth() - 1;
  return completedMonths - (day < birth.getUTCDate() ? 1 : 0);
}

export function capacityLabel(garden) {
  const capacity = garden?.capacity;
  if (capacity?.status !== 'published' || !Number.isInteger(capacity.count)) return 'Cupo por confirmar';
  const count = capacity.count;
  return count === 1 ? '1 lugar publicado · ejemplo' : `${count} lugares publicados · ejemplo`;
}

export const GARDEN_REPLIES = {
  pending: 'Sin respuesta registrada',
  waitlisted: 'En lista de espera',
  confirmed: 'Plaza confirmada',
};

export function readGardenReplies(raw) {
  const replies = {};
  for (const { id } of GARDENS) {
    const reply = raw?.[id];
    if (reply && ['waitlisted', 'confirmed'].includes(reply.status) && validDate(reply.recordedOn)) {
      replies[id] = { status: reply.status, recordedOn: reply.recordedOn };
    }
  }
  return replies;
}

export function recordGardenReply(member, gardenId, status, recordedOn = dateKey()) {
  if (!GARDENS.some(g => g.id === gardenId) || !Object.hasOwn(GARDEN_REPLIES, status) || !validDate(recordedOn)) return member;
  const replies = { ...member.gardenReplies };
  if ((replies[gardenId]?.status || 'pending') === status) return member;
  if (status === 'pending') delete replies[gardenId];
  else replies[gardenId] = { status, recordedOn };
  return { ...member, gardenReplies: replies };
}

export function gardenReplyLabel(member, gardenId) {
  const reply = member.gardenReplies?.[gardenId];
  if (!reply) return GARDEN_REPLIES.pending;
  const day = new Date(reply.recordedOn + 'T12:00:00Z').toLocaleDateString('es-MX', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
  return GARDEN_REPLIES[reply.status] + ' · Anotado por la familia el ' + day;
}

export function evaluateGarden(garden, profile, day, referenceDate = DEMO_DATE) {
  const key = typeof day === 'string' ? day : day?.key;
  const workStart = profile?.schedule?.[key];
  const ageMonths = ageInMonths(profile?.birthDate, referenceDate);
  const travelToGarden = garden?.minutesFromHome?.[profile?.homeZone];
  const travelToWork = garden?.minutesToWork?.[profile?.workZone];
  const openingTime = garden?.opensAt ?? null;
  const closingTime = garden?.closesAt ?? null;
  const dropOffMinutes = garden?.dropOffMinutes;
  const result = {
    status: 'unknown',
    reason: '',
    ageMonths,
    marginMinutes: null,
    arrivalTime: null,
    departureTime: null,
    travelToGarden: travelToGarden ?? null,
    travelToWork: travelToWork ?? null,
    dropOffMinutes: dropOffMinutes ?? null,
    openingTime,
    closingTime,
  };

  if (ageMonths === null) return { ...result, reason: 'Revisa la fecha de nacimiento para comparar la edad.' };
  if (!Number.isInteger(garden?.ageMinMonths) || !Number.isInteger(garden?.ageMaxMonths)) {
    return { ...result, reason: 'Falta confirmar el rango de edad de esta sede.' };
  }
  if (ageMonths < garden.ageMinMonths || ageMonths > garden.ageMaxMonths) {
    return { ...result, status: 'no-fit', reason: `Tiene ${ageMonths} meses. Esta sede recibe de ${garden.ageMinMonths} a ${garden.ageMaxMonths} meses en el ejemplo.` };
  }
  const start = toMinutes(workStart);
  const opening = toMinutes(openingTime);
  const closing = toMinutes(closingTime);
  if (!DAYS.some(item => item.key === key) || start === null) {
    return { ...result, reason: 'Indica tu hora de entrada para este día.' };
  }
  if (opening === null) return { ...result, reason: 'Falta confirmar la hora de apertura.' };
  if (closing === null) return { ...result, reason: 'Falta confirmar si sigue abierta cuando entras al trabajo.' };
  if (closing <= opening) return { ...result, reason: 'Hay que confirmar el horario de esta sede.' };
  if (start >= closing) {
    return { ...result, status: 'no-fit', reason: `La sede cierra a las ${closingTime}. Debe seguir abierta cuando entras al trabajo a las ${workStart}.` };
  }
  if (![travelToGarden, travelToWork, dropOffMinutes].every(value => Number.isInteger(value) && value >= 0)) {
    return { ...result, reason: 'Faltan tiempos de ejemplo para este recorrido.' };
  }

  // The profile has no earliest departure constraint. The home leg determines
  // when to leave to reach opening; it does not add travel time after opening.
  const earliestArrival = opening + dropOffMinutes + travelToWork;
  const marginMinutes = start - earliestArrival;
  const arrivalTime = fromMinutes(earliestArrival);
  const departureTime = fromMinutes(opening - travelToGarden);
  const fits = marginMinutes >= 0;
  let summary = 'Llegas justo a tu hora de entrada.';
  if (marginMinutes > 0) summary = `Tienes ${marginMinutes} min de margen.`;
  if (marginMinutes < 0) summary = `Llegarías ${Math.abs(marginMinutes)} min después de tu entrada.`;
  return {
    ...result,
    status: fits ? 'fit' : 'no-fit',
    reason: `Abre a las ${openingTime}. Con ${dropOffMinutes} min para dejarle y ${travelToWork} min al trabajo, llegas a las ${arrivalTime}. ${summary}`,
    marginMinutes,
    arrivalTime,
    departureTime,
  };
}

export const TASKS = [
  {
    id: 'imss-alta',
    title: 'Revisa el alta en el IMSS',
    detail: 'Si buscas guardería del IMSS, revisa el registro de tu hija o hijo como beneficiario en tu Unidad de Medicina Familiar. Marca este paso si ya completaste el alta.',
    sourceLabel: 'IMSS · Alta en Clínica o UMF',
    sourceUrl: 'https://www.imss.gob.mx/tramites/registro-umf',
  },
  {
    id: 'imss-solicitud',
    title: 'Prepara la solicitud de guardería',
    detail: 'Con el alta lista, consulta la ficha del IMSS. Ten a la mano tu NSS, tu CURP y la CURP de tu hija o hijo para preparar la solicitud.',
    sourceLabel: 'IMSS · Inscripción a guarderías',
    sourceUrl: 'https://www.imss.gob.mx/servicios/guarderias/inscripcion-guarderias',
  },
];

function taskSummary(title, detail) {
  return { id: null, title, detail, sourceLabel: null, sourceUrl: null };
}

export function nextAction(state) {
  if (state.profile?.usesIMSS === false) {
    return taskSummary('Tu plan de guarderías', 'Puedes comparar sedes y guardar la que te funcione.');
  }
  for (const task of TASKS) {
    const status = state.tasks?.[task.id];
    if (status === 'snoozed') {
      return taskSummary('Tienes un paso pospuesto', `Puedes retomar «${task.title}» cuando te convenga.`);
    }
    if (status !== 'done') return { ...task };
  }
  return taskSummary('Completaste los pasos de preparación', 'Puedes volver a consultar las sedes y revisar tus pasos guardados.');
}

export function transitionTask(state, actionId, status) {
  if (!TASKS.some(task => task.id === actionId) || !['pending', 'snoozed', 'done'].includes(status)) return state;
  if ((state.tasks?.[actionId] ?? 'pending') === status) return state;
  const tasks = { ...state.tasks };
  if (status === 'pending') delete tasks[actionId];
  else tasks[actionId] = status;
  return { ...state, tasks };
}
