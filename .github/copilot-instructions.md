# Panduan teknis Access Kasir Go

- Gunakan Next.js App Router, React, TypeScript, Neon PostgreSQL, Drizzle ORM, Better Auth, dan Zod sesuai dependensi proyek. Pertahankan pola yang sudah ada di `src/db/index.ts` saat mengakses database.
- Setiap tabel bisnis harus memiliki `tenant_id`. Ambil tenant aktif dari sesi Better Auth di server, bukan dari parameter atau payload klien; semua query, relasi, dan aksi tulis harus dibatasi ke tenant tersebut.
- Terapkan otorisasi Owner/Staff di server pada setiap aksi sensitif. Role melekat pada keanggotaan pengguna di toko; jangan mengandalkan penyembunyian menu di UI.
- Simpan semua nominal uang sebagai integer Rupiah, bukan floating point. Pertahankan snapshot nama produk, harga jual, dan harga modal pada item transaksi agar struk serta laporan historis tidak berubah.
- Buat transaksi secara atomik bersama perubahan stok dan pencatatan poin/utang yang relevan. Stok tidak boleh negatif; gunakan idempotency key untuk mencegah transaksi ganda.
- Gunakan `is_active` atau soft delete untuk data yang terikat ke riwayat. Jangan menghapus transaksi atau data historis yang diperlukan untuk audit, struk, dan laporan.
- Transaksi utang tidak menghasilkan poin. Redeem poin, promo, pelunasan utang, dan koreksi harus divalidasi di server sesuai aturan bisnis PRD.
- Aplikasi harus online. Tampilkan status koneksi dan jangan mengirim pembayaran saat offline.
- Ikuti desain mobile-first dan palet white cream `#F5F2ED` serta maroon `#5C0012`. Akses kamera, barcode, dan printer ESC/POS pada APK memerlukan jembatan native Capacitor.
