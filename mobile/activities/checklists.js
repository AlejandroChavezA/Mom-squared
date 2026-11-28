export const stageLevel = (id) => {
  if (id === 'adolescencia') return 'adolescencia';
  if (id === 'secundaria' || id === 'primaria') return id;
  return 'preescolar';
};
const schoolPrep = {
  preescolar: [
    'Comparar dos preescolares por turno y trayecto',
    'Preguntar a la escuela por edades de ingreso y documentos',
    'Practicar juntos la despedida y el camino de entrada',
  ],
  primaria: [
    'Revisar el cambio de preescolar a primaria con su plantel',
    'Comparar el turno con nuestro horario de recogida',
    'Preparar juntos la mochila del primer día',
  ],
  secundaria: [
    'Preguntar en la primaria por el paso a secundaria',
    'Revisar el trayecto y acordar un punto de encuentro',
    'Organizar juntos las materias y los materiales de la semana',
  ],
  adolescencia: [
    'Conversar sobre qué le interesa estudiar después',
    'Comparar planteles, planes de estudio y traslados',
    'Anotar el contacto y las fechas que confirme cada plantel',
  ],
};
const learning = {
  preescolar: [
    'Elegir un cuento para leer por turnos',
    'Clasificar objetos de casa por una característica',
  ],
  primaria: ['Elegir una pregunta que quiera investigar', 'Contar con sus palabras lo que descubrió'],
  secundaria: [
    'Elegir un tema que le despierte curiosidad',
    'Comparar dos fuentes y explicar su diferencia',
  ],
  adolescencia: ['Elegir un proyecto propio para este mes', 'Decidir qué necesita para dar el primer paso'],
};
const independent = {
  preescolar: [
    'Elegir juntos qué llevar a la escuela',
    'Practicar cómo pedir ayuda a un adulto de confianza',
  ],
  primaria: ['Preparar la mochila con su propia lista', 'Elegir algo que quiera organizar por su cuenta'],
  secundaria: [
    'Anotar fechas de entrega en su propio calendario',
    'Acordar cómo avisará si hay un cambio de salida',
  ],
  adolescencia: [
    'Hablar de qué decisiones quiere tomar por su cuenta',
    'Acordar a quién acudir si necesita apoyo',
  ],
};
export function checklistFor(action, stageId) {
  const current = stageLevel(stageId);
  const next = {
    preescolar: 'primaria',
    primaria: 'secundaria',
    secundaria: 'adolescencia',
    adolescencia: 'adolescencia',
  };
  const level =
    action === 'preescolar' ? 'preescolar' : action === 'escuela' ? next[stageId] || 'preescolar' : current;
  const set = action === 'aprendizaje' ? learning : action === 'autonomia' ? independent : schoolPrep;
  const name = {
    preescolar: 'la entrada al preescolar',
    primaria: 'el paso a primaria',
    secundaria: 'el paso a secundaria',
    adolescencia: 'el siguiente nivel escolar',
  };
  const title =
    action === 'aprendizaje'
      ? 'Un plan para aprender'
      : action === 'autonomia'
        ? 'Acuerdos de autonomía'
        : 'Preparar ' + name[level];
  const key = (action === 'preescolar' ? 'escuela' : action) + '-' + level;
  return {
    key,
    title,
    level,
    initial: set[level].map((text, i) => ({ id: 'paso-' + i, text, done: false })),
  };
}
let sequence = 0;
export function localId() {
  sequence = (sequence + 1) % 100000;
  return (
    Date.now().toString(36) + '-' + sequence.toString(36) + '-' + Math.random().toString(36).slice(2, 8)
  );
}
