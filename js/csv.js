/* csv.js - Ekspor CSV, backup JSON, validasi pulihkan */

import { kodeKategoriValid } from './kategori.js';
import { hariIni } from './format.js';

// ---------- Ekspor CSV ----------
// Kolom: tanggal,kategori,catatan,nominal. BOM UTF-8, pemisah koma, catatan di-escape.
export function buatCSV(daftar) {
  const baris = ['tanggal,kategori,catatan,nominal'];
  for (const t of daftar) {
    baris.push([
      t.tanggal || '',
      t.kategori || '',
      escapeCSV(t.catatan || ''),
      String(Math.round(Number(t.nominal) || 0))
    ].join(','));
  }
  // BOM UTF-8 agar terbaca benar oleh Excel/LibreOffice
  return '\uFEFF' + baris.join('\r\n') + '\r\n';
}

function escapeCSV(teks) {
  if (/["\n,]/.test(teks)) {
    return '"' + teks.replace(/"/g, '""') + '"';
  }
  return teks;
}

export function namaFileCSV() {
  return `catat-keluarga-${hariIni()}.csv`;
}

// ---------- Backup JSON ----------
// Pengaturan ikut disimpan TANPA apiKey (keamanan).
export function buatBackup(semuaData) {
  const { transaksi, pengaturan, pemetaan } = semuaData;
  const { apiKey, ...pengaturanAman } = pengaturan;
  return {
    aplikasi: 'catat-keluarga',
    versiBackup: 1,
    tanggalBackup: new Date().toISOString(),
    transaksi,
    pengaturan: pengaturanAman,
    pemetaan
  };
}

// ---------- Validasi file pulihkan ----------
// Mengembalikan {ok, data, pesan} — data sudah dibersihkan bila ok.
export function validasiBackup(objek) {
  if (objek === null || typeof objek !== 'object' || Array.isArray(objek)) {
    return { ok: false, pesan: 'File bukan backup Catat Keluarga yang valid.' };
  }
  if (objek.aplikasi !== 'catat-keluarga') {
    return { ok: false, pesan: 'File ini bukan backup dari aplikasi Catat Keluarga.' };
  }
  if (!Array.isArray(objek.transaksi)) {
    return { ok: false, pesan: 'Struktur backup tidak memiliki daftar transaksi.' };
  }

  const transaksi = [];
  for (const t of objek.transaksi) {
    if (!t || typeof t !== 'object') continue;
    const nominal = Number(t.nominal);
    if (!isFinite(nominal) || nominal <= 0) continue;
    if (!kodeKategoriValid(t.kategori)) continue;
    if (typeof t.tanggal !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.tanggal)) continue;
    transaksi.push({
      id: typeof t.id === 'string' && t.id ? t.id : null, // null diberi id baru saat pulihkan
      nominal: Math.round(nominal),
      kategori: t.kategori,
      catatan: typeof t.catatan === 'string' ? t.catatan : '',
      tanggal: t.tanggal
    });
  }

  const pengaturan = (objek.pengaturan && typeof objek.pengaturan === 'object')
    ? objek.pengaturan : {};
  const pemetaan = (objek.pemetaan && typeof objek.pemetaan === 'object' && !Array.isArray(objek.pemetaan))
    ? objek.pemetaan : {};

  return {
    ok: true,
    data: { transaksi, pengaturan, pemetaan },
    pesan: ''
  };
}
