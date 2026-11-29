import React from 'react';
import { Text, View } from 'react-native';
import { Gardens, Game, Outing, Paperwork } from './activities/Care.jsx';
import { Checklist, Notices, Relay } from './activities/School.jsx';
import { Button, Copy, ui } from './activities/controls.jsx';

const titles = {
  guarderias: 'Guarderías',
  tramites: 'Mis trámites',
  juego: 'Sus pequeños estrenos',
  preescolar: 'Llegar al kínder',
  escuela: 'Escuela',
  relevo: 'Relevo en 30 segundos',
  salida: 'La salida de casa',
  aprendizaje: 'Aprendemos juntos',
  autonomia: 'Más autonomía',
  familia: 'Avisos y relevo',
};
export default function Activities({
  action,
  stage,
  member,
  childrenProfiles,
  onUpdate,
  onOpenTools,
  onBack,
  backLabel = '‹ Volver a Hoy',
}) {
  if (!member?.profile) return null;
  const props = { member, stage, action, childrenProfiles, onUpdate };
  const checklist = ['preescolar', 'escuela', 'aprendizaje', 'autonomia'].includes(action);
  return (
    <View key={[member.id, stage?.id, action].join('/')} style={ui.page}>
      <Button kind="quiet" onPress={onBack}>
        {backLabel}
      </Button>
      <View style={ui.stack}>
        <Text accessibilityRole="header" style={ui.title}>
          {titles[action] || 'Herramientas de familia'}
        </Text>
        <Copy muted>{member.profile.childName}</Copy>
      </View>
      {action === 'guarderias' && <Gardens {...props} />}
      {action === 'tramites' && <Paperwork {...props} />}
      {action === 'juego' && <Game {...props} />}
      {action === 'salida' && <Outing {...props} />}
      {['escuela', 'familia'].includes(action) && <Notices {...props} />}
      {checklist && <Checklist {...props} />}
      {action === 'preescolar' && <Notices {...props} />}
      {['relevo', 'familia'].includes(action) && <Relay {...props} />}
      <Button
        onPress={() =>
          onOpenTools?.(action === 'guarderias' ? 'guarderias' : action === 'tramites' ? 'hoy' : 'familia')
        }
      >
        Abrir todas las herramientas
      </Button>
    </View>
  );
}
