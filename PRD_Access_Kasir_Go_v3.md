# Product Requirements Document (PRD)

## Access Kasir Go

Penulis: @Raga Raisuli | Tanggal Dokumen: Nov 27, 2026 (Revisi Tech Stack: Des 2026)

## 1. Ringkasan & Tujuan

Access Kasir Go adalah aplikasi kasir (POS) multi-toko yang dijalankan di HP, untuk mencatat penjualan, stok, utang pelanggan, membership, promo, dan masukan pelanggan dalam satu tempat.

### Masalah yang diselesaikan

- Pencarian produk saat transaksi lambat karena harus scroll; perlu scan barcode/QR dan pencarian cepat.

- Pencatatan utang, stok, dan laba masih manual sehingga rawan salah hitung.

- Pemilik toko sulit melihat kondisi usaha (omzet, laba, stok menipis, jam sibuk) dan suara pelanggan.

#### Tujuan produk

- Transaksi kasir cepat dan akurat dengan pembayaran tunai, QRIS, transfer/debit, dan utang.

- Data tiap toko terpisah penuh (multi-tenant) dengan dua peran: Owner dan Staff.

- Struk tercetak rapi di printer thermal Bluetooth (ESC/POS), 2 rangkap bergantian.

- Owner punya dashboard penjualan, profitabilitas, valuasi stok, dan VOC.

- Stok, harga, dan laporan tetap konsisten walau data produk berubah di kemudian hari.

#### Target pengguna

- **Owner:** pemilik toko/warung/UMKM yang mengelola produk, laporan, staf, dan pengaturan.

- **Staff (kasir):** karyawan yang melayani transaksi harian.

- **Pelanggan toko:** mengisi kritik & saran lewat QR code di struk (tanpa login).

#### Usulan metrik keberhasilan (target awal)

| **Metrik**                                      | **Usulan Target**                                           |
|-------------------------------------------------|-------------------------------------------------------------|
| **Waktu dari pilih produk sampai struk tampil** | Di bawah 30 detik untuk 3 item                              |
| **Selisih stok sistem vs transaksi**            | 0 (tidak ada stok minus diam-diam)                          |
| **Kebocoran data antar toko**                   | 0 kasus pada uji isolasi 2 toko dummy                       |
| **Keberhasilan cetak struk 2 rangkap**          | Di atas 95% pada printer uji                                |
| **Waktu respons pencarian produk**              | Di bawah 1 detik pada toko dengan 1.000 produk (lihat 14.4) |

## 2. Tech Stack & Lingkungan Pengembangan

Aplikasi dibangun dengan ekosistem Next.js (App Router), React.js, dan Node.js menggunakan Neon (Serverless PostgreSQL) sebagai database utama serta Better Auth untuk autentikasi, dikemas sebagai web app mobile-first lalu dibungkus menjadi APK Android melalui Capacitor.

| **Komponen**                | **Pilihan**                                         | **Catatan**                                                                                                                 |
|-----------------------------|-----------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------|
| **Framework utama**         | Next.js (App Router) + React.js                     | Fullstack: Frontend UI, Server Components, Server Actions, API Routes, dan Middleware                                       |
| **Runtime & Bahasa**        | Node.js (TypeScript)                                | Eksekusi backend server-side, validasi skema (Zod), dan build tooling                                                       |
| **Database & ORM**          | Neon (Serverless PostgreSQL) + Drizzle ORM / Prisma | Satu database, kolom tenant_id pada tiap tabel bisnis; gunakan Connection Pooling URL (-pooler) untuk lingkungan serverless |
| **Autentikasi & Otorisasi** | Better Auth                                         | Self-hosted auth (email/password, reset password, sesi aman) + pengelolaan tenant & peran (Owner / Staff)                   |
| **Styling & Interaksi UI**  | Tailwind CSS + shadcn/ui (React)                    | Menggantikan Blade + Alpine.js; mendukung tema white cream (#F5F2ED), maroon (#5C0012), dan navbar glassmorphism            |
| **Penyimpanan Aset (Foto)** | Vercel Blob / Cloudinary / S3-compatible            | Menyimpan upload foto produk dan logo toko (karena filesystem Vercel bersifat ephemeral/sementara)                          |
| **Editor**                  | VS Code                                             | Ekstensi: Tailwind CSS IntelliSense, Prettier, ESLint, Prisma/Drizzle, GitHub Copilot, Error Lens                           |
| **Version control**         | GitHub                                              | Branch per modul, pull request sebelum merge (terintegrasi otomatis dengan Vercel Preview)                                  |
| **Hosting**                 | Vercel (\*.vercel.app / custom domain)              | Untuk versi web, serverless functions, dan koneksi langsung ke Neon Postgres                                                |
| **Distribusi Android**      | APK via Android Studio                              | Web app dibungkus dengan Capacitor                                                                                          |

> **Catatan Teknis Penting untuk APK & Arsitektur Baru**
>
> - **Jembatan Native (Capacitor):** Kamera/galeri, scan barcode/QR, dan printer Bluetooth ESC/POS membutuhkan akses perangkat keras. Dari WebView biasa akses Bluetooth tidak tersedia, sehingga jembatan native memakai Capacitor (plugin kamera, barcode scanner, dan Bluetooth Serial/LE).
> - **Mode Render APK (Capacitor + Next.js):** Karena Next.js menggunakan fitur server-side (Server Actions / API Routes / Better Auth), konfigurasi capacitor.config.ts diarahkan ke URL produksi Vercel (`server.url: "https://<nama-app>.vercel.app"`) dengan trusted origins dan pengaturan cookie sesi Better Auth yang disesuaikan untuk WebView Android.
> - **Antarmuka & State:** Menggunakan React Components + Tailwind CSS untuk interaksi keranjang kasir, kalkulasi kembalian instan, format Rupiah otomatis, dan dropdown filter kategori.

## 3. Peran & Hak Akses

Ada dua peran per toko, Owner dan Staff; Owner memegang dashboard, VOC, profil toko, dan pengaturan poin, sedangkan Staff fokus ke operasional kasir.

| **Fitur**                                              | **Owner** | **Staff**                    |
|--------------------------------------------------------|-----------|------------------------------|
| **Kasir (POS)**                                        | Ya        | Ya                           |
| **Kelola Produk: lihat, cari, tambah produk baru**     | Ya        | Ya (tambah produk)           |
| **Kelola Produk: tambah stok**                         | Ya        | Ya                           |
| **Kelola Produk: kurangi stok**                        | Ya        | Tidak                        |
| **Kelola Produk: edit data dan hapus produk/kategori** | Ya        | Tidak                        |
| **Laporan & Riwayat**                                  | Ya        | Ya                           |
| **Ekspor laporan (CSV/PDF)**                           | Ya        | Tidak                        |
| **Koreksi transaksi yang salah (tidak ada retur)**     | Ya        | Tidak (wajib lapor ke Owner) |
| **Utang Piutang: lihat, cari, bayar**                  | Ya        | Ya                           |
| **Utang Piutang: hapus catatan**                       | Ya        | Tidak                        |
| **Membership: lihat dan tambah member**                | Ya        | Ya                           |
| **Membership: pengaturan poin toko**                   | Ya        | Tidak                        |
| **Diskon & Promo: kelola**                             | Ya        | Tidak                        |
| **Dashboard**                                          | Ya        | Tidak                        |
| **VOC**                                                | Ya        | Tidak                        |
| **Profil Toko, printer, dan manajemen staff**          | Ya        | Tidak                        |

Hak akses wajib dicek di server (Server Actions / API Routes / Middleware Better Auth), bukan hanya dengan menyembunyikan menu di navbar.

## 4. Arsitektur Multi-Tenant & Keamanan

- Setiap toko adalah satu tenant; data toko A tidak boleh bisa dibaca atau diubah oleh pengguna toko B, meskipun ID di URL atau request diganti.

- Semua tabel bisnis (produk, kategori, transaksi, member, promo, utang, ulasan, akun) memiliki tenant_id.

- Terapkan helper/wrapper query atau ORM middleware per tenant agar setiap query ke Neon PostgreSQL otomatis terfilter berdasarkan tenant_id dari sesi aktif.

- Terapkan pengecekan otorisasi di server untuk setiap aksi lihat, ubah, dan hapus; tenant_id diambil dari sesi Better Auth (auth.api.getSession), bukan dari input request klien.

- Pengecekan peran (Owner/Staff) juga dilakukan di server untuk setiap route dan aksi sensitif.

- Cegah penghapusan produk, kategori, member, promo, atau akun staff yang sudah terikat ke riwayat transaksi: gunakan soft delete atau status is_active agar laporan tetap utuh.

- Pencegahan double-submit pada tombol bayar dan cetak (tombol dikunci setelah klik, ditambah idempotency key di server).

- Aplikasi harus online: indikator status koneksi selalu terlihat, tombol bayar dinonaktifkan saat offline, dan transaksi tidak boleh terkirim ganda saat koneksi putus-sambung.

- Password disimpan ter-hash (bawaan Better Auth), sesi aman, dan rate limit pada endpoint login serta lupa password.

- Halaman publik VOC (form kritik & saran) hanya menerima input ke toko pemilik QR code dan diberi proteksi anti-spam.

## 5. Desain UI/UX

Tampilan dirancang mobile-first dengan palet white cream dan maroon, serta navigasi hamburger bergaya glassmorphism di semua fitur.

| **Elemen**            | **Ketentuan**                                                                                                         |
|-----------------------|-----------------------------------------------------------------------------------------------------------------------|
| **Warna latar**       | White cream \#F5F2ED                                                                                                  |
| **Warna utama/aksen** | Maroon \#5C0012                                                                                                       |
| **Navigasi**          | Navbar hamburger glassmorphism (Tailwind): latar semi-transparan, blur, border tipis                                  |
| **Menu navbar**       | Kasir, Kelola Produk, Laporan & Riwayat, Utang Piutang, Membership, Diskon & Promo, Dashboard\*, VOC\*, Profil Toko\* |
| **Perangkat**         | HP (layar kecil), tombol besar, mudah disentuh                                                                        |
| **Input uang**        | Keyboard angka otomatis dengan format Rp                                                                              |

\*Menu bertanda bintang hanya tampil untuk Owner, tetapi tetap dilindungi di server. Kontras teks maroon di atas cream dijaga agar terbaca jelas; status koneksi ditampilkan di bar atas.

## 6. Autentikasi

Halaman pertama aplikasi adalah login, dengan jalur lupa password dan pendaftaran toko baru yang dikelola melalui Better Auth.

- **Login:** Input email dan password, tautan "Lupa password?", dan tombol "Daftar toko baru". Setelah login, sistem menentukan tenant dan peran (Owner/Staff) dan menampilkan menu sesuai peran.

- **Lupa password:** Pengguna memasukkan email, menerima tautan reset (via email provider seperti Resend), lalu membuat password baru.

- **Daftar toko baru (sign up):** Form berisi nama toko, nama owner, email, password. Sistem membuat tenant baru dan akun Owner pertama dalam satu transaksi database. Akun Staff hanya dibuat oleh Owner dari Profil Toko (bagian 13), bukan lewat sign up.

## 7. Kasir (POS)

Kasir adalah fitur utama: kasir memilih produk dari katalog, lanjut ke keranjang, memilih pembayaran, lalu struk tampil dan bisa dicetak.

### 7.1 Halaman katalog

- Pencarian cepat dengan ketik nama/SKU, serta scan barcode/QR code lewat kamera HP.

- Filter kategori lewat navbar hamburger glassmorphism di samping katalog: dropdown berisi "All" dan tiap kategori (contoh: pilih Makanan, hanya produk makanan yang tampil).

- Daftar produk di bawahnya, ukuran kartu pas untuk HP: foto produk, nama, dan harga.

- Klik produk menambahkannya ke keranjang; bar "Keranjang / Checkout" muncul di bagian bawah layar seperti aplikasi toko online.

### 7.2 Halaman keranjang / checkout

- Daftar item siap bayar dengan tombol + dan - untuk mengubah jumlah.

- Input membership: cari member (nama/nomor HP); member mendapat poin dari total yang dibayar dan dapat menukar poin (redeem). Transaksi utang tidak menghasilkan poin.

- Input kode promo. Promo dan redeem poin boleh dipakai bersamaan dalam satu transaksi (stackable).

- Pilihan metode pembayaran: Tunai, QRIS, Transfer/Debit, Belum lunas/Utang.

- Ringkasan: subtotal, potongan promo, potongan poin, dan total yang dibayar (dasar perhitungan poin).

### 7.3 Aturan per metode pembayaran

| **Metode**         | **Perilaku**                                                                                                                                                                                                               |
|--------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Tunai**          | Input nominal uang dengan keyboard angka berformat otomatis; kembalian langsung dihitung dan ditampilkan                                                                                                                   |
| **QRIS**           | Dicatat manual oleh kasir sebagai pembayaran lunas non-tunai (tanpa payment gateway)                                                                                                                                       |
| **Transfer/Debit** | Dicatat manual oleh kasir sebagai pembayaran lunas non-tunai (tanpa payment gateway)                                                                                                                                       |
| **Utang**          | Wajib isi nama pelanggan; nomor HP/catatan opsional; transaksi masuk ke modul Utang Piutang berstatus belum lunas. Transaksi utang tidak menghasilkan poin, baik saat transaksi dibuat maupun saat cicilan atau pelunasan. |

### 7.4 Alur setelah bayar

- Kasir menekan tombol bayar (dikunci sesudah klik agar tidak double-submit).

- Server menyimpan transaksi dalam satu database transaction, mengurangi stok, dan mencatat poin member (hanya untuk transaksi non-utang, dihitung dari total yang dibayar).

- Struk tampil dengan dua pilihan: Cetak struk atau Tidak cetak/Tutup. Jika dicetak, struk keluar 2 kali secara bertahap (bagian 8).

## 8. Struk & Pencetakan

Setiap struk terdiri dari 5 bagian tetap dan dicetak 2 kali, dengan isi identik (rangkap ke-2 sama persis dengan rangkap pertama), satu untuk pelanggan dan satu untuk arsip toko, di printer thermal Bluetooth ESC/POS.

### 8.1 Struktur struk

| **Bagian**             | **Isi**                                                                                         |
|------------------------|-------------------------------------------------------------------------------------------------|
| **1. Kepala**          | Logo toko, nama toko, alamat toko, nomor HP toko (dari Profil Toko)                             |
| **2. Info transaksi**  | ID transaksi (pendek), waktu, nama kasir, metode pembayaran; jika utang, tertulis "Belum lunas" |
| **3. Rincian belanja** | Daftar item, subtotal, promo dan potongan membership/poin bila ada, total                       |
| **4. QR code VOC**     | QR yang dipindai pelanggan untuk mengirim kritik & saran                                        |
| **5. Penutup**         | Ucapan terima kasih                                                                             |

### 8.2 Form kritik & saran (dibuka lewat QR, tanpa login)

- Nama (wajib), nomor HP (opsional).

- Rating kepuasan: 5 ikon bintang yang bisa diklik; bintang berwarna sesuai pilihan.

- Kategori (dropdown, pilih satu): Pelayanan, Harga, Kualitas produk, Kebersihan, Lainnya.

- Kolom kritik/saran, muncul setelah kategori dipilih, diikuti tombol "Kirim kritik & saran".

### 8.3 Cetak 2 rangkap bertahap

- Sistem mencetak struk pertama (untuk pelanggan).

- Setelah struk disobek, sistem meminta konfirmasi singkat, lalu otomatis mencetak struk kedua (identik dengan struk pertama, untuk arsip toko).

- Dua struk tidak dicetak sekaligus; jika cetak ke-2 gagal, kasir bisa mengulang tanpa membuat transaksi baru.

- Isi struk ke-2 identik dengan struk pertama, termasuk rincian belanja dan QR code VOC; tidak ada perbedaan label, format, atau data antar rangkap.

### 8.4 Pengaturan printer (di Profil Toko, hanya Owner)

- Pilih printer Bluetooth yang tersimpan (pairing sekali, dipakai ulang).

- Pilih ukuran kertas 58 mm atau 80 mm; tata letak 5 bagian menyesuaikan lebar karakter agar tidak berantakan.

- Tombol uji cetak. Struk lama dari Laporan & Riwayat dapat dicetak ulang dengan data persis seperti saat transaksi (lihat bagian 14, snapshot).

## 9. Kelola Produk

Kelola Produk berisi daftar produk terdaftar beserta pencarian, tambah produk baru, edit, penyesuaian stok, dan hapus.

### 9.1 Data produk

| **Field**       | **Keterangan**                                                                                                                 |
|-----------------|--------------------------------------------------------------------------------------------------------------------------------|
| **Foto produk** | Dari kamera atau galeri (diunggah ke object storage); maks. 5 MB per foto dan dikompres otomatis sebelum diunggah (lihat 14.4) |
| **Nama produk** | Wajib                                                                                                                          |
| **Barcode**     | Scan atau ketik                                                                                                                |
| **Kode SKU**    | Opsional                                                                                                                       |
| **Kategori**    | Dropdown (contoh: Minuman, Makanan, Sembako)                                                                                   |
| **Harga beli**  | Input angka, ditampilkan otomatis dalam format Rp (contoh: Rp15.000)                                                           |
| **Harga jual**  | Input angka, ditampilkan otomatis dalam format Rp (contoh: Rp25.000)                                                           |
| **Stok**        | Stok awal saat produk dibuat                                                                                                   |

### 9.2 Fungsi di halaman

- Pencarian di bagian atas: ketik nama atau SKU produk.

- Tombol tambah produk baru; form diakhiri tombol "Simpan produk baru".

- Dropdown kategori punya opsi tambah kategori baru dan hapus kategori.

- Edit produk dan update stok (tambah atau kurangi). Akun Staff hanya boleh menambah stok, tidak boleh mengurangi.

- Hapus produk: produk yang sudah punya riwayat transaksi tidak dihapus permanen, melainkan dinonaktifkan (is_active) atau soft delete. Kategori yang masih dipakai produk aktif atau riwayat tidak boleh dihapus sembarangan.

## 10. Laporan & Riwayat dan Utang Piutang

Laporan & Riwayat menampilkan semua transaksi, sedangkan Utang Piutang mengelola transaksi yang dibayar dengan metode utang.

### 10.1 Laporan & Riwayat

- Tabel transaksi: ID transaksi, waktu, kasir, metode pembayaran, total pembayaran.

- Tombol aksi per baris membuka struk, dengan pilihan cetak atau tidak.

- Pencarian transaksi dan filter tanggal (dari tanggal sampai tanggal).

- Ekspor laporan (hanya Owner): tombol unduh CSV atau PDF untuk daftar transaksi sesuai pencarian dan filter tanggal yang sedang aktif. Kolom sama dengan tabel (ID transaksi, waktu, kasir, metode pembayaran, total pembayaran); di CSV nominal berupa bilangan bulat Rupiah dan file berencoding UTF-8 agar terbuka benar di Excel/Google Sheets. Batas rentang ekspor ada di bagian 14.4.

- Tidak ada fitur retur atau pengembalian barang. Kesalahan transaksi hanya dapat dikoreksi oleh Owner; Staff yang menemukan kesalahan wajib melapor ke Owner dan tidak dapat mengubah atau membatalkan transaksi sendiri.

### 10.2 Utang Piutang

- Daftar utang pelanggan: nama dan nomor HP/catatan (dari input saat transaksi utang), total utang, sudah dibayar, sisa utang, dan status (Lunas / Belum lunas).

- Pencarian berdasarkan nama atau nomor HP pelanggan serta ringkasan total sisa piutang (belum lunas) di bagian atas.

- Dua tombol per baris: Bayar dan Hapus. Bayar membuka form kecil berisi nama dan total utang, input nominal pembayaran (format angka dengan Rp), lalu Konfirmasi atau Batal.

#### Aturan bisnis utang

- Nominal cicilan tidak boleh melebihi sisa utang (ditolak di UI dan di server).

- Status menjadi Lunas dan sisa utang menjadi 0 tepat saat total dibayar sama dengan total utang; keduanya harus selalu konsisten.

- Setiap pembayaran dicatat sebagai riwayat cicilan (tanggal, nominal, pencatat) agar bisa diaudit.

- Hapus pada utang yang sudah punya transaksi atau cicilan dilakukan sebagai soft delete.

## 11. Membership dan Diskon & Promo

Membership mengelola data pelanggan dan poin reward, sedangkan Diskon & Promo mengatur potongan harga yang bisa dipakai di kasir.

### 11.1 Membership

- Daftar member: nama, nomor HP, total poin, tanggal daftar. Tambah member baru cukup dengan nama pelanggan dan nomor WhatsApp/HP.

- Pengaturan poin toko (hanya Owner): kelipatan belanja (Rp), poin yang didapat per kelipatan, dan nilai 1 poin dalam Rupiah saat redeem; lalu tombol simpan pengaturan.

- Contoh perhitungan: jika kelipatan Rp10.000 menghasilkan 1 poin, total yang dibayar Rp55.000 memberi 5 poin (pembulatan ke bawah).

- Poin dihitung dari total yang dibayar, yaitu setelah dikurangi potongan promo dan redeem poin, bukan dari subtotal. Contoh: subtotal Rp80.000, promo Rp10.000, redeem poin Rp10.000 menghasilkan total dibayar Rp60.000, sehingga poin yang didapat 6 (kelipatan Rp10.000 = 1 poin).

- Transaksi utang tidak menghasilkan poin, baik saat transaksi dibuat maupun saat cicilan atau pelunasan dicatat.

- Redeem poin tidak boleh melebihi saldo poin member maupun total belanja. Poin tidak memiliki masa kedaluwarsa.

### 11.2 Diskon & Promo

| **Field**               | **Pilihan**                                                 |
|-------------------------|-------------------------------------------------------------|
| **Nama promo & diskon** | Teks                                                        |
| **Jenis diskon**        | Persentase (%) atau nominal (Rp)                            |
| **Nilai diskon**        | Angka sesuai jenis                                          |
| **Target produk**       | Semua produk, atau produk tertentu yang dipilih             |
| **Metode pembayaran**   | Semua metode, hanya Tunai, QRIS, Transfer/Debit, atau Utang |
| **Kode promo**          | Opsional                                                    |

- Daftar promo punya toggle aktif/nonaktif dan tombol hapus.

- Untuk promo dengan target produk tertentu, diskon hanya berlaku pada item produk tersebut, bukan seluruh keranjang.

- Promo dan redeem poin dapat digabung (stackable) dalam satu transaksi; potongan tidak boleh membuat total menjadi negatif.

- Promo yang sudah dipakai di transaksi tidak dihapus permanen, melainkan dinonaktifkan atau soft delete.

## 12. Dashboard dan VOC

Dashboard dan VOC hanya dapat diakses Owner; keduanya memberi gambaran kinerja toko dan suara pelanggan.

### 12.1 Dashboard

| **Blok**                        | **Isi**                                                                                                                        |
|---------------------------------|--------------------------------------------------------------------------------------------------------------------------------|
| **Ringkasan penjualan**         | Total transaksi, total pendapatan (bruto), pendapatan bersih (netto), piutang belum lunas, total produk saat ini               |
| **Jam sibuk**                   | Distribusi transaksi per jam                                                                                                   |
| **Preferensi pembayaran**       | Tunai, QRIS, Transfer, Utang: masing-masing nominal dan jumlah transaksi                                                       |
| **Valuasi modal per produk**    | Produk, stok sisa, harga beli, total nilai aset (stok sisa x harga beli)                                                       |
| **Ringkasan & peringatan stok** | Aman (stok \> 5), Menipis (stok 1-5), Habis (stok 0); produk menipis dan habis langsung tampil sebagai daftar                  |
| **Analisis profitabilitas**     | Kategori, nama produk, jumlah terjual, total omzet, total modal (HPP), laba kotor (omzet - modal); filter kategori dan tanggal |
| **Tren penjualan bulanan**      | Per kategori dan produk, total penjualan tiap bulan dalam satu tahun; filter kategori dan tahun                                |
| **Grafik penjualan**            | Grafik untuk tahun terfilter; dropdown untuk memilih produk yang ditampilkan                                                   |

HPP dan laba dihitung dari snapshot harga beli di detail transaksi (bagian 14), bukan dari harga produk saat ini.

### 12.2 VOC (Voice of Customer)

- Setiap toko punya QR code unik yang mengarah ke form kritik & saran toko tersebut. QR code dapat diunduh untuk dicetak dan ditempel di meja kasir atau sudut toko.

- Daftar ulasan: nama, rating, kategori, isi kritik/saran, waktu.

- Ringkasan: rata-rata rating bintang dan persentase kepuasan pelanggan (rumus: rata-rata rating dibagi 5, dikali 100%).

## 13. Profil Toko & Manajemen Staff

Profil Toko, hanya untuk Owner, menyimpan identitas toko yang dipakai di struk serta mengelola akun staff.

### 13.1 Profil toko

- Logo toko (kamera atau galeri), nama toko, alamat toko, nomor HP toko. Data ini otomatis tampil di bagian 1 struk.

- Pengaturan printer Bluetooth dan ukuran kertas (58 mm / 80 mm), lihat bagian 8.4.

### 13.2 Akun staff

- Tambah staff: nama, email, dan password staff (dibuat oleh Owner melalui server API/Better Auth tanpa keluar dari sesi Owner).

- Daftar akun di toko tersebut: Owner dan semua Staff.

- Hapus staff tersedia untuk akun Staff saja; Owner tidak bisa dihapus dari daftar ini.

- Staff yang sudah tercatat di riwayat transaksi dinonaktifkan (soft delete / is_active), bukan dihapus permanen, agar nama kasir di laporan dan struk lama tetap ada.

## 14. Integritas Data, Aturan Bisnis & Model Data

Transaksi, stok, dan harga harus tetap akurat; karena itu penyimpanan transaksi bersifat atomik dan detail transaksi menyimpan snapshot.

### 14.1 Integritas stok & transaksi

- Simpan transaksi dan kurangi stok dalam satu database transaction (db.transaction(...) pada Drizzle/Prisma di Neon PostgreSQL).

- Cek stok sebelum dikurangi dan kunci baris produk (row-level locking / SELECT ... FOR UPDATE) agar dua kasir tidak menjual stok yang sama; stok tidak boleh minus; jika stok tidak cukup, transaksi ditolak dan stok harus ditambah dulu.

- Tabel detail transaksi menyimpan snapshot product_name, unit_price, dan cost_price, sehingga perubahan harga atau nama produk kemudian tidak mengubah struk lama maupun laporan profitabilitas.

- Idempotency key pada pembuatan transaksi untuk mencegah double-submit.

### 14.2 Aturan data

- Entitas yang sudah terikat riwayat (produk, kategori, member, promo, staff) memakai soft delete atau is_active.

- ID transaksi dibuat pendek dan unik per toko (contoh format: kode tanggal + nomor urut).

- Nominal uang disimpan sebagai bilangan bulat Rupiah.

- Tidak ada retur. Transaksi yang sudah tersimpan hanya dapat dikoreksi oleh Owner (lihat 10.1); koreksi tidak boleh membuat stok, poin, atau utang tidak konsisten.

### 14.3 Entitas utama (usulan)

| **Tabel**                       | **Kolom Penting**                                                                                                                      |
|---------------------------------|----------------------------------------------------------------------------------------------------------------------------------------|
| **tenants**                     | id, nama toko, alamat, no. HP, logo, ukuran kertas, printer tersimpan, pengaturan poin                                                 |
| **users (+ tabel Better Auth)** | id, tenant_id, nama, email, password hash, peran (owner/staff), is_active                                                              |
| **categories**                  | id, tenant_id, nama, is_active                                                                                                         |
| **products**                    | id, tenant_id, category_id, nama, barcode, sku, harga beli, harga jual, stok, foto, is_active                                          |
| **transactions**                | id, tenant_id, kode pendek, kasir_id, member_id, metode bayar, subtotal, potongan promo, potongan poin, total, status, idempotency_key |
| **transaction_items**           | id, transaction_id, product_id, product_name, unit_price, cost_price, qty                                                              |
| **members**                     | id, tenant_id, nama, no. HP, total poin, tanggal daftar                                                                                |
| **point_ledgers**               | id, member_id, transaction_id, poin masuk/keluar                                                                                       |
| **promos**                      | id, tenant_id, nama, jenis, nilai, target produk, metode bayar, kode, is_active                                                        |
| **debts / debt_payments**       | id, transaction_id, nama, no. HP/catatan, total, terbayar, sisa, status; riwayat cicilan                                               |
| **feedbacks**                   | id, tenant_id, nama, no. HP, rating, kategori, isi, waktu                                                                              |

### 14.4 Target skala & batasan (usulan)

Batas berikut menjadi dasar keputusan kapasitas database (Neon), penyimpanan foto, dan desain query. Angka adalah usulan awal untuk tahap rilis pertama dan perlu divalidasi dengan Owner pilot.

| **Parameter**                                    | **Usulan Batas**                                                                                                                  |
|--------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------|
| **Jumlah toko (tenant)**                         | Sampai 50 toko pada tahap awal                                                                                                    |
| **Produk aktif per toko**                        | Sampai 1.000 produk (tipikal UMKM: 100-500)                                                                                       |
| **Pengguna per toko**                            | 1 Owner dan sampai 10 Staff; sampai 3 perangkat kasir aktif bersamaan                                                             |
| **Transaksi per hari per toko**                  | Sampai 300 transaksi/hari, rata-rata 4 item per transaksi                                                                         |
| **Volume data per toko per tahun**               | Sekitar 110.000 transaksi dan 440.000 baris detail transaksi                                                                      |
| **Foto produk**                                  | Unggah maks. 5 MB (JPG/PNG/WebP); dikompres di perangkat menjadi maks. 800 px sisi terpanjang dan sekitar 200 KB sebelum diunggah |
| **Logo toko**                                    | Maks. 1 MB; diubah ukuran menjadi maks. 512 px                                                                                    |
| **Estimasi penyimpanan foto per toko**           | Maksimal sekitar 200 MB (1.000 produk x 200 KB)                                                                                   |
| **Pencarian produk**                             | Hasil tampil di bawah 1 detik pada 1.000 produk                                                                                   |
| **Daftar panjang (Laporan, Utang, Member, VOC)** | Paginasi, sekitar 50 baris per halaman; pencarian dan filter diproses di server dengan indeks (tenant_id, waktu)                  |
| **Ekspor laporan (CSV/PDF)**                     | Rentang tanggal maks. 3 bulan per file agar tidak melewati batas waktu serverless                                                 |

## 15. Testing, Deployment, Roadmap & Pertanyaan Terbuka

Setiap modul diuji bertahap sebelum deploy ke Vercel dan build APK, dengan fokus pada checkout, utang, poin member, dan isolasi data antar toko.

### 15.1 Strategi testing bertahap

| **Modul**            | **Poin Pengujian Utama**                                                                                                                                                                  |
|----------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Autentikasi**      | Login, reset password, sign up membuat tenant + owner via Better Auth                                                                                                                     |
| **Kasir & checkout** | Stok berkurang benar, stok tidak minus, kembalian tunai, double-submit tidak membuat transaksi ganda                                                                                      |
| **Utang**            | Cicilan melebihi sisa ditolak; status Lunas dan sisa 0 konsisten                                                                                                                          |
| **Poin member**      | Poin dihitung dari total yang dibayar (setelah promo + redeem); transaksi utang tidak menghasilkan poin, termasuk saat cicilan/lunas; redeem tidak melebihi saldo; promo + poin stackable |
| **Promo**            | Target produk tertentu hanya memotong item terkait; filter metode pembayaran                                                                                                              |
| **Produk**           | Staff tidak bisa mengurangi stok; produk bertransaksi tidak terhapus permanen                                                                                                             |
| **Snapshot**         | Ubah harga produk, struk dan laporan lama tetap sama                                                                                                                                      |
| **Isolasi tenant**   | Dua toko dummy: ganti ID di URL/request tidak membuka atau mengubah data toko lain                                                                                                        |
| **Hak akses**        | Staff ditolak server di Dashboard, VOC, Profil Toko, pengaturan poin, ekspor laporan, dan koreksi transaksi                                                                               |
| **Struk & printer**  | Uji cetak 58 mm dan 80 mm; cetak 2 rangkap bertahap; cetak ulang gagal tidak menggandakan transaksi; isi rangkap ke-2 identik dengan rangkap pertama                                      |
| **Ekspor laporan**   | CSV dan PDF sesuai filter aktif; jumlah baris dan nominal sama dengan tabel; Staff ditolak server; CSV terbuka benar di Excel                                                             |
| **Skala & performa** | Data dummy 1.000 produk dan 300 transaksi/hari selama 1 tahun: pencarian di bawah 1 detik, daftar berpaginasi, foto 5 MB terkompres sesuai batas                                          |

### 15.2 Deployment

- Uji lokal (Node.js / npm run dev) dan database Neon Branching (branch dev/staging).

- Seluruh tes lulus, termasuk isolasi 2 toko dummy.

- Deploy ke Vercel (konfigurasi Environment Variables DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, dan storage foto).

- Build APK via Android Studio (Capacitor), uji kamera, scan barcode, dan printer Bluetooth di perangkat asli.

### 15.3 Roadmap usulan

- Fondasi: Better Auth, multi-tenant, peran, desain dasar (Next.js + Tailwind).

- Produk + kategori, lalu Kasir + checkout + struk.

- Utang piutang, membership, promo.

- Laporan & riwayat (termasuk ekspor CSV/PDF), dashboard, VOC, profil toko.

- Printer Bluetooth, pengujian menyeluruh, deploy Vercel, build APK.

### 15.4 Keputusan & pertanyaan terbuka

#### Sudah diputuskan

- Stok tidak boleh minus; stok harus ditambah dulu sebelum produk bisa dijual.

- Stack Utama & Antarmuka: Next.js (App Router), React.js, Node.js, Neon PostgreSQL, Better Auth, Tailwind CSS.

- Hosting & Jembatan Native APK: Vercel (\*.vercel.app) untuk versi web, dan Capacitor untuk akses Bluetooth dan kamera di Android.

- Poin dibulatkan ke bawah dan tidak punya masa kedaluwarsa.

- Pembayaran QRIS dan transfer dicatat manual; belum perlu integrasi payment gateway.

- Hak akses Staff sudah dikonfirmasi (bagian 3). Aplikasi harus online; cukup menampilkan indikator status koneksi, tanpa mode offline.

- Poin dihitung dari total yang dibayar (setelah promo dan redeem). Transaksi utang tidak menghasilkan poin, termasuk saat cicilan atau pelunasan.

- Tidak ada retur; koreksi kesalahan hanya oleh Owner, dan Staff wajib melapor ke Owner.

- Struk rangkap ke-2 identik dengan rangkap pertama.

- Ekspor laporan CSV/PDF tersedia untuk Owner di Laporan & Riwayat.

- Batas skala awal ditetapkan di bagian 14.4 (usulan, perlu divalidasi).

#### Pertanyaan terbuka

- Mekanisme koreksi oleh Owner: apakah berupa ubah atau batalkan (void) transaksi, bagaimana dampaknya ke stok, poin, dan utang, dan apakah perlu catatan audit (siapa, kapan, alasan).

- Apakah redeem poin boleh dipakai pada transaksi utang? Aturan saat ini hanya menyatakan utang tidak menghasilkan poin.

- Validasi angka batas skala (14.4) dengan Owner pilot, serta kuota Neon dan penyimpanan foto yang dipilih.
