// These ranges organize suggestions. A family can select its actual stage at any time.
const action = (id, title, detail) => ({ id, title, detail });
const care = action(
  'guarderias',
  'Comparar guarderías',
  'Revisa qué sede te deja llegar a tiempo y qué cupos faltan por confirmar.'
);
const paperwork = action(
  'tramites',
  'Preparar el siguiente trámite',
  'Consulta el requisito original y marca lo que tu familia ya resolvió.'
);
const notices = action(
  'escuela',
  'Revisar un aviso escolar',
  'Guarda la instrucción de la escuela junto con su fecha y el mensaje de origen.'
);
const handoff = action(
  'relevo',
  'Acordar la recogida',
  'Prepara un relevo con la persona que recoge, la puerta vigente y los encargos confirmados.'
);
const route = action(
  'salida',
  'Calcular a qué hora salir',
  'Separa los minutos de preparación de los del trayecto para llegar a tiempo.'
);
const enrollment = action(
  'preescolar',
  'Explorar escuelas y preinscripción',
  'Consulta los planteles, turnos y la convocatoria de Chihuahua para el ciclo que te interesa.'
);
const game = action(
  'juego',
  'Elegir un juego para hoy',
  'Prueben una actividad breve y guarda algo que disfrutaron juntos.'
);
const learning = action(
  'aprendizaje',
  'Elegir un proyecto en familia',
  'Partan de un interés propio y acuerden un paso pequeño para explorar esta semana.'
);
const independence = action(
  'autonomia',
  'Acordar una tarea propia',
  'Elijan qué puede organizar por su cuenta y qué apoyo quiere pedir.'
);
const family = action(
  'familia',
  'Abrir el plan familiar',
  'Revisa los acuerdos y pendientes que guardaste para este perfil.'
);

export const FAMILY_PRIORITIES = [
  {
    id: 'tiempo',
    label: 'Organizar mis tiempos',
    order: ['guarderias', 'salida', 'relevo', 'autonomia', 'escuela'],
  },
  {
    id: 'apoyo',
    label: 'Coordinar quién me ayuda',
    order: ['relevo', 'familia', 'escuela', 'guarderias', 'preescolar'],
  },
  { id: 'aprender', label: 'Acompañar su aprendizaje', order: ['juego', 'aprendizaje', 'autonomia'] },
];

export const STAGES = [
  {
    id: 'bebe',
    title: 'Primer año',
    minMonths: 0,
    ageBand: '0 a 11 meses',
    summary: 'Organiza el cuidado diario, los documentos y los pequeños descubrimientos de tu bebé.',
    actions: [care, paperwork, game],
    next: {
      title: 'Primeras rutinas',
      detail:
        'Al crecer, puedes guardar juegos favoritos y comparar los horarios de cuidado que les sirven.',
    },
  },
  {
    id: 'primera-infancia',
    title: 'Primera infancia',
    minMonths: 12,
    ageBand: '1 a 2 años y medio',
    summary: 'Encuentra opciones de cuidado y elige juegos para acompañar lo que le interesa.',
    actions: [care, game, handoff],
    next: {
      title: 'Preparar la entrada al kínder',
      detail: 'Cuando sea momento, empiecen a preguntar por turnos y recorridos hacia el preescolar.',
    },
  },
  {
    id: 'transicion-kinder',
    title: 'Transición al kínder',
    minMonths: 30,
    ageBand: '2 años y medio a 3 años',
    summary:
      'Planea el paso de casa o guardería al preescolar con opciones de turno y un recorrido que funcione.',
    actions: [enrollment, route, game],
    next: {
      title: 'Primeros días en preescolar',
      detail: 'Acuérdense de quién recoge y dónde encontrar las instrucciones que envía la escuela.',
    },
  },
  {
    id: 'preescolar',
    title: 'Preescolar',
    minMonths: 36,
    ageBand: '3 a 5 años',
    summary: 'Ten a la mano los avisos del kínder, la puerta de salida y los juegos que quieren repetir.',
    actions: [notices, handoff, game],
    next: {
      title: 'Preparar el paso a primaria',
      detail:
        'Exploren los turnos de los planteles y consulten la convocatoria del ciclo que les corresponde.',
    },
  },
  {
    id: 'primaria',
    title: 'Primaria',
    minMonths: 72,
    ageBand: '6 a 11 años',
    summary:
      'Organiza los avisos de la primaria, los materiales y los proyectos que le da curiosidad probar.',
    actions: [notices, learning, route],
    next: {
      title: 'El paso a secundaria',
      detail: 'Conversen sobre materias, trayectos y las responsabilidades que le gustaría asumir.',
    },
  },
  {
    id: 'secundaria',
    title: 'Secundaria',
    minMonths: 144,
    ageBand: '12 a 14 años',
    summary:
      'Acompaña su semana entre materias, actividades y responsabilidades que empieza a organizar por su cuenta.',
    actions: [independence, notices, learning],
    next: {
      title: 'La siguiente decisión escolar',
      detail:
        'Exploren juntos las opciones posteriores a secundaria y las fechas que publique cada plantel.',
    },
  },
  {
    id: 'adolescencia',
    title: 'Adolescencia y próximos pasos',
    minMonths: 180,
    ageBand: 'Desde 15 años',
    summary:
      'Acuerden qué quiere llevar por su cuenta y qué apoyo le gustaría tener para estudiar o hacer nuevos planes.',
    actions: [independence, learning, family],
    next: null,
  },
];

const unspecified = {
  id: 'por-definir',
  title: 'Etapa por elegir',
  minMonths: null,
  ageBand: 'Sin edad confirmada',
  summary: 'Completa la fecha de nacimiento o elige la etapa que vive tu familia.',
  actions: [family],
  next: null,
};

export function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
}

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = new Date(value + 'T12:00:00Z');
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === value;
}

export function stageForChild(profile = {}, referenceDate = dateKey()) {
  const date = referenceDate instanceof Date ? dateKey(referenceDate) : referenceDate;
  const birthDate = profile?.birthDate;
  let ageMonths = null;
  if (validDate(birthDate) && validDate(date) && birthDate <= date) {
    const [year, month, day] = date.split('-').map(Number);
    const [birthYear, birthMonth, birthDay] = birthDate.split('-').map(Number);
    ageMonths = (year - birthYear) * 12 + month - birthMonth - (day < birthDay ? 1 : 0);
  }
  const chosen = STAGES.find((stage) => stage.id === profile?.stageOverride);
  const byAge =
    ageMonths === null
      ? null
      : STAGES.reduce((current, stage) => (ageMonths >= stage.minMonths ? stage : current), null);
  const stage = chosen || byAge || unspecified;
  // A family's chosen stage controls activities. The example daycares stop serving at 48 months.
  const actions =
    ageMonths !== null && ageMonths >= 48 && stage.actions.includes(care)
      ? [family, ...stage.actions.filter((item) => item.id !== 'guarderias' && item.id !== 'tramites')]
      : stage.actions;
  const priority = FAMILY_PRIORITIES.find((p) => p.id === profile?.familyPriority);
  const first = priority?.order.map((id) => actions.find((item) => item.id === id)).find(Boolean);
  const ordered = first ? [first, ...actions.filter((item) => item !== first)] : actions;
  return {
    ...stage,
    actions: ordered,
    ageMonths,
    source: chosen ? 'familia' : byAge ? 'edad' : 'sin-fecha',
  };
}
