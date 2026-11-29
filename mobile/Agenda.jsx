import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { localDay } from '../school/notices.js';
import { Button, Card, Copy, Field, Heading, Status, ui } from './activities/controls.jsx';
import { localId } from './activities/checklists.js';
import {
  addReminder, agendaForDay, agendaWeek, reminderProblem, removeReminder, setReminderDone, shiftAgendaDay,
  TITLE_LIMIT,
} from './agenda.js';
import { fonts, palette } from './theme.js';

const formatDay = new Intl.DateTimeFormat('es-MX', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});
const weekday = new Intl.DateTimeFormat('es-MX', { weekday: 'short', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const asDate = day => new Date(day + 'T12:00:00Z');

export default function Agenda({ member, today = localDay(), initialDate = today, onUpdate, onBack, onSchool,
  backLabel = '‹ Volver a Hoy' }) {
  // A null selection follows today's local date, including when the app stays open overnight.
  const [chosen, setChosen] = useState(() => initialDate === today ? null : shiftAgendaDay(initialDate, 0));
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [draftDate, setDraftDate] = useState(null);
  const [draftId, setDraftId] = useState(localId);
  const [deleting, setDeleting] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const selected = chosen || today;
  const days = useMemo(() => agendaWeek(selected), [selected]);
  const byDay = useMemo(() => new Map(days.map(day => [day, agendaForDay(member, day)])), [days, member]);
  const entries = byDay.get(selected) || [];

  function select(day) {
    setChosen(day === today ? null : day);
    setDraftDate(null);
    setDeleting(null);
    setError('');
    setStatus('');
  }

  function changeAgenda(change) {
    onUpdate(current => {
      const previous = current.growth?.agenda ?? [];
      const agenda = change(previous);
      if (agenda === previous) return current;
      return { ...current, growth: { ...current.growth, agenda } };
    });
  }

  function save() {
    const draft = { title, date: draftDate ?? selected, time: time.trim() };
    const problem = reminderProblem(draft);
    if (problem) {
      setError(problem);
      return;
    }
    changeAgenda(items => addReminder(items, draft, draftId));
    setDraftId(localId());
    select(draft.date);
    setTitle('');
    setTime('');
    setStatus('Recordatorio agregado para ' + member.profile.childName + '.');
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[ui.page, styles.page]}>
      <Button kind="quiet" onPress={onBack}>{backLabel}</Button>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={ui.title}>Agenda de {member.profile.childName}</Text>
        <Copy muted>Recordatorios familiares y avisos de la escuela.</Copy>
      </View>
      <Card>
        <Heading>{month.format(asDate(selected))}</Heading>
        <View style={styles.navigation}>
          <Button label="Semana anterior" disabled={!shiftAgendaDay(selected, -7)} onPress={() => select(shiftAgendaDay(selected, -7))}>‹ Anterior</Button>
          <Button onPress={() => select(today)}>Hoy</Button>
          <Button label="Semana siguiente" disabled={!shiftAgendaDay(selected, 7)} onPress={() => select(shiftAgendaDay(selected, 7))}>Siguiente ›</Button>
        </View>
        <View style={styles.week}>
          {days.map(day => {
            const date = asDate(day);
            const count = byDay.get(day).length;
            const active = day === selected;
            const label = formatDay.format(date) + (day === today ? ', hoy' : '') +
              (count ? ', ' + count + (count === 1 ? ' actividad' : ' actividades') : '');
            return (
              <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected: active }} aria-pressed={active}
                accessibilityLabel={label} onPress={() => select(day)}
                style={[styles.day, active && styles.activeDay]}>
                <Text style={[styles.weekday, active && styles.activeText]}>{weekday.format(date).replace('.', '')}</Text>
                <Text style={[styles.number, active && styles.activeText]}>{Number(day.slice(-2))}</Text>
                <View style={[styles.dot, !!count && { backgroundColor: active ? palette.ivory : palette.lavender }]} />
              </Pressable>
            );
          })}
        </View>
      </Card>
      <Card>
        <Heading>{formatDay.format(asDate(selected))}</Heading>
        {!entries.length && <Copy muted>Sin actividades para este día.</Copy>}
        {entries.map(item => item.source === 'school' ? (
          <View style={ui.divider} key={'school/' + item.id}>
            <Copy muted>Aviso escolar confirmado</Copy>
            <Copy>{item.title}</Copy>
          </View>
        ) : (
          <View style={ui.divider} key={'personal/' + item.id}>
            <Copy muted>{item.time || 'Sin hora asignada'}</Copy>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={item.title} aria-checked={item.done}
              accessibilityState={{ checked: item.done }}
              onPress={() => changeAgenda(items => setReminderDone(items, item.id, !item.done))}
              style={[ui.rows, styles.task]}>
              <Text style={ui.label}>{item.done ? '☑' : '☐'}</Text>
              <Text style={[ui.text, styles.taskTitle, item.done && ui.checked]}>{item.title}</Text>
            </Pressable>
            {deleting === item.id ? (
              <>
                <Copy>¿Eliminar «{item.title}» de la agenda?</Copy>
                <View style={ui.rows}>
                  <Button onPress={() => {
                    changeAgenda(items => removeReminder(items, item.id));
                    setDeleting(null);
                    setStatus('Recordatorio eliminado.');
                  }}>Confirmar eliminación</Button>
                  <Button kind="quiet" onPress={() => setDeleting(null)}>Cancelar</Button>
                </View>
              </>
            ) : (
              <Button kind="quiet" label={'Eliminar ' + item.title} onPress={() => setDeleting(item.id)}>Eliminar</Button>
            )}
          </View>
        ))}
        {entries.some(item => item.source === 'school') &&
          <Button onPress={() => onSchool(selected)}>Ver avisos escolares</Button>}
        <Status>{status}</Status>
      </Card>
      <Card>
        <Heading>Agregar un recordatorio</Heading>
        <Field label="Título del recordatorio" value={title} onChangeText={setTitle} maxLength={TITLE_LIMIT} />
        <Field label="Fecha (AAAA-MM-DD)" value={draftDate ?? selected} onChangeText={setDraftDate}
          placeholder="AAAA-MM-DD" autoCapitalize="none" maxLength={10} />
        <Field label="Hora opcional (HH:MM)" value={time} onChangeText={setTime}
          placeholder="HH:MM" autoCapitalize="none" maxLength={5} />
        <Status>{error}</Status>
        <Button kind="primary" onPress={save}>Guardar recordatorio</Button>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 730, alignSelf: 'center' },
  intro: { gap: 4 },
  navigation: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 4 },
  week: { flexDirection: 'row', alignItems: 'stretch', gap: 2 },
  day: { flex: 1, paddingVertical: 8, gap: 3, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  activeDay: { backgroundColor: palette.lavender },
  activeText: { color: palette.ivory },
  weekday: { fontFamily: fonts.body, color: palette.muted, fontSize: 12 },
  number: { fontFamily: fonts.strong, color: palette.charcoal, fontSize: 17 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  task: { minHeight: 44 },
  taskTitle: { flex: 1 },
});
