import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Calendar,
  Check,
  Download,
  FileDown,
  Printer,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  DailyGradeRecord,
  GradeRecord,
  KelasLevel,
  SchoolDatabase,
  StudentRaporNote,
} from '../types/school';
import {
  BULAN_ID,
  downloadCsv,
  formatTanggalIndo,
  getNamaBulan,
  hitungNilaiAkhir,
  predikatNilai,
  todayIso,
} from '../lib/formatters';
import {
  exportBatchRaporToWord,
  exportDailyGradesToWord,
  exportLegerToWord,
  exportRaporToWord,
} from '../lib/wordExport';
import { KopSurat, QrTteSignatureMark } from './SchoolCrest';

interface GradesRaporViewProps {
  db: SchoolDatabase;
  initialKelas?: KelasLevel;
  initialStudentId?: string;
  onSaveGrades: (entries: Array<Omit<GradeRecord, 'id'>>) => Promise<void>;
  onSaveRaporNote: (note: Omit<StudentRaporNote, 'id'>) => Promise<void>;
  onSaveDailyGrades: (entries: Array<Omit<DailyGradeRecord, 'id'>>) => Promise<void>;
  onDeleteDailyGradesSession: (params: {
    kelas: KelasLevel;
    mapelId: string;
    tanggal: string;
    jenis: DailyGradeRecord['jenis'];
  }) => Promise<void>;
}

const KELAS_LIST: KelasLevel[] = ['1', '2', '3', '4', '5', '6'];
const JENIS_HARIAN_LIST: DailyGradeRecord['jenis'][] = ['Tugas', 'UH', 'Praktik', 'Keaktifan'];

function buildYearOptions(currentYear: number): number[] {
  const years: number[] = [];
  for (let y = currentYear - 3; y <= currentYear + 2; y += 1) {
    years.push(y);
  }
  return years;
}

function clampDateToMonthYear(currentIso: string, bulan: number, tahun: number): string {
  const parts = currentIso.split('-');
  const existingDay = Number(parts[2]) || 1;
  const maxDay = new Date(tahun, bulan, 0).getDate();
  const safeDay = Math.min(Math.max(1, existingDay), maxDay);
  return `${tahun}-${String(bulan).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function getDefaultKeputusanRapor(
  studentKelas: KelasLevel | undefined,
  semester: string
): string {
  if (semester === 'Ganjil') {
    return 'Melanjutkan ke Semester Berikutnya';
  }
  if (studentKelas === '6') {
    return 'Lulus dari Satuan Pendidikan';
  }
  const nextKelas = Math.min(6, (Number(studentKelas) || 1) + 1);
  return `Naik ke Kelas ${nextKelas}`;
}

function getKeputusanBadgeInfo(keputusan: string): {
  label: string;
  styleClass: string;
} {
  const lower = keputusan.toLowerCase();
  if (lower.includes('tidak naik')) {
    return {
      label: 'TIDAK NAIK KELAS',
      styleClass: 'border-rose-700 bg-rose-50 text-rose-800',
    };
  }
  if (lower.includes('tidak lulus') || lower.includes('belum lulus')) {
    return {
      label: 'TIDAK LULUS',
      styleClass: 'border-rose-700 bg-rose-50 text-rose-800',
    };
  }
  if (lower.includes('lulus')) {
    return {
      label: 'LULUS',
      styleClass: 'border-emerald-700 bg-emerald-50 text-emerald-800',
    };
  }
  if (lower.includes('naik')) {
    return {
      label: 'NAIK KELAS',
      styleClass: 'border-teal-700 bg-teal-50 text-teal-800',
    };
  }
  return {
    label: 'LANJUT SEMESTER',
    styleClass: 'border-slate-700 bg-slate-100 text-slate-800',
  };
}

export function GradesRaporView({
  db,
  initialKelas,
  initialStudentId,
  onSaveGrades,
  onSaveRaporNote,
  onSaveDailyGrades,
  onDeleteDailyGradesSession,
}: GradesRaporViewProps) {
  const now = new Date();
  const [mode, setMode] = useState<'harian' | 'input' | 'leger' | 'rapor'>(
    initialStudentId ? 'rapor' : 'harian'
  );
  const [kelas, setKelas] = useState<KelasLevel>(initialKelas || '6');
  const [mapelId, setMapelId] = useState<string>(db.subjects[0]?.id || '');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(initialStudentId || '');
  const [saving, setSaving] = useState(false);
  const [batchExporting, setBatchExporting] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  // Bulan, Tahun, Tanggal & Jenis for Nilai Harian & Leger
  const [selectedBulan, setSelectedBulan] = useState<number>(now.getMonth() + 1);
  const [selectedTahun, setSelectedTahun] = useState<number>(now.getFullYear());
  const [tanggalHarian, setTanggalHarian] = useState<string>(todayIso());
  const [jenisHarian, setJenisHarian] = useState<DailyGradeRecord['jenis']>('Tugas');
  const [confirmDeleteSessionKey, setConfirmDeleteSessionKey] = useState<string | null>(null);

  // Leger source switcher: Semester (Rapor) or Monthly Daily Grades
  const [legerSource, setLegerSource] = useState<'semester' | 'bulanan'>('semester');

  const yearOptions = useMemo(() => {
    const base = buildYearOptions(now.getFullYear());
    const fromData = db.dailyGrades.map((d) => d.tahun);
    return Array.from(new Set([...base, ...fromData])).sort((a, b) => a - b);
  }, [db.dailyGrades, now]);

  const classStudents = useMemo(
    () => db.students.filter((s) => s.status === 'Aktif' && s.kelas === kelas),
    [db.students, kelas]
  );

  useEffect(() => {
    if (initialStudentId) {
      const found = db.students.find((s) => s.id === initialStudentId);
      if (found) {
        setKelas(found.kelas);
        setSelectedStudentId(found.id);
        setMode('rapor');
      }
    }
  }, [initialStudentId, db.students]);

  useEffect(() => {
    if (!classStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(classStudents[0]?.id || '');
    }
  }, [classStudents, selectedStudentId]);

  useEffect(() => {
    if (!db.subjects.some((m) => m.id === mapelId)) {
      setMapelId(db.subjects[0]?.id || '');
    }
  }, [db.subjects, mapelId]);

  // Daily Grades Draft for selected (kelas, mapelId, tanggalHarian, jenisHarian)
  const [dailyDraft, setDailyDraft] = useState<
    Record<string, { nilai: string; catatan: string }>
  >({});

  useEffect(() => {
    const next: Record<string, { nilai: string; catatan: string }> = {};
    for (const s of classStudents) {
      const existing = db.dailyGrades.find(
        (d) =>
          d.studentId === s.id &&
          d.kelas === kelas &&
          d.mapelId === mapelId &&
          d.tanggal === tanggalHarian &&
          d.jenis === jenisHarian
      );
      next[s.id] = {
        nilai: existing !== undefined ? String(existing.nilai) : '',
        catatan: existing?.catatan ?? '',
      };
    }
    setDailyDraft(next);
  }, [classStudents, db.dailyGrades, kelas, mapelId, tanggalHarian, jenisHarian]);

  // Monthly Daily Grade sessions for matrix table
  const monthlyDailyRecords = useMemo(
    () =>
      db.dailyGrades.filter(
        (d) =>
          d.kelas === kelas &&
          d.mapelId === mapelId &&
          d.bulan === selectedBulan &&
          d.tahun === selectedTahun
      ),
    [db.dailyGrades, kelas, mapelId, selectedBulan, selectedTahun]
  );

  const monthlySessions = useMemo(() => {
    const map = new Map<string, { tanggal: string; jenis: DailyGradeRecord['jenis'] }>();
    for (const rec of monthlyDailyRecords) {
      const key = `${rec.tanggal}__${rec.jenis}`;
      if (!map.has(key)) {
        map.set(key, { tanggal: rec.tanggal, jenis: rec.jenis });
      }
    }
    return Array.from(map.entries())
      .sort(
        (a, b) =>
          a[1].tanggal.localeCompare(b[1].tanggal) || a[1].jenis.localeCompare(b[1].jenis)
      )
      .map(([key, val]) => ({ key, ...val }));
  }, [monthlyDailyRecords]);

  // Semester Grades Draft
  const [gradeDraft, setGradeDraft] = useState<
    Record<
      string,
      { formatif: number; sumatifLingkup: number; pts: number; pas: number; deskripsi: string }
    >
  >({});

  useEffect(() => {
    const next: Record<
      string,
      { formatif: number; sumatifLingkup: number; pts: number; pas: number; deskripsi: string }
    > = {};
    for (const s of classStudents) {
      const existing = db.grades.find(
        (g) =>
          g.studentId === s.id &&
          g.mapelId === mapelId &&
          g.tahunPelajaran === db.profile.tahunPelajaran &&
          g.semester === db.profile.semester
      );
      next[s.id] = {
        formatif: existing?.formatif ?? 80,
        sumatifLingkup: existing?.sumatifLingkup ?? 80,
        pts: existing?.pts ?? 80,
        pas: existing?.pas ?? 80,
        deskripsi:
          existing?.deskripsi ??
          'Menunjukkan penguasaan kompetensi dasar dengan baik pada semester ini.',
      };
    }
    setGradeDraft(next);
  }, [classStudents, db.grades, mapelId, db.profile.tahunPelajaran, db.profile.semester]);

  const activeSubject = db.subjects.find((m) => m.id === mapelId);
  const activeStudent = classStudents.find((s) => s.id === selectedStudentId) || classStudents[0];
  const waliKelas = db.ptk.find((p) => p.waliKelas === kelas);
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';

  const [noteForm, setNoteForm] = useState<Omit<StudentRaporNote, 'id'>>({
    studentId: activeStudent?.id || '',
    tahunPelajaran: db.profile.tahunPelajaran,
    semester: db.profile.semester,
    catatanWali: '',
    ekskulNama: 'Pramuka',
    ekskulPredikat: 'Baik',
    keputusanNaik: getDefaultKeputusanRapor(activeStudent?.kelas, db.profile.semester),
  });

  useEffect(() => {
    if (!activeStudent) return;
    const existing = db.raporNotes.find(
      (n) =>
        n.studentId === activeStudent.id &&
        n.tahunPelajaran === db.profile.tahunPelajaran &&
        n.semester === db.profile.semester
    );
    setNoteForm({
      studentId: activeStudent.id,
      tahunPelajaran: db.profile.tahunPelajaran,
      semester: db.profile.semester,
      catatanWali:
        existing?.catatanWali ||
        `${activeStudent.nama} menunjukkan perkembangan belajar yang baik dan aktif berpartisipasi dalam kegiatan kelas.`,
      ekskulNama: existing?.ekskulNama || 'Pramuka',
      ekskulPredikat: existing?.ekskulPredikat || 'Baik',
      keputusanNaik:
        existing?.keputusanNaik ||
        getDefaultKeputusanRapor(activeStudent.kelas, db.profile.semester),
    });
  }, [activeStudent, db.raporNotes, db.profile.tahunPelajaran, db.profile.semester]);

  function handleChangeBulanTahun(nextBulan: number, nextTahun: number) {
    setSelectedBulan(nextBulan);
    setSelectedTahun(nextTahun);
    setTanggalHarian((prev) => clampDateToMonthYear(prev, nextBulan, nextTahun));
  }

  function handleChangeTanggalHarian(nextIso: string) {
    setTanggalHarian(nextIso);
    const parts = nextIso.split('-');
    if (parts.length === 3) {
      const y = Number(parts[0]);
      const m = Number(parts[1]);
      if (!Number.isNaN(y) && y > 1990) setSelectedTahun(y);
      if (!Number.isNaN(m) && m >= 1 && m <= 12) setSelectedBulan(m);
    }
  }

  async function handleSaveDailyGrades() {
    if (!mapelId || classStudents.length === 0) return;
    const entries: Array<Omit<DailyGradeRecord, 'id'>> = [];
    const parts = tanggalHarian.split('-');
    const yr = Number(parts[0]) || selectedTahun;
    const mo = Number(parts[1]) || selectedBulan;

    for (const s of classStudents) {
      const item = dailyDraft[s.id];
      if (!item || item.nilai.trim() === '') continue;
      const numeric = Math.max(0, Math.min(100, Number(item.nilai)));
      if (Number.isNaN(numeric)) continue;
      entries.push({
        studentId: s.id,
        kelas,
        mapelId,
        tanggal: tanggalHarian,
        bulan: mo,
        tahun: yr,
        nilai: numeric,
        jenis: jenisHarian,
        catatan: item.catatan.trim(),
      });
    }

    if (entries.length === 0) {
      setSavedNotice('Masukkan minimal 1 nilai siswa sebelum menyimpan.');
      setTimeout(() => setSavedNotice(''), 3000);
      return;
    }

    setSaving(true);
    try {
      await onSaveDailyGrades(entries);
      setSavedNotice(
        `Nilai harian ${activeSubject?.singkatan || activeSubject?.nama || ''} (${formatTanggalIndo(tanggalHarian)}) untuk ${entries.length} siswa tersimpan.`
      );
      setTimeout(() => setSavedNotice(''), 3500);
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncMonthlyToFormatif() {
    if (!mapelId || monthlyDailyRecords.length === 0) return;
    const entries: Array<Omit<GradeRecord, 'id'>> = [];

    for (const s of classStudents) {
      const recs = monthlyDailyRecords.filter((r) => r.studentId === s.id);
      if (recs.length === 0) continue;
      const avg = Math.round(recs.reduce((sum, r) => sum + r.nilai, 0) / recs.length);
      const existing = db.grades.find(
        (g) =>
          g.studentId === s.id &&
          g.mapelId === mapelId &&
          g.tahunPelajaran === db.profile.tahunPelajaran &&
          g.semester === db.profile.semester
      );
      entries.push({
        studentId: s.id,
        kelas,
        tahunPelajaran: db.profile.tahunPelajaran,
        semester: db.profile.semester,
        mapelId,
        formatif: avg,
        sumatifLingkup: existing?.sumatifLingkup ?? 80,
        pts: existing?.pts ?? 80,
        pas: existing?.pas ?? 80,
        deskripsi:
          existing?.deskripsi ||
          'Menunjukkan penguasaan kompetensi dasar dengan baik pada semester ini.',
      });
    }

    if (entries.length === 0) return;
    setSaving(true);
    try {
      await onSaveGrades(entries);
      setSavedNotice(
        `Rata-rata nilai harian ${getNamaBulan(selectedBulan)} ${selectedTahun} disinkronkan ke Nilai Formatif (${entries.length} siswa).`
      );
      setTimeout(() => setSavedNotice(''), 4000);
    } finally {
      setSaving(false);
    }
  }

  function handleExportDailyCsv() {
    const headers = [
      'No',
      'NISN',
      'Nama Siswa',
      ...monthlySessions.map((ses) => `${ses.tanggal} (${ses.jenis})`),
      `Rata-rata ${getNamaBulan(selectedBulan)} ${selectedTahun}`,
    ];
    const rows = classStudents.map((s, idx) => {
      const recs = monthlyDailyRecords.filter((r) => r.studentId === s.id);
      const avg =
        recs.length > 0 ? Math.round(recs.reduce((a, b) => a + b.nilai, 0) / recs.length) : '-';
      return [
        idx + 1,
        s.nisn || '-',
        s.nama,
        ...monthlySessions.map((ses) => {
          const match = recs.find((r) => r.tanggal === ses.tanggal && r.jenis === ses.jenis);
          return match ? match.nilai : '-';
        }),
        avg,
      ];
    });
    downloadCsv(
      `nilai-harian-kls-${kelas}-${getNamaBulan(selectedBulan).toLowerCase()}-${selectedTahun}.csv`,
      headers,
      rows
    );
  }

  async function handleSaveGrades() {
    if (!mapelId) return;
    setSaving(true);
    try {
      await onSaveGrades(
        classStudents.map((s) => {
          const d = gradeDraft[s.id] || {
            formatif: 80,
            sumatifLingkup: 80,
            pts: 80,
            pas: 80,
            deskripsi: '',
          };
          return {
            studentId: s.id,
            kelas,
            tahunPelajaran: db.profile.tahunPelajaran,
            semester: db.profile.semester,
            mapelId,
            ...d,
          };
        })
      );
      setSavedNotice(`Nilai ${activeSubject?.nama || ''} Kelas ${kelas} tersimpan.`);
      setTimeout(() => setSavedNotice(''), 3000);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveNote() {
    if (!activeStudent) return;
    setSaving(true);
    try {
      await onSaveRaporNote(noteForm);
      setSavedNotice(`Catatan rapor ${activeStudent.nama} diperbarui.`);
      setTimeout(() => setSavedNotice(''), 3000);
    } finally {
      setSaving(false);
    }
  }

  // Leger computation (supports Semester Rapor OR Monthly Daily Averages)
  const legerData = useMemo(() => {
    const getScore = (studentId: string, subjId: string): number | null => {
      if (legerSource === 'semester') {
        const g = db.grades.find(
          (item) =>
            item.studentId === studentId &&
            item.mapelId === subjId &&
            item.tahunPelajaran === db.profile.tahunPelajaran &&
            item.semester === db.profile.semester
        );
        return g ? hitungNilaiAkhir(g) : null;
      }
      const recs = db.dailyGrades.filter(
        (d) =>
          d.studentId === studentId &&
          d.mapelId === subjId &&
          d.bulan === selectedBulan &&
          d.tahun === selectedTahun
      );
      if (recs.length === 0) return null;
      return Math.round(recs.reduce((s, r) => s + r.nilai, 0) / recs.length);
    };

    const rows = classStudents.map((s) => {
      const scores = db.subjects.map((subj) => getScore(s.id, subj.id));
      const valid = scores.filter((v): v is number => v !== null);
      const jumlah = valid.reduce((a, b) => a + b, 0);
      const rata = valid.length > 0 ? Number((jumlah / valid.length).toFixed(1)) : 0;

      const att = db.attendance.filter((a) => a.studentId === s.id);
      const sakit = att.filter((a) => a.status === 'S').length;
      const izin = att.filter((a) => a.status === 'I').length;
      const alpa = att.filter((a) => a.status === 'A').length;

      return {
        student: s,
        scores,
        jumlah,
        rata,
        hasGrades: valid.length > 0,
        sia: `${sakit}/${izin}/${alpa}`,
      };
    });

    const ranked = [...rows]
      .filter((r) => r.hasGrades)
      .sort((a, b) => b.rata - a.rata || b.jumlah - a.jumlah);

    const rankMap = new Map<string, number>();
    ranked.forEach((r, idx) => rankMap.set(r.student.id, idx + 1));

    const subjectStats = db.subjects.map((_, sIdx) => {
      const vals = rows.map((r) => r.scores[sIdx]).filter((v): v is number => v !== null);
      if (vals.length === 0) return { avg: '-', max: '-', min: '-' };
      return {
        avg: (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1),
        max: String(Math.max(...vals)),
        min: String(Math.min(...vals)),
      };
    });

    const classAvgAll =
      ranked.length > 0
        ? (ranked.reduce((a, b) => a + b.rata, 0) / ranked.length).toFixed(1)
        : '-';

    return { rows, rankMap, subjectStats, classAvgAll };
  }, [
    classStudents,
    db.subjects,
    db.grades,
    db.dailyGrades,
    db.attendance,
    db.profile.tahunPelajaran,
    db.profile.semester,
    legerSource,
    selectedBulan,
    selectedTahun,
  ]);

  function handleExportLegerCsv() {
    const headers = [
      'No',
      'NISN',
      'Nama Siswa',
      'L/P',
      ...db.subjects.map((m) => m.singkatan || m.kode),
      'Jumlah',
      'Rata-rata',
      'Peringkat',
      'S/I/A',
    ];
    const rows = legerData.rows.map((r, idx) => [
      idx + 1,
      r.student.nisn || '-',
      r.student.nama,
      r.student.jenisKelamin,
      ...r.scores.map((sc) => (sc !== null ? sc : '-')),
      r.hasGrades ? r.jumlah : '-',
      r.hasGrades ? r.rata : '-',
      legerData.rankMap.get(r.student.id) ?? '-',
      r.sia,
    ]);
    const suffix =
      legerSource === 'semester'
        ? `semester-${db.profile.semester.toLowerCase()}`
        : `${getNamaBulan(selectedBulan).toLowerCase()}-${selectedTahun}`;
    downloadCsv(`leger-nilai-kelas-${kelas}-${suffix}.csv`, headers, rows);
  }

  // Live attendance totals for selected student (Rapor)
  const studentAtt = activeStudent
    ? db.attendance.filter((a) => a.studentId === activeStudent.id)
    : [];
  const totalSakit = studentAtt.filter((a) => a.status === 'S').length;
  const totalIzin = studentAtt.filter((a) => a.status === 'I').length;
  const totalAlpa = studentAtt.filter((a) => a.status === 'A').length;

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="no-print bg-white border border-cyan-200/80 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-cyan-50/80 border border-cyan-100 rounded-lg">
            <button
              onClick={() => setMode('harian')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                mode === 'harian' ? 'bg-white text-cyan-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Nilai Harian (Bulan/Tahun)
            </button>
            <button
              onClick={() => setMode('input')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                mode === 'input' ? 'bg-white text-cyan-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Nilai Semester
            </button>
            <button
              onClick={() => setMode('leger')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                mode === 'leger' ? 'bg-white text-cyan-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Leger Nilai
            </button>
            <button
              onClick={() => setMode('rapor')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                mode === 'rapor' ? 'bg-white text-cyan-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Pratinjau & Cetak E-Rapor
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {KELAS_LIST.map((kls) => (
              <button
                key={kls}
                onClick={() => setKelas(kls)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  kelas === kls ? 'bg-white text-cyan-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Kls {kls}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mode === 'harian' && (
            <>
              <button
                onClick={() =>
                  void exportDailyGradesToWord({
                    kelas,
                    mapelId,
                    bulan: selectedBulan,
                    tahun: selectedTahun,
                    db,
                  })
                }
                disabled={classStudents.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word Bulanan
              </button>
              <button
                onClick={handleExportDailyCsv}
                disabled={classStudents.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" /> CSV Bulanan
              </button>
              <button
                onClick={() => void handleSaveDailyGrades()}
                disabled={saving || classStudents.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Nilai Harian'}
              </button>
            </>
          )}

          {mode === 'input' && (
            <>
              <select
                value={mapelId}
                onChange={(e) => setMapelId(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                {db.subjects.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nama} (KKTP {m.kkm})
                  </option>
                ))}
              </select>
              <button
                onClick={handleSaveGrades}
                disabled={saving || classStudents.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Nilai'}
              </button>
            </>
          )}

          {mode === 'leger' && (
            <>
              <button
                onClick={() =>
                  void exportLegerToWord({
                    kelas,
                    sourceMode: legerSource,
                    bulan: selectedBulan,
                    tahun: selectedTahun,
                    db,
                  })
                }
                disabled={classStudents.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word Leger
              </button>
              <button
                onClick={handleExportLegerCsv}
                disabled={classStudents.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" /> Ekspor CSV
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Leger
              </button>
            </>
          )}

          {mode === 'rapor' && (
            <>
              <select
                value={activeStudent?.id || ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                {classStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama} (NISN {s.nisn || '-'})
                  </option>
                ))}
              </select>
              {activeStudent && (
                <button
                  onClick={() => void exportRaporToWord(activeStudent, db, noteForm)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word
                </button>
              )}
              {classStudents.length > 0 && (
                <button
                  disabled={batchExporting}
                  onClick={async () => {
                    setBatchExporting(true);
                    try {
                      await exportBatchRaporToWord(kelas, classStudents, db);
                      setSavedNotice(
                        `E-Rapor Massal Kelas ${kelas} (${classStudents.length} siswa) berhasil diunduh dalam 1 file Word.`
                      );
                      setTimeout(() => setSavedNotice(''), 4000);
                    } finally {
                      setBatchExporting(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  {batchExporting
                    ? 'Menyusun Rapor Massal...'
                    : `Rapor Massal Kelas ${kelas} (${classStudents.length})`}
                </button>
              )}
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Rapor
              </button>
            </>
          )}
        </div>
      </div>

      {savedNotice && (
        <div className="no-print bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-2.5 rounded-lg flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* MODE 1: INPUT NILAI HARIAN BERDASARKAN BULAN & TAHUN */}
      {mode === 'harian' && (
        <div className="space-y-5">
          {/* Month / Year / Subject / Date Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600 mb-1">Mata Pelajaran</label>
              <select
                value={mapelId}
                onChange={(e) => setMapelId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-medium"
              >
                {db.subjects.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nama} (KKTP {m.kkm})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Bulan</label>
              <select
                value={selectedBulan}
                onChange={(e) => handleChangeBulanTahun(Number(e.target.value), selectedTahun)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-medium"
              >
                {BULAN_ID.map((nama, idx) => (
                  <option key={nama} value={idx + 1}>
                    {nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Tahun</label>
              <select
                value={selectedTahun}
                onChange={(e) => handleChangeBulanTahun(selectedBulan, Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono tabular-nums font-medium"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Tanggal Penilaian</label>
              <input
                type="date"
                value={tanggalHarian}
                onChange={(e) => handleChangeTanggalHarian(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Jenis Penilaian</label>
              <select
                value={jenisHarian}
                onChange={(e) => setJenisHarian(e.target.value as DailyGradeRecord['jenis'])}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-medium"
              >
                {JENIS_HARIAN_LIST.map((j) => (
                  <option key={j} value={j}>
                    {j === 'UH' ? 'UH (Ulangan Harian)' : j}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Daily Input Sheet */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Calendar className="w-4 h-4 text-teal-700 shrink-0" />
                <span className="font-semibold text-slate-900">
                  Input Nilai Harian Kelas {kelas}
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span>{formatTanggalIndo(tanggalHarian)}</span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span>{jenisHarian}</span>
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                Periode Rekap: {getNamaBulan(selectedBulan)} {selectedTahun}
              </div>
            </div>

            {classStudents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada siswa aktif di Kelas {kelas}. Tambahkan siswa di menu Data Siswa terlebih dahulu.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4 w-12 text-center">No</th>
                      <th className="py-3 px-4">Nama Peserta Didik</th>
                      <th className="py-3 px-4 text-center w-36">Nilai (0–100)</th>
                      <th className="py-3 px-4">Catatan Harian (Opsional)</th>
                      <th className="py-3 px-4 text-right w-44">
                        Rata-rata {getNamaBulan(selectedBulan)}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {classStudents.map((s, idx) => {
                      const entry = dailyDraft[s.id] || { nilai: '', catatan: '' };
                      const monthRecs = monthlyDailyRecords.filter((r) => r.studentId === s.id);
                      const monthAvg =
                        monthRecs.length > 0
                          ? Math.round(
                              monthRecs.reduce((sum, r) => sum + r.nilai, 0) / monthRecs.length
                            )
                          : null;

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 text-center text-xs text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">{s.nama}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              NISN {s.nisn || '-'}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              placeholder="0-100"
                              value={entry.nilai}
                              onChange={(e) =>
                                setDailyDraft({
                                  ...dailyDraft,
                                  [s.id]: { ...entry, nilai: e.target.value },
                                })
                              }
                              className="w-24 px-2.5 py-1.5 text-center font-mono text-xs border border-slate-200 rounded-md tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              type="text"
                              placeholder="Misal: Tuntas tepat waktu / perlu latihan"
                              value={entry.catatan}
                              onChange={(e) =>
                                setDailyDraft({
                                  ...dailyDraft,
                                  [s.id]: { ...entry, catatan: e.target.value },
                                })
                              }
                              className="w-full min-w-[200px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {monthAvg !== null ? (
                              <div>
                                <span className="font-bold text-slate-900">{monthAvg}</span>
                                <span className="text-[11px] text-slate-500 ml-1.5">
                                  ({monthRecs.length}x)
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Monthly Daily Matrix & Sync to Formatif */}
          {classStudents.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 font-display">
                    Rekap Nilai Harian — {getNamaBulan(selectedBulan)} {selectedTahun}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeSubject?.nama || '-'} · Kelas {kelas} · {monthlySessions.length} sesi penilaian tercatat bulan ini
                  </p>
                </div>

                {monthlySessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleSyncMonthlyToFormatif()}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-100 hover:bg-teal-50 text-slate-800 hover:text-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Sinkronkan ke Nilai Formatif Semester
                  </button>
                )}
              </div>

              {monthlySessions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Belum ada nilai harian tersimpan untuk {activeSubject?.nama || 'mapel ini'} pada bulan{' '}
                  {getNamaBulan(selectedBulan)} {selectedTahun}. Isi nilai pada tabel di atas lalu klik Simpan Nilai Harian.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                        <th className="py-2.5 px-4">Nama Peserta Didik</th>
                        {monthlySessions.map((ses) => {
                          const shortDate = `${ses.tanggal.slice(8, 10)}/${ses.tanggal.slice(5, 7)}`;
                          const isCurrent =
                            ses.tanggal === tanggalHarian && ses.jenis === jenisHarian;
                          return (
                            <th
                              key={ses.key}
                              className={`py-2 px-2.5 text-center min-w-[92px] ${
                                isCurrent ? 'bg-teal-50 text-teal-900' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setTanggalHarian(ses.tanggal);
                                  setJenisHarian(ses.jenis);
                                }}
                                title="Klik untuk membuka atau mengedit nilai tanggal ini"
                                className="font-mono hover:underline cursor-pointer"
                              >
                                {shortDate} · {ses.jenis}
                              </button>
                              <div className="mt-1">
                                {confirmDeleteSessionKey === ses.key ? (
                                  <span className="inline-flex items-center gap-1 text-[10px]">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await onDeleteDailyGradesSession({
                                          kelas,
                                          mapelId,
                                          tanggal: ses.tanggal,
                                          jenis: ses.jenis,
                                        });
                                        setConfirmDeleteSessionKey(null);
                                      }}
                                      className="text-red-700 font-bold underline cursor-pointer"
                                    >
                                      Hapus
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteSessionKey(null)}
                                      className="text-slate-500 cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteSessionKey(ses.key)}
                                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                                    aria-label={`Hapus sesi ${ses.tanggal}`}
                                  >
                                    <Trash2 className="w-3 h-3 inline" />
                                  </button>
                                )}
                              </div>
                            </th>
                          );
                        })}
                        <th className="py-2.5 px-4 text-center bg-slate-100 text-slate-800">
                          Rata-rata Bulan
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {classStudents.map((s) => {
                        const studentRecs = monthlyDailyRecords.filter((r) => r.studentId === s.id);
                        const avg =
                          studentRecs.length > 0
                            ? Math.round(
                                studentRecs.reduce((sum, r) => sum + r.nilai, 0) /
                                  studentRecs.length
                              )
                            : null;
                        return (
                          <tr key={s.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                              {s.nama}
                            </td>
                            {monthlySessions.map((ses) => {
                              const rec = studentRecs.find(
                                (r) => r.tanggal === ses.tanggal && r.jenis === ses.jenis
                              );
                              const belowKkm =
                                rec !== undefined && rec.nilai < (activeSubject?.kkm || 75);
                              return (
                                <td
                                  key={ses.key}
                                  className={`py-2.5 px-2.5 text-center font-mono tabular-nums ${
                                    belowKkm ? 'text-red-700 font-semibold' : 'text-slate-700'
                                  }`}
                                >
                                  {rec !== undefined ? rec.nilai : '-'}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-4 text-center font-mono font-bold text-slate-900 bg-slate-50/80 tabular-nums">
                              {avg !== null ? avg : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODE 2: INPUT NILAI SEMESTER (FORMATIF, SUMATIF, PTS, PAS) */}
      {mode === 'input' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {classStudents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada siswa aktif di Kelas {kelas}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Nama Siswa</th>
                    <th className="py-3 px-3 text-center w-24">Formatif (30%)</th>
                    <th className="py-3 px-3 text-center w-24">Sumatif LM (30%)</th>
                    <th className="py-3 px-3 text-center w-24">PTS (20%)</th>
                    <th className="py-3 px-3 text-center w-24">PAS (20%)</th>
                    <th className="py-3 px-3 text-center w-24">Nilai Akhir</th>
                    <th className="py-3 px-4">Deskripsi Capaian Kompetensi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {classStudents.map((s) => {
                    const row = gradeDraft[s.id] || {
                      formatif: 80,
                      sumatifLingkup: 80,
                      pts: 80,
                      pas: 80,
                      deskripsi: '',
                    };
                    const na = hitungNilaiAkhir(row);
                    const pred = predikatNilai(na, activeSubject?.kkm || 75);

                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">{s.nama}</div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {s.nisn || '-'}
                          </div>
                        </td>
                        {(['formatif', 'sumatifLingkup', 'pts', 'pas'] as const).map((field) => (
                          <td key={field} className="py-2.5 px-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={row[field]}
                              onChange={(e) =>
                                setGradeDraft({
                                  ...gradeDraft,
                                  [s.id]: { ...row, [field]: Number(e.target.value) },
                                })
                              }
                              className="w-16 px-2 py-1 text-center font-mono text-xs border border-slate-200 rounded-md tabular-nums"
                            />
                          </td>
                        ))}
                        <td className="py-2.5 px-3 text-center">
                          <div className="font-mono font-bold text-slate-900 tabular-nums">{na}</div>
                          <div className="text-[11px] text-teal-700 font-medium">
                            {pred.huruf} · {pred.label}
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="text"
                            value={row.deskripsi}
                            onChange={(e) =>
                              setGradeDraft({
                                ...gradeDraft,
                                [s.id]: { ...row, deskripsi: e.target.value },
                              })
                            }
                            className="w-full min-w-[220px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODE 3: LEGER NILAI KELAS */}
      {mode === 'leger' && (
        <div className="space-y-4">
          {/* Leger Filter Source */}
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-600">Sumber Data Leger:</span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  onClick={() => setLegerSource('semester')}
                  className={`px-3 py-1.5 font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    legerSource === 'semester'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Nilai Akhir Semester ({db.profile.semester})
                </button>
                <button
                  onClick={() => setLegerSource('bulanan')}
                  className={`px-3 py-1.5 font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    legerSource === 'bulanan'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Rata-rata Nilai Harian (Bulan/Tahun)
                </button>
              </div>
            </div>

            {legerSource === 'bulanan' && (
              <div className="flex items-center gap-2">
                <select
                  value={selectedBulan}
                  onChange={(e) => handleChangeBulanTahun(Number(e.target.value), selectedTahun)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-medium"
                >
                  {BULAN_ID.map((nama, idx) => (
                    <option key={nama} value={idx + 1}>
                      {nama}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedTahun}
                  onChange={(e) => handleChangeBulanTahun(selectedBulan, Number(e.target.value))}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-mono tabular-nums font-medium"
                >
                  {yearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 print-sheet space-y-5">
            <div className="hidden print-only">
              <KopSurat profile={db.profile} />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-display uppercase">
                  Leger Nilai Peserta Didik — Kelas {kelas}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {legerSource === 'semester'
                    ? `Tahun Pelajaran ${db.profile.tahunPelajaran} · Semester ${db.profile.semester}`
                    : `Rekap Nilai Harian Bulan ${getNamaBulan(selectedBulan)} ${selectedTahun}`}{' '}
                  · Wali Kelas: {waliKelas?.nama || '-'}
                </p>
              </div>
              <div className="text-xs text-slate-500">
                Tanda <span className="font-mono font-semibold text-red-700">*</span> = di bawah KKTP
              </div>
            </div>

            {classStudents.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                Belum ada siswa aktif di Kelas {kelas}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-50 font-semibold text-slate-700">
                      <th className="py-2.5 px-2.5 border border-slate-300 text-center w-10">No</th>
                      <th className="py-2.5 px-3 border border-slate-300 min-w-[170px]">
                        Nama Peserta Didik
                      </th>
                      <th className="py-2.5 px-2 border border-slate-300 text-center w-10">L/P</th>
                      {db.subjects.map((subj) => (
                        <th
                          key={subj.id}
                          title={`${subj.nama} (KKTP ${subj.kkm})`}
                          className="py-2.5 px-2 border border-slate-300 text-center min-w-[54px]"
                        >
                          {subj.singkatan || subj.kode}
                        </th>
                      ))}
                      <th className="py-2.5 px-2.5 border border-slate-300 text-center bg-slate-100">
                        Jml
                      </th>
                      <th className="py-2.5 px-2.5 border border-slate-300 text-center bg-slate-100">
                        Rata
                      </th>
                      <th className="py-2.5 px-2.5 border border-slate-300 text-center bg-slate-100">
                        Rank
                      </th>
                      <th
                        title="Sakit / Izin / Alpa"
                        className="py-2.5 px-2.5 border border-slate-300 text-center"
                      >
                        S/I/A
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {legerData.rows.map((row, idx) => (
                      <tr key={row.student.id} className="hover:bg-slate-50/80">
                        <td className="py-2 px-2.5 border border-slate-300 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 border border-slate-300">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudentId(row.student.id);
                              setMode('rapor');
                            }}
                            className="font-medium text-slate-900 hover:text-teal-700 hover:underline text-left cursor-pointer"
                          >
                            {row.student.nama}
                          </button>
                          <div className="text-[10px] font-mono text-slate-400">
                            {row.student.nisn || '-'}
                          </div>
                        </td>
                        <td className="py-2 px-2 border border-slate-300 text-center">
                          {row.student.jenisKelamin}
                        </td>
                        {row.scores.map((sc, sIdx) => {
                          const kkm = db.subjects[sIdx]?.kkm || 75;
                          const below = sc !== null && sc < kkm;
                          return (
                            <td
                              key={db.subjects[sIdx].id}
                              className={`py-2 px-2 border border-slate-300 text-center font-mono tabular-nums ${
                                below ? 'text-red-700 font-semibold' : 'text-slate-800'
                              }`}
                            >
                              {sc !== null ? `${sc}${below ? '*' : ''}` : '-'}
                            </td>
                          );
                        })}
                        <td className="py-2 px-2.5 border border-slate-300 text-center font-mono tabular-nums bg-slate-50/60">
                          {row.hasGrades ? row.jumlah : '-'}
                        </td>
                        <td className="py-2 px-2.5 border border-slate-300 text-center font-mono font-bold tabular-nums bg-slate-50/60">
                          {row.hasGrades ? row.rata : '-'}
                        </td>
                        <td className="py-2 px-2.5 border border-slate-300 text-center font-mono font-bold tabular-nums bg-slate-50/60 text-teal-800">
                          {legerData.rankMap.get(row.student.id) ?? '-'}
                        </td>
                        <td className="py-2 px-2.5 border border-slate-300 text-center font-mono tabular-nums text-slate-600">
                          {row.sia}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-semibold text-slate-800">
                      <td colSpan={3} className="py-2 px-3 border border-slate-300">
                        Rata-rata Kelas
                      </td>
                      {legerData.subjectStats.map((st, idx) => (
                        <td
                          key={db.subjects[idx].id}
                          className="py-2 px-2 border border-slate-300 text-center font-mono tabular-nums"
                        >
                          {st.avg}
                        </td>
                      ))}
                      <td className="py-2 px-2.5 border border-slate-300 text-center">-</td>
                      <td className="py-2 px-2.5 border border-slate-300 text-center font-mono tabular-nums">
                        {legerData.classAvgAll}
                      </td>
                      <td colSpan={2} className="py-2 px-2.5 border border-slate-300 text-center">
                        -
                      </td>
                    </tr>
                    <tr className="bg-slate-50 text-slate-600">
                      <td colSpan={3} className="py-1.5 px-3 border border-slate-300">
                        Nilai Tertinggi / Terendah
                      </td>
                      {legerData.subjectStats.map((st, idx) => (
                        <td
                          key={db.subjects[idx].id}
                          className="py-1.5 px-2 border border-slate-300 text-center font-mono text-[11px] tabular-nums"
                        >
                          {st.max === '-' ? '-' : `${st.max}/${st.min}`}
                        </td>
                      ))}
                      <td colSpan={4} className="py-1.5 px-2.5 border border-slate-300" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            <div className="hidden print-only pt-8 grid grid-cols-2 gap-8 text-xs text-center">
              <div>
                <div>Wali Kelas {kelas}</div>
                <div className="h-16" />
                <div className="font-semibold underline">{waliKelas?.nama || '....................'}</div>
                {waliKelas?.nip && waliKelas.nip !== '-' && (
                  <div className="font-mono text-[10px]">NIP. {waliKelas.nip}</div>
                )}
              </div>
              <div>
                <div>
                  {db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'},{' '}
                  {formatTanggalIndo(db.profile.tanggalRapor)}
                </div>
                <div>Kepala {db.profile.namaSekolah}</div>
                <div className="h-16" />
                <div className="font-semibold underline">{kepsekNama}</div>
                {kepsekNip && <div className="font-mono text-[10px]">NIP. {kepsekNip}</div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 4: PRATINJAU & CETAK E-RAPOR */}
      {mode === 'rapor' &&
        (activeStudent ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Printable A4 Rapor Sheet */}
            <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-8 print-sheet">
              <KopSurat profile={db.profile} />

              <div className="text-center mb-5">
                <h3 className="text-base font-bold uppercase tracking-wide text-slate-950">
                  Laporan Hasil Belajar Peserta Didik (Rapor)
                </h3>
              </div>

              {/* Biodata Grid */}
              <div className="grid grid-cols-2 gap-x-8 gap-y-1.5 text-xs mb-5">
                <div className="flex">
                  <span className="w-36 text-slate-600">Nama Peserta Didik</span>
                  <span className="font-semibold text-slate-950">: {activeStudent.nama}</span>
                </div>
                <div className="flex">
                  <span className="w-36 text-slate-600">Kelas / Fase</span>
                  <span className="font-semibold text-slate-950">: Kelas {activeStudent.kelas}</span>
                </div>
                <div className="flex">
                  <span className="w-36 text-slate-600">NIS / NISN</span>
                  <span className="font-mono text-slate-950">
                    : {activeStudent.nis} / {activeStudent.nisn}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-36 text-slate-600">Semester</span>
                  <span className="text-slate-950">: {db.profile.semester}</span>
                </div>
                <div className="flex">
                  <span className="w-36 text-slate-600">Nama Sekolah</span>
                  <span className="text-slate-950">: {db.profile.namaSekolah}</span>
                </div>
                <div className="flex">
                  <span className="w-36 text-slate-600">Tahun Pelajaran</span>
                  <span className="font-mono text-slate-950">: {db.profile.tahunPelajaran}</span>
                </div>
              </div>

              {/* Subject Grades Table */}
              <table className="w-full text-left border-collapse border border-slate-800 text-xs mb-5">
                <thead>
                  <tr className="bg-slate-100 font-semibold text-slate-900">
                    <th className="py-2 px-2.5 border border-slate-800 w-10 text-center">No</th>
                    <th className="py-2 px-2.5 border border-slate-800">Mata Pelajaran</th>
                    <th className="py-2 px-2.5 border border-slate-800 w-20 text-center">
                      Nilai Akhir
                    </th>
                    <th className="py-2 px-2.5 border border-slate-800">Capaian Kompetensi</th>
                  </tr>
                </thead>
                <tbody>
                  {db.subjects.map((subj, idx) => {
                    const grd = db.grades.find(
                      (g) =>
                        g.studentId === activeStudent.id &&
                        g.mapelId === subj.id &&
                        g.tahunPelajaran === db.profile.tahunPelajaran &&
                        g.semester === db.profile.semester
                    );
                    const na = grd ? hitungNilaiAkhir(grd) : null;
                    return (
                      <tr key={subj.id}>
                        <td className="py-2 px-2.5 border border-slate-800 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2.5 border border-slate-800 font-medium">
                          {subj.nama}
                        </td>
                        <td className="py-2 px-2.5 border border-slate-800 text-center font-mono font-bold tabular-nums">
                          {na !== null ? na : '-'}
                        </td>
                        <td className="py-2 px-2.5 border border-slate-800 text-slate-800">
                          {grd?.deskripsi || 'Belum dinilai pada semester ini.'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Ekskul + Live Attendance */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5 text-xs">
                <table className="w-full border-collapse border border-slate-800">
                  <thead>
                    <tr className="bg-slate-100 font-semibold">
                      <th className="py-1.5 px-2.5 border border-slate-800 text-left">
                        Ekstrakurikuler
                      </th>
                      <th className="py-1.5 px-2.5 border border-slate-800 text-center">
                        Predikat
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-1.5 px-2.5 border border-slate-800">
                        {noteForm.ekskulNama}
                      </td>
                      <td className="py-1.5 px-2.5 border border-slate-800 text-center">
                        {noteForm.ekskulPredikat}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <table className="w-full border-collapse border border-slate-800">
                  <thead>
                    <tr className="bg-slate-100 font-semibold">
                      <th className="py-1.5 px-2.5 border border-slate-800 text-left" colSpan={2}>
                        Ketidakhadiran (Terhubung ke Absensi)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-1 px-2.5 border border-slate-800">Sakit</td>
                      <td className="py-1 px-2.5 border border-slate-800 text-right font-mono tabular-nums">
                        {totalSakit} hari
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 px-2.5 border border-slate-800">Izin</td>
                      <td className="py-1 px-2.5 border border-slate-800 text-right font-mono tabular-nums">
                        {totalIzin} hari
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 px-2.5 border border-slate-800">
                        Tanpa Keterangan (Alpa)
                      </td>
                      <td className="py-1 px-2.5 border border-slate-800 text-right font-mono tabular-nums">
                        {totalAlpa} hari
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Catatan Wali Kelas & Keputusan Rapor */}
              <div className="border border-slate-800 p-3 text-xs mb-3">
                <div className="font-semibold mb-1">Catatan Wali Kelas:</div>
                <p className="text-slate-800 leading-relaxed">{noteForm.catatanWali}</p>
              </div>

              {(() => {
                const keputusanInfo = getKeputusanBadgeInfo(noteForm.keputusanNaik);
                return (
                  <div className="border-2 border-slate-900 p-3 text-xs mb-6 bg-slate-50/50">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] uppercase tracking-wider font-bold text-slate-700">
                          Keputusan Akhir {db.profile.semester === 'Genap' ? 'Tahun Pelajaran' : 'Semester'}:
                        </div>
                        <p className="text-[11px] text-slate-700 mt-0.5">
                          Berdasarkan pencapaian seluruh kompetensi peserta didik, ditetapkan bahwa peserta didik dinyatakan:
                        </p>
                      </div>
                      <span
                        className={`inline-block px-2.5 py-0.5 border font-bold text-[10px] tracking-wider uppercase rounded ${keputusanInfo.styleClass}`}
                      >
                        {keputusanInfo.label}
                      </span>
                    </div>
                    <div className="mt-2 pt-2 border-t border-slate-300 text-sm font-bold text-slate-950 uppercase tracking-wide">
                      {noteForm.keputusanNaik}
                    </div>
                  </div>
                );
              })()}

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-4 text-xs text-center mt-8">
                <div>
                  <div>Mengetahui,</div>
                  <div>Orang Tua / Wali</div>
                  <div className="h-16" />
                  <div className="font-semibold underline">{activeStudent.namaOrtu}</div>
                </div>
                <div>
                  <div className="invisible">Spacer</div>
                  <div>Wali Kelas {activeStudent.kelas}</div>
                  <div className="h-16" />
                  <div className="font-semibold underline">
                    {waliKelas?.nama || '....................'}
                  </div>
                  <div className="font-mono text-[10px] text-slate-600">
                    NIP. {waliKelas?.nip || '-'}
                  </div>
                </div>
                <div>
                  <div>
                    {db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'},{' '}
                    {formatTanggalIndo(db.profile.tanggalRapor)}
                  </div>
                  <div>Kepala {db.profile.namaSekolah}</div>
                  <QrTteSignatureMark
                    profile={db.profile}
                    payload={{
                      jenisDokumen: `E-Rapor ${db.profile.semester} ${db.profile.tahunPelajaran}`,
                      nomorAtauId: `${activeStudent.nama} (NISN ${activeStudent.nisn || activeStudent.nis || '-'})`,
                      penandaTangan: kepsekNama,
                      nip: kepsekNip,
                      tanggal: db.profile.tanggalRapor,
                      extra: `Kelas ${activeStudent.kelas} | ${noteForm.keputusanNaik}`,
                    }}
                  />
                  <div className="font-semibold underline">{kepsekNama}</div>
                  {kepsekNip && (
                    <div className="font-mono text-[10px] text-slate-600">NIP. {kepsekNip}</div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Panel: Edit Wali Kelas Notes & Ekskul */}
            <div className="no-print xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h4 className="text-sm font-bold text-slate-900 font-display">
                Lengkapi Catatan Rapor &amp; Keputusan
              </h4>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Ekstrakurikuler</label>
                  <input
                    value={noteForm.ekskulNama}
                    onChange={(e) => setNoteForm({ ...noteForm, ekskulNama: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Predikat Ekskul</label>
                  <select
                    value={noteForm.ekskulPredikat}
                    onChange={(e) =>
                      setNoteForm({
                        ...noteForm,
                        ekskulPredikat: e.target.value as StudentRaporNote['ekskulPredikat'],
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Sangat Baik">Sangat Baik</option>
                    <option value="Baik">Baik</option>
                    <option value="Cukup">Cukup</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Catatan Wali Kelas
                  </label>
                  <textarea
                    rows={4}
                    value={noteForm.catatanWali}
                    onChange={(e) => setNoteForm({ ...noteForm, catatanWali: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="font-semibold text-slate-800">
                    Keputusan Rapor (Lulus / Naik / Tidak Naik Kelas)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(() => {
                      const nextKelasNum = Math.min(6, (Number(activeStudent.kelas) || 1) + 1);
                      const presets = [
                        ...(activeStudent.kelas !== '6'
                          ? [
                              {
                                label: `Naik ke Kelas ${nextKelasNum}`,
                                value: `Naik ke Kelas ${nextKelasNum}`,
                                activeClass: 'bg-teal-700 text-white border-teal-700',
                              },
                              {
                                label: 'Tidak Naik Kelas',
                                value: `Tidak Naik Kelas (Tetap di Kelas ${activeStudent.kelas})`,
                                activeClass: 'bg-rose-700 text-white border-rose-700',
                              },
                            ]
                          : []),
                        {
                          label: 'Lulus',
                          value: 'Lulus dari Satuan Pendidikan',
                          activeClass: 'bg-emerald-700 text-white border-emerald-700',
                        },
                        {
                          label: 'Tidak Lulus',
                          value: `Tidak Lulus (Mengulang di Kelas ${activeStudent.kelas})`,
                          activeClass: 'bg-rose-700 text-white border-rose-700',
                        },
                        {
                          label: 'Lanjut Semester',
                          value: 'Melanjutkan ke Semester Berikutnya',
                          activeClass: 'bg-slate-800 text-white border-slate-800',
                        },
                      ];
                      return presets.map((preset) => {
                        const isSelected = noteForm.keputusanNaik === preset.value;
                        return (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() =>
                              setNoteForm({ ...noteForm, keputusanNaik: preset.value })
                            }
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold text-center cursor-pointer transition-colors ${
                              isSelected
                                ? preset.activeClass
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      });
                    })()}
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Teks Keputusan di Rapor (Bisa Diedit)
                    </label>
                    <input
                      value={noteForm.keputusanNaik}
                      onChange={(e) => setNoteForm({ ...noteForm, keputusanNaik: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-medium text-slate-900"
                      placeholder="Contoh: Naik ke Kelas 4 / Tidak Naik Kelas / Lulus"
                    />
                  </div>
                </div>
                <button
                  onClick={handleSaveNote}
                  disabled={saving}
                  className="w-full py-2.5 bg-teal-700 text-white font-medium rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Catatan & Keputusan Rapor'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Tidak ada siswa aktif di Kelas {kelas}.
          </div>
        ))}
    </div>
  );
}
