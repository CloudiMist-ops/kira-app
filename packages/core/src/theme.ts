import { z } from 'zod';

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const themeSchema = z.object({
  preset: z.string().max(40).default('strawberry'),
  primary: hex.nullable().default(null),
  accent: hex.nullable().default(null),
  mode: z.enum(['system', 'light', 'dark']).default('system'),
  wallpaperOpacity: z.number().min(0).max(1).default(0.35),
  layout: z.enum(['wallet', 'piggy', 'overview']).default('wallet'),
  mascot: z.enum(['bear', 'piggy', 'cat', 'bunny', 'mine']).default('bear'),
  lang: z.enum(['en', 'ms']).default('en'),
  cardOpacity: z.number().min(0.5).max(1).default(0.92),
});
export type ThemeSettings = z.infer<typeof themeSchema>;
export const DEFAULT_THEME: ThemeSettings = themeSchema.parse({});

function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text colour for a filled button, so any colour picked in the Theme Studio stays readable. */
export function readableOn(background: string, light = '#FFFFFF', dark = '#4A2B31'): string {
  if (contrast(background, light) >= 4.5) return light;
  if (contrast(background, dark) >= 4.5) return dark;
  return contrast(background, '#FFFFFF') >= contrast(background, '#000000') ? '#FFFFFF' : '#000000';
}

/** Darkens or lightens a colour just enough to be used for text on the given background. */
export function readableText(color: string, background: string): string {
  const target = luminance(background) > 0.18 ? 0 : 255;
  for (let step = 0; step <= 20; step++) {
    const mixed = '#' + [1, 3, 5].map((i) => {
      const c = parseInt(color.slice(i, i + 2), 16);
      return Math.round(c + ((target - c) * step) / 20).toString(16).padStart(2, '0');
    }).join('');
    if (contrast(mixed, background) >= 4.5) return mixed;
  }
  return target === 0 ? '#000000' : '#FFFFFF';
}
