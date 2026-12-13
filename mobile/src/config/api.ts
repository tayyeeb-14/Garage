import { Platform } from 'react-native';
import apiEnvironment from './apiEnvironment';

const appEnvironment = process.env.EXPO_PUBLIC_APP_ENV;
const configuredApiUrl = apiEnvironment.resolveConfiguredApiUrl(appEnvironment, process.env.EXPO_PUBLIC_API_URL);
const isDevelopmentBuild = typeof __DEV__ !== 'undefined' && __DEV__;
const developmentWebApiUrl = isDevelopmentBuild && Platform.OS === 'web'
  ? 'http://localhost:5000'
  : undefined;

export const API_BASE_URL = configuredApiUrl || developmentWebApiUrl || apiEnvironment.PRODUCTION_API_URL;

export const API_URL = `${API_BASE_URL}/api`;
export const IS_DEVELOPMENT_BUILD = appEnvironment === 'development';
export const GOOGLE_PLACES_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY?.trim() || '';
