import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['packages/**/*.test.ts', 'apps/**/test/*.test.ts', 'supabase/tests/**/*.test.ts'], testTimeout: 60_000, hookTimeout: 60_000 } });
