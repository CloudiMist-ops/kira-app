import { dateStr, monthOf } from '@olw/core';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { MonthPicker } from '@/components/money';
import { Button, Card, Field, Problem, Screen, Txt } from '@/components/ui';
import { useOnline } from '@/lib/offline';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/palettes';
import { useTheme } from '@/theme/theme';

const MESSAGES: Record<string, string> = {
  setup: 'AI is not set up yet. Add GEMINI_API_KEY in Supabase, see docs/SETUP.md.', limit: 'You have asked 20 times today. Try again tomorrow.',
  quota: 'The Gemini limit is used up for now. Try again later.', empty: 'There are no records in this month yet.', login: 'Sign in again, then try once more.',
};

export default function Ai() {
  const online = useOnline(); const { settings } = useTheme();
  const [month, setMonth] = useState(monthOf(dateStr(new Date())));
  const [question, setQuestion] = useState('');
  const ask = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('analyse', { body: { month, question, lang: settings.lang } });
      if (!error) return (data as { text: string }).text;
      if (!(error instanceof FunctionsHttpError)) throw new Error('No connection. Check your internet and try again.');
      const code = (await error.context.json().catch(() => ({})))?.error as string | undefined;
      throw new Error(MESSAGES[code ?? ''] ?? 'Gemini did not answer. Try again.');
    },
  });
  return (
    <Screen top={false}>
      <MonthPicker month={month} onChange={(m) => { setMonth(m); ask.reset(); }} />
      <Card style={{ gap: space.md }}>
        <Field label="Your question (optional)" value={question} onChangeText={setQuestion} maxLength={300} placeholder="Where can we save?" multiline />
        <Button label="Analyse this month" busy={ask.isPending} disabled={!online} onPress={() => ask.mutate()} />
        {!online && <Txt kind="small">AI needs a connection.</Txt>}
        <Problem error={ask.error?.message} />
      </Card>
      {ask.data && <Card style={{ gap: space.sm }}><Txt>{ask.data}</Txt><Txt kind="small">Written by AI. Check the figures before you act on them.</Txt></Card>}
      <Txt kind="small">Only the month's totals by category are sent to Google Gemini, with your question. No shop names, notes or items.</Txt>
    </Screen>
  );
}
