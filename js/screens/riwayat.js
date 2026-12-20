/* screens/riwayat.js - Layar Riwayat: daftar per bulan, edit, hapus + undo */

import { KATEGORI } from '../kategori.js';
import { formatRupiah, formatTanggal, namaBulan, hariIni } from '../format.js';
import { getTransaksi, ubahTransaksi, hapusTransaksi, pulihkanTransaksi } from '../store.js';

let bulanAktif = null;
let transaksiDiedit = null; // id transaksi yang sedang dibuka di form edit
let timerUndo = null;

export function render(wadah) {
  if (!bulanAktif) {
    const d = new Date();
    bulanAktif = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  transaksiDiedit = null;

  wadah.innerHTML = `
    <div class="pemilih-bulan">
      <button type="button" id="bulan-sebelum" class="tombol-bulan" aria-label="Bulan sebelumnya">‹</button>
      <span id="label-bulan" class="label-bulan"></span>
      <button type="button" id="bulan-berikut" class="tombol-bulan" aria-label="Bulan berikutnya">›</button>
    </div>
    <div class="total-bulan">
      <span class="total-label">Total pengeluaran</span>
      <span id="total-bulan-nilai" class="total-nilai">Rp 0</span>
    </div>
    <div id="isi-riwayat"></div>
    <div id="notifikasi-undo" class="notifikasi notifikasi-undo" hidden></div>
  `;

  wadah.querySelector('#bulan-sebelum').addEventListener('click', () => geserBulan(wadah, -1));
  wadah.querySelector('#bulan-berikut').addEventListener('click', () => geserBulan(wadah, 1));

  renderDaftar(wadah);
}

function geserBulan(wadah, arah) {
  const tahun = parseInt(bulanAktif.slice(0, 4), 10);
  const bulan = parseInt(bulanAktif.slice(5, 7), 10) - 1 + arah;
  const tanggal = new Date(tahun, bulan, 1);
  bulanAktif = `${tanggal.getFullYear()}-${String(tanggal.getMonth() + 1).padStart(2, '0')}`;
  transaksiDiedit = null;
  renderDaftar(wadah);
}

function renderDaftar(wadah) {
  const wadahIsi = wadah.querySelector('#isi-riwayat');
  const label = wadah.querySelector('#label-bulan');
  const totalEl = wadah.querySelector('#total-bulan-nilai');

  label.textContent = namaBulan(bulanAktif);

  const daftar = getTransaksi()
    .filter((t) => t.tanggal.startsWith(bulanAktif))
    .sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0));

  const total = daftar.reduce((jumlah, t) => jumlah + t.nominal, 0);
  totalEl.textContent = formatRupiah(total);

  // State kosong
  if (daftar.length === 0 && !transaksiDiedit) {
    wadahIsi.innerHTML = `
      <div class="state-kosong">
        <p class="state-kosong-ikon">🗂️</p>
        <p>Belum ada transaksi di bulan ini.</p>
        <button type="button" id="tombol-ke-catat" class="tombol-kedua">Catat sekarang</button>
      </div>
    `;
    wadahIsi.querySelector('#tombol-ke-catat').addEventListener('click', () => {
      document.querySelector('.nav-tombol[data-tab="catat"]').click();
    });
    return;
  }

  // Kelompokkan per tanggal (terbaru di atas karena sudah diurutkan).
  const kelompok = new Map();
  for (const t of daftar) {
    if (!kelompok.has(t.tanggal)) kelompok.set(t.tanggal, []);
    kelompok.get(t.tanggal).push(t);
  }

  let html = '';
  for (const [tanggal, item] of kelompok) {
    html += `<h3 class="judul-tanggal">${formatTanggal(tanggal)}</h3>`;
    for (const t of item) {
      const k = KATEGORI.find((x) => x.kode === t.kategori) ||
        { ikon: '❓', nama: t.kategori, warna: '#64748b' };
      html += `
        <button type="button" class="baris-transaksi baris-klik" data-id="${t.id}">
          <span class="baris-ikon" style="background-color: ${k.warna}22; color: ${k.warna}">${k.ikon}</span>
          <span class="baris-info">
            <span class="baris-utama">${escapeHTML(t.catatan) || k.nama}</span>
            <span class="baris-tanggal">${k.nama}</span>
          </span>
          <span class="baris-nominal">${formatRupiah(t.nominal)}</span>
        </button>
      `;
    }
  }

  // Form edit (ditampilkan di bawah daftar bila ada transaksi yang diketuk)
  if (transaksiDiedit) {
    const t = daftar.find((x) => x.id === transaksiDiedit);
    if (t) {
      html += `
        <div class="form-edit" id="form-edit">
          <h3>Edit Transaksi</h3>
          <label class="label" for="edit-nominal">Nominal</label>
          <input id="edit-nominal" type="text" inputmode="numeric" autocomplete="off">
          <p class="pesan-error" id="edit-error-nominal" hidden>Masukkan nominal lebih dari 0.</p>

          <p class="label">Kategori</p>
          <div class="grid-kategori" role="group" aria-label="Pilih kategori">
            ${KATEGORI.map((k) => `
              <button type="button" class="tombol-kategori edit-kategori ${t.kategori === k.kode ? 'terpilih' : ''}"
                      data-kode="${k.kode}" style="--kategori-warna: ${k.warna}">
                <span class="kategori-ikon" aria-hidden="true">${k.ikon}</span>
                <span class="kategori-nama">${k.nama}</span>
              </button>
            `).join('')}
          </div>
          <p class="pesan-error" id="edit-error-kategori" hidden>Pilih salah satu kategori.</p>

          <label class="label" for="edit-catatan">Catatan</label>
          <input id="edit-catatan" type="text" value="${escapeHTML(t.catatan)}" maxlength="100" autocomplete="off">

          <label class="label" for="edit-tanggal">Tanggal</label>
          <input id="edit-tanggal" type="date" value="${t.tanggal}">

          <button type="button" id="edit-simpan" class="tombol-utama">Simpan</button>
          <button type="button" id="edit-batal" class="tombol-kedua">Batal</button>
          <button type="button" id="edit-hapus" class="tombol-bahaya">Hapus transaksi</button>
        </div>
      `;
    }
  }

  wadahIsi.innerHTML = html;

  // Klik baris -> buka form edit
  wadahIsi.querySelectorAll('.baris-klik').forEach((btn) => {
    btn.addEventListener('click', () => {
      transaksiDiedit = btn.dataset.id;
      renderDaftar(wadah);
      const form = wadahIsi.querySelector('#form-edit');
      if (form) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  pasangFormEdit(wadah, wadahIsi);
}

function pasangFormEdit(wadah, wadahIsi) {
  const form = wadahIsi.querySelector('#form-edit');
  if (!form) return;

  const inputNominal = form.querySelector('#edit-nominal');
  const transaksi = getTransaksi().find((t) => t.id === transaksiDiedit);
  inputNominal.value = formatRupiah(transaksi ? transaksi.nominal : 0);

  let kategori = transaksi ? transaksi.kategori : null;

  inputNominal.addEventListener('input', () => {
    const digit = inputNominal.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    inputNominal.value = digit ? formatRupiah(parseInt(digit, 10)) : '';
  });

  form.querySelectorAll('.edit-kategori').forEach((btn) => {
    btn.addEventListener('click', () => {
      form.querySelectorAll('.edit-kategori').forEach((b) => b.classList.remove('terpilih'));
      btn.classList.add('terpilih');
      kategori = btn.dataset.kode;
      form.querySelector('#edit-error-kategori').hidden = true;
    });
  });

  form.querySelector('#edit-batal').addEventListener('click', () => {
    transaksiDiedit = null;
    renderDaftar(wadah);
  });

  form.querySelector('#edit-simpan').addEventListener('click', () => {
    const nominal = parseInt(inputNominal.value.replace(/\D/g, ''), 10) || 0;
    let valid = true;
    if (!(nominal > 0)) {
      form.querySelector('#edit-error-nominal').hidden = false;
      valid = false;
    }
    if (!kategori) {
      form.querySelector('#edit-error-kategori').hidden = false;
      valid = false;
    }
    if (!valid) return;

    ubahTransaksi(transaksiDiedit, {
      nominal,
      kategori,
      catatan: form.querySelector('#edit-catatan').value.trim(),
      tanggal: form.querySelector('#edit-tanggal').value || hariIni()
    });
    transaksiDiedit = null;
    bulanAktif = (form.querySelector('#edit-tanggal').value || hariIni()).slice(0, 7);
    renderDaftar(wadah);
  });

  form.querySelector('#edit-hapus').addEventListener('click', () => {
    const yangDihapus = getTransaksi().find((t) => t.id === transaksiDiedit);
    hapusTransaksi(transaksiDiedit);
    transaksiDiedit = null;
    renderDaftar(wadah);

    // Notifikasi "Dihapus" + tombol Urungkan selama 5 detik
    const notif = wadah.querySelector('#notifikasi-undo');
    notif.innerHTML = `Dihapus <button type="button" id="tombol-urungkan">Urungkan</button>`;
    notif.hidden = false;
    if (timerUndo) clearTimeout(timerUndo);
    timerUndo = setTimeout(() => { notif.hidden = true; }, 5000);
    notif.querySelector('#tombol-urungkan').addEventListener('click', () => {
      if (yangDihapus) pulihkanTransaksi(yangDihapus);
      notif.hidden = true;
      renderDaftar(wadah);
    });
  });
}

function escapeHTML(teks) {
  return String(teks || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
