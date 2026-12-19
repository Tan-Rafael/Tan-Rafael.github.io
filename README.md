# Portfolio 3D Chen Cai Lian (`@Tan-Rafael`)

Situs portfolio 3D interaktif untuk profil GitHub **Tan-Rafael**. Arah desain yang disetujui: **Terminal Orbit**, ditambah terbang menembus jaringan saraf, konsol perintah Ctrl+K, roadmap sebagai orbit planet, timeline sebagai commit graph, dan inti AI berbingkai kawat dengan jendela kode yang mengorbit. Dunia 3D memecah menjadi serpihan setiap berpindah dimensi, judul bagian ditulis ulang dengan efek acak-lalu-terbaca, laser menyorot kata demi kata, dan figur rasi holografis serta jaringan saraf menghiasi tepi layar.

Isi yang sudah dikonfirmasi: nama Chen Cai Lian, akun GitHub `Tan-Rafael`, cita-cita menjadi AI Engineer (ditulis sebagai arah, bukan jabatan), dan bahasa kode Python. Semua yang lain masih contoh dan **diberi label "contoh" di halaman** sampai Anda mengisinya (lihat [`docs/CONTENT-NEEDED.md`](../docs/CONTENT-NEEDED.md)).

> Status: situs sudah dibangun dan diuji di lingkungan pengembangan (laporan di [`docs/TEST-REPORT.md`](../docs/TEST-REPORT.md)). **Belum ada yang di-push, dipublikasikan, atau dideploy ke GitHub**, dan workflow di `.github/` belum pernah berjalan di GitHub. Alamat situs yang diharapkan, `https://tan-rafael.github.io/` (atau `https://tan-rafael.github.io/<nama-repo>/`), belum diverifikasi.

## Isi situs

Sembilan "dimensi" (bagian) dengan tautan langsung `#hero`, `#about`, `#skills`, `#projects`, `#github`, `#roadmap`, `#arcade`, `#journey`, `#contact`; `#projects/<slug>` membuka rincian satu proyek.

| Fitur | Di mana |
|---|---|
| Scene 3D tunggal (Terminal Orbit), cinematic scroll-story, efek dunia pecah | `src/scene/`, `src/fx/` |
| Bahasa Indonesia / English, tombol di pojok kanan atas | `src/i18n/dict.ts` |
| Tema otomatis / gelap / terang (siklus lewat tombol tema) | `src/styles/tokens.css`, `src/scene/palette.ts` |
| Pengaturan (ikon penggeser): gerak on/off, intensitas, goyangan kamera, kualitas grafis, reset tampilan | `src/components/Controls.tsx` |
| Konsol perintah `Ctrl+K` / `⌘K`: pergi ke bagian, ganti tema/bahasa/gerak, intip scene, reset, cetak CV, main Snake, buka Python, buka proyek | `src/lib/commands.ts`, `src/components/Console.tsx` |
| Mode intip scene (ikon mata): menyembunyikan panel sementara; `Esc` kembali | `Controls.tsx`, `App.tsx` |
| Proyek otomatis dari repo publik (+ pin manual), pencarian, filter bahasa dan topik, urutan | `src/components/sections/Projects.tsx`, `src/lib/projects.ts` |
| Aktivitas GitHub: repo, bintang, pengikut, bahasa teratas, grafik 12 minggu, status sumber data | `src/components/sections/Github.tsx`, `src/services/` |
| Roadmap menuju AI Engineer (orbit planet), Perjalanan (commit graph), Skill, Kontak | `src/components/sections/basic.tsx`, `src/data/` |
| Snake dengan skor tertinggi di browser (kunci `c3d:snake-best`) | `src/components/Snake.tsx`, `src/lib/snake.ts` |
| Playground Python di browser (Pyodide 0.29.5), diunduh hanya saat dibuka | `src/components/PythonLab.tsx`, `public/py-worker.js` |
| Cetak CV satu halaman dari data profil (tombol printer atau konsol) | `src/components/PrintCv.tsx`, `src/styles/print.css` |
| Metadata SEO, Open Graph, JSON-LD, `robots.txt`, `sitemap.xml`, gambar pratinjau 1200×630 | `index.html`, `vite.config.ts`, `public/og.png` |
| Cadangan tanpa WebGL (figur rasi statis + pemberitahuan), tanpa JavaScript (nama dan tautan GitHub), dan `prefers-reduced-motion` | `src/lib/webgl.ts`, `index.html` |

## Menjalankan

Perlu Node ≥ 22.12 dan npm.

```bash
npm ci               # pasang dependensi sesuai package-lock.json
npm run dev          # http://127.0.0.1:5173
npm run build        # tsc --noEmit lalu vite build -> dist/
npm run preview      # menyajikan dist/ di http://127.0.0.1:4173
```

Saat `npm run dev`, halaman `/scene-lab.html` merender scene saja (tanpa UI) untuk pemeriksaan visual. Halaman itu hanya untuk pengembangan dan tidak ikut build produksi.

### Skrip npm

| Perintah | Fungsi |
|---|---|
| `npm run typecheck` | TypeScript strict, tanpa menulis berkas |
| `npm run lint` | ESLint (termasuk aturan aksesibilitas `jsx-a11y` dan React hooks) |
| `npm test` | Uji unit dan komponen (Vitest, jsdom) |
| `npm run test:e2e` | Uji browser (Playwright, Chromium) terhadap hasil build; **jalankan `npm run build` dulu** |
| `npm run data:github` | Mengambil snapshot data GitHub ke `public/data/github.json` (token hanya dari lingkungan) |
| `npm run og` | Membuat ulang `public/og.png` (1200×630, PNG 8-bit teroptimasi) |
| `npm run check:base` | Memeriksa bahwa hasil build patuh pada base path dan URL situs |
| `npm run pyodide:selfhost` | Menyalin runtime Pyodide dari `node_modules` ke `public/pyodide/` |

Untuk menjalankan uji e2e di komputer sendiri, pasang browsernya sekali: `npx playwright install chromium`. Di mesin ini Chromium sudah tersedia sehingga langkah itu tidak dijalankan.

## Mengisi dan mengubah konten

Satu sumber kebenaran untuk isi; komponen tidak berisi teks profil sendiri.

| Yang diubah | Berkas |
|---|---|
| Handle, nama, URL, repo yang di-pin atau disembunyikan, versi dan lokasi Pyodide, SEO, tampilkan/sembunyikan isi contoh | `src/config/site.ts` |
| Teks perkenalan, kalimat hero, kontak yang boleh tampil | `src/data/profile.ts` |
| Skill | `src/data/skills.ts` |
| Proyek manual (di luar repo publik) | `src/data/projects.ts` |
| Tahap roadmap dan statusnya (`done`, `now`, `next`, `later`) | `src/data/roadmap.ts` |
| Tonggak perjalanan | `src/data/timeline.ts` |
| Semua teks antarmuka dua bahasa | `src/i18n/dict.ts` |

Entri bertanda `sample: true` tampil dengan label "contoh". Setelah data asli terisi, ubah `showSamples` di `src/config/site.ts` menjadi `false` supaya sisa isi contoh disembunyikan dan bagian tanpa data menampilkan keadaan kosong yang jujur. Jangan memasukkan kontak (email, LinkedIn) yang belum Anda izinkan tampil di situs publik.

### Lapisan tema dan gerak

- Token warna, jarak, dan font ada di `src/styles/tokens.css` (gelap sebagai dasar; terang menimpa lewat `data-theme`).
- Palet scene 3D per tema di `src/scene/palette.ts`; titik kunci kamera per dimensi di `src/scene/rig.ts`.
- Preferensi pengunjung (`lang`, `theme`, `motion`, `intensity`, `sway`, `quality`) disimpan di `localStorage` kunci `c3d:settings` dan divalidasi saat dibaca (`src/state/settings.tsx`). Gerak otomatis mati bila sistem meminta `prefers-reduced-motion`, kecuali pengunjung memilih lain.
- Titik patah tata letak ponsel: `src/config/layout.ts` (760 px).

## Data GitHub: yang langsung, yang tersimpan

Situs tidak pernah memakai token di browser. Sumber data, berurutan (`src/services/github.ts`):

1. **Cache lokal** di browser pengunjung, segar 30 menit (`gh3d:v1:tan-rafael`).
2. **Snapshot saat build** (`data/github.json`, dibuat `npm run data:github` di workflow deploy, dibangun ulang tiap 6 jam). Dipakai bila umurnya di bawah 48 jam; bila lebih tua dari 6 jam, situs menyegarkannya diam-diam lewat API langsung.
3. **API publik GitHub** (REST, tanpa token), batas laju sekitar 60 permintaan per jam per alamat IP pengunjung.
4. **Data lama** dari cache atau snapshot bila langkah 3 gagal, ditandai "stale".
5. Keadaan **memuat, kosong, galat, atau kena batas laju** yang ditampilkan apa adanya.

Grafik aktivitas berasal dari peristiwa publik (GitHub hanya menyediakan sekitar 90 hari terakhir), jadi hari yang lebih lama bisa tidak tercatat; halaman menyebutnya. Dengan token bawaan di Actions, skrip snapshot mencoba kalender kontribusi (GraphQL) dan memakai peristiwa publik bila ditolak.

Yang dipanggil browser pengunjung: `api.github.com` (data publik) dan, hanya saat playground Python dibuka, `cdn.jsdelivr.net` (runtime Pyodide, sekitar 10 MB). Font dilayani dari situs sendiri. Tidak ada analitik atau pelacak.

## Deploy ke GitHub Pages

Workflow ada di `.github/workflows/`: **CI** (typecheck, lint, uji unit, build pada base `/` dan `/portfolio/` beserta `check:base`, uji e2e) dan **Deploy ke GitHub Pages** (periksa, ambil snapshot, build, periksa base path, publikasi; berjalan saat push ke `main`, tiap 6 jam, dan manual). `.github/dependabot.yml` meminta pembaruan versi mingguan.

> Workflow hanya terbaca GitHub bila `.github/` berada di **akar repositori**. Salin **isi** folder `site/` ke akar repositori situs Anda (bukan folder `site/` itu sendiri).

1. **Buat repositori.** Dua pilihan:
   - Bernama `Tan-Rafael.github.io` → situs di `https://tan-rafael.github.io/` (base `/`).
   - Bernama lain, mis. `portfolio-3d` → situs di `https://tan-rafael.github.io/portfolio-3d/` (base `/portfolio-3d/`).
   Workflow menghitung base dan URL dari nama repositori sendiri; Anda tidak perlu mengubah kode.
2. **Unggah kode** ke cabang `main` (lewat antarmuka web atau git).
3. **Aktifkan Pages:** *Settings → Pages → Build and deployment → Source = "GitHub Actions"*. Tanpa langkah ini tahap publikasi gagal.
4. **Jalankan:** tab *Actions* → *Deploy ke GitHub Pages* → *Run workflow* (atau push ke `main`). Tahap *Publikasi* menampilkan alamat akhir.
5. **Periksa** alamat itu di peramban (dan di ponsel), lalu isi `portfolioUrl` di paket README profil dengan alamat tersebut.

### Variabel opsional

Di *Settings → Secrets and variables → Actions → Variables* (variabel, bukan rahasia):

| Variabel | Arti |
|---|---|
| `SITE_URL` | Alamat dasar bila memakai domain sendiri, mis. `https://contoh.dev` (tanpa garis miring akhir) |
| `SITE_BASE` | Base path bila tidak mengikuti aturan nama repositori, mis. `/` untuk domain sendiri |
| `SELF_HOST_PYODIDE` | `true` untuk menyajikan runtime Pyodide dari situs sendiri (menambah sekitar 12 MB di `dist/`) alih-alih CDN jsDelivr |

Secara lokal, nilai yang sama diatur lewat `VITE_BASE`, `VITE_SITE_URL`, dan `VITE_PYODIDE_BASE` (lihat `.env.example`). Contoh membangun untuk sub-path: `VITE_BASE=/portfolio-3d/ VITE_SITE_URL=https://tan-rafael.github.io npm run build`, lalu `npm run check:base -- --dir dist --base /portfolio-3d/ --site https://tan-rafael.github.io`.

### Yang perlu Anda ketahui

- GitHub dapat menunda jadwal saat beban tinggi dan **menonaktifkan workflow terjadwal pada repositori publik setelah 60 hari tanpa aktivitas**; jalankan manual untuk menyalakannya lagi.
- Versi action di workflow (`checkout@v7`, `setup-node@v7`, `configure-pages@v6`, `upload-pages-artifact@v5`, `deploy-pages@v5`) saya ambil dari salinan tersimpan halaman rilis resmi (Okt 2026) dan **belum diverifikasi langsung**. Bila sebuah tahap gagal dengan "Unable to resolve action", ubah ke versi mayor yang tersedia.
- Pages gratis untuk repositori publik. Repositori privat bergantung pada paket akun Anda.
- Memperbarui README profil adalah paket terpisah: lihat [`../profile-readme/SETUP.md`](../profile-readme/SETUP.md).

## Aksesibilitas dan ketahanan

Tautan "lewati ke konten", navigasi penuh dengan keyboard (termasuk konsol, dialog, Snake, tab Arcade), fokus yang terlihat, label ARIA, kontras teks yang diukur di uji, `prefers-reduced-motion`, dan cadangan tanpa WebGL. Resolusi dan jumlah titik dibatasi di ponsel. Hasil pemeriksaan sebenarnya ada di laporan uji, termasuk apa yang **tidak** bisa diukur (kecepatan di perangkat nyata).

## Struktur

```
site/
  index.html              kerangka, metadata SEO (placeholder diisi saat build)
  vite.config.ts          base path, plugin SEO, konfigurasi Vitest
  public/                 favicon, og.png, py-worker.js
  scripts/                data:github, og, check:base, pyodide:selfhost (+ uji)
  e2e/                    uji browser 01-12 dan pembantunya
  src/
    config/               site.ts, base.ts, pyodide.ts, runtime.ts, layout.ts
    data/                 profile, skills, projects, roadmap, timeline, sections
    i18n/                 kamus dua bahasa
    services/             adaptor GitHub (githubCore.ts murni, github.ts dengan cache dan snapshot)
    state/                pengaturan, status aplikasi, hook data GitHub
    scene/                mesin Three.js (dimuat belakangan sebagai chunk terpisah)
    fx/                   efek teks (acak, laser) dan figur holografis
    components/           UI, bagian-bagian halaman, Snake, PythonLab, PrintCv
    styles/               token, tata letak, komponen, cetak
  .github/                workflow CI dan Deploy, Dependabot
```

## Batasan yang diketahui

- Kecepatan frame di perangkat nyata **belum diukur**: pengujian memakai Chromium tanpa GPU (SwiftShader). Kontrol kualitas (`auto`/`high`/`low`) dan batas piksel di ponsel ada untuk perangkat yang lemah.
- Uji sudah menyentuh Chromium saja; Firefox dan Safari (termasuk iOS) belum diuji.
- Playground Python butuh unduhan Pyodide dari CDN (atau salinan sendiri) dan hanya diuji dengan runtime sungguhan lewat salinan lokal, bukan dari jsDelivr.
- Alamat situs, hasil workflow di GitHub, dan tampilan di dalam GitHub belum diverifikasi karena tidak ada yang dipublikasikan dari sini.
