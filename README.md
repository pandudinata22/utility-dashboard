# KOBE Utility Monitoring System — Frontend Stage 3 Scaffold

## Keputusan arsitektur
- Database utama: Supabase Step 3 (schema `01_schema.sql`).
- Frontend: HTML, CSS, JavaScript ES Modules.
- Hosting target: GitHub Pages.
- Navigasi: drawer/sidebar geser dengan backdrop.
- UI: mengadopsi karakter visual project referensi (topbar, drawer navy, KPI cards, filter periode, panels, tables, responsive layout).

## Struktur
```
index.html
assets/
  css/style.css
  js/app.js
  js/config/supabase-config.js
  js/core/navigation.js
  js/core/date-filter.js
  js/services/supabase-client.js
  js/modules/overview.js
```

## Database Step 3 yang dipakai
Tabel monitoring: `kompresor`, `n2_generator`, `boiler`, `wtp`, `lvmdp`, `energi`, `gas`, `air`, `kebersihan`.
Master: `master_pic`, `master_unit`, `master_batas`, `master_meter`.
Import: `import_history`.
Views Overview: `v_kesegaran_data`, `v_energi_harian`, `v_gas_harian`, `v_air_harian`.

## Menyiapkan koneksi
1. Buka `assets/js/config/supabase-config.js`.
2. Isi `url` dengan Project URL database Step 3 yang benar.
3. Isi `anonKey` dengan Publishable key/anon public key dari project tersebut.
4. Jangan masukkan `service_role` atau secret key ke file frontend.
5. Jalankan via local web server atau deploy ke GitHub Pages. ES Modules tidak ideal dibuka melalui `file://`.

## Batasan versi scaffold
- Koneksi Overview sudah disiapkan ke tabel/views Step 3, tetapi memerlukan konfigurasi URL/key dan hak akses RLS yang sesuai.
- Halaman modul selain Overview masih berupa kerangka navigasi; form input, CRUD, import, export, dan autentikasi belum diaktifkan.
- KPI Warning/Critical sengaja belum dihitung. Aturan `master_batas` perlu diaudit per kolom sebelum status parameter ditampilkan agar tidak salah klasifikasi.
- `v_boiler_steam_harian` belum dipakai di Overview karena agregasi counter dan batas pergantian hari perlu validasi operasional.
- `v_kesegaran_data` dipakai untuk freshness. Kolom `terakhir_input` menjadi sumber waktu update terakhir.

## Catatan keamanan penting
Schema Step 3 mengizinkan policy baca/insert untuk role `anon` pada tabel monitoring. Sebelum sistem dipakai operasional, kebijakan tersebut harus ditinjau dan disesuaikan dengan Supabase Auth + RLS berbasis role. Jangan menganggap UI menyembunyikan menu sebagai kontrol keamanan.

## Pengujian
- Pastikan Project URL/key valid.
- Pastikan `v_kesegaran_data` dapat dibaca dari frontend.
- Pastikan SELECT pada 9 tabel dan 3 view resource diperbolehkan oleh RLS.
- Uji periode tanggal, empty state, dan tampilan mobile.

## Update Overview – validasi dan perbaikan

Versi update ini memisahkan grafik Energy (kWh), Gas (m³), dan Water (m³) menjadi tiga grafik dengan skala masing-masing. Tujuannya agar angka dari satuan yang berbeda tidak dibandingkan pada satu sumbu Y.

Perbaikan tambahan:
- Validasi urutan tanggal filter (tanggal awal tidak boleh melewati tanggal akhir).
- Pesan kosong per grafik jika tidak ada data pada periode terpilih.
- Status dan KPI dikembalikan ke kondisi aman ketika pemuatan data gagal.
- Recent Activity dirender sebagai teks DOM, bukan menyisipkan nilai database sebagai HTML.
- Kegagalan pemuatan aktivitas dari satu tabel tidak membatalkan tampilan aktivitas tabel lainnya.

### Cara menerapkan ke GitHub Pages
1. Download ZIP update ini dan ekstrak.
2. Di repository GitHub, ganti file `index.html`.
3. Ganti folder `assets/css/` dan `assets/js/modules/` sesuai isi ZIP.
4. Jangan menimpa `assets/js/config/supabase-config.js` milik Anda karena file itu berisi konfigurasi project Supabase pribadi Anda.
5. Commit perubahan, tunggu GitHub Pages selesai deploy, lalu refresh browser dengan Ctrl+F5.

Catatan: pemeriksaan yang dilakukan di sini adalah pemeriksaan sintaks dan struktur kode. Validasi langsung terhadap project Supabase/GitHub Pages Anda tetap perlu dilakukan setelah deploy.
