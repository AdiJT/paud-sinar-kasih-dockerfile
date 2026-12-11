# Website Profil Sekolah — PAUD Sinar Kasih

Website profil resmi untuk **PAUD Sinar Kasih** (Kota Kupang, Nusa Tenggara Timur).  
Proyek ini dibangun menggunakan arsitektur **Cloudflare Workers (dengan Aset Statis) + Cloudflare D1 + Astro Server-Side Rendering (SSR) + Tailwind CSS** yang ringan, cepat, ramah perangkat seluler (*mobile-first*), tanpa kartu kredit/biaya nol (*100% free tier*), dan mendukung pembaruan konten dinamis langsung dari basis data tanpa perlu build ulang.

---

## Deploy ke Coolify (Dockerfile + Cloudflare D1)

`Dockerfile` menjalankan **Astro SSR dengan adapter Node.js standalone** di port **4321**. Database tetap Cloudflare D1; build Node mengaksesnya melalui REST API Cloudflare, termasuk sesi admin, konten, pendaftaran, dan BLOB media. Build Cloudflare Workers masih tersedia melalui `npm run build` tanpa `ASTRO_RUNTIME=node`.

Image memakai pengguna non-root dan dependensi produksi. Server Node juga menerapkan header `noindex` pada aset statis dan menangani penghentian container melalui SIGTERM.

### Pengaturan aplikasi Coolify

1. Hubungkan repository ini sebagai aplikasi dengan **Build Pack / Build Strategy: Dockerfile**.
2. Gunakan **Base Directory: `/`**, **Dockerfile Location: `/Dockerfile`**, dan **Ports Exposes: `4321`**. Perintah build dan start sudah ditentukan dalam Dockerfile.
3. Tambahkan domain HTTPS aplikasi, lalu isi variabel berikut di **Environment Variables**:

| Variabel | Ketersediaan | Nilai |
| --- | --- | --- |
| `SITE_URL` | Build dan runtime | URL HTTPS domain aplikasi, misalnya `https://sekolah.example.com`. Domain ini dipakai untuk validasi host dan header proxy; perubahan domain memerlukan rebuild. |
| `CLOUDFLARE_ACCOUNT_ID` | Runtime saja | Account ID pemilik D1, sesuai `account_id` di `wrangler.jsonc`. |
| `CLOUDFLARE_D1_DATABASE_ID` | Runtime saja | Database ID D1, sesuai `d1_databases[0].database_id` di `wrangler.jsonc`. |
| `CLOUDFLARE_API_TOKEN` | Runtime saja, rahasia | API token dengan izin **Account > D1 > Edit** (D1 Write), dibatasi ke akun pemilik database. |
| `ADMIN_RAHASIA` | Runtime saja, rahasia | Rahasia admin minimal 24 karakter. |
| `SESI_KUNCI` | Runtime saja, rahasia | Kunci sesi acak minimal 32 karakter. |
| `EMAIL_API_KEY` | Runtime saja, rahasia | API key Resend untuk formulir kontak dan pendaftaran. |
| `EMAIL_PENERIMA` | Runtime saja | Email sekolah/penerima yang diizinkan Resend. |
| `EMAIL_PENGIRIM` | Runtime saja | Alamat pengirim Resend, misalnya `onboarding@resend.dev`. |
| `PENDAFTARAN_AKTIF` | Runtime saja | `true` atau `false`; pengaturan pada database tetap digunakan oleh aplikasi. |
| `WHATSAPP_TUJUAN_SEMENTARA` | Runtime saja, opsional | Kosongkan untuk memakai nomor resmi sekolah. |

Jangan aktifkan ketersediaan **build** untuk token dan rahasia. Variabel yang sebelumnya disimpan di Cloudflare Worker perlu diisi juga di Coolify. `HOST=0.0.0.0`, `PORT=4321`, dan `NODE_ENV=production` sudah ditetapkan dalam image. Pastikan proxy Coolify meneruskan `Host`, `X-Forwarded-Host`, `X-Forwarded-Proto`, dan `X-Forwarded-For` serta akses publik melewati proxy.

4. Gunakan health check bawaan Dockerfile (nonaktifkan override **Healthcheck** di dashboard), atau atur HTTP health check **GET `/`**, port **4321**. Image menyediakan `curl` untuk keduanya.
5. Sebelum deployment pertama ke database baru, terapkan migrasi dan seed dari komputer pengembang yang memiliki akses Cloudflare:

   ```bash
   npx wrangler d1 migrations apply DB --remote
   npx wrangler d1 execute DB --remote --file=migrations/seed.sql
   ```

   Database yang sudah digunakan tetap memakai data yang ada. Container tidak menjalankan migrasi atau seed otomatis saat start/redeploy. Tidak diperlukan volume database di Coolify karena data, sesi, dan unggahan media berada di D1.

6. Klik **Deploy**, lalu periksa beranda, login admin, penyimpanan konten, dan formulir melalui domain HTTPS. Akun bawaan berasal dari migrasi proyek; ubah kata sandinya melalui profil akun sebelum situs digunakan.

### Menjalankan image secara lokal

```bash
docker build --build-arg SITE_URL=http://localhost:4321 -t paud-sinar-kasih .
docker run --rm --name paud-sinar-kasih -p 4321:4321 --env-file .env paud-sinar-kasih
```

Isi `.env` berdasarkan `.env.example` dengan kredensial D1 dan rahasia yang sesuai. Perintah ini mengakses **database D1 yang ditentukan**, sehingga gunakan database terpisah untuk pengujian. `.env`, `.dev.vars`, data emulator, dan dependensi lokal dikecualikan dari build context oleh `.dockerignore`. Tidak ada kredensial yang perlu disalin ke image.

Koneksi dari Coolify menggunakan D1 REST API sehingga memiliki latensi jaringan dan batas laju API Cloudflare. Token dibutuhkan untuk membaca maupun mengubah data. Pengujian konektor tanpa kredensial atau akses database: `npm run uji-d1-http` (Node 24).

Untuk menguji build Node melalui simulasi proxy HTTPS dan D1 REST lokal (SSR, login, sesi, CSRF, mutasi konten, serta unggah/baca media), gunakan Node 24 dan PowerShell:

```powershell
$env:ASTRO_RUNTIME = 'node'
$env:SITE_URL = 'https://sekolah.example.com'
npm run build
npm run uji-coolify
Remove-Item Env:ASTRO_RUNTIME
Remove-Item Env:SITE_URL
```

Simulasi memakai SQLite di memori, tidak membaca token Cloudflare asli, dan tidak mengubah database D1. Ini memeriksa aplikasi hasil build; build image Docker tetap perlu diverifikasi di mesin Docker/Coolify.

Referensi: [Dockerfile di Coolify](https://coolify.io/docs/applications/builds/dockerfile), [adapter Node.js Astro](https://docs.astro.build/en/guides/integrations-guide/node/), dan [D1 Query API](https://developers.cloudflare.com/api/d1/methods/query/).

---

## 📌 Status Data Proyek & Pelacakan Metadata

Tampilan website dibuat **bersih tanpa penanda/badge dummy di tampilan halaman**. Seluruh data yang belum lengkap ditampilkan sebagai *"Sedang dilengkapi"* pada tabel/daftar atau keadaan kosong yang bersih (Guru & Galeri).

Pelacakan data dilakukan di tingkat metadata pada setiap file JSON di `src/data/` (`_status`: `"sebagian" | "asli"` dan `_catatan`) serta disinkronkan ke tabel basis data Cloudflare D1 (`konten`).

Untuk memeriksa status kesiapan seluruh data dan kesiapan rilis secara otomatis kapan saja, jalankan:
```bash
npm run cek-dummy
```

* **✅ DATA DARI SEKOLAH YANG SUDAH DITERAPKAN**:
  - Nama Satuan Pendidikan: **PAUD Sinar Kasih** (di bawah naungan **Sinode GMIT**).
  - Kepala Sekolah: **Renier More Lenda, S.Pd.**
  - NPSN: **69888219** | Akreditasi: **B (Tahun 2025)** | Tahun Berdiri: **2006**.
  - Moto: **"Melayani dengan Kasih, Meneladani Kristus"** (Ayat pendamping: **Markus 10:45**).
  - Sejarah singkat lembaga & 3 butir keunggulan pembelajaran (*English Fun Learning, Creative Extracurricular Activities, Learning Through Play*).
  - Alamat sekolah: **Jalan Cermelek RT007/RW002, Kel. Bakunase, Kec. Kota Raja, Kota Kupang, Nusa Tenggara Timur (85215)**.
  - Titik lokasi: [Google Maps PAUD Sinar Kasih](https://maps.app.goo.gl/41GcyVgwdxLuJuq67).
  - Email sekolah: **kbsinarkasih683@gmail.com**.
  - Nomor WhatsApp resmi (tampilan): **0813-3854-7525**.
  - Program kelompok belajar: **KB Sinar Kasih** (Usia 3 - 6 tahun, Senin - Jumat pukul 08.00 - 11.00 WITA), 7 kegiatan rutin, dan 2 kegiatan tahunan.
  - Fasilitas sekolah: 5 fasilitas (Ruang kelas: 2 ruang, Arena bermain luar ruang, APE, Pojok baca, Toilet anak).
  - Dokumentasi kegiatan: 6 kegiatan nyata lengkap dengan 15 dokumentasi foto asli resmi sekolah.

* **⏳ DATA YANG MENYUSUL / SEDANG DILENGKAPI**:
  - Foto resmi pendidik, konfirmasi spesifik jabatan pengajar, dan izin penampilan nama/foto guru.
  - Foto fisik fasilitas sekolah.
  - Konfirmasi persetujuan resmi naskah sambutan kepala sekolah.
  - Peninjauan draf kebijakan privasi oleh pihak sekolah.

---

## 📱 Pengaturan Tujuan Sementara (WhatsApp)

Untuk keperluan pengujian alur pendaftaran dan konsultasi sebelum website diluncurkan resmi, tersedia fitur **Tujuan Sementara** WhatsApp:

* **Fungsi**: Seluruh tombol dan tautan `wa.me` di website (hero, footer, halaman kontak, tombol mengambang, serta panel konfirmasi pendaftaran) dapat diarahkan sementara ke nomor penguji/pengembang agar pesan pengujian tidak langsung masuk ke nomor kepala sekolah.
* **Tampilan di Website**: Nomor yang ditampilkan kepada pengunjung situs **selalu nomor resmi kepala sekolah (`0813-3854-7525`)**.
* **Cara Mengatur di Lokal**:
  Setel variabel `WHATSAPP_TUJUAN_SEMENTARA` (format internasional `62...`) di file `.dev.vars` lokal Anda:
  ```env
  WHATSAPP_TUJUAN_SEMENTARA=62xxxxxxxxxxx
  ```
  File `.dev.vars` diabaikan oleh Git (*git-ignored*) sehingga nomor tujuan sementara tidak akan pernah tersimpan di repositori Git.
* **Cara Mengatur di Produksi**:
  Setel variabel `WHATSAPP_TUJUAN_SEMENTARA` di Cloudflare Dashboard (*Workers & Pages* > *paud-sinar-kasih* > *Settings* > *Variables and Secrets*).
* **PENTING Sebelum Rilis**:
  Variabel ini **wajib dikosongkan atau dihapus** sebelum peluncuran resmi. Ketika variabel ini tidak ada atau kosong, semua tautan otomatis mengarah ke nomor resmi kepala sekolah (`6281338547525`). Status produksi tidak dapat dipindai dari lokal, sehingga pemeriksaan manual di dashboard Cloudflare wajib dilakukan.

---

## 🛠️ Panduan Langkah Manual (Untuk Anda)

Berikut adalah panduan langkah demi langkah berurutan dengan bahasa awam untuk menghubungkan Worker baru ke Cloudflare D1 produksi dan melakukan rilis pratinjau. **Jangan pernah menempelkan kunci API atau nomor pribadi ke chat.**

### Langkah 1: Buat Database D1 Produksi
1. Buka terminal di komputer Anda, pastikan sudah login ke Cloudflare:
   ```bash
   npx wrangler login
   ```
2. Jalankan perintah untuk membuat basis data D1 baru (bebas biaya / *free tier*):
   ```bash
   npx wrangler d1 create paud_sinar_kasih_db
   ```
   > [!NOTE]
   > Jika Cloudflare meminta memasukkan metode pembayaran atau kartu kredit pada langkah mana pun, **berhenti dan laporkan**. Proyek ini dirancang 100% tanpa biaya dan tanpa kartu.
3. Dari keluaran perintah di terminal, salin nilai `database_id` yang muncul (ID ini adalah string acak dan bukan rahasia).
4. Buka file `wrangler.jsonc` di VS Code / editor Anda, lalu ganti teks `"ISI_DENGAN_DATABASE_ID_D1_PRODUKSI"` dengan ID yang baru disalin tersebut:
   ```jsonc
   "d1_databases": [
     {
       "binding": "DB",
       "database_name": "paud_sinar_kasih_db",
       "database_id": "paste-database-id-di-sini",
       "migrations_dir": "migrations"
     }
   ]
   ```

### Langkah 2: Jalankan Migrasi dan Seed ke D1 Produksi
1. Terapkan struktur tabel skema awal, autentikasi admin, dan modul pendaftaran/pengaturan ke basis data produksi Cloudflare D1:
   ```bash
   npx wrangler d1 migrations apply DB --remote
   ```
   *(Pilih `Yes` saat konfirmasi untuk menerapkan `0001_skema_awal.sql`, `0002_admin_auth.sql`, dan `0003_pendaftar_pengaturan.sql`).*
2. Masukkan data profil awal sekolah (seed) ke D1 produksi:
   ```bash
   npx wrangler d1 execute DB --remote --file=migrations/seed.sql
   ```
   *(Perintah ini bersifat aman / idempoten: menggunakan `INSERT OR IGNORE` sehingga tidak menimpa data yang sudah ada).*

   > [!WARNING]
   > **Perhatian Mengenai Opsi `--timpa`:**
   > Skrip seeder memiliki opsi `node scripts/seed-konten.mjs --timpa` yang akan meminta konfirmasi. Menjalankan seed dengan `--timpa` setelah Dashboard Admin digunakan akan **MENGHAPUS / MENIMPA** semua perubahan yang telah disimpan melalui Admin kembali ke data awal. Gunakan hanya jika Anda ingin mereset ulang seluruh data dari nol.

### Langkah 3: Isi Ulang Rahasia dan Variabel di Cloudflare Worker
Karena Worker baru tidak mewarisi variabel dari proyek Pages lama, setel variabel lingkungan berikut:
1. Melalui perintah terminal (`wrangler secret put`):
   ```bash
   npx wrangler secret put EMAIL_API_KEY
   ```
   *(Tempel kunci API Resend Anda `re_...` saat diminta).*
   ```bash
   npx wrangler secret put ADMIN_RAHASIA
   ```
   *(Masukkan kata sandi login admin Anda minimal 24 karakter).*
   ```bash
   npx wrangler secret put SESI_KUNCI
   ```
   *(Masukkan kunci acak penandatangan cookie sesi minimal 32 karakter/byte).*
2. Setel variabel umum melalui Cloudflare Dashboard:
   - Buka dashboard Cloudflare: **Workers & Pages** > Pilih Worker **paud-sinar-kasih** > **Settings** > **Variables and Secrets**.
   - Tambahkan variabel teks berikut:
     * `EMAIL_PENERIMA`: `kbsinarkasih683@gmail.com`
     * `EMAIL_PENGIRIM`: `onboarding@resend.dev`
     * `PENDAFTARAN_AKTIF`: `true`
     * *(Opsional untuk pengujian)* `WHATSAPP_TUJUAN_SEMENTARA`: `62xxxxxxxxxxx`

### Langkah 4: Deploy Worker Baru
Jalankan skrip deploy terproteksi yang telah dilengkapi pemindai kebocoran kunci dan konfirmasi:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy-demo.ps1
```
*(Alamat baru situs Anda akan berada di domain `https://paud-sinar-kasih.<subdomain-akun>.workers.dev`)*.

### Langkah 5: Uji di HP & Pembuktian Dinamis D1
1. Buka alamat `https://paud-sinar-kasih.<subdomain-akun>.workers.dev` di ponsel pintar Anda.
2. **Uji Pembaruan Langsung D1**: Coba ubah satu teks (misalnya nama salah satu butir kegiatan) melalui perintah:
   ```bash
   npx wrangler d1 execute DB --remote --command="UPDATE konten SET data = json_set(data, '$.judul', 'Kunjungan Edukasi Tempat Ibadah Lintas Agama (D1 Update)') WHERE id = 'kegiatan-kunjungan-rumah-ibadah';"
   ```
   Segera muat ulang (*refresh*) halaman di ponsel Anda: Teks langsung berubah tanpa perlu melakukan build atau deploy ulang!
3. **Uji Formulir Pendaftaran & Kontak**: Kirim data uji dan pastikan email notifikasi masuk ke inbox `EMAIL_PENERIMA`.
4. **Uji Tombol WhatsApp**: Klik tombol konsultasi di HP dan pastikan tautan terbuka ke aplikasi WhatsApp dengan benar.
5. **Uji Header Noindex**: Periksa bahwa header `X-Robots-Tag: noindex, nofollow` aktif melindungi situs dari Google.

### Langkah 6: Cek Metrik CPU Worker di Dashboard
1. Di Cloudflare Dashboard, buka **Workers & Pages** > **paud-sinar-kasih** > tab **Metrics** / **Observability**.
2. Amati metrik **CPU Time per Request** (persentil p50 dan p99) setelah mengunjungi beberapa halaman.
3. Catat angka tersebut. (Batas gratis Cloudflare Workers adalah 10 ms CPU execution time).

### Langkah 7: Hapus Proyek Cloudflare Pages Lama
**HANYA setelah Langkah 5 & 6 terbukti berhasil secara tuntas**:
1. Buka Cloudflare Dashboard > **Workers & Pages**.
2. Pilih proyek Pages lama Anda (proyek unggah langsung statis sebelumnya).
3. Masuk ke **Settings** > gulir ke bagian paling bawah > pilih **Delete Project** beserta seluruh deployment lamanya agar tidak ada URL usang yang tertinggal.

---

## ⚡ Rencana Pemantauan & Mitigasi CPU Time Worker (< 10 ms)

Cloudflare Workers Free Tier memberlakukan batas waktu eksekusi CPU maksimal **10 milidetik per permintaan**.
*(Perhatikan: Waktu CPU hanyalah waktu eksekusi JavaScript aktif V8 engine, BUKAN waktu tunggu jaringan atau I/O database).*

### Arsitektur Hemat CPU yang Diterapkan:
1. **Single Batched Query per Request**: DAL (`src/lib/konten.ts`) mengambil seluruh rekaman aktif (`tampilkan = 1`) dalam **satu kueri SQL tunggal**.
2. **Request-Scoped Memoization**: Menggunakan `AsyncLocalStorage`, hasil kueri di-cache selama siklus hidup satu permintaan HTTP. Komponen `Layout`, `Navbar`, konten halaman, dan `Footer` berbagi objek data yang sama tanpa kueri ganda.
3. **Zero Heavy Dependencies**: Tidak menggunakan ORM berat. Parsing JSON murni hanya memakan ~0.1 - 0.3 ms CPU.

### Rencana Mitigasi Bila Metrik Mendekati 10 ms:
Jika metrik p99 CPU Time di Cloudflare Dashboard mendekati 8 - 9 ms:
1. **Pemisahan Kueri Spesifik Rute**: Mengubah `getAllKontenRows()` menjadi kueri terarah per tipe yang hanya dibutuhkan oleh halaman tersebut (misal halaman Detail Kegiatan hanya mengambil `tipe IN ('profilSekolah', 'kontak', 'kegiatan')`).
2. **Penyederhanaan Render HTML**: Mengurangi nesting elemen dan kalkulasi template berulang pada halaman beranda.
3. **Edge Micro-Cache dengan Stale-While-Revalidate**: Memanfaatkan Cache API Cloudflare selama beberapa detik dengan instant purge saat ada mutasi dari CMS.

---

## 🚀 Perintah Pengujian Proyek (Semua Wajib Lolos 100%)

Seluruh skrip pengujian berikut wajib dijalankan dan diverifikasi:

1. **Build Produksi**:
   ```bash
   npm run build
   ```
2. **Uji Otomatis Lengkap Task D — Pendaftar D1 & Buka-Tutup (79 Kasus)**:
   ```bash
   npm run uji-pendaftaran-d1
   ```
3. **Uji Otomatis Dashboard Admin & Konten D1 (78 Kasus)**:
   ```bash
   npm run uji-admin
   ```
4. **Uji Pendaftaran Email Resend (41 Kasus di Runtime Cloudflare Workerd)**:
   ```bash
   npm run uji-pendaftaran
   ```
5. **Uji Kontak (44 Kasus di Runtime Cloudflare Workerd)**:
   ```bash
   npm run uji-kontak
   ```
6. **Uji Pemeriksa Tautan Internal & Pemindai Kata Terlarang (529 Tautan)**:
   ```bash
   npm run uji-tautan
   ```
7. **Pemeriksaan Kesiapan Rilis & Audit Konten**:
   ```bash
   npm run cek-dummy
   ```

---

## 📁 Struktur Berkas Proyek

```text
paud-sinar-kasih/
├── migrations/
│   ├── 0001_skema_awal.sql             <-- Skema tabel D1 awal (konten & media)
│   ├── 0002_admin_auth.sql             <-- Skema tabel autentikasi D1 (sesi & login_gagal)
│   ├── 0003_pendaftar_pengaturan.sql   <-- Skema tabel pendaftar & pengaturan buka-tutup
│   └── seed.sql                        <-- Seed data idempoten dari data resmi
├── public/
│   ├── _headers                        <-- Header aset statis (X-Robots-Tag: noindex)
│   ├── favicon.svg                     <-- Ikon logo website
│   ├── images/galeri/                  <-- Foto dokumentasi asli kegiatan
│   └── placeholders/                   <-- Ilustrasi SVG cadangan netral
├── src/
│   ├── components/                     <-- Komponen Reusable
│   │   ├── cards/                      <-- GuruCard, KegiatanCard, ProgramCard
│   │   ├── common/                     <-- FloatingWhatsApp, PetaSekolah, SectionHeading
│   │   └── layout/                     <-- Navbar & Footer
│   ├── data/                           <-- Data cadangan JSON hasil Prompt A (Fallback offline)
│   ├── konten/
│   │   └── skema.ts                    <-- Single Source of Truth tipe data, validator, & form
│   ├── layouts/
│   │   ├── AdminLayout.astro           <-- Layout dashboard admin (Breadcrumb, navigasi tab, CSP, noindex)
│   │   └── Layout.astro                <-- Induk layout publik (Meta noindex, font, header)
│   ├── lib/
│   │   ├── auth.ts                     <-- Lapisan autentikasi constant-time, sesi D1, & rate limiter
│   │   ├── konten.ts                   <-- Data Access Layer (D1 runtime + Request Memoization)
│   │   ├── media.ts                    <-- Penyimpanan foto D1 BLOB (WebP magic bytes & EXIF cleaner)
│   │   └── pendaftar.ts                <-- DAL pendaftar & buka-tutup (WITA, pagination, sanitasi)
│   ├── middleware.ts                   <-- Astro middleware (Security headers, guard admin, Cache-Control)
│   ├── pages/
│   │   ├── admin/
│   │   │   ├── [tipe]/
│   │   │   │   ├── [id].astro          <-- Formulir edit / buat konten dinamis
│   │   │   │   └── index.astro         <-- Daftar entri koleksi admin & toggle tampilkan
│   │   │   ├── pendaftar/
│   │   │   │   ├── [id].astro          <-- Detail pendaftar, WhatsApp, status, & hapus permanen inline
│   │   │   │   └── index.astro         <-- Daftar pendaftar (Paginasi 25/hal, pencarian, filter status)
│   │   │   ├── pengaturan/
│   │   │   │   └── index.astro         <-- Pengaturan buka-tutup, tanggal WITA, & pengumuman beranda
│   │   │   ├── index.astro             <-- Dashboard admin (Widget konten, ringkasan pendaftar & alert)
│   │   │   └── masuk.astro             <-- Halaman login admin (Responsive, form ramah pengguna)
│   │   ├── api/
│   │   │   ├── admin/
│   │   │   │   ├── pendaftar/
│   │   │   │   │   ├── [id].ts         <-- Endpoint GET/PATCH/DELETE pendaftar terlindungi CSRF
│   │   │   │   │   └── index.ts        <-- Endpoint GET daftar pendaftar berfilter & terpaginasi
│   │   │   │   ├── keluar.ts           <-- Endpoint logout admin (Hapus sesi D1 & bersihkan cookie)
│   │   │   │   ├── impersonasi.ts      <-- Endpoint ambil alih akun Superadmin (mulai & akhir, 60m)
│   │   │   │   ├── konten.ts           <-- Endpoint CRUD konten terlindungi CSRF
│   │   │   │   ├── masuk.ts            <-- Endpoint login admin (Rate limit + SHA-256 session)
│   │   │   │   ├── media.ts            <-- Endpoint upload & kelola foto WebP D1
│   │   │   │   └── pengaturan.ts       <-- Endpoint simpan pengaturan buka-tutup terlindungi CSRF
│   │   │   ├── daftar.ts               <-- Endpoint pendaftaran murid (SSR + Dual Persistence)
│   │   │   └── kontak.ts               <-- Endpoint kirim pesan kontak (SSR)
│   │   ├── media/
│   │   │   └── [id].ts                 <-- Penyajian media foto D1 publik (Immutable Cache-Control)
│   │   ├── daftar.astro                <-- Halaman pendaftaran (SSR + Buka-Tutup otomatis)
│   │   ├── galeri.astro                <-- Galeri foto (SSR)
│   │   ├── guru.astro                  <-- Guru & Tenaga Kependidikan (SSR)
│   │   ├── index.astro                 <-- Beranda (SSR + Blok Pengumuman D1 & CTA dinamis)
│   │   ├── kegiatan/
│   │   │   ├── index.astro             <-- Daftar kegiatan (SSR)
│   │   │   └── [slug].astro            <-- Detail kegiatan dinamis (SSR)
│   │   ├── kontak.astro                <-- Kontak sekolah (SSR)
│   │   ├── privasi.astro               <-- Kebijakan privasi transparan D1 & email
│   │   ├── profil.astro                <-- Profil sekolah (SSR)
│   │   ├── program.astro               <-- Program kelompok belajar & kegiatan (SSR)
│   │   └── visi-misi.astro             <-- Visi & Misi sekolah (SSR)
│   ├── styles/
│   │   └── global.css                  <-- Tailwind CSS v4 & skala huruf (min 15px)
│   └── utils/                          <-- Helper validasi, whatsapp, & pendaftaran
├── scripts/
│   ├── capture-task-b-screenshots.mjs  <-- Pengambil tangkapan layar publik 8 halaman
│   ├── capture-task-c-screenshots.mjs  <-- Pengambil tangkapan layar admin konten 4 tampilan
│   ├── capture-task-d-screenshots.mjs  <-- Pengambil tangkapan layar admin pendaftar & pengaturan
│   ├── cek-dummy.mjs                   <-- Audit kesiapan data & status rilis
│   ├── deploy-demo.ps1                 <-- Skrip build & deploy Worker
│   ├── seed-konten.mjs                 <-- Generator seed SQL idempoten
│   ├── uji-admin.mjs                   <-- Uji 108 kasus dashboard admin di emulator
│   ├── uji-impersonasi.mjs             <-- Uji 40 kasus fitur ambil alih akun (impersonasi)
│   ├── uji-kontak.mjs                  <-- Uji 44 kasus kontak di emulator
│   ├── uji-pendaftaran-d1.mjs          <-- Uji 79 kasus menyeluruh Task D di emulator
│   ├── uji-pendaftaran.mjs             <-- Uji 41 kasus pendaftaran di emulator
│   └── uji-tautan.mjs                  <-- Crawler 529 tautan & scanner kata terlarang
├── astro.config.mjs                    <-- Adapter Cloudflare & pembersih rahasia dist
├── wrangler.jsonc                      <-- Konfigurasi Worker & D1 database binding
└── package.json                        <-- Dependensi & script proyek
```

---

## 🔒 Keamanan & Perlindungan Privasi

* **Noindex Aktif Penuh**: Dilindungi oleh meta tag `<meta name="robots" content="noindex, nofollow" />`, header middleware `X-Robots-Tag: noindex, nofollow` pada seluruh halaman server-rendered & API, serta header `public/_headers` pada seluruh aset statis.
* **Pembersih Rahasia Otomatis**: Integrasi build `cleanDistSecretsIntegration` menjamin file `.dev.vars` dan `.env` tidak pernah tersalin ke direktori `dist/`.
* **Zero PII Logging**: Tidak ada data pribadi anak/orang tua maupun API key yang tercatat di terminal/log.
* **Fitur Ambil Alih Akun (Impersonasi)**: Superadmin dapat masuk sementara sebagai Admin Sekolah tanpa mengetahui kredensial asli. Sesi berlaku 60 menit, dilindungi pembatasan laju (maks 10x per 10 menit), otomatis memberi label audit `[diambil alih oleh <superadmin>]` pada setiap mutasi data, memblokir pengubahan profil target (HTTP 403), serta menyediakan banner non-dismissible dengan timer hitung mundur dan tombol pemulihan kembali ke akun Superadmin.
* **Fallback Aman Tanpa 500**: Jika koneksi basis data D1 mengalami kendala, sistem secara anggun menyajikan data cadangan dari JSON hasil build tanpa melempar galat HTTP 500.

---

© PAUD Sinar Kasih (Kota Kupang, NTT).
