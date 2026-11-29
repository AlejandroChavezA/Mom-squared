import React, { useRef } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fonts, palette } from './theme';

const destinations = [
  { id: 'hoy', title: 'Hoy', icon: require('./assets/icons/sun.png') },
  { id: 'guarderias', title: 'Guarderías', icon: require('./assets/icons/care.png') },
  { id: 'familia', title: 'Familia', icon: require('./assets/icons/people.png') },
  { id: 'perfil', title: 'Mi perfil', icon: require('./assets/icons/person.png') },
];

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
    <SafeAreaView edges={['bottom']} style={styles.bar}>
      <View {...groupProps} style={styles.row}>
        {destinations.map(({ id, title, icon }, index) => {
          const selected = id === active;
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
              style={({ focused }) => [styles.tab, focused && styles.focused]}>
              {({ pressed }) => (
                <>
                  <View accessible={false} aria-hidden importantForAccessibility="no-hide-descendants"
                    style={[styles.iconFrame, selected && styles.selectedFrame, pressed && styles.pressedFrame]}>
                    <Image accessible={false} source={icon} resizeMode="contain"
                      style={[styles.icon, selected && styles.selectedIcon]} />
                  </View>
                  <Text style={[styles.title, selected && styles.selectedTitle]}>{title}</Text>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: { flexShrink: 0, width: '100%', backgroundColor: palette.surface,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  row: { alignSelf: 'center', width: '100%', maxWidth: 600, flexDirection: 'row', paddingHorizontal: 6 },
  tab: { flex: 1, minWidth: 0, minHeight: 64, paddingVertical: 5, paddingHorizontal: 1,
    alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  focused: { borderColor: palette.lavender },
  iconFrame: { width: 54, height: 31, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  selectedFrame: { backgroundColor: palette.tint },
  pressedFrame: { backgroundColor: '#E1DAEE' },
  icon: { width: 23, height: 23, tintColor: palette.muted },
  selectedIcon: { tintColor: palette.lavender },
  title: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: palette.muted, textAlign: 'center' },
  selectedTitle: { fontFamily: fonts.strong, color: palette.plum },
});
