import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { DAYS, ZONES } from '../demo-data.js';
import { STAGES, FAMILY_PRIORITIES, stageForChild } from '../growth.js';
import { Field } from './activities/controls';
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
export function Action({
  children, onPress, selected, primary = false, label, expanded, disabled = false,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, expanded, disabled }}
      aria-pressed={selected}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: disabled ? 0.6 : pressed ? 0.78 : 1,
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
  const [routineOpen, setRoutineOpen] = useState(false);
  const [homeZone, setHomeZone] = useState(member.profile.homeZone);
  const [workZone, setWorkZone] = useState(member.profile.workZone);
  const [schedule, setSchedule] = useState(member.profile.schedule);
  const [usesIMSS, setUsesIMSS] = useState(member.profile.usesIMSS !== false);
  const [error, setError] = useState(null);
  const fields = useRef({});
  useEffect(() => {
    if (error) fields.current[error.field]?.focus();
  }, [error]);
  function field(key, label, value, update, options) {
    const message = error?.field === key ? error.message : '';
    return (
      <View key={key} style={{ gap: 4 }}>
        <Field
          {...options}
          ref={(input) => {
            fields.current[key] = input;
          }}
          label={label}
          value={value}
          aria-invalid={!!message}
          aria-describedby={message ? 'profile-field-error' : undefined}
          accessibilityHint={message || undefined}
          onChangeText={(text) => {
            if (message) setError(null);
            update(text);
          }}
        />
        {!!message && (
          <Text nativeID="profile-field-error" accessibilityRole="alert" style={layout.body}>
            {message}
          </Text>
        )}
      </View>
    );
  }
  const save = () => {
    if (!name.trim()) {
      setError({ field: 'name', message: 'Escribe un nombre o apodo.' });
      return;
    }
    if (stageForChild({ birthDate: birth.trim() }).ageMonths === null) {
      setError({ field: 'birth', message: 'Escribe la fecha en formato AAAA-MM-DD, de hoy o anterior.' });
      return;
    }
    const invalidDay = DAYS.find(({ key }) => !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(schedule[key]));
    if (invalidDay) {
      setRoutineOpen(true);
      setError({
        field: invalidDay.key,
        message: 'Escribe la hora de entrada en formato de 24 horas, por ejemplo 08:30.',
      });
      return;
    }
    const draft = {
      childName: name.trim(),
      birthDate: birth.trim(),
      stageOverride: manual || null,
      familyPriority: priority,
      homeZone,
      workZone,
      schedule,
      usesIMSS,
    };
    if (creating || !syncPanel) return onSave(draft);

    const opened = openedProfile.current;
    const current = member.profile;
    const patch = {};
    const editedTimes = {};
    let conflict = false;
    // Compare the individual weekdays so edits to different days can both be saved.
    function capture(target, key, value, initialValue, currentValue) {
      if ((value ?? '') === (initialValue ?? '')) return;
      if ((currentValue ?? '') !== (initialValue ?? '') && currentValue !== value) conflict = true;
      target[key] = value;
    }
    for (const [key, value] of Object.entries(draft)) {
      if (key === 'schedule') continue;
      if (key === 'usesIMSS') capture(patch, key, value, opened.usesIMSS !== false, current.usesIMSS !== false);
      else capture(patch, key, value, opened[key], current[key]);
    }
    for (const { key } of DAYS) capture(editedTimes, key, schedule[key], opened.schedule[key], current.schedule[key]);
    if (conflict) {
      setError({ field: 'profile', message: 'Este perfil cambió en otro dispositivo. Vuelve a abrirlo para revisar el cambio antes de guardar.' });
      return;
    }
    if (Object.keys(editedTimes).length) patch.schedule = editedTimes;
    onSave(patch);
  };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={layout.scroll}>
      <Action onPress={onBack}>‹ Volver a Hoy</Action>
      <Text accessibilityRole="header" style={layout.heading}>
        {creating ? 'Agregar a la familia' : 'Perfil de ' + member.profile.childName}
      </Text>
      <View style={layout.card}>
        {field('name', 'Nombre o apodo', name, setName, { maxLength: 60 })}
        {field('birth', 'Fecha de nacimiento', birth, setBirth, {
          placeholder: 'AAAA-MM-DD', autoCorrect: false, maxLength: 10,
        })}
      </View>
      <View style={layout.card}>
        <Action expanded={routineOpen} onPress={() => setRoutineOpen(!routineOpen)}>
          Horarios, zonas y servicio médico
        </Action>
        {routineOpen && (
          <>
            {[
              ['Zona de casa', 'Casa en ', homeZone, setHomeZone],
              ['Zona de trabajo', 'Trabajo en ', workZone, setWorkZone],
            ].map(([title, prefix, value, change]) => (
              <View key={title} style={{ gap: 8 }}>
                <Text style={layout.label}>{title}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {ZONES.map((zone) => (
                    <Action key={zone} label={prefix + zone} selected={value === zone} onPress={() => change(zone)}>
                      {zone}
                    </Action>
                  ))}
                </View>
              </View>
            ))}
            <Text style={layout.label}>Entrada al trabajo</Text>
            <Text style={layout.muted}>Usa el formato de 24 horas.</Text>
            {DAYS.map(({ key, label }) =>
              field(
                key,
                'Entrada del ' + label.toLowerCase(),
                schedule[key],
                (time) => setSchedule((previous) => ({ ...previous, [key]: time })),
                { maxLength: 5, placeholder: '07:00', autoCorrect: false }
              )
            )}
            <View style={{ minHeight: 44, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Text style={[layout.label, { flex: 1 }]}>Usamos el IMSS como servicio médico</Text>
              <Switch accessibilityLabel="Usamos el IMSS como servicio médico" value={usesIMSS}
                onValueChange={setUsesIMSS} trackColor={{ true: p.lavender, false: p.muted }} />
            </View>
          </>
        )}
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
        <Action expanded={choosing} onPress={() => setChoosing(!choosing)}>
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
      {error?.field === 'profile' && <Text accessibilityRole="alert" style={layout.body}>{error.message}</Text>}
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
          <Action onPress={onTools}>Abrir herramientas y datos guardados</Action>
        </View>
      )}
    </ScrollView>
  );
}
