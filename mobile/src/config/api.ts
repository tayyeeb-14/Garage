const expoEnv = (globalThis as typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
}).process?.env;

const productionApiUrl = 'https://m-enterprises-api.onrender.com';
const configuredApiUrl = expoEnv?.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

export const API_BASE_URL = configuredApiUrl || productionApiUrl;

export const API_URL = `${API_BASE_URL}/api`;
