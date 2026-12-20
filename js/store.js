/* store.js - baca/tulis localStorage (JSON), aman terhadap data rusak */

const KUNCI_TRANSAKSI = 'ck_transaksi';
const KUNCI_PENGATURAN = 'ck_pengaturan';
const KUNCI_PEMETAAN = 'ck_pemetaan';

// Konstanta tunggal untuk nama model default (bisa diubah pengguna di Pengaturan).
export const NAMA_MODEL_DEFAULT = 'gemini-2.5-flash';

const PENGATURAN_DEFAULT = {
  pemasukanBulanan: 0,
  apiKey: '',
  namaModel: NAMA_MODEL_DEFAULT,
  provider: 'gemini'
};

function bacaJSON(kunci, nilaiDefault) {
  try {
    const teks = localStorage.getItem(kunci);
    if (teks === null) return nilaiDefault;
    const hasil = JSON.parse(teks);
    if (hasil === null || hasil === undefined) return nilaiDefault;
    return hasil;
  } catch (e) {
    // Data rusak: kembali ke default, jangan crash.
    return nilaiDefault;
  }
}

function tulisJSON(kunci, nilai) {
  try {
    localStorage.setItem(kunci, JSON.stringify(nilai));
    return true;
  } catch (e) {
    return false;
  }
}

// ---------- Transaksi ----------
export function getTransaksi() {
  const data = bacaJSON(KUNCI_TRANSAKSI, []);
  if (!Array.isArray(data)) return [];
  // Buang entri tidak valid supaya layar lain tidak crash.
  return data.filter((t) => t && typeof t === 'object' && typeof t.id === 'string');
}

export function getTransaksiPerBulan(bulan) {
  // bulan: "yyyy-MM"
  return getTransaksi().filter((t) =>
    typeof t.tanggal === 'string' && t.tanggal.startsWith(bulan)
  );
}

export function tambahTransaksi(t) {
  const daftar = getTransaksi();
  const baru = normalisasiTransaksi(t);
  if (!baru) return null;
  daftar.push(baru);
  tulisJSON(KUNCI_TRANSAKSI, daftar);
  return baru;
}

export function ubahTransaksi(id, perubahan) {
  const daftar = getTransaksi();
  const indeks = daftar.findIndex((t) => t.id === id);
  if (indeks === -1) return null;
  daftar[indeks] = normalisasiTransaksi({ ...daftar[indeks], ...perubahan }, daftar[indeks].id);
  tulisJSON(KUNCI_TRANSAKSI, daftar);
  return daftar[indeks];
}

export function hapusTransaksi(id) {
  const daftar = getTransaksi();
  const sisa = daftar.filter((t) => t.id !== id);
  if (sisa.length === daftar.length) return false;
  tulisJSON(KUNCI_TRANSAKSI, sisa);
  return true;
}

// Kembalikan transaksi yang sudah dihapus dengan id aslinya (untuk Undo Riwayat).
export function pulihkanTransaksi(transaksi) {
  const daftar = getTransaksi();
  if (daftar.some((t) => t.id === transaksi.id)) return false;
  const normal = normalisasiTransaksi(transaksi, transaksi.id);
  if (!normal) return false;
  daftar.push(normal);
  tulisJSON(KUNCI_TRANSAKSI, daftar);
  return true;
}

function normalisasiTransaksi(t, idTetap) {
  if (!t || typeof t !== 'object') return null;
  const nominal = Number(t.nominal);
  if (!isFinite(nominal) || nominal <= 0) return null;
  return {
    id: idTetap || (typeof t.id === 'string' ? t.id : buatId()),
    nominal: Math.round(nominal),
    kategori: t.kategori,
    catatan: typeof t.catatan === 'string' ? t.catatan : '',
    tanggal: typeof t.tanggal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.tanggal)
      ? t.tanggal
      : hariIniLokal()
  };
}

function hariIniLokal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------- Pengaturan ----------
export function getPengaturan() {
  const data = bacaJSON(KUNCI_PENGATURAN, {});
  return { ...PENGATURAN_DEFAULT, ...data };
}

export function simpanPengaturan(p) {
  const sekarang = getPengaturan();
  const baru = { ...sekarang, ...p };
  tulisJSON(KUNCI_PENGATURAN, baru);
  return baru;
}

// Timpa seluruh daftar transaksi (untuk Pulihkan dari backup JSON).
export function tulisTransaksiPenuh(daftar) {
  const bersih = [];
  for (const t of Array.isArray(daftar) ? daftar : []) {
    const normal = normalisasiTransaksi(t, typeof t?.id === 'string' && t.id ? t.id : undefined);
    if (normal) bersih.push(normal);
  }
  tulisJSON(KUNCI_TRANSAKSI, bersih);
  return bersih;
}

// ---------- Pemetaan (mulai Tahap 8) ----------
const MAKS_PEMETAAN = 200;
// Kata umum yang tidak berguna sebagai kata kunci pemetaan.
const KATA_UMUM = [
  'beli', 'bayar', 'untuk', 'dan', 'dari', 'uang', 'transfer', 'lunasi',
  'belanja', 'buat', 'sama', 'ke', 'di', 'anak', 'saya', 'kami', 'hari', 'ini'
];

export function getPemetaan() {
  const data = bacaJSON(KUNCI_PEMETAAN, {});
  if (typeof data !== 'object' || Array.isArray(data) || data === null) return {};
  return data;
}

export function simpanPemetaan(peta) {
  tulisJSON(KUNCI_PEMETAAN, peta);
}

// Ambil kata kunci dari catatan: huruf kecil, buang angka/simbol dan kata umum.
// Contoh: "Beli bakso 2 porsi" -> "bakso". Kosong jika tidak ada kata yang cocok.
export function ekstrakKataKunci(catatan) {
  const kata = String(catatan || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((k) => k.length >= 3 && !KATA_UMUM.includes(k));
  return kata[0] || '';
}

// Catat pemetaan kata kunci -> kategori (dipakai saat pengguna mengoreksi
// kategori hasil AI). Maksimal 200 pemetaan; yang paling lama tidak diperbarui
// dibuang lebih dulu.
export function catatPemetaan(kataKunci, kategori) {
  const kunci = String(kataKunci || '').trim().toLowerCase();
  if (!kunci || !kategori) return false;
  const peta = getPemetaan();
  peta[kunci] = { kategori, diperbarui: Date.now() };
  const entri = Object.entries(peta)
    .sort((a, b) => (a[1].diperbarui || 0) - (b[1].diperbarui || 0));
  while (entri.length > MAKS_PEMETAAN) {
    const [terlama] = entri.shift();
    delete peta[terlama];
  }
  simpanPemetaan(peta);
  return true;
}

// Hapus satu pemetaan berdasar kata kunci.
export function hapusPemetaan(kataKunci) {
  const peta = getPemetaan();
  if (!(kataKunci in peta)) return false;
  delete peta[kataKunci];
  simpanPemetaan(peta);
  return true;
}

// Hapus seluruh pemetaan.
export function hapusSemuaPemetaan() {
  simpanPemetaan({});
}

// Teks pemetaan untuk prompt AI: maksimal 10 pemetaan terbaru,
// format singkat "katakunci=KATEGORI". Kosong jika belum ada.
export function teksPemetaan() {
  const entri = Object.entries(getPemetaan())
    .sort((a, b) => (b[1].diperbarui || 0) - (a[1].diperbarui || 0))
    .slice(0, 10);
  if (entri.length === 0) return '';
  return entri.map(([kunci, v]) => `${kunci}=${v.kategori}`).join(', ');
}

// ---------- Lain-lain ----------
export function buatId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Untuk Backup/Pulihkan (Tahap 5).
export function getSemuaData() {
  return {
    transaksi: getTransaksi(),
    pengaturan: getPengaturan(),
    pemetaan: getPemetaan()
  };
}
