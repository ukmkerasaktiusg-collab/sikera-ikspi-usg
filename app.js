/* ==========================================================================
   SIKERA - app.js (Tahap 1: Koneksi Supabase, Auth Login Bendahara, Data Live)
   ========================================================================== */

// 1. KONFIGURASI SUPABASE (ganti 2 baris ini dengan milik proyekmu)
const SUPABASE_URL = 'https://gehkjtbgimnbknmpkqpv.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_8zvFG7Kp3tSFy9RVIdb7Xg_wb1HvioG';

// Opsional: isi dengan email bendahara agar hanya email itu yang boleh aktif di UI.
// Kosongkan ('') jika pendaftaran umum di Supabase sudah dimatikan.
const ADMIN_EMAIL = '';

// State global aplikasi (bisa dibaca dari index.html / console)
window.sikeraUser = null;
window.sikeraIsAdmin = false;
window.sikeraData = {
  pengaturan: null,
  kategori: [],
  anggota: [],
  kasBulanan: [],
  transaksi: []
};

// Cek apakah konfigurasi sudah diisi dan library Supabase berhasil dimuat
const isConfigReady =
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes('GANTI_DENGAN') &&
  !SUPABASE_ANON_KEY.includes('GANTI_DENGAN');

const sb =
  isConfigReady && window.supabase && typeof window.supabase.createClient === 'function'
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

// Ekspos client Supabase agar mudah dipakai tahap CRUD transaksi/anggota berikutnya
window.sb = sb;

// 2. UTILITAS PESAN (memakai showToast bawaan index.html jika ada)
function notify(message, isError = false) {
  if (typeof window.showToast === 'function') {
    window.showToast(message);
  } else if (isError) {
    console.error('[SIKERA]', message);
  } else {
    console.log('[SIKERA]', message);
  }
}

function setLoginError(message) {
  const errEl = document.getElementById('login-error');
  if (!errEl) return;
  if (message) {
    errEl.textContent = message;
    errEl.style.display = 'block';
  } else {
    errEl.textContent = '';
    errEl.style.display = 'none';
  }
}

function translateAuthError(message = '') {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Email atau password salah.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Buka Authentication → Users di Supabase.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Gagal terhubung ke Supabase. Cek koneksi internet dan Project URL.';
  }
  return message || 'Login gagal. Silakan coba lagi.';
}

// 3. PENGATUR TAMPILAN MODE ANGGOTA (READ-ONLY) VS MODE BENDAHARA (ADMIN)
function isAllowedAdmin(user) {
  if (!user) return false;
  if (!ADMIN_EMAIL.trim()) return true;
  return (user.email || '').toLowerCase() === ADMIN_EMAIL.trim().toLowerCase();
}

function applyAdminUI(user) {
  const validAdmin = isAllowedAdmin(user);
  window.sikeraUser = validAdmin ? user : null;
  window.sikeraIsAdmin = validAdmin;

  // Toggle class pada body -> CSS menyembunyikan/menampilkan semua .admin-only
  document.body.classList.toggle('is-admin', validAdmin);

  // Opsional: perbarui teks tombol login jika ada yang memakai onclick="toggleAdminMode()"
  const adminBtns = document.querySelectorAll('[onclick*="toggleAdminMode"]');
  adminBtns.forEach((btn) => {
    btn.title = validAdmin ? `Login sebagai ${user.email} (klik untuk keluar)` : 'Login Bendahara';
    if (!btn.dataset.originalLabel) {
      btn.dataset.originalLabel = btn.textContent.trim();
    }
    btn.textContent = validAdmin ? 'Keluar Bendahara' : btn.dataset.originalLabel;
  });
}

// 4. BUKA / TUTUP MODAL LOGIN
function openLoginModal() {
  const modal = document.getElementById('login-modal');
  if (!modal) {
    notify('Elemen #login-modal belum ada di index.html.', true);
    return;
  }
  setLoginError('');
  modal.style.display = 'flex';
  modal.setAttribute('aria-hidden', 'false');

  const emailInput = document.getElementById('login-email');
  if (emailInput) setTimeout(() => emailInput.focus(), 50);
}

function closeLoginModal() {
  const modal = document.getElementById('login-modal');
  if (!modal) return;
  modal.style.display = 'none';
  modal.setAttribute('aria-hidden', 'true');
  setLoginError('');
}

// 5. AKSI LOGIN, LOGOUT & OVERRIDE toggleAdminMode() DARI PROTOTYPE
async function handleLoginSubmit(event) {
  event.preventDefault();
  setLoginError('');

  if (!sb) {
    setLoginError('Konfigurasi Supabase di app.js belum diisi dengan benar.');
    return;
  }

  const emailEl = document.getElementById('login-email');
  const passwordEl = document.getElementById('login-password');
  const submitBtn = document.getElementById('login-submit-btn');

  const email = emailEl ? emailEl.value.trim() : '';
  const password = passwordEl ? passwordEl.value : '';

  if (!email || !password) {
    setLoginError('Email dan password wajib diisi.');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Memproses...';
  }

  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });

    if (error) {
      setLoginError(translateAuthError(error.message));
      return;
    }

    if (!isAllowedAdmin(data.user)) {
      await sb.auth.signOut();
      setLoginError('Akun ini tidak memiliki akses bendahara.');
      return;
    }

    if (passwordEl) passwordEl.value = '';
    closeLoginModal();
    applyAdminUI(data.user);
    notify('Berhasil login sebagai Bendahara.');

    await loadLiveData();
  } catch (err) {
    setLoginError(translateAuthError(err?.message));
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Masuk';
    }
  }
}

async function logoutAdmin() {
  if (!sb) {
    applyAdminUI(null);
    return;
  }

  const { error } = await sb.auth.signOut();
  if (error) {
    notify('Gagal logout: ' + error.message, true);
    return;
  }

  applyAdminUI(null);
  notify('Berhasil keluar. Tampilan kembali ke mode Anggota (read-only).');
  await loadLiveData();
}

// Menimpa toggleAdminMode() lama supaya tombol di index.html langsung pakai Auth asli
function toggleAdminMode() {
  if (window.sikeraIsAdmin) {
    if (confirm('Keluar dari mode Bendahara?')) {
      logoutAdmin();
    }
  } else {
    openLoginModal();
  }
}

window.openLoginModal = openLoginModal;
window.closeLoginModal = closeLoginModal;
window.logoutAdmin = logoutAdmin;
window.toggleAdminMode = toggleAdminMode;

// 6. CEK SESI LOGIN SAAT HALAMAN DIBUKA / DI-REFRESH (F5)
async function initAuth() {
  // Default aman: sembunyikan tombol admin sebelum sesi terverifikasi
  applyAdminUI(null);

  if (!sb) {
    console.warn('[SIKERA] Isi SUPABASE_URL dan SUPABASE_ANON_KEY di bagian atas app.js.');
    return;
  }

  const { data, error } = await sb.auth.getSession();
  if (error) {
    console.error('[SIKERA] Gagal membaca sesi login:', error.message);
  } else {
    const user = data?.session?.user || null;
    if (user && !isAllowedAdmin(user)) {
      await sb.auth.signOut();
      applyAdminUI(null);
    } else {
      applyAdminUI(user);
    }
  }

  // Pantau perubahan status login/logout/token refresh secara otomatis
  sb.auth.onAuthStateChange((_event, session) => {
    applyAdminUI(session?.user || null);
  });
}

// 7. TARIK DATA LIVE (READ-ONLY) DARI SUPABASE
async function loadLiveData() {
  if (!sb) return null;

  try {
    const [
      pengaturanRes,
      kategoriRes,
      anggotaRes,
      kasRes,
      transaksiRes
    ] = await Promise.all([
      sb.from('pengaturan_ukm').select('*').eq('id', 1).maybeSingle(),
      sb.from('kategori').select('*'),
      sb.from('anggota').select('*'),
      sb.from('kas_bulanan').select('*'),
      sb.from('transaksi').select('*')
    ]);

    const errors = [
      pengaturanRes.error && `pengaturan_ukm: ${pengaturanRes.error.message}`,
      kategoriRes.error && `kategori: ${kategoriRes.error.message}`,
      anggotaRes.error && `anggota: ${anggotaRes.error.message}`,
      kasRes.error && `kas_bulanan: ${kasRes.error.message}`,
      transaksiRes.error && `transaksi: ${transaksiRes.error.message}`
    ].filter(Boolean);

    if (errors.length > 0) {
      console.error('[SIKERA] Ada kendala saat memuat tabel:', errors);
      notify('Sebagian data Supabase gagal dimuat. Cek Console (F12).', true);
    }

    window.sikeraData = {
      pengaturan: pengaturanRes.data || null,
      kategori: kategoriRes.data || [],
      anggota: anggotaRes.data || [],
      kasBulanan: kasRes.data || [],
      transaksi: transaksiRes.data || []
    };

    console.log('[SIKERA] Data live berhasil dimuat:', {
      pengaturan: window.sikeraData.pengaturan,
      kategori: window.sikeraData.kategori.length,
      anggota: window.sikeraData.anggota.length,
      kasBulanan: window.sikeraData.kasBulanan.length,
      transaksi: window.sikeraData.transaksi.length
    });

    // Sinyal ke index.html ketika kita sambungkan grafik & tabel nanti
    window.dispatchEvent(new CustomEvent('sikera:data-loaded', { detail: window.sikeraData }));
    if (typeof window.onSikeraDataLoaded === 'function') {
      window.onSikeraDataLoaded(window.sikeraData);
    }

    return window.sikeraData;
  } catch (err) {
    console.error('[SIKERA] Error tak terduga saat loadLiveData:', err);
    notify('Gagal memuat data dari Supabase.', true);
    return null;
  }
}

window.sikeraLoadLiveData = loadLiveData;

// 8. JALANKAN SAAT HALAMAN SIAP
document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('login-form');
  if (form) form.addEventListener('submit', handleLoginSubmit);

  const cancelBtn = document.getElementById('login-cancel-btn');
  if (cancelBtn) cancelBtn.addEventListener('click', closeLoginModal);

  const modal = document.getElementById('login-modal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeLoginModal();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLoginModal();
  });

  await initAuth();
  await loadLiveData();
});