import type { ExpoConfig } from 'expo/config';

/** Change this once to your own reverse-domain id before the first iPhone build. It cannot be changed after the App Store release. */
const BUNDLE_ID = process.env.IOS_BUNDLE_ID ?? 'com.example.ourlittleworld';

const config: ExpoConfig = {
  name: 'Kira',
  slug: 'our-little-world',
  scheme: 'ourlittleworld',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  platforms: ['ios', 'web'], // the product is the web app; the iOS settings are kept for a possible later native build
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false,
    usesAppleSignIn: true,
    infoPlist: {
      NSFaceIDUsageDescription: 'Use Face ID to unlock your private finance records.',
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  web: { bundler: 'metro', output: 'single' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-apple-authentication',
    'expo-document-picker',
    'expo-font',
    ['expo-splash-screen', { image: './assets/splash-icon.png', backgroundColor: '#FFF9FA', imageWidth: 180 }],
    ['expo-image-picker', { photosPermission: 'Choose a wallpaper or a receipt from your photos.', cameraPermission: 'Take a picture of a receipt.', microphonePermission: false }],
  ],
};
export default config;
