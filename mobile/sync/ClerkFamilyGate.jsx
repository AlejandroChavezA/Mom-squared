import React, { Fragment, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../App';
import { Action, layout } from '../Settings';
import { syncAlerts } from '../alerts';
import { AccountPage, SignedOut } from './AccountFamily';
import { convexRemote } from './convex-remote';
import { clerkSessionKey, lookupConvexFamily } from './account-lookup';

export function LoadingAccount() {
  return <AccountPage><ActivityIndicator accessibilityLabel="Abriendo tu cuenta" /></AccountPage>;
}

function AccountNotice({ message, children }) {
  return <AccountPage>
    <Text accessibilityRole="header" style={layout.heading}>Tu cuenta de Mom²</Text>
    <Text accessibilityLiveRegion="polite" style={layout.body}>{message}</Text>
    {children}
  </AccountPage>;
}

export default function ClerkFamilyGate({ auth, accountControls, children }) {
  const { isLoaded, isSignedIn } = auth;
  const sessionKey = clerkSessionKey(auth);
  useEffect(() => { syncAlerts({ members: [] }).catch(() => {}); }, []);
  if (!isLoaded) return <LoadingAccount />;
  if (!isSignedIn) return <SignedOut>{accountControls}</SignedOut>;
  if (!sessionKey) return <LoadingAccount />;
  if (!children) return <AccountNotice message="Iniciaste sesión. La sincronización familiar aún no está disponible en esta versión.">
    {accountControls}
  </AccountNotice>;
  // Changing identity must unmount the old client and view in the same render.
  return <Fragment key={sessionKey}>{children}</Fragment>;
}

export function ConvexFamily({ auth, client, convexAuth, online = true, accountControls }) {
  const { userId, sessionId, signOut } = auth;
  const { isLoading, isAuthenticated } = convexAuth;
  const [{ familyId, error }, setLookup] = useState({ familyId: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const denied = online && !isLoading && !isAuthenticated;
  const canConnect = online && isAuthenticated;
  useEffect(() => lookupConvexFamily({
    client, userId, storage: AsyncStorage, canConnect, denied, onChange: setLookup,
  }), [client, userId, canConnect, denied, attempt]);
  const remote = useMemo(() => familyId && convexRemote(client, familyId), [client, familyId]);
  if (denied) return <AccountNotice message="El servicio familiar no pudo verificar tu sesión. Vuelve a iniciar sesión.">
    {accountControls}
  </AccountNotice>;
  if (familyId) {
    return <App familyConnection={{ familyId, sessionKey: sessionId, remote, signOut: () => signOut({ sessionId }) }} />;
  }
  return <AccountNotice message={error ? 'No se pudo abrir tu familia. Revisa tu conexión y vuelve a intentarlo.' :
    'Conectando con tu familia. La primera vez necesitas internet para abrir sus perfiles.'}>
    {!!error && <Action onPress={() => setAttempt(n => n + 1)}>Reintentar conexión</Action>}
    {accountControls}
  </AccountNotice>;
}
