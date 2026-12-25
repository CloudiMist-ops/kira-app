import { emailSchema, PASSWORD_RULE, passwordSchema } from '@olw/core';
import * as Apple from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Bear } from '@/components/art';
import { Button, Card, Field, Problem, Screen, Txt } from '@/components/ui';
import { useSession } from '@/lib/session';
import { appleSignInEnabled, googleSignInEnabled, friendlyError, supabase } from '@/lib/supabase';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

type Step = 'sign-in' | 'sign-up' | 'confirm' | 'forgot' | 'reset';
const TEXT: Record<Step, { title: string; body: string; button: string }> = {
  'sign-in': { title: 'Kira', body: 'Your money, your hearts, just for two.', button: 'Sign in' },
  'sign-up': { title: 'Create your account', body: 'Each person has their own account. You choose later what to share.', button: 'Create account' },
  confirm: { title: 'Check your email', body: 'Enter the code we sent you.', button: 'Confirm' },
  forgot: { title: 'Reset password', body: 'We will email you a code.', button: 'Send code' },
  reset: { title: 'Choose a new password', body: 'Enter the code from the email and a new password.', button: 'Save password' },
};

export default function SignIn() {
  const { colors } = useTheme();
  const { setRecovering } = useSession();
  const [step, setStep] = useState<Step>('sign-in');
  const [form, setForm] = useState({ name: '', email: '', password: '', code: '' });
  const [errors, setErrors] = useState<{ email?: string; password?: string; code?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [apple, setApple] = useState(false);
  useEffect(() => { if (appleSignInEnabled) Apple.isAvailableAsync().then(setApple, () => {}); }, []);

  const set = (key: keyof typeof form) => (v: string) => { setForm((f) => ({ ...f, [key]: v })); setErrors((e) => ({ ...e, [key]: undefined })); };
  const go = (next: Step) => { setStep(next); setErrors({}); setProblem(null); };

  async function submit() {
    const email = emailSchema.safeParse(form.email);
    const newPassword = step === 'sign-up' || step === 'reset';
    const password = newPassword ? passwordSchema.safeParse(form.password) : null;
    const code = form.code.trim();
    const next = {
      email: email.success ? undefined : email.error.issues[0]?.message,
      password: password && !password.success ? password.error.issues[0]?.message : step === 'sign-in' && !form.password ? 'Enter your password' : undefined,
      code: (step === 'confirm' || step === 'reset') && !/^\d{6,10}$/.test(code) ? 'Enter the numbers from the email' : undefined,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean) || !email.success) return;
    setBusy(true); setProblem(null);
    try {
      if (step === 'sign-in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.data, password: form.password });
        if (error) throw error;
      } else if (step === 'sign-up') {
        const { data, error } = await supabase.auth.signUp({ email: email.data, password: form.password, options: { data: { display_name: form.name.trim() } } });
        if (error) throw error;
        if (!data.session) go('confirm');
      } else if (step === 'confirm') {
        const { error } = await supabase.auth.verifyOtp({ email: email.data, token: code, type: 'signup' });
        if (error) throw error;
      } else if (step === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.data);
        if (error) throw error;
        setForm((f) => ({ ...f, password: '' }));
        go('reset');
      } else {
        setRecovering(true); // the code signs in; stay on this screen until the new password is saved
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          const { error } = await supabase.auth.verifyOtp({ email: email.data, token: code, type: 'recovery' });
          if (error) throw error;
        }
        const { error } = await supabase.auth.updateUser({ password: form.password });
        if (error) throw error;
        setRecovering(false);
      }
    } catch (e) { setProblem(friendlyError(e)); } finally { setBusy(false); }
  }

  async function withApple() {
    setProblem(null);
    try {
      const nonce = Crypto.randomUUID();
      const credential = await Apple.signInAsync({
        requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
        nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce),
      });
      if (!credential.identityToken) throw new Error('No identity token');
      const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce });
      if (error) throw error;
      // Apple gives the name only the first time.
      const name = credential.fullName?.givenName;
      if (name) await supabase.from('profiles').update({ display_name: name }).eq('id', data.user.id).eq('display_name', '');
    } catch (e) {
      if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') setProblem(friendlyError(e));
    }
  }

  const text = TEXT[step];
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: space.sm, paddingTop: space.xl }}>
        <Bear size={150} />
        <Txt kind="title" style={{ textAlign: 'center' }}>{text.title}</Txt>
        <Txt style={{ textAlign: 'center' }} color={colors.muted}>{text.body}</Txt>
      </View>
      <Card style={{ gap: space.lg }}>
        {step === 'sign-up' && <Field label="Your name" value={form.name} onChangeText={set('name')} autoComplete="given-name" maxLength={60} />}
        {step !== 'confirm' && step !== 'reset' && <Field label="Email" value={form.email} onChangeText={set('email')} error={errors.email} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" />}
        {(step === 'confirm' || step === 'reset') && <Field label="Code" value={form.code} onChangeText={set('code')} error={errors.code} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />}
        {step !== 'confirm' && step !== 'forgot' && (
          <Field label={step === 'reset' ? 'New password' : 'Password'} value={form.password} onChangeText={set('password')} error={errors.password} hint={step === 'sign-in' ? undefined : PASSWORD_RULE}
            secureTextEntry autoCapitalize="none" autoComplete={step === 'sign-in' ? 'current-password' : 'new-password'} textContentType={step === 'sign-in' ? 'password' : 'newPassword'} onSubmitEditing={submit} />
        )}
        <Problem error={problem} />
        <Button label={text.button} onPress={submit} busy={busy} />
        {step === 'sign-in' && googleSignInEnabled && <Button look="soft" label="Continue with Google" onPress={() => void supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } }).then(({ error }) => { if (error) setProblem(friendlyError(error)); })} />}
        {step === 'sign-in' && apple && <Apple.AppleAuthenticationButton buttonType={Apple.AppleAuthenticationButtonType.SIGN_IN} buttonStyle={colors.dark ? Apple.AppleAuthenticationButtonStyle.WHITE : Apple.AppleAuthenticationButtonStyle.BLACK} cornerRadius={26} style={{ height: 52 }} onPress={withApple} />}
      </Card>
      {step === 'sign-in' ? (
        <View><Button look="plain" label="Create an account" onPress={() => go('sign-up')} /><Button look="plain" label="Forgot password" onPress={() => go('forgot')} /></View>
      ) : <Button look="plain" label="Back to sign in" onPress={() => { setRecovering(false); void supabase.auth.signOut(); go('sign-in'); }} />}
    </Screen>
  );
}
