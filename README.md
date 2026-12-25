# Our Little World

Web app telefon (boleh guna offline) untuk dua orang: rekod belanja, imbas resit, banding harga, bajet, tabung dan satu ❤️ setiap hari. Ia menggabungkan fungsi **Kira** (versi web) dan boleh mengimport rekodnya.

**Mula di sini:** [docs/SETUP.md](docs/SETUP.md) (GitHub, Supabase, Google, Cloudflare).
**Apa yang sudah siap dan belum:** [docs/STATUS.md](docs/STATUS.md).

| Dokumen | Isi |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Bahagian sistem dan keputusan reka bentuk |
| [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Jadual, gambar rajah ER dan fungsi |
| [SECURITY.md](docs/SECURITY.md) | Siapa boleh nampak apa, dan perkara yang tinggal |

```
apps/mobile          web app (Expo SDK 58, React Native for Web, TypeScript)
  src/app            satu fail setiap skrin
  src/components     butang, kad, gambar beruang
  src/data           semua bacaan dan simpanan ke Supabase
  src/theme          warna dan tema
packages/core        kiraan wang, tarikh, bajet, streak dan semakan borang
supabase/migrations  struktur database, RLS dan fungsi
supabase/functions   imbas resit, analisis AI, Google Drive dan Calendar
supabase/tests       ujian database dan imbas resit
tests/e2e            ujian aplikasi penuh dengan dua pengguna
```

```bash
npm install      # sekali sahaja
npm run app      # jalankan di komputer, tekan w
npm run build    # bina web app ke apps/mobile/dist
npm run check    # semak TypeScript dan jalankan semua ujian
```
