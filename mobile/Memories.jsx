import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, Image, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { validDate } from '../growth.js';
import { Button, Field, Status, updateGrowth, ui } from './activities/controls';
import { memoryDay, memorySections, saveMemory } from './memories';
import { fonts, palette as p, surfaces } from './theme';

const book = require('./assets/icons/book.png');
const weekday = new Intl.DateTimeFormat('es-MX', { weekday: 'short', timeZone: 'UTC' });

export default function Memories({ member, today, onUpdate, onBack, backLabel = '‹ Volver a Hoy' }) {
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const entries = member.growth?.memories;
  const sections = useMemo(() => memorySections(entries || [], query), [entries, query]);
  const name = member.profile.childName;
  const write = (change) => updateGrowth(onUpdate, (g) => ({ ...g, memories: change(g.memories || []) }));
  const isEditing = editor !== null;

  useEffect(() => {
    if (!isEditing) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setEditor(null);
      setFeedback('');
      return true;
    });
    return () => subscription.remove();
  }, [isEditing]);

  function open(entry) {
    setFeedback('');
    setDeleting(false);
    setEditor({
      original: entry, id: entry?.id || randomUUID(), note: entry?.note || '',
      date: entry ? memoryDay(entry.date) || entry.date : today,
    });
  }
  function save() {
    const { original, id } = editor;
    const note = editor.note.trim(), date = editor.date.trim();
    if (!note) {
      setFeedback('Escribe lo que quieres recordar.');
      return;
    }
    // An unrecognised date from an earlier version can be kept while correcting its note.
    if ((!validDate(date) || date > today) && date !== original?.date) {
      setFeedback('Usa una fecha de hoy o anterior en formato AAAA-MM-DD.');
      return;
    }
    write(items => saveMemory(items, original, { id, note, date }));
    setEditor(null);
    setQuery('');
    setFeedback(original ? 'Recuerdo actualizado.' : 'Recuerdo guardado.');
  }
  if (editor) return (
    <ScrollView style={s.screen} contentContainerStyle={s.editorPage} keyboardShouldPersistTaps="handled">
      <Button kind="quiet" onPress={() => { setEditor(null); setFeedback(''); }}>‹ Volver a mis recuerdos</Button>
      <Text accessibilityRole="header" style={s.title}>{editor.original ? 'Editar recuerdo' : 'Nuevo recuerdo'}</Text>
      <Text style={s.subtitle}>En el cuaderno de {name}</Text>
      <View style={s.form}>
        <Field label="Qué quieres recordar" value={editor.note} multiline maxLength={500}
          onChangeText={note => { setEditor({ ...editor, note }); setFeedback(''); }}
          placeholder="Una frase, un juego o algo que pasó…" />
        <Field label="Fecha del recuerdo" value={editor.date} autoCapitalize="none" autoCorrect={false}
          placeholder="AAAA-MM-DD" onChangeText={date => { setEditor({ ...editor, date }); setFeedback(''); }} />
        <Status>{feedback}</Status>
        <View style={ui.rows}>
          <Button kind="primary" onPress={save} disabled={!editor.note.trim()}>Guardar recuerdo</Button>
          <Button kind="quiet" onPress={() => { setEditor(null); setFeedback(''); }}>Cancelar</Button>
        </View>
      </View>
      {editor.original && (deleting ? (
        <View style={s.form}>
          <Text style={s.note}>¿Eliminar este recuerdo del cuaderno de {name}?</Text>
          <View style={ui.rows}>
            <Button onPress={() => setDeleting(false)}>Conservar recuerdo</Button>
            <Button onPress={() => {
              write(items => items.filter(item => item !== editor.original));
              setEditor(null);
              setFeedback('Recuerdo eliminado.');
            }}>Confirmar eliminación</Button>
          </View>
        </View>
      ) : <Button kind="quiet" onPress={() => setDeleting(true)}>Eliminar recuerdo</Button>)}
    </ScrollView>
  );
  return (
    <SectionList style={s.screen} contentContainerStyle={s.page} sections={sections}
      keyboardShouldPersistTaps="handled" stickySectionHeadersEnabled={false}
      keyExtractor={row => row.key}
      ListHeaderComponent={<View style={s.header}>
        <Button kind="quiet" onPress={onBack}>{backLabel}</Button>
        <View style={s.cover}>
          <View style={s.coverText}>
            <Text style={s.coverName}>Cuaderno de {name}</Text>
            <Text accessibilityRole="header" style={s.coverTitle}>Mis recuerdos</Text>
          </View>
          <Image source={book} accessible={false} resizeMode="contain" style={s.book} />
        </View>
        <View style={s.toolbar}>
          <Text style={s.count}>{entries?.length ? (entries.length === 1 ? '1 recuerdo' : entries.length + ' recuerdos') : 'Tu primera página'}</Text>
          <Button kind="primary" onPress={() => open(null)}>Nuevo recuerdo</Button>
        </View>
        {!!entries?.length && <Field label="Buscar en mis recuerdos" value={query} onChangeText={setQuery}
          placeholder="Palabra, actividad o mes" autoCapitalize="none" />}
        <Status>{feedback}</Status>
      </View>}
      ListEmptyComponent={<View style={s.empty}>
        <Text style={s.note}>{entries?.length ? 'Ningún recuerdo coincide con tu búsqueda.'
          : '¿Qué hizo ' + name + ' que quieras recordar? Puedes empezar con sus propias palabras.'}</Text>
        {!!entries?.length && <Button kind="quiet" onPress={() => setQuery('')}>Limpiar búsqueda</Button>}
      </View>}
      renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={s.month}>{section.title}</Text>}
      renderItem={({ item: { day, entry } }) => (
        <View style={s.entry}>
          {day && <View style={s.calendarDay}>
            <Text style={s.dayNumber}>{Number(day.slice(-2))}</Text>
            <Text style={s.weekday}>{weekday.format(new Date(day + 'T12:00:00Z'))}</Text>
          </View>}
          <View style={s.entryText}>
            {!day && <Text selectable style={s.subtitle}>{entry.date}</Text>}
            {!!entry.game && <Text selectable style={s.game}>{entry.game}</Text>}
            <Text selectable style={s.note}>{entry.note}</Text>
            <Button kind="quiet" label={'Editar recuerdo del ' + entry.date + '. ' + entry.note.slice(0, 65)}
              onPress={() => open(entry)}>Editar recuerdo</Button>
          </View>
        </View>
      )}
    />
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: p.ivory },
  page: { alignSelf: 'center', width: '100%', maxWidth: 760, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 44 },
  editorPage: { alignSelf: 'center', width: '100%', maxWidth: 700, padding: 20, gap: 12 },
  header: { gap: 14 },
  cover: { ...surfaces.feature, paddingHorizontal: 24, paddingVertical: 26, backgroundColor: p.plum,
    borderLeftWidth: 7, borderLeftColor: p.salmon, flexDirection: 'row', alignItems: 'center', gap: 15 },
  coverText: { flex: 1, gap: 4 },
  coverName: { fontFamily: fonts.strong, fontSize: 15, color: p.blush },
  coverTitle: { fontFamily: fonts.heading, color: p.ivory, fontSize: 34, lineHeight: 42, letterSpacing: -1.3 },
  book: { width: 39, height: 39, tintColor: p.blush },
  title: { fontFamily: fonts.heading, color: p.plum, fontSize: 30, letterSpacing: -1 },
  subtitle: { fontFamily: fonts.body, color: p.muted, fontSize: 15 },
  toolbar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  count: { fontFamily: fonts.strong, color: p.plum, fontSize: 17 },
  empty: { paddingVertical: 20, gap: 6 },
  form: { ...surfaces.card, padding: 20, gap: 14 },
  month: { color: p.lavender, fontFamily: fonts.heading, fontSize: 22, marginTop: 24, marginBottom: 10 },
  entry: { ...surfaces.card, flexDirection: 'row', gap: 14, padding: 16, marginBottom: 10 },
  calendarDay: { ...surfaces.inset, width: 50, alignItems: 'center', alignSelf: 'flex-start',
    backgroundColor: p.tint, paddingVertical: 6 },
  dayNumber: { color: p.plum, fontFamily: fonts.heading, fontVariant: ['tabular-nums'], fontSize: 23 },
  weekday: { fontFamily: fonts.body, color: p.muted, fontSize: 13 },
  entryText: { flex: 1, gap: 4 },
  game: { color: p.lavender, fontFamily: fonts.strong, fontSize: 14 },
  note: { color: p.charcoal, fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
});
