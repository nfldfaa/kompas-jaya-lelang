# Kompas Jaya Lelang — Website

Website statis berbasis HTML, CSS, dan JavaScript vanilla. Tidak memerlukan proses build atau dependency npm.

## Deploy ke Vercel

1. Import repository ini ke Vercel.
2. Set **Framework Preset** ke `Other`.
3. Biarkan **Build Command** dan **Output Directory** kosong/default; root project berisi `index.html`.
4. Deploy.

## Struktur

- `index.html` — entry point dan metadata.
- `styles.css`, `v13.css` — styling.
- `app.js` — routing hash, halaman publik, dan dashboard prototipe.
- `data.js` — data awal perusahaan, aset, berita, dan struktur organisasi.
- `icons.js` — ikon SVG.
- `img/`, `fonts/` — aset visual lokal.

## Catatan sebelum produksi

- Dashboard `#internal` masih berupa prototipe sisi-klien. Data tersimpan di `localStorage` browser, bukan database bersama, dan belum memiliki autentikasi. Jangan gunakan untuk pengelolaan data produksi atau data sensitif.
- Mode demo aset aktif secara default untuk pratinjau. Periksa data demo sebelum website dipublikasikan.
- Data aset awal dan foto pada tahap desain perlu diverifikasi/diganti dengan data dan foto resmi terbaru sebelum go-live.
- GSAP dan ScrollTrigger dimuat dari CDN Cloudflare; animasi memiliki fallback saat library tidak tersedia.
