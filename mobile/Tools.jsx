import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, Linking, Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import ToolFrame from './ToolFrame';
import { backendURL } from './backend';
import { applyToolChange, toolSnapshot } from './state';
import { fonts, palette } from './theme';

export default function Tools({ route = 'familia', store, linked, onChange, onBack }) {
  const frame = useRef(null),
    snapshot = useRef(toolSnapshot(store)),
    toolStore = useRef(store),
    [session, retry] = useState(() => randomUUID());
  const [status, setStatus] = useState('loading');
  const base = backendURL();
  const params = new URLSearchParams({ expo: '1', session });
  if (Platform.OS === 'web') params.set('parent', globalThis.location.origin);
  const url = base ? base + '/?' + params.toString() + '#' + route : null;
  useEffect(() => {
    if (status !== 'loading') return;
    const timer = setTimeout(() => setStatus('error'), 12000);
    return () => clearTimeout(timer);
  }, [status, session]);
  const receive = useCallback(
    (data) => {
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (msg?.scope !== 'mom2-tools' || msg.session !== session) return;
      if (msg.type === 'ready') {
        if (linked && !msg.supportsLinkedFamily) {
          setStatus('outdated');
          return;
        }
        frame.current?.postMessage(
          JSON.stringify({ scope: 'mom2-host', session, type: 'init', allowDemoReset: !linked, storage: snapshot.current })
        );
      }
      if (msg.type === 'loaded') setStatus('ready');
      if (msg.type === 'storage') {
        const previous = toolStore.current;
        toolStore.current = applyToolChange(previous, msg.key, msg.value, { linked });
        onChange(msg.key, msg.value, previous);
      }
      if (msg.type === 'link' && typeof msg.url === 'string' && /^(https?:\/\/|tel:911$)/.test(msg.url))
        Linking.openURL(msg.url).catch(() => {});
    },
    [session, onChange, linked]
  );
  return (
    <View style={{ flex: 1, backgroundColor: palette.ivory }}>
      <Pressable
        accessibilityRole="button"
        onPress={onBack}
        style={{ minHeight: 50, justifyContent: 'center', paddingHorizontal: 20 }}
      >
        <Text style={{ fontFamily: fonts.strong, color: palette.lavender }}>‹ Volver a Mom²</Text>
      </Pressable>
      {url && (status === 'loading' || status === 'ready') && (
        <ToolFrame
          key={session}
          frame={frame}
          url={url}
          onMessage={receive}
          onError={() => setStatus('error')}
        />
      )}
      {url && status === 'loading' && (
        <Text accessibilityLiveRegion="polite" style={{ padding: 14, color: palette.muted }}>
          Abriendo herramientas…
        </Text>
      )}
      {(!url || status === 'error' || status === 'outdated') && (
        <View style={{ padding: 22, gap: 15 }}>
          <Text
            accessibilityRole="header"
            style={{ fontFamily: fonts.heading, fontSize: 25, color: palette.charcoal }}
          >
            {status === 'outdated' ? 'Actualiza las herramientas' : 'Conecta las herramientas'}
          </Text>
          <Text style={{ fontFamily: fonts.body, color: palette.muted }}>
            {status === 'outdated'
              ? 'Las herramientas de esta versión sólo admiten perfiles locales. Vuelve a intentar cuando se actualicen.'
              : 'El servidor de Mom² procesa el dictado y las capturas y permite compartir encargos. Tus actividades por etapa están disponibles en este dispositivo.'}
          </Text>
          {url && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                snapshot.current = toolSnapshot(store);
                toolStore.current = store;
                retry(randomUUID());
                setStatus('loading');
              }}
            >
              <Text style={{ padding: 12, fontFamily: fonts.strong, color: palette.lavender }}>
                Volver a intentar
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
