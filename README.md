# Momenku

Aplikasi web untuk mengubah foto dan video menjadi video rekap. Dirancang untuk browser HP dan tablet, dengan tata letak yang menyesuaikan desktop.

## Fitur

- Pilih foto dan video dari galeri perangkat
- Tujuh gaya video: Liburan Ceria, Umrah Syahdu, Reuni Nostalgia, Nonton Konser, Ulang Tahun, Pernikahan, dan Sinematik
- Gaya Pernikahan dan Sinematik dibuka dengan tirai yang terbuka, lalu ditutup dengan kartu judul di latar hitam
- Setiap video ditutup dengan animasi “Edited with Momenku”
- Dimensi video vertikal (9:16), persegi (1:1), dan lanskap (16:9)
- Teks tiga baris di awal, tengah, dan akhir video
- Pratinjau langsung, ganti musik dan durasi, serta urutkan media dengan seret dan lepas
- Unduh video gratis, dengan logo Momenku kecil di pojok kiri atas sepanjang video
- Halaman donasi dengan QRIS ARFAMADA DIGITAL, yang bisa dipindai atau diunduh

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
- `src/lib/fast-export.ts` — ekspor video lebih cepat dari waktu putar dengan WebCodecs
- `src/lib/export.ts` — alur ekspor, dengan cadangan perekaman real time lewat MediaRecorder

## Catatan

- Format unduhan mengikuti dukungan browser. Aplikasi mengutamakan MP4 dengan H.264 dan memakai WebM jika MP4 tidak tersedia.
- Browser yang mendukung WebCodecs mengekspor lebih cepat dari waktu putar. Browser lain merekam secara real time. Halaman perlu tetap terbuka selama proses.
- QRIS donasi ada di `public/qris.png`. Ganti berkas itu jika kode pembayarannya berubah.
