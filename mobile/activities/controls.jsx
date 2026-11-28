import React from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { fonts, palette } from '../theme.js';
export const colors = { ...palette, dark: palette.charcoal, paper: palette.surface, border: palette.line };
export const ui = StyleSheet.create({
  page: { gap: 16, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 26 },
  card: {
    gap: 12,
    padding: 17,
    backgroundColor: colors.paper,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
  },
  title: { fontSize: 29, lineHeight: 36, fontFamily: fonts.heading, color: colors.lavender },
  subtitle: { fontSize: 19, lineHeight: 25, fontFamily: fonts.heading, color: colors.lavender },
  text: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.dark },
  hint: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.muted },
  rows: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  stack: { gap: 8 },
  btn: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  primary: { backgroundColor: colors.salmon, borderColor: colors.salmon },
  secondary: { backgroundColor: colors.paper, borderColor: colors.lilac },
  selected: { backgroundColor: colors.lavender, borderColor: colors.lavender },
  quiet: { borderColor: 'transparent', paddingHorizontal: 5 },
  pressed: { opacity: 0.75 },
  buttonText: { fontFamily: fonts.strong, fontSize: 15, color: colors.lavender },
  link: {
    textDecorationLine: 'underline',
    color: colors.lavender,
    fontFamily: fonts.strong,
    fontSize: 15,
    lineHeight: 21,
  },
  fieldBox: { gap: 5 },
  label: { fontSize: 15, lineHeight: 21, fontFamily: fonts.strong, color: colors.dark },
  field: {
    fontFamily: fonts.body,
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.lilac,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.ivory,
    color: colors.dark,
    fontSize: 16,
  },
  quote: {
    padding: 12,
    backgroundColor: colors.tint,
    borderLeftWidth: 3,
    borderLeftColor: colors.lavender,
    borderRadius: 8,
    gap: 5,
  },
  checked: { color: colors.muted, textDecorationLine: 'line-through' },
  divider: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 8 },
});
export function Button({ children, onPress, kind = 'secondary', selected, disabled = false, label }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, ...(selected !== undefined ? { selected } : {}) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        ui.btn,
        ui[kind],
        selected && ui.selected,
        (pressed || disabled) && ui.pressed,
      ]}
    >
      <Text
        style={[
          ui.buttonText,
          kind === 'primary' && { color: colors.dark },
          selected && { color: colors.ivory },
        ]}
      >
        {children}
      </Text>
    </Pressable>
  );
}
export function Heading({ children }) {
  return (
    <Text accessibilityRole="header" style={ui.subtitle}>
      {children}
    </Text>
  );
}
export function Copy({ children, muted = false }) {
  return <Text style={muted ? ui.hint : ui.text}>{children}</Text>;
}
export function Status({ children }) {
  return children ? (
    <Text accessibilityLiveRegion="polite" style={ui.hint}>
      {children}
    </Text>
  ) : null;
}
export function Card({ children }) {
  return <View style={ui.card}>{children}</View>;
}
export function Field({ label, multiline = false, ...props }) {
  return (
    <View style={ui.fieldBox}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        multiline={multiline}
        placeholderTextColor={colors.muted}
        style={[ui.field, multiline && { minHeight: 92, textAlignVertical: 'top' }]}
      />
    </View>
  );
}
export function Source({ url, children }) {
  const [error, setError] = React.useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="link"
        onPress={() => Linking.openURL(url).catch(() => setError(true))}
        style={({ pressed }) => [ui.btn, ui.quiet, pressed && ui.pressed]}
      >
        <Text style={ui.link}>{children} ↗</Text>
      </Pressable>
      {error && (
        <Text selectable style={ui.hint}>
          {url}
        </Text>
      )}
    </View>
  );
}
export function updateGrowth(onUpdate, apply) {
  onUpdate((current) => ({ ...current, growth: apply(current.growth || {}) }));
}
