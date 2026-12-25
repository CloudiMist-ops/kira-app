import { readKira } from '@olw/core';
import { useMutation } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { Platform } from 'react-native';
import { CsvImport } from '@/components/csv-import';
import { Button, Card, Problem, Screen, Txt } from '@/components/ui';
import { useImportKira } from '@/data/planner';
import { space } from '@/theme/palettes';

type Data = ReturnType<typeof readKira>;
export default function ImportKira() {
  const [data, setData] = useState<Data | null>(null);
  const send = useImportKira();
  const open = useMutation({
    mutationFn: async () => {
      const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain'], copyToCacheDirectory: true });
      const file = result.assets?.[0];
      if (!file) return null;
      return readKira(Platform.OS === 'web' ? await file.file!.text() : await new File(file.uri).text());
    },
    onSuccess: (found) => { if (found) { setData(found); send.reset(); } },
  });
  return (
    <Screen top={false}>
      <Card style={{ gap: space.sm }}>
        <Txt kind="heading">Bring your Kira records</Txt>
        <Txt>1. In Kira, open Tetapan, then Sandaran, then Simpan sandaran penuh.</Txt>
        <Txt>2. Save the file to this phone.</Txt>
        <Txt>3. Choose that file here.</Txt>
        <Problem error={open.error?.message} />
        <Button look={data ? 'soft' : 'fill'} label={data ? 'Choose another file' : 'Choose file'} busy={open.isPending} onPress={() => open.mutate()} />
      </Card>
      {data && !send.data && (
        <Card style={{ gap: space.sm }}>
          <Txt kind="heading">Found in this file</Txt>
          <Txt>{data.entries.length} records, {data.goals.length} savings goals, {data.recurring.length} regular payments, {data.routes.length} routes, {data.hearts.length} hearts</Txt>
          <Txt kind="small">Nothing you already have is changed. Theme, profile picture, API key and joined product names are not in the import. Once this is done, stop recording in Kira, because regular payments would be counted in both.</Txt>
          <Problem error={send.error} />
          <Button label="Import" busy={send.isPending} onPress={() => send.mutate(data)} />
        </Card>
      )}
      {send.data && <Card style={{ gap: space.sm }}><Txt kind="heading">Import finished</Txt><Txt>Added {send.data.entries} records, {send.data.goals} goals, {send.data.recurring} regular payments and {send.data.hearts} hearts.</Txt>{send.data.known > 0 && <Txt kind="small">{send.data.known} records were already here and were skipped.</Txt>}</Card>}
      <CsvImport />
    </Screen>
  );
}
