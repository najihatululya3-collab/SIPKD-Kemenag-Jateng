import type { ExpoConfig } from 'expo/config';
import baseConfig from './app.json';

const allowHttp = process.env.EXPO_PUBLIC_ALLOW_HTTP === 'true';
const apiUrl = (process.env.EXPO_PUBLIC_API_URL || '').trim();

const config: ExpoConfig = {
  ...baseConfig.expo,
  android: {
    ...baseConfig.expo.android,
    usesCleartextTraffic: allowHttp,
  },
  ios: {
    ...baseConfig.expo.ios,
    infoPlist: {
      ...baseConfig.expo.ios.infoPlist,
      ...(allowHttp
        ? {
            NSAppTransportSecurity: {
              NSAllowsLocalNetworking: true,
            },
          }
        : {}),
    },
  },
  extra: {
    ...baseConfig.expo.extra,
    apiUrl,
  },
};

export default config;
