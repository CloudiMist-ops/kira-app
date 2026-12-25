import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { Button, Card, Field, Loading, Problem, Screen, Txt } from '@/components/ui';
import { usePartnerActions, usePartnerRequests, usePeople } from '@/data/queries';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';

export default function Partner() {
  const t = useT();
  const people = usePeople();
  const requests = usePartnerRequests(true);
  const { send, cancel, answer, username, leave } = usePartnerActions();
  const [to, setTo] = useState('');
  const [name, setName] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  if (people.isPending) return <Screen top={false}><Loading /></Screen>;
  if (!people.data) return <Screen top={false}><Problem error={people.error} retry={() => void people.refetch()} /></Screen>;
  const partner = people.data.partner;

  if (partner) return (
    <Screen top={false}>
      <Card style={{ gap: space.md }}>
        <Txt raw kind="heading">{t('Connected with {}', partner.display_name || t('your partner'))}</Txt>
        <Txt>You can see each other's hearts. Money records stay private unless one of you turns on sharing for that record.</Txt>
      </Card>
      <Problem error={leave.error} />
      <Button look="danger" busy={leave.isPending} label={confirming ? 'Tap again to disconnect' : 'Disconnect'} onPress={() => (confirming ? leave.mutate(undefined, { onSuccess: () => setConfirming(false) }) : setConfirming(true))} />
      {confirming && <Txt kind="small" style={{ textAlign: 'center' }}>Everything shared becomes private again, for both of you. Nothing is deleted.</Txt>}
    </Screen>
  );
  if (!requests.data) return <Screen top={false}>{requests.isPending ? <Loading /> : <Problem error={requests.error} retry={() => void requests.refetch()} />}</Screen>;
  const { incoming, outgoing } = requests.data;
  const mine = requests.data.username;
  const tell = () => {
    const where = Platform.OS === 'web' ? ` ${window.location.origin}` : '';
    void Share.share({ message: t('I sent you a partner request in Our Little World. Sign in, then open Settings > Partner to accept.{}', where) }).catch(() => {});
  };
  return (
    <Screen top={false}>
      {incoming.map((r) => (
        <Card key={r.id} style={{ gap: space.md }}>
          <Txt raw kind="heading">{t('💌 {} wants to connect', r.name || r.email)}</Txt>
          <Txt kind="small">{r.email}</Txt>
          <Txt>Accept only if you know this person. They will see your hearts and whatever you choose to share.</Txt>
          <Button label="Accept" busy={answer.isPending} onPress={() => answer.mutate({ id: r.id, accept: true })} />
          <Button look="soft" label="Decline" busy={answer.isPending} onPress={() => answer.mutate({ id: r.id, accept: false })} />
        </Card>
      ))}
      <Problem error={answer.error} />
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">Invite your partner</Txt>
        <Txt>Enter their Google Account email or their username. They have to accept first.</Txt>
        <Field label="Email or username" value={to} onChangeText={setTo} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" maxLength={254} />
        <Problem error={send.error ?? cancel.error} />
        <Button label="Send request" disabled={to.trim().length < 3} busy={send.isPending} onPress={() => send.mutate(to, { onSuccess: () => setTo('') })} />
      </Card>
      {outgoing && (
        <Card style={{ gap: space.md }}>
          <Txt raw kind="strong">{t(outgoing.status === 'declined' ? '{} declined your request' : 'Waiting for {} to accept', outgoing.to)}</Txt>
          {outgoing.status === 'pending' && <>
            <Txt kind="small">The app does not send an email, so let them know yourself. The request lasts 7 days.</Txt>
            <Button look="soft" label="Tell them" onPress={tell} />
            <Button look="plain" label="Cancel request" busy={cancel.isPending} onPress={() => cancel.mutate(outgoing.id)} />
          </>}
        </Card>
      )}
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">My username</Txt>
        <Txt kind="small">{mine ? `Your partner can invite you as @${mine}` : 'Optional. Set one so your partner can invite you without your email.'}</Txt>
        <Field label="Username" value={name ?? mine ?? ''} onChangeText={setName} autoCapitalize="none" autoCorrect={false} maxLength={21} />
        <Problem error={username.error} />
        <Button look="soft" label="Save username" disabled={name === null || name.trim().length < 3} busy={username.isPending} onPress={() => username.mutate(name!, { onSuccess: () => setName(null) })} />
      </Card>
      <View><Txt kind="small" style={{ textAlign: 'center' }}>Connecting never shares old records.</Txt></View>
    </Screen>
  );
}
