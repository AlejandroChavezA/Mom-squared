import React from 'react';
import { Text, View } from 'react-native';
import { Show } from '@clerk/expo';
import { SignInButton, UserButton } from '@clerk/expo/web';
import { fonts, palette } from './theme';

// En web se usan los componentes de Clerk (ventana de inicio de sesión y menú de cuenta).
export default function AuthBar() {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingHorizontal: 20,
        paddingVertical: 10,
        width: '100%',
        maxWidth: 760,
        alignSelf: 'center',
      }}
    >
      <Show when="signed-out">
        <Text style={{ color: palette.muted, fontFamily: fonts.body, fontSize: 14 }}>
          Guarda tu familia en tu cuenta
        </Text>
        <SignInButton mode="modal">
          <button
            type="button"
            style={{
              border: 0,
              borderRadius: 999,
              padding: '9px 16px',
              background: palette.lavender,
              color: '#fff',
              fontFamily: fonts.strong,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Iniciar sesión
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <Text style={{ color: palette.muted, fontFamily: fonts.body, fontSize: 14 }}>Mi cuenta</Text>
        <UserButton />
      </Show>
    </View>
  );
}
