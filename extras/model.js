import {ageInMonths} from '../planner.js';

const stages = [
  {max: 3, range: 'Nacimiento a 3 meses', picture: 'mirada', alt: 'Dos caras que se miran.',
    games: [
      ['Sigue mi mirada', 'Quizá sus ojos sigan tu rostro unos instantes.', 'Acerca tu cara y muévete despacio de lado a lado. Haz una pausa para que pueda buscarte.'],
      ['Una voz conocida', 'Tal vez se quede quieto un momento al oírte.', 'Dile algo en voz suave, espera un momento y responde a su gesto.'],
    ]},
  {max: 6, range: '3 a 6 meses', picture: 'pelota', alt: 'Una pelota de colores que asoma de una caja.',
    games: [
      ['Cerca de tu mano', 'Quizá estire los dedos al ver un objeto de color.', 'Ofrécele un juguete grande y ligero. Dale tiempo para mirarlo, tocarlo y soltarlo.'],
      ['Sonidos por turnos', 'Tal vez repita un sonido o una expresión.', 'Imita uno de sus sonidos, haz una pausa y escucha su respuesta.'],
    ]},
  {max: 9, range: '6 a 9 meses', picture: 'taza', alt: 'Una cuchara junto a un tazón.',
    games: [
      ['La orquesta de la cocina', 'Quizá explore un sonido y luego trate de repetirlo.', 'Siéntense juntos y ofrécele un tazón irrompible y una cuchara grande. Sigan el ritmo que descubra.'],
      ['Toma y dame', 'Podría ofrecerte un objeto y esperar a que vuelva.', 'Pásale una taza ligera. Espera y extiende la mano para invitarle a devolvértela.'],
    ]},
  {max: 12, range: '9 a 12 meses', picture: 'pelota', alt: 'Una pelota que asoma de una caja.',
    games: [
      ['¿Dónde quedó?', 'Quizá busque un objeto cuando deja de verlo.', 'Esconde a la vista un juguete grande en una caja abierta y deja que lo descubra.'],
      ['Hola con la mano', 'Podría responder con una mirada, un gesto o una sonrisa.', 'Saluda con la mano desde cerca. Dale tiempo para jugar a contestarte.'],
    ]},
  {max: 24, range: '1 a 2 años', picture: 'torre', alt: 'Una torre de tres bloques.',
    games: [
      ['Una torre pequeña', 'Podría disfrutar al apilar objetos y después derribarlos.', 'Ofrécele dos o tres piezas grandes. Construyan y desarmen juntos.'],
      ['Dentro y fuera', 'Quizá quiera llenar y vaciar el mismo recipiente varias veces.', 'Pon una caja al alcance y algunas piezas grandes. Nombra lo que haga con ellas.'],
    ]},
  {max: Infinity, range: 'Desde los 2 años', picture: 'libro', alt: 'Un libro abierto para compartir.',
    games: [
      ['Una historia entre dos', 'Quizá señale una imagen o invente lo que pasará después.', 'Abran un libro con dibujos. Elijan una página y cuenten juntos qué ocurre.'],
      ['Los colores de casa', 'Tal vez agrupe objetos que se parecen.', 'Elijan unos objetos grandes y seguros. Pregúntale cuáles pondría juntos y escucha su idea.'],
    ]},
];

export function gameFor(birthDate, index = 0, referenceDate) {
  const age = ageInMonths(birthDate, referenceDate);
  if (age === null) return null;
  const stage = stages.find(item => age < item.max);
  const [title, observation, play] = stage.games[Math.abs(index) % stage.games.length];
  return {...stage, title, observation, play};
}

function minutes(time) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [h,m] = time.split(':').map(Number);
  return h * 60 + m;
}
function clock(value) {
  const normalized = ((value % 1440) + 1440) % 1440;
  return [Math.floor(normalized / 60), normalized % 60].map(n => String(n).padStart(2, '0')).join(':');
}
function boundedInt(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}
export function outingPlan({arrival, prep, travel, margin}) {
  const target = minutes(arrival);
  if (target === null || ![prep, travel, margin].every(n => boundedInt(n,0,240))) return null;
  const depart = target - travel - margin;
  const start = depart - prep;
  return {start: clock(start), startPrevious: start < 0, depart: clock(depart), departPrevious: depart < 0, expected: clock(target - margin)};
}
export function actualOuting({start, depart, arrived, expected}) {
  const marks = [start, depart, arrived, expected].map(minutes);
  if (marks.some(m => m === null)) return null;
  const [s,d,a,e] = marks;
  const prep = (d - s + 1440) % 1440;
  const travel = (a - d + 1440) % 1440;
  if (prep > 240 || travel > 240) return null;
  const difference = ((a - e + 2160) % 1440) - 720;
  return {prep, travel, difference};
}
export function recentEstimate(history, fallback) {
  const sample = history.slice(-3);
  if (!sample.length) return fallback;
  const mean = key => Math.round(sample.reduce((sum,s) => sum + s[key],0) / sample.length);
  return {prep: mean('prep'), travel: mean('travel')};
}

export function availableMoments(items, minutesAvailable) {
  if (!boundedInt(minutesAvailable,1,1440)) return [];
  return items.filter(i => Number.isInteger(i.minutes) && i.minutes <= minutesAvailable)
    .sort((left,right) => right.minutes - left.minutes);
}

const timeWords = {un:1, una:1, uno:1, dos:2, tres:3, cuatro:4, cinco:5, seis:6, siete:7, ocho:8, nueve:9, diez:10, quince:15, veinte:20, treinta:30, cuarenta:40, sesenta:60};
export function momentQuery(text) {
  if (typeof text !== 'string') return null;
  const match = text.toLowerCase().match(/\b(?:tengo|dispongo de|me quedan)\s+(\d{1,3}|[a-z]+)\s+minutos?\b/);
  if (!match) return null;
  const value = Number(match[1]) || timeWords[match[1]];
  return boundedInt(value,1,999) ? value : null;
}
