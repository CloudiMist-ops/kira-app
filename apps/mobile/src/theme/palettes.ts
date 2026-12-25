import { contrast, readableOn, readableText, type ThemeSettings } from '@olw/core';

/** The only place where interface colours are defined. Screens read them through useTheme(). */
interface Preset { label: string; primary: string; accent: string; light: Surface; dark: Surface }
interface Surface { background: string; card: string; soft: string; line: string; ink: string; muted: string }

export const PRESETS: Record<string, Preset> = {
  strawberry: {
    label: 'Strawberry', primary: '#FFB7C5', accent: '#E85D75',
    light: { background: '#FFF4F6', card: '#FFFFFF', soft: '#FFE3E9', line: '#F6D5DC', ink: '#4A2B31', muted: '#7F5F60' },
    dark: { background: '#241519', card: '#332025', soft: '#472A32', line: '#543740', ink: '#FFEDF0', muted: '#CFAAB1' },
  },
  peach: {
    label: 'Peach', primary: '#FFCDB2', accent: '#D9663F',
    light: { background: '#FFF6F1', card: '#FFFFFF', soft: '#FFE5D8', line: '#F5D8C8', ink: '#4B2F24', muted: '#806050' },
    dark: { background: '#231813', card: '#33241D', soft: '#473226', line: '#554034', ink: '#FFEFE7', muted: '#CFB1A2' },
  },
  lavender: {
    label: 'Lavender', primary: '#D9C6EE', accent: '#8258B5',
    light: { background: '#F8F4FC', card: '#FFFFFF', soft: '#EBE0F6', line: '#E0D2EE', ink: '#382A47', muted: '#6C5D7C' },
    dark: { background: '#1C1624', card: '#2A2234', soft: '#3B3049', line: '#4A3D59', ink: '#F5EDFD', muted: '#BBA9CE' },
  },
  candy: {
    label: 'Candy land', primary: '#F9B4D2', accent: '#C2256B',
    light: { background: '#FBF1FB', card: '#FFFFFF', soft: '#F8DDEE', line: '#EFCFE3', ink: '#48203A', muted: '#7A5870' },
    dark: { background: '#221320', card: '#321E2F', soft: '#472B42', line: '#553650', ink: '#FFECF7', muted: '#D0A9C4' },
  },
  matcha: {
    label: 'Matcha', primary: '#C4E3B2', accent: '#3F7D45',
    light: { background: '#F5FAF1', card: '#FFFFFF', soft: '#E3F1D9', line: '#D3E6C7', ink: '#26381F', muted: '#566B4C' },
    dark: { background: '#141C11', card: '#1F2A1B', soft: '#2C3B26', line: '#3A4C33', ink: '#EEF8E8', muted: '#ABC29F' },
  },
  sky: {
    label: 'Blue sky', primary: '#BBDDF7', accent: '#2A6FB0',
    light: { background: '#F1F8FE', card: '#FFFFFF', soft: '#DCEDFB', line: '#C9E0F5', ink: '#20344A', muted: '#526A82' },
    dark: { background: '#111A24', card: '#1B2734', soft: '#263747', line: '#34485C', ink: '#EAF4FD', muted: '#A2BACF' },
  },
  butter: {
    label: 'Butter', primary: '#FFE49A', accent: '#A86A12',
    light: { background: '#FFFBEF', card: '#FFFFFF', soft: '#FFF1C9', line: '#F2E2B0', ink: '#42351A', muted: '#736240' },
    dark: { background: '#1E1910', card: '#2C2618', soft: '#3D3521', line: '#4E442B', ink: '#FFF6DC', muted: '#CBBB90' },
  },
  cocoa: {
    label: 'Cocoa bear', primary: '#E7CDB9', accent: '#9B5F4C',
    light: { background: '#FBF6F1', card: '#FFFFFF', soft: '#F1E3D7', line: '#E6D4C5', ink: '#42302A', muted: '#75615A' },
    dark: { background: '#1F1815', card: '#2E2521', soft: '#40332D', line: '#4F413A', ink: '#F9EEE7', muted: '#C5B0A5' },
  },
};

export interface Colors extends Surface {
  dark: boolean;
  /** Filled buttons and the budget bar. */
  primary: string;
  onPrimary: string;
  /** Hearts and icons. */
  accent: string;
  /** Accent, adjusted so it can be read as text on a card. */
  accentText: string;
  danger: string;
  good: string;
}

export function buildColors(settings: ThemeSettings, dark: boolean): Colors {
  const preset = PRESETS[settings.preset] ?? PRESETS.strawberry!;
  const surface = dark ? preset.dark : preset.light;
  const primary = settings.primary ?? preset.primary;
  const accent = settings.accent ?? preset.accent;
  // The softest surface is the hardest to read on, so text colours are checked against it.
  const hardest = contrast(accent, surface.soft) < contrast(accent, surface.card) ? surface.soft : surface.card;
  return {
    ...surface, dark, primary, accent,
    onPrimary: readableOn(primary),
    accentText: readableText(accent, hardest),
    danger: readableText('#C0353B', hardest),
    good: readableText('#2F7D4F', hardest),
  };
}

export const SWATCHES = ['#FFB7C5', '#E85D75', '#FFE0D2', '#FFCDB2', '#E9DDF5', '#8258B5', '#C9E4D2', '#2E8584', '#CFE3F5', '#9B7770'];
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 12, md: 18, lg: 28 } as const;
export const font = { display: 'Fredoka_600SemiBold', medium: 'Fredoka_500Medium' } as const;
