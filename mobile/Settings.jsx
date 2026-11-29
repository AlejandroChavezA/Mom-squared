import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { STAGES, FAMILY_PRIORITIES, stageForChild } from '../growth.js';
import { fonts, palette as p } from './theme';

export const layout = {
  scroll: {
    paddingHorizontal: 20,
    paddingVertical: 18,
    width: '100%',
    maxWidth: 660,
    alignSelf: 'center',
    gap: 16,
  },
  heading: { fontFamily: fonts.heading, color: p.charcoal, fontSize: 29, lineHeight: 38 },
  body: { fontFamily: fonts.body, color: p.charcoal, lineHeight: 23, fontSize: 15 },
  muted: { fontFamily: fonts.body, color: p.muted, lineHeight: 22, fontSize: 14 },
  card: {
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.surface,
    gap: 12,
  },
  label: { fontFamily: fonts.strong, color: p.charcoal, fontSize: 15 },
  input: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: p.charcoal,
    borderWidth: 1,
    borderColor: p.lilac,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
    minHeight: 46,
    backgroundColor: 'white',
  },
};
export function Action({ children, onPress, selected = false, primary = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: pressed ? 0.78 : 1,
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        backgroundColor: primary ? p.salmon : selected ? p.lavender : p.surface,
        borderColor: primary ? p.salmon : selected ? p.lavender : p.line,
      })}
    >
      <Text
        style={{
          fontFamily: fonts.strong,
          color: primary ? p.charcoal : selected ? 'white' : p.lavender,
          fontSize: 15,
        }}
      >
        {children}
      </Text>
    </Pressable>
  );
}
export function StageList({ stage, onBack, onEdit }) {
  return (
    <ScrollView contentContainerStyle={layout.scroll}>
      <Action onPress={onBack}>‹ Volver a Hoy</Action>
      <Text accessibilityRole="header" style={layout.heading}>
        Sus etapas
      </Text>
      <Text style={layout.body}>
        La fecha de nacimiento orienta las sugerencias. Si ya empezó otra etapa, puedes elegirla en su
        perfil.
      </Text>
      {STAGES.map((s) => (
        <View
          key={s.id}
          style={[layout.card, s.id === stage.id && { borderColor: p.lavender, borderWidth: 2 }]}
        >
          <Text style={layout.muted}>
            {s.ageBand}
            {s.id === stage.id ? ' · Etapa actual' : ''}
          </Text>
          <Text style={{ ...layout.label, fontSize: 19 }}>{s.title}</Text>
          <Text style={layout.body}>{s.summary}</Text>
        </View>
      ))}
      <Action primary onPress={onEdit}>
        Ajustar la etapa
      </Action>
    </ScrollView>
  );
}
export function Settings({
  member,
  creating,
  onSave,
  onAdd,
  onBack,
  onTools,
  onNotifications,
  notify,
  pending,
  syncPanel,
}) {
  const openedProfile = useRef(member.profile);
  const [name, setName] = useState(creating ? '' : member.profile.childName);
  const [birth, setBirth] = useState(creating ? '' : member.profile.birthDate);
  const [manual, setManual] = useState(creating ? '' : member.profile.stageOverride || '');
  const [priority, setPriority] = useState(creating ? '' : member.profile.familyPriority || '');
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState('');
  const save = () => {
    if (!name.trim()) {
      setError('Escribe un nombre o apodo.');
      return;
    }
    if (stageForChild({ birthDate: birth.trim() }).ageMonths === null) {
      setError('Escribe una fecha válida en formato AAAA-MM-DD que ya haya pasado.');
      return;
    }
    const draft = {
      childName: name.trim(),
      birthDate: birth.trim(),
      stageOverride: manual || null,
      familyPriority: priority,
    };
    if (creating || !syncPanel) return onSave(draft);
    // Keep a remote edit to any field mamá left untouched while her form was open.
    const changed = Object.entries(draft).filter(([key, value]) => (value || '') !== (openedProfile.current[key] || ''));
    if (changed.some(([key, value]) => (member.profile[key] || '') !== (openedProfile.current[key] || '') &&
      (member.profile[key] || '') !== (value || ''))) {
      setError('Este perfil cambió en otro dispositivo. Vuelve a abrirlo para revisar el cambio antes de guardar.');
      return;
    }
    onSave(Object.fromEntries(changed));
  };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={layout.scroll}>
      <Action onPress={onBack}>‹ Volver a Hoy</Action>
      <Text accessibilityRole="header" style={layout.heading}>
        {creating ? 'Agregar a la familia' : 'Perfil de ' + member.profile.childName}
      </Text>
      <View style={layout.card}>
        <Text style={layout.label}>Nombre o apodo</Text>
        <TextInput
          accessibilityLabel="Nombre o apodo"
          value={name}
          onChangeText={setName}
          maxLength={60}
          style={layout.input}
        />
        <Text style={layout.label}>Fecha de nacimiento</Text>
        <TextInput
          accessibilityLabel="Fecha de nacimiento"
          value={birth}
          onChangeText={setBirth}
          placeholder="AAAA-MM-DD"
          placeholderTextColor={p.muted}
          autoCorrect={false}
          maxLength={10}
          style={layout.input}
        />
      </View>
      <View style={layout.card}>
        <Text style={layout.label}>¿En qué etapa está?</Text>
        <Action selected={!manual} onPress={() => setManual('')}>
          Automática por fecha de nacimiento
        </Action>
        {STAGES.map((s) => (
          <Action key={s.id} selected={manual === s.id} onPress={() => setManual(s.id)}>
            {s.title}
          </Action>
        ))}
        {!!manual && (
          <Text style={layout.muted}>
            Mantendremos esta etapa hasta que elijas otra o vuelvas a seguimiento automático.
          </Text>
        )}
      </View>
      <View style={layout.card}>
        <Text style={layout.label}>Mi prioridad con {name.trim() || 'este perfil'}</Text>
        <Action onPress={() => setChoosing(!choosing)}>
          {FAMILY_PRIORITIES.find((p) => p.id === priority)?.label || 'Sugerencias por etapa'} · Cambiar
        </Action>
        {choosing && (
          <>
            {[{ id: '', label: 'Sugerencias por etapa' }, ...FAMILY_PRIORITIES].map((p) => (
              <Action
                key={p.id}
                selected={p.id === priority}
                onPress={() => {
                  setPriority(p.id);
                  setChoosing(false);
                }}
              >
                {p.label}
              </Action>
            ))}
          </>
        )}
      </View>
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={layout.body}>
          {error}
        </Text>
      )}
      <Action primary onPress={save}>
        {creating ? 'Crear perfil' : 'Guardar cambios'}
      </Action>
      {!creating && (syncPanel || <Text style={layout.muted}>Tu familia se guarda en este dispositivo.</Text>)}
      {!creating && (
        <View style={layout.card}>
          <Action onPress={onAdd}>Agregar otro hijo o hija</Action>
          <Action onPress={onNotifications}>
            {notify ? 'Silenciar avisos de este perfil' : 'Activar recordatorios escolares'}
          </Action>
          {!!pending && (
            <Text accessibilityLiveRegion="polite" style={layout.muted}>
              {pending}
            </Text>
          )}
          <Action onPress={onTools}>Horarios, zonas y datos guardados</Action>
        </View>
      )}
    </ScrollView>
  );
}
