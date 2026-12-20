/* main.js - Catat Keluarga: navigasi tab, service worker, tombol install */

import { render as renderCatat } from './screens/catat.js';
import { render as renderRingkasan } from './screens/ringkasan.js';
import { render as renderRiwayat } from './screens/riwayat.js';
import { render as renderPengaturan } from './screens/pengaturan.js';

const LAYAR = {
  catat: { elemen: 'tab-catat', render: renderCatat },
  ringkasan: { elemen: 'tab-ringkasan', render: renderRingkasan },
  riwayat: { elemen: 'tab-riwayat', render: renderRiwayat },
  pengaturan: { elemen: 'tab-pengaturan', render: renderPengaturan }
};

// ---------- Navigasi 4 tab (tanpa reload) ----------
const navTombol = document.querySelectorAll('.nav-tombol');
const tabSemua = document.querySelectorAll('.tab');

function pilihTab(nama) {
  tabSemua.forEach((tab) => {
    tab.hidden = tab.id !== `tab-${nama}`;
  });
  navTombol.forEach((btn) => {
    const aktif = btn.dataset.tab === nama;
    btn.classList.toggle('aktif', aktif);
    btn.setAttribute('aria-selected', aktif ? 'true' : 'false');
  });
  const layar = LAYAR[nama];
  if (layar) {
    layar.render(document.getElementById(layar.elemen));
  }
}

navTombol.forEach((btn) => {
  btn.addEventListener('click', () => pilihTab(btn.dataset.tab));
});
pilihTab('catat');

// ---------- Registrasi service worker + banner versi baru ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    // Jika sudah ada SW lama yang menunggu saat halaman dibuka.
    if (reg.waiting && navigator.serviceWorker.controller) {
      tampilkanBannerVersiBaru();
    }
    reg.addEventListener('updatefound', () => {
      const swBaru = reg.installing;
      if (!swBaru) return;
      swBaru.addEventListener('statechange', () => {
        if (swBaru.state === 'installed' && navigator.serviceWorker.controller) {
          tampilkanBannerVersiBaru();
        }
      });
    });
  }).catch(() => {
    // Registrasi gagal (misal bukan HTTPS/localhost); app tetap jalan tanpa SW.
  });

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data === 'VERSI_BARU_SIAP') {
      tampilkanBannerVersiBaru();
    }
  });

  let sedangMuatUlang = false;
  // Kontrol pertama (instal SW pertama) tidak perlu muat ulang;
  // muat ulang hanya saat SW baru menggantikan SW lama.
  let pernahKontrol = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!pernahKontrol) {
      pernahKontrol = true;
      return;
    }
    if (sedangMuatUlang) return;
    sedangMuatUlang = true;
    window.location.reload();
  });
}

const bannerUpdate = document.getElementById('banner-update');
function tampilkanBannerVersiBaru() {
  bannerUpdate.hidden = false;
}
document.getElementById('btn-muat-ulang').addEventListener('click', () => {
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage('SKIP_WAITING');
  }
});

// ---------- Tombol Install aplikasi ----------
let deferredPrompt = null;
const btnInstall = document.getElementById('btn-install');
const petunjukIos = document.getElementById('petunjuk-ios');

function adalahIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}
function dalamStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
  if (!dalamStandalone()) {
    btnInstall.hidden = false;
  }
});

btnInstall.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  btnInstall.hidden = true;
});

window.addEventListener('appinstalled', () => {
  btnInstall.hidden = true;
});

// iOS tidak punya beforeinstallprompt: tampilkan petunjuk manual.
if (adalahIos() && !dalamStandalone()) {
  petunjukIos.hidden = false;
}
