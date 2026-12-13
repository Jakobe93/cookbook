import type { ExpoConfig, ConfigContext } from 'expo/config';

// app.json holds the settings. This only stamps the build number from CI
// (GitHub Actions run number) so every APK installs over the last one.
export default ({ config }: ConfigContext): ExpoConfig => {
  const build = Number(process.env.BUILD_NUMBER ?? config.android?.versionCode ?? 1);
  return {
    ...(config as ExpoConfig),
    android: { ...config.android, versionCode: build },
    extra: { ...config.extra, buildNumber: build },
  };
};
