import { Platform } from 'react-native';

const productionApiUrl = 'https://m-enterprises-api.onrender.com';
const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const isDevelopmentBuild = typeof __DEV__ !== 'undefined' && __DEV__;
const developmentWebApiUrl = isDevelopmentBuild && Platform.OS === 'web'
  ? 'http://localhost:5000'
  : undefined;

export const API_BASE_URL = configuredApiUrl || developmentWebApiUrl || productionApiUrl;

export const API_URL = `${API_BASE_URL}/api`;
