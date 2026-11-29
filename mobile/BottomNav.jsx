import React, { useRef } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, palette } from './theme';

const destinations = [
  { id: 'hoy', title: 'Hoy' },
  { id: 'guarderias', title: 'Guarderías', icon: require('./assets/icons/care.png') },
  { id: 'familia', title: 'Familia', icon: require('./assets/icons/plan.png') },
  { id: 'perfil', title: 'Mi perfil', icon: require('./assets/icons/person.png') },
];

function Sun({ color }) {
  return (
    <View accessible={false} aria-hidden importantForAccessibility="no-hide-descendants" style={styles.sun}>
      <View style={[styles.sunCenter, { borderColor: color }]} />
      {[0, 45, 90, 135].map((angle) => (
        <View key={angle} style={[styles.sunAxis, { transform: [{ rotate: angle + 'deg' }] }]}>
          <View style={[styles.ray, { backgroundColor: color }]} />
          <View style={[styles.ray, { backgroundColor: color }]} />
        </View>
      ))}
    </View>
  );
}

export default function BottomNav({ active, onSelect }) {
  const refs = useRef([]);
  const activeIndex = destinations.findIndex((tab) => tab.id === active);
  const groupProps = Platform.OS === 'ios'
    ? { accessible: false }
    : { accessibilityRole: 'tablist', accessibilityLabel: 'Navegación principal' };

  function navigateWithKeyboard(event, index) {
    const count = destinations.length;
    const position = {
      ArrowLeft: (index + count - 1) % count,
      ArrowRight: (index + 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (position === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    refs.current[position]?.focus();
    onSelect(destinations[position].id);
  }

  return (
    <View style={styles.bar}>
      <View {...groupProps} style={styles.row}>
        {destinations.map(({ id, title, icon }, index) => {
          const selected = id === active;
          const color = selected ? palette.ivory : palette.lavender;
          const keyboard = Platform.OS === 'web' ? {
            'aria-selected': selected,
            tabIndex: index === Math.max(0, activeIndex) ? 0 : -1,
            onKeyDown: (event) => navigateWithKeyboard(event, index),
          } : {};
          return (
            <Pressable key={id} ref={(node) => { refs.current[index] = node; }}
              accessible accessibilityRole={Platform.OS === 'ios' ? 'button' : 'tab'}
              accessibilityLabel={title} accessibilityState={{ selected }}
              {...keyboard} onPress={() => onSelect(id)}
              style={({ pressed, focused }) => [styles.tab, selected && styles.selected,
                !selected && pressed && styles.pressed, focused && styles.focused]}>
              {icon
                ? <Image accessible={false} source={icon} resizeMode="contain" style={[styles.icon, { tintColor: color }]} />
                : <Sun color={color} />}
              <Text style={[styles.title, { color }]}>{title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexShrink: 0, width: '100%', backgroundColor: palette.ivory, borderTopWidth: 1, borderTopColor: palette.line },
  row: { alignSelf: 'center', width: '100%', maxWidth: 600, flexDirection: 'row', padding: 5, gap: 2 },
  tab: { flex: 1, minWidth: 0, minHeight: 50, paddingVertical: 4, paddingHorizontal: 1,
    alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  selected: { backgroundColor: palette.lavender },
  pressed: { backgroundColor: palette.tint },
  focused: { borderColor: palette.salmon },
  icon: { width: 21, height: 21 },
  title: { fontFamily: fonts.strong, fontSize: 12, lineHeight: 16, textAlign: 'center', flexShrink: 1 },
  sun: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center' },
  sunCenter: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.7 },
  sunAxis: { position: 'absolute', top: 0.5, height: 20, width: 2, justifyContent: 'space-between' },
  ray: { height: 3, width: 2, borderRadius: 1 },
});
