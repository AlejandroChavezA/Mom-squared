import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { DAYS } from '../demo-data.js';
import { readSchedule } from '../si/schedule.mjs';
import { backendURL } from './backend';
import { Action, layout } from './Settings';
import { palette as p } from './theme';

export default function Ask({ stage, member, onUpdate, onAction, onBack, onTools }) {
  const [value, setValue] = useState(''),
    [result, setResult] = useState(null),
    [busy, setBusy] = useState(false);
  const ask = async () => {
    const text = value.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const normalized = text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const local = readSchedule(text);
      let parsed = local;
      const url = backendURL();
      if (
        url &&
        (local.question ||
          Object.keys(local.changes).length ||
          /horario|jornada|turno|trabajo/.test(normalized))
      ) {
        try {
          const r = await fetch(url + '/api/interpret', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
            signal: AbortSignal.timeout(18000),
          });
          if (r.ok) parsed = await r.json();
        } catch {
          /* Las reglas también funcionan sin red. */
        }
      }
      if (parsed.question) {
        setResult({ text: parsed.question });
        return;
      }
      const changes = Object.fromEntries(
        DAYS.filter(
          (d) =>
            /^([01]\d|2[0-3]):[0-5]\d$/.test(parsed.changes?.[d.key]) &&
            parsed.changes[d.key] !== member.profile.schedule[d.key]
        ).map((d) => [d.key, parsed.changes[d.key]])
      );
      if (Object.keys(changes).length) {
        setResult({
          text: Object.entries(changes)
            .map(([k, t]) => DAYS.find((x) => x.key === k).label + ' · ' + t)
            .join('\n'),
          changes,
          source:
            parsed.mode === 'model'
              ? 'alfre.si interpretó este horario.'
              : 'Interpretado con las reglas de horarios.',
        });
        return;
      }
      let id;
      if (/guarderia/.test(normalized)) id = 'guarderias';
      else if (/tramite|imss/.test(normalized)) id = 'tramites';
      else if (/aviso|escuela|recog/.test(normalized)) id = 'escuela';
      else if (/kinder|preinscrip|preescolar/.test(normalized)) id = 'preescolar';
      else if (/jugar|juego|actividad/.test(normalized))
        id = stage.actions.some((a) => a.id === 'juego') ? 'juego' : 'aprendizaje';
      else if (/que sigue|siguiente|que puedo|etapa/.test(normalized)) id = stage.actions[0]?.id;
      const item = stage.actions.find((a) => a.id === id);
      if (item) {
        setResult({
          text: item.detail,
          label: item.title,
          action: id,
          source: 'Se sugiere por la etapa de ' + member.profile.childName + ' · ' + stage.title + '.',
        });
        return;
      }
      if (id) {
        setResult({
          text: 'Puedes abrir este tema cuando lo necesites.',
          action: id,
          label:
            'Abrir ' +
            ({
              guarderias: 'guarderías',
              tramites: 'trámites',
              escuela: 'avisos escolares',
              preescolar: 'preinscripción',
              aprendizaje: 'aprendizaje',
            }[id] || 'actividad'),
        });
        return;
      }
      setResult({
        text: 'Aún me faltan datos para responderte. Puedes conservar la pregunta para retomarla.',
        question: text,
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={layout.scroll}>
      <Action onPress={onBack}>‹ Volver a Hoy</Action>
      <Text accessibilityRole="header" style={layout.heading}>
        Hablar con alfre.si
      </Text>
      <Text style={layout.muted}>
        La SI de Mom² · {member.profile.childName} · {stage.title}
      </Text>
      <TextInput
        multiline
        accessibilityLabel="Tu pregunta para alfre.si"
        placeholder="¿Qué sigue en esta etapa?"
        placeholderTextColor={p.muted}
        value={value}
        maxLength={1200}
        onChangeText={(v) => {
          setValue(v);
          setResult(null);
        }}
        style={[layout.input, { minHeight: 95, textAlignVertical: 'top' }]}
      />
      <Action primary onPress={ask}>
        {busy ? 'Revisando…' : 'Enviar pregunta'}
      </Action>
      {!!result && (
        <View style={layout.card}>
          <Text accessibilityLiveRegion="polite" style={layout.body}>
            {result.text}
          </Text>
          {!!result.source && <Text style={layout.muted}>{result.source}</Text>}
          {result.changes && (
            <Action
              primary
              onPress={() => {
                onUpdate((m) => ({
                  ...m,
                  profile: { ...m.profile, schedule: { ...m.profile.schedule, ...result.changes } },
                }));
                setResult({ text: 'Horario actualizado.' });
              }}
            >
              Confirmar horario
            </Action>
          )}
          {result.action && <Action onPress={() => onAction(result.action)}>{result.label}</Action>}
          {result.question && (
            <Action
              onPress={() => {
                onUpdate((m) => ({ ...m, openQuestion: result.question }));
                setResult({ text: 'Tu pregunta está guardada.' });
              }}
            >
              Guardar pregunta
            </Action>
          )}
        </View>
      )}
      {!!member.openQuestion && (
        <View style={layout.card}>
          <Text style={layout.label}>Pregunta pendiente</Text>
          <Text style={layout.body}>{member.openQuestion}</Text>
          <Action
            onPress={() => {
              setValue(member.openQuestion);
              setResult(null);
            }}
          >
            Retomar pregunta
          </Action>
          <Action onPress={() => onUpdate((m) => ({ ...m, openQuestion: '' }))}>Borrar pregunta</Action>
        </View>
      )}
      <Action onPress={onTools}>Abrir dictado y consultas con seguimiento</Action>
    </ScrollView>
  );
}
