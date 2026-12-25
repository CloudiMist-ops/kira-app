import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { secureStorage } from './secure-storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

export const isConfigured = /^https?:\/\//.test(url) && !url.includes('YOUR-PROJECT') && key.length > 10;
export const googleSignInEnabled = process.env.EXPO_PUBLIC_GOOGLE_SIGN_IN === '1';
export const appleSignInEnabled = process.env.EXPO_PUBLIC_APPLE_SIGN_IN === '1';

export const supabase = createClient(isConfigured ? url : 'http://localhost:1', isConfigured ? key : 'not-configured', {
  auth: { storageKey: 'olw-auth', storage: secureStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: Platform.OS === 'web', flowType: 'pkce' },
});

AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

/** Turns any error into one plain sentence for the screen. */
export function friendlyError(error: unknown): string {
  const e = error as { message?: string; code?: string; name?: string } | null;
  const message = e?.message ?? '';
  if (/network|fetch|timed? ?out/i.test(message) || e?.name === 'AuthRetryableFetchError') return 'No connection. Check your internet and try again.';
  if (e?.code === 'invalid_credentials') return 'That email or password is not right.';
  if (e?.code === 'email_not_confirmed') return 'Confirm your email first. Check your inbox.';
  if (e?.code === 'over_email_send_rate_limit') return 'Too many emails were sent. Try again in an hour.';
  if (e?.code === 'signup_disabled') return 'New accounts are closed for this app.';
  if (e?.code === 'user_already_exists') return 'This email already has an account. Sign in instead.';
  if (e?.code === 'weak_password') return 'That password is not strong enough. Use a longer one with upper and lower case letters, a number and a symbol.';
  // 22023 is raised by our own database functions, with a message written for people.
  if (e?.code === '22023' || e?.name === 'AuthApiError') return message;
  return 'Something went wrong. Nothing was lost, please try again.';
}
