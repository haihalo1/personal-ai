# Personal AI

Chat web pribadi (React + Vite) untuk BangunWeb AI Router. API key disimpan sebagai environment variable server-side dan tidak pernah dikirim ke browser.

## Deploy ke Vercel (gratis)
1. Jika API key pernah dibagikan di chat, screenshot, atau repo, segera cabut key tersebut dan buat key baru.
2. Upload folder ini ke repo GitHub, lalu di vercel.com: Add New > Project > pilih repo. Vercel mengenali Vite otomatis.
3. Sebelum Deploy, isi Environment Variables:
   - `BANGUNWEB_API_KEY` = API key baru dari dashboard BangunWeb
   - `APP_PASSWORD` = password panjang buatanmu untuk membuka aplikasi
4. Deploy, buka URL-nya, lalu masukkan `APP_PASSWORD`.

## Jalan lokal
`npm install` lalu `npx vercel dev` (perlu `vercel dev` supaya folder `api/` ikut jalan; `npm run dev` saja hanya menampilkan tampilan). Isi variabel lewat file `.env` (lihat `.env.example`).

## Catatan token
- Dropdown model diurutkan dari pengali terkecil.
- Hanya 12 pesan terakhir dikirim tiap request. Pakai "Chat baru" untuk topik baru.
- Jawaban dibatasi 1000 token (maks 2000 di server).
