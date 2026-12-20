# PANDUAN PROYEK: Catat Keluarga (Aplikasi Web / PWA)

> File acuan untuk AI. Baca SELURUH file ini sebelum mengerjakan tugas apa pun.
> Versi: 2.0 (versi web) | Platform: Web, bisa diinstall (PWA) | Bahasa UI: Indonesia

---

## 1. ATURAN WAJIB UNTUK AI (BACA PERTAMA)

1. Kerjakan HANYA tahap yang diminta. Jangan mengerjakan tahap lain.
2. Jangan ubah, hapus, atau ganti nama fitur/file yang sudah jadi, kecuali diminta.
3. Tanpa framework dan tanpa build step. Hanya HTML, CSS, JavaScript murni (ES modules).
4. Tanpa library dari CDN atau internet. Semua file lokal, supaya jalan offline.
5. Semua teks UI memakai Bahasa Indonesia.
6. API key tidak boleh ditulis di kode. Key dibaca dari Pengaturan (localStorage).
7. Jangan tambah fitur di luar spesifikasi. Sederhana adalah prinsip utama.
8. Jika ragu, tulis asumsi secara eksplisit di balasan. Jangan menebak diam-diam.
9. Hasil AI (tahap 6 ke atas) tidak boleh langsung tersimpan. Wajib lewat layar konfirmasi.
10. Input manual harus tetap berfungsi saat offline.
11. Tampilan mobile-first (lebar 360 px sebagai acuan), tetap rapi di desktop.
12. Setiap kali file aplikasi berubah, naikkan nomor versi cache di `sw.js`.

---

## 2. RINGKASAN DAN STACK

**Tujuan:** mencatat pengeluaran keluarga dalam < 10 detik dan melihat ringkasan bulanan.

**Prinsip:** sederhana, praktis, offline-first, tanpa login, bisa diinstall seperti aplikasi.

| Komponen | Pilihan |
|---|---|
| Bahasa | HTML + CSS + JavaScript (ES modules), tanpa framework |
| Penyimpanan | localStorage (JSON). Backup lewat ekspor/impor file |
| Offline dan install | Web App Manifest + Service Worker |
| AI | Gemini API (REST, `fetch` langsung dari browser) |
| Hosting | Situs statis HTTPS (GitHub Pages / Netlify / Cloudflare Pages) |

> Install PWA hanya muncul jika situs diakses lewat **HTTPS** (atau `localhost` saat uji).

**Struktur file:**
```
/ (root situs)
  index.html            (kerangka halaman + 4 tab)
  manifest.webmanifest  (nama, warna, ikon, mode standalone)
  sw.js                 (service worker, cache offline)
  css/app.css
  js/
    main.js             (navigasi, inisialisasi)
    store.js            (baca/tulis localStorage, model data)
    kategori.js         (6 kategori: enum, nama, ikon, warna)
    format.js           (Rupiah, tanggal)
    screens/            (catat.js, ringkasan.js, riwayat.js, pengaturan.js)
    ai.js               (panggil Gemini, parse JSON) [tahap 6+]
    csv.js              (ekspor CSV, backup JSON)
  icons/
    icon-192.png
    icon-512.png
    icon-maskable-512.png
```

---

## 3. SPESIFIKASI TETAP

### 3.1 Kategori (kode enum, jangan diubah)

| Kode | Tampilan | Isi |
|---|---|---|
| KEBUTUHAN_POKOK | Kebutuhan Pokok | Makan/belanja dapur, listrik, air, gas, pulsa/internet, transport harian |
| RUMAH_KEWAJIBAN | Rumah & Kewajiban Tetap | Cicilan, sewa/KPR, pajak, iuran, asuransi |
| ANAK_PENDIDIKAN | Anak & Pendidikan | SPP, jajan, perlengkapan sekolah, les, kebutuhan anak |
| KESEHATAN | Kesehatan | Obat, dokter, vitamin, BPJS |
| GAYA_HIDUP | Gaya Hidup & Sosial | Makan di luar, hiburan, hadiah, sumbangan, kondangan, hobi |
| TABUNGAN_INVESTASI | Tabungan & Investasi | Dana darurat, tabungan, investasi |

Tiap kategori punya ikon (emoji atau SVG inline) dan warna tetap.

### 3.2 Model data (disimpan sebagai JSON di localStorage)

Kunci penyimpanan: `ck_transaksi`, `ck_pengaturan`, `ck_pemetaan`.

**Transaksi** (array di `ck_transaksi`)
- `id`: string unik (contoh: `Date.now()` + acak)
- `nominal`: number (rupiah bulat, > 0)
- `kategori`: kode enum di atas
- `catatan`: string (boleh kosong)
- `tanggal`: string `yyyy-MM-dd`

**Pengaturan** (objek di `ck_pengaturan`)
- `pemasukanBulanan`: number
- `apiKey`: string
- `namaModel`: string (default disimpan di satu konstanta, bisa diubah pengguna)

**Pemetaan** (objek di `ck_pemetaan`, mulai Tahap 8)
- `kataKunci` (huruf kecil) -> `{ kategori, diperbarui }`

### 3.3 Format
- Uang: `Rp 1.250.000` (gunakan `Intl.NumberFormat('id-ID')`)
- Tanggal tampil: `20 Des 2026`
- Bulan di ringkasan: `Desember 2026`

### 3.4 Aturan rasio (acuan)
- Wajib = KEBUTUHAN_POKOK + RUMAH_KEWAJIBAN + ANAK_PENDIDIKAN + KESEHATAN. Acuan <= 60% dari pemasukan.
- GAYA_HIDUP: acuan <= 20%.
- TABUNGAN_INVESTASI: acuan >= 20%.
- Warna: hijau jika sesuai acuan, merah jika melanggar.
- Peringatan teks muncul jika Gaya Hidup > 20%.
- Jika pemasukan bulanan = 0, tampilkan nominal dan persentase terhadap total pengeluaran, tanpa indikator warna.

---

## 4. SPESIFIKASI PWA (WAJIB)

**manifest.webmanifest:**
- `name`: "Catat Keluarga", `short_name`: "Catat"
- `start_url`: "./", `scope`: "./", `display`: "standalone"
- `lang`: "id", `orientation`: "portrait"
- `theme_color` dan `background_color` sama dengan warna tema
- Ikon: 192x192, 512x512, dan 512x512 `purpose: "maskable"` (PNG)

**index.html:**
- `<link rel="manifest">`, `<meta name="theme-color">`
- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`
- Tag iOS: `apple-touch-icon`, `apple-mobile-web-app-capable`

**sw.js:**
- Saat `install`: cache semua file aplikasi (daftar eksplisit).
- Saat `fetch`: file aplikasi dari cache dulu (cache-first). Permintaan ke API AI tidak boleh di-cache.
- Saat `activate`: hapus cache versi lama.
- Nomor versi cache dinaikkan setiap ada perubahan file.
- Tampilkan pesan "Versi baru tersedia, muat ulang" jika service worker baru siap.

**Tombol Install:**
- Tangkap event `beforeinstallprompt`, tampilkan tombol "Install aplikasi" di Pengaturan.
- Untuk iOS (tanpa event ini), tampilkan petunjuk singkat: Bagikan -> Tambah ke Layar Utama.

**Kriteria lolos:** Lighthouse "Installable" hijau, app terbuka saat mode pesawat.

---

## 5. SPESIFIKASI LAYAR

Navigasi bawah, 4 tab: **Catat, Ringkasan, Riwayat, Pengaturan.** Satu halaman (SPA), pindah tab tanpa reload.

### 5.1 Catat (layar utama)
- Input nominal (`inputmode="numeric"`, format Rp otomatis saat mengetik).
- Grid 6 tombol kategori (ikon + nama).
- Catatan opsional.
- Tanggal default hari ini, bisa diubah.
- Tombol Simpan. Validasi: nominal > 0 dan kategori terpilih.
- Bagian "Catat dengan AI" (mulai Tahap 6): kolom teks bebas dan tombol ambil foto/pilih gambar (Tahap 7, `<input type="file" accept="image/*" capture>`).

### 5.2 Ringkasan
- Pemilih bulan (sebelumnya/berikutnya).
- Total pengeluaran bulan itu.
- Bar horizontal per kategori: nominal dan persentase.
- Blok rasio vs pemasukan dengan warna indikator dan peringatan.
- State kosong yang ramah jika belum ada data.

### 5.3 Riwayat
- Daftar transaksi per bulan, dikelompokkan per tanggal.
- Hapus dengan tombol (konfirmasi + Undo). Ketuk untuk edit.
- State kosong yang ramah.

### 5.4 Pengaturan
- Input pemasukan bulanan.
- Input API key dan nama model AI.
- Tombol: Ekspor CSV, Backup data (file JSON), Pulihkan data (impor JSON).
- Tombol Install aplikasi.
- Info singkat: "Fitur AI mengirim teks/foto ke server Google. Data transaksi tersimpan di perangkat ini."

---

## 6. SPESIFIKASI FITUR AI (Tahap 6-8)

**Input teks:** contoh `bakso 25rb, bensin 50rb` menghasilkan 2 transaksi.
**Input foto struk:** ambil total, tanggal, nama toko.
Kompres gambar sebelum kirim: gambar ke `<canvas>`, sisi terpanjang maks 1280 px, JPEG kualitas 0.8, lalu base64.

**Singkatan rupiah:** rb/ribu = x1.000, jt/juta = x1.000.000, k = x1.000.

**Panggilan API:** `fetch` ke endpoint REST `generateContent` Gemini. API key dan nama model dibaca dari Pengaturan.

**Instruksi sistem ke AI (wajib ada di prompt API):**
- Pilih HANYA dari 6 kode kategori.
- Balas HANYA JSON valid, tanpa markdown dan tanpa penjelasan.
- Format balasan:
```json
{"transaksi":[{"nominal":25000,"kategori":"KEBUTUHAN_POKOK","catatan":"bakso","tanggal":null}]}
```
- `tanggal` berformat `yyyy-MM-dd` atau `null` (null = hari ini).

**Alur wajib:**
1. Input -> panggil API (tampilkan indikator memuat).
2. Parse JSON dengan aman (buang pagar ```json jika ada, bungkus `try/catch`).
3. Tampilkan **layar konfirmasi**: tiap baris bisa diedit (nominal, kategori, catatan) atau dihapus.
4. Tombol "Simpan semua" menyimpan ke localStorage.

**Penanganan error (pesan jelas, input manual tetap jalan):**
- Tanpa internet.
- API key kosong atau salah.
- JSON tidak valid.
- Hasil kosong.

**Belajar dari koreksi (Tahap 8):**
- Jika pengguna mengubah kategori hasil AI, simpan pemetaan kata kunci -> kategori.
- Kirim 10 pemetaan terbaru ke prompt AI berikutnya.

---

## 7. RENCANA KERJA

Status: `[ ]` belum, `[~]` berjalan, `[x]` selesai.
Aturan: satu tahap = satu prompt. Tes di HP sebelum lanjut.

| Status | Tahap | Isi | Selesai jika |
|---|---|---|---|
| [x] | 0 | Kerangka PWA: struktur file, manifest, service worker, ikon, tombol install, hosting HTTPS | Lighthouse "Installable" hijau, app bisa diinstall dan terbuka offline |
| [x] | 1 | Fondasi: store.js, kategori, format Rp, tema, navigasi 4 tab (isi kosong) | App terbuka, 4 tab berpindah tanpa reload |
| [x] | 2 | Catat manual | Data tersimpan dan tetap ada setelah tab/app ditutup |
| [x] | 3 | Riwayat: daftar, hapus + undo, edit | Edit dan hapus mengubah data |
| [x] | 4 | Ringkasan: bulan, total, bar, rasio, peringatan | Angka cocok dengan hitungan manual dari 5-10 data uji |
| [x] | 5 | Pengaturan + ekspor CSV + backup/pulihkan JSON | CSV terbuka benar di spreadsheet, backup bisa dipulihkan |
| [x] | 6 | AI lewat teks + layar konfirmasi + error | "bakso 25rb, bensin 50rb" jadi 2 transaksi benar |
| [x] | 7 | AI lewat foto struk | 5 struk berbeda terbaca dengan total benar |
| [x] | 8 | AI belajar dari koreksi | Koreksi kategori terpakai di input berikutnya |
| [x] | 9 | Poles dan tes akhir | Lolos checklist bagian 9 |

---

## 8. PROMPT MASTER

### 8.1 Pembuka standar (salin di awal setiap prompt tahap)
```
Baca PANDUAN_PROYEK.md terlampir, terutama bagian 1 (Aturan Wajib).
Lanjutkan proyek yang sudah ada. Jangan ubah fitur lain.
Kerjakan HANYA Tahap [X]: [nama tahap].
Kriteria selesai ada di bagian 7.
```

### 8.2 Format balasan yang diminta
```
Balas dengan urutan ini:
1. Asumsi (jika ada)
2. Daftar file yang dibuat/diubah
3. Kode lengkap tiap file yang berubah
4. Perubahan di sw.js (daftar file cache + nomor versi)
5. Cara tes di HP (langkah singkat)
```

### 8.3 Prompt perbaikan bug
```
Baca PANDUAN_PROYEK.md. Perbaiki bug berikut tanpa mengubah fitur lain.
Gejala: [tulis gejala]
Langkah memunculkan: [tulis langkah]
Error di Console: [tempel error]
Balas: penyebab singkat, file yang diubah, kode perbaikan.
```

### 8.4 Prompt lanjutan jika balasan terpotong
```
Lanjutkan dari file terakhir yang terpotong. Jangan ulangi file yang sudah ditulis.
```

---

## 9. CHECKLIST TES AKHIR (Tahap 9)

- [ ] Install ke layar utama berhasil (Android Chrome dan/atau iOS Safari).
- [ ] App terbuka dan input manual jalan dalam mode pesawat.
- [ ] Setelah update file, versi baru termuat (cache lama terhapus).
- [ ] Catat manual: nominal, kategori, catatan, tanggal berfungsi.
- [ ] Validasi nominal 0 ditolak.
- [ ] Data bertahan setelah app ditutup dan dibuka lagi.
- [ ] Riwayat: edit, hapus, undo benar.
- [ ] Ringkasan cocok dengan hitungan manual, ganti bulan berfungsi, state kosong tampil.
- [ ] Rasio dan warna indikator benar, peringatan muncul.
- [ ] Ekspor CSV terbuka rapi. Backup JSON bisa dipulihkan di perangkat lain.
- [ ] AI teks: 10 kalimat contoh, termasuk singkatan rb/jt/k.
- [ ] AI struk: 5 struk berbeda.
- [ ] API key salah/kosong: pesan jelas, app tidak crash.
- [ ] Tampilan rapi di layar 360 px dan di desktop.
- [ ] Tes 500+ transaksi tetap lancar.

---

## 10. KEAMANAN DAN PRIVASI

- API key tersimpan di localStorage perangkat ini. Siapa pun yang memakai perangkat/browser yang sama bisa melihatnya.
- Batasi API key di Google AI Studio/Cloud (batasi kuota dan, jika bisa, domain situs).
- Jangan taruh API key di kode atau repo.
- Data transaksi hanya di perangkat ini. Menghapus data browser/situs akan menghapusnya, jadi lakukan **Backup JSON** berkala.
- Foto struk dan teks dikirim ke server AI. Beri info di Pengaturan.
- Tidak ada akun dan tidak ada cloud sync. Data tidak otomatis berpindah antar perangkat (pakai Backup/Pulihkan).

---

## 11. CATATAN KEPUTUSAN DAN BUG

**Keputusan awal:**
| Tanggal | Keputusan | Alasan |
|---|---|---|
| 2026-12-20 | Platform diubah dari Android native ke aplikasi web (PWA) | Tanpa build, satu kode untuk semua perangkat, mudah diperbarui |
| 2026-12-20 | Tanpa framework, penyimpanan localStorage | Paling sederhana, mudah dikerjakan AI dalam satu prompt per tahap |

**Log keputusan:**
| Tanggal | Keputusan | Alasan |
|---|---|---|
| 2026-12-20 | Kata kunci pemetaan = kata pertama >= 3 huruf setelah buang angka & kata umum (beli, bayar, dll.) | Sesuai spesifikasi bagian 6; satu kata cukup dan mudah diprediksi |
| 2026-12-20 | Koreksi kategori dicatat saat "Simpan semua" (bukan saat dropdown diubah) | Koreksi hanya sah bila pengguna benar-benar menyimpan |
| 2026-12-20 | SW baru mengirim pesan VERSI_BARU_SIAP saat activate hanya bila ada cache lama | Menghindari banner "versi baru" pada instal pertama |
| 2026-12-20 | controllerchange tidak memuat ulang halaman saat kontrol pertama | Sebelumnya halaman reload tak perlu pada kunjungan pertama |
| 2026-12-20 | Multi-provider AI: Gemini, OpenAI, OpenRouter, Groq, DeepSeek, Anthropic (permintaan pengguna) | Provider dikenali dari prefix key; AIza=gemini, sk-or=openrouter, gsk_=groq, sk-ant=claude, sk-=openai (DeepSeek pilih manual, bentuk key sama) |
| 2026-12-20 | Deteksi model otomatis via endpoint /models provider + tombol Uji koneksi (prompt kecil) | Pengguna tidak perlu hafal nama model dan bisa memastikan key berfungsi sebelum dipakai |
| 2026-12-20 | Service worker tidak lagi memproses request lintas domain apa pun (sebelumnya hanya bypass generativelanguage) | Semua API AI provider tidak boleh masuk cache; cache-first hanya untuk file aplikasi |
| 2026-12-20 | Ikon diperbarui ke desain modern (gradien teal, kilau, koin amber) di icon.svg, buat-ikon.html, dan 3 PNG | Permintaan pengguna; PNG diekspor langsung dari canvas buat-ikon.html agar desain identik |

**Log bug:**
| Tanggal | Tahap | Gejala | Penyebab | Solusi |
|---|---|---|---|---|
| 2026-12-20 | 9 | Halaman reload sendiri saat pertama dibuka (SW claim) | controllerchange terpicu juga untuk kontrol pertama, bukan hanya pergantian versi | Flag `pernahKontrol` di main.js: reload hanya bila sebelumnya sudah ada controller |
| 2026-12-20 | 9 | Uji Tahap 0/1 gagal setelah tahap lanjut | Uji masih mengharapkan placeholder "Segera hadir" yang memang sudah digantikan layar sungguhan | Uji diperbarui mengikuti kontrak tahap terbaru (perubahan uji, bukan aplikasi) |
| 2026-12-20 | Fitur baru | Upload struk kedua gagal dengan error generik ("Terjadi masalah...") | `promptStruk` dideklarasikan `const` lalu di-`+=` saat ada pemetaan -> TypeError "Assignment to constant variable" | Deklarasi diubah ke `let` di ai.js; terdeteksi karena uji regresi Tahap 8 |
