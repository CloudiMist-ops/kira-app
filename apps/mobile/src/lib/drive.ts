import { useQuery } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { ok } from '@/data/queries';
import { supabase } from './supabase';

const MESSAGES: Record<string, string> = {
  'no-calendar': 'Connect Google again in Settings and allow Calendar.', 'drive-denied': 'Allow the Drive permission to connect.',
  setup: 'Google Drive is not set up yet. See docs/SETUP.md.', 'not-connected': 'Connect Google Drive first, in Settings.', reconnect: 'Google access has ended. Connect Google Drive again.',
  gone: 'The file is no longer in your Google Drive.', expired: 'That took too long. Connect again.', size: 'That file is too large.', file: 'Use a picture or a PDF.', login: 'Sign in again, then try once more.',
};
async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('drive', { body });
  if (!error) return data as T;
  if (!(error instanceof FunctionsHttpError)) throw new Error('No connection. Check your internet and try again.');
  const code = (await error.context.json().catch(() => ({})))?.error as string | undefined;
  throw new Error(MESSAGES[code ?? ''] ?? (error.context.status === 404 ? MESSAGES.setup : 'Google Drive did not answer. Try again.'));
}

export interface DriveConnection { google_email: string; calendar: boolean; status: 'connected' | 'expired' | 'revoked'; last_checked_at: string | null }
export function useDrive() {
  return useQuery({ queryKey: ['drive'], queryFn: async () => (await ok<DriveConnection[]>(supabase.from('google_drive_connections').select('google_email,calendar,status,last_checked_at')))[0] ?? null });
}

/** Leaves the app for Google, which sends the person back to /drive with a one-time code. */
export async function connectDrive() {
  const { url } = await call<{ url: string }>({ action: 'start' });
  window.location.assign(url);
}
export const finishDrive = (code: string, state: string) => call({ action: 'finish', code, state });
export const putEvent = (taskId: string) => call({ action: 'event', taskId });
export const removeEvent = (taskId: string) => call({ action: 'unevent', taskId });
export const testDrive = () => call({ action: 'test' });
export const disconnectDrive = () => call({ action: 'disconnect' });
export const uploadReceipt = (receiptId: string, file: { data: string; mimeType: string }) => call({ action: 'upload', receiptId, data: file.data, mimeType: file.mimeType });
export const viewReceipt = (receiptId: string) => call<{ data: string; mimeType: string }>({ action: 'view', receiptId });
