import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { dateKey, stageForChild } from '../growth.js';
import { newMember } from '../family/household.js';
import { MOBILE_KEY, applyToolChange, restoreStore } from './state';
import Home from './Home';
import Activities from './Activities';
import Tools from './Tools';
import Ask from './Ask';
import { Settings, StageList } from './Settings';
import { palette, useMomFonts } from './theme';
import { requestAlerts, syncAlerts } from './alerts';
import AuthBar from './AuthBar';
import CloudSync, { cloudEnabled } from './CloudSync';

export default function App({ authEnabled = false }) {
  const [store, setStore] = useState(null),
    [screen, setScreen] = useState('home'),
    [route, setRoute] = useState('familia');
  const [action, setAction] = useState(''),
    [today, setToday] = useState(dateKey),
    [feedback, setFeedback] = useState(''),
    [diskError, setDiskError] = useState(false);
  const [fontsReady, fontError] = useMomFonts();
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let live = true;
    (async () => {
      let raw = null,
        browser;
      try {
        raw = await AsyncStorage.getItem(MOBILE_KEY);
        if (Platform.OS === 'web') browser = globalThis.localStorage;
      } catch {}
      if (live) setStore(restoreStore(raw, browser));
    })();
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!store) return;
    const json = JSON.stringify(store);
    writes.current = writes.current
      .catch(() => {})
      .then(() => AsyncStorage.setItem(MOBILE_KEY, json))
      .then(() => setDiskError(false))
      .catch(() => setDiskError(true));
    syncAlerts(store.family).catch(() => {});
  }, [store]);
  useEffect(() => {
    const tick = () => setToday(dateKey());
    const sub = AppState.addEventListener('change', (v) => {
      if (v === 'active') tick();
    });
    const timer = setInterval(tick, 60000);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'home') return false;
      setScreen('home');
      return true;
    });
    return () => sub.remove();
  }, [screen]);
  const receive = useCallback(
    (key, value) => setStore((s) => (s ? applyToolChange(s, key, value) : s)),
    []
  );
  const home = () => {
    setFeedback('');
    setScreen('home');
  };
  const setMember = (id, update) =>
    setStore((s) => ({
      ...s,
      family: {
        ...s.family,
        members: s.family.members.map((m) =>
          m.id !== id ? m : typeof update === 'function' ? update(m) : { ...m, ...update }
        ),
      },
    }));
  if (!store || (!fontsReady && !fontError))
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: palette.ivory }}>
        <ActivityIndicator accessibilityLabel="Abriendo Mom²" color={palette.lavender} />
      </View>
    );
  const family = store.family,
    member = family.members.find((m) => m.id === family.active) || family.members[0];
  const childrenList = family.members.map((m) => ({
    id: m.id,
    name: m.profile.childName,
    birthDate: m.profile.birthDate,
  }));
  const child = childrenList.find((c) => c.id === member.id),
    stage = stageForChild(member.profile, today);
  const update = (u) => setMember(member.id, u);
  const openTools = (tab = 'familia') => {
    setRoute(tab);
    setScreen('tools');
  };
  const openAction = (id) => {
    setAction(id);
    setScreen(id === 'preguntar' ? 'ask' : 'activity');
  };
  const toggleAlerts = async () => {
    if (Platform.OS === 'web') {
      openTools('familia');
      return;
    }
    if (member.notify && !member.muted) {
      update({ notify: false, muted: true });
      setFeedback('Recordatorios silenciados.');
      return;
    }
    try {
      const ok = await requestAlerts();
      if (ok) update({ notify: true, muted: false });
      setFeedback(
        ok
          ? 'Recordatorios activados para este perfil.'
          : 'El dispositivo conservó tus permisos. Puedes consultar los avisos en la app.'
      );
    } catch {
      setFeedback('Los avisos siguen disponibles en Familia.');
    }
  };
  const saveProfile = (profile) => {
    if (screen === 'add') {
      const m = newMember(randomUUID(), profile.childName, profile.birthDate, member.profile);
      m.profile = { ...m.profile, ...profile };
      setStore((s) => ({ ...s, family: { ...s.family, active: m.id, members: [...s.family.members, m] } }));
    } else update((m) => ({ ...m, profile: { ...m.profile, ...profile } }));
    home();
  };
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.ivory }}>
        <StatusBar barStyle="dark-content" />
        {authEnabled && cloudEnabled && <CloudSync store={store} onRemote={setStore} />}
        {diskError && (
          <Text accessibilityLiveRegion="polite" style={{ backgroundColor: palette.blush, padding: 8 }}>
            Este dispositivo no pudo guardar los últimos cambios.
          </Text>
        )}
        {authEnabled && screen === 'home' && <AuthBar />}
        {screen === 'home' && (
          <Home
            child={child}
            stage={stage}
            childrenList={childrenList}
            onSelectChild={(id) => setStore((s) => ({ ...s, family: { ...s.family, active: id } }))}
            onProfile={() => setScreen('profile')}
            onAction={openAction}
            onExplore={() => setScreen('stages')}
          />
        )}
        {(screen === 'profile' || screen === 'add') && (
          <Settings
            key={member.id + screen}
            member={member}
            creating={screen === 'add'}
            notify={member.notify && !member.muted}
            pending={feedback}
            onNotifications={toggleAlerts}
            onTools={() => openTools('perfil')}
            onAdd={() => setScreen('add')}
            onSave={saveProfile}
            onBack={home}
          />
        )}
        {screen === 'stages' && (
          <StageList stage={stage} onBack={home} onEdit={() => setScreen('profile')} />
        )}
        {screen === 'ask' && (
          <Ask
            member={member}
            stage={stage}
            onUpdate={update}
            onAction={openAction}
            onBack={home}
            onTools={() => openTools('hoy')}
          />
        )}
        {screen === 'activity' && (
          <ScrollView
            key={member.id + action}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}
          >
            <Activities
              member={member}
              action={action}
              childrenProfiles={childrenList}
              stage={stage}
              onUpdate={update}
              onOpenTools={openTools}
              onBack={home}
            />
          </ScrollView>
        )}
        {screen === 'tools' && <Tools route={route} store={store} onChange={receive} onBack={home} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
