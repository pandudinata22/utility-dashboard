# KOBE Utility Maps — GD6

## Integrasi dashboard
- Halaman `ROADMAP UTILITY → Utility Maps` menampilkan peta interaktif Gedung 6.
- Tampilan peta disimpan pada `assets/utility-maps/gd6.html` dan dimuat melalui iframe lokal dari `assets/js/modules/utility-maps.js`.
- Filter utama harus mengaktifkan Utilitas GD6 terlebih dahulu. Setelah aktif, pengguna dapat memilih meter 147/197/1733 kVA, Well 6, N2 GD6, dan Compressor GD6.
- Equipment multi-source dapat tersorot oleh lebih dari satu filter.

## File yang berubah
- `assets/js/modules/utility-maps.js` — mengganti halaman direktori gedung menjadi embed peta GD6.
- `assets/js/core/navigation.js` — memperbarui deskripsi halaman Utility Maps.
- `assets/utility-maps/gd6.html` — file peta interaktif GD6.

## Batasan akurasi
Jalur pada peta adalah skema distribusi berdasarkan alokasi yang disepakati dalam proses desain. Verifikasi jalur fisik, titik sambung, dan kondisi as-built tetap diperlukan sebelum dipakai sebagai instruksi pekerjaan lapangan.

## Supabase
Tidak ada perubahan koneksi, konfigurasi, tabel, atau data Supabase. Modul monitoring lain tidak diubah.
