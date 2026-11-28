export const DEMO_DATE = '2026-11-28';
export const ZONES = ['Centro', 'San Felipe', 'Nombre de Dios'];
export const DAYS = [
  { key: 'lun', label: 'Lunes' },
  { key: 'mar', label: 'Martes' },
  { key: 'mie', label: 'Miércoles' },
  { key: 'jue', label: 'Jueves' },
  { key: 'vie', label: 'Viernes' },
];

const sourceLabel = 'Escenario ficticio de Chihuahua · 28 nov 2026';
const capacitySource = 'Registro de cupo ficticio de la sede';

export const GARDENS = [
  {
    id: 'luz-de-luna',
    name: 'Luz de Luna',
    area: 'San Felipe',
    opensAt: '06:25',
    closesAt: '17:00',
    ageMinMonths: 3,
    ageMaxMonths: 47,
    dropOffMinutes: 5,
    minutesFromHome: { Centro: 16, 'San Felipe': 6, 'Nombre de Dios': 24 },
    minutesToWork: { Centro: 17, 'San Felipe': 15, 'Nombre de Dios': 23 },
    capacity: { status: 'published', count: 2, asOf: DEMO_DATE, sourceLabel: capacitySource },
    sourceLabel,
  },
  {
    id: 'patio-del-sol',
    name: 'Patio del Sol',
    area: 'Centro',
    opensAt: '07:00',
    closesAt: '18:00',
    ageMinMonths: 2,
    ageMaxMonths: 47,
    dropOffMinutes: 5,
    minutesFromHome: { Centro: 5, 'San Felipe': 15, 'Nombre de Dios': 20 },
    minutesToWork: { Centro: 7, 'San Felipe': 12, 'Nombre de Dios': 20 },
    capacity: { status: 'published', count: 1, asOf: DEMO_DATE, sourceLabel: capacitySource },
    sourceLabel,
  },
  {
    id: 'casa-nube',
    name: 'Casa Nube',
    area: 'Nombre de Dios',
    opensAt: '06:35',
    closesAt: '16:30',
    ageMinMonths: 6,
    ageMaxMonths: 35,
    dropOffMinutes: 5,
    minutesFromHome: { Centro: 19, 'San Felipe': 22, 'Nombre de Dios': 5 },
    minutesToWork: { Centro: 18, 'San Felipe': 17, 'Nombre de Dios': 7 },
    capacity: { status: 'unknown', asOf: DEMO_DATE, sourceLabel: capacitySource },
    sourceLabel,
  },
];
