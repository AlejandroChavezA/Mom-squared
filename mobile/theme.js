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
export const fonts = {
  logo: 'MomSora',
  heading: 'MomJakarta',
  body: 'MomInter',
  strong: 'MomInterSemiBold',
};
// Sora and Jakarta use the notices in /fonts. This Inter TTF release has its own copyright notice.
const fontAssets = {
  MomSora: require('./assets/fonts/Sora-SemiBold.ttf'),
  MomJakarta: require('./assets/fonts/PlusJakartaSans-Bold.ttf'),
  MomInter: require('./assets/fonts/Inter-Regular.ttf'),
  MomInterSemiBold: require('./assets/fonts/Inter-SemiBold.ttf'),
};
export const useMomFonts = () => useFonts(fontAssets);
