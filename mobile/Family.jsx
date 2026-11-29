import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Action } from './Settings';
import { Heading, ui } from './activities/controls';
import { fonts, palette } from './theme';

const clock = require('./assets/icons/clock.png');
const book = require('./assets/icons/book.png');
const school = require('./assets/icons/school.png');
const people = require('./assets/icons/people.png');
const chevron = require('./assets/icons/chevron.png');

export default function Family({ family, member, onSelectChild, onAgenda, onMemories, onSchool, onTools }) {
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 680 && fontScale < 1.5;
  const entries = [
    { label: 'Agenda', icon: clock, open: onAgenda },
    { label: 'Mis recuerdos', icon: book, open: onMemories },
    { label: 'Avisos de la escuela', icon: school, open: onSchool },
    { label: 'Herramientas familiares', icon: people, open: onTools },
  ];
  return (
    <ScrollView contentContainerStyle={[ui.page, styles.page]}>
      <Text accessibilityRole="header" style={ui.title}>Familia</Text>
      <View style={[ui.card, styles.profiles]}>
        <Heading>Hijas e hijos</Heading>
        <View style={ui.rows}>
          {family.members.map(child => (
            <Action key={child.id} label={'Ver perfil de ' + child.profile.childName}
              selected={child.id === member.id}
              onPress={() => { if (child.id !== member.id) onSelectChild(child.id); }}>
              {child.profile.childName}
            </Action>
          ))}
        </View>
      </View>
      <Heading>Para {member.profile.childName}</Heading>
      <View style={styles.options}>
        {entries.map(({ label, icon, open }) => (
          <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
            onPress={() => open()}
            style={({ pressed }) => [styles.entry, wide && styles.wide, pressed && styles.pressed]}>
            <View style={styles.iconPanel}>
              <Image accessible={false} source={icon} style={styles.icon} resizeMode="contain" />
            </View>
            <Text style={styles.entryLabel}>{label}</Text>
            <Image accessible={false} source={chevron} style={styles.chevron} resizeMode="contain" />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', alignSelf: 'center', maxWidth: 820, paddingTop: 24, gap: 15 },
  profiles: { backgroundColor: palette.tint, borderColor: palette.tint, marginBottom: 5 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  entry: { width: '100%', minHeight: 68, paddingHorizontal: 13, paddingVertical: 10,
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: palette.surface,
    borderWidth: 1, borderColor: palette.line, borderRadius: 16 },
  wide: { width: '48%', flexGrow: 1 },
  pressed: { backgroundColor: palette.tint },
  iconPanel: { width: 41, height: 41, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: palette.tint },
  icon: { width: 22, height: 22, tintColor: palette.lavender },
  chevron: { width: 14, height: 16, tintColor: palette.lavender },
  entryLabel: { flex: 1, fontSize: 16, lineHeight: 22, fontFamily: fonts.strong, color: palette.charcoal },
});
