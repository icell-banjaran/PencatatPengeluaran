/* screens/pengaturan.js - Layar Pengaturan: pemasukan, AI, ekspor/backup/pulihkan */

import { formatRupiah } from '../format.js';
import { getPengaturan, simpanPengaturan, getSemuaData, simpanPemetaan,
         getPemetaan, hapusPemetaan, hapusSemuaPemetaan,
         tulisTransaksiPenuh, buatId, NAMA_MODEL_DEFAULT } from '../store.js';
import { KATEGORI } from '../kategori.js';
import { buatCSV, namaFileCSV, buatBackup, validasiBackup } from '../csv.js';
import { deteksiProvider, daftarModel, ujiKoneksi, namaProvider,
         modelDefaultProvider, idProviderTersedia, pesanError } from '../ai.js';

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
      <label class="label" for="input-api-key">API key</label>
      <div class="baris-apikey">
        <input id="input-api-key" type="password" autocomplete="off" placeholder="Tempel API key di sini">
        <button type="button" id="btn-lihat-key" class="tombol-kecil" aria-label="Tampilkan atau sembunyikan API key">👁️</button>
      </div>
      <p id="deteksi-provider" class="bantuan deteksi-provider">Tempel API key — provider terdeteksi otomatis.</p>
      <label class="label" for="pilih-provider">Provider AI</label>
      <select id="pilih-provider" aria-label="Provider AI">
        <option value="otomatis">Otomatis (deteksi dari API key)</option>
        ${idProviderTersedia().map((id) =>
          `<option value="${id}">${namaProvider(id)}</option>`).join('')}
      </select>
      <label class="label" for="input-model">Nama model</label>
      <input id="input-model" type="text" value="${escapeHTML(pengaturan.namaModel || NAMA_MODEL_DEFAULT)}" autocomplete="off">
      <button type="button" id="btn-deteksi-model" class="tombol-kedua">Deteksi model otomatis</button>
      <select id="pilih-model" aria-label="Hasil deteksi model" hidden></select>
      <button type="button" id="btn-uji-koneksi" class="tombol-kedua">Uji koneksi AI</button>
      <p id="hasil-uji" class="bantuan hasil-uji" hidden></p>
      <button type="button" id="btn-simpan-ai" class="tombol-utama">Simpan AI</button>
      <p class="bantuan">Key dikenali otomatis dari bentuknya: AIza... = Google Gemini,
      sk-or-... = OpenRouter, gsk_... = Groq, sk-ant-... = Claude, sk-... = OpenAI.
      Bila salah (misal key DeepSeek), pilih provider manual di atas.</p>
      <p class="bantuan">Cara mendapat API key Gemini: buka aistudio.google.com dengan akun Google,
      pilih "Get API key", buat key baru, lalu tempel di atas.
      API key tersimpan hanya di perangkat ini.</p>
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
      Fitur AI mengirim teks/foto ke server provider yang dipilih (Google, OpenAI,
      OpenRouter, Groq, DeepSeek, atau Anthropic). Data transaksi tersimpan di perangkat ini.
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

  // ---------- API key: tampilkan/sembunyikan + deteksi provider ----------
  const inputKey = div.querySelector('#input-api-key');
  inputKey.value = pengaturan.apiKey || '';
  const pilihProvider = div.querySelector('#pilih-provider');
  const deteksiEl = div.querySelector('#deteksi-provider');
  // Bila provider tersimpan berbeda dari hasil deteksi key (pilihan manual
  // sebelumnya, misal DeepSeek dengan key sk-), pertahankan pilihan itu.
  const idDeteksiTersimpan = deteksiProvider(pengaturan.apiKey || '');
  if (pengaturan.provider && pengaturan.provider !== 'gemini' &&
      pengaturan.provider !== idDeteksiTersimpan &&
      idProviderTersedia().includes(pengaturan.provider)) {
    pilihProvider.value = pengaturan.provider;
  } else {
    pilihProvider.value = 'otomatis';
  }

  // Provider efektif: pilihan manual, atau deteksi dari key bila "otomatis".
  function providerEfektif() {
    if (pilihProvider.value !== 'otomatis') return pilihProvider.value;
    return deteksiProvider(inputKey.value) || 'gemini';
  }

  function perbaruiDeteksi() {
    const k = inputKey.value.trim();
    if (!k) {
      deteksiEl.textContent = 'Tempel API key — provider terdeteksi otomatis.';
      deteksiEl.classList.remove('ok', 'salah');
      return;
    }
    const id = deteksiProvider(k);
    if (id) {
      deteksiEl.textContent = `Terdeteksi: ${namaProvider(id)}` +
        (pilihProvider.value !== 'otomatis' && pilihProvider.value !== id
          ? ' (pilihan manual Anda berbeda — manual yang dipakai)'
          : '');
      deteksiEl.classList.add('ok');
      deteksiEl.classList.remove('salah');
    } else {
      deteksiEl.textContent = 'Bentuk key tidak dikenali. Pilih provider manual di bawah.';
      deteksiEl.classList.add('salah');
      deteksiEl.classList.remove('ok');
    }
  }

  inputKey.addEventListener('input', perbaruiDeteksi);
  pilihProvider.addEventListener('change', perbaruiDeteksi);
  perbaruiDeteksi();

  div.querySelector('#btn-lihat-key').addEventListener('click', () => {
    inputKey.type = inputKey.type === 'password' ? 'text' : 'password';
  });

  // ---------- Deteksi model otomatis ----------
  const pilihModel = div.querySelector('#pilih-model');
  const hasilUji = div.querySelector('#hasil-uji');
  div.querySelector('#btn-deteksi-model').addEventListener('click', async () => {
    const btn = div.querySelector('#btn-deteksi-model');
    const id = providerEfektif();
    btn.disabled = true;
    btn.textContent = 'Mendeteksi...';
    hasilUji.hidden = true;
    try {
      const daftar = await daftarModel(id, inputKey.value.trim());
      if (daftar.length === 0) {
        tampilkanHasilUji(false, 'Tidak ada model yang bisa dipakai dari key ini. Cek key atau provider.');
        return;
      }
      const sekarang = div.querySelector('#input-model').value.trim();
      pilihModel.innerHTML = daftar.map((m) =>
        `<option value="${escapeHTML(m)}" ${m === sekarang ? 'selected' : ''}>${escapeHTML(m)}</option>`).join('');
      pilihModel.hidden = false;
      if (!daftar.includes(sekarang)) {
        const pilihan = daftar.find((m) => m.includes(modelDefaultProvider(id))) || daftar[0];
        div.querySelector('#input-model').value = pilihan;
        pilihModel.value = pilihan;
      }
      tampilkanHasilUji(true, `Ditemukan ${daftar.length} model di ${namaProvider(id)}. Pilih di daftar bila perlu, lalu Simpan AI.`);
    } catch (e) {
      pilihModel.hidden = true;
      tampilkanHasilUji(false, pesanErrorAI(e.message));
    } finally {
      btn.disabled = false;
      btn.textContent = 'Deteksi model otomatis';
    }
  });
  pilihModel.addEventListener('change', () => {
    div.querySelector('#input-model').value = pilihModel.value;
  });

  // ---------- Uji koneksi AI ----------
  div.querySelector('#btn-uji-koneksi').addEventListener('click', async () => {
    const btn = div.querySelector('#btn-uji-koneksi');
    btn.disabled = true;
    btn.textContent = 'Menguji...';
    hasilUji.hidden = false;
    hasilUji.classList.remove('ok', 'salah');
    hasilUji.textContent = 'Menguji koneksi...';
    const hasil = await ujiKoneksi(providerEfektif(), inputKey.value.trim(),
      div.querySelector('#input-model').value.trim());
    tampilkanHasilUji(hasil.ok, hasil.pesan);
    btn.disabled = false;
    btn.textContent = 'Uji koneksi AI';
  });

  function tampilkanHasilUji(ok, teks) {
    hasilUji.hidden = false;
    hasilUji.textContent = teks;
    hasilUji.classList.toggle('ok', ok);
    hasilUji.classList.toggle('salah', !ok);
  }

  function pesanErrorAI(kode) {
    if (kode === 'PROVIDER_TIDAK_KENAL') {
      return 'Provider tidak dikenal. Pilih provider manual di atas.';
    }
    return pesanError(kode);
  }

  div.querySelector('#btn-simpan-ai').addEventListener('click', () => {
    const model = div.querySelector('#input-model').value.trim() || NAMA_MODEL_DEFAULT;
    simpanPengaturan({
      apiKey: inputKey.value.trim(),
      namaModel: model,
      provider: providerEfektif()
    });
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
