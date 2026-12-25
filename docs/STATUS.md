# Status

Kemas kini terakhir: 25 Disember 2026. Nama app: **Kira** (Our Little World). Bentuk app: **web app telefon (PWA)**, bukan app iPhone berbayar.

## Siap (diuji dengan perkhidmatan tiruan)
- Kewangan: belanja/pendapatan, kad bank dan eWallet, bajet, komitmen, tabung, bayaran berulang, sejarah dengan penapis, banding harga, analisis, ramalan, PDF dan CSV.
- Resit: imbas dengan Gemini, semak sebelum simpan, fail asal ke Google Drive.
- AI analysis (Gemini), import Kira dan CSV.
- Plan: kalendar, tugas dengan tarikh, masa, ulangan dan peringatan, segerak ke Google Calendar.
- Offline: buka app dan tambah/ubah/buang rekod, tugas dan ❤️ tanpa internet; dihantar kemudian (termasuk segerak ubah/buang tugas ke Google Calendar).
- Home disusun semula: kad, ringkasan, Hari ini, Fungsi berkumpulan. 5 tab: Home, History, Plan, Love, Settings.
- Perancang rumah: stok, kenderaan, jadual, menu, wedding. Love, tema, BM/English (semua teks).
- Log masuk e-mel; butang Google (aktif bila `EXPO_PUBLIC_GOOGLE_SIGN_IN=1`).
- Galeri tangkap layar modul disimpan di `docs/preview/index.html` bersama 33 gambar dalam `docs/preview/img/`.

## Pautan pasangan (dikemas kini 2026-12-25)
- Migration `20261225001100_partner_requests.sql` digabungkan: jemput melalui email Google/log masuk atau username; pasangan mesti tekan Terima. Kod sekali guna dibuang.
- App tidak menghantar email; pengirim beritahu sendiri (butang "Beritahu dia").
- Supabase mesti hidupkan **Confirm email** (lihat `docs/SETUP.md`).

## Pengerasan keselamatan & pembaikan (2026-12-25)
- Nama paparan app ditukar kepada **Kira** (`manifest.webmanifest`, `build-web.mjs`, `app.config.ts`, `sign-in.tsx`).
- Ubah & padam tugas offline beratur dalam `olw-outbox` (`task-delete`) dan menyegerak Google Calendar melalui `gcalActionForTask`.
- `clearOfflineCache(true)` memadam `olw-cache` dan `olw-outbox` semasa log keluar atau tukar akaun.
- Semakan fail WebP diperketat (`RIFF....WEBP`) dalam Edge Functions `drive` dan `scan-receipt`.
- Fail `apps/mobile/.env.example` ditambah supaya selaras dengan `docs/SETUP.md`.

## Pembaikan log masuk (2026-12-25)
- `sw.js` menyimpan `/` dan bukan `/index.html`: Cloudflare mengubah hala `/index.html`, jadi lawatan kedua gagal dengan ERR_FAILED.
- Skrin daftar menunjukkan peraturan kata laluan penuh, sama seperti Supabase, dan ralat `weak_password` kini jelas.

## Pembaikan bahasa (2026-12-25)
- Teks English ialah sumber; terjemahan BM dalam `apps/mobile/src/lib/translate.ts`. `apps/mobile/test/translate.test.ts` gagal jika ada teks baharu tanpa BM.
- Kategori dan cara bayaran asal ditunjukkan ikut bahasa (`useNameOf`); nama dalam database tidak diubah.
- Teks yang ditaip pengguna guna `raw` pada `Txt`/`Chip`, atau `t('Remove {}', nama)`, supaya tidak diterjemah.
- CSV dan laporan ikut bahasa; import CSV faham kedua-dua bahasa.

## Ujian
`npm run check` dan `npm run build` dijalankan selepas penggabungan. Ujian hujung ke hujung `tests/e2e/` memerlukan PostgreSQL & PostgREST; dijalankan penuh pada 2026-12-25 dengan PostgREST 14.1.

## Belum diuji
iPhone/Safari sebenar, Gemini sebenar, Google sebenar (log masuk, Drive, Calendar), Cloudflare Pages, dan GitHub Actions. Butang "Continue with Google" belum diliputi ujian.

## Had
Peringatan dalam app hanya semasa dibuka. Tiada widget. App tidak membaca acara lain dalam Google Calendar. Nama yang ditaip sendiri (kedai, tugas, kategori sendiri) tidak diterjemah.
