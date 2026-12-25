import { dateStr, receiptSchema, receiptWarnings, toDb } from '@olw/core';
import { FunctionsHttpError } from '@supabase/supabase-js';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import type { Category, TransactionDraft } from '@/data/queries';
import { supabase } from './supabase';

const MESSAGES: Record<string, string> = {
  setup: 'Receipt scanning is not set up yet. Add GEMINI_API_KEY in Supabase, see docs/SETUP.md.', size: 'That file is too large. Try a smaller picture or PDF.', file: 'Use a picture or a PDF.',
  login: 'Sign in again, then try once more.', limit: 'You have scanned 40 receipts today. Try again tomorrow.', quota: 'The Gemini limit is used up for now. Try again later.', 'not-receipt': 'This does not look like a receipt.',
};
export type Source = 'camera' | 'photos' | 'pdf';
interface Picked { mimeType: string; data: string; filename: string }

/** Pictures are shrunk to a fresh JPEG, which also drops the location stored inside photos. */
export async function pick(source: Source): Promise<Picked | null> {
  if (source === 'pdf') {
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, base64: Platform.OS === 'web' });
    const file = result.assets?.[0];
    if (!file) return null;
    if ((file.size ?? 0) > 4_400_000) throw new Error(MESSAGES.size);
    const data = Platform.OS === 'web' ? (file.base64 ?? '').replace(/^data:[^,]*,/, '') : await new File(file.uri).base64();
    return { mimeType: 'application/pdf', data, filename: file.name };
  }
  if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Allow the camera in iPhone Settings, or choose a picture instead.');
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const photo = result.assets?.[0];
  if (!photo) return null;
  const context = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > 2000) context.resize(photo.width >= photo.height ? { width: 2000 } : { height: 2000 });
  const small = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  return { mimeType: 'image/jpeg', data: (small.base64 ?? '').replace(/^data:[^,]*,/, ''), filename: photo.fileName ?? 'receipt.jpg' };
}

let last: { draft: TransactionDraft; warnings: string[]; file: Picked } | null = null;
/** The scanned receipt with this id. Kept until the next scan, so opening the form twice is safe. */
export const getScan = (receiptId: string | undefined) => (receiptId && last?.draft.receiptId === receiptId ? last : null);

export async function scan(picked: Picked, categories: Category[]): Promise<string> {
  const { data, error } = await supabase.functions.invoke('scan-receipt', { body: { ...picked, categories: categories.map((c) => c.name) } });
  if (error) {
    if (!(error instanceof FunctionsHttpError)) throw new Error('No connection. Check your internet and try again.');
    const status = error.context.status as number;
    const code = (await error.context.json().catch(() => ({})))?.error as string | undefined;
    throw new Error(MESSAGES[code ?? ''] ?? (status === 404 ? MESSAGES.setup : 'The receipt could not be read. Try again, or add it by hand.'));
  }
  const receipt = receiptSchema.safeParse(data);
  if (!receipt.success) throw new Error('The receipt could not be read. Try again, or add it by hand.');
  const r = receipt.data;
  last = {
    file: picked,
    warnings: receiptWarnings(r),
    draft: {
      receiptId: r.receiptId,
      form: { type: 'expense', amount: r.total === null ? '' : toDb(r.total), occurredOn: r.date ?? dateStr(new Date()), merchant: r.merchant ?? '', note: '', categoryId: categories.find((c) => c.name === r.category)?.id ?? null, paymentMethodId: null, shared: false },
      items: r.items.map((i) => ({ name: i.name, quantity: String(i.quantity ?? 1), price: i.sen === null ? '' : toDb(i.sen) })),
    },
  };
  return r.receiptId;
}
