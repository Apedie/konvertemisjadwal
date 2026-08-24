# EMIS Jadwal Konverter

SPA untuk mengubah jadwal guru menjadi workbook template EMIS tanpa mengubah format workbook sumber.

## Alur penggunaan

1. Unggah `Jadwal KBM Ganjil v.EMISGTK.xlsx`.
2. Unggah `referensi_data_jadwal.xlsx`.
3. Periksa pencocokan guru. Pilih data PTK melalui kolom pencarian jika belum cocok otomatis.
4. Pilih referensi mapel untuk setiap tingkat 7, 8, dan 9 berdasarkan nama mapel, maksimal jam, dan ID Mapel.
5. Unggah `template_jadwal Update Terbaru.xlsx`.
6. Pastikan seluruh pemeriksaan selesai, lalu tekan **Buat & Download XLSX**.

Semua file diproses di browser. Isi workbook tidak dikirim atau disimpan pada server.

## Menjalankan aplikasi lokal

Jalankan `pnpm dev` dari folder proyek, kemudian buka alamat lokal yang ditampilkan. Build produksi dapat dibuat dengan `pnpm build`.

## Deploy ke Netlify

Proyek sudah dikonfigurasi sebagai Vite SPA statis melalui `netlify.toml`. Hubungkan repositori ke Netlify; pengaturan yang digunakan adalah:

- Build command: `pnpm run build`
- Publish directory: `dist`

Plugin Next.js tidak diperlukan. Jika plugin tersebut pernah ditambahkan melalui pengaturan Netlify, hapus plugin itu sebelum menjalankan deploy ulang.
"# konvertemisjadwal" 
