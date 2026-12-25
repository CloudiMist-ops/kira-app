import { useT } from '@/lib/i18n';
import { NativeTabs } from 'expo-router/native-tabs';
import { useTheme } from '@/theme/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const t = useT();
  return (
    <NativeTabs tintColor={colors.accentText} iconColor={{ default: colors.muted, selected: colors.accentText }} labelStyle={{ default: { color: colors.muted }, selected: { color: colors.accentText } }}>
      <NativeTabs.Trigger name="index"><NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" /><NativeTabs.Trigger.Label>{t('Home')}</NativeTabs.Trigger.Label></NativeTabs.Trigger>
      <NativeTabs.Trigger name="history"><NativeTabs.Trigger.Icon sf={{ default: 'list.bullet.rectangle', selected: 'list.bullet.rectangle.fill' }} md="list" /><NativeTabs.Trigger.Label>{t('History')}</NativeTabs.Trigger.Label></NativeTabs.Trigger>
      <NativeTabs.Trigger name="plan"><NativeTabs.Trigger.Icon sf={{ default: 'calendar', selected: 'calendar' }} md="event" /><NativeTabs.Trigger.Label>{t('Plan')}</NativeTabs.Trigger.Label></NativeTabs.Trigger>
      <NativeTabs.Trigger name="love"><NativeTabs.Trigger.Icon sf={{ default: 'heart', selected: 'heart.fill' }} md="favorite" /><NativeTabs.Trigger.Label>{t('Love')}</NativeTabs.Trigger.Label></NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings"><NativeTabs.Trigger.Icon sf={{ default: 'gearshape', selected: 'gearshape.fill' }} md="settings" /><NativeTabs.Trigger.Label>{t('Settings')}</NativeTabs.Trigger.Label></NativeTabs.Trigger>
    </NativeTabs>
  );
}
