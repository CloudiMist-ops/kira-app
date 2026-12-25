# Architecture

```mermaid
flowchart LR
  subgraph iPhone
    App[Expo / React Native app]
    KC[(Keychain: session)]
    W[Love Widget - phase 6]
  end
  App -->|publishable key + user token| API[Supabase API]
  App --- KC
  W -.-> API
  API -->|RLS| DB[(PostgreSQL)]
  App -->|receipt picture| EF[Edge Function: scan-receipt]
  EF --> Gemini
  EF -.-> Drive[Separate Google Drive]
  EF -->|as the signed-in person| DB
```
Dotted lines are not built yet.

## Decisions
Each one is a change from, or a choice within, the master prompt.

| # | Decision | Reason |
|---|---|---|
| 1 | One shared package `packages/core` instead of three (`shared-types`, `validation`, `business-logic`) | One consumer and a few hundred lines. Three packages add setup without separating anything. |
| 2 | Own theme tokens instead of NativeWind | The Theme Studio changes colours while the app runs, and every text colour is corrected for contrast. Tokens in one file do that directly. |
| 3 | React Query + React context; no Zustand or React Hook Form yet | Server data lives in React Query. The remaining state is theme and session. Add the libraries when a screen needs them. |
| 4 | The app talks to PostgreSQL through Supabase's API with RLS; Edge Functions only where a secret is needed (Gemini, Google) | Less code to maintain. Rules live in the database, where no client can skip them. |
| 5 | Sharing is per record (`private` / `shared`), read-only for the partner, two people at most | "No user should automatically access another person's financial records." |
| 6 | Leaving a household sets everything back to private on both sides | Otherwise a later partner would see what was shared with an earlier one. |
| 7 | Partner linking by request (`partner_requests`) | Invite by Google/sign-in email or username; nothing is connected until the other person accepts. Replaced the one-time code. |
| 8 | Drive refresh tokens in `private.google_drive_tokens`, not in `google_drive_connections` | The `private` schema is not reachable through the API at all. |
| 9 | Original bear and strawberry art. Theme is called "Strawberry", not "Lotso" | Lotso is a Disney/Pixar character. Using it risks App Store rejection and a takedown. |
| 10 | White text is not used on the brand pinks | White on #E85D75 is below 4.5:1 contrast. Dark berry text on #FFB7C5 is easy to read. |
| 11 | Native iOS tab bar | Looks and behaves like the rest of the iPhone. The web version exists only for previews and tests. |
| 12 | Wallpaper stays on the phone | Private photo, no reason to upload it. |
| 13 | No `price_history` table. Prices are read from the purchased items | A stored copy goes stale when a record is edited or deleted. |
| 14 | Our Little World is the base; Kira's features were rebuilt in it instead of joining the two codebases | Kira is a web page with browser storage and no accounts. A native app, a widget and sharing between two phones need this structure. Kira's rules for prices, forecasts, regular payments and receipt checks were kept. |
| 15 | The scan function uses the caller's own login, not Kira's shared passcode or a service key | One leaked passcode would open the Gemini quota to anyone. |
| 16 | No Cloudflare in front of Supabase for now | The app calls Supabase directly over HTTPS and Supabase has its own rate limits on login. A domain becomes useful for the privacy policy page the App Store and Google ask for. |

## Before Google Drive storage
- Google: an OAuth app left in "Testing" loses its Drive connection every 7 days. It must be published to "In production", which can ask for a real home page and privacy policy page. Use only the `drive.file` scope.
- Today the receipt picture is read and then dropped; only its fingerprint (SHA-256) is kept. The master prompt uploads to Drive before Gemini. If Drive is down the scan would stop, so the plan is: read first, queue the upload, retry it.
- Check the data terms of the Gemini plan before sending real receipts; free tiers may use content to improve products.

## Before phase 6 (widget)
- Needs the Apple Developer Program and a development build. Expo Go cannot show it.
- SDK 58 has the official `expo-widgets` package. Compare it with a hand-written Swift target first.
- The server side is ready: `love_checkin` accepts taps up to 7 days late and never counts a day twice.

## 25 Dis 2026: web app dan Google Calendar
- Sebab: pengguna tidak mahu bayar akaun Apple. Expo web diterbitkan sebagai PWA; widget iOS dibuang.
- Offline: cache bacaan dan barisan hantar dalam localStorage; simpanan guna id dari telefon supaya tidak berganda.
- Tugas: `planner_items` kind `task`, `data` {time, repeat, remind, doneOn, gcal}.
- Google Calendar: fungsi `drive` mencipta kalendar sendiri (skop `calendar.app.created`); id acara = id tugas.
