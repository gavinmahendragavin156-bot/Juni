import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  FileDown,
  FileText,
  History,
  Layers,
  PenTool,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { ChangeLogEntry } from '../types/school';
import type { WorkspaceState } from '../lib/localStore';
import { formatTanggalIndo } from '../lib/formatters';
import { loadCreatorCopyright, saveCreatorCopyright } from '../lib/emptyTemplate';
import { exportChangeLogToWord } from '../lib/wordExport';
import { exportAppNotesToPdf } from '../lib/pdfExport';
import { QrTteSignatureMark } from './SchoolCrest';
import {
  APP_BUILD_STAGES,
  APP_COMPLETED_FEATURES,
  APP_IDENTITY_NOTES,
  APP_MISSING_FEATURES,
} from '../lib/appDocumentation';

interface ChangeLogViewProps {
  workspace: WorkspaceState;
  onExportBundle: () => void;
  onImportBundle: (raw: unknown) => Promise<void>;
  onRestoreSnapshot: (entry: ChangeLogEntry) => Promise<void>;
  onUpdateCreatorSignature?: (nama: string, nip: string) => Promise<void>;
}

type NotesTab = 'dokumentasi' | 'log';

function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function ChangeLogView({
  workspace,
  onExportBundle,
  onImportBundle,
  onRestoreSnapshot,
  onUpdateCreatorSignature,
}: ChangeLogViewProps) {
  const [activeTab, setActiveTab] = useState<NotesTab>('dokumentasi');
  const [search, setSearch] = useState('');
  const [modulFilter, setModulFilter] = useState('Semua');
  const [confirmEntryId, setConfirmEntryId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [exportingWord, setExportingWord] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const initialCreator = (() => {
    const saved = loadCreatorCopyright();
    return {
      nama:
        workspace.database.profile.pembuatNama?.trim() ||
        saved.nama ||
        workspace.database.profile.operatorNama?.trim() ||
        '',
      nip:
        workspace.database.profile.pembuatNip?.trim() ||
        saved.nip ||
        workspace.database.profile.operatorNip?.trim() ||
        '',
    };
  })();

  const [creatorNama, setCreatorNama] = useState(initialCreator.nama);
  const [creatorNip, setCreatorNip] = useState(initialCreator.nip);
  const [savingCreator, setSavingCreator] = useState(false);

  useEffect(() => {
    const saved = loadCreatorCopyright();
    const nextNama =
      workspace.database.profile.pembuatNama?.trim() ||
      saved.nama ||
      workspace.database.profile.operatorNama?.trim() ||
      '';
    const nextNip =
      workspace.database.profile.pembuatNip?.trim() ||
      saved.nip ||
      workspace.database.profile.operatorNip?.trim() ||
      '';
    if (nextNama) setCreatorNama(nextNama);
    if (nextNip) setCreatorNip(nextNip);
  }, [
    workspace.database.profile.pembuatNama,
    workspace.database.profile.pembuatNip,
    workspace.database.profile.operatorNama,
    workspace.database.profile.operatorNip,
  ]);

  const modulOptions = useMemo(() => {
    const unique = Array.from(new Set(workspace.changeLog.map((c) => c.modul)));
    return ['Semua', ...unique];
  }, [workspace.changeLog]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.changeLog.filter((item) => {
      const matchMod = modulFilter === 'Semua' || item.modul === modulFilter;
      const matchQuery =
        !q ||
        item.ringkasan.toLowerCase().includes(q) ||
        item.modul.toLowerCase().includes(q) ||
        item.aksi.toLowerCase().includes(q);
      return matchMod && matchQuery;
    });
  }, [workspace.changeLog, search, modulFilter]);

  function showNotice(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4500);
  }

  function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as unknown;
        await onImportBundle(parsed);
        showNotice('Bentuk aplikasi, seluruh data, dan catatan perubahan berhasil dipulihkan dari file.');
      } catch {
        setNotice('File JSON gagal dibaca. Pastikan Anda memilih file pemulihan aplikasi yang benar.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function buildDbWithCreator() {
    const cleanNama = creatorNama.trim();
    const cleanNip = creatorNip.trim();
    if (cleanNama || cleanNip) {
      saveCreatorCopyright(cleanNama, cleanNip);
    }
    return {
      ...workspace.database,
      profile: {
        ...workspace.database.profile,
        pembuatNama: cleanNama || workspace.database.profile.pembuatNama,
        pembuatNip: cleanNip || workspace.database.profile.pembuatNip,
      },
    };
  }

  async function handleSaveCreator(e: React.FormEvent) {
    e.preventDefault();
    const cleanNama = creatorNama.trim();
    const cleanNip = creatorNip.trim();
    setSavingCreator(true);
    try {
      saveCreatorCopyright(cleanNama, cleanNip);
      if (onUpdateCreatorSignature) {
        await onUpdateCreatorSignature(cleanNama, cleanNip);
      }
      showNotice('Nama dan NIP Pemegang Hak Cipta Pembuat Aplikasi disimpan permanen untuk kolom TTD Lembar Catatan.');
    } finally {
      setSavingCreator(false);
    }
  }

  async function handleDownloadWord() {
    setExportingWord(true);
    try {
      await exportChangeLogToWord(workspace.changeLog, buildDbWithCreator());
      showNotice('Catatan lengkap pembuatan aplikasi, daftar fitur, kekurangan & TTD Hak Cipta berhasil disimpan sebagai Word (.docx).');
    } finally {
      setExportingWord(false);
    }
  }

  async function handleDownloadPdf() {
    setExportingPdf(true);
    try {
      await exportAppNotesToPdf(workspace.changeLog, buildDbWithCreator());
      showNotice('Catatan lengkap pembuatan aplikasi, daftar fitur, kekurangan & TTD Hak Cipta berhasil disimpan sebagai PDF (.pdf).');
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-2.5 rounded-lg flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Permanent Documentation & Recovery Header */}
      <div className="bg-white border border-emerald-200/80 rounded-xl p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900 font-display">
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              Catatan Pembuatan Aplikasi, Daftar Fitur &amp; Arsip Pemulihan
            </div>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              Seluruh catatan sejarah pembuatan aplikasi dari awal hingga jadi, daftar fitur yang sudah tersedia, daftar kekurangan untuk pengembangan lanjutan, serta log perubahan data Anda tersimpan permanen dan siap diunduh rapi ke format <strong>Word (.docx)</strong> maupun <strong>PDF (.pdf)</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownloadWord()}
              disabled={exportingWord}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileDown className="w-3.5 h-3.5" />
              {exportingWord ? 'Menyusun Word...' : 'Simpan Catatan Word (.docx)'}
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-rose-700 text-white rounded-lg hover:bg-rose-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5" />
              {exportingPdf ? 'Menyusun PDF...' : 'Simpan Catatan PDF (.pdf)'}
            </button>
            <button
              type="button"
              onClick={() => {
                onExportBundle();
                showNotice('File pemulihan permanen (.json) berhasil diunduh ke perangkat Anda.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Arsip Pemulihan (.json)
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Pulihkan (.json)
              <input type="file" accept=".json" onChange={handleFileImport} className="hidden" />
            </label>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-4 border-t border-slate-100 text-xs">
          <div className="p-3.5 bg-teal-50/60 rounded-lg border border-teal-200/70">
            <div className="text-teal-800 font-medium">Tahapan Pembuatan Aplikasi</div>
            <div className="text-lg font-bold text-teal-950 mt-1 tabular-nums font-display">
              {APP_BUILD_STAGES.length} Tahap Selesai
            </div>
          </div>
          <div className="p-3.5 bg-indigo-50/60 rounded-lg border border-indigo-200/70">
            <div className="text-indigo-800 font-medium">Fitur Sudah Tersedia</div>
            <div className="text-lg font-bold text-indigo-950 mt-1 tabular-nums font-display">
              {APP_COMPLETED_FEATURES.length} Modul Terpadu
            </div>
          </div>
          <div className="p-3.5 bg-amber-50/70 rounded-lg border border-amber-200/80">
            <div className="text-amber-800 font-medium">Catatan Fitur Masih Kurang</div>
            <div className="text-lg font-bold text-amber-950 mt-1 tabular-nums font-display">
              {APP_MISSING_FEATURES.length} Poin Audit
            </div>
          </div>
          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200/80">
            <div className="text-slate-600 font-medium">Log Perubahan Pengguna</div>
            <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums font-display">
              {workspace.changeLog.length} Aktivitas
            </div>
          </div>
        </div>

        {/* View Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveTab('dokumentasi')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap transition-colors ${
              activeTab === 'dokumentasi'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" /> Catatan Pembuatan, Fitur Ada &amp; Masih Kurang
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap transition-colors ${
              activeTab === 'log'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <History className="w-3.5 h-3.5" /> Log Perubahan Pengguna &amp; Titik Pemulihan ({workspace.changeLog.length})
          </button>
        </div>
      </div>

      {activeTab === 'dokumentasi' && (
        <div className="space-y-6">
          {/* Architecture & Privacy Box */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 font-display">
              <Layers className="w-4 h-4 text-teal-700" />
              Ringkasan Arsitektur &amp; Prinsip Privasi Aplikasi
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="font-semibold text-slate-900 mb-1">Teknologi Pembangun</div>
                <p className="text-slate-600">{APP_IDENTITY_NOTES.arsitektur}</p>
              </div>
              <div className="p-3.5 rounded-lg bg-emerald-50/50 border border-emerald-200/80">
                <div className="font-semibold text-emerald-950 mb-1">Keamanan Data Saat Dibagikan</div>
                <p className="text-emerald-900/90">{APP_IDENTITY_NOTES.prinsipPrivasi}</p>
              </div>
            </div>
          </div>

          {/* BAB II: Build Stages */}
          <div className="bg-white border border-teal-200/80 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-teal-100 bg-teal-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900 font-display">
                  Catatan Kronologis Pembuatan Aplikasi Sampai Jadi (Tahap 1 – {APP_BUILD_STAGES.length})
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-teal-800">
                Tercatat permanen di ekspor Word &amp; PDF
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 w-24">Tahap</th>
                    <th className="py-3 px-4 w-72">Judul Pengembangan</th>
                    <th className="py-3 px-4">Uraian Pengerjaan Sampai Jadi</th>
                    <th className="py-3 px-4 w-24 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {APP_BUILD_STAGES.map((st) => (
                    <tr key={st.tahap} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4 font-bold text-teal-800 whitespace-nowrap">
                        {st.tahap}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{st.judul}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{st.komponenTerkait}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 leading-relaxed">{st.uraian}</td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold text-[11px]">
                          {st.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* BAB III: Completed Features */}
          <div className="bg-white border border-indigo-200/80 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-indigo-100 bg-indigo-50/50 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-indigo-700" />
              <h3 className="text-sm font-bold text-slate-900 font-display">
                Daftar Semua Fitur yang Sudah Ada &amp; Terhubung ({APP_COMPLETED_FEATURES.length} Modul)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4 w-48">Modul</th>
                    <th className="py-3 px-4">Fitur Utama yang Sudah Tersedia</th>
                    <th className="py-3 px-4 w-80">Keterhubungan Antar Fitur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {APP_COMPLETED_FEATURES.map((f) => (
                    <tr key={f.no} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-500">
                        {f.no}
                      </td>
                      <td className="py-3 px-4 font-bold text-indigo-950">{f.modul}</td>
                      <td className="py-3 px-4 text-slate-700 leading-relaxed">{f.fiturUtama}</td>
                      <td className="py-3 px-4 text-slate-600 leading-relaxed">
                        {f.keterhubunganSistem}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* BAB IV: Missing / Remaining Features */}
          <div className="bg-white border border-amber-200/80 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-amber-100 bg-amber-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <h3 className="text-sm font-bold text-slate-900 font-display">
                  Daftar Fitur yang Masih Kurang / Rencana Pengembangan ({APP_MISSING_FEATURES.length} Poin)
                </h3>
              </div>
              <span className="text-[11px] font-medium text-amber-900">
                Catatan evaluasi jujur kondisi sistem saat ini
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4 w-56">Area Pengembangan</th>
                    <th className="py-3 px-4">Kekurangan / Keterbatasan Saat Ini</th>
                    <th className="py-3 px-4 w-72">Dampak bagi Pengguna</th>
                    <th className="py-3 px-4 w-36 text-center">Prioritas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {APP_MISSING_FEATURES.map((m) => (
                    <tr key={m.no} className="hover:bg-amber-50/30 align-top">
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-500">
                        {m.no}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">{m.area}</td>
                      <td className="py-3 px-4 text-slate-700 leading-relaxed">
                        {m.kekuranganSaatIni}
                      </td>
                      <td className="py-3 px-4 text-slate-600 leading-relaxed">{m.dampak}</td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border font-semibold text-[11px] ${
                            m.saranPengembangan === 'Prioritas Tinggi'
                              ? 'border-rose-300 bg-rose-50 text-rose-800'
                              : m.saranPengembangan === 'Prioritas Menengah'
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : 'border-slate-300 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {m.saranPengembangan}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Single Signature Box: Hak Cipta Pembuat Aplikasi ONLY */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <form onSubmit={handleSaveCreator} className="lg:col-span-7 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 font-display">
                <PenTool className="w-4 h-4 text-teal-700" />
                Kolom TTD Hak Cipta Pembuat Aplikasi (Tersimpan Permanen)
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Lembar Catatan (layar, Word, dan PDF) hanya menggunakan <strong>1 TTD resmi</strong> yaitu TTD Hak Cipta Pembuat Aplikasi. Simpan Nama dan NIP Anda di sini agar selalu tercetak di kolom TTD dan tidak hilang meski data sekolah dikosongkan.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Nama Pembuat / Hak Cipta
                  </label>
                  <input
                    type="text"
                    value={creatorNama}
                    onChange={(e) => setCreatorNama(e.target.value)}
                    placeholder="Masukkan nama lengkap Anda"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    NIP Pembuat / Hak Cipta
                  </label>
                  <input
                    type="text"
                    value={creatorNip}
                    onChange={(e) => setCreatorNip(e.target.value)}
                    placeholder="Masukkan NIP Anda"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingCreator}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savingCreator ? 'Menyimpan...' : 'Simpan Nama & NIP Permanen'}
              </button>
            </form>

            {/* Live Single TTD Preview with QR TTE + Stempel */}
            <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 flex justify-center">
              <div className="text-center text-xs text-slate-900 min-w-[230px]">
                <div>
                  {workspace.database.profile.kotaTandaTangan ||
                    workspace.database.profile.kabupaten ||
                    'Tempat'}
                  , {formatTanggalIndo(new Date().toISOString().slice(0, 10))}
                </div>
                <div className="font-bold mt-0.5">Hak Cipta Pembuat Aplikasi</div>
                <QrTteSignatureMark
                  profile={workspace.database.profile}
                  payload={{
                    jenisDokumen: 'Catatan Resmi Pembuatan Aplikasi',
                    nomorAtauId: `${APP_BUILD_STAGES.length}-Tahap-${workspace.changeLog.length}-Log`,
                    penandaTangan: creatorNama.trim() || 'Pembuat Aplikasi',
                    nip: creatorNip.trim(),
                    tanggal: new Date().toISOString().slice(0, 10),
                    extra: workspace.database.profile.namaSekolah,
                  }}
                />
                <div className="font-bold underline">
                  {creatorNama.trim() || '....................'}
                </div>
                <div className="font-mono text-[11px] text-slate-700 mt-0.5">
                  NIP. {creatorNip.trim() || '....................'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'log' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-teal-700" />
              <h3 className="text-sm font-bold text-slate-900 font-display">
                Riwayat Pekerjaan Pengguna &amp; Titik Pemulihan
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari catatan perubahan..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <select
                value={modulFilter}
                onChange={(e) => setModulFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {modulOptions.map((m) => (
                  <option key={m} value={m}>
                    {m === 'Semua' ? 'Semua Modul' : m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-44">Waktu</th>
                  <th className="py-3 px-4 w-48">Modul &amp; Aksi</th>
                  <th className="py-3 px-4">Catatan Perubahan</th>
                  <th className="py-3 px-4 text-right w-48">Pemulihan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      Tidak ada catatan perubahan yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((entry, idx) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTime(entry.timestamp)}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">{entry.modul}</span>
                        <span className="text-slate-400"> · </span>
                        <span
                          className={
                            entry.aksi === 'Hapus'
                              ? 'text-red-700 font-medium'
                              : entry.aksi === 'Pulihkan'
                                ? 'text-amber-700 font-medium'
                                : 'text-teal-700 font-medium'
                          }
                        >
                          {entry.aksi}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700 leading-relaxed">{entry.ringkasan}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {idx === 0 ? (
                          <span className="text-[11px] font-medium text-emerald-700">Kondisi Aktif</span>
                        ) : entry.snapshot ? (
                          confirmEntryId === entry.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onRestoreSnapshot(entry);
                                  setConfirmEntryId(null);
                                  showNotice(`Aplikasi dipulihkan ke kondisi pada ${formatDateTime(entry.timestamp)}.`);
                                }}
                                className="px-2.5 py-1 text-[11px] font-medium bg-amber-700 text-white rounded-md hover:bg-amber-800 cursor-pointer"
                              >
                                Ya, Pulihkan
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmEntryId(null)}
                                className="px-2 py-1 text-[11px] font-medium border border-slate-200 text-slate-600 rounded-md cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmEntryId(entry.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-800 rounded-md cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> Pulihkan ke Titik Ini
                            </button>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400">Catatan saja</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
