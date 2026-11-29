import React, { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { jobSearchLinks } from '../extras/jobs-search.js';
import { backendURL } from './backend';
import { fonts, palette } from './theme';

export default function JobSearchLink({ detail, quiet = false }) {
  const [failed, setFailed] = useState(false);
  const base = backendURL();
  const portal = base ? null : jobSearchLinks({ query: '', location: '', mode: '', schedule: '' })[0];
  const url = base ? base + '/extras/empleo.html' : portal.url;
  const description = portal ? portal.label : detail;
  const linkProps = Platform.OS === 'web'
    ? { href: url, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } }
    : { onPress: () => Linking.openURL(url).catch(() => setFailed(true)) };
  return (
    <View>
      <Pressable {...linkProps} accessibilityRole="link" accessibilityLabel="Buscar empleo"
        accessibilityHint={description ? description + ' Abre el navegador.' : 'Abre el navegador.'}
        style={({ pressed }) => [styles.link, quiet && styles.quiet, pressed && styles.pressed]}>
        <View style={styles.copy}>
          <Text style={styles.title}>Buscar empleo</Text>
          {!!description && <Text style={styles.detail}>{description}</Text>}
        </View>
        <Text accessible={false} style={styles.arrow}>↗</Text>
      </Pressable>
      {failed && <Text accessibilityLiveRegion="polite" selectable style={styles.detail}>
        Puedes copiar el enlace y abrirlo en tu navegador.{'\n'}{url}
      </Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16,
    paddingVertical: 12, backgroundColor: palette.tint, borderRadius: 14 },
  quiet: { paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: palette.line,
    borderRadius: 0, backgroundColor: 'transparent' },
  copy: { flex: 1, gap: 3 },
  title: { fontFamily: fonts.strong, color: palette.lavender, fontSize: 15, lineHeight: 22 },
  detail: { fontFamily: fonts.body, color: palette.muted, fontSize: 14, lineHeight: 21 },
  arrow: { fontSize: 19, color: palette.lavender },
  pressed: { opacity: 0.78 },
});
