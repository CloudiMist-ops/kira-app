# Security

## Who can see what
| Data | Owner | Partner | Anyone else |
|---|---|---|---|
| Transactions, items, budgets, goals, memories | Read, write | Read only, and only when marked shared | Nothing |
| Category, shop and payment names | Read, write | Only names used by a shared record | Nothing |
| Hearts and streak | Read (written by a function) | Read | Nothing |
| Name and theme | Read, write | Read | Nothing |
| Items and prices from a shared record | Read, write | Read only | Nothing |
| Receipts, scan results, audit log, Drive connection | Read only | Nothing | Nothing |
| Google tokens, invitation codes | Nothing | Nothing | Nothing |

## How it is enforced
- RLS on every table; the `anon` role has no table or function rights at all.
- Composite foreign keys stop a record from pointing at another person's category, shop or receipt.
- Streaks, invitations and account deletion go through functions that check the caller.
- Invitation codes: 10 characters, stored as a hash, single use, 48 hours, only the newest works.
- Every change to money records is written to `audit_logs`, which nobody can edit through the API.
- Receipt scanning: the Gemini key stays in Supabase. The function checks the login, the file type (also its first bytes) and size, allows 40 scans a day, tells the model to ignore instructions inside the picture, and turns anything odd into an empty field. Nothing is saved until the person presses Save.
- The login session is kept in the iOS Keychain. The app contains only the public URL and publishable key.
- App lock (Face ID or phone passcode) hides figures after one minute away and in the app switcher. It is a screen lock, not encryption.
- Database tests cover the points above, including attempts by a third account.

## Still open
| Item | When |
|---|---|
| Separate PIN for the app (now the phone passcode is the fallback) | Phase 7 |
| Revoking the Apple token when an account is deleted (Apple requires it) | With Sign in with Apple |
| Limit on wrong invitation codes (40 random bits, so guessing is impractical, but there is no counter) | Phase 7 |
| Encrypted backups and a restore test | Phase 7 |
| Kira stores a Gemini key unencrypted in the browser. Remove it there after moving, and use a new key in Supabase | Now |
| Deleted transactions are hidden but kept until the account is deleted | Decide a retention period |
| `npm audit` findings in build tools | Review before each release |
| Independent review of the RLS rules | Before the App Store |

## Web app
- Kunci Gemini, client secret dan kunci penyulitan hanya di Supabase secrets. Refresh token disulitkan (AES-GCM) dan tidak sampai ke telefon.
- Skop Google: `drive.file` dan `calendar.app.created` sahaja.
- CSP dalam `_headers`. Cache offline dalam pelayar tidak disulitkan dan dipadam bila log keluar.
- AI analysis menghantar jumlah mengikut kategori dan soalan sahaja.

## Partner requests

- Nothing is connected until the invited person accepts. Requests last 7 days, one outgoing at a time, at most 10 a day.
- An email invitation is shown only to an account whose address is confirmed. **Keep "Confirm email" turned on in Supabase**, or someone could register with another person's address and receive their invitation.
- The sender gets the same answer whether or not the account exists. The table has no direct client access.
