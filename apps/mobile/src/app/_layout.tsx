import { Fredoka_500Medium, Fredoka_600SemiBold, useFonts } from '@expo-google-fonts/fredoka';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppLock } from '@/components/app-lock';
import { TaskAlerts } from '@/components/task-alerts';
import { Screen, Txt } from '@/components/ui';
import { SessionProvider, useSession } from '@/lib/session';
import { useT } from '@/lib/i18n';
import { queryClient, useOffline } from '@/lib/offline';
import { isConfigured } from '@/lib/supabase';
import { font } from '@/theme/palettes';
import { ThemeProvider, useTheme } from '@/theme/theme';

void SplashScreen.preventAutoHideAsync();

function Navigation() {
  const { ready, session, recovering } = useSession();
  const { colors } = useTheme();
  const t = useT();
  const [fonts, fontError] = useFonts({ Fredoka_500Medium, Fredoka_600SemiBold });
  const restored = useOffline();
  const loaded = ready && restored && (fonts || !!fontError);
  useEffect(() => { if (loaded) void SplashScreen.hideAsync(); }, [loaded]);
  if (!loaded) return null;
  if (!isConfigured) return <Screen><Txt kind="title">Almost there</Txt><Txt>Add your Supabase URL and publishable key to apps/mobile/.env, then restart with "npm run app". Steps are in docs/SETUP.md.</Txt></Screen>;

  const signedIn = !!session && !recovering;
  const modal = { presentation: 'modal', headerShown: true } as const;
  return (
    <>
      <StatusBar style={colors.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{
        headerShown: false, contentStyle: { backgroundColor: colors.background }, headerStyle: { backgroundColor: colors.background }, headerShadowVisible: false,
        headerTintColor: colors.accentText, headerTitleStyle: { fontFamily: font.medium, color: colors.ink }, headerBackButtonDisplayMode: 'minimal',
      }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="transaction" options={modal} />
          <Stack.Screen name="budget" options={{ ...modal, title: t('Monthly budget') }} />
          <Stack.Screen name="card" options={{ ...modal, title: t('Card') }} />
          <Stack.Screen name="scan" options={{ headerShown: true, title: t('Scan receipt') }} />
          <Stack.Screen name="product" options={{ headerShown: true, title: t('Price history') }} />
          <Stack.Screen name="commitments" options={{ headerShown: true, title: t('Monthly commitments') }} />
          <Stack.Screen name="prices" options={{ headerShown: true, title: t('Prices') }} />
          <Stack.Screen name="stock" options={{ headerShown: true, title: t('House stock') }} />
          <Stack.Screen name="vehicles" options={{ headerShown: true, title: t('Vehicles') }} />
          <Stack.Screen name="schedule" options={{ headerShown: true, title: t('Our schedule') }} />
          <Stack.Screen name="meals" options={{ headerShown: true, title: t('Daily menu') }} />
          <Stack.Screen name="wedding" options={{ headerShown: true, title: t('Wedding prep') }} />
          <Stack.Screen name="calculator" options={{ headerShown: true, title: t('Budget calculator') }} />
          <Stack.Screen name="report" options={{ headerShown: true, title: t('PDF & Excel') }} />
          <Stack.Screen name="calendar" options={{ headerShown: true, title: t('Calendar') }} />
          <Stack.Screen name="analysis" options={{ headerShown: true, title: t('Analysis') }} />
          <Stack.Screen name="forecast" options={{ headerShown: true, title: t('Forecast') }} />
          <Stack.Screen name="savings" options={{ headerShown: true, title: t('Savings goals') }} />
          <Stack.Screen name="recurring" options={{ headerShown: true, title: t('Regular payments') }} />
          <Stack.Screen name="commute" options={{ headerShown: true, title: t('Petrol & toll') }} />
          <Stack.Screen name="categories" options={{ headerShown: true, title: t('Categories') }} />
          <Stack.Screen name="import-kira" options={{ headerShown: true, title: t('Import') }} />
          <Stack.Screen name="theme" options={{ headerShown: true, title: t('Theme & wallpaper') }} />
          <Stack.Screen name="partner" options={{ headerShown: true, title: t('Partner') }} />
          <Stack.Screen name="drive" options={{ headerShown: true, title: t('Google Drive & Calendar') }} />
          <Stack.Screen name="ai" options={{ headerShown: true, title: t('AI analysis') }} />
          <Stack.Screen name="reminders" options={{ headerShown: true, title: t('Reminders') }} />
          <Stack.Screen name="account" options={{ headerShown: true, title: t('Account & data') }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

/** Only once someone is signed in. */
function Alerts() {
  return useSession().session ? <TaskAlerts /> : null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <SessionProvider>
            <AppLock><Navigation /><Alerts /></AppLock>
          </SessionProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
