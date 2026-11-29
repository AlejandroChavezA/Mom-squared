import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Platform,
  Pressable,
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
import { Button, Copy, Heading } from './activities/controls';
import Home from './Home';
import BottomNav from './BottomNav';
import Family from './Family';
import Agenda from './Agenda';
import AgendaPreview from './AgendaPreview';
import Memories from './Memories';
import AccountFamily, { SignedOut } from './sync/AccountFamily';
import Activities from './Activities';
import Tools from './Tools';
import Ask from './Ask';
import { Settings, StageList } from './Settings';
import { palette, useMomFonts } from './theme';
import { requestAlerts, syncAlerts } from './alerts';
import AuthBar from './AuthBar';
import Employment from './jobs/Employment';

export default function App({ familyConnection, onSignIn, authEnabled = false } = {}) {
  if (familyConnection === null) return <SignedOut onSignIn={onSignIn} />;
  if (familyConnection) return <AccountFamily key={JSON.stringify([familyConnection.familyId, familyConnection.sessionKey])}
    connection={familyConnection} FamilyApp={FamilyApp} authEnabled={authEnabled} />;
  return <FamilyApp authEnabled={authEnabled} />;
}

function FamilyApp({ account, authEnabled = false }) {
  const [deviceStore, setDeviceStore] = useState(null),
    [screen, setScreen] = useState('home'),
    [route, setRoute] = useState('familia');
  const [action, setAction] = useState(''),
    [today, setToday] = useState(dateKey),
    [feedback, setFeedback] = useState(''),
    [diskError, setDiskError] = useState(false);
  const [readError, setReadError] = useState(false);
  const [section, setSection] = useState('hoy');
  const [agendaDate, setAgendaDate] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [jobsOrigin, setJobsOrigin] = useState('home');
  const [readAttempt, setReadAttempt] = useState(0);
  const [writeAttempt, setWriteAttempt] = useState(0);
  const [fontsReady, fontError] = useMomFonts();
  const writes = useRef(Promise.resolve());
  const lastSaved = useRef(null);
  const store = account ? account.store : deviceStore;
  const setStore = account ? account.update : setDeviceStore;
  const linked = Boolean(account);
  useEffect(() => {
    if (linked) return;
    let live = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(MOBILE_KEY);
        const browser = raw === null && Platform.OS === 'web' ? globalThis.localStorage : undefined;
        const restored = restoreStore(raw, browser);
        if (live) {
          if (raw !== null) lastSaved.current = restored;
          setDeviceStore(restored);
        }
      } catch {
        if (live) setReadError(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [linked, readAttempt]);
  useEffect(() => {
    if (linked || !store || store === lastSaved.current) return;
    let live = true;
    writes.current = writes.current
      .then(() => AsyncStorage.setItem(MOBILE_KEY, JSON.stringify(store)))
      .then(() => {
        lastSaved.current = store;
        if (live) setDiskError(false);
      })
      .catch(() => {
        if (live) setDiskError(true);
      });
    return () => {
      live = false;
    };
  }, [store, linked, writeAttempt]);
  useEffect(() => {
    if (store) syncAlerts(store.family).catch(() => {});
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
  const home = useCallback(() => {
    setFeedback('');
    setSection('hoy');
    setScreen('home');
  }, []);
  const back = useCallback(() => {
    if (screen === 'employment' && selectedJob) setSelectedJob(null);
    else if (screen === 'employment') setScreen(jobsOrigin);
    else if (screen === 'agendaSchool') setScreen('agenda');
    else if (screen === 'tools' && section === 'guarderias') setScreen('activity');
    else if (screen === 'tools' && section === 'perfil') setScreen('profile');
    else if (section === 'familia' && screen !== 'family') setScreen('family');
    else home();
  }, [screen, section, home, selectedJob, jobsOrigin]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'home') return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [screen, back]);
  const receiveTool = account?.receiveTool;
  const receive = useCallback((key, value, previous) => {
    if (receiveTool) return receiveTool(key, value, previous);
    setStore(s => s ? applyToolChange(s, key, value) : s);
  }, [receiveTool, setStore]);
  const selectChild = (id) =>
    setStore((s) => s.family.active === id ? s : { ...s, family: { ...s.family, active: id } });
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
  if ((!fontsReady && !fontError) || (!store && !readError))
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: palette.ivory }}>
        <ActivityIndicator accessibilityLabel="Abriendo Mom²" color={palette.lavender} />
      </View>
    );
  if (readError)
    return (
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: palette.ivory, justifyContent: 'center' }}>
          <View style={{ padding: 24, gap: 14 }}>
            <Heading>No se pudo abrir tu familia</Heading>
            <Copy>Vuelve a intentar la lectura de los perfiles guardados en este dispositivo.</Copy>
            <Button
              kind="primary"
              onPress={() => {
                setReadError(false);
                setReadAttempt((n) => n + 1);
              }}
            >
              Reintentar lectura
            </Button>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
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
  const selectTab = (tab) => {
    setFeedback('');
    setSection(tab);
    if (tab === 'guarderias') setAction('guarderias');
    setScreen({ hoy: 'home', guarderias: 'activity', familia: 'family', perfil: 'profile' }[tab]);
  };
  const backLabel = section === 'familia' ? '‹ Volver a Familia' : '‹ Volver a Hoy';
  const openAgenda = (date = today) => {
    setAgendaDate(date);
    setScreen('agenda');
  };
  const openTools = (tab = 'familia') => {
    setRoute(tab);
    setScreen('tools');
  };
  const openAction = (id) => {
    if (id === 'empleo') {
      setJobsOrigin(screen);
      setSelectedJob(null);
      setScreen('employment');
      return;
    }
    if (id === 'guarderias') {
      selectTab('guarderias');
      return;
    }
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
    } else update((m) => ({
      ...m,
      profile: { ...m.profile, ...profile, schedule: { ...m.profile.schedule, ...profile.schedule } },
    }));
    home();
  };
  return (
    <SafeAreaProvider>
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: palette.ivory }}>
        <StatusBar barStyle="dark-content" />
        {diskError && (
          <View style={{ backgroundColor: palette.blush, padding: 10, gap: 6 }}>
            <Text accessibilityLiveRegion="polite">
              Tus últimos cambios siguen en esta sesión. Vuelve a guardarlos antes de cerrar Mom².
            </Text>
            <Button onPress={() => setWriteAttempt((n) => n + 1)}>Reintentar guardado</Button>
          </View>
        )}
        {!!account?.hint && screen !== 'profile' && (
          <Pressable accessibilityRole="button" onPress={() => selectTab('perfil')}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, backgroundColor: palette.blush }}>
            <Text accessibilityLiveRegion="polite">{account.hint}</Text>
          </Pressable>
        )}
        {authEnabled && !account && screen === 'home' && <AuthBar />}
        <View style={{ flex: 1, minHeight: 0 }}>
          {screen === 'home' && (
            <Home
              child={child}
              stage={stage}
              childrenList={childrenList}
              onSelectChild={selectChild}
              onProfile={() => selectTab('perfil')}
              today={today}
              onAgenda={() => openAgenda()}
              agendaPreview={<AgendaPreview member={member} today={today} onOpen={openAgenda} />}
              onMemories={() => setScreen('memories')}
              onAction={openAction}
              onExplore={() => setScreen('stages')}
            />
          )}
          {screen === 'family' && (
            <Family family={family} member={member} onSelectChild={selectChild}
              onAgenda={() => openAgenda()} onMemories={() => setScreen('memories')}
              onSchool={() => openAction('escuela')} onTools={() => openTools('familia')} />
          )}
          {screen === 'agenda' && (
            <Agenda key={member.id} member={member} today={today} initialDate={agendaDate || today}
              onUpdate={update} onBack={back} backLabel={backLabel} onSchool={(day) => {
                setAgendaDate(day);
                setAction('escuela');
                setScreen('agendaSchool');
              }} />
          )}
          {screen === 'memories' && (
            <Memories key={member.id} member={member} today={today} onUpdate={update} onBack={back} backLabel={backLabel} />
          )}
          {(screen === 'profile' || screen === 'add') && (
            <Settings
              key={member.id + screen}
              member={member}
              creating={screen === 'add'}
              syncPanel={account?.panel}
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
            <StageList stage={stage} onBack={home} onEdit={() => selectTab('perfil')} />
          )}
          {(screen === 'ask' || (screen === 'employment' && jobsOrigin === 'ask')) && (
            <View style={{ flex: 1, display: screen === 'ask' ? 'flex' : 'none' }}>
              <Ask
                member={member}
                stage={stage}
                onUpdate={update}
                onAction={openAction}
                onBack={home}
                onTools={() => openTools('hoy')}
              />
            </View>
          )}
          {screen === 'employment' && (
            <Employment selectedJob={selectedJob} onEvaluate={setSelectedJob} onBack={back} />
          )}
          {(screen === 'activity' || screen === 'agendaSchool') && (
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
                backLabel={screen === 'agendaSchool' ? '‹ Volver a la agenda' : backLabel}
                onBack={back}
              />
            </ScrollView>
          )}
          {screen === 'tools' && <Tools route={route} store={store} linked={linked} onChange={receive} onBack={back} />}
        </View>
        <BottomNav active={section} onSelect={selectTab} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
