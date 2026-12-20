/* screens/pengaturan.js - Layar Pengaturan: pemasukan, AI, ekspor/backup/pulihkan */

import { formatRupiah } from '../format.js';
import { getPengaturan, simpanPengaturan, getSemuaData, simpanPemetaan,
         getPemetaan, hapusPemetaan, hapusSemuaPemetaan,
         tulisTransaksiPenuh, buatId, NAMA_MODEL_DEFAULT } from '../store.js';
import { KATEGORI } from '../kategori.js';
import { buatCSV, namaFileCSV, buatBackup, validasiBackup } from '../csv.js';

export function render(wadah) {
  const pengaturan = getPengaturan();

  const install = wadah.querySelector('.install-area');
  const lama = wadah.querySelector('.isi-pengaturan');
  if (lama) lama.remove();

  const div = document.createElement('div');
  div.className = 'isi-pengaturan';
  div.innerHTML = `
    <section class="blok">
      <h2>Pemasukan bulanan</h2>
      <input id="input-pemasukan" type="text" inputmode="numeric"
             placeholder="Rp 0" autocomplete="off">
      <button type="button" id="btn-simpan-pengaturan" class="tombol-utama">Simpan pemasukan</button>
      <p class="bantuan">Dipakai untuk menghitung rasio di tab Ringkasan.</p>
    </section>

    <section class="blok">
      <h2>Fitur AI</h2>
      <label class="label" for="input-api-key">API key Gemini</label>
      <div class="baris-apikey">
        <input id="input-api-key" type="password" autocomplete="off" placeholder="Tempel API key di sini">
        <button type="button" id="btn-lihat-key" class="tombol-kecil" aria-label="Tampilkan atau sembunyikan API key">👁️</button>
      </div>
      <button type="button" id="btn-simpan-ai" class="tombol-utama">Simpan AI</button>
      <label class="label" for="input-model">Nama model</label>
      <input id="input-model" type="text" value="${escapeHTML(pengaturan.namaModel || NAMA_MODEL_DEFAULT)}" autocomplete="off">
      <p class="bantuan">Cara mendapat API key: buka aistudio.google.com dengan akun Google, pilih
      "Get API key", buat key baru, lalu tempel di atas. API key tersimpan hanya di perangkat ini.</p>
    </section>

    <section class="blok">
      <h2>Data</h2>
      <button type="button" id="btn-ekspor-csv" class="tombol-kedua">Ekspor CSV</button>
      <button type="button" id="btn-backup" class="tombol-kedua">Backup data (JSON)</button>
      <label class="tombol-kedua tombol-file">
        Pulihkan data
        <input id="input-pulihkan" type="file" accept=".json,application/json" hidden>
      </label>
      <div id="area-pulihkan"></div>
    </section>

    <section class="blok" id="blok-pemetaan">
      <h2>Pemetaan AI</h2>
      <p class="bantuan">Ketika Anda mengubah kategori hasil AI, kata kuncinya disimpan di sini
      dan diprioritaskan AI pada input berikutnya (maksimal 200, yang terlama dibuang).</p>
      <div id="daftar-pemetaan"></div>
      <button type="button" id="btn-hapus-semua-pemetaan" class="tombol-bahaya" hidden>
        Hapus semua pemetaan
      </button>
    </section>

    <p class="info-privasi">
      Fitur AI mengirim teks/foto ke server Google. Data transaksi tersimpan di perangkat ini.
      API key tersimpan di perangkat ini juga — siapa pun yang memakai browser yang sama bisa melihatnya.
      Lakukan Backup JSON secara berkala karena menghapus data browser akan menghapus transaksi.
    </p>
  `;

  if (install) {
    wadah.insertBefore(div, install);
  } else {
    wadah.appendChild(div);
  }

  // ---------- Pemasukan: format Rp ----------
  const inputPemasukan = div.querySelector('#input-pemasukan');
  inputPemasukan.value = pengaturan.pemasukanBulanan > 0 ? formatRupiah(pengaturan.pemasukanBulanan) : '';
  inputPemasukan.addEventListener('input', () => {
    const digit = inputPemasukan.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    inputPemasukan.value = digit ? formatRupiah(parseInt(digit, 10)) : '';
  });
  div.querySelector('#btn-simpan-pengaturan').addEventListener('click', () => {
    const nilai = parseInt(inputPemasukan.value.replace(/\D/g, ''), 10) || 0;
    simpanPengaturan({ pemasukanBulanan: nilai });
    tampilkanInfo(div, `Pemasukan tersimpan: ${formatRupiah(nilai)}`);
  });

  // ---------- API key: tampilkan/sembunyikan ----------
  const inputKey = div.querySelector('#input-api-key');
  inputKey.value = pengaturan.apiKey || '';
  div.querySelector('#btn-lihat-key').addEventListener('click', () => {
    inputKey.type = inputKey.type === 'password' ? 'text' : 'password';
  });
  div.querySelector('#btn-simpan-ai').addEventListener('click', () => {
    const model = div.querySelector('#input-model').value.trim() || NAMA_MODEL_DEFAULT;
    simpanPengaturan({ apiKey: inputKey.value.trim(), namaModel: model });
    tampilkanInfo(div, 'Pengaturan AI tersimpan.');
  });

  // ---------- Ekspor CSV ----------
  div.querySelector('#btn-ekspor-csv').addEventListener('click', () => {
    const data = getSemuaData().transaksi;
    unduhFile(namaFileCSV(), buatCSV(data), 'text/csv;charset=utf-8');
    tampilkanInfo(div, `CSV diunduh (${data.length} transaksi).`);
  });

  // ---------- Backup JSON ----------
  div.querySelector('#btn-backup').addEventListener('click', () => {
    const backup = buatBackup(getSemuaData());
    const nama = `backup-catat-keluarga-${new Date().toISOString().slice(0, 10)}.json`;
    unduhFile(nama, JSON.stringify(backup, null, 2), 'application/json');
    tampilkanInfo(div, `Backup diunduh (${backup.transaksi.length} transaksi).`);
  });

  // ---------- Pulihkan JSON ----------
  const inputPulihkan = div.querySelector('#input-pulihkan');
  inputPulihkan.addEventListener('change', async () => {
    const area = div.querySelector('#area-pulihkan');
    const file = inputPulihkan.files[0];
    if (!file) return;
    let isi;
    try {
      isi = JSON.parse(await file.text());
    } catch (e) {
      area.innerHTML = `<p class="pesan-error">File bukan JSON yang valid.</p>`;
      return;
    }
    const hasil = validasiBackup(isi);
    if (!hasil.ok) {
      area.innerHTML = `<p class="pesan-error">${escapeHTML(hasil.pesan)}</p>`;
      return;
    }
    area.innerHTML = `
      <div class="konfirmasi-pulihkan">
        <p>Backup berisi <strong>${hasil.data.transaksi.length} transaksi</strong>.
        Data di perangkat ini akan <strong>ditimpa</strong>.</p>
        <button type="button" id="btn-pulihkan-ya" class="tombol-bahaya">Timpa data</button>
        <button type="button" id="btn-pulihkan-tidak" class="tombol-kedua">Batal</button>
      </div>
    `;
    area.querySelector('#btn-pulihkan-tidak').addEventListener('click', () => {
      area.innerHTML = '';
      inputPulihkan.value = '';
    });
    area.querySelector('#btn-pulihkan-ya').addEventListener('click', () => {
      pulihkan(hasil.data);
      area.innerHTML = '';
      inputPulihkan.value = '';
      tampilkanInfo(div, `Data dipulihkan (${hasil.data.transaksi.length} transaksi).`);
      renderPemetaan(div);
    });
  });

  // ---------- Pemetaan AI (Tahap 8) ----------
  renderPemetaan(div);
  div.querySelector('#btn-hapus-semua-pemetaan').addEventListener('click', () => {
    hapusSemuaPemetaan();
    renderPemetaan(div);
    tampilkanInfo(div, 'Semua pemetaan dihapus.');
  });
}

// Daftar pemetaan kata kunci -> kategori, tombol hapus per baris
// dan tombol "Hapus semua pemetaan".
function renderPemetaan(div) {
  const wadahDaftar = div.querySelector('#daftar-pemetaan');
  const btnHapusSemua = div.querySelector('#btn-hapus-semua-pemetaan');
  const peta = getPemetaan();
  const entri = Object.entries(peta)
    .sort((a, b) => (b[1].diperbarui || 0) - (a[1].diperbarui || 0));

  if (entri.length === 0) {
    wadahDaftar.innerHTML = `<p class="kosong-kecil">Belum ada pemetaan.
      Koreksi kategori hasil AI di tab Catat untuk membuatnya.</p>`;
    btnHapusSemua.hidden = true;
    return;
  }

  wadahDaftar.innerHTML = entri.map(([kunci, nilai]) => {
    const k = KATEGORI.find((x) => x.kode === nilai.kategori);
    const namaKategori = k ? k.nama : nilai.kategori;
    return `
      <div class="baris-pemetaan">
        <span class="pemetaan-kunci">${escapeHTML(kunci)}</span>
        <span class="pemetaan-panah" aria-hidden="true">→</span>
        <span class="pemetaan-kategori">${escapeHTML(namaKategori)}</span>
        <button type="button" class="tombol-kecil pemetaan-hapus" data-kunci="${escapeHTML(kunci)}"
                aria-label="Hapus pemetaan ${escapeHTML(kunci)}">🗑️</button>
      </div>
    `;
  }).join('');

  wadahDaftar.querySelectorAll('.pemetaan-hapus').forEach((btn) => {
    btn.addEventListener('click', () => {
      hapusPemetaan(btn.dataset.kunci);
      renderPemetaan(div);
    });
  });
  btnHapusSemua.hidden = false;
}

// Timpa semua data dengan isi backup (id dibuat ulang bila kosong).
function pulihkan(data) {
  const daftar = data.transaksi.map((t) => ({
    ...t,
    id: t.id || buatId()
  }));
  tulisTransaksiPenuh(daftar);
  if (data.pengaturan && Object.keys(data.pengaturan).length) {
    // apiKey tidak ikut dari backup; pertahankan yang sekarang.
    const sekarang = getPengaturan();
    simpanPengaturan({ ...data.pengaturan, apiKey: sekarang.apiKey });
  }
  simpanPemetaan(data.pemetaan || {});
}

function tampilkanInfo(wadah, teks) {
  let info = wadah.querySelector('.info-simpan');
  if (!info) {
    info = document.createElement('p');
    info.className = 'info-simpan notifikasi-inline';
    wadah.prepend(info);
  }
  info.textContent = teks;
}

function unduhFile(nama, isi, tipe) {
  const blob = new Blob([isi], { type: tipe });
  const url = URL.createObjectURL(blob);
  const tautan = document.createElement('a');
  tautan.href = url;
  tautan.download = nama;
  document.body.appendChild(tautan);
  tautan.click();
  tautan.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHTML(teks) {
  return String(teks || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
