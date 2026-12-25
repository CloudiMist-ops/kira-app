import { View } from 'react-native';
import { dropFromOutbox, flush, useOnline, useOutbox } from '@/lib/offline';
import { useUserId } from '@/lib/session';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { Button, Card, Txt } from './ui';

/** Says when there is no connection and what is still waiting to be sent. */
export function SyncBar() {
  const t = useT(); const online = useOnline(); const waiting = useOutbox(); const user = useUserId();
  if (online && !waiting.length) return null;
  const refused = waiting.filter((w) => w.problem);
  return (
    <Card style={{ gap: space.sm }}>
      {!online && <Txt kind="strong">No connection</Txt>}
      {!online && <Txt kind="small">You can still add records. They are sent when you are back online.</Txt>}
      {waiting.length > 0 && <Txt>{waiting.length === 1 ? '1 entry waiting to be sent' : `${waiting.length} entries waiting to be sent`}</Txt>}
      {refused.map((w) => <View key={w.id}><Txt raw kind="small">{w.kind === 'record' ? `${String(w.data.occurred_on)} · RM ${String(w.data.amount)}` : w.kind === 'task' ? w.row.title : w.kind === 'task-delete' ? w.title : w.date}: {t(w.problem!)}</Txt><Button look="plain" label="Discard" onPress={() => dropFromOutbox(w.id)} /></View>)}
      {online && waiting.length > 0 && <Button look="soft" label="Send now" onPress={() => void flush(user)} />}
    </Card>
  );
}
