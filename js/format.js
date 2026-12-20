/* format.js - format Rupiah dan tanggal (Bahasa Indonesia) */

const pemformatRupiah = new Intl.NumberFormat('id-ID');

export function formatRupiah(angka) {
  if (typeof angka !== 'number' || !isFinite(angka)) return 'Rp 0';
  return 'Rp ' + pemformatRupiah.format(Math.round(angka));
}

// Ubah teks menjadi number: "Rp 25.000", "25000", "25 rb" -> dipakai di beberapa layar.
export function parseRupiah(teks) {
  if (teks === null || teks === undefined) return 0;
  const bersih = String(teks).replace(/[^\d]/g, '');
  if (!bersih) return 0;
  return parseInt(bersih, 10) || 0;
}

const NAMA_BULAN_SINGKAT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];
const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

// "2026-12-20" -> "20 Des 2026"
export function formatTanggal(tanggal) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal || '')) return tanggal || '';
  const tahun = parseInt(tanggal.slice(0, 4), 10);
  const bulan = parseInt(tanggal.slice(5, 7), 10);
  const hari = parseInt(tanggal.slice(8, 10), 10);
  if (bulan < 1 || bulan > 12) return tanggal;
  return `${hari} ${NAMA_BULAN_SINGKAT[bulan - 1]} ${tahun}`;
}

// "2026-12" -> "Desember 2026"
export function namaBulan(bulan) {
  if (!/^\d{4}-\d{2}$/.test(bulan || '')) return bulan || '';
  const tahun = parseInt(bulan.slice(0, 4), 10);
  const nomor = parseInt(bulan.slice(5, 7), 10);
  if (nomor < 1 || nomor > 12) return bulan;
  return `${NAMA_BULAN[nomor - 1]} ${tahun}`;
}

// Tanggal hari ini dalam zona waktu lokal, format yyyy-MM-dd.
export function hariIni() {
  const d = new Date();
  const bulan = String(d.getMonth() + 1).padStart(2, '0');
  const hari = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${bulan}-${hari}`;
}
