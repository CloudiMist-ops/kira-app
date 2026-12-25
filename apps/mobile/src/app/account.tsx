import { dateStr } from '@olw/core';
import { useMutation } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform } from 'react-native';
import { Button, Card, Field, Problem, Screen, Txt } from '@/components/ui';
import { usePeople, useSaveProfile } from '@/data/queries';
import { disconnectDrive } from '@/lib/drive';
import { saveFile } from '@/lib/files';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/palettes';

async function exportData() {
  const { data, error } = await supabase.rpc('export_my_data');
  if (error) throw error;
  const json = JSON.stringify(data, null, 2);
  if (Platform.OS === 'web') return saveFile(`our-little-world-${dateStr(new Date())}.json`, json, 'application/json');
  const file = new File(Paths.cache, `our-little-world-${dateStr(new Date())}.json`);
  if (file.exists) file.delete();
  try {
    await file.write(json);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
  } finally { if (file.exists) file.delete(); } // do not leave a copy of all records behind
}

export default function Account() {
  const { session } = useSession();
  const people = usePeople();
  const [name, setName] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const save = useSaveProfile();
  const download = useMutation({ mutationFn: exportData });
  const remove = useMutation({
    mutationFn: async () => {
      await disconnectDrive().catch(() => {}); // withdraw Google access first
      const { error } = await supabase.rpc('delete_my_account', { p_confirm: 'DELETE' });
      if (error) throw error;
      await supabase.auth.signOut({ scope: 'local' });
    },
  });
  const value = name ?? people.data?.me?.display_name ?? '';
  return (
    <Screen top={false}>
      <Card style={{ gap: space.md }}>
        <Txt kind="small">Signed in as {session?.user.email}</Txt>
        <Field label="Your name" value={value} onChangeText={setName} maxLength={60} />
        <Problem error={save.error} />
        <Button label={save.isSuccess && name === null ? 'Saved' : 'Save name'} disabled={name === null || !name.trim()} busy={save.isPending} onPress={() => save.mutate({ display_name: value.trim() }, { onSuccess: () => setName(null) })} />
      </Card>
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">Download my data</Txt>
        <Txt kind="small">One file with every record you own. Keep it somewhere safe, it is not encrypted.</Txt>
        <Problem error={download.error} />
        <Button look="soft" label="Download" busy={download.isPending} onPress={() => download.mutate()} />
      </Card>
      <Card style={{ gap: space.md }}>
        <Txt kind="heading">Delete account</Txt>
        <Txt kind="small">Removes your account and every record for good. This cannot be undone. Download your data first if you want to keep it.</Txt>
        <Field label="Type DELETE to confirm" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} />
        <Problem error={remove.error} />
        <Button look="danger" label="Delete my account" disabled={typed !== 'DELETE'} busy={remove.isPending} onPress={() => remove.mutate()} />
      </Card>
    </Screen>
  );
}
