import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth, useUser } from '@clerk/expo';
import { useHostedAuth } from '@clerk/expo/hosted-auth';
import { fonts, palette } from './theme';

// Abre la pantalla de Clerk en el navegador del sistema (correo, Google, etc.).
export default function AuthBar() {
  const { isLoaded, isSignedIn, signOut } = useAuth();
  const { user } = useUser();
  const { startHostedAuth } = useHostedAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!isLoaded) return null;

  const changeSession = async () => {
    setBusy(true);
    setError('');
    try {
      if (isSignedIn) await signOut();
      else await startHostedAuth({ mode: 'sign-in' });
    } catch {
      setError(isSignedIn ? 'No se pudo cerrar la sesión. Intenta de nuevo.' : 'No se pudo iniciar sesión. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const name = user?.firstName || user?.primaryEmailAddress?.emailAddress || 'tu cuenta';
  return (
    <View style={styles.bar}>
      {isSignedIn && <Text style={styles.label} numberOfLines={1}>Hola, {name}</Text>}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={changeSession}
        style={[styles.button, isSignedIn && styles.quiet]}
      >
        <Text style={[styles.buttonText, isSignedIn && styles.quietText]}>
          {isSignedIn ? 'Cerrar sesión' : busy ? 'Abriendo…' : 'Iniciar sesión'}
        </Text>
      </Pressable>
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = {
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  label: { flexShrink: 1, color: palette.muted, fontFamily: fonts.body, fontSize: 14 },
  button: { backgroundColor: palette.lavender, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  buttonText: { color: '#fff', fontFamily: fonts.strong, fontSize: 14 },
  quiet: { backgroundColor: 'transparent', borderWidth: 1, borderColor: palette.line },
  quietText: { color: palette.lavender },
  error: { width: '100%', color: palette.plum, fontFamily: fonts.body, fontSize: 13 },
};
