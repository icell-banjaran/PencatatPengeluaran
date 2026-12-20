/* kategori.js - 6 kategori tetap (kode enum jangan diubah) */

export const KATEGORI = [
  {
    kode: 'KEBUTUHAN_POKOK',
    nama: 'Kebutuhan Pokok',
    ikon: '🍚',
    warna: '#0f766e'
  },
  {
    kode: 'RUMAH_KEWAJIBAN',
    nama: 'Rumah & Kewajiban Tetap',
    ikon: '🏠',
    warna: '#7c3aed'
  },
  {
    kode: 'ANAK_PENDIDIKAN',
    nama: 'Anak & Pendidikan',
    ikon: '🎒',
    warna: '#ea580c'
  },
  {
    kode: 'KESEHATAN',
    nama: 'Kesehatan',
    ikon: '💊',
    warna: '#dc2626'
  },
  {
    kode: 'GAYA_HIDUP',
    nama: 'Gaya Hidup & Sosial',
    ikon: '🎉',
    warna: '#db2777'
  },
  {
    kode: 'TABUNGAN_INVESTASI',
    nama: 'Tabungan & Investasi',
    ikon: '💰',
    warna: '#2563eb'
  }
];

// Kategori yang dihitung sebagai pengeluaran "wajib" (acuan rasio <= 60%).
export const KATEGORI_WAJIB = [
  'KEBUTUHAN_POKOK',
  'RUMAH_KEWAJIBAN',
  'ANAK_PENDIDIKAN',
  'KESEHATAN'
];

export function dapatkanKategori(kode) {
  return KATEGORI.find((k) => k.kode === kode) || null;
}

export function kodeKategoriValid(kode) {
  return KATEGORI.some((k) => k.kode === kode);
}
