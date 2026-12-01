import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.irmpro.app',
  appName: 'IRM Pro',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    CapacitorSQLite: {
      iosIsEncryption: true,
      iosKeychainPrefix: 'irm-pro-keychain',
      iosBiometric: {
        biometricAuth: false,
        biometricTitle: 'Biometric login for IRM Pro',
      },
      androidIsEncryption: true,
      androidBiometric: {
        biometricAuth: false,
        biometricTitle: 'Biometric login for IRM Pro',
      },
    },
  },
};

export default config;
