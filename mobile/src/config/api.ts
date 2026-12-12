import { Platform } from 'react-native';

const expoEnv = (globalThis as typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
}).process?.env;

const productionApiUrl = 'https://m-enterprises-api.onrender.com';
const localWebApiUrl = 'http://localhost:5000';
const configuredApiUrl = expoEnv?.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

export const API_BASE_URL = configuredApiUrl || (Platform.OS === 'web' ? localWebApiUrl : productionApiUrl);

export const API_URL = `${API_BASE_URL}/api`;
