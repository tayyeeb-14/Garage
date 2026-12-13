# M Enterprises

A production-ready foundation for a garage management system built with React Native, React, Node.js, Express, TypeScript, MongoDB Atlas, and JWT.

## Structure

- backend: REST API, MVC architecture, authentication-ready services, middleware, and utilities
- admin: React + TypeScript admin panel scaffold
- mobile: React Native + Expo customer app scaffold

## Getting Started

1. Copy backend/.env.example to backend/.env and fill in environment values.
2. Install dependencies with npm install.
3. Start the backend with npm run backend:dev.

## Notes

This scaffold intentionally focuses on the complete project foundation only and does not introduce business features yet.

## Customer mobile OTP and location configuration

The EAS `development` profile is an internal APK and must use a separately deployed HTTPS staging API. Set `EXPO_PUBLIC_API_URL` in the EAS `development` environment to that API before building; the app rejects missing, production, localhost, and LAN URLs. The URL must not be the production Render service. `EXPO_PUBLIC_APP_ENV=development` is set by the build profile.

Configure the staging backend with `NODE_ENV=development`, `OTP_PROVIDER=mock`, `OTP_DEV_LOG=true`, `OTP_HASH_SECRET`, and `JWT_SECRET`. The backend returns the OTP only when all three development OTP settings match exactly. Do not use these OTP settings on production.

The `preview` and `production` EAS profiles embed `https://m-enterprises-api.onrender.com` and `EXPO_PUBLIC_APP_ENV=production`. The production backend must remain in production mode, use a configured real SMS delivery provider, and set `OTP_DEV_LOG=false`; backend provider credentials must never be added to Expo public variables.

Location uses foreground-only Expo GPS and reverse geocoding. Real address autocomplete is enabled by setting `EXPO_PUBLIC_GOOGLE_PLACES_API_KEY` in the appropriate EAS environment, with Google Places API (New) enabled and the key restricted to Places API usage and quotas. If this key is absent or the provider is unavailable, the app clearly falls back to manual address entry.

No staging API URL or EAS development API URL is currently configured in this repository/EAS project, so a development APK cannot be built or verified until that backend is deployed and the variable is added.
