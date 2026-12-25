import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Image, Platform } from 'react-native';
import { ok } from '@/data/queries';
import { saveFile } from '@/lib/files';
import { uploadReceipt, useDrive, viewReceipt } from '@/lib/drive';
import { pick, type Source } from '@/lib/scan';
import { supabase } from '@/lib/supabase';
import { useT } from '@/lib/i18n';
import { space } from '@/theme/palettes';
import { Button, Card, Problem, Txt } from './ui';

/** The original receipt of one saved record. */
export function ReceiptFile({ transactionId }: { transactionId: string }) {
  const t = useT(); const drive = useDrive(); const client = useQueryClient();
  const [picture, setPicture] = useState<string | null>(null);
  const record = useQuery({ queryKey: ['receipt-of', transactionId], queryFn: async () => (await ok<any>(supabase.from('transactions').select('receipt_id,receipts(drive_file_id)').eq('id', transactionId).single())) as { receipt_id: string | null; receipts: { drive_file_id: string | null } | null } });
  const stored = !!record.data?.receipts?.drive_file_id;
  const attach = useMutation({
    mutationFn: async (source: Source) => {
      const file = await pick(source);
      if (!file) return;
      const bytes = Uint8Array.from(atob(file.data), (ch) => ch.charCodeAt(0));
      const { sha256 } = await import('@/lib/hash');
      const receiptId = record.data?.receipt_id ?? (await ok<string>(supabase.rpc('receipt_for', { p_transaction: transactionId, p_sha256: await sha256(bytes), p_mime: file.mimeType, p_size: bytes.length, p_filename: file.filename })));
      await uploadReceipt(receiptId, file);
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['receipt-of', transactionId] }),
  });
  const view = useMutation({
    mutationFn: async () => {
      const { data, mimeType } = await viewReceipt(record.data!.receipt_id!);
      if (mimeType !== 'application/pdf') { setPicture(`data:${mimeType};base64,${data}`); return; }
      if (Platform.OS === 'web') return saveFile('receipt.pdf', Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0)), 'application/pdf');
      const file = new File(Paths.cache, 'receipt.pdf');
      if (file.exists) file.delete();
      try { await file.write(data, { encoding: 'base64' }); await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' }); }
      finally { if (file.exists) file.delete(); }
    },
  });
  if (!drive.data && !stored) return null;
  return (
    <Card style={{ gap: space.sm }}>
      <Txt kind="strong">Original receipt</Txt>
      <Txt kind="small">{stored ? 'Kept in your Google Drive.' : 'No picture stored for this record yet.'}</Txt>
      {picture && <Image source={{ uri: picture }} accessibilityLabel={t('Receipt picture')} style={{ width: '100%', height: 420 }} resizeMode="contain" />}
      <Problem error={view.error?.message ?? attach.error?.message} />
      {stored ? <Button look="soft" label="View original receipt" busy={view.isPending} onPress={() => view.mutate()} /> : <Button look="soft" label="Attach a picture" busy={attach.isPending} onPress={() => attach.mutate('photos')} />}
    </Card>
  );
}
