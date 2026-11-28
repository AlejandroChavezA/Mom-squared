import Constants from 'expo-constants';
import { Platform } from 'react-native';
export function backendURL() {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) {
    try {
      const url = new URL(configured);
      if (['https:', 'http:'].includes(url.protocol)) return url.origin;
    } catch {}
  }
  if (!__DEV__) return null;
  const host =
    Platform.OS === 'web' ? globalThis.location?.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? 'http://' + host + ':' + (process.env.EXPO_PUBLIC_API_PORT || '4173') : null;
}
