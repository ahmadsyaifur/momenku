# Momenku

Aplikasi web untuk mengubah foto dan video menjadi video rekap. Dirancang untuk browser HP dan tablet, dengan tata letak yang menyesuaikan desktop.

## Fitur

- Pilih foto dan video dari galeri perangkat
- Tujuh gaya video: Liburan Ceria, Umrah Syahdu, Reuni Nostalgia, Nonton Konser, Ulang Tahun, Pernikahan, dan Sinematik
- Dimensi video vertikal (9:16), persegi (1:1), dan lanskap (16:9)
- Teks tiga baris di awal, tengah, dan akhir video
- Pratinjau langsung, ganti musik dan durasi, serta urutkan media dengan seret dan lepas
- Unduh video gratis tanpa tanda air
- Halaman donasi dengan QRIS contoh

Semua pemrosesan terjadi di browser. Foto dan video pengguna tidak diunggah ke server.

## Menjalankan secara lokal

```bash
npm install
npm run dev
```

Buka http://localhost:4317.

Untuk build produksi:

```bash
npm run build
npm start
```

## Struktur

- `src/components/momenku/` — layar aplikasi
- `src/lib/renderer.ts` — penggambaran frame video di canvas
- `src/lib/music.ts` — pemuatan dan pemutaran musik latar
- `public/musik/` — musik bawaan, dibuat dengan `scripts/compose-music.ts` dan `scripts/render-music.mjs`
- `src/lib/export.ts` — perekaman video dengan MediaRecorder
- `public/contoh/` — media contoh dari Lorem Picsum (Unsplash)

## Catatan

- Format unduhan mengikuti dukungan browser. Aplikasi mengutamakan MP4 dengan H.264 dan memakai WebM jika MP4 tidak tersedia.
- Pembuatan video berlangsung secara real time, jadi halaman perlu tetap terbuka.
- Untuk menerima donasi sungguhan, ganti kotak QRIS contoh di `src/components/momenku/donation-step.tsx` dengan kode QRIS Anda.
