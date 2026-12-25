import { useMemo } from 'react';
import { useTheme } from '@/theme/theme';
import { defaultName, translate } from './translate';

/** Translates the app's own words. Values given after the text fill each "{}" exactly as they are, so names people typed are never changed. */
export type Translate = (text: string, ...values: (string | number)[]) => string;

export function useT(): Translate {
  const lang = useTheme().settings.lang;
  return useMemo(() => (text: string, ...values: (string | number)[]) => translate(text, lang, values), [lang]);
}

/** Names of categories and payment methods: the ones the app made follow the language, the person's own stay as typed. */
export function useNameOf() {
  const lang = useTheme().settings.lang;
  return useMemo(() => (name: string) => defaultName(name, lang), [lang]);
}
