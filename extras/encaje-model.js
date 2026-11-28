export const sampleJobs = [
  {id:'archivo',title:'Auxiliar de archivo',company:'Archivo Norte',
    schedule:{quote:'El turno es fijo de 09:00 a 13:00, de lunes a viernes.',start:'09:00',end:'13:00'},
    mode:{quote:'La jornada es presencial en el Centro.',value:'onsite'},
    pay:{quote:'El sueldo neto mensual fijo es de $10,000 MXN.',min:10000},
    commute:{quote:'En el trayecto ficticio de este ejercicio, la sede queda a 15 minutos de tu punto de partida.',minutes:15}},
  {id:'catalogo',title:'Asistente de catálogo',company:'Taller de Papel',
    schedule:{quote:'Trabajarás de lunes a viernes de 09:30 a 13:30.',start:'09:30',end:'13:30'},
    mode:{quote:'Todas las actividades se realizan desde casa.',value:'remote'},
    pay:{quote:'Ofrecemos $12,500 MXN netos al mes, sin parte variable.',min:12500},
    commute:{quote:'Todas las actividades se realizan desde casa.',minutes:0}},
  {id:'turnos',title:'Atención a clientes',company:'Servicios del Valle',
    schedule:{quote:'Ofrecemos horario flexible con disponibilidad obligatoria para turnos rotativos.',question:'¿Me pueden garantizar un turno fijo dentro de mi horario?'},
    mode:{quote:'Dos días a la semana se trabaja en oficina.',value:'hybrid'},
    pay:{quote:'El ingreso incluye comisiones; la base se informa en entrevista.',question:'¿De cuánto es el sueldo neto garantizado, sin comisiones?'},
    commute:{quote:'La oficina se asigna al entrar.',question:'¿En qué zona quedaría la oficina?'}},
];
export const defaultConditions = {start:'08:30',end:'14:30',minimum:9000,remote:false,maxCommute:30};
const toMinutes = time => {const [h,m] = time.split(':').map(Number); return h * 60 + m;};
export function matchJob(job, conditions) {
  const results = [];
  function add(label,state,reason,quote,question) {results.push({label,state,reason,quote,question});}
  const min = Number(conditions.minimum);
  const maxTravel = Number(conditions.maxCommute);
  if (conditions.start || conditions.end) {
    if (!job.schedule.start) add('Horario','unknown','Falta un turno concreto.',job.schedule.quote,job.schedule.question);
    else if (job.commute.minutes === undefined && (conditions.start || conditions.end)) add('Horario','unknown','Falta el trayecto para confirmar la jornada completa.',job.schedule.quote,job.commute.question);
    else {
      const outside = (conditions.start && toMinutes(job.schedule.start) - job.commute.minutes < toMinutes(conditions.start)) ||
        (conditions.end && toMinutes(job.schedule.end) + job.commute.minutes > toMinutes(conditions.end));
      add('Horario',outside?'conflict':'yes',outside?'La jornada con traslado rebasa tu disponibilidad.':'La jornada cabe en tu horario, incluido el trayecto.',job.schedule.quote);
    }
  }
  if (conditions.remote) {
    const ok = job.mode.value === 'remote';
    add('Lugar',ok?'yes':'conflict',ok?'Puedes trabajar desde casa.':'La oferta requiere acudir a una sede.',job.mode.quote);
  }
  if (conditions.minimum !== '' && min > 0) {
    if (job.pay.min === undefined) add('Ingreso','unknown','Falta el sueldo garantizado.',job.pay.quote,job.pay.question);
    else add('Ingreso',job.pay.min >= min?'yes':'conflict',job.pay.min >= min?'El sueldo garantizado cubre tu mínimo.':'El sueldo garantizado queda debajo de tu mínimo.',job.pay.quote);
  }
  if (conditions.maxCommute !== '' && conditions.maxCommute != null) {
    if (job.commute.minutes === undefined) add('Trayecto','unknown','Falta el tiempo por sentido.',job.commute.quote,job.commute.question);
    else add('Trayecto',job.commute.minutes <= maxTravel?'yes':'conflict',job.commute.minutes <= maxTravel?'El trayecto cabe en tu límite.':'El trayecto supera tu límite.',job.commute.quote);
  }
  const state = results.some(r=>r.state === 'conflict')?'conflict': results.some(r=>r.state === 'unknown')?'unknown':results.length?'yes':'unfiltered';
  return {state,results};
}
