const PRODUCTION_API_URL = 'https://m-enterprises-api.onrender.com';

const isPrivateHost = (hostname) => {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return host === 'localhost'
    || host.endsWith('.local')
    || host.endsWith('.internal')
    || host === '::1'
    || host === '0.0.0.0'
    || /^127\./.test(host)
    || /^10\./.test(host)
    || /^192\.168\./.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
};

const resolveConfiguredApiUrl = (appEnvironment, value) => {
  const configuredApiUrl = value?.trim().replace(/\/$/, '');
  if (appEnvironment === 'development') {
    if (!configuredApiUrl) {
      throw new Error('Development build requires EXPO_PUBLIC_API_URL for a deployed development backend.');
    }

    let developmentUrl;
    try {
      developmentUrl = new URL(configuredApiUrl);
    } catch {
      throw new Error('Development EXPO_PUBLIC_API_URL must be a valid public HTTPS URL.');
    }

    if (developmentUrl.protocol !== 'https:'
      || developmentUrl.origin === PRODUCTION_API_URL
      || isPrivateHost(developmentUrl.hostname)
      || developmentUrl.pathname !== '/'
      || developmentUrl.search
      || developmentUrl.hash) {
      throw new Error('Development EXPO_PUBLIC_API_URL must be a public HTTPS staging API base URL, not production or a local/LAN host.');
    }
  }

  if (appEnvironment === 'production' && configuredApiUrl !== PRODUCTION_API_URL) {
    throw new Error(`Production builds must use ${PRODUCTION_API_URL}.`);
  }

  return configuredApiUrl;
};

module.exports = { PRODUCTION_API_URL, resolveConfiguredApiUrl };
