import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Download,
  FileText,
  FolderOpen,
  GraduationCap,
  History,
  LayoutDashboard,
  Menu,
  Package,
  Search,
  Settings,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BosBudgetPlan,
  BosMonthlyClosure,
  ChangeLogEntry,
  KelasLevel,
  ModuleKey,
  RecoveryBundle,
  RkasItem,
  RkasPendapatanInfo,
  SchoolDatabase,
} from './types/school';
import {
  buildRecoveryBundle,
  loadWorkspace,
  makeId,
  persistWorkspace,
  recordMutation,
  type WorkspaceState,
} from './lib/localStore';
import { createEmptyDatabase, normalizeSchoolDatabase } from './lib/emptyTemplate';
import { todayIso } from './lib/formatters';
import { ProfilBadge, SchoolCrest } from './components/SchoolCrest';
import { DashboardView } from './components/DashboardView';
import { StudentsView } from './components/StudentsView';
import { PtkView } from './components/PtkView';
import { ScheduleView } from './components/ScheduleView';
import { AttendanceView } from './components/AttendanceView';
import { GradesRaporView } from './components/GradesRaporView';
import { BosView } from './components/BosView';
import { InventoryView } from './components/InventoryView';
import { LettersView } from './components/LettersView';
import { CalendarView, SettingsView } from './components/CalendarSettingsView';
import { ChangeLogView } from './components/ChangeLogView';
import { ImportView } from './components/ImportView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallBanner';

interface NavItem {
  key: ModuleKey;
  label: string;
  group: 'Utama' | 'Akademik' | 'Tata Usaha';
  icon: typeof LayoutDashboard;
  activeBg: string;
  activeIcon: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Beranda',
    group: 'Utama',
    icon: LayoutDashboard,
    activeBg: 'bg-teal-50 text-teal-900 font-semibold border border-teal-200/70',
    activeIcon: 'text-teal-700',
  },
  {
    key: 'siswa',
    label: 'Data Siswa',
    group: 'Akademik',
    icon: Users,
    activeBg: 'bg-sky-50 text-sky-900 font-semibold border border-sky-200/70',
    activeIcon: 'text-sky-700',
  },
  {
    key: 'ptk',
    label: 'Guru & PTK',
    group: 'Akademik',
    icon: UserCog,
    activeBg: 'bg-indigo-50 text-indigo-900 font-semibold border border-indigo-200/70',
    activeIcon: 'text-indigo-700',
  },
  {
    key: 'jadwal',
    label: 'Jadwal & Mapel',
    group: 'Akademik',
    icon: BookOpen,
    activeBg: 'bg-violet-50 text-violet-900 font-semibold border border-violet-200/70',
    activeIcon: 'text-violet-700',
  },
  {
    key: 'absensi',
    label: 'Absensi Harian',
    group: 'Akademik',
    icon: ClipboardCheck,
    activeBg: 'bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200/70',
    activeIcon: 'text-emerald-700',
  },
  {
    key: 'nilai',
    label: 'Nilai & E-Rapor',
    group: 'Akademik',
    icon: GraduationCap,
    activeBg: 'bg-cyan-50 text-cyan-900 font-semibold border border-cyan-200/70',
    activeIcon: 'text-cyan-700',
  },
  {
    key: 'bos',
    label: 'Dana BOS & RKAS',
    group: 'Tata Usaha',
    icon: Wallet,
    activeBg: 'bg-amber-50 text-amber-900 font-semibold border border-amber-200/70',
    activeIcon: 'text-amber-700',
  },
  {
    key: 'inventaris',
    label: 'Inventaris Sarpras',
    group: 'Tata Usaha',
    icon: Package,
    activeBg: 'bg-orange-50 text-orange-900 font-semibold border border-orange-200/70',
    activeIcon: 'text-orange-700',
  },
  {
    key: 'surat',
    label: 'Persuratan Resmi',
    group: 'Tata Usaha',
    icon: FileText,
    activeBg: 'bg-teal-50 text-teal-900 font-semibold border border-teal-200/70',
    activeIcon: 'text-teal-700',
  },
  {
    key: 'kalender',
    label: 'Kalender Akademik',
    group: 'Tata Usaha',
    icon: CalendarDays,
    activeBg: 'bg-indigo-50 text-indigo-900 font-semibold border border-indigo-200/70',
    activeIcon: 'text-indigo-700',
  },
  {
    key: 'impor',
    label: 'Impor Word/PDF/Excel',
    group: 'Tata Usaha',
    icon: FolderOpen,
    activeBg: 'bg-indigo-50 text-indigo-900 font-semibold border border-indigo-200/70',
    activeIcon: 'text-indigo-700',
  },
  {
    key: 'riwayat',
    label: 'Catatan & Pemulihan',
    group: 'Tata Usaha',
    icon: History,
    activeBg: 'bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200/70',
    activeIcon: 'text-emerald-700',
  },
  {
    key: 'pengaturan',
    label: 'Profil & Pengaturan',
    group: 'Tata Usaha',
    icon: Settings,
    activeBg: 'bg-teal-50 text-teal-900 font-semibold border border-teal-200/70',
    activeIcon: 'text-teal-700',
  },
];

interface NavContextState {
  kelas?: KelasLevel;
  studentId?: string;
  ptkId?: string;
  assetId?: string;
  letterTemplate?: 'aktif' | 'mutasi' | 'tugas' | 'sarpras' | 'undangan';
  eventTitle?: string;
  eventDate?: string;
}

function normalizeImportedDatabase(rawDb: Partial<SchoolDatabase>): SchoolDatabase {
  const normalized = normalizeSchoolDatabase(rawDb);
  return {
    ...normalized,
    lastUpdated: new Date().toISOString(),
  };
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeMod, setActiveMod] = useState<ModuleKey>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    const param = new URLSearchParams(window.location.search).get('modul');
    if (param && NAV_ITEMS.some((item) => item.key === param)) {
      return param as ModuleKey;
    }
    return 'dashboard';
  });
  const [navCtx, setNavCtx] = useState<NavContextState>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  useEffect(() => {
    loadWorkspace()
      .then((ws) => {
        setWorkspace(ws);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message || 'Gagal memuat penyimpanan lokal browser.');
        setLoading(false);
      });
  }, []);

  const db = workspace?.database ?? null;

  function navigateTo(mod: ModuleKey, ctx: NavContextState = {}) {
    setNavCtx(ctx);
    setActiveMod(mod);
    setMobileMenuOpen(false);
    setGlobalSearch('');
  }

  async function commitChange(
    updater: (currentDb: SchoolDatabase) => SchoolDatabase,
    meta: { modul: string; aksi: ChangeLogEntry['aksi']; ringkasan: string }
  ) {
    if (!workspace) return;
    const nextDb = updater(workspace.database);
    const updatedWs = await recordMutation(workspace, nextDb, meta);
    setWorkspace(updatedWs);
  }

  async function handleExportRecoveryBundle() {
    if (!workspace) return;
    const bundle = buildRecoveryBundle(workspace);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (workspace.database.profile.namaSekolah || 'sekolah')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `pemulihan-${slug}-${todayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const updated = await persistWorkspace({
      ...workspace,
      unexportedCount: 0,
    });
    setWorkspace(updated);
  }

  async function handleImportRecoveryBundle(raw: unknown) {
    if (!workspace || !raw || typeof raw !== 'object') {
      throw new Error('Format file pemulihan tidak dikenali.');
    }

    const obj = raw as Partial<RecoveryBundle> & Partial<SchoolDatabase>;
    let importedDb: SchoolDatabase;
    let importedLog: ChangeLogEntry[] = workspace.changeLog;

    if (obj.database && typeof obj.database === 'object' && obj.database.profile) {
      importedDb = normalizeImportedDatabase(obj.database);
      if (Array.isArray(obj.changeLog) && obj.changeLog.length > 0) {
        importedLog = obj.changeLog;
      }
    } else if (obj.profile && Array.isArray(obj.students)) {
      importedDb = normalizeImportedDatabase(obj);
    } else {
      throw new Error('Struktur JSON pemulihan tidak valid.');
    }

    const restoreEntry: ChangeLogEntry = {
      id: makeId('log'),
      timestamp: new Date().toISOString(),
      modul: 'Catatan & Pemulihan',
      aksi: 'Pulihkan',
      ringkasan: `Memulihkan seluruh data & bentuk aplikasi dari file JSON (${importedDb.profile.namaSekolah}, ${importedDb.students.length} siswa, ${importedDb.ptk.length} PTK).`,
      snapshot: JSON.stringify(importedDb),
    };

    const updated = await persistWorkspace({
      database: importedDb,
      changeLog: [restoreEntry, ...importedLog],
      unexportedCount: 0,
    });
    setWorkspace(updated);
  }

  async function handleRestoreSnapshot(entry: ChangeLogEntry) {
    if (!workspace || !entry.snapshot) return;
    const parsed = JSON.parse(entry.snapshot) as Partial<SchoolDatabase>;
    const restoredDb = normalizeImportedDatabase(parsed);
    const updated = await recordMutation(workspace, restoredDb, {
      modul: 'Catatan & Pemulihan',
      aksi: 'Pulihkan',
      ringkasan: `Mengembalikan isi aplikasi ke titik catatan: "${entry.ringkasan}"`,
    });
    setWorkspace(updated);
  }

  // Global cross-module quick search
  const searchResults = useMemo(() => {
    if (!db) return [];
    const q = globalSearch.trim().toLowerCase();
    if (q.length < 2) return [];

    const results: Array<{ label: string; sub: string; mod: ModuleKey; ctx: NavContextState }> = [];

    for (const s of db.students) {
      if (s.nama.toLowerCase().includes(q) || s.nisn.includes(q)) {
        results.push({
          label: s.nama,
          sub: `Siswa Kelas ${s.kelas} · NISN ${s.nisn || '-'}`,
          mod: 'siswa',
          ctx: { kelas: s.kelas },
        });
      }
    }
    for (const p of db.ptk) {
      if (p.nama.toLowerCase().includes(q) || p.nip.includes(q)) {
        results.push({
          label: p.nama,
          sub: `PTK · ${p.jabatan}`,
          mod: 'ptk',
          ctx: {},
        });
      }
    }
    for (const l of db.letters) {
      if (l.perihal.toLowerCase().includes(q) || l.nomorSurat.toLowerCase().includes(q)) {
        results.push({
          label: l.perihal,
          sub: `Surat · ${l.nomorSurat}`,
          mod: 'surat',
          ctx: {},
        });
      }
    }
    for (const i of db.inventory) {
      if (i.namaBarang.toLowerCase().includes(q) || i.kodeBarang.toLowerCase().includes(q)) {
        results.push({
          label: i.namaBarang,
          sub: `Inventaris · ${i.ruangan}`,
          mod: 'inventaris',
          ctx: {},
        });
      }
    }
    return results.slice(0, 8);
  }, [db, globalSearch]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <SchoolCrest className="w-12 h-12 mx-auto" />
          <p className="text-sm font-medium text-slate-600">Memuat Sistem Administrasi Sekolah...</p>
        </div>
      </div>
    );
  }

  if (error || !db || !workspace) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white border border-red-200 rounded-xl p-6 max-w-md text-center space-y-3">
          <p className="text-sm font-semibold text-red-700">Gagal memuat workspace lokal</p>
          <p className="text-xs text-slate-600">{error || 'Penyimpanan browser tidak tersedia.'}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg cursor-pointer"
          >
            Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  const activeNavItem = NAV_ITEMS.find((n) => n.key === activeMod) || NAV_ITEMS[0];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3 bg-gradient-to-r from-white to-teal-50/50">
        <SchoolCrest src={db.profile.logoSekolahDataUrl} className="w-9 h-9 shrink-0" />
        <div className="min-w-0">
          <div className="text-sm font-bold text-slate-900 truncate font-display">
            {db.profile.namaSekolah || 'Administrasi Sekolah'}
          </div>
          <div className="text-[11px] text-slate-500 font-mono truncate">
            {db.profile.npsn ? `NPSN ${db.profile.npsn}` : 'Workspace Mandiri'}
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {(['Utama', 'Akademik', 'Tata Usaha'] as const).map((grp) => (
          <div key={grp}>
            <div className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400 tracking-wide">
              {grp}
            </div>
            <div className="space-y-0.5">
              {NAV_ITEMS.filter((i) => i.group === grp).map((item) => {
                const Icon = item.icon;
                const isActive = activeMod === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => navigateTo(item.key)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? item.activeBg
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? item.activeIcon : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.key === 'riwayat' && workspace.unexportedCount > 0 && (
                      <span className="text-[10px] font-mono tabular-nums text-amber-700 font-semibold">
                        {workspace.unexportedCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-1">
        <div className="font-medium text-slate-700">
          TA {db.profile.tahunPelajaran} · {db.profile.semester}
        </div>
        <div className="truncate">
          {db.profile.kecamatan || db.profile.kabupaten
            ? `${db.profile.kecamatan ? `Kec. ${db.profile.kecamatan}` : ''}${
                db.profile.kecamatan && db.profile.kabupaten ? ', ' : ''
              }${db.profile.kabupaten ? `Kab. ${db.profile.kabupaten}` : ''}`
            : 'Data tersimpan lokal per perangkat'}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block shrink-0">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="relative z-10">{SidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="absolute top-3 right-3 z-20 p-2 bg-white rounded-lg text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar: Breadcrumb Left, Search + Recovery + Year Right */}
        <header className="no-print bg-white border-b border-slate-200 px-4 lg:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {db.profile.namaSekolah || 'Administrasi Sekolah'}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-bold text-slate-900 truncate font-display">
                {activeNavItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative hidden md:block w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Cari siswa, guru, surat, aset..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600"
              />
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50">
                  {searchResults.map((res, idx) => (
                    <button
                      key={idx}
                      onClick={() => navigateTo(res.mod, res.ctx)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-0 cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-slate-900 truncate">{res.label}</div>
                      <div className="text-[11px] text-slate-500 truncate">{res.sub}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <PWAInstallButton compact />

            <button
              onClick={() => void handleExportRecoveryBundle()}
              title="Simpan file pemulihan permanen (.json)"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                workspace.unexportedCount > 0
                  ? 'bg-amber-50 border border-amber-300 text-amber-900 hover:bg-amber-100'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {workspace.unexportedCount > 0
                  ? `Arsipkan (${workspace.unexportedCount})`
                  : 'Arsip Pemulihan'}
              </span>
            </button>

            <button
              onClick={() => navigateTo('pengaturan')}
              className="hidden sm:inline-flex px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              {db.profile.tahunPelajaran} · {db.profile.semester}
            </button>

            <button
              onClick={() => navigateTo('pengaturan')}
              title="Logo Profil & Pengaturan Sekolah"
              className="p-0.5 rounded-full hover:ring-2 hover:ring-teal-500/40 transition-all cursor-pointer shrink-0"
            >
              <ProfilBadge src={db.profile.logoProfilDataUrl} className="w-8 h-8" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1400px] w-full mx-auto">
          {activeMod === 'dashboard' && (
            <DashboardView
              db={db}
              onNavigate={navigateTo}
              onUpdateProfile={async (profilePatch) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    profile: { ...prev.profile, ...profilePatch },
                  }),
                  {
                    modul: 'Beranda Sekolah',
                    aksi: 'Ubah',
                    ringkasan: profilePatch.fotoGuruBersamaDataUrl
                      ? 'Mengunggah Foto Dewan Guru dari File Manager di Beranda'
                      : 'Mengembalikan Foto Dewan Guru bawaan di Beranda',
                  }
                )
              }
              onUpdatePtkPhoto={async (ptkId, fotoDataUrl) => {
                const target = db.ptk.find((p) => p.id === ptkId);
                await commitChange(
                  (prev) => ({
                    ...prev,
                    ptk: prev.ptk.map((p) => (p.id === ptkId ? { ...p, fotoDataUrl } : p)),
                  }),
                  {
                    modul: 'Beranda Sekolah',
                    aksi: 'Ubah',
                    ringkasan: `Mengunggah foto guru ${target?.nama || ptkId} dari File Manager`,
                  }
                );
              }}
            />
          )}

          {activeMod === 'siswa' && (
            <StudentsView
              db={db}
              initialKelas={navCtx.kelas}
              onCreate={async (student) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    students: [...prev.students, { ...student, id: makeId('siswa') }],
                  }),
                  {
                    modul: 'Data Siswa',
                    aksi: 'Tambah',
                    ringkasan: `Menambah siswa: ${student.nama} (Kelas ${student.kelas}, NISN ${student.nisn || '-'})`,
                  }
                )
              }
              onBatchCreate={async (students, sourceName) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    students: [
                      ...prev.students,
                      ...students.map((s) => ({ ...s, id: makeId('siswa') })),
                    ],
                  }),
                  {
                    modul: 'Data Siswa',
                    aksi: 'Simpan Massal',
                    ringkasan: `Mengambil ${students.length} data siswa dari File Manager ("${sourceName}")`,
                  }
                )
              }
              onUpdate={async (id, patch) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    students: prev.students.map((s) => (s.id === id ? { ...s, ...patch } : s)),
                  }),
                  {
                    modul: 'Data Siswa',
                    aksi: 'Ubah',
                    ringkasan: `Memperbarui data siswa: ${patch.nama || db.students.find((s) => s.id === id)?.nama || id}`,
                  }
                )
              }
              onDelete={async (id) => {
                const target = db.students.find((s) => s.id === id);
                await commitChange(
                  (prev) => ({
                    ...prev,
                    students: prev.students.filter((s) => s.id !== id),
                    attendance: prev.attendance.filter((a) => a.studentId !== id),
                    grades: prev.grades.filter((g) => g.studentId !== id),
                    dailyGrades: prev.dailyGrades.filter((d) => d.studentId !== id),
                    raporNotes: prev.raporNotes.filter((n) => n.studentId !== id),
                  }),
                  {
                    modul: 'Data Siswa',
                    aksi: 'Hapus',
                    ringkasan: `Menghapus siswa: ${target?.nama || id} (beserta absensi & nilai terkait)`,
                  }
                );
              }}
              onNavigateWithAction={navigateTo}
            />
          )}

          {activeMod === 'ptk' && (
            <PtkView
              db={db}
              onCreate={async (ptk) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    ptk: [
                      ...prev.ptk.map((p) =>
                        ptk.waliKelas && p.waliKelas === ptk.waliKelas ? { ...p, waliKelas: '' as const } : p
                      ),
                      { ...ptk, id: makeId('ptk') },
                    ],
                  }),
                  {
                    modul: 'Guru & PTK',
                    aksi: 'Tambah',
                    ringkasan: `Menambah PTK: ${ptk.nama} (${ptk.jabatan}${ptk.waliKelas ? `, Wali Kelas ${ptk.waliKelas}` : ''})`,
                  }
                )
              }
              onUpdate={async (id, patch) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    ptk: prev.ptk.map((p) => {
                      if (p.id === id) return { ...p, ...patch };
                      if (patch.waliKelas && p.waliKelas === patch.waliKelas) {
                        return { ...p, waliKelas: '' };
                      }
                      return p;
                    }),
                  }),
                  {
                    modul: 'Guru & PTK',
                    aksi: 'Ubah',
                    ringkasan: `Memperbarui data PTK: ${patch.nama || db.ptk.find((p) => p.id === id)?.nama || id}`,
                  }
                )
              }
              onDelete={async (id) => {
                const target = db.ptk.find((p) => p.id === id);
                await commitChange(
                  (prev) => ({
                    ...prev,
                    ptk: prev.ptk.filter((p) => p.id !== id),
                    schedules: prev.schedules.filter((s) => s.ptkId !== id),
                  }),
                  {
                    modul: 'Guru & PTK',
                    aksi: 'Hapus',
                    ringkasan: `Menghapus PTK: ${target?.nama || id}`,
                  }
                );
              }}
              onNavigateLetterForPtk={navigateTo}
            />
          )}

          {activeMod === 'jadwal' && (
            <ScheduleView
              db={db}
              onCreateSchedule={async (slot) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    schedules: [
                      ...prev.schedules.filter(
                        (s) => !(s.kelas === slot.kelas && s.hari === slot.hari && s.jamKe === slot.jamKe)
                      ),
                      { ...slot, id: makeId('jad') },
                    ],
                  }),
                  {
                    modul: 'Jadwal & Mapel',
                    aksi: 'Tambah',
                    ringkasan: `Menetapkan jadwal Kelas ${slot.kelas} (${slot.hari}, Jam ke-${slot.jamKe})`,
                  }
                )
              }
              onDeleteSchedule={async (id) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    schedules: prev.schedules.filter((s) => s.id !== id),
                  }),
                  {
                    modul: 'Jadwal & Mapel',
                    aksi: 'Hapus',
                    ringkasan: 'Menghapus slot jadwal pelajaran',
                  }
                )
              }
              onCreateSubject={async (subj) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    subjects: [...prev.subjects, { ...subj, id: makeId('mapel') }],
                  }),
                  {
                    modul: 'Jadwal & Mapel',
                    aksi: 'Tambah',
                    ringkasan: `Menambah mata pelajaran: ${subj.nama} (${subj.kode})`,
                  }
                )
              }
              onDeleteSubject={async (id) => {
                const target = db.subjects.find((m) => m.id === id);
                await commitChange(
                  (prev) => ({
                    ...prev,
                    subjects: prev.subjects.filter((m) => m.id !== id),
                    schedules: prev.schedules.filter((s) => s.mapelId !== id),
                    grades: prev.grades.filter((g) => g.mapelId !== id),
                    dailyGrades: prev.dailyGrades.filter((d) => d.mapelId !== id),
                  }),
                  {
                    modul: 'Jadwal & Mapel',
                    aksi: 'Hapus',
                    ringkasan: `Menghapus mata pelajaran: ${target?.nama || id}`,
                  }
                );
              }}
            />
          )}

          {activeMod === 'absensi' && (
            <AttendanceView
              db={db}
              initialKelas={navCtx.kelas}
              onSaveStudentAttendance={async ({ tanggal, kelas, records }) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    attendance: [
                      ...prev.attendance.filter((a) => !(a.tanggal === tanggal && a.kelas === kelas)),
                      ...records.map((r) => ({
                        id: makeId('abs'),
                        tanggal,
                        kelas,
                        studentId: r.studentId,
                        status: r.status,
                        catatan: r.catatan,
                      })),
                    ],
                  }),
                  {
                    modul: 'Absensi Harian',
                    aksi: 'Simpan Massal',
                    ringkasan: `Menyimpan absensi siswa Kelas ${kelas} tanggal ${tanggal} (${records.length} siswa)`,
                  }
                )
              }
              onSaveTeacherAttendance={async ({ tanggal, records }) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    teacherAttendance: [
                      ...prev.teacherAttendance.filter((a) => a.tanggal !== tanggal),
                      ...records.map((r) => ({
                        id: makeId('abs-ptk'),
                        tanggal,
                        ptkId: r.ptkId,
                        status: r.status,
                        catatan: r.catatan,
                      })),
                    ],
                  }),
                  {
                    modul: 'Absensi Harian',
                    aksi: 'Simpan Massal',
                    ringkasan: `Menyimpan daftar hadir PTK tanggal ${tanggal} (${records.length} PTK)`,
                  }
                )
              }
            />
          )}

          {activeMod === 'nilai' && (
            <GradesRaporView
              db={db}
              initialKelas={navCtx.kelas}
              initialStudentId={navCtx.studentId}
              onSaveGrades={async (entries) =>
                commitChange(
                  (prev) => {
                    const nextGrades = [...prev.grades];
                    for (const entry of entries) {
                      const idx = nextGrades.findIndex(
                        (g) =>
                          g.studentId === entry.studentId &&
                          g.mapelId === entry.mapelId &&
                          g.tahunPelajaran === entry.tahunPelajaran &&
                          g.semester === entry.semester
                      );
                      if (idx >= 0) {
                        nextGrades[idx] = { ...nextGrades[idx], ...entry };
                      } else {
                        nextGrades.push({ ...entry, id: makeId('nil') });
                      }
                    }
                    return { ...prev, grades: nextGrades };
                  },
                  {
                    modul: 'Nilai & E-Rapor',
                    aksi: 'Simpan Massal',
                    ringkasan: `Menyimpan nilai Kurikulum Merdeka (${entries.length} entri nilai)`,
                  }
                )
              }
              onSaveRaporNote={async (note) =>
                commitChange(
                  (prev) => {
                    const nextNotes = [...prev.raporNotes];
                    const idx = nextNotes.findIndex(
                      (n) =>
                        n.studentId === note.studentId &&
                        n.tahunPelajaran === note.tahunPelajaran &&
                        n.semester === note.semester
                    );
                    if (idx >= 0) {
                      nextNotes[idx] = { ...nextNotes[idx], ...note };
                    } else {
                      nextNotes.push({ ...note, id: makeId('rapor') });
                    }
                    return { ...prev, raporNotes: nextNotes };
                  },
                  {
                    modul: 'Nilai & E-Rapor',
                    aksi: 'Ubah',
                    ringkasan: `Menyimpan catatan wali kelas & keputusan rapor untuk ${
                      db.students.find((s) => s.id === note.studentId)?.nama || 'siswa'
                    }`,
                  }
                )
              }
              onSaveDailyGrades={async (entries) =>
                commitChange(
                  (prev) => {
                    const nextDaily = [...prev.dailyGrades];
                    for (const entry of entries) {
                      const idx = nextDaily.findIndex(
                        (d) =>
                          d.studentId === entry.studentId &&
                          d.mapelId === entry.mapelId &&
                          d.tanggal === entry.tanggal &&
                          d.jenis === entry.jenis
                      );
                      if (idx >= 0) {
                        nextDaily[idx] = { ...nextDaily[idx], ...entry };
                      } else {
                        nextDaily.push({ ...entry, id: makeId('nh') });
                      }
                    }
                    return { ...prev, dailyGrades: nextDaily };
                  },
                  {
                    modul: 'Nilai & E-Rapor',
                    aksi: 'Simpan Massal',
                    ringkasan: `Menyimpan nilai harian Kelas ${entries[0]?.kelas || '-'} tanggal ${
                      entries[0]?.tanggal || '-'
                    } (${entries[0]?.jenis || 'Tugas'}, ${entries.length} siswa)`,
                  }
                )
              }
              onDeleteDailyGradesSession={async ({ kelas, mapelId, tanggal, jenis }) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    dailyGrades: prev.dailyGrades.filter(
                      (d) =>
                        !(
                          d.kelas === kelas &&
                          d.mapelId === mapelId &&
                          d.tanggal === tanggal &&
                          d.jenis === jenis
                        )
                    ),
                  }),
                  {
                    modul: 'Nilai & E-Rapor',
                    aksi: 'Hapus',
                    ringkasan: `Menghapus sesi nilai harian Kelas ${kelas} tanggal ${tanggal} (${jenis})`,
                  }
                )
              }
            />
          )}

          {activeMod === 'bos' && (
            <BosView
              db={db}
              onCreateTransaction={async ({ transaction, newAsset }) =>
                commitChange(
                  (prev) => {
                    const txId = makeId('bos');
                    const nextInventory = [...prev.inventory];
                    let linkedAssetId: string | undefined;

                    if (newAsset) {
                      linkedAssetId = makeId('inv');
                      nextInventory.unshift({
                        ...newAsset,
                        id: linkedAssetId,
                        linkedBosId: txId,
                      });
                    }

                    return {
                      ...prev,
                      bosTransactions: [
                        { ...transaction, id: txId, linkedAssetId },
                        ...prev.bosTransactions,
                      ],
                      inventory: nextInventory,
                    };
                  },
                  {
                    modul: 'Dana BOS & RKAS',
                    aksi: 'Tambah',
                    ringkasan: `Mencatat ${transaction.jenis} BOS (${transaction.noBukti}): ${transaction.uraian} sebesar Rp ${transaction.nominal.toLocaleString('id-ID')}${
                      newAsset ? ' + otomatis tercatat ke Inventaris KIB' : ''
                    }`,
                  }
                )
              }
              onBatchCreateTransactions={async (transactions) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    bosTransactions: [
                      ...transactions.map((t) => ({ ...t, id: makeId('bos') })),
                      ...prev.bosTransactions,
                    ],
                  }),
                  {
                    modul: 'Dana BOS & RKAS',
                    aksi: 'Simpan Massal',
                    ringkasan: `Memasukkan ${transactions.length} transaksi BKU secara massal (Scan AI / Pilihan Belanja RKAS)`,
                  }
                )
              }
              onUpdateTransaction={async (id, patch) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    bosTransactions: prev.bosTransactions.map((t) =>
                      t.id === id ? { ...t, ...patch } : t
                    ),
                  }),
                  {
                    modul: 'Dana BOS & RKAS',
                    aksi: 'Ubah',
                    ringkasan: `Memperbarui transaksi BOS / setoran pajak (${
                      db.bosTransactions.find((t) => t.id === id)?.noBukti || id
                    })`,
                  }
                )
              }
              onDeleteTransaction={async (id) => {
                const target = db.bosTransactions.find((t) => t.id === id);
                await commitChange(
                  (prev) => ({
                    ...prev,
                    bosTransactions: prev.bosTransactions.filter((t) => t.id !== id),
                  }),
                  {
                    modul: 'Dana BOS & RKAS',
                    aksi: 'Hapus',
                    ringkasan: `Menghapus transaksi BOS: ${target?.noBukti || id}`,
                  }
                );
              }}
              onBatchUpdateTransactions={async (patches) =>
                commitChange(
                  (prev) => {
                    const patchMap = new Map(patches.map((p) => [p.id, p.patch]));
                    return {
                      ...prev,
                      bosTransactions: prev.bosTransactions.map((t) => {
                        const p = patchMap.get(t.id);
                        return p ? { ...t, ...p } : t;
                      }),
                    };
                  },
                  {
                    modul: 'Dana BOS & RKAS',
                    aksi: 'Simpan Massal',
                    ringkasan: `Menyinkronkan ${patches.length} transaksi BKU ke rincian belanja RKAS`,
                  }
                )
              }
              onUpdateBudgets={async (budgets: BosBudgetPlan[]) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    bosBudgets: budgets,
                  }),
                  {
                    modul: 'Dana BOS & RKAS',
                    aksi: 'Ubah',
                    ringkasan: 'Memperbarui pagu anggaran RKAS BOS per komponen',
                  }
                )
              }
              onUpdateRkasItems={async (
                items: RkasItem[],
                updatedBudgets?: BosBudgetPlan[],
                pendapatan?: RkasPendapatanInfo | null
              ) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    rkasItems: items,
                    bosBudgets: updatedBudgets ?? prev.bosBudgets,
                    rkasPendapatan:
                      pendapatan === null
                        ? undefined
                        : pendapatan !== undefined
                          ? pendapatan
                          : prev.rkasPendapatan,
                  }),
                  {
                    modul: 'Dana BOS & RKAS',
                    aksi: 'Simpan Massal',
                    ringkasan: `Memperbarui rincian RKAS (${items.length} item belanja)${
                      pendapatan ? ` & Pendapatan BOS Rp ${pendapatan.jumlahTotal.toLocaleString('id-ID')}` : ''
                    }`,
                  }
                )
              }
              onSaveMonthlyClosure={async (closure: Omit<BosMonthlyClosure, 'id'>) =>
                commitChange(
                  (prev) => {
                    const existing = prev.bosMonthlyClosures || [];
                    const idx = existing.findIndex(
                      (c) => c.tahun === closure.tahun && c.bulan === closure.bulan
                    );
                    const nextClosures = [...existing];
                    if (idx >= 0) {
                      nextClosures[idx] = { ...nextClosures[idx], ...closure };
                    } else {
                      nextClosures.unshift({ ...closure, id: makeId('tutup') });
                    }
                    return {
                      ...prev,
                      bosMonthlyClosures: nextClosures,
                    };
                  },
                  {
                    modul: 'Dana BOS & RKAS',
                    aksi: 'Ubah',
                    ringkasan: `Menyimpan & mengunci Tutup Buku BKU Bulan ${closure.bulan}/${closure.tahun}`,
                  }
                )
              }
            />
          )}

          {activeMod === 'inventaris' && (
            <InventoryView
              db={db}
              onCreate={async (item) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    inventory: [{ ...item, id: makeId('inv') }, ...prev.inventory],
                  }),
                  {
                    modul: 'Inventaris Sarpras',
                    aksi: 'Tambah',
                    ringkasan: `Menambah aset KIB: ${item.namaBarang} (${item.jumlah} unit, ${item.ruangan})`,
                  }
                )
              }
              onUpdate={async (id, patch) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    inventory: prev.inventory.map((i) => (i.id === id ? { ...i, ...patch } : i)),
                  }),
                  {
                    modul: 'Inventaris Sarpras',
                    aksi: 'Ubah',
                    ringkasan: `Memperbarui aset KIB: ${
                      patch.namaBarang || db.inventory.find((i) => i.id === id)?.namaBarang || id
                    }`,
                  }
                )
              }
              onDelete={async (id) => {
                const target = db.inventory.find((i) => i.id === id);
                await commitChange(
                  (prev) => ({
                    ...prev,
                    inventory: prev.inventory.filter((i) => i.id !== id),
                  }),
                  {
                    modul: 'Inventaris Sarpras',
                    aksi: 'Hapus',
                    ringkasan: `Menghapus aset KIB: ${target?.namaBarang || id}`,
                  }
                );
              }}
              onNavigateLetterForAsset={navigateTo}
            />
          )}

          {activeMod === 'surat' && (
            <LettersView
              db={db}
              prefill={navCtx}
              onCreateLetter={async ({ letter, markStudentMutasi }) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    letters: [{ ...letter, id: makeId('srt') }, ...prev.letters],
                    students:
                      markStudentMutasi && letter.studentId
                        ? prev.students.map((s) =>
                            s.id === letter.studentId ? { ...s, status: 'Mutasi Keluar' } : s
                          )
                        : prev.students,
                  }),
                  {
                    modul: 'Persuratan Resmi',
                    aksi: 'Tambah',
                    ringkasan: `Membuat ${letter.kategori} (${letter.nomorSurat}): ${letter.perihal}${
                      markStudentMutasi ? ' + status siswa menjadi Mutasi Keluar' : ''
                    }`,
                  }
                )
              }
              onDeleteLetter={async (id) => {
                const target = db.letters.find((l) => l.id === id);
                await commitChange(
                  (prev) => ({
                    ...prev,
                    letters: prev.letters.filter((l) => l.id !== id),
                  }),
                  {
                    modul: 'Persuratan Resmi',
                    aksi: 'Hapus',
                    ringkasan: `Menghapus arsip surat: ${target?.nomorSurat || id}`,
                  }
                );
              }}
            />
          )}

          {activeMod === 'kalender' && (
            <CalendarView
              db={db}
              onCreateEvent={async (evt) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    events: [...prev.events, { ...evt, id: makeId('evt') }].sort((a, b) =>
                      a.tanggal.localeCompare(b.tanggal)
                    ),
                  }),
                  {
                    modul: 'Kalender Akademik',
                    aksi: 'Tambah',
                    ringkasan: `Menambah agenda sekolah: ${evt.judul} (${evt.tanggal})`,
                  }
                )
              }
              onDeleteEvent={async (id) => {
                const target = db.events.find((e) => e.id === id);
                await commitChange(
                  (prev) => ({
                    ...prev,
                    events: prev.events.filter((e) => e.id !== id),
                  }),
                  {
                    modul: 'Kalender Akademik',
                    aksi: 'Hapus',
                    ringkasan: `Menghapus agenda sekolah: ${target?.judul || id}`,
                  }
                );
              }}
              onNavigateLetterForEvent={navigateTo}
            />
          )}

          {activeMod === 'impor' && (
            <ImportView
              db={db}
              onImportStudents={async (students, sourceName) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    students: [
                      ...prev.students,
                      ...students.map((s) => ({ ...s, id: makeId('siswa') })),
                    ],
                  }),
                  {
                    modul: 'Impor Word/PDF/Excel',
                    aksi: 'Simpan Massal',
                    ringkasan: `Mengimpor ${students.length} data siswa dari file "${sourceName}"`,
                  }
                )
              }
              onImportPtk={async (ptkList, sourceName) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    ptk: [
                      ...prev.ptk,
                      ...ptkList.map((p) => ({ ...p, id: makeId('ptk') })),
                    ],
                  }),
                  {
                    modul: 'Impor Word/PDF/Excel',
                    aksi: 'Simpan Massal',
                    ringkasan: `Mengimpor ${ptkList.length} data PTK dari file "${sourceName}"`,
                  }
                )
              }
              onImportBos={async (txs, sourceName) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    bosTransactions: [
                      ...txs.map((t) => ({ ...t, id: makeId('bos') })),
                      ...prev.bosTransactions,
                    ],
                  }),
                  {
                    modul: 'Impor Word/PDF/Excel',
                    aksi: 'Simpan Massal',
                    ringkasan: `Mengimpor ${txs.length} transaksi Dana BOS dari file "${sourceName}"`,
                  }
                )
              }
              onImportInventory={async (items, sourceName) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    inventory: [
                      ...items.map((item) => ({ ...item, id: makeId('inv') })),
                      ...prev.inventory,
                    ],
                  }),
                  {
                    modul: 'Impor Word/PDF/Excel',
                    aksi: 'Simpan Massal',
                    ringkasan: `Mengimpor ${items.length} barang inventaris dari file "${sourceName}"`,
                  }
                )
              }
              onImportLetter={async (letter, sourceName) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    letters: [{ ...letter, id: makeId('srt') }, ...prev.letters],
                  }),
                  {
                    modul: 'Impor Word/PDF/Excel',
                    aksi: 'Tambah',
                    ringkasan: `Menyimpan dokumen "${sourceName}" ke Arsip Persuratan Resmi`,
                  }
                )
              }
              onImportVisiMisi={async (patch, sourceName) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    profile: { ...prev.profile, ...patch },
                  }),
                  {
                    modul: 'Impor Word/PDF/Excel',
                    aksi: 'Ubah',
                    ringkasan: `Menerapkan Visi & Misi sekolah dari file "${sourceName}"`,
                  }
                )
              }
            />
          )}

          {activeMod === 'riwayat' && (
            <ChangeLogView
              workspace={workspace}
              onExportBundle={() => void handleExportRecoveryBundle()}
              onImportBundle={handleImportRecoveryBundle}
              onRestoreSnapshot={handleRestoreSnapshot}
              onUpdateCreatorSignature={async (pembuatNama, pembuatNip) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    profile: { ...prev.profile, pembuatNama, pembuatNip },
                  }),
                  {
                    modul: 'Catatan & Pemulihan',
                    aksi: 'Ubah',
                    ringkasan: `Menyimpan TTD Hak Cipta Pembuat Aplikasi (${pembuatNama || '-'}, NIP. ${pembuatNip || '-'})`,
                  }
                )
              }
            />
          )}

          {activeMod === 'pengaturan' && (
            <SettingsView
              db={db}
              onUpdateProfile={async (profilePatch) =>
                commitChange(
                  (prev) => ({
                    ...prev,
                    profile: { ...prev.profile, ...profilePatch },
                  }),
                  {
                    modul: 'Profil & Pengaturan',
                    aksi: 'Ubah',
                    ringkasan: `Memperbarui profil sekolah (${
                      profilePatch.namaSekolah || db.profile.namaSekolah
                    }, Kepsek: ${
                      profilePatch.kepalaSekolahNama ?? db.profile.kepalaSekolahNama ?? '-'
                    }, Bendahara: ${
                      profilePatch.bendaharaBosNama ?? db.profile.bendaharaBosNama ?? '-'
                    })`,
                  }
                )
              }
              onExportBundle={() => void handleExportRecoveryBundle()}
              onImportBundle={handleImportRecoveryBundle}
              onResetDb={async () =>
                commitChange(
                  () => createEmptyDatabase(),
                  {
                    modul: 'Profil & Pengaturan',
                    aksi: 'Pulihkan',
                    ringkasan: 'Mengosongkan workspace ke kondisi awal tanpa data contoh',
                  }
                )
              }
            />
          )}
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
