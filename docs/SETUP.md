# Panduan pasang (GitHub, Supabase, Google, Cloudflare)

Hasilnya: web app di alamat sendiri, dipasang di iPhone melalui Safari. Tidak perlu akaun Apple Developer. Ikut turutan ini.

**Jangan sekali-kali** letak kunci Gemini, client secret Google atau secret/service_role key dalam kod, `.env`, GitHub Variables atau chat. Semuanya disimpan sebagai *secret* di Supabase.

## 1. Alat di komputer
Node.js 22 LTS, Git, akaun GitHub, Supabase, Google dan Cloudflare.

## 2. Supabase (database, log masuk, fungsi)
1. New project, region **Singapore**.
2. Dalam folder projek:
```bash
npm install
npx supabase login
npx supabase link --project-ref RUJUKAN_PROJEK
npx supabase db push
```
3. Semak Table Editor: tiada amaran "RLS disabled".
4. Authentication → Email: **hidupkan Confirm email** (jemputan pasangan melalui email bergantung padanya), kata laluan minimum 10 dengan huruf kecil, huruf besar, nombor dan simbol (peraturan yang sama ada dalam `packages/core/src/validation.ts`). Dalam Email Templates → **Confirm signup**, letak kod `{{ .Token }}` dalam isi email kerana app minta kod itu. Selepas kamu berdua mendaftar, matikan **Allow new users to sign up**.

## 3. Cloudflare Pages (alamat web)
1. Workers & Pages → Create → Pages → **Direct Upload**, beri nama (contoh `our-little-world`). Alamatnya `https://NAMA.pages.dev`.
2. My Profile → API Tokens → token dengan kebenaran **Cloudflare Pages: Edit** sahaja. Salin juga Account ID.

## 4. Supabase: alamat app
Authentication → URL Configuration: **Site URL** `https://NAMA.pages.dev`, dan tambah alamat yang sama dalam **Redirect URLs**.

## 5. Google Cloud (log masuk, Drive, Calendar)
1. console.cloud.google.com → projek baharu.
2. APIs & Services → Library: hidupkan **Google Drive API** dan **Google Calendar API**.
3. OAuth consent screen: External; tambah e-mel kamu berdua sebagai **Test users**.
4. Scopes: `drive.file` dan `calendar.app.created`.
5. Credentials → OAuth client ID → **Web application**. Authorised redirect URIs (dua-dua):
   - `https://RUJUKAN_PROJEK.supabase.co/auth/v1/callback` (log masuk Google)
   - `https://RUJUKAN_PROJEK.supabase.co/functions/v1/drive` (Drive dan Calendar)
6. Log masuk Google: Supabase → Authentication → Providers → Google, tampal Client ID dan Secret.

> Dalam mod **Testing**, Google menamatkan sambungan Drive/Calendar selepas 7 hari dan kamu perlu sambung semula. Untuk kekal, tukar consent screen kepada **In production**.

## 6. Kunci rahsia di Supabase
Ambil kunci Gemini **baharu** di aistudio.google.com/apikey. Jana kunci penyulitan:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```
Masukkan melalui Dashboard → Edge Functions → **Secrets** (lebih selamat daripada menaip di terminal):

| Nama | Nilai |
|---|---|
| `GEMINI_API_KEY` | kunci AI Studio |
| `GOOGLE_CLIENT_ID` | dari langkah 5 |
| `GOOGLE_CLIENT_SECRET` | dari langkah 5 |
| `DRIVE_TOKEN_KEY` | hasil arahan di atas |
| `APP_RETURN_URL` | `https://NAMA.pages.dev/drive` |

Kemudian:
```bash
npx supabase functions deploy scan-receipt analyse drive
```
> Pelan percuma Gemini membenarkan Google menggunakan apa yang dihantar. Tutup nombor kad pada resit, atau hidupkan billing.

## 7. GitHub (kod dan terbit automatik)
1. Cipta repository **Private**, kemudian:
```bash
git init && git add . && git commit -m "Our Little World" && git branch -M main
git remote add origin https://github.com/NAMA_ANDA/our-little-world.git && git push -u origin main
```
2. Settings → Secrets and variables → Actions:

| Jenis | Nama | Nilai |
|---|---|---|
| Variable | `EXPO_PUBLIC_SUPABASE_URL` | URL projek |
| Variable | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key |
| Variable | `EXPO_PUBLIC_GOOGLE_SIGN_IN` | `1` |
| Variable | `CLOUDFLARE_PROJECT` | nama projek Pages |
| Secret | `CLOUDFLARE_API_TOKEN` | token langkah 3 |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Account ID |

3. Tab Actions → jalankan semula jika perlu. Setiap push ke `main` diuji, kemudian diterbitkan.

## 8. Pasang di iPhone
Buka alamat di **Safari** → butang Share → **Add to Home Screen**. Buka dari ikon itu, log masuk, tekan **Turn on alerts** di tab Plan (perlu iOS 16.4 atau lebih baharu). Dalam Settings → **Google Drive & Calendar**, sambung akaun.

## 9. Senarai semakan pada iPhone (belum diuji pada peranti sebenar)
1. Daftar / log masuk Google, tutup dan buka semula.
2. Imbas satu resit sebenar, bandingkan setiap item sebelum Save.
3. Sambung Drive, lihat resit asal.
4. Tambah tugas bermasa, semak muncul dalam kalendar "Our Little World" di Google Calendar.
5. Airplane mode: tambah rekod, hidupkan semula internet, rekod dihantar.
6. Telefon kedua: Settings → Partner, jemput dengan email atau username; pasangan tekan Accept.

## Had yang perlu tahu
- Peringatan dalam app berbunyi hanya semasa app dibuka. Untuk bunyi semasa ditutup, guna Google Calendar atau Settings → Reminders → Add to phone calendar.
- Tiada widget Home Screen (web app tidak boleh).
- Data untuk mod offline disimpan dalam pelayar telefon tanpa penyulitan. Log keluar akan memadamnya; kunci telefon anda.
- Pelan percuma Supabase tiada backup dan projek dijeda selepas kira-kira seminggu tanpa aktiviti. Muat turun data dari Account secara berkala.

## Jalankan di komputer sendiri
Salin `apps/mobile/.env.example` kepada `apps/mobile/.env`, isi URL dan publishable key, kemudian `npm run app` dan tekan `w`.
