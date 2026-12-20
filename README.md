# Catat Keluarga — Aplikasi Web / PWA

Aplikasi pencatat pengeluaran keluarga: offline-first, tanpa login, tanpa framework,
bisa diinstall seperti aplikasi (PWA), dengan fitur AI Gemini (teks & foto struk).

**Versi cache terakhir: `ck-v10` (sw.js)**

## Status tahap (semua LOLOS)

| Tahap | Isi | Hasil uji otomatis |
|---|---|---|
| 0 | Kerangka PWA (manifest, SW, ikon, install) | 27 lulus, 0 gagal |
| 1 | Fondasi (store, kategori, format, 4 tab) | 29 lulus, 0 gagal |
| 2 | Catat manual | 23 lulus, 0 gagal |
| 3 | Riwayat (edit, hapus + undo) | 27 lulus, 0 gagal |
| 4 | Ringkasan (total, bar, rasio, peringatan) | 28 lulus, 0 gagal |
| 5 | Pengaturan + CSV + backup/pulihkan | 36 lulus, 0 gagal |
| 6 | AI teks + layar konfirmasi + error | 41 lulus, 0 gagal |
| 7 | AI foto struk (kompres, pratinjau) | 25 lulus, 0 gagal |
| 8 | AI belajar dari koreksi (pemetaan) | 32 lulus, 0 gagal |
| 9 | Poles dan tes akhir | 20 lulus, 0 gagal |

Semua uji dijalankan dengan Playwright (Chromium 360x640, server lokal) melalui
skrip `scripts/uji_tahap0.py` sampai `scripts/uji_tahap9.py`. Console bersih di
semua tahap. Lihat `PANDUAN_PROYEK.md` (bagian 7 & 11 sudah diperbarui) untuk
status resmi dan log keputusan/bug.

## Struktur file (`catat-keluarga/`)

```
index.html            kerangka halaman + 4 tab
manifest.webmanifest  nama, warna, ikon, standalone
sw.js                 service worker (cache-first, versi ck-v10)
css/app.css           mobile-first, tema terang/gelap, safe-area
js/main.js            navigasi, registrasi SW, banner versi baru, tombol install
js/store.js           localStorage (ck_transaksi, ck_pengaturan, ck_pemetaan)
js/kategori.js        6 kategori tetap
js/format.js          Rupiah & tanggal Indonesia
js/ai.js              panggil Gemini REST, parsing JSON aman, layar konfirmasi
js/csv.js             ekspor CSV, backup JSON, validasi pulihkan
js/screens/           catat.js, ringkasan.js, riwayat.js, pengaturan.js
icons/                icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png
buat-ikon.html        halaman penghasil ikon PNG (canvas + unduh)
```

## Cara menjalankan & publikasi

1. **Uji lokal**: jalankan server statis di folder `catat-keluarga/`, misal
   `python -m http.server 8000`, lalu buka `http://localhost:8000`
   (install PWA hanya muncul di HTTPS atau localhost).
2. **Ikon**: buka `buat-ikon.html`, klik tiga tombol unduh, simpan sebagai
   `icons/icon-192.png`, `icons/icon-512.png`, `icons/icon-maskable-512.png`
   (sudah tersedia di repo ini).
3. **GitHub Pages**: buat repo, unggah isi `catat-keluarga/` ke branch utama,
   aktifkan Settings > Pages > Deploy from branch. URL HTTPS otomatis tersedia.
4. **Cek Installable**: Chrome DevTools > tab Lighthouse > centang
   "Progressive Web App" > Analyze page load > harapkan "Installable" hijau.

## Isi data uji 500+ transaksi (script untuk Console DevTools)

```js
(async () => {
  const m = await import('./js/store.js');
  const kategori = ['KEBUTUHAN_POKOK','RUMAH_KEWAJIBAN','ANAK_PENDIDIKAN',
                    'KESEHATAN','GAYA_HIDUP','TABUNGAN_INVESTASI'];
  const daftar = [];
  for (let i = 0; i < 600; i++) {
    const bulan = i % 2 === 0 ? '2026-12' : '2026-11';
    const hari = String((i % 28) + 1).padStart(2, '0');
    daftar.push({
      id: 'uji' + i,
      nominal: 10000 + (i % 50) * 1500,
      kategori: kategori[i % 6],
      catatan: 'Transaksi uji nomor ' + i,
      tanggal: bulan + '-' + hari
    });
  }
  m.tulisTransaksiPenuh(daftar);
  console.log('600 transaksi uji dimuat. Pindah tab untuk melihat performa.');
})();
```

Hasil uji di Chromium: render Riwayat 300 transaksi = 6 ms, Ringkasan = 2 ms,
hapus + undo lancar, catat manual tetap cepat.

## Checklist tes manual di HP (belum bisa diverifikasi di sini)

- [ ] Install ke layar utama berhasil (Android Chrome dan/atau iOS Safari).
- [ ] App terbuka dan input manual jalan dalam mode pesawat.
- [ ] Setelah update file (naikkan versi di sw.js), banner "Versi baru tersedia.
      Muat ulang" muncul dan cache lama terhapus.
- [ ] Tombol "Install aplikasi" muncul di Pengaturan saat diakses via HTTPS.
- [ ] Data bertahan setelah app ditutup dan dibuka lagi.
- [ ] Ringkasan cocok dengan hitungan manual dari 5-10 data uji.
- [ ] Ekspor CSV terbuka rapi di Excel/Google Sheets.
- [ ] Backup JSON bisa dipulihkan di perangkat lain.
- [ ] AI teks: 10 kalimat contoh, termasuk singkatan rb/jt/k.
- [ ] AI struk: 5 struk berbeda (minimarket, restoran, SPBU, apotek, tulis tangan)
      terbaca dengan total benar.
- [ ] Koreksi kategori "indomaret" sekali -> input berikutnya langsung benar.
- [ ] API key salah/kosong: pesan jelas, app tidak crash.
- [ ] Tampilan rapi di layar 360 px dan di desktop.

## Keamanan dan privasi

- API key hanya di localStorage perangkat ini; tidak masuk kode maupun backup.
- Foto struk & teks dikirim ke server Google (generativelanguage.googleapis.com);
  info ini tampil di Pengaturan.
- Foto tidak disimpan di perangkat. Tidak ada akun, tidak ada cloud sync.
