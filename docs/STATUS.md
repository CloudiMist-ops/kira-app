# Status

Kemas kini terakhir: 25 Disember 2026. Bentuk app: **web app telefon (PWA)**, bukan app iPhone berbayar.

## Siap (diuji dengan perkhidmatan tiruan)
- Kewangan: belanja/pendapatan, kad bank dan eWallet, bajet, komitmen, tabung, bayaran berulang, sejarah dengan penapis, banding harga, analisis, ramalan, PDF dan CSV.
- Resit: imbas dengan Gemini, semak sebelum simpan, fail asal ke Google Drive.
- AI analysis (Gemini), import Kira dan CSV.
- Plan: kalendar, tugas dengan tarikh, masa, ulangan dan peringatan, segerak ke Google Calendar.
- Offline: buka app dan tambah rekod, tugas dan ❤️ tanpa internet; dihantar kemudian.
- Home disusun semula: kad, ringkasan, Hari ini, Fungsi berkumpulan. 5 tab: Home, History, Plan, Love, Settings.
- Perancang rumah: stok, kenderaan, jadual, menu, wedding. Love, tema, BM/English.
- Log masuk e-mel; butang Google (aktif bila `EXPO_PUBLIC_GOOGLE_SIGN_IN=1`).
- GitHub Actions untuk uji dan terbit ke Cloudflare Pages.

## Ujian
`npm run check` (111 ujian lulus) dan `npm run build` (70 fail dalam `apps/mobile/dist`) disahkan. Ujian hujung ke hujung `tests/e2e/` memerlukan PostgreSQL & PostgREST (belum dipasang di VM ini).

## Dibaiki (25 Dis 2026)
- Nama paparan app ditukar kepada **Kira** (`manifest.webmanifest`, `build-web.mjs`, `app.config.ts`, `sign-in.tsx`).
- Ubah & padam tugas offline kini beratur dalam `olw-outbox` (`task-delete`) dan menyegerak acara Google Calendar (`putEvent`/`removeEvent`) melalui `gcalActionForTask`.
- `clearOfflineCache(true)` kini turut memadam `olw-outbox` semasa log keluar atau tukar akaun (`session.tsx`).
- 87 frasa UI tambahan diterjemah ke Bahasa Melayu dalam `apps/mobile/src/lib/i18n.ts`.
- Semakan fail WebP diperketat (`RIFF....WEBP`) dalam Edge Functions `drive` dan `scan-receipt`.
- Fail `apps/mobile/.env.example` ditambah supaya selaras dengan `docs/SETUP.md`.
- Galeri tangkap layar modul disimpan di `docs/preview/index.html` bersama 33 gambar dalam `docs/preview/img/`.
- 10 migration Supabase telah di-push ke projek `kira-app` (`yntqimnldhfncwnngqxf`).

## Nota pautan pasangan (dari STATUS.md lampiran)
- Nota lampiran menyebut aliran baharu (jemput guna email Google/username + Terima/Tolak, buang kod sekali guna), tetapi **kod & migration baharu tersebut tiada dalam arkib ini**; repo semasa masih guna kod jemputan 10 aksara.

## Belum diuji
iPhone/Safari sebenar, Gemini sebenar, Google sebenar (log masuk, Drive, Calendar), Cloudflare Pages (deploy), GitHub Actions, dan `tests/e2e/` penuh (PostgreSQL + PostgREST). Butang "Continue with Google" belum diliputi ujian.

## Had
Peringatan dalam app hanya semasa dibuka. Tiada widget. App tidak membaca acara lain dalam Google Calendar. Sebahagian contoh input/placeholder dalam mod BM sengaja dikekalkan dalam bentuk asal.


