/* screens/catat.js - Layar Catat manual + Catat dengan AI (Tahap 6) */

import { KATEGORI } from '../kategori.js';
import { formatRupiah, hariIni, formatTanggal } from '../format.js';
import { getTransaksi, tambahTransaksi, teksPemetaan } from '../store.js';
import { analisaTeks, analisaStruk, kompresGambar, pesanError, tampilkanKonfirmasi } from '../ai.js';

let kategoriTerpilih = null;

export function render(wadah) {
  const tanggalDefault = hariIni();
  wadah.innerHTML = `
    <form id="form-catat" novalidate>
      <label class="label" for="input-nominal">Nominal</label>
      <input id="input-nominal" type="text" inputmode="numeric"
             placeholder="Rp 0" autocomplete="off" class="input-nominal">
      <p class="pesan-error" id="error-nominal" hidden>Masukkan nominal lebih dari 0.</p>

      <p class="label">Kategori</p>
      <div class="grid-kategori" role="group" aria-label="Pilih kategori">
        ${KATEGORI.map((k) => `
          <button type="button" class="tombol-kategori" data-kode="${k.kode}"
                  style="--kategori-warna: ${k.warna}">
            <span class="kategori-ikon" aria-hidden="true">${k.ikon}</span>
            <span class="kategori-nama">${k.nama}</span>
          </button>
        `).join('')}
      </div>
      <p class="pesan-error" id="error-kategori" hidden>Pilih salah satu kategori.</p>

      <label class="label" for="input-catatan">Catatan (opsional)</label>
      <input id="input-catatan" type="text" placeholder="Contoh: bakso" autocomplete="off" maxlength="100">

      <label class="label" for="input-tanggal">Tanggal</label>
      <input id="input-tanggal" type="date" value="${tanggalDefault}">

      <button type="submit" id="tombol-simpan" class="tombol-utama">Simpan</button>
    </form>

    <div id="notifikasi-simpan" class="notifikasi" hidden></div>

    <section class="blok blok-ai">
      <h2>Catat dengan AI</h2>
      <label class="label" for="input-ai-teks">Tulis pengeluaran dengan bebas</label>
      <textarea id="input-ai-teks" rows="3"
                placeholder="Contoh: bakso 25rb, bensin 50rb"></textarea>
      <button type="button" id="btn-ai-proses" class="tombol-utama">Proses</button>
      <div id="ai-memuat" class="ai-memuat" hidden>
        <span class="penunjuk-putar" aria-hidden="true"></span> Memproses...
      </div>
      <p class="pesan-error" id="ai-error" hidden></p>
      <div id="ai-konfirmasi" hidden></div>

      <h2>Foto struk</h2>
      <label class="tombol-kedua tombol-file">
        📷 Foto struk
        <input id="input-foto-struk" type="file" accept="image/*" capture="environment" hidden>
      </label>
      <label class="tombol-kedua tombol-file">
        🖼️ Pilih dari galeri
        <input id="input-foto-galeri" type="file" accept="image/*" hidden>
      </label>
      <label class="baris-toggle">
        <input id="toggle-pecah" type="checkbox">
        <span>Pecah per item (bukan total struk)</span>
      </label>
    </section>

    <section class="terakhir">
      <h2>5 Transaksi Terakhir</h2>
      <div id="daftar-terakhir"></div>
    </section>
  `;

  kategoriTerpilih = null;

  // ---------- Nominal: format Rp otomatis saat mengetik ----------
  const inputNominal = wadah.querySelector('#input-nominal');
  inputNominal.addEventListener('input', () => {
    const posisi = inputNominal.selectionStart;
    const digitSebelum = inputNominal.value.slice(0, posisi).replace(/\D/g, '').length;
    const digit = inputNominal.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    if (digit === '') {
      inputNominal.value = '';
      return;
    }
    inputNominal.value = formatRupiah(parseInt(digit, 10));
    // Jaga posisi kursor: tempatkan setelah digit yang sudah diketik.
    let hitung = 0, posisiBaru = inputNominal.value.length;
    for (let i = 0; i < inputNominal.value.length; i++) {
      if (/\d/.test(inputNominal.value[i])) {
        hitung++;
        if (hitung === digitSebelum) { posisiBaru = i + 1; break; }
      }
    }
    inputNominal.setSelectionRange(posisiBaru, posisiBaru);
  });

  // ---------- Grid kategori ----------
  wadah.querySelectorAll('.tombol-kategori').forEach((btn) => {
    btn.addEventListener('click', () => {
      wadah.querySelectorAll('.tombol-kategori').forEach((b) => b.classList.remove('terpilih'));
      btn.classList.add('terpilih');
      kategoriTerpilih = btn.dataset.kode;
      sembunyikanError(wadah, '#error-kategori');
    });
  });

  // ---------- Simpan ----------
  wadah.querySelector('#form-catat').addEventListener('submit', (e) => {
    e.preventDefault();
    const nominal = parseInt(inputNominal.value.replace(/\D/g, ''), 10) || 0;
    let valid = true;

    if (!(nominal > 0)) {
      tampilkanError(wadah, '#error-nominal');
      valid = false;
    } else {
      sembunyikanError(wadah, '#error-nominal');
    }
    if (!kategoriTerpilih) {
      tampilkanError(wadah, '#error-kategori');
      valid = false;
    } else {
      sembunyikanError(wadah, '#error-kategori');
    }
    if (!valid) return;

    const catatan = wadah.querySelector('#input-catatan').value.trim();
    const tanggal = wadah.querySelector('#input-tanggal').value || hariIni();
    const kategori = KATEGORI.find((k) => k.kode === kategoriTerpilih);

    tambahTransaksi({ nominal, kategori: kategoriTerpilih, catatan, tanggal });

    // Kosongkan form (tanggal tetap), fokus kembali ke nominal.
    inputNominal.value = '';
    wadah.querySelector('#input-catatan').value = '';
    wadah.querySelectorAll('.tombol-kategori').forEach((b) => b.classList.remove('terpilih'));
    kategoriTerpilih = null;
    inputNominal.focus();

    tampilkanNotifikasi(wadah, `Tersimpan: ${formatRupiah(nominal)}, ${kategori.nama}`);
    renderDaftarTerakhir(wadah);
  });

  // ---------- Catat dengan AI (teks) ----------
  const btnAI = wadah.querySelector('#btn-ai-proses');
  btnAI.addEventListener('click', async () => {
    const teks = wadah.querySelector('#input-ai-teks').value.trim();
    const errorEl = wadah.querySelector('#ai-error');
    const memuatEl = wadah.querySelector('#ai-memuat');
    const areaKonfirmasi = wadah.querySelector('#ai-konfirmasi');
    errorEl.hidden = true;
    areaKonfirmasi.hidden = true;
    areaKonfirmasi.innerHTML = '';

    if (!teks) {
      errorEl.textContent = 'Tulis dulu pengeluaran yang mau dicatat.';
      errorEl.hidden = false;
      return;
    }

    btnAI.disabled = true;
    memuatEl.hidden = false;
    try {
      const hasil = await analisaTeks(teks, teksPemetaan());
      if (!hasil || hasil.length === 0) {
        errorEl.textContent = pesanError('HASIL_KOSONG');
        errorEl.hidden = false;
        return;
      }
      areaKonfirmasi.hidden = false;
      tampilkanKonfirmasi(areaKonfirmasi, hasil, null, {
        selesaiSimpan: (jumlah) => {
          tampilkanNotifikasi(wadah, `Tersimpan ${jumlah} transaksi dari AI`);
          renderDaftarTerakhir(wadah);
          wadah.querySelector('#input-ai-teks').value = '';
        }
      });
    } catch (e) {
      errorEl.textContent = pesanError(e.message || e.kode || '');
      errorEl.hidden = false;
    } finally {
      btnAI.disabled = false;
      memuatEl.hidden = true;
    }
  });

  renderDaftarTerakhir(wadah);

  // ---------- Foto struk (Tahap 7) ----------
  const inputFoto = wadah.querySelector('#input-foto-struk');
  const inputGaleri = wadah.querySelector('#input-foto-galeri');
  inputFoto.addEventListener('change', () => prosesFoto(inputFoto, wadah));
  inputGaleri.addEventListener('change', () => prosesFoto(inputGaleri, wadah));

  async function prosesFoto(input, wadahLayar) {
    const file = input.files && input.files[0];
    const errorEl = wadahLayar.querySelector('#ai-error');
    const memuatEl = wadahLayar.querySelector('#ai-memuat');
    const areaKonfirmasi = wadahLayar.querySelector('#ai-konfirmasi');
    errorEl.hidden = true;
    areaKonfirmasi.hidden = true;
    areaKonfirmasi.innerHTML = '';

    if (!file) return;

    const btnLain = wadahLayar.querySelectorAll('.blok-ai button, .blok-ai .tombol-file');
    btnLain.forEach((el) => { el.disabled = true; el.style.pointerEvents = 'none'; });
    memuatEl.hidden = false;
    try {
      const hasilGambar = await kompresGambar(file);
      const pecah = wadahLayar.querySelector('#toggle-pecah').checked;
      const hasil = await analisaStruk(hasilGambar.base64, pecah, teksPemetaan());
      if (!hasil || hasil.length === 0) {
        errorEl.textContent = pesanError('STRUK_TIDAK_TERBACA');
        errorEl.hidden = false;
        return;
      }
      areaKonfirmasi.hidden = false;
      tampilkanKonfirmasi(areaKonfirmasi, hasil, hasilGambar.dataURL, {
        selesaiSimpan: (jumlah) => {
          tampilkanNotifikasi(wadahLayar, `Tersimpan ${jumlah} transaksi dari struk`);
          renderDaftarTerakhir(wadahLayar);
        }
      });
    } catch (e) {
      errorEl.textContent = pesanError(e.message || e.kode || '');
      errorEl.hidden = false;
    } finally {
      btnLain.forEach((el) => { el.disabled = false; el.style.pointerEvents = ''; });
      memuatEl.hidden = true;
      input.value = '';
    }
  }
}

function tampilkanError(wadah, pemilih) {
  wadah.querySelector(pemilih).hidden = false;
}
function sembunyikanError(wadah, pemilih) {
  wadah.querySelector(pemilih).hidden = true;
}

let timerNotifikasi = null;
function tampilkanNotifikasi(wadah, teks) {
  const el = wadah.querySelector('#notifikasi-simpan');
  el.textContent = teks;
  el.hidden = false;
  if (timerNotifikasi) clearTimeout(timerNotifikasi);
  timerNotifikasi = setTimeout(() => { el.hidden = true; }, 2500);
}

export function renderDaftarTerakhir(wadah) {
  const daftar = getTransaksi().slice(-5).reverse();
  const wadahDaftar = wadah.querySelector('#daftar-terakhir');
  if (!wadahDaftar) return;
  if (daftar.length === 0) {
    wadahDaftar.innerHTML = `<p class="kosong-kecil">Belum ada transaksi.</p>`;
    return;
  }
  wadahDaftar.innerHTML = daftar.map((t) => {
    const k = KATEGORI.find((x) => x.kode === t.kategori) ||
      { ikon: '❓', nama: t.kategori, warna: '#64748b' };
    return `
      <div class="baris-transaksi">
        <span class="baris-ikon" style="background-color: ${k.warna}22; color: ${k.warna}">${k.ikon}</span>
        <span class="baris-info">
          <span class="baris-utama">${k.nama}${t.catatan ? ' — ' + escapeHTML(t.catatan) : ''}</span>
          <span class="baris-tanggal">${formatTanggal(t.tanggal)}</span>
        </span>
        <span class="baris-nominal">${formatRupiah(t.nominal)}</span>
      </div>
    `;
  }).join('');
}

function escapeHTML(teks) {
  return teks.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
