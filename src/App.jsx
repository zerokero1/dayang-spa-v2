import React, { useEffect, useState, Suspense, lazy } from 'react';
import { OUTLETS } from './lib/constants';
import { listenAuthState, logout } from './lib/authService';
import { startAutoFreeTicker, stopAutoFreeTicker } from './lib/autoFreeService';
import { logOfficeLogin, OFFICE_EMAIL } from './lib/logActivityService';
import { useUnpaid } from './lib/useUnpaid';
import ReservationReminder from './components/ReservationReminder';
import UnpaidReminder from './components/UnpaidReminder';
import KasirBeranda from './components/KasirBeranda';
import ErrorBoundary from './components/ErrorBoundary';
import OfflineBanner from './components/OfflineBanner';
import LoginPage from './pages/LoginPage';
import './styles.css';
import './styles-laporan.css';
import './styles-ui.css';

const KasirPage = lazy(() => import('./pages/KasirPage'));
const AbsensiPage = lazy(() => import('./pages/AbsensiPage'));
const LaporanPage = lazy(() => import('./pages/LaporanPage'));
const StokPage = lazy(() => import('./pages/StokPage'));
const StatusTerapisPage = lazy(() => import('./pages/StatusTerapisPage'));
const ReservasiPage = lazy(() => import('./pages/ReservasiPage'));
const KelolaTerapisPage = lazy(() => import('./pages/KelolaTerapisPage'));
const LaporanAbsensiPage = lazy(() => import('./pages/LaporanAbsensiPage'));
const JadwalMingguanPage = lazy(() => import('./pages/JadwalMingguanPage'));
const LaporanInventoryPage = lazy(() => import('./pages/LaporanInventoryPage'));
const LaporanBelumDitandaiPage = lazy(() => import('./pages/LaporanBelumDitandaiPage'));
const AmbilOrderPage = lazy(() => import('./pages/AmbilOrderPage'));
const StrukPage = lazy(() => import('./pages/StrukPage'));
const RingkasanTransaksiPage = lazy(() => import('./pages/RingkasanTransaksiPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const KoreksiBookingPage = lazy(() => import('./pages/KoreksiBookingPage'));
const EditOncallPage = lazy(() => import('./pages/EditOncallPage'));
const OvertimePage = lazy(() => import('./pages/OvertimePage'));
const LaporanOvertimePage = lazy(() => import('./pages/LaporanOvertimePage'));
const LaporanPemakaianStokPage = lazy(() => import('./pages/LaporanPemakaianStokPage'));
const DashboardTerapisPage = lazy(() => import('./pages/DashboardTerapisPage'));
const LogAktivitasPage = lazy(() => import('./pages/LogAktivitasPage'));
const OncallPage = lazy(() => import('./pages/OncallPage'));
const LaporanProduksiPage = lazy(() => import('./pages/LaporanProduksiPage'));
const OrderStockPage = lazy(() => import('./pages/OrderStockPage'));
const LaporanDiskonPage = lazy(() => import('./pages/LaporanDiskonPage'));
const SlipGajiPage = lazy(() => import('./pages/SlipGajiPage'));
const StaffRekeningPage = lazy(() => import('./pages/StaffRekeningPage'));
const TransaksiTerapisPage = lazy(() => import('./pages/TransaksiTerapisPage'));
const RevenueSementaraPage = lazy(() => import('./pages/RevenueSementaraPage'));
const PemeriksaanSistemPage = lazy(() => import('./pages/PemeriksaanSistemPage'));
const SupervisorPage = lazy(() => import('./pages/SupervisorPage'));
const PeriksaKomisiPage = lazy(() => import('./pages/PeriksaKomisiPage'));
const LaporanKeseluruhanPage = lazy(() => import('./pages/LaporanKeseluruhanPage'));
const KelolaTreatmentPage = lazy(() => import('./pages/KelolaTreatmentPage'));

const PAGES = {
  kasir: { label: 'Kasir', icon: '🧾', Component: KasirPage },
  oncall: { label: 'Oncall', icon: '🏨', Component: OncallPage },
  ambilOrder: { label: 'Ambil Order', icon: '🛍️', Component: AmbilOrderPage, global: true, roles: ['order_taker'] },
  ringkasan: { label: 'Ringkasan Transaksi', icon: '📊', Component: RingkasanTransaksiPage, global: true },
  dashboard: { label: 'Dashboard', icon: '📈', Component: DashboardPage, global: true },
  struk: { label: 'Struk', icon: '🧾', Component: StrukPage },
  reservasi: { label: 'Reservasi', icon: '🗓️', Component: ReservasiPage },
  status: { label: 'Payment & List', icon: '💆', Component: StatusTerapisPage, global: true },
  absensi: { label: 'Absensi', icon: '✅', Component: AbsensiPage },
  // "inventory" dan "minyak" sengaja disimpan sebagai alias tersembunyi supaya
// tautan lama / tombol di halaman lain tetap membuka halaman yang sama, tapi
// dengan tab yang sesuai. Keduanya tidak muncul di menu.
  inventory: { label: 'Inventory', icon: '📦', Component: StokPage, hidden: true, props: { initialTab: 'item' } },
  minyak: { label: 'Stok Minyak', icon: '🫗', Component: StokPage, hidden: true, props: { initialTab: 'minyak' } },
  // Halaman stok gabungan: minyak dan produk treatment satu tempat.
  stok: { label: 'Stok', icon: '🫗', Component: StokPage },
  orderStock: { label: 'Order Stok', icon: '📦', Component: OrderStockPage, global: true },
  laporan: { label: 'Laporan Keuangan', icon: '💰', Component: LaporanPage },
  laporanKeseluruhan: { label: 'Laporan Keseluruhan', icon: '📚', Component: LaporanKeseluruhanPage, global: true, officeOnly: true },
  laporanAbsensi: { label: 'Laporan Absensi', icon: '📋', Component: LaporanAbsensiPage, global: true },
  jadwalMingguan: { label: 'Jadwal Mingguan', icon: '🗓️', Component: JadwalMingguanPage, global: true },
  laporanInventory: { label: 'Laporan Inventory', icon: '📦', Component: LaporanInventoryPage, global: true },
  belumDitandai: { label: 'Belum Ditandai Lunas', icon: '🚩', Component: LaporanBelumDitandaiPage, global: true },
  laporanDiskon: { label: 'Laporan Diskon', icon: '🏷️', Component: LaporanDiskonPage, global: true },
  slipGaji: { label: 'Slip Gaji', icon: '💵', Component: SlipGajiPage, global: true, officeOnly: true },
  staffRekening: { label: 'Staff Rekening', icon: '🏦', Component: StaffRekeningPage, global: true, officeOnly: true },
  transaksiTerapis: { label: 'Transaksi Terapis', icon: '🔍', Component: TransaksiTerapisPage, global: true, officeOnly: true },
  revenueSementara: { label: 'Revenue Sementara', icon: '📊', Component: RevenueSementaraPage, global: true },
  pemeriksaanSistem: { label: 'Pemeriksaan Sistem', icon: '🔎', Component: PemeriksaanSistemPage, global: true, officeOnly: true },
  supervisor: { label: 'Supervisor', icon: '🛡️', Component: SupervisorPage, global: true, officeOnly: true },
  kelolaTerapis: { label: 'Kelola Terapis', icon: '👥', Component: KelolaTerapisPage, global: true, adminOnly: true },
  // Katalog treatment global. Sengaja tanpa adminOnly/officeOnly/roles supaya
  // semua role, termasuk order_taker, tetap bisa membukanya.
  kelolaTreatment: { label: 'Kelola Treatment', icon: '💆', Component: KelolaTreatmentPage, global: true },
  koreksiBooking: { label: 'Koreksi Booking', icon: '✏️', Component: KoreksiBookingPage, global: true, officeOnly: true },
  koreksiOncall: { label: 'Koreksi Oncall', icon: '🏨', Component: EditOncallPage, global: true, officeOnly: true },
  overtime: { label: 'Overtime', icon: '⏱️', Component: OvertimePage, global: true, officeOnly: true },
  laporanOvertime: { label: 'Laporan Overtime', icon: '🕐', Component: LaporanOvertimePage, global: true },
  laporanPemakaianStok: { label: 'Laporan Produk', icon: '📉', Component: LaporanPemakaianStokPage, global: true },
  dashboardTerapis: { label: 'Dashboard Terapis', icon: '🧑‍⚕️', Component: DashboardTerapisPage, global: true },
  laporanProduksi: { label: 'Laporan Produksi', icon: '🎯', Component: LaporanProduksiPage, global: true },
  logAktivitas: { label: 'Log Aktivitas', icon: '📜', Component: LogAktivitasPage, global: true, officeOnly: true },
  periksaKomisi: { label: 'Periksa Komisi', icon: '💰', Component: PeriksaKomisiPage, global: true, officeOnly: true },
  staffRekening: { label: 'Staff Rekening', icon: '🏦', Component: StaffRekeningPage, global: true, officeOnly: true }
};

// Pengelompokan menu sidebar. Sebagian besar halaman dalam daftar PAGES
// adalah laporan, sehingga menu.flatten (30+ item berderet) sulit dipindai.
// Label grup di sini hanya mengubah TAMPILAN, bukan hak akses: halaman yang
// tidak lolos filter peran tetap disembunyikan seperti sebelumnya.
const NAV_GROUPS = [
  { label: 'Operasional', keys: ['kasir', 'oncall', 'ambilOrder', 'reservasi', 'status', 'struk', 'dashboard', 'ringkasan'] },
  { label: 'Terapis & Absensi', keys: ['absensi', 'dashboardTerapis', 'kelolaTerapis', 'overtime'] },
  { label: 'Stok', keys: ['stok', 'orderStock', 'kelolaTreatment'] },
  { label: 'Laporan', keys: ['laporan', 'laporanAbsensi', 'laporanInventory', 'laporanOvertime', 'laporanPemakaianStok', 'laporanProduksi', 'laporanDiskon', 'jadwalMingguan', 'laporanKeseluruhan', 'revenueSementara', 'belumDitandai', 'slipGaji', 'staffRekening', 'periksaKomisi', 'transaksiTerapis', 'logAktivitas'] },
  { label: 'Sistem', keys: ['koreksiBooking', 'koreksiOncall', 'pemeriksaanSistem', 'supervisor'] }
];

// Role yang hanya boleh melihat sebagian halaman (staff order-taking).
// Semua role lain (admin_pusat, kasir) tetap melihat semua halaman seperti biasa,
// KECUALI halaman yang secara eksplisit dibatasi ke role tertentu lewat "roles".
const RESTRICTED_ROLE_PAGES = {
  order_taker: ['ambilOrder', 'status', 'ringkasan', 'kelolaTreatment']
};

const ROLE_LABEL = {
  admin_pusat: 'Admin Pusat',
  kasir: 'Kasir',
  order_taker: 'Order Taker'
};

/* ============================================================
   MODE KASIR (layar sederhana)
   Akun kasir tidak lagi melihat sidebar panjang berisi banyak
   menu. Mereka mendapat Beranda berisi tombol besar + 4 tab bawah.
   Semua halaman tetap memakai komponen yang sama, jadi functionality
   tidak berubah sama sekali.
   ============================================================ */
const KASIR_HOME_TILES = [
  { key: 'kasir', icon: '➕', title: 'Catat Pesanan Baru', sub: 'Tamu datang / jalan', primary: true },
  { key: 'status', icon: '💳', title: 'Bayar & Terapis', sub: 'Tagihan belum lunas · status terapis', badge: true },
  { key: 'oncall', icon: '🏨', title: 'Oncall', sub: 'Massage ke hotel' },
  { key: 'reservasi', icon: '🗓️', title: 'Reservasi', sub: 'Check-in tamu' },
  { key: 'struk', icon: '🧾', title: 'Struk', sub: 'Cetak / ulang struk' },
  { key: 'revenueSementara', icon: '📊', title: 'Revenue Sementara', sub: 'Omzet berjalan hari ini' },
  { key: 'absensi', icon: '✅', title: 'Absensi', sub: 'Hadir / izin terapis' }
];

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [activeOutlet, setActiveOutlet] = useState(null);
  const [activePage, setActivePage] = useState('kasir');
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const unsub = listenAuthState((u, p) => {
      setUser(u);
      setProfile(p);
      setAuthLoading(false);
      if (p) {
        setActiveOutlet(p.role === 'kasir' ? p.outletId : OUTLETS[0].id);
        if (p.role === 'kasir') setActivePage('beranda');
        else if (RESTRICTED_ROLE_PAGES[p.role]) {
          setActivePage(RESTRICTED_ROLE_PAGES[p.role][0]);
        }
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (user) startAutoFreeTicker(30000);
    else stopAutoFreeTicker();
    return () => stopAutoFreeTicker();
  }, [user]);

  useEffect(() => {
    if (user && (user.email || '').trim().toLowerCase() === OFFICE_EMAIL) logOfficeLogin();
  }, [user]);

  // Dipanggil SELALU (di atas semua return bersyarat) demi aturan hooks React.
  const unpaidScopeOutlet = user && profile && profile.role !== 'admin_pusat' ? (profile.outletId || activeOutlet || null) : null;
  const { count: unpaidCount, overdue: overdueCount } = useUnpaid(unpaidScopeOutlet, !!(user && profile));

  if (authLoading) return <div className="app"><p>Memuat...</p></div>;
  if (!user) return <LoginPage />;
  if (!profile) {
    return (
      <div className="app">
        <p>Akun Anda belum diberi akses (role/outlet). Hubungi admin pusat.</p>
        <button onClick={logout}>Keluar</button>
      </div>
    );
  }

  const isAdminPusat = profile.role === 'admin_pusat';
  const isOffice = (user.email || '').trim().toLowerCase() === OFFICE_EMAIL;
  const visibleOutlets = isAdminPusat ? OUTLETS : OUTLETS.filter((o) => o.id === profile.outletId);
  const currentPage = PAGES[activePage];
  const allowedKeys = RESTRICTED_ROLE_PAGES[profile.role] || null;
  const visiblePageEntries = Object.entries(PAGES).filter(([key, p]) => {
    if (p.hidden) return false;
    if (p.adminOnly && !isAdminPusat) return false;
    if (p.officeOnly && !isOffice) return false;
    if (p.roles && !p.roles.includes(profile.role)) return false;
    if (allowedKeys && !allowedKeys.includes(key)) return false;
    return true;
  });

  // Susun menu sidebar per grup. Halaman yang tidak masuk grup mana pun
  // tetap ditampilkan di grup "Lainnya" supaya tidak ada menu hilang.
  const groupedNav = NAV_GROUPS
    .map((g) => ({ label: g.label, entries: visiblePageEntries.filter(([key]) => g.keys.includes(key)) }))
    .filter((g) => g.entries.length > 0);
  const knownKeys = NAV_GROUPS.flatMap((g) => g.keys);
  const restEntries = visiblePageEntries.filter(([key]) => !knownKeys.includes(key));
  if (restEntries.length > 0) groupedNav.push({ label: 'Lainnya', entries: restEntries });

  const userName = profile.name || user.email || 'Pengguna';
  const roleLabel = ROLE_LABEL[profile.role] || profile.role;
  const activeOutletName = OUTLETS.find((o) => o.id === activeOutlet)?.name || activeOutlet;

  // ===== Akun kasir: layar sederhana (tombol besar + tab bawah) =====
  if (profile.role === 'kasir') {
    const homeKeys = KASIR_HOME_TILES.map((t) => t.key);
    const morePages = visiblePageEntries
      .filter(([key]) => !homeKeys.includes(key))
      .map(([key, p]) => ({ key, icon: p.icon, label: p.label }));
    // Saat halaman dibuka dari "Lainnya", tab Lainnya harus tetap terlihat aktif
    // supaya pengguna tahu sedang di mana.
    const moreActive = morePages.some((p) => p.key === activePage);

    const openPage = (key) => {
      setActivePage(key);
      setMoreOpen(false);
      window.scrollTo({ top: 0 });
    };

    return (
      <div className="kasir-shell">
        <div className="shell-top">
          <OfflineBanner />
          <header className="kasir-top">
            <div className="kasir-top-left">
              <span className="kasir-top-logo">🫧</span>
              <span className="kasir-top-text">
                <strong>Dayang Spa</strong>
                <small>Mode Kasir · {activeOutletName}</small>
              </span>
            </div>
            <div className="kasir-top-right">
              <span className="kasir-user">{userName}</span>
              <button className="kasir-logout" onClick={logout} title="Keluar">⎋</button>
            </div>
          </header>
        </div>

        <main className={overdueCount > 0 ? 'kasir-content has-banner' : 'kasir-content'}>
          {activePage === 'beranda' ? (
            <KasirBeranda
              userName={userName}
              outletName={activeOutletName}
              tiles={KASIR_HOME_TILES}
              unpaidCount={unpaidCount}
              overdueCount={overdueCount}
              onOpen={openPage}
            />
          ) : (
            <Suspense fallback={<div className="page-loading">Memuat halaman…</div>}>
              <div className="kasir-subhead">
                <button className="kasir-back" onClick={() => openPage('beranda')} title="Kembali ke Beranda">←</button>
                <span>{currentPage ? currentPage.label : ''}</span>
              </div>
              <ErrorBoundary
                key={activePage}
                title={currentPage ? `Halaman ${currentPage.label} gagal dibuka` : 'Halaman gagal dibuka'}
                onReset={() => openPage('beranda')}
              >
                {currentPage && currentPage.Component && (
                  <currentPage.Component outletId={activeOutlet} active={true} isOffice={isOffice} user={user} profile={profile} onOpen={openPage} {...(currentPage.props || {})} />
                )}
              </ErrorBoundary>
            </Suspense>
          )}
        </main>

        <nav className="kasir-nav">
          <button
            className={activePage === 'beranda' ? 'active' : ''}
            aria-current={activePage === 'beranda' ? 'page' : undefined}
            onClick={() => openPage('beranda')}
          >
            <span className="ni">🏠</span>Beranda
          </button>
          <button
            className={activePage === 'kasir' ? 'active' : ''}
            aria-current={activePage === 'kasir' ? 'page' : undefined}
            onClick={() => openPage('kasir')}
          >
            <span className="ni">➕</span>Pesanan
          </button>
          <button
            className={activePage === 'status' ? 'active' : ''}
            aria-current={activePage === 'status' ? 'page' : undefined}
            onClick={() => openPage('status')}
          >
            <span className="ni">💳</span>Bayar
            {unpaidCount > 0 && (
              <span className={overdueCount > 0 ? 'dot overdue' : 'dot'}>{unpaidCount}</span>
            )}
          </button>
          <button
            className={(moreOpen || moreActive) ? 'active' : ''}
            aria-current={moreActive ? 'page' : undefined}
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(!moreOpen)}
          >
            <span className="ni">☰</span>Lainnya
          </button>
        </nav>

        {moreOpen && (
          <>
            <div className="kasir-more-backdrop" onClick={() => setMoreOpen(false)} />
            <div className="kasir-more" role="dialog" aria-modal="true" aria-label="Menu lainnya">
              <div className="kasir-more-head">
                <h3>Menu lainnya</h3>
                <button
                  className="kasir-more-close"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Tutup menu lainnya"
                  title="Tutup"
                >
                  ✕
                </button>
              </div>
              <div className="kasir-more-grid">
                {morePages.map((p) => (
                  <button key={p.key} onClick={() => openPage(p.key)}>
                    <span>{p.icon}</span>
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <UnpaidReminder count={unpaidCount} overdue={overdueCount} onOpen={() => openPage('status')} />
        <ReservationReminder outletId={activeOutlet} onOpen={() => openPage('reservasi')} />
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* ===== Sidebar navigasi ===== */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="sidebar-logo">🫧</span>
          <span className="sidebar-brand-text">
            <strong>Dayang Spa</strong>
            <small>Sistem Manajemen</small>
          </span>
        </div>
        <nav className="sidebar-nav">
          {groupedNav.map((g) => (
            <div key={g.label} className="nav-group">
              <div className="nav-group-label">{g.label}</div>
              {g.entries.map(([key, p]) => (
                <button
                  key={key}
                  className={activePage === key ? 'nav-item active' : 'nav-item'}
                  aria-current={activePage === key ? 'page' : undefined}
                  onClick={() => setActivePage(key)}
                >
                  <span className="nav-icon">{p.icon}</span>
                  <span className="nav-label">{p.label}</span>
                  {key === 'status' && unpaidCount > 0 && (
                    <span className={overdueCount > 0 ? 'nav-badge overdue' : 'nav-badge'}>
                      {unpaidCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-user">
          <div className="avatar">{userName.charAt(0).toUpperCase()}</div>
          <div className="sidebar-user-text">
            <strong>{userName}</strong>
            <small>{roleLabel}</small>
          </div>
          <button className="logout-btn" onClick={logout} title="Keluar">⎋ <span className="logout-label">Keluar</span></button>
        </div>
      </aside>

      {/* ===== Area utama ===== */}
      <div className="main-area">
        <div className="shell-top">
          <OfflineBanner />
          <header className="topbar">
            <div className="topbar-title">
              <h1>{currentPage.label}</h1>
              {!currentPage.global && visibleOutlets.length > 1 && (
                <span className="outlet-switch">
                  {visibleOutlets.map((o) => (
                    <button
                      key={o.id}
                      className={activeOutlet === o.id ? 'chip active' : 'chip'}
                      onClick={() => setActiveOutlet(o.id)}
                    >
                      {o.name}
                    </button>
                  ))}
                </span>
              )}
            </div>
            {!currentPage.global && (
              <span className="topbar-outlet-label">Outlet: {activeOutletName}</span>
            )}
          </header>
        </div>

        <main className={overdueCount > 0 ? 'content has-banner' : 'content'}>
          <Suspense fallback={<div className="page-loading">Memuat halaman…</div>}>
            <ErrorBoundary
              key={activePage}
              title={currentPage ? `Halaman ${currentPage.label} gagal dibuka` : 'Halaman gagal dibuka'}
              onReset={() => setActivePage('kasir')}
            >
              {currentPage && currentPage.Component && (
                <currentPage.Component outletId={activeOutlet} active={true} isOffice={isOffice} user={user} profile={profile} onOpen={(k) => setActivePage(k)} {...(currentPage.props || {})} />
              )}
            </ErrorBoundary>
          </Suspense>
        </main>
      </div>

      <UnpaidReminder count={unpaidCount} overdue={overdueCount} onOpen={() => setActivePage('status')} />
      <ReservationReminder outletId={activeOutlet} onOpen={() => setActivePage('reservasi')} />
    </div>
  );
}
