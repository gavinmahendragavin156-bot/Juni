import { useEffect, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Compass,
  Copy,
  Download,
  FileText,
  ImagePlus,
  MessageSquareText,
  Monitor,
  QrCode,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AcademicEvent, ModuleKey, SchoolDatabase, SchoolProfile } from '../types/school';
import { fileToNormalizedImageDataUrl, formatTanggalIndo, todayIso } from '../lib/formatters';
import { generateDefaultKataSambutan, generateDigitalVisiMisi } from '../lib/emptyTemplate';
import { KabupatenCrest, ProfilBadge, SchoolCrest, SchoolStampVisual } from './SchoolCrest';
import { PWAInstallButton } from './PWAInstallBanner';

interface CalendarViewProps {
  db: SchoolDatabase;
  onCreateEvent: (event: Omit<AcademicEvent, 'id'>) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onNavigateLetterForEvent: (
    mod: ModuleKey,
    ctx: { letterTemplate: 'undangan'; eventTitle: string; eventDate: string }
  ) => void;
}

export function CalendarView({
  db,
  onCreateEvent,
  onDeleteEvent,
  onNavigateLetterForEvent,
}: CalendarViewProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [form, setForm] = useState<Omit<AcademicEvent, 'id'>>({
    tanggal: todayIso(),
    tanggalSelesai: todayIso(),
    judul: '',
    kategori: 'Akademik',
    deskripsi: '',
    ptkPenanggungJawabNama: db.ptk[0]?.nama || db.profile.kepalaSekolahNama || '',
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await onCreateEvent(form);
    setIsAddOpen(false);
    setForm({
      tanggal: todayIso(),
      tanggalSelesai: todayIso(),
      judul: '',
      kategori: 'Akademik',
      deskripsi: '',
      ptkPenanggungJawabNama: db.ptk[0]?.nama || db.profile.kepalaSekolahNama || '',
    });
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-indigo-200/80 rounded-xl p-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 font-display">
            Kalender Akademik & Agenda Sekolah
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tahun Pelajaran {db.profile.tahunPelajaran} · Semester {db.profile.semester}
          </p>
        </div>
        <button
          onClick={() => setIsAddOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CalendarPlus className="w-3.5 h-3.5" /> Tambah Agenda
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {db.events.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada agenda akademik tercatat. Klik tombol Tambah Agenda untuk membuat jadwal kegiatan sekolah.
          </div>
        ) : (
          db.events.map((evt) => (
            <div key={evt.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70">
              <div className="space-y-1">
                <div className="text-xs text-slate-500 tabular-nums">
                  {formatTanggalIndo(evt.tanggal)}
                  {evt.tanggalSelesai !== evt.tanggal
                    ? ` s.d. ${formatTanggalIndo(evt.tanggalSelesai)}`
                    : ''}{' '}
                  · <span className="font-medium text-indigo-700">{evt.kategori}</span>
                  {evt.ptkPenanggungJawabNama ? ` · PJ: ${evt.ptkPenanggungJawabNama}` : ''}
                </div>
                <div className="text-base font-semibold text-slate-900">{evt.judul}</div>
                {evt.deskripsi && <p className="text-xs text-slate-600 max-w-2xl">{evt.deskripsi}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() =>
                    onNavigateLetterForEvent('surat', {
                      letterTemplate: 'undangan',
                      eventTitle: evt.judul,
                      eventDate: evt.tanggal,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> Buat Surat Undangan
                </button>
                <button
                  onClick={() => void onDeleteEvent(evt.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Hapus agenda"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">Tambah Agenda Sekolah</h3>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Judul Kegiatan</label>
                <input
                  required
                  value={form.judul}
                  onChange={(e) => setForm({ ...form, judul: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Mulai</label>
                  <input
                    type="date"
                    required
                    value={form.tanggal}
                    onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Selesai</label>
                  <input
                    type="date"
                    required
                    value={form.tanggalSelesai}
                    onChange={(e) => setForm({ ...form, tanggalSelesai: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kategori</label>
                  <select
                    value={form.kategori}
                    onChange={(e) =>
                      setForm({ ...form, kategori: e.target.value as AcademicEvent['kategori'] })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Akademik">Akademik</option>
                    <option value="Rapat">Rapat</option>
                    <option value="Kegiatan Siswa">Kegiatan Siswa</option>
                    <option value="Keuangan/BOS">Keuangan/BOS</option>
                    <option value="Libur">Libur</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Koordinator / PJ</label>
                  <input
                    value={form.ptkPenanggungJawabNama || ''}
                    onChange={(e) => setForm({ ...form, ptkPenanggungJawabNama: e.target.value })}
                    list="agenda-pj-list"
                    placeholder="Nama penanggung jawab"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                  <datalist id="agenda-pj-list">
                    {db.profile.kepalaSekolahNama && <option value={db.profile.kepalaSekolahNama} />}
                    {db.profile.bendaharaBosNama && <option value={db.profile.bendaharaBosNama} />}
                    {db.ptk.map((p) => (
                      <option key={p.id} value={p.nama} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Deskripsi</label>
                <textarea
                  rows={3}
                  value={form.deskripsi}
                  onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 cursor-pointer"
              >
                Simpan Agenda
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

interface SettingsViewProps {
  db: SchoolDatabase;
  onUpdateProfile: (profile: Partial<SchoolProfile>) => Promise<void>;
  onExportBundle: () => void;
  onImportBundle: (raw: unknown) => Promise<void>;
  onResetDb: () => Promise<void>;
}

export function SettingsView({
  db,
  onUpdateProfile,
  onExportBundle,
  onImportBundle,
  onResetDb,
}: SettingsViewProps) {
  const defaultVisiMisi = generateDigitalVisiMisi(db.profile.namaSekolah);
  const defaultSambutan = generateDefaultKataSambutan(db.profile);
  const [form, setForm] = useState<SchoolProfile>({
    ...db.profile,
    visiMisiMode: db.profile.visiMisiMode || 'otomatis_digitalisasi',
    visi: db.profile.visi ?? defaultVisiMisi.visi,
    misi: db.profile.misi ?? defaultVisiMisi.misi,
    kataSambutanMode: db.profile.kataSambutanMode || 'otomatis',
    kataSambutan: db.profile.kataSambutan ?? defaultSambutan,
    fotoGuruBersamaDataUrl: db.profile.fotoGuruBersamaDataUrl || '',
    stempelDataUrl: db.profile.stempelDataUrl || '',
    tteQrEnabled: db.profile.tteQrEnabled !== false,
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const def = generateDigitalVisiMisi(db.profile.namaSekolah);
    const defSambutan = generateDefaultKataSambutan(db.profile);
    setForm({
      ...db.profile,
      visiMisiMode: db.profile.visiMisiMode || 'otomatis_digitalisasi',
      visi: db.profile.visi ?? def.visi,
      misi: db.profile.misi ?? def.misi,
      kataSambutanMode: db.profile.kataSambutanMode || 'otomatis',
      kataSambutan: db.profile.kataSambutan ?? defSambutan,
      fotoGuruBersamaDataUrl: db.profile.fotoGuruBersamaDataUrl || '',
      stempelDataUrl: db.profile.stempelDataUrl || '',
      tteQrEnabled: db.profile.tteQrEnabled !== false,
    });
  }, [db.profile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile(form);
      setNotice('Profil sekolah, logo, stempel & TTE QR, foto guru, kata sambutan, visi misi, Kepala Sekolah, dan Bendahara BOS berhasil disimpan.');
      setTimeout(() => setNotice(''), 4000);
    } finally {
      setSaving(false);
    }
  }

  async function handleImageUpload(
    field:
      | 'logoKabupatenDataUrl'
      | 'logoSekolahDataUrl'
      | 'logoProfilDataUrl'
      | 'fotoGuruBersamaDataUrl'
      | 'stempelDataUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl =
        field === 'fotoGuruBersamaDataUrl'
          ? await fileToNormalizedImageDataUrl(file, 960, 'image/jpeg')
          : field === 'stempelDataUrl'
            ? await fileToNormalizedImageDataUrl(file, 260, 'image/png')
            : await fileToNormalizedImageDataUrl(file, 240, 'image/png');
      setForm((prev) => ({ ...prev, [field]: dataUrl }));
      setNotice('Gambar berhasil dimuat dari File Manager. Klik "Simpan Profil Sekolah" untuk menerapkan permanen.');
      setTimeout(() => setNotice(''), 4000);
    } catch {
      setNotice('Gagal membaca file gambar. Gunakan format PNG, JPG, SVG, atau WEBP.');
    }
    e.target.value = '';
  }

  function handleSelectVisiMisiMode(mode: 'otomatis_digitalisasi' | 'manual') {
    if (mode === 'otomatis_digitalisasi') {
      const generated = generateDigitalVisiMisi(form.namaSekolah);
      setForm((prev) => ({
        ...prev,
        visiMisiMode: 'otomatis_digitalisasi',
        visi: generated.visi,
        misi: generated.misi,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        visiMisiMode: 'manual',
      }));
    }
  }

  function handleSelectSambutanMode(mode: 'otomatis' | 'manual') {
    if (mode === 'otomatis') {
      const generated = generateDefaultKataSambutan(form);
      setForm((prev) => ({
        ...prev,
        kataSambutanMode: 'otomatis',
        kataSambutan: generated,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        kataSambutanMode: 'manual',
      }));
    }
  }

  function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as unknown;
        await onImportBundle(parsed);
        setNotice('Data sekolah dan riwayat perubahan berhasil dipulihkan dari file JSON.');
        setTimeout(() => setNotice(''), 4000);
      } catch {
        setNotice('File pemulihan JSON tidak valid.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function handleCopyShareLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      setCopiedLink(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-2.5 rounded-lg flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Install Windows & Android App Card */}
      <div className="bg-gradient-to-r from-teal-700 to-emerald-700 rounded-xl p-6 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold font-display">
            <Monitor className="w-4 h-4" />
            <Smartphone className="w-4 h-4" />
            Pasang Versi Windows (PC / Laptop) &amp; Versi Android (Offline Ready)
          </div>
          <p className="text-xs text-teal-50/90 max-w-2xl">
            Install aplikasi ini sebagai program mandiri di Windows 10/11 (ikon Desktop, Start Menu, &amp; Taskbar tanpa bilah browser) maupun di HP Android, lengkap dengan dukungan mode offline.
          </p>
        </div>
        <div className="bg-white rounded-xl p-1.5 shrink-0 self-start lg:self-center">
          <PWAInstallButton showGuideTrigger />
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div>
          <h3 className="text-base font-bold text-slate-900 font-display">
            Identitas Sekolah, Logo Resmi, Visi Misi & Pejabat Penanda Tangan
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Semua perubahan di sini otomatis muncul di Beranda, Kop Surat Resmi, E-Rapor, Buku Kas BOS, dan ekspor Word.
          </p>
        </div>

        {/* 3 Official Logos + Group Teacher Photo Upload Section */}
        <div className="bg-sky-50/50 border border-sky-200/80 rounded-xl p-4 space-y-4">
          <div className="text-xs font-bold text-slate-900">
            Logo Kabupaten, Logo Sekolah, Logo Profil & Foto Dewan Guru (Dari File Manager)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Logo Kabupaten */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col items-center text-center gap-2.5">
              <KabupatenCrest src={form.logoKabupatenDataUrl} className="w-14 h-14" />
              <div className="text-xs font-semibold text-slate-800">Logo Kabupaten</div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-sky-600 text-white rounded-md hover:bg-sky-700 cursor-pointer">
                  <ImagePlus className="w-3 h-3" /> Pilih File
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageUpload('logoKabupatenDataUrl', e)}
                    className="hidden"
                  />
                </label>
                {form.logoKabupatenDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, logoKabupatenDataUrl: '' }))}
                    className="px-2 py-1.5 text-[11px] text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                  >
                    Bawaan
                  </button>
                )}
              </div>
            </div>

            {/* Logo Sekolah */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col items-center text-center gap-2.5">
              <SchoolCrest src={form.logoSekolahDataUrl} className="w-14 h-14" />
              <div className="text-xs font-semibold text-slate-800">Logo Sekolah</div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 cursor-pointer">
                  <ImagePlus className="w-3 h-3" /> Pilih File
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageUpload('logoSekolahDataUrl', e)}
                    className="hidden"
                  />
                </label>
                {form.logoSekolahDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, logoSekolahDataUrl: '' }))}
                    className="px-2 py-1.5 text-[11px] text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                  >
                    Bawaan
                  </button>
                )}
              </div>
            </div>

            {/* Logo Profil */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col items-center text-center gap-2.5">
              <ProfilBadge src={form.logoProfilDataUrl} className="w-14 h-14" />
              <div className="text-xs font-semibold text-slate-800">Logo / Foto Profil</div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-indigo-600 text-white rounded-md hover:bg-indigo-700 cursor-pointer">
                  <ImagePlus className="w-3 h-3" /> Pilih File
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageUpload('logoProfilDataUrl', e)}
                    className="hidden"
                  />
                </label>
                {form.logoProfilDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, logoProfilDataUrl: '' }))}
                    className="px-2 py-1.5 text-[11px] text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                  >
                    Bawaan
                  </button>
                )}
              </div>
            </div>

            {/* Foto Bersama Dewan Guru */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col items-center text-center gap-2.5">
              <img
                src={
                  form.fotoGuruBersamaDataUrl ||
                  '/src/assets/images/guru_sdn_saladang_1796278596401.jpg'
                }
                alt="Foto Bersama Dewan Guru"
                className="w-24 h-14 object-cover rounded-md border border-slate-200"
              />
              <div className="text-xs font-semibold text-slate-800">Foto Dewan Guru</div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 cursor-pointer">
                  <ImagePlus className="w-3 h-3" /> Ganti Foto
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageUpload('fotoGuruBersamaDataUrl', e)}
                    className="hidden"
                  />
                </label>
                {form.fotoGuruBersamaDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, fotoGuruBersamaDataUrl: '' }))}
                    className="px-2 py-1.5 text-[11px] text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                  >
                    Bawaan
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Stempel Sekolah & TTE QR Verifikasi */}
          <div className="pt-3 border-t border-sky-200/70 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-5 bg-white border border-slate-200 rounded-lg p-3.5 flex items-center gap-3.5">
              <SchoolStampVisual
                src={form.stempelDataUrl}
                namaSekolah={form.namaSekolah}
                className="w-16 h-16 shrink-0"
              />
              <div className="space-y-1.5 min-w-0">
                <div className="text-xs font-semibold text-slate-800">Stempel Resmi Sekolah</div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Gunakan PNG transparan dari File Manager atau stempel bawaan otomatis.
                </p>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 cursor-pointer">
                    <ImagePlus className="w-3 h-3" /> Pilih Stempel
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleImageUpload('stempelDataUrl', e)}
                      className="hidden"
                    />
                  </label>
                  {form.stempelDataUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, stempelDataUrl: '' }))}
                      className="px-2 py-1.5 text-[11px] text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                    >
                      Bawaan
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="md:col-span-7 bg-white border border-slate-200 rounded-lg p-4 space-y-2">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.tteQrEnabled !== false}
                  onChange={(e) => setForm((p) => ({ ...p, tteQrEnabled: e.target.checked }))}
                  className="mt-0.5 rounded border-slate-300 text-teal-700"
                />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <QrCode className="w-3.5 h-3.5 text-teal-700" />
                    Aktifkan Tanda Tangan Elektronik (QR Code Verifikasi)
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Menampilkan QR Code verifikasi keaslian dokumen (kode TTE unik + info penanda tangan) bersanding dengan Stempel Sekolah pada cetak layar, Word (.docx), dan PDF untuk E-Rapor, Surat Resmi, Kwitansi BOS, dan Lembar Catatan.
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Kata Sambutan Kepala Sekolah (Otomatis / Manual) */}
        <div className="bg-amber-50/40 border border-amber-200/80 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <MessageSquareText className="w-4 h-4 text-amber-700" />
              Kata Sambutan Kepala Sekolah (Ditampilkan di Beranda)
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => handleSelectSambutanMode('otomatis')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  form.kataSambutanMode !== 'manual'
                    ? 'bg-white text-amber-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                <Sparkles className="w-3 h-3" /> Otomatis
              </button>
              <button
                type="button"
                onClick={() => handleSelectSambutanMode('manual')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  form.kataSambutanMode === 'manual'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Isi Manual
              </button>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <textarea
              rows={5}
              value={
                form.kataSambutanMode === 'manual'
                  ? form.kataSambutan || ''
                  : generateDefaultKataSambutan(form)
              }
              readOnly={form.kataSambutanMode !== 'manual'}
              onChange={(e) => setForm({ ...form, kataSambutan: e.target.value })}
              className={`w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed ${
                form.kataSambutanMode !== 'manual' ? 'bg-slate-50 text-slate-700' : 'bg-white'
              }`}
            />
            {form.kataSambutanMode !== 'manual' && (
              <p className="text-[11px] text-slate-500">
                Kata sambutan otomatis menyesuaikan nama sekolah ({form.namaSekolah}) dan Kepala Sekolah yang diisi di bawah.
              </p>
            )}
          </div>
        </div>

        {/* Visi & Misi Sekolah: Otomatis Digitalisasi OR Manual */}
        <div className="bg-teal-50/40 border border-teal-200/80 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <Compass className="w-4 h-4 text-teal-700" />
              Visi & Misi Sekolah
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => handleSelectVisiMisiMode('otomatis_digitalisasi')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  form.visiMisiMode !== 'manual'
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                <Sparkles className="w-3 h-3" /> Otomatis (Digitalisasi)
              </button>
              <button
                type="button"
                onClick={() => handleSelectVisiMisiMode('manual')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  form.visiMisiMode === 'manual'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Isi Manual
              </button>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Visi Sekolah</label>
              <textarea
                rows={2}
                value={form.visi || ''}
                readOnly={form.visiMisiMode !== 'manual'}
                onChange={(e) => setForm({ ...form, visi: e.target.value })}
                className={`w-full px-3 py-2 border border-slate-200 rounded-lg ${
                  form.visiMisiMode !== 'manual' ? 'bg-slate-50 text-slate-700' : 'bg-white'
                }`}
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Misi Sekolah (Satu poin per baris)
              </label>
              <textarea
                rows={5}
                value={form.misi || ''}
                readOnly={form.visiMisiMode !== 'manual'}
                onChange={(e) => setForm({ ...form, misi: e.target.value })}
                className={`w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed ${
                  form.visiMisiMode !== 'manual' ? 'bg-slate-50 text-slate-700' : 'bg-white'
                }`}
              />
            </div>
            {form.visiMisiMode !== 'manual' && (
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  Template Visi & Misi otomatis disesuaikan dengan transformasi digitalisasi {form.namaSekolah}.
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectVisiMisiMode('otomatis_digitalisasi')}
                  className="text-teal-700 font-medium hover:underline cursor-pointer"
                >
                  Perbarui Nama Sekolah ke Visi Misi
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Highlighted Kepala Sekolah & Bendahara Direct Input Box */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="text-xs font-bold text-slate-800">Pejabat Penanda Tangan Resmi</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nama Kepala Sekolah
              </label>
              <input
                placeholder="Ketik nama lengkap & gelar Kepala Sekolah"
                value={form.kepalaSekolahNama}
                onChange={(e) => setForm({ ...form, kepalaSekolahNama: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                NIP Kepala Sekolah (Opsional)
              </label>
              <input
                placeholder="Kosongkan jika belum ada / non-NIP"
                value={form.kepalaSekolahNip}
                onChange={(e) => setForm({ ...form, kepalaSekolahNip: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nama Bendahara BOS
              </label>
              <input
                placeholder="Ketik nama lengkap Bendahara BOS"
                value={form.bendaharaBosNama}
                onChange={(e) => setForm({ ...form, bendaharaBosNama: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                NIP Bendahara BOS (Opsional)
              </label>
              <input
                placeholder="Kosongkan jika non-NIP"
                value={form.bendaharaBosNip}
                onChange={(e) => setForm({ ...form, bendaharaBosNip: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nama Operator / Pengurus Barang
              </label>
              <input
                placeholder="Untuk tanda tangan KIB & arsip barang"
                value={form.operatorNama}
                onChange={(e) => setForm({ ...form, operatorNama: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                NIP Operator (Opsional)
              </label>
              <input
                placeholder="Kosongkan jika non-NIP"
                value={form.operatorNip}
                onChange={(e) => setForm({ ...form, operatorNip: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nama Sekolah</label>
            <input
              value={form.namaSekolah}
              onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">NPSN</label>
              <input
                value={form.npsn}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Akreditasi</label>
              <input
                value={form.akreditasi}
                onChange={(e) => setForm({ ...form, akreditasi: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Alamat Jalan / Dusun</label>
            <input
              value={form.alamat}
              onChange={(e) => setForm({ ...form, alamat: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Desa / Kelurahan</label>
            <input
              value={form.desa}
              onChange={(e) => setForm({ ...form, desa: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kecamatan</label>
            <input
              value={form.kecamatan}
              onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kabupaten / Kota</label>
            <input
              value={form.kabupaten}
              onChange={(e) => setForm({ ...form, kabupaten: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Provinsi</label>
            <input
              value={form.provinsi}
              onChange={(e) => setForm({ ...form, provinsi: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kota Tanda Tangan Surat</label>
            <input
              placeholder="Contoh: Saladang / Tolitoli"
              value={form.kotaTandaTangan}
              onChange={(e) => setForm({ ...form, kotaTandaTangan: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tahun Pelajaran Aktif</label>
            <input
              value={form.tahunPelajaran}
              onChange={(e) => setForm({ ...form, tahunPelajaran: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Semester Aktif</label>
            <select
              value={form.semester}
              onChange={(e) =>
                setForm({ ...form, semester: e.target.value as 'Ganjil' | 'Genap' })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Penetapan Rapor</label>
            <input
              type="date"
              value={form.tanggalRapor}
              onChange={(e) => setForm({ ...form, tanggalRapor: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email Resmi Sekolah</label>
            <input
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Menyimpan...' : 'Simpan Profil Sekolah'}
          </button>
        </div>
      </form>

      {/* Share Link Isolation Notice */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 font-display">
            <Share2 className="w-4 h-4 text-teal-700" />
            Bagikan Aplikasi (Data Terisolasi per Pengguna)
          </div>
          <p className="text-xs text-slate-500 max-w-xl">
            Setiap orang yang membuka tautan aplikasi ini akan memulai dari workspace kosong dan mengisi datanya sendiri. Data sekolah, Kepala Sekolah, dan Bendahara Anda tetap tersimpan lokal di perangkat Anda dan tidak ikut terkirim saat tautan dibagikan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCopyShareLink()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-100 hover:bg-teal-50 text-slate-800 hover:text-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedLink ? 'Tautan Disalin' : 'Salin Tautan Aplikasi'}
        </button>
      </div>

      {/* Recovery & Reset Box */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 font-display">
            <ShieldCheck className="w-4 h-4 text-teal-700" />
            Arsip Pemulihan Permanen & Pengosongan Workspace
          </div>
          <p className="text-xs text-slate-500 max-w-xl">
            Unduh file pemulihan lengkap (data + seluruh catatan perubahan) agar bentuk dan isi aplikasi dapat dikembalikan kapan saja meskipun aplikasi terhapus.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportBundle}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Unduh Pemulihan JSON
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Pulihkan JSON
            <input type="file" accept=".json" onChange={handleFileImport} className="hidden" />
          </label>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-red-200 text-red-700 rounded-lg hover:bg-red-50 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Kosongkan Data
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await onResetDb();
                  setConfirmReset(false);
                  setNotice('Workspace dikosongkan ke kondisi awal. Catatan riwayat sebelumnya tetap dapat dipulihkan dari menu Catatan Perubahan.');
                }}
                className="px-3 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 whitespace-nowrap cursor-pointer"
              >
                Ya, Kosongkan
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-2 text-xs font-medium border border-slate-200 text-slate-600 rounded-lg whitespace-nowrap cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
