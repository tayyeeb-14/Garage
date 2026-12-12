import { Platform } from 'react-native';

const expoEnv = (globalThis as typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
}).process?.env;
const configuredApiUrl = expoEnv?.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

const localApiUrl = Platform.OS === 'web'
  ? 'http://localhost:5000'
  : 'http://192.168.0.150:5000';

export const API_BASE_URL = configuredApiUrl || localApiUrl;

export const API_URL = `${API_BASE_URL}/api`;
