# Dapin AI

Chat web Dapin AI (React + Vite) untuk BangunWeb AI Router. API key disimpan sebagai environment variable server-side dan tidak pernah dikirim ke browser.

## Fitur
- Tambahkan foto (JPEG, PNG, WebP, GIF) dan file teks/kode ke pesan. Foto memerlukan model yang mendukung input gambar.
- Upload plugin JSON berisi `name` dan `instructions`; plugin menambahkan instruksi ke chat dan tidak menjalankan kode.
- Riwayat hingga 20 percakapan disimpan di browser yang digunakan. Menghapus data browser juga akan menghapus riwayat dan plugin.

Contoh plugin:
```json
{
  "name": "Tutor Bahasa",
  "instructions": "Jelaskan istilah sulit dengan bahasa Indonesia sederhana."
}
```

## Deploy ke Vercel (gratis)
1. Jika API key pernah dibagikan di chat, screenshot, atau repo, segera cabut key tersebut dan buat key baru.
2. Upload folder proyek ini ke repo GitHub, lalu di vercel.com: Add New > Project > pilih repo. Vercel mengenali Vite otomatis.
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
