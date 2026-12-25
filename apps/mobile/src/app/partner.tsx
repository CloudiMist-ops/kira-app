import { useState } from 'react';
import { Share, View } from 'react-native';
import { Button, Card, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { usePartnerActions, usePeople } from '@/data/queries';
import { space } from '@/theme/palettes';

export default function Partner() {
  const people = usePeople();
  const { invite, accept, leave } = usePartnerActions();
  const [code, setCode] = useState('');
  const [confirming, setConfirming] = useState(false);
  if (people.isPending) return <Screen top={false}><Loading /></Screen>;
  if (!people.data) return <Screen top={false}><Problem error={people.error} retry={() => void people.refetch()} /></Screen>;
  const partner = people.data.partner;

  if (partner) return (
    <Screen top={false}>
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">Connected with {partner.display_name || 'your partner'}</Txt>
        <Txt>You can see each other's hearts. Money records stay private unless one of you turns on sharing for that record.</Txt>
      </Card>
      <Problem error={leave.error} />
      <Button look="danger" busy={leave.isPending} label={confirming ? 'Tap again to disconnect' : 'Disconnect'} onPress={() => (confirming ? leave.mutate(undefined, { onSuccess: () => setConfirming(false) }) : setConfirming(true))} />
      {confirming && <Txt kind="small" style={{ textAlign: 'center' }}>Everything shared becomes private again, for both of you. Nothing is deleted.</Txt>}
    </Screen>
  );
  return (
    <Screen top={false}>
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">Invite your partner</Txt>
        <Txt>They need their own account. The code works once, for 48 hours.</Txt>
        {invite.data && <Txt kind="title" selectable style={{ textAlign: 'center', letterSpacing: 3 }}>{invite.data.code}</Txt>}
        <Problem error={invite.error} />
        <Button look={invite.data ? 'soft' : 'fill'} label={invite.data ? 'Make a new code' : 'Make a code'} busy={invite.isPending} onPress={() => invite.mutate()} />
        {invite.data && <Button label="Send code" onPress={() => void Share.share({ message: `Join me in Our Little World. My code: ${invite.data.code}` }).catch(() => {})} />}
      </Card>
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">I have a code</Txt>
        <Field label="Code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} maxLength={14} />
        <Problem error={accept.error} />
        <Button label="Connect" disabled={code.trim().length < 10} busy={accept.isPending} onPress={() => accept.mutate(code)} />
      </Card>
      <View><Txt kind="small" style={{ textAlign: 'center' }}>Connecting never shares old records.</Txt></View>
    </Screen>
  );
}
