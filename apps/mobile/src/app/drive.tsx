import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Button, Card, Loading, Problem, Screen, Txt } from '@/components/ui';
import { connectDrive, disconnectDrive, finishDrive, testDrive, useDrive } from '@/lib/drive';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

export default function Drive() {
  const { colors } = useTheme();
  const client = useQueryClient();
  const drive = useDrive();
  const [confirm, setConfirm] = useState(false);
  const run = useMutation({ mutationFn: (action: () => Promise<unknown>) => action(), onSettled: () => client.invalidateQueries({ queryKey: ['drive'] }) });
  const c = drive.data;
  const back = useLocalSearchParams<{ gcode?: string; gstate?: string }>();
  const finished = useRef(false);
  const { mutate } = run;
  useEffect(() => {
    const { gcode: code, gstate: state } = back;
    if (!code || !state || finished.current) return;
    finished.current = true;
    mutate(() => finishDrive(code, state), { onSettled: () => router.setParams({ gcode: undefined, gstate: undefined }) });
  }, [back, mutate]);
  return (
    <Screen top={false}>
      {drive.isPending ? <Loading /> : (
        <Card style={{ gap: space.md }}>
          <Txt kind="heading">{!c ? 'Not connected' : c.status === 'connected' ? 'Connected' : 'Connect again'}</Txt>
          {c && <Txt>{c.google_email}</Txt>}
          {c && <Txt kind="small">{c.calendar ? 'Calendar: allowed' : 'Calendar: not allowed. Connect again to allow it.'}</Txt>}
          {run.isSuccess && c && <Txt color={colors.good}>Connection works</Txt>}
          <Problem error={drive.error ?? run.error?.message} />
          <Button label={c ? 'Connect a different account' : 'Connect Google Drive and Calendar'} busy={run.isPending} onPress={() => run.mutate(connectDrive)} />
          {c && <Button look="soft" label="Test connection" onPress={() => run.mutate(testDrive)} />}
          {c && <Button look="danger" label={confirm ? 'Tap again to disconnect' : 'Disconnect'} onPress={() => (confirm ? run.mutate(disconnectDrive, { onSuccess: () => setConfirm(false) }) : setConfirm(true))} />}
        </Card>
      )}
      <Txt kind="small">Receipt pictures you save are copied to the folder "Our Little World" in the Google account you choose. Tasks you choose go to a calendar named "Our Little World". The app can only see the files and calendar it made itself. You can pick an account kept just for receipts.</Txt>
    </Screen>
  );
}
