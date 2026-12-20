/* screens/ringkasan.js - Layar Ringkasan: total, bar per kategori, rasio vs pemasukan */

import { KATEGORI, KATEGORI_WAJIB } from '../kategori.js';
import { formatRupiah, namaBulan } from '../format.js';
import { getTransaksi, getPengaturan } from '../store.js';

let bulanAktif = null;

// ---------- Fungsi murni (mudah dites) ----------

// Total per kategori, diurutkan dari terbesar: [{kode, nama, ikon, warna, nominal}]
export function hitungPerKategori(daftar) {
  const total = new Map();
  for (const t of daftar) {
    if (!kodeValid(t.kategori)) continue;
    total.set(t.kategori, (total.get(t.kategori) || 0) + t.nominal);
  }
  return KATEGORI
    .map((k) => ({ ...k, nominal: total.get(k.kode) || 0 }))
    .filter((k) => k.nominal > 0)
    .sort((a, b) => b.nominal - a.nominal);
}

function kodeValid(kode) {
  return KATEGORI.some((k) => k.kode === kode);
}

// Rasio wajib/gaya hidup/tabungan terhadap pemasukan (atau terhadap total bila pemasukan 0).
// Hasil: { total, pemasukan, pakaiPemasukan, wajib: {nominal, persen, status}, gayaHidup: {...}, tabungan: {...}, peringatanGayaHidup }
export function hitungRasio(daftar, pemasukan) {
  const jumlah = (kodeDaftar) =>
    daftar.filter((t) => kodeDaftar.includes(t.kategori) && kodeValid(t.kategori))
      .reduce((s, t) => s + t.nominal, 0);
  const jumlahSatu = (kode) =>
    daftar.filter((t) => t.kategori === kode && kodeValid(t.kategori))
      .reduce((s, t) => s + t.nominal, 0);

  const total = daftar.filter((t) => kodeValid(t.kategori))
    .reduce((s, t) => s + t.nominal, 0);
  const wajib = jumlah(KATEGORI_WAJIB);
  const gaya = jumlahSatu('GAYA_HIDUP');
  const tabungan = jumlahSatu('TABUNGAN_INVESTASI');
  const pakaiPemasukan = Number(pemasukan) > 0;

  function buatBlok(nominal, acuanTeks, ok) {
    const dasar = pakaiPemasukan ? pemasukan : total;
    const persen = dasar > 0 ? Math.round((nominal / dasar) * 1000) / 10 : 0;
    return {
      nominal,
      persen,
      acuanTeks,
      status: pakaiPemasukan ? (ok(persen) ? 'baik' : 'buruk') : 'netral'
    };
  }

  const hasil = {
    total,
    pemasukan: Number(pemasukan) || 0,
    pakaiPemasukan,
    wajib: buatBlok(wajib, 'acuan <= 60%', (p) => p <= 60),
    gayaHidup: buatBlok(gaya, 'acuan <= 20%', (p) => p <= 20),
    tabungan: buatBlok(tabungan, 'acuan >= 20%', (p) => p >= 20),
    peringatanGayaHidup: pakaiPemasukan && pemasukan > 0 && (gaya / pemasukan) * 100 > 20
  };
  return hasil;
}

// ---------- Render ----------

export function render(wadah) {
  if (!bulanAktif) {
    const d = new Date();
    bulanAktif = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  wadah.innerHTML = `
    <div class="pemilih-bulan">
      <button type="button" id="ringkasan-sebelum" class="tombol-bulan" aria-label="Bulan sebelumnya">‹</button>
      <span id="ringkasan-label-bulan" class="label-bulan"></span>
      <button type="button" id="ringkasan-berikut" class="tombol-bulan" aria-label="Bulan berikutnya">›</button>
    </div>
    <div id="isi-ringkasan"></div>
  `;

  wadah.querySelector('#ringkasan-sebelum').addEventListener('click', () => geserBulan(wadah, -1));
  wadah.querySelector('#ringkasan-berikut').addEventListener('click', () => geserBulan(wadah, 1));

  renderIsi(wadah);
}

function geserBulan(wadah, arah) {
  const tahun = parseInt(bulanAktif.slice(0, 4), 10);
  const bulan = parseInt(bulanAktif.slice(5, 7), 10) - 1 + arah;
  const tanggal = new Date(tahun, bulan, 1);
  bulanAktif = `${tanggal.getFullYear()}-${String(tanggal.getMonth() + 1).padStart(2, '0')}`;
  renderIsi(wadah);
}

function renderIsi(wadah) {
  const wadahIsi = wadah.querySelector('#isi-ringkasan');
  wadah.querySelector('#ringkasan-label-bulan').textContent = namaBulan(bulanAktif);

  const daftar = getTransaksi().filter((t) => t.tanggal.startsWith(bulanAktif));
  const pengaturan = getPengaturan();

  // State kosong
  if (daftar.length === 0) {
    wadahIsi.innerHTML = `
      <div class="state-kosong">
        <p class="state-kosong-ikon">📊</p>
        <p>Belum ada data di bulan ini.</p>
        <p class="state-kosong-sub">Catat pengeluaran pertama Anda di tab Catat.</p>
        <button type="button" id="ringkasan-ke-catat" class="tombol-kedua">Catat sekarang</button>
      </div>
    `;
    wadahIsi.querySelector('#ringkasan-ke-catat').addEventListener('click', () => {
      document.querySelector('.nav-tombol[data-tab="catat"]').click();
    });
    return;
  }

  const total = daftar.reduce((s, t) => s + t.nominal, 0);
  const perKategori = hitungPerKategori(daftar);
  const rasio = hitungRasio(daftar, pengaturan.pemasukanBulanan);

  const barHTML = perKategori.map((k) => {
    const persen = total > 0 ? Math.round((k.nominal / total) * 1000) / 10 : 0;
    const lebar = total > 0 ? Math.max(2, Math.round((k.nominal / total) * 100)) : 0;
    return `
      <div class="bar-item">
        <div class="bar-label">
          <span class="bar-ikon" aria-hidden="true">${k.ikon}</span>
          <span class="bar-nama">${k.nama}</span>
          <span class="bar-angka">${formatRupiah(k.nominal)} · ${tampilPersen(persen)}</span>
        </div>
        <div class="bar-rel">
          <div class="bar-fill" style="width: ${lebar}%; background-color: ${k.warna}"></div>
        </div>
      </div>
    `;
  }).join('');

  const pemasukanHTML = `
    ${rasio.pakaiPemasukan ? '' : `
      <p class="rasio-tanpa-pemasukan">
        Pemasukan bulanan belum diisi. Isi di tab Pengaturan untuk melihat rasio dengan acuan.
        Sementara ini persentase dihitung terhadap total pengeluaran, tanpa indikator warna.
      </p>
    `}
    ${blokRasio(rasio)}
  `;

  wadahIsi.innerHTML = `
    <div class="total-bulan">
      <span class="total-label">Total pengeluaran</span>
      <span class="total-nilai">${formatRupiah(total)}</span>
    </div>
    <section class="blok">
      <h2>Pengeluaran per kategori</h2>
      ${barHTML}
    </section>
    <section class="blok">
      <h2>Rasio terhadap pemasukan</h2>
      ${pemasukanHTML}
    </section>
  `;

  const tombolCatat = wadahIsi.querySelector('#ringkasan-ke-catat');
  if (tombolCatat) {
    tombolCatat.addEventListener('click', () => {
      document.querySelector('.nav-tombol[data-tab="catat"]').click();
    });
  }
}

function tampilPersen(persen) {
  return `${String(persen).replace('.', ',')}%`;
}

function blokBlok(label, blok) {
  const kelas = blok.status === 'baik' ? 'rasio-baik' : blok.status === 'buruk' ? 'rasio-buruk' : 'rasio-netral';
  return `
    <div class="rasio-item ${kelas}">
      <div class="rasio-baris">
        <span class="rasio-nama">${label}</span>
        <span class="rasio-angka">${formatRupiah(blok.nominal)} · ${tampilPersen(blok.persen)}</span>
      </div>
      <p class="rasio-acuan">${blok.acuanTeks}</p>
    </div>
  `;
}

function blokRasio(rasio) {
  let html = '';
  html += blokBlok('Wajib (pokok, rumah, anak, kesehatan)', rasio.wajib);
  html += blokBlok('Gaya Hidup & Sosial', rasio.gayaHidup);
  html += blokBlok('Tabungan & Investasi', rasio.tabungan);
  if (rasio.peringatanGayaHidup) {
    html += `<p class="peringatan">⚠️ Gaya Hidup melebihi 20% dari pemasukan. Pertimbangkan dikurangi bulan ini.</p>`;
  }
  return html;
}
