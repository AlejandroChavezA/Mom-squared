import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { agendaForDay, shiftAgendaDay } from './agenda';
import { fonts, palette as p } from './theme';

const shortMonth = new Intl.DateTimeFormat('es-MX', { month: 'short', timeZone: 'UTC' });
const fullDay = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export default function AgendaPreview({ member, today, onOpen }) {
  let date = today;
  let upcoming;
  for (let offset = 0; offset < 7; offset++) {
    const candidate = shiftAgendaDay(today, offset);
    upcoming = agendaForDay(member, candidate).find(item => !item.done);
    if (upcoming) {
      date = candidate;
      break;
    }
  }
  const instant = new Date(date + 'T12:00:00Z');
  const timing = [date === today ? 'Hoy' : fullDay.format(instant), upcoming?.time].filter(Boolean).join(', ');
  const hint = upcoming ? timing + '. ' + upcoming.title : 'Consulta la semana o agrega un recordatorio.';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Abrir agenda" accessibilityHint={hint}
      onPress={() => onOpen(date)} style={({ pressed }) => [s.card, pressed && s.pressed]}>
      <View style={s.head}>
        <View style={s.leaf} accessible={false}>
          <View style={s.binding} />
          <Text style={s.number}>{Number(date.slice(-2))}</Text>
          <Text style={s.month}>{shortMonth.format(instant).replace('.', '')}</Text>
        </View>
        <View style={s.topCopy}>
          <Text style={s.title}>Mi agenda</Text>
          {!!upcoming && <Text style={s.subtitle}>{timing}</Text>}
        </View>
      </View>
      <Text numberOfLines={3} style={s.entry}>{upcoming ? upcoming.title : 'Sin pendientes para los próximos siete días.'}</Text>
      <Text style={s.link}>Abrir agenda  ›</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { width: '100%', backgroundColor: p.tint, borderRadius: 19, borderCurve: 'continuous',
    paddingHorizontal: 20, paddingVertical: 18, gap: 10 },
  pressed: { backgroundColor: '#E4DFEF' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  leaf: { minWidth: 48, paddingBottom: 4, backgroundColor: p.surface, overflow: 'hidden',
    borderRadius: 7, alignItems: 'center', borderWidth: 1, borderColor: '#DACDD6' },
  binding: { alignSelf: 'stretch', height: 7, backgroundColor: p.salmon },
  number: { color: p.plum, fontFamily: fonts.heading, fontVariant: ['tabular-nums'], fontSize: 21, lineHeight: 25 },
  month: { color: p.muted, fontFamily: fonts.strong, fontSize: 11 },
  topCopy: { flex: 1, gap: 2 },
  title: { color: p.plum, fontFamily: fonts.heading, fontSize: 21, lineHeight: 27, letterSpacing: -0.6 },
  subtitle: { color: p.muted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  entry: { color: p.charcoal, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  link: { color: p.lavender, fontFamily: fonts.strong, fontSize: 14, lineHeight: 21 },
});
