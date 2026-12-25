import { useT } from '@/lib/i18n';
import { Tabs } from 'expo-router/js-tabs';
import { Text } from 'react-native';
import { useTheme } from '@/theme/theme';

/** The tab bar of the web app. */
export default function TabsLayout() {
  const { colors } = useTheme();
  const t = useT();
  const tab = (name: string, title: string, sign: string) => <Tabs.Screen name={name} options={{ title: t(title), tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20, lineHeight: 24 }}>{sign}</Text> }} />;
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.accentText, tabBarInactiveTintColor: colors.muted, tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line, height: 64, paddingTop: 6 }, tabBarLabelStyle: { fontSize: 12 } }}>
      {tab('index', 'Home', '⌂')}{tab('history', 'History', '☰')}{tab('plan', 'Plan', '▦')}{tab('love', 'Love', '♥')}{tab('settings', 'Settings', '⚙')}
    </Tabs>
  );
}
