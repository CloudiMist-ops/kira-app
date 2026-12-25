# Database

PostgreSQL on Supabase. The files in `supabase/migrations` are the source of truth. Every table with a `user_id` also points to `auth.users` and is removed with the account.

```mermaid
erDiagram
  budgets ||--o{ budget_categories : has
  categories ||--o{ budget_categories : has
  categories ||--o{ recurring_transactions : has
  categories ||--o{ transaction_items : has
  categories ||--o{ transactions : has
  profiles ||--o{ partner_requests : sends
  households ||--o{ household_members : has
  merchants ||--o{ product_aliases : has
  merchants ||--o{ transactions : has
  payment_methods ||--o{ recurring_transactions : has
  payment_methods ||--o{ transactions : has
  products ||--o{ product_aliases : has
  products ||--o{ transaction_items : has
  receipts ||--o{ receipt_processing_jobs : has
  receipts ||--o{ transactions : has
  recurring_transactions ||--o{ transactions : has
  savings_goals ||--o{ savings_contributions : has
  transactions ||--o{ transaction_items : has
```

| Table | Holds | Used by the app today |
|---|---|---|
| `profiles` | Name, currency, time zone, theme | Yes |
| `households` | A shared space for two | Yes |
| `household_members` | Who is in it (one owner, one partner) | Yes |
| `partner_requests` | Invitations by email or username, waiting for acceptance | Yes |
| `categories` | Name, emoji, colour | Yes |
| `payment_methods` | Cash, cards, e-wallet, DuitNow | Yes |
| `merchants` | Shops, one per name ignoring capitals | Yes |
| `recurring_transactions` | Bills and paydays | Yes |
| `receipts` | File details and Drive file ID, never the picture | Yes |
| `transactions` | Income and expenses | Yes |
| `budgets` | One per person per month | Yes |
| `budget_categories` | Limit per category | Yes |
| `savings_goals` | Tabung Impian | Yes |
| `savings_contributions` | Money in or out of a goal; the total is always their sum | Yes |
| `saved_routes` | Petrol and toll routes | Yes |
| `notification_preferences` | Alert choices | Not yet |
| `products` | Matched products | Yes |
| `product_aliases` | Receipt text that means a product | Yes |
| `transaction_items` | Receipt lines: original text and what was paid | Yes |
| `receipt_processing_jobs` | What the AI read, kept apart from the receipt | Yes |
| `google_drive_connections` | Connected email and status | Not yet |
| `love_checkins` | One row per person per day | Yes |
| `love_streaks` | Current, longest, total | Yes |
| `love_rewards` | Unlocked hearts | Yes |
| `love_memories` | Memory jar | Yes |
| `audit_logs` | What changed, old and new value | Yes |

## Functions the app may call
| Function | Purpose |
|---|---|
| `month_summary(month)` | Income, spending, budget and spending per category for the caller |
| `transaction_history(...)` | Filtered, searched, paged history |
| `save_budget(month, total, categories)` | Saves a month's budget in one step |
| `ensure_merchant(name)` | Finds or creates a shop |
| `save_transaction(id, data, items)` | Saves a record with its items in one step; sending it twice saves it once |
| `price_list(search)`, `product_prices(product)`, `merge_products(from, into)` | Prices per piece, worked out from the items |
| `post_recurring()` | Records regular payments that have come due, once |
| `month_days`, `month_analysis`, `monthly_spending` | Calendar, analysis and forecast figures |
| `start_scan`, `finish_scan` | Used by the scan-receipt Edge Function: login check, 40 scans a day, same-picture check |
| `import_kira(data)` | Brings in a Kira backup; importing twice adds nothing |
| `love_checkin(date, source)` | One heart per day; accepts taps up to 7 days late |
| `send_partner_request(to)`, `answer_partner_request(id, accept)`, `cancel_partner_request(id)`, `my_partner_requests()`, `set_username(name)`, `leave_household()` | Connect and disconnect |
| `export_my_data()`, `delete_my_account('DELETE')` | Take everything out, or remove everything |

Money is `numeric(12,2)`. The API returns it as text and the app counts in whole sen.

## Migrasi 20261225001000
`google_drive_connections` + `calendar`, `calendar_id`; `private.google_drive_states`, `private.ai_uses` (20 sehari). Fungsi: drive_*, receipt_for, ai_use, transaction_history (penapis kedai, cara bayar, tahun).
