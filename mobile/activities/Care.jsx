import React, { useState } from 'react';
import { View } from 'react-native';
import { DAYS, GARDENS } from '../../demo-data.js';
import {
  capacityLabel, evaluateGarden, gardenReplyLabel, GARDEN_REPLIES,
  nextAction, recordGardenReply, TASKS, transitionTask,
} from '../../planner.js';
import { actualOuting, gameFor, outingPlan, recentEstimate } from '../../extras/model.js';
import { localDay } from '../../school/notices.js';
import { Button, Card, Copy, Field, Heading, Source, Status, ui, updateGrowth } from './controls.jsx';

export function Gardens({ member, onUpdate }) {
  const initial = DAYS[(new Date().getDay() + 6) % 7]?.key || 'lun';
  const [day, setDay] = useState(initial);
  const [time, setTime] = useState(member.profile.schedule?.[initial] || '');
  const [status, setStatus] = useState('');
  const [editingReply, setEditingReply] = useState(null);
  function changeDay(key) {
    setDay(key);
    setTime(member.profile.schedule?.[key] || '');
    setStatus('');
  }
  function saveTime() {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      setStatus('Escribe una hora de 24 horas, por ejemplo 08:00.');
      return;
    }
    onUpdate((m) => ({
      ...m,
      profile: { ...m.profile, schedule: { ...m.profile.schedule, [day]: time } },
    }));
    setStatus('Horario guardado para ' + DAYS.find((d) => d.key === day).label.toLowerCase() + '.');
  }
  const ranked = GARDENS.map((g) => ({
    garden: g,
    result: evaluateGarden(g, member.profile, day, localDay()),
  })).sort(
    (a, b) =>
      Number(b.result.status === 'fit') - Number(a.result.status === 'fit') ||
      (a.result.travelToGarden ?? Infinity) +
        (a.result.travelToWork ?? Infinity) -
        (b.result.travelToGarden ?? Infinity) -
        (b.result.travelToWork ?? Infinity)
  );
  return (
    <>
      <Card>
        <Heading>Compara un día</Heading>
        <View style={ui.rows}>
          {DAYS.map((d) => (
            <Button selected={d.key === day} key={d.key} onPress={() => changeDay(d.key)}>
              {d.label}
            </Button>
          ))}
        </View>
        <Field
          value={time}
          onChangeText={setTime}
          label="Entrada al trabajo (HH:MM)"
          placeholder="07:00"
          maxLength={5}
          autoCapitalize="none"
        />
        <Button onPress={saveTime}>Guardar horario del día</Button>
        <Status>{status}</Status>
      </Card>
      {ranked.every((r) => r.result.status !== 'fit') && (
        <Copy>Por ahora ninguna sede tiene horario compatible con los datos de este día.</Copy>
      )}
      {ranked.map(({ garden: g, result: r }) => (
        <Card key={g.id}>
          <Heading>{g.name}</Heading>
          <Copy muted>
            {g.area} · {g.opensAt} a {g.closesAt} · {g.ageMinMonths}–{g.ageMaxMonths} meses
          </Copy>
          <Copy>
            {r.status === 'fit'
              ? 'Horario compatible'
              : r.status === 'no-fit'
                ? 'No encaja con el perfil'
                : 'Por verificar'}
            . {r.reason}
          </Copy>
          <Copy muted>
            {capacityLabel(g)} · {g.capacity.asOf}. Horarios y traslados de ejemplo.
          </Copy>
          <View style={ui.divider}>
            <Copy>Respuesta de la sede para {member.profile.childName}</Copy>
            <Copy muted>{gardenReplyLabel(member, g.id)}</Copy>
            {editingReply === g.id ? (
              <>
                <Copy muted>Anota lo que te comunicó {g.name}.</Copy>
                <View style={ui.rows}>
                  {Object.entries(GARDEN_REPLIES).map(([value, label]) => (
                    <Button
                      key={value}
                      selected={(member.gardenReplies?.[g.id]?.status || 'pending') === value}
                      onPress={() => {
                        onUpdate((m) => recordGardenReply(m, g.id, value));
                        setEditingReply(null);
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                  <Button kind="quiet" onPress={() => setEditingReply(null)}>Cancelar</Button>
                </View>
              </>
            ) : (
              <Button kind="quiet" label={'Editar respuesta de ' + g.name} onPress={() => setEditingReply(g.id)}>
                Editar respuesta
              </Button>
            )}
          </View>
          <Button
            kind={member.savedGardenId === g.id ? 'secondary' : 'primary'}
            selected={member.savedGardenId === g.id}
            onPress={() =>
              onUpdate((m) => ({ ...m, savedGardenId: m.savedGardenId === g.id ? null : g.id }))
            }
          >
            {member.savedGardenId === g.id ? 'Quitar guardería guardada' : 'Guardar ' + g.name}
          </Button>
        </Card>
      ))}
    </>
  );
}

export function Paperwork({ member, onUpdate }) {
  const next = nextAction(member);
  return (
    <>
      <Card>
        <Heading>{next.title}</Heading>
        <Copy>{next.detail}</Copy>
        {next.id && (
          <View style={ui.rows}>
            <Button kind="primary" onPress={() => onUpdate((m) => transitionTask(m, next.id, 'done'))}>
              Marcar como listo
            </Button>
            <Button onPress={() => onUpdate((m) => transitionTask(m, next.id, 'snoozed'))}>Posponer</Button>
          </View>
        )}
        {next.sourceUrl && <Source url={next.sourceUrl}>{next.sourceLabel}</Source>}
      </Card>
      {member.profile.usesIMSS !== false &&
        TASKS.filter((t) => member.tasks?.[t.id]).map((t) => (
          <Card key={t.id}>
            <Heading>{t.title}</Heading>
            <Copy>{member.tasks[t.id] === 'done' ? 'Ya lo completaste.' : 'Lo dejaste para después.'}</Copy>
            <Button onPress={() => onUpdate((m) => transitionTask(m, t.id, 'pending'))}>
              Volver a pendientes
            </Button>
            <Source url={t.sourceUrl}>{t.sourceLabel}</Source>
          </Card>
        ))}
    </>
  );
}

export function Game({ member, onUpdate }) {
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const ageGame = gameFor(member.profile.birthDate, member.growth?.game || 0, localDay());
  const memories = member.growth?.memories || [];
  return (
    <>
      <Card>
        {ageGame ? (
          <>
            <Heading>{ageGame.title}</Heading>
            <Copy muted>Edad orientativa · {ageGame.range}</Copy>
            <Copy>{ageGame.observation}</Copy>
            <Copy>{ageGame.play}</Copy>
            <Button onPress={() => updateGrowth(onUpdate, (g) => ({ ...g, game: (g.game || 0) + 1 }))}>
              Cambiar de juego
            </Button>
            <Source url="https://www.unicef.org/peru/crianza/orientacion-padres-crecer-aprender-jugando">
              Jugar por edades · UNICEF
            </Source>
          </>
        ) : (
          <Copy>Agrega una fecha de nacimiento al perfil para ver una actividad por edad.</Copy>
        )}
      </Card>
      <Card>
        <Heading>Un recuerdo de hoy</Heading>
        <Field label="Qué quieres recordar" value={note} onChangeText={setNote} multiline maxLength={240} />
        <Button
          kind="primary"
          disabled={!note.trim()}
          onPress={() => {
            const item = {
              date: new Date().toLocaleDateString('es-MX'),
              note: note.trim(),
              game: ageGame?.title || '',
            };
            updateGrowth(onUpdate, (g) => ({ ...g, memories: [item, ...(g.memories || [])] }));
            setNote('');
            setStatus('Recuerdo guardado.');
          }}
        >
          Guardar recuerdo
        </Button>
        <Status>{status}</Status>
        {memories.map((m, i) => (
          <View key={m.date + '-' + i} style={ui.divider}>
            <Copy muted>{[m.date, m.game].filter(Boolean).join(' · ')}</Copy>
            <Copy>{m.note}</Copy>
          </View>
        ))}
      </Card>
    </>
  );
}

export function Outing({ member, onUpdate }) {
  const last = member.growth?.plan;
  const [values, setValues] = useState(() =>
    last
      ? Object.fromEntries(Object.entries(last).map(([k, v]) => [k, String(v)]))
      : { arrival: '08:00', prep: '20', travel: '15', margin: '5' }
  );
  const [error, setError] = useState('');
  const [actual, setActual] = useState({ start: '', depart: '', arrived: '' });
  const [feedback, setFeedback] = useState('');
  const history = member.growth?.history || [];
  const plan = last && outingPlan(last);
  const fields = [
    ['arrival', 'Hora de llegada (HH:MM)'],
    ['prep', 'Preparación en minutos'],
    ['travel', 'Trayecto en minutos'],
    ['margin', 'Margen en minutos'],
  ];
  return (
    <Card>
      <Heading>Prepararnos y llegar</Heading>
      {fields.map(([k, label]) => (
        <Field
          key={k}
          label={label}
          value={values[k]}
          onChangeText={(v) => setValues({ ...values, [k]: v })}
          keyboardType={k === 'arrival' ? 'default' : 'number-pad'}
          maxLength={k === 'arrival' ? 5 : 3}
        />
      ))}
      <Button
        kind="primary"
        onPress={() => {
          const next = {
            arrival: values.arrival,
            prep: Number(values.prep),
            travel: Number(values.travel),
            margin: Number(values.margin),
          };
          if (!Object.values(values).every((v) => v.trim()) || !outingPlan(next)) {
            setError('Revisa la hora y las duraciones, de 0 a 240 minutos cada una.');
            return;
          }
          setError('');
          updateGrowth(onUpdate, (g) => ({ ...g, plan: next }));
        }}
      >
        Guardar plan de salida
      </Button>
      {!!history.length && (
        <Button
          onPress={() => {
            const estimates = recentEstimate(history);
            setValues((v) => ({ ...v, prep: String(estimates.prep), travel: String(estimates.travel) }));
            setError('Se cargó el promedio de tus últimas salidas. Puedes ajustar el margen y guardar.');
          }}
        >
          Usar mis tiempos recientes
        </Button>
      )}
      <Status>{error}</Status>
      {plan && (
        <>
          <View style={ui.quote}>
            <Heading>
              Prepararse a las {plan.start}
              {plan.startPrevious ? ' del día anterior' : ''}
            </Heading>
            <Copy>
              Salir a las {plan.depart}
              {plan.departPrevious ? ' del día anterior' : ''}. Llegada estimada a las {plan.expected}.
            </Copy>
          </View>
          <Heading>Registrar la salida real</Heading>
          {[
            ['start', 'Empezamos a prepararnos'],
            ['depart', 'Salimos de casa'],
            ['arrived', 'Llegamos al destino'],
          ].map(([key, label]) => (
            <Field
              key={key}
              label={label + ' (HH:MM)'}
              value={actual[key]}
              onChangeText={(v) => setActual({ ...actual, [key]: v })}
              maxLength={5}
            />
          ))}
          <Button
            onPress={() => {
              const sample = actualOuting({ ...actual, expected: plan.expected });
              if (!sample) {
                setFeedback('Revisa las tres horas y su orden. Cada tramo puede durar hasta cuatro horas.');
                return;
              }
              const date = new Date().toLocaleDateString('es-MX');
              const key = [date, actual.start, actual.depart, actual.arrived].join('/');
              if (history.some((h) => h.key === key)) {
                setFeedback('Ya guardaste esta salida.');
                return;
              }
              updateGrowth(onUpdate, (g) => ({
                ...g,
                history: [...(g.history || []).filter((h) => h.key !== key), { key, date, ...sample }],
              }));
              setActual({ start: '', depart: '', arrived: '' });
              setFeedback(
                sample.difference === 0
                  ? 'Llegaron a la hora estimada.'
                  : 'Llegaron ' +
                      Math.abs(sample.difference) +
                      ' min ' +
                      (sample.difference > 0 ? 'después' : 'antes') +
                      ' de la hora estimada.'
              );
            }}
          >
            Guardar salida real
          </Button>
          <Status>{feedback}</Status>
          {history
            .slice(-3)
            .reverse()
            .map((h) => (
              <Copy key={h.key || h.date} muted>
                {h.date} · {h.prep} min para prepararse y {h.travel} min de trayecto.
              </Copy>
            ))}
        </>
      )}
    </Card>
  );
}
