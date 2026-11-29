import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, palette, surfaces } from '../theme';

export default function JobSearchButton({ detail, quiet = false, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Buscar empleo"
      accessibilityHint="Abre las vacantes y la comparación de guarderías y sueldo."
      style={({ pressed }) => [styles.link, quiet && styles.quiet, pressed && styles.pressed]}>
      <View style={styles.copy}>
        <Text style={styles.title}>Buscar empleo</Text>
        {!!detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
      <Text accessible={false} style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { ...surfaces.card, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingVertical: 16, backgroundColor: palette.tint },
  quiet: { backgroundColor: palette.surface },
  copy: { flex: 1, gap: 3 },
  title: { fontFamily: fonts.strong, color: palette.lavender, fontSize: 15, lineHeight: 22 },
  detail: { fontFamily: fonts.body, color: palette.muted, fontSize: 14, lineHeight: 21 },
  arrow: { fontSize: 19, color: palette.lavender },
  pressed: { opacity: 0.78 },
});
