import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { Action, Settings, layout } from '../Settings';
import { initialStore } from '../state.js';
import { syncAlerts } from '../alerts';
import { createLinkedFamily } from './linked-family.js';
import ConflictDetails from './ConflictDetails';

export function AccountPage({ children }) {
  return <SafeAreaProvider><SafeAreaView style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={layout.scroll}>{children}</ScrollView>
  </SafeAreaView></SafeAreaProvider>;
}

export function SignedOut({ onSignIn, children }) {
  useEffect(() => { syncAlerts({ members: [] }).catch(() => {}); }, []);
  return <AccountPage>
    <Text accessibilityRole="header" style={layout.heading}>Tu cuenta de Mom²</Text>
    <Text style={layout.body}>Inicia sesión para abrir los perfiles de tu familia.</Text>
    {onSignIn && <Action primary onPress={onSignIn}>Iniciar sesión</Action>}
    {children}
  </AccountPage>;
}

function FamilyStatus({ view, client, signOut }) {
  const { status, conflicts, syncing, canImport, initialized, error, store } = view;
  const names = conflicts.map(id => store.family.members.find(m => m.id === id)?.profile.childName || 'un perfil');
  const text = status === 'conflict' ? 'Hay dos versiones de ' + names.join(', ') + '. Elige cuál conservar.' :
    status === 'pending' ? 'Hay cambios guardados en este dispositivo pendientes de enviar.' :
    error ? 'Estás viendo la copia de este dispositivo.' :
    !initialized ? 'Falta consultar la copia de tu familia.' :
    syncing ? 'Comprobando cambios…' : 'Los cambios están sincronizados.';
  return <View style={layout.card}>
    <Text accessibilityRole="header" style={layout.label}>Sincronización familiar</Text>
    <Text accessibilityLiveRegion="polite" style={layout.body}>{text}</Text>
    {!!error && <Text accessibilityLiveRegion="polite" style={layout.muted}>{error}</Text>}
    {status === 'conflict' && <>
      <ConflictDetails view={view} />
      <Action onPress={() => client.resolve('local')}>Conservar mi versión del dispositivo</Action>
      <Action onPress={() => client.resolve('remote')}>Usar la versión de la cuenta</Action>
    </>}
    {!syncing && <Action onPress={client.sync}>Sincronizar ahora</Action>}
    {!!view.importIssue && <Text style={layout.muted}>{view.importIssue}</Text>}
    {canImport && <>
      <Text style={layout.muted}>Puedes incorporar los perfiles, trámites y avisos escolares que guardaste antes de iniciar sesión.</Text>
      <Action onPress={client.importDevice}>Incorporar los datos de este dispositivo</Action>
    </>}
    {signOut && <Action onPress={signOut}>Cerrar sesión</Action>}
  </View>;
}

export default function AccountFamily({ connection, FamilyApp, authEnabled }) {
  const client = useRef(null);
  const [view, setView] = useState(null);
  const [creating, setCreating] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { familyId, remote } = connection;
  const signOut = connection.signOut && (async () => {
    await client.current?.flushLocal();
    await connection.signOut();
  });
  useEffect(() => {
    let live = true;
    const service = createLinkedFamily({
      storage: AsyncStorage, browser: Platform.OS === 'web' ? globalThis.localStorage : undefined,
      familyId, remote, makeId: randomUUID, onChange: next => { if (live) setView(next); },
    });
    client.current = service;
    syncAlerts({ members: [] }).catch(() => {});
    service.open().then(() => { if (live) service.sync(); }).catch(() => { if (live) setFailed(true); });
    const appState = AppState.addEventListener('change', state => { if (state === 'active') service.sync(); });
    if (Platform.OS === 'web') globalThis.addEventListener('online', service.sync);
    // Native also retries foreground requests when connectivity returns without an app-state change.
    const timer = setInterval(() => { if (AppState.currentState === 'active') service.sync(); }, 30000);
    return () => {
      live = false;
      service.close();
      clearInterval(timer);
      appState.remove();
      if (Platform.OS === 'web') globalThis.removeEventListener('online', service.sync);
      syncAlerts({ members: [] }).catch(() => {});
    };
  }, [familyId, remote, attempt]);

  if (failed) return <AccountPage>
    <Text style={layout.body}>No se pudieron abrir los datos guardados de esta familia.</Text>
    <Action onPress={() => { setFailed(false); setAttempt(a => a + 1); }}>Reintentar lectura</Action>
    {signOut && <Action onPress={signOut}>Cerrar sesión</Action>}
  </AccountPage>;
  if (!view?.ready) return <AccountPage><ActivityIndicator accessibilityLabel="Abriendo tu familia" /></AccountPage>;
  const service = client.current;
  const panel = <FamilyStatus view={view} client={service} signOut={signOut} />;
  const hint = view.status === 'conflict' ? 'Revisar las dos versiones del perfil' :
    view.error ? 'Revisar el estado de sincronización' :
    view.status === 'pending' ? 'Cambios pendientes de sincronizar' : '';
  if (view.store.family.members.length) return <FamilyApp authEnabled={authEnabled} account={{
    store: view.store, update: service.update, receiveTool: service.receiveTool, hint, panel,
  }} />;
  if (creating) return <SafeAreaProvider><SafeAreaView style={{ flex: 1 }}>
    {!!view.error && <Text accessibilityLiveRegion="polite" style={layout.body}>{view.error}</Text>}
    <Settings member={initialStore().family.members[0]} creating onBack={() => setCreating(false)}
      onSave={profile => service.createProfile(profile).then(ok => { if (ok) setCreating(false); })} />
  </SafeAreaView></SafeAreaProvider>;
  return <AccountPage>
    <Text accessibilityRole="header" style={layout.heading}>Tu familia</Text>
    <Action primary onPress={() => setCreating(true)}>Crear el primer perfil</Action>
    {panel}
  </AccountPage>;
}
