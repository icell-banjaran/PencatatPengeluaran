/* ai.js - Panggilan Gemini REST, parsing JSON aman, layar konfirmasi */

import { KATEGORI, kodeKategoriValid } from './kategori.js';
import { formatRupiah } from './format.js';
import { getPengaturan, tambahTransaksi, buatId, catatPemetaan, ekstrakKataKunci } from './store.js';

const URL_API = 'https://generativelanguage.googleapis.com/v1beta/models';

// ---------- Instruksi sistem (wajib sesuai bagian 6) ----------
function instruksiSistem() {
  return [
    'Kamu adalah asisten pencatat pengeluaran keluarga dari Indonesia.',
    'Pilih HANYA dari 6 kode kategori berikut: ' +
      KATEGORI.map((k) => k.kode).join(', ') + '.',
    'Aturan singkatan rupiah: rb/ribu = x1.000, jt/juta = x1.000.000, k = x1.000.',
    'Balas HANYA JSON valid, tanpa markdown dan tanpa penjelasan.',
    'Format balasan:',
    '{"transaksi":[{"nominal":25000,"kategori":"KEBUTUHAN_POKOK","catatan":"bakso","tanggal":null}]}',
    'tanggal berformat yyyy-MM-dd atau null (null = hari ini).',
    'Satu item untuk setiap pengeluaran yang disebut. Nominal angka bulat rupiah.',
    'Catatan: kata kunci singkat saja (nama barang/jasa).'
  ].join('\n');
}

// ---------- Panggilan API ----------
async function panggilGemini(parts, pemetaanTeks) {
  const pengaturan = getPengaturan();
  if (!pengaturan.apiKey) {
    throw new Error('API_KEY_KOSONG');
  }

  let prompt = instruksiSistem();
  if (pemetaanTeks) {
    prompt += '\n\nPemetaan dari pengguna (prioritaskan ini bila cocok):\n' + pemetaanTeks;
  }

  const url = `${URL_API}/${encodeURIComponent(pengaturan.namaModel)}:generateContent?key=${encodeURIComponent(pengaturan.apiKey)}`;

  let respons;
  try {
    respons = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: prompt }] },
        contents: [{ role: 'user', parts }]
      })
    });
  } catch (e) {
    throw new Error('TANPA_INTERNET');
  }

  if (!respons.ok) {
    if (respons.status === 400 || respons.status === 403) {
      throw new Error('API_KEY_SALAH');
    }
    if (respons.status === 429) {
      throw new Error('KUOTA_HABIS');
    }
    throw new Error('HTTP_' + respons.status);
  }

  const data = await respons.json();
  const teks = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof teks !== 'string') {
    throw new Error('JSON_TIDAK_VALID');
  }
  return teks;
}

// ---------- Analisis teks ----------
export async function analisaTeks(teks, pemetaanTeks) {
  const balasan = await panggilGemini([{ text: teks }], pemetaanTeks);
  return parseResponAI(balasan);
}

// ---------- Analisis struk (Tahap 7) ----------
export async function analisaStruk(base64TanpaAwalan, pecahPerItem, pemetaanTeks) {
  const instruksiTambahan = pecahPerItem
    ? 'Pecah struk menjadi satu transaksi per item barang.'
    : 'Ambil TOTAL BAYAR (bukan subtotal) sebagai satu transaksi. Jangan pecah per item.';
  const promptStruk =
    instruksiSistem() +
    '\n\nGambar ini adalah foto struk belanja. ' + instruksiTambahan +
    '\nAmbil tanggal struk (yyyy-MM-dd) untuk field tanggal; bila tanggal tidak terbaca, isi null.' +
    '\nGunakan nama toko sebagai catatan.';
  const balasan = await panggilGemini([
    { text: promptStruk },
    { inline_data: { mime_type: 'image/jpeg', data: base64TanpaAwalan } }
  ], pemetaanTeks);
  return parseResponAI(balasan);
}

// Kompres gambar: sisi terpanjang maks 1280 px, JPEG kualitas 0.8, base64
// tanpa awalan data URL. Foto tidak disimpan di perangkat.
export function kompresGambar(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      reject(new Error('GAMBAR_GAGAL'));
      return;
    }
    const pembaca = new FileReader();
    pembaca.onerror = () => reject(new Error('GAMBAR_GAGAL'));
    pembaca.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('GAMBAR_GAGAL'));
      img.onload = () => {
        try {
          const maksSisi = 1280;
          let lebar = img.naturalWidth || img.width;
          let tinggi = img.naturalHeight || img.height;
          if (!lebar || !tinggi) {
            reject(new Error('GAMBAR_GAGAL'));
            return;
          }
          // Orientasi EXIF: browser modern menerapkan orientasi EXIF saat
          // menggambar <img> ke canvas (image-orientation: from-image).
          const rasio = Math.min(1, maksSisi / Math.max(lebar, tinggi));
          lebar = Math.max(1, Math.round(lebar * rasio));
          tinggi = Math.max(1, Math.round(tinggi * rasio));

          const kanvas = document.createElement('canvas');
          kanvas.width = lebar;
          kanvas.height = tinggi;
          const ctx = kanvas.getContext('2d');
          ctx.drawImage(img, 0, 0, lebar, tinggi);

          const dataURL = kanvas.toDataURL('image/jpeg', 0.8);
          const base64 = dataURL.replace(/^data:image\/jpeg;base64,/, '');
          resolve({ base64, dataURL, lebar, tinggi });
        } catch (e) {
          reject(new Error('GAMBAR_GAGAL'));
        }
      };
      img.src = String(pembaca.result);
    };
    pembaca.readAsDataURL(file);
  });
}

// ---------- Parsing JSON aman ----------
// Buang pagar ```json bila ada, try/catch, validasi tiap item.
export function parseResponAI(teks) {
  let bersih = String(teks).trim();
  bersih = bersih.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

  let data;
  try {
    data = JSON.parse(bersih);
  } catch (e) {
    const err = new Error('JSON_TIDAK_VALID');
    err.kode = 'JSON_TIDAK_VALID';
    throw err;
  }

  const daftar = Array.isArray(data?.transaksi) ? data.transaksi : [];
  const hasil = [];
  for (const item of daftar) {
    if (!item || typeof item !== 'object') continue;
    const nominal = Number(item.nominal);
    if (!isFinite(nominal) || nominal <= 0) continue;           // tolak item
    if (!kodeKategoriValid(item.kategori)) continue;            // kategori salah -> tolak
    let tanggal = null;
    if (typeof item.tanggal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.tanggal)) {
      tanggal = item.tanggal;
    }
    hasil.push({
      nominal: Math.round(nominal),
      kategori: item.kategori,
      catatan: typeof item.catatan === 'string' ? item.catatan : '',
      tanggal
    });
  }
  return hasil; // bisa kosong -> penelepon menampilkan error hasil kosong
}

// ---------- Pesan error ramah ----------
export function pesanError(kode) {
  switch (kode) {
    case 'API_KEY_KOSONG':
      return 'API key belum diisi. Buka tab Pengaturan, tempel API key Gemini Anda, lalu coba lagi. Input manual di atas tetap bisa dipakai.';
    case 'API_KEY_SALAH':
      return 'API key salah atau tidak berlaku (HTTP 400/403). Periksa kembali API key di Pengaturan. Input manual tetap bisa dipakai.';
    case 'KUOTA_HABIS':
      return 'Kuota API habis (HTTP 429). Coba lagi nanti atau periksa kuota di Google AI Studio. Input manual tetap bisa dipakai.';
    case 'TANPA_INTERNET':
      return 'Tidak ada koneksi internet. Fitur AI butuh internet; input manual tetap bisa dipakai.';
    case 'JSON_TIDAK_VALID':
      return 'Balasan AI tidak dapat dibaca (JSON tidak valid). Coba lagi, atau tulis transaksi secara manual.';
    case 'HASIL_KOSONG':
      return 'AI tidak menemukan transaksi pada input itu. Ubah kalimat atau tulis secara manual.';
    case 'GAMBAR_GAGAL':
      return 'Gambar gagal dibaca. Coba foto ulang struk atau pilih file lain. Input manual tetap bisa dipakai.';
    case 'STRUK_TIDAK_TERBACA':
      return 'Struk tidak terbaca oleh AI. Pastikan foto jelas dan cahaya cukup. Input manual tetap bisa dipakai.';
    default:
      return 'Terjadi masalah saat memanggil AI. Coba lagi nanti. Input manual tetap bisa dipakai.';
  }
}

// ---------- Layar konfirmasi ----------
// Menampilkan hasil AI; tiap baris bisa diedit (nominal, kategori, catatan, tanggal)
// atau dihapus. Tidak ada penyimpanan otomatis — hanya lewat "Simpan semua".
export function tampilkanKonfirmasi(wadah, hasil, pratinjauFoto, selesai) {
  let baris = hasil.map((t, i) => ({
    id: buatId(),
    nominal: t.nominal,
    kategori: t.kategori,
    kategoriAsli: t.kategori, // kategori awal dari AI (untuk pembelajaran koreksi)
    catatan: t.catatan || '',
    tanggal: t.tanggal
  }));

  wadah.innerHTML = `
    <div class="konfirmasi-ai" id="konfirmasi-ai">
      <h3>Konfirmasi hasil AI</h3>
      ${pratinjauFoto ? `<img src="${pratinjauFoto}" alt="Pratinjau struk" class="pratinjau-struk">` : ''}
      <p class="bantuan">Periksa, ubah, atau hapus baris di bawah. Tidak ada yang tersimpan sebelum Anda menekan "Simpan semua".</p>
      <div id="daftar-konfirmasi"></div>
      <button type="button" id="konfirmasi-simpan" class="tombol-utama">Simpan semua</button>
      <button type="button" id="konfirmasi-batal" class="tombol-kedua">Batal</button>
    </div>
  `;

  const daftarEl = wadah.querySelector('#daftar-konfirmasi');

  function renderBaris() {
    if (baris.length === 0) {
      daftarEl.innerHTML = `<p class="kosong-kecil">Semua baris dihapus. Tambah ulang atau batal.</p>`;
    } else {
      daftarEl.innerHTML = baris.map((t, i) => {
        const k = KATEGORI.find((x) => x.kode === t.kategori);
        return `
          <div class="konfirmasi-baris" data-indeks="${i}">
            <div class="konfirmasi-baris-atas">
              <span class="baris-ikon" style="background-color: ${k.warna}22; color: ${k.warna}">${k.ikon}</span>
              <input class="konf-nominal" type="text" inputmode="numeric" value="${formatRupiah(t.nominal)}" data-indeks="${i}" aria-label="Nominal baris ${i + 1}">
              <button type="button" class="konf-hapus tombol-kecil" data-indeks="${i}" aria-label="Hapus baris ${i + 1}">🗑️</button>
            </div>
            <div class="konfirmasi-baris-bawah">
              <select class="konf-kategori" data-indeks="${i}" aria-label="Kategori baris ${i + 1}">
                ${KATEGORI.map((x) => `<option value="${x.kode}" ${x.kode === t.kategori ? 'selected' : ''}>${x.nama}</option>`).join('')}
              </select>
              <input class="konf-catatan" type="text" value="${escapeHTML(t.catatan)}" placeholder="Catatan" data-indeks="${i}" aria-label="Catatan baris ${i + 1}">
              <input class="konf-tanggal" type="date" value="${t.tanggal || ''}" data-indeks="${i}" aria-label="Tanggal baris ${i + 1}">
            </div>
          </div>
        `;
      }).join('');
    }

    daftarEl.querySelectorAll('.konf-nominal').forEach((el) => {
      el.addEventListener('input', () => {
        const digit = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
        el.value = digit ? formatRupiah(parseInt(digit, 10)) : '';
        baris[Number(el.dataset.indeks)].nominal = parseInt(digit, 10) || 0;
      });
    });
    daftarEl.querySelectorAll('.konf-kategori').forEach((el) => {
      el.addEventListener('change', () => {
        baris[Number(el.dataset.indeks)].kategori = el.value;
        if (selesai.catatanPerubahan) {
          selesai.catatanPerubahan(baris[Number(el.dataset.indeks)]);
        }
      });
    });
    daftarEl.querySelectorAll('.konf-catatan').forEach((el) => {
      el.addEventListener('input', () => {
        baris[Number(el.dataset.indeks)].catatan = el.value.trim();
      });
    });
    daftarEl.querySelectorAll('.konf-tanggal').forEach((el) => {
      el.addEventListener('change', () => {
        baris[Number(el.dataset.indeks)].tanggal = el.value || null;
      });
    });
    daftarEl.querySelectorAll('.konf-hapus').forEach((el) => {
      el.addEventListener('click', () => {
        baris = baris.filter((_, j) => j !== Number(el.dataset.indeks));
        renderBaris();
      });
    });
  }
  renderBaris();

  wadah.querySelector('#konfirmasi-batal').addEventListener('click', () => {
    wadah.innerHTML = '';
    wadah.hidden = true;
  });

  wadah.querySelector('#konfirmasi-simpan').addEventListener('click', () => {
    const valid = baris.filter((t) => t.nominal > 0 && kodeKategoriValid(t.kategori));
    for (const t of valid) {
      // Tahap 8: jika pengguna mengubah kategori hasil AI, catat pemetaan
      // kata kunci -> kategori (kata kunci dari catatan / nama toko).
      if (t.kategoriAsli && t.kategori !== t.kategoriAsli) {
        const kataKunci = ekstrakKataKunci(t.catatan);
        if (kataKunci) {
          catatPemetaan(kataKunci, t.kategori);
        }
      }
      tambahTransaksi({
        nominal: t.nominal,
        kategori: t.kategori,
        catatan: t.catatan,
        tanggal: t.tanggal || undefined // undefined -> hari ini di store
      });
    }
    wadah.innerHTML = '';
    wadah.hidden = true;
    selesai.selesaiSimpan(valid.length, valid);
  });
}

function escapeHTML(teks) {
  return String(teks || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
