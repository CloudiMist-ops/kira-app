# Notes for coding agents (Claude Code, Codex)

- Read docs/STATUS.md first: it lists what works, what was tested and what comes next. Update it when you finish something.
- Expo SDK 58. APIs differ from older versions: check https://docs.expo.dev/versions/v58.0.0/ or the types in node_modules before writing code. Install packages with `npx expo install`.
- Never edit a migration that is already on the live project. Add a new file in supabase/migrations.
- New table: enable RLS, grant only what is needed, add it to `export_my_data()`. New function: `revoke execute ... from public, anon`, then grant. The database tests check this.
- Money is integer sen in the app (`toSen`, `toDb`, `formatMYR`) and numeric(12,2) in Postgres. Never use floats for sums.
- Colours come from `useTheme()`. All backend access goes through `src/data/queries.ts` and `src/data/planner.ts`.
- Write texts in English in the code and add the Malay to `apps/mobile/src/lib/translate.ts` (a test checks this). Show words the person typed with `raw`; show category and payment method names with `useNameOf()`.
- Artwork must stay original. Do not add Lotso or other brand characters.
- Before finishing: `npm run check`.
