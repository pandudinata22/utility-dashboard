# KOBE Utility Monitoring System — Utility Maps

## Perubahan
- Menambahkan halaman `Utility Maps` pada grup sidebar `ROADMAP UTILITY`.
- Menambahkan modul `assets/js/modules/utility-maps.js`.
- Menambahkan raster denah dari `Layout Utility.pdf` ke `assets/img/utility-layout.png`.
- Menambahkan gaya halaman Utility Maps di akhir `assets/css/style.css`.
- Mendaftarkan halaman di `assets/js/app.js` dan metadata di `assets/js/core/navigation.js`.
- Filter periode disembunyikan khusus pada halaman Utility Maps.

## Catatan akurasi
Peta memakai `Layout Utility.pdf` halaman 1 sebagai latar denah. Marker dan garis sorotan merupakan rancangan interaktif awal, bukan data as-built berskala. DWG master plan belum dipakai sebagai geometri final. Lokasi compressor/nitrogen per unit dan daftar feeder listrik per mesin harus diverifikasi dengan DWG/as-built dan pembagian panel yang benar sebelum dijadikan acuan pekerjaan lapangan.

## File konfigurasi
`assets/js/config/supabase-config.js` tidak diubah. Tidak ada perubahan database atau koneksi Supabase.
