import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { DAYS } from '../../demo-data.js';
import { STAGES, FAMILY_PRIORITIES } from '../../growth.js';
import { TASKS } from '../../planner.js';
import { Action, layout } from '../Settings';

const stageName = key => STAGES.find(stage => stage.id === key)?.title || 'Automática por edad';
const listNames = { escuela: 'Preparación escolar', aprendizaje: 'Aprendizaje', autonomia: 'Autonomía' };
const dayFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const day = date => dayFormat.format(new Date(date + 'T12:00:00Z'));

function confirmedTime(value) {
  const instant = new Date(value);
  return Number.isNaN(instant.getTime()) ? value : instant.toLocaleString('es-MX');
}

function readableFields(record, other) {
  const { profile, schoolNotices } = record;
  const fields = new Map();
  const add = (key, label, value) => fields.set(key, { label, value });
  add('name', 'Nombre', profile.childName);
  add('birth', 'Fecha de nacimiento', day(profile.birthDate));
  add('stage', 'Etapa', stageName(profile.stageOverride));
  add('priority', 'Prioridad', FAMILY_PRIORITIES.find(p => p.id === profile.familyPriority)?.label || 'Sugerencias por etapa');
  add('home', 'Zona de casa', profile.homeZone);
  add('work', 'Zona del trabajo', profile.workZone);
  add('imss', 'Usa el IMSS', profile.usesIMSS ? 'Sí' : 'No');
  for (const { key, label } of DAYS) add('hour:' + key, 'Entrada al trabajo · ' + label, profile.schedule[key]);
  for (const task of TASKS) {
    const state = record.tasks[task.id];
    add('task:' + task.id, task.title, state === 'done' ? 'Completado' : state === 'snoozed' ? 'Pospuesto' : 'Pendiente');
  }
  for (const [key, value] of Object.entries(record.growthPlans)) add('plan:' + key, 'Acuerdo de ' + listNames[key].toLowerCase(), value || 'Sin acuerdo');
  for (const [key, items] of Object.entries(record.checklists)) {
    const [kind, stage] = key.split('-');
    const label = listNames[kind] + ' · ' + stageName(stage);
    const otherItems = other.checklists[key] || [];
    if (items.length === otherItems.length && items.some((item, index) => item.id !== otherItems[index].id))
      add('order:' + key, 'Orden de pasos · ' + label, items.map(item => item.text).join(' → '));
    for (const item of items) add('step:' + key + ':' + item.id, label, item.text + (item.done ? ' · Completado' : ' · Pendiente'));
  }
  for (const notice of schoolNotices.actions) {
    const label = notice.kind === 'salida' ? 'Aviso de salida' : 'Encargo escolar';
    add('notice:' + notice.id, label, [day(notice.date), notice.instruction, notice.gate && 'Puerta ' + notice.gate].filter(Boolean).join(' · '));
  }
  const otherDocs = new Set(other.schoolNotices.documents.map(doc => doc.id));
  for (const doc of schoolNotices.documents) {
    add('doc:' + doc.id, 'Mensaje de la escuela', [day(doc.receivedOn), doc.source, doc.original].join(' · '));
    if (otherDocs.has(doc.id)) {
      add('evidence:' + doc.id, 'Frase de origen', doc.observation.evidence);
      add('review:' + doc.id, 'Instrucción confirmada', [day(doc.observation.date), doc.observation.instruction, doc.observation.gate && 'Puerta ' + doc.observation.gate].filter(Boolean).join(' · '));
      add('time:' + doc.id, 'Confirmación del aviso', confirmedTime(doc.confirmation.at));
    }
  }
  return fields;
}

function differences(local, remote) {
  if (!local || !remote) {
    const label = record => record ? 'Conservar el perfil de ' + record.profile.childName : 'Perfil eliminado';
    return [{ key: 'profile', label: 'Perfil completo', local: label(local), remote: label(remote) }];
  }
  const device = readableFields(local, remote);
  const account = readableFields(remote, local);
  const rows = [];
  for (const key of new Set([...device.keys(), ...account.keys()])) {
    const a = device.get(key), b = account.get(key);
    if (a?.value !== b?.value) rows.push({
      key, label: (a || b).label, local: a?.value ?? 'Sin registro', remote: b?.value ?? 'Sin registro',
    });
  }
  return rows;
}

function ChildConflict({ local, remote }) {
  const [expanded, setExpanded] = useState(false);
  const rows = differences(local, remote);
  const name = local?.profile.childName || remote?.profile.childName;
  const canExpand = rows.length > 3 || rows.some(row => row.local.length > 140 || row.remote.length > 140);
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={layout.label}>{name}</Text>
    {!rows.length && <Text style={layout.muted}>Los campos visibles coinciden. Las copias difieren en el historial de confirmación o en el orden de los registros.</Text>}
    {(expanded ? rows : rows.slice(0, 3)).map(row => <View key={row.key} style={{ gap: 2 }}>
      <Text style={layout.label}>{row.label}</Text>
      <Text numberOfLines={expanded ? undefined : 3} style={layout.body}>Dispositivo · {row.local}</Text>
      <Text numberOfLines={expanded ? undefined : 3} style={layout.body}>Cuenta · {row.remote}</Text>
    </View>)}
    {canExpand && <Action onPress={() => setExpanded(v => !v)}>
      {expanded ? 'Ver menos detalles' : 'Ver todos los detalles de ' + name}
    </Action>}
  </View>;
}

export default function ConflictDetails({ view }) {
  return view.conflicts.map(id => <ChildConflict key={id} local={view.records[id]} remote={view.remoteConflicts[id]} />);
}
