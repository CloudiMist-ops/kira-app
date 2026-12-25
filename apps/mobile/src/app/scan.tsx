import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Bear } from '@/components/art';
import { Button, Card, Loading, Problem, Screen, Txt } from '@/components/ui';
import { useCategories } from '@/data/queries';
import { pick, scan, type Source } from '@/lib/scan';
import { space } from '@/theme/palettes';

export default function Scan() {
  const categories = useCategories();
  const read = useMutation({
    mutationFn: async (source: Source) => {
      const picked = await pick(source);
      if (!picked) return null;
      return scan(picked, categories.data ?? []);
    },
    onSuccess: (receipt) => { if (receipt) router.replace({ pathname: '/transaction', params: { receipt } }); },
  });
  return (
    <Screen top={false}>
      <View style={{ alignItems: 'center', gap: space.sm }}><Bear size={120} asleep={read.isPending} /><Txt kind="heading">{read.isPending ? 'Reading the receipt…' : 'Scan a receipt'}</Txt></View>
      {read.isPending ? <Loading /> : (
        <Card style={{ gap: space.md }}>
          <Problem error={read.error?.message} />
          <Button label="Take a photo" onPress={() => read.mutate('camera')} />
          <Button look="soft" label="Choose a picture" onPress={() => read.mutate('photos')} />
          <Button look="soft" label="Choose a PDF" onPress={() => read.mutate('pdf')} />
        </Card>
      )}
      <Txt kind="small" style={{ textAlign: 'center' }}>You check everything before it is saved. The picture is sent to Google Gemini for reading and is not kept by this app. On Gemini's free plan Google may use what is sent, so cover card numbers and personal details.</Txt>
    </Screen>
  );
}
