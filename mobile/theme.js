import {useFonts} from 'expo-font';

export const palette = {
  lavender: '#514477',
  lilac: '#8275A8',
  salmon: '#E99A89',
  blush: '#F5D5C9',
  ivory: '#F8F4EF',
  charcoal: '#34343B',
  plum: '#3F355D',
  muted: '#655F6D',
  line: '#DFD8DE',
  surface: '#FFFCFA',
  tint: '#EEEBF5',
};
export const surfaces = {
  feature: { borderRadius: 30, borderCurve: 'continuous' },
  card: {
    borderRadius: 26, borderCurve: 'continuous', borderWidth: 1,
    borderColor: palette.line, backgroundColor: palette.surface,
  },
  inset: { borderRadius: 15, borderCurve: 'continuous' },
};
export const fonts = {
  heading: 'MomJakarta',
  body: 'MomInter',
  strong: 'MomInterSemiBold',
};
// Jakarta uses the notice in /fonts. This Inter TTF release has its own copyright notice.
const fontAssets = {
  MomJakarta: require('./assets/fonts/PlusJakartaSans-Bold.ttf'),
  MomInter: require('./assets/fonts/Inter-Regular.ttf'),
  MomInterSemiBold: require('./assets/fonts/Inter-SemiBold.ttf'),
};
export const useMomFonts = () => useFonts(fontAssets);
