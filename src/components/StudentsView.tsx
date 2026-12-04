import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FileDown,
  FileText,
  FolderOpen,
  GraduationCap,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type { KelasLevel, ModuleKey, SchoolDatabase, Student } from '../types/school';
import { downloadCsv, formatTanggalIndo, hitungNilaiAkhir, todayIso } from '../lib/formatters';
import { exportStudentsToWord } from '../lib/wordExport';
import {
  STUDENT_IMPORT_FIELDS,
  autoMapStudentColumns,
  extractDefaultKelasFromText,
  extractStudentsFromText,
  findBestStudentSheetIndex,
  mapSheetToStudents,
  parseUploadedFile,
  type ParsedDocumentResult,
} from '../lib/fileImporter';
import { KopSurat, QrTteSignatureMark } from './SchoolCrest';

interface StudentsViewProps {
  db: SchoolDatabase;
  initialKelas?: KelasLevel;
  onCreate: (student: Omit<Student, 'id'>) => Promise<void>;
  onBatchCreate: (students: Array<Omit<Student, 'id'>>, sourceName: string) => Promise<void>;
  onUpdate: (id: string, student: Partial<Student>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNavigateWithAction: (
    mod: ModuleKey,
    ctx: { studentId?: string; kelas?: KelasLevel; letterTemplate?: 'aktif' | 'mutasi' }
  ) => void;
}

const KELAS_LIST: KelasLevel[] = ['1', '2', '3', '4', '5', '6'];
const KELAS_DESC_LIST: KelasLevel[] = ['6', '5', '4', '3', '2', '1'];
const AGAMA_LIST = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu', 'Kepercayaan'];

const EMPTY_STUDENT: Omit<Student, 'id'> = {
  nis: '',
  nisn: '',
  nama: '',
  jenisKelamin: 'L',
  tempatLahir: '',
  tanggalLahir: '',
  agama: 'Islam',
  alamat: '',
  namaOrtu: '',
  noHpOrtu: '',
  kelas: '1',
  status: 'Aktif',
  tanggalMasuk: todayIso(),
};

function formatShortBirthDate(iso: string): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return iso;
}

function formatTtlDisplay(tempat: string, tanggal: string): string {
  const cleanTempat = tempat && tempat !== '-' ? tempat.trim() : '';
  const cleanTgl = formatShortBirthDate(tanggal);
  if (cleanTempat && cleanTgl) return `${cleanTempat}, ${cleanTgl}`;
  if (cleanTempat) return cleanTempat;
  if (cleanTgl) return cleanTgl;
  return '-';
}

export function StudentsView({
  db,
  initialKelas,
  onCreate,
  onBatchCreate,
  onUpdate,
  onDelete,
  onNavigateWithAction,
}: StudentsViewProps) {
  const [selectedKelas, setSelectedKelas] = useState<KelasLevel | 'all'>(initialKelas || 'all');
  const [statusFilter, setStatusFilter] = useState<'Aktif' | 'Semua'>('Aktif');
  const [search, setSearch] = useState('');
  const [showRekap, setShowRekap] = useState(true);
  const [editing, setEditing] = useState<Student | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [form, setForm] = useState<Omit<Student, 'id'>>(EMPTY_STUDENT);
  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // File Manager (PDF / Word / Excel) Import Modal state (fallback / manual review)
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState('');
  const [parsedDoc, setParsedDoc] = useState<ParsedDocumentResult | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [colMap, setColMap] = useState<Record<string, number>>({});
  const [defaultKelasImport, setDefaultKelasImport] = useState<KelasLevel>('1');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [excludedIndexes, setExcludedIndexes] = useState<Record<number, boolean>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.students.filter((s) => {
      if (selectedKelas !== 'all' && s.kelas !== selectedKelas) return false;
      if (statusFilter === 'Aktif' && s.status !== 'Aktif') return false;
      if (!q) return true;
      return (
        s.nama.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.namaOrtu.toLowerCase().includes(q) ||
        s.tempatLahir.toLowerCase().includes(q)
      );
    });
  }, [db.students, selectedKelas, statusFilter, search]);

  // Section A Recapitulation per class (L, P, Total, Agama)
  const rekapData = useMemo(() => {
    const activePool = db.students.filter((s) => statusFilter === 'Semua' || s.status === 'Aktif');
    const rows = KELAS_DESC_LIST.map((kls) => {
      const group = activePool.filter((s) => s.kelas === kls);
      const countAgama = (ag: string) =>
        group.filter((s) => (s.agama || 'Islam').toLowerCase() === ag.toLowerCase()).length;
      return {
        kelas: kls,
        L: group.filter((s) => s.jenisKelamin === 'L').length,
        P: group.filter((s) => s.jenisKelamin === 'P').length,
        total: group.length,
        Islam: countAgama('Islam'),
        Kristen: countAgama('Kristen'),
        Katolik: countAgama('Katolik'),
        Hindu: countAgama('Hindu'),
        Buddha: countAgama('Buddha'),
        Konghucu: countAgama('Konghucu'),
        Kepercayaan: countAgama('Kepercayaan'),
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        L: acc.L + r.L,
        P: acc.P + r.P,
        total: acc.total + r.total,
        Islam: acc.Islam + r.Islam,
        Kristen: acc.Kristen + r.Kristen,
        Katolik: acc.Katolik + r.Katolik,
        Hindu: acc.Hindu + r.Hindu,
        Buddha: acc.Buddha + r.Buddha,
        Konghucu: acc.Konghucu + r.Konghucu,
        Kepercayaan: acc.Kepercayaan + r.Kepercayaan,
      }),
      {
        L: 0,
        P: 0,
        total: 0,
        Islam: 0,
        Kristen: 0,
        Katolik: 0,
        Hindu: 0,
        Buddha: 0,
        Konghucu: 0,
        Kepercayaan: 0,
      }
    );

    return { rows, totals };
  }, [db.students, statusFilter]);

  const filteredLCount = filtered.filter((s) => s.jenisKelamin === 'L').length;
  const filteredPCount = filtered.filter((s) => s.jenisKelamin === 'P').length;

  function openAdd() {
    setEditing(null);
    setForm({
      ...EMPTY_STUDENT,
      kelas: selectedKelas === 'all' ? '1' : selectedKelas,
      nis: String(2600 + db.students.length + 1),
      tempatLahir: db.profile.kabupaten || 'Tolitoli',
    });
    setIsAddOpen(true);
  }

  function openEdit(student: Student) {
    setEditing(student);
    const { id: _id, ...rest } = student;
    setForm(rest);
    setIsAddOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const normalizedForm: Omit<Student, 'id'> = {
        ...form,
        tempatLahir: form.tempatLahir.trim() || '-',
        alamat: form.alamat.trim() || '-',
        namaOrtu: form.namaOrtu.trim() || '-',
        noHpOrtu: form.noHpOrtu.trim() || '-',
      };
      if (editing) {
        await onUpdate(editing.id, normalizedForm);
      } else {
        await onCreate(normalizedForm);
      }
      setIsAddOpen(false);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  }

  function prepareParsedResult(result: ParsedDocumentResult, fallbackKelas: KelasLevel) {
    let finalResult = result;
    const detectedKelas = extractDefaultKelasFromText(
      `${result.fileName}\n${result.rawText}`,
      fallbackKelas
    );
    if (finalResult.sheets.length === 0 && finalResult.rawText) {
      const extracted = extractStudentsFromText(finalResult.rawText, detectedKelas);
      if (extracted) {
        finalResult = { ...finalResult, sheets: [extracted] };
      }
    }
    const bestSheetIdx = findBestStudentSheetIndex(finalResult.sheets);
    const bestSheet = finalResult.sheets[bestSheetIdx] ?? null;
    const autoMap = bestSheet ? autoMapStudentColumns(bestSheet.headers) : {};
    return { finalResult, detectedKelas, bestSheetIdx, bestSheet, autoMap };
  }

  // Instant 1-tap File Manager import (automatically saves complete students directly into Data Siswa!)
  async function handleQuickFileImport(file: File | undefined) {
    if (!file) return;
    setImportLoading(true);
    setErrorMsg('');
    setNotice('');
    setImportError('');

    const baseKelas: KelasLevel = selectedKelas === 'all' ? '1' : selectedKelas;
    try {
      const rawParsed = await parseUploadedFile(file);
      const { finalResult, detectedKelas, bestSheetIdx, bestSheet, autoMap } = prepareParsedResult(
        rawParsed,
        baseKelas
      );

      if (bestSheet && autoMap.nama !== undefined) {
        const mapped = mapSheetToStudents(bestSheet, autoMap, {
          existingCount: db.students.length,
          defaultKelas: detectedKelas,
        });

        if (mapped.length > 0) {
          const existingNisnSet = new Set(
            db.students.map((s) => s.nisn.trim()).filter(Boolean)
          );
          const existingNameKelasSet = new Set(
            db.students.map((s) => `${s.nama.trim().toLowerCase()}__${s.kelas}`)
          );

          const toInsert = mapped.filter((stu) => {
            const hasDupNisn = stu.nisn.trim() !== '' && existingNisnSet.has(stu.nisn.trim());
            const hasDupName = existingNameKelasSet.has(
              `${stu.nama.trim().toLowerCase()}__${stu.kelas}`
            );
            return !hasDupNisn && !hasDupName;
          });
          const skippedCount = mapped.length - toInsert.length;

          if (toInsert.length > 0) {
            await onBatchCreate(toInsert, finalResult.fileName);
            const classesInBatch = Array.from(new Set(toInsert.map((s) => s.kelas)));
            if (classesInBatch.length === 1) {
              setSelectedKelas(classesInBatch[0]);
            } else {
              setSelectedKelas('all');
            }
            setNotice(
              `${toInsert.length} data siswa lengkap dari "${finalResult.fileName}" otomatis langsung masuk ke Data Siswa${
                skippedCount > 0 ? ` (${skippedCount} siswa sudah ada dilewati)` : ''
              }.`
            );
            setTimeout(() => setNotice(''), 6000);
            return;
          }

          // All detected students are already registered -> open preview modal so user can verify/override
          setDefaultKelasImport(detectedKelas);
          setParsedDoc(finalResult);
          setSheetIdx(bestSheetIdx);
          setColMap(autoMap);
          setExcludedIndexes({});
          setImportError(
            `Semua ${mapped.length} siswa dari "${finalResult.fileName}" sudah terdaftar di Data Siswa. Hilangkan centang filter duplikat di bawah jika ingin tetap menambahkan.`
          );
          setIsImportOpen(true);
          return;
        }
      }

      // Fallback: open mapping modal if table/columns need manual selection
      setDefaultKelasImport(detectedKelas);
      setParsedDoc(finalResult);
      setSheetIdx(bestSheetIdx);
      setColMap(autoMap);
      setExcludedIndexes({});
      setIsImportOpen(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file dari File Manager.');
      setTimeout(() => setErrorMsg(''), 6000);
    } finally {
      setImportLoading(false);
    }
  }

  async function handleSelectStudentFileInModal(file: File | undefined) {
    if (!file) return;
    setImportLoading(true);
    setImportError('');
    setExcludedIndexes({});
    try {
      const rawParsed = await parseUploadedFile(file);
      const { finalResult, detectedKelas, bestSheetIdx, autoMap } = prepareParsedResult(
        rawParsed,
        defaultKelasImport
      );
      setDefaultKelasImport(detectedKelas);
      setParsedDoc(finalResult);
      setSheetIdx(bestSheetIdx);
      setColMap(autoMap);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal membaca file dari File Manager.');
    } finally {
      setImportLoading(false);
    }
  }

  const activeImportSheet = parsedDoc?.sheets[sheetIdx] ?? null;

  const previewStudents = useMemo(() => {
    if (!activeImportSheet) return [];
    const mapped = mapSheetToStudents(activeImportSheet, colMap, {
      existingCount: db.students.length,
      defaultKelas: defaultKelasImport,
    });
    const existingNisnSet = new Set(db.students.map((s) => s.nisn.trim()).filter(Boolean));
    const existingNameKelasSet = new Set(
      db.students.map((s) => `${s.nama.trim().toLowerCase()}__${s.kelas}`)
    );

    return mapped.map((stu, idx) => {
      const isDuplicate =
        (stu.nisn.trim() !== '' && existingNisnSet.has(stu.nisn.trim())) ||
        existingNameKelasSet.has(`${stu.nama.trim().toLowerCase()}__${stu.kelas}`);
      return { stu, idx, isDuplicate };
    });
  }, [activeImportSheet, colMap, db.students, defaultKelasImport]);

  const selectedImportStudents = useMemo(() => {
    return previewStudents
      .filter((item) => !excludedIndexes[item.idx] && !(skipDuplicates && item.isDuplicate))
      .map((item) => item.stu);
  }, [previewStudents, excludedIndexes, skipDuplicates]);

  async function handleCommitStudentImport() {
    if (!parsedDoc || selectedImportStudents.length === 0) return;
    setImportLoading(true);
    try {
      await onBatchCreate(selectedImportStudents, parsedDoc.fileName);
      const classesInBatch = Array.from(new Set(selectedImportStudents.map((s) => s.kelas)));
      if (classesInBatch.length === 1) {
        setSelectedKelas(classesInBatch[0]);
      }
      setIsImportOpen(false);
      setNotice(
        `${selectedImportStudents.length} data siswa lengkap berhasil diambil dari "${parsedDoc.fileName}" dan disimpan permanen.`
      );
      setTimeout(() => setNotice(''), 5500);
    } finally {
      setImportLoading(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      `buku-induk-siswa-sdn-saladang-${todayIso()}.csv`,
      [
        'No',
        'NIS',
        'NISN',
        'Nama Lengkap',
        'L/P',
        'Tempat Lahir',
        'Tanggal Lahir',
        'Agama',
        'Kelas',
        'Orang Tua/Wali',
        'No HP',
        'Alamat',
        'Status',
      ],
      filtered.map((s, idx) => [
        idx + 1,
        s.nis,
        s.nisn || '-',
        s.nama,
        s.jenisKelamin,
        s.tempatLahir || '-',
        formatShortBirthDate(s.tanggalLahir) || '-',
        s.agama || 'Islam',
        `Kelas ${s.kelas}`,
        s.namaOrtu || '-',
        s.noHpOrtu || '-',
        s.alamat || '-',
        s.status,
      ])
    );
  }

  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';

  return (
    <div className="space-y-5">
      {notice && (
        <div className="no-print bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-2.5 rounded-lg flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="no-print bg-red-50 border border-red-200 text-red-800 text-xs font-medium px-4 py-2.5 rounded-lg">
          {errorMsg}
        </div>
      )}

      {/* Toolbar */}
      <div className="no-print bg-white border border-sky-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-sky-50/80 border border-sky-100 rounded-lg">
          <button
            onClick={() => setSelectedKelas('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedKelas === 'all'
                ? 'bg-white text-sky-900 shadow-sm'
                : 'text-slate-600 hover:text-sky-900'
            }`}
          >
            Semua ({db.students.filter((s) => statusFilter === 'Semua' || s.status === 'Aktif').length})
          </button>
          {KELAS_LIST.map((kls) => {
            const count = db.students.filter(
              (s) => s.kelas === kls && (statusFilter === 'Semua' || s.status === 'Aktif')
            ).length;
            return (
              <button
                key={kls}
                onClick={() => setSelectedKelas(kls)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedKelas === kls
                    ? 'bg-white text-sky-900 shadow-sm'
                    : 'text-slate-600 hover:text-sky-900'
                }`}
              >
                Kelas {kls} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NISN, wali..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'Aktif' | 'Semua')}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="Aktif">Status: Aktif</option>
            <option value="Semua">Semua Status</option>
          </select>

          <button
            onClick={() =>
              void exportStudentsToWord(
                filtered,
                db,
                selectedKelas === 'all' ? 'Semua Kelas' : `Kelas ${selectedKelas}`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-teal-700" />
            Unduh Word
          </button>

          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-slate-700" />
            Cetak PDF
          </button>

          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 whitespace-nowrap shrink-0 cursor-pointer">
            <FolderOpen className="w-3.5 h-3.5" />
            {importLoading ? 'Membaca File...' : 'Ambil File (PDF / Word)'}
            <input
              type="file"
              accept=".pdf,.docx,.doc,.xlsx,.xls,.csv"
              disabled={importLoading}
              onChange={(e) => {
                void handleQuickFileImport(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>

          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-sky-700 text-white rounded-lg hover:bg-sky-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Siswa
          </button>
        </div>
      </div>

      {/* Printable & Official Document Wrapper (Kop Surat + A. Rekapitulasi + B. Daftar Peserta Didik + TTD) */}
      <div className="print-sheet space-y-5">
        <div className="hidden print:block bg-white">
          <KopSurat profile={db.profile} />
          <div className="flex items-center justify-between text-xs mb-4">
            <div>
              <span className="font-semibold">Perihal</span> : Laporan Data Induk &amp; Rekapitulasi Peserta Didik
            </div>
            <div>
              {db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, {formatTanggalIndo(todayIso())}
            </div>
          </div>
        </div>

        {/* Section A: Rekapitulasi Jumlah Siswa per Kelas (Jenis Kelamin & Agama) */}
        <div className="bg-white border border-sky-200/80 rounded-xl overflow-hidden">
          <div
            onClick={() => setShowRekap((v) => !v)}
            className="px-4 py-3 border-b border-sky-100 bg-sky-50/60 flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="text-xs font-bold text-slate-900">
              A. Rekapitulasi Jumlah Siswa per Kelas (Jenis Kelamin &amp; Agama) — Total {rekapData.totals.total} Siswa (Laki-laki: {rekapData.totals.L}, Perempuan: {rekapData.totals.P})
            </div>
            <span className="no-print inline-flex items-center gap-1 text-[11px] font-medium text-sky-800">
              {showRekap ? (
                <>
                  Tutup <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Lihat Rekap <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </span>
          </div>

          {showRekap && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                    <th className="py-2 px-3">Kelas</th>
                    <th className="py-2 px-2.5 text-center">L</th>
                    <th className="py-2 px-2.5 text-center">P</th>
                    <th className="py-2 px-2.5 text-center">Total</th>
                    <th className="py-2 px-2.5 text-center">Islam</th>
                    <th className="py-2 px-2.5 text-center">Kristen</th>
                    <th className="py-2 px-2.5 text-center">Katolik</th>
                    <th className="py-2 px-2.5 text-center">Hindu</th>
                    <th className="py-2 px-2.5 text-center">Buddha</th>
                    <th className="py-2 px-2.5 text-center">Konghucu</th>
                    <th className="py-2 px-2.5 text-center">Kepercayaan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums font-mono">
                  {rekapData.rows.map((r) => (
                    <tr
                      key={r.kelas}
                      onClick={() => setSelectedKelas(r.kelas)}
                      className={`hover:bg-sky-50/50 cursor-pointer ${
                        selectedKelas === r.kelas ? 'bg-sky-50/80' : ''
                      }`}
                    >
                      <td className="py-1.5 px-3 font-sans font-semibold text-slate-900">
                        Kelas {r.kelas}
                      </td>
                      <td className="py-1.5 px-2.5 text-center text-slate-700">{r.L}</td>
                      <td className="py-1.5 px-2.5 text-center text-slate-700">{r.P}</td>
                      <td className="py-1.5 px-2.5 text-center font-bold text-slate-900">{r.total}</td>
                      <td className="py-1.5 px-2.5 text-center text-slate-700">{r.Islam}</td>
                      <td className="py-1.5 px-2.5 text-center text-slate-500">{r.Kristen}</td>
                      <td className="py-1.5 px-2.5 text-center text-slate-500">{r.Katolik}</td>
                      <td className="py-1.5 px-2.5 text-center text-slate-500">{r.Hindu}</td>
                      <td className="py-1.5 px-2.5 text-center text-slate-500">{r.Buddha}</td>
                      <td className="py-1.5 px-2.5 text-center text-slate-500">{r.Konghucu}</td>
                      <td className="py-1.5 px-2.5 text-center text-slate-500">{r.Kepercayaan}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-900">
                    <td className="py-2 px-3 font-sans">TOTAL KESELURUHAN</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.L}</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.P}</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.total}</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.Islam}</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.Kristen}</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.Katolik}</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.Hindu}</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.Buddha}</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.Konghucu}</td>
                    <td className="py-2 px-2.5 text-center">{rekapData.totals.Kepercayaan}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Section B: Daftar Peserta Didik Lengkap */}
        <div className="bg-white border border-sky-200/70 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-sky-100 bg-sky-50/40 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900">
              B. Daftar Peserta Didik ({filtered.length} siswa - L: {filteredLCount}, P: {filteredPCount})
            </div>
            <span className="no-print text-[11px] text-slate-500">
              Klik baris siswa untuk melihat biodata lengkap, absensi, nilai &amp; surat terkait
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">Belum ada data siswa yang cocok</p>
              <p className="text-xs text-slate-500 mt-1">
                Klik tombol di bawah untuk langsung mengambil daftar siswa dari File Manager (PDF, Word, Excel) atau tambah manual.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 cursor-pointer">
                  <FolderOpen className="w-3.5 h-3.5" />
                  {importLoading ? 'Membaca File...' : 'Ambil Langsung dari File Manager (PDF / Word)'}
                  <input
                    type="file"
                    accept=".pdf,.docx,.doc,.xlsx,.xls,.csv"
                    disabled={importLoading}
                    onChange={(e) => {
                      void handleQuickFileImport(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
                <button
                  onClick={openAdd}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-sky-700 text-white rounded-lg hover:bg-sky-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Siswa Pertama
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-sky-200/80 bg-sky-50/70 text-xs font-semibold text-sky-950">
                    <th className="py-3 px-3 text-center w-10">No</th>
                    <th className="py-3 px-3">Nama Siswa</th>
                    <th className="py-3 px-3">NISN / NIS</th>
                    <th className="py-3 px-2.5 text-center">L/P</th>
                    <th className="py-3 px-3">Tempat, Tgl Lahir</th>
                    <th className="py-3 px-3">Agama</th>
                    <th className="py-3 px-3">Kelas</th>
                    <th className="py-3 px-3">Orang Tua / Wali</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="no-print py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((s, idx) => (
                    <tr
                      key={s.id}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      onClick={() => setDetailStudent(s)}
                    >
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{s.nama}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                        <div>{s.nisn || '-'}</div>
                        {s.nis && <div className="text-[10px] text-slate-400">NIS: {s.nis}</div>}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-medium text-slate-800">
                        {s.jenisKelamin}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {formatTtlDisplay(s.tempatLahir, s.tanggalLahir)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{s.agama || 'Islam'}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                        Kelas {s.kelas}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div>{s.namaOrtu && s.namaOrtu !== '-' ? s.namaOrtu : '-'}</div>
                        {s.noHpOrtu && s.noHpOrtu !== '-' && (
                          <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                            {s.noHpOrtu}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                        <span
                          className={
                            s.status === 'Aktif'
                              ? 'text-emerald-700'
                              : s.status === 'Mutasi Keluar'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }
                        >
                          {s.status}
                        </span>
                      </td>
                      <td
                        className="no-print py-2.5 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() =>
                              onNavigateWithAction('nilai', { studentId: s.id, kelas: s.kelas })
                            }
                            title="Buka E-Rapor Siswa"
                            className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md cursor-pointer"
                          >
                            <GraduationCap className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() =>
                              onNavigateWithAction('surat', {
                                studentId: s.id,
                                letterTemplate: 'aktif',
                              })
                            }
                            title="Buat Surat Keterangan Aktif"
                            className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEdit(s)}
                            title="Edit Siswa"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              if (window.confirm(`Hapus data siswa ${s.nama}?`)) {
                                void onDelete(s.id);
                              }
                            }}
                            title="Hapus Siswa"
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Print Signature Block (Only when printing to PDF) */}
        <div className="hidden print:flex justify-end pt-6 text-xs text-center">
          <div className="w-64">
            <div>Mengetahui,</div>
            <div>Kepala {db.profile.namaSekolah}</div>
            <QrTteSignatureMark
              profile={db.profile}
              payload={{
                jenisDokumen: 'Laporan Data Induk & Rekapitulasi Siswa',
                nomorAtauId: `${selectedKelas === 'all' ? 'Semua-Kelas' : `Kelas-${selectedKelas}`}-${filtered.length}-Siswa`,
                penandaTangan: kepsekNama,
                nip: kepsekNip,
                tanggal: todayIso(),
                extra: db.profile.namaSekolah,
              }}
            />
            <div className="font-bold underline">{kepsekNama}</div>
            {kepsekNip && <div className="font-mono text-[11px]">NIP. {kepsekNip}</div>}
          </div>
        </div>
      </div>

      {/* Connected Student Detail Drawer */}
      {detailStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto p-6 border-l border-slate-200 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <div className="text-xs text-slate-500 font-mono">
                    NIS {detailStudent.nis || '-'} · NISN {detailStudent.nisn || '-'}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-1 font-display">
                    {detailStudent.nama}
                  </h3>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Kelas {detailStudent.kelas} · Status: {detailStudent.status}
                  </div>
                </div>
                <button
                  onClick={() => setDetailStudent(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Biodata */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-400">Tempat, Tgl Lahir</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {detailStudent.tempatLahir && detailStudent.tempatLahir !== '-'
                      ? `${detailStudent.tempatLahir}${
                          detailStudent.tanggalLahir
                            ? `, ${formatTanggalIndo(detailStudent.tanggalLahir)}`
                            : ''
                        }`
                      : detailStudent.tanggalLahir
                        ? formatTanggalIndo(detailStudent.tanggalLahir)
                        : '-'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Jenis Kelamin / Agama</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {detailStudent.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'} ·{' '}
                    {detailStudent.agama || 'Islam'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Orang Tua / Wali</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {detailStudent.namaOrtu || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Wali Kelas (dari PTK)</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {db.ptk.find((p) => p.waliKelas === detailStudent.kelas)?.nama || 'Belum diatur'}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-slate-400">Alamat</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {detailStudent.alamat || '-'}
                  </div>
                </div>
              </div>

              {/* Live Attendance Connection */}
              {(() => {
                const att = db.attendance.filter((a) => a.studentId === detailStudent.id);
                const h = att.filter((a) => a.status === 'H').length;
                const s = att.filter((a) => a.status === 'S').length;
                const i = att.filter((a) => a.status === 'I').length;
                const a = att.filter((a) => a.status === 'A').length;
                return (
                  <div className="border-t border-slate-200 pt-4">
                    <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-teal-700" /> Rekap Absensi Terhubung
                    </h4>
                    <div className="grid grid-cols-4 gap-2 mt-2.5 text-center">
                      <div className="bg-slate-50 rounded-lg py-2 px-2">
                        <div className="text-base font-bold text-emerald-700 tabular-nums">{h}</div>
                        <div className="text-[11px] text-slate-500">Hadir</div>
                      </div>
                      <div className="bg-slate-50 rounded-lg py-2 px-2">
                        <div className="text-base font-bold text-amber-700 tabular-nums">{s}</div>
                        <div className="text-[11px] text-slate-500">Sakit</div>
                      </div>
                      <div className="bg-slate-50 rounded-lg py-2 px-2">
                        <div className="text-base font-bold text-slate-700 tabular-nums">{i}</div>
                        <div className="text-[11px] text-slate-500">Izin</div>
                      </div>
                      <div className="bg-slate-50 rounded-lg py-2 px-2">
                        <div className="text-base font-bold text-red-700 tabular-nums">{a}</div>
                        <div className="text-[11px] text-slate-500">Alpa</div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Live Grades Connection */}
              {(() => {
                const studentGrades = db.grades.filter((g) => g.studentId === detailStudent.id);
                return (
                  <div className="border-t border-slate-200 pt-4">
                    <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                      Nilai Rapor ({db.profile.semester})
                    </h4>
                    {studentGrades.length === 0 ? (
                      <p className="text-xs text-slate-500 mt-2">
                        Belum ada nilai diinput untuk siswa ini.
                      </p>
                    ) : (
                      <div className="mt-2 divide-y divide-slate-100 text-xs">
                        {studentGrades.map((g) => {
                          const mapel = db.subjects.find((m) => m.id === g.mapelId);
                          return (
                            <div key={g.id} className="py-1.5 flex items-center justify-between">
                              <span className="text-slate-700">{mapel?.nama || g.mapelId}</span>
                              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                {hitungNilaiAkhir(g)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Live Letters Connection */}
              {(() => {
                const studentLetters = db.letters.filter((l) => l.studentId === detailStudent.id);
                return (
                  <div className="border-t border-slate-200 pt-4">
                    <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                      Riwayat Surat Terkait ({studentLetters.length})
                    </h4>
                    {studentLetters.length === 0 ? (
                      <p className="text-xs text-slate-500 mt-2">Belum ada surat yang diterbitkan.</p>
                    ) : (
                      <div className="mt-2 space-y-2 text-xs">
                        {studentLetters.map((l) => (
                          <div key={l.id} className="p-2.5 bg-slate-50 rounded-lg">
                            <div className="font-mono text-[11px] text-slate-500">{l.nomorSurat}</div>
                            <div className="font-medium text-slate-900 mt-0.5">{l.perihal}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="pt-4 border-t border-slate-200 mt-6 flex flex-wrap gap-2">
              <button
                onClick={() =>
                  onNavigateWithAction('nilai', {
                    studentId: detailStudent.id,
                    kelas: detailStudent.kelas,
                  })
                }
                className="flex-1 px-3 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer whitespace-nowrap"
              >
                Cetak Rapor Siswa
              </button>
              <button
                onClick={() =>
                  onNavigateWithAction('surat', {
                    studentId: detailStudent.id,
                    letterTemplate: 'aktif',
                  })
                }
                className="flex-1 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Surat Keterangan Aktif
              </button>
              <button
                onClick={() =>
                  onNavigateWithAction('surat', {
                    studentId: detailStudent.id,
                    letterTemplate: 'mutasi',
                  })
                }
                className="px-3 py-2 text-xs font-medium bg-white border border-amber-300 text-amber-800 rounded-lg hover:bg-amber-50 cursor-pointer whitespace-nowrap"
              >
                Surat Mutasi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">
                {editing ? 'Edit Data Peserta Didik' : 'Tambah Peserta Didik Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">NIS</label>
                <input
                  value={form.nis}
                  onChange={(e) => setForm({ ...form, nis: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">NISN</label>
                <input
                  value={form.nisn}
                  onChange={(e) => setForm({ ...form, nisn: e.target.value })}
                  placeholder="Kosongkan jika belum ada"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Lengkap</label>
                <input
                  required
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kelas</label>
                <select
                  value={form.kelas}
                  onChange={(e) => setForm({ ...form, kelas: e.target.value as KelasLevel })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {KELAS_LIST.map((k) => (
                    <option key={k} value={k}>
                      Kelas {k}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jenis Kelamin</label>
                <select
                  value={form.jenisKelamin}
                  onChange={(e) => setForm({ ...form, jenisKelamin: e.target.value as 'L' | 'P' })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="L">Laki-laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tempat Lahir</label>
                <input
                  value={form.tempatLahir}
                  onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Lahir</label>
                <input
                  type="date"
                  value={form.tanggalLahir}
                  onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Agama</label>
                <select
                  value={form.agama}
                  onChange={(e) => setForm({ ...form, agama: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {AGAMA_LIST.map((ag) => (
                    <option key={ag} value={ag}>
                      {ag}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status Siswa</label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as Student['status'] })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Mutasi Keluar">Mutasi Keluar</option>
                  <option value="Lulus">Lulus</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Orang Tua / Wali</label>
                <input
                  value={form.namaOrtu}
                  onChange={(e) => setForm({ ...form, namaOrtu: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">No. HP Orang Tua</label>
                <input
                  value={form.noHpOrtu}
                  onChange={(e) => setForm({ ...form, noHpOrtu: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Alamat Lengkap</label>
                <input
                  value={form.alamat}
                  onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Siswa'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fallback / Manual Mapping Modal for File Manager (PDF, Word, Excel) */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-display flex items-center gap-2">
                  <FolderOpen className="w-5 h-5 text-indigo-700" />
                  Pratinjau &amp; Penyesuaian Kolom File Siswa (PDF, Word &amp; Excel)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sesuaikan pilihan tabel atau pemetaan kolom jika format dokumen berbeda, lalu simpan ke Data Siswa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {importError && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium px-4 py-2.5 rounded-lg">
                {importError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
              <div className="sm:col-span-2">
                <label className="block border-2 border-dashed border-indigo-200 hover:border-indigo-400 bg-indigo-50/40 hover:bg-indigo-50/70 transition-colors rounded-xl px-4 py-5 text-center cursor-pointer">
                  <div className="text-xs font-bold text-indigo-900">
                    {importLoading
                      ? 'Sedang membaca isi file...'
                      : parsedDoc
                        ? `Pilih File Lain (${parsedDoc.fileName})`
                        : 'Klik di sini untuk Membuka File Manager (PDF / Word / Excel)'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Mendukung .pdf, .docx, .xlsx, .xls, dan .csv
                  </div>
                  <input
                    type="file"
                    accept=".pdf,.docx,.doc,.xlsx,.xls,.csv"
                    onChange={(e) => {
                      void handleSelectStudentFileInModal(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="space-y-2">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Kelas Bawaan (Jika Tanpa Kolom Kelas)
                  </label>
                  <select
                    value={defaultKelasImport}
                    onChange={(e) => setDefaultKelasImport(e.target.value as KelasLevel)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {KELAS_LIST.map((k) => (
                      <option key={k} value={k}>
                        Kelas {k}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  Lewati siswa yang sudah ada (NISN/Nama sama)
                </label>
              </div>
            </div>

            {parsedDoc && activeImportSheet && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{parsedDoc.fileName}</span>
                    <span className="text-slate-500">
                      {' '}
                      · {parsedDoc.fileKind.toUpperCase()} · {parsedDoc.pageOrSheetSummary}
                    </span>
                  </div>
                  {parsedDoc.sheets.length > 1 && (
                    <select
                      value={sheetIdx}
                      onChange={(e) => {
                        const idx = Number(e.target.value);
                        setSheetIdx(idx);
                        setExcludedIndexes({});
                        if (parsedDoc.sheets[idx]) {
                          setColMap(autoMapStudentColumns(parsedDoc.sheets[idx].headers));
                        }
                      }}
                      className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                    >
                      {parsedDoc.sheets.map((sh, i) => (
                        <option key={sh.name} value={i}>
                          {sh.name} ({sh.rows.length} baris)
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Column Mapping */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800">
                    Pemetaan Kolom Otomatis (Sesuaikan Jika Kolom File Berbeda)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
                    {STUDENT_IMPORT_FIELDS.map((field) => (
                      <div key={field.key}>
                        <label className="block font-medium text-slate-600 mb-0.5 text-[11px]">
                          {field.label}
                        </label>
                        <select
                          value={colMap[field.key] ?? ''}
                          onChange={(e) =>
                            setColMap((prev) => {
                              const next = { ...prev };
                              if (e.target.value === '') delete next[field.key];
                              else next[field.key] = Number(e.target.value);
                              return next;
                            })
                          }
                          className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-[11px]"
                        >
                          <option value="">-- Abaikan --</option>
                          {activeImportSheet.headers.map((h, idx) => (
                            <option key={idx} value={idx}>
                              Kolom {idx + 1}: {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preview Table */}
                <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-64 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-sky-50 border-b border-sky-200 text-sky-950 font-semibold">
                      <tr>
                        <th className="py-2 px-3 w-10 text-center">Pilih</th>
                        <th className="py-2 px-3">Nama Siswa</th>
                        <th className="py-2 px-3">NISN</th>
                        <th className="py-2 px-3">L/P</th>
                        <th className="py-2 px-3">Tempat, Tgl Lahir</th>
                        <th className="py-2 px-3">Agama</th>
                        <th className="py-2 px-3">Kelas</th>
                        <th className="py-2 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewStudents.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-6 text-center text-slate-500">
                            Belum ada baris siswa terpetakan. Pastikan kolom &ldquo;Nama Siswa&rdquo; sudah dipilih di atas.
                          </td>
                        </tr>
                      ) : (
                        previewStudents.map(({ stu, idx, isDuplicate }) => {
                          const disabledByDup = skipDuplicates && isDuplicate;
                          const checked = !excludedIndexes[idx] && !disabledByDup;
                          return (
                            <tr
                              key={idx}
                              className={disabledByDup ? 'bg-amber-50/40 text-slate-400' : 'hover:bg-slate-50'}
                            >
                              <td className="py-2 px-3 text-center">
                                <input
                                  type="checkbox"
                                  disabled={disabledByDup}
                                  checked={checked}
                                  onChange={(e) =>
                                    setExcludedIndexes((prev) => ({
                                      ...prev,
                                      [idx]: !e.target.checked,
                                    }))
                                  }
                                />
                              </td>
                              <td className="py-2 px-3 font-semibold text-slate-900">{stu.nama}</td>
                              <td className="py-2 px-3 font-mono text-[11px]">{stu.nisn || '-'}</td>
                              <td className="py-2 px-3">{stu.jenisKelamin}</td>
                              <td className="py-2 px-3">{formatTtlDisplay(stu.tempatLahir, stu.tanggalLahir)}</td>
                              <td className="py-2 px-3">{stu.agama}</td>
                              <td className="py-2 px-3">Kelas {stu.kelas}</td>
                              <td className="py-2 px-3 text-[11px]">
                                {isDuplicate ? (
                                  <span className="text-amber-700 font-medium">Sudah ada</span>
                                ) : (
                                  <span className="text-emerald-700 font-medium">{stu.status}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {parsedDoc && !activeImportSheet && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-2 text-xs text-amber-950">
                <div className="font-bold">
                  Teks PDF/Word terbaca, namun tidak ditemukan tabel atau daftar bernomor siswa.
                </div>
                <p>
                  Pastikan PDF/Word bukan hasil scan gambar murni dan memiliki kolom atau baris daftar nama siswa.
                </p>
                {parsedDoc.rawText && (
                  <pre className="p-2.5 bg-white border border-amber-200 rounded max-h-32 overflow-y-auto text-[11px] font-mono whitespace-pre-wrap text-slate-700">
                    {parsedDoc.rawText.slice(0, 800)}
                  </pre>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {selectedImportStudents.length > 0
                  ? `${selectedImportStudents.length} siswa siap ditambahkan ke Data Siswa`
                  : 'Pilih file atau sesuaikan pemetaan kolom terlebih dahulu'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsImportOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={importLoading || selectedImportStudents.length === 0}
                  onClick={() => void handleCommitStudentImport()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {importLoading
                    ? 'Menyimpan...'
                    : `Simpan ${selectedImportStudents.length} Siswa ke Data Siswa`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
