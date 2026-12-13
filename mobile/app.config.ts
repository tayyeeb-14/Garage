import appJson from './app.json';
import apiEnvironment from './src/config/apiEnvironment';

export default () => {
  apiEnvironment.resolveConfiguredApiUrl(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_URL);
  return appJson.expo;
};
