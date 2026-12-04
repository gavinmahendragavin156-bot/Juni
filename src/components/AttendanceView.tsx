import { useEffect, useMemo, useState } from 'react';
import { Check, Download, FileDown, Save } from 'lucide-react';
import type {
  AttendanceRecord,
  KelasLevel,
  SchoolDatabase,
  TeacherAttendanceRecord,
} from '../types/school';
import { downloadCsv, formatTanggalIndo, todayIso } from '../lib/formatters';
import { exportAttendanceRekapToWord } from '../lib/wordExport';

interface AttendanceViewProps {
  db: SchoolDatabase;
  initialKelas?: KelasLevel;
  onSaveStudentAttendance: (payload: {
    tanggal: string;
    kelas: KelasLevel;
    records: Array<{ studentId: string; status: AttendanceRecord['status']; catatan: string }>;
  }) => Promise<void>;
  onSaveTeacherAttendance: (payload: {
    tanggal: string;
    records: Array<{ ptkId: string; status: TeacherAttendanceRecord['status']; catatan: string }>;
  }) => Promise<void>;
}

const KELAS_LIST: KelasLevel[] = ['1', '2', '3', '4', '5', '6'];

export function AttendanceView({
  db,
  initialKelas,
  onSaveStudentAttendance,
  onSaveTeacherAttendance,
}: AttendanceViewProps) {
  const [subTab, setSubTab] = useState<'siswa' | 'ptk' | 'rekap'>('siswa');
  const [tanggal, setTanggal] = useState(todayIso());
  const [kelas, setKelas] = useState<KelasLevel>(initialKelas || '6');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const activeStudents = useMemo(
    () => db.students.filter((s) => s.status === 'Aktif' && s.kelas === kelas),
    [db.students, kelas]
  );

  const [studentDraft, setStudentDraft] = useState<
    Record<string, { status: AttendanceRecord['status']; catatan: string }>
  >({});

  const [ptkDraft, setPtkDraft] = useState<
    Record<string, { status: TeacherAttendanceRecord['status']; catatan: string }>
  >({});

  useEffect(() => {
    const next: Record<string, { status: AttendanceRecord['status']; catatan: string }> = {};
    for (const st of activeStudents) {
      const existing = db.attendance.find(
        (a) => a.tanggal === tanggal && a.kelas === kelas && a.studentId === st.id
      );
      next[st.id] = {
        status: existing?.status || 'H',
        catatan: existing?.catatan || '',
      };
    }
    setStudentDraft(next);
  }, [activeStudents, db.attendance, tanggal, kelas]);

  useEffect(() => {
    const next: Record<string, { status: TeacherAttendanceRecord['status']; catatan: string }> = {};
    for (const p of db.ptk.filter((x) => x.status === 'Aktif')) {
      const existing = db.teacherAttendance.find((a) => a.tanggal === tanggal && a.ptkId === p.id);
      next[p.id] = {
        status: existing?.status || 'H',
        catatan: existing?.catatan || '',
      };
    }
    setPtkDraft(next);
  }, [db.ptk, db.teacherAttendance, tanggal]);

  async function handleSaveStudents() {
    setSaving(true);
    try {
      await onSaveStudentAttendance({
        tanggal,
        kelas,
        records: activeStudents.map((s) => ({
          studentId: s.id,
          status: studentDraft[s.id]?.status || 'H',
          catatan: studentDraft[s.id]?.catatan || '',
        })),
      });
      setSavedNotice(`Absensi Kelas ${kelas} tanggal ${formatTanggalIndo(tanggal)} tersimpan.`);
      setTimeout(() => setSavedNotice(''), 3000);
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePtk() {
    setSaving(true);
    try {
      const activePtk = db.ptk.filter((p) => p.status === 'Aktif');
      await onSaveTeacherAttendance({
        tanggal,
        records: activePtk.map((p) => ({
          ptkId: p.id,
          status: ptkDraft[p.id]?.status || 'H',
          catatan: ptkDraft[p.id]?.catatan || '',
        })),
      });
      setSavedNotice(`Presensi Guru & Tendik tanggal ${formatTanggalIndo(tanggal)} tersimpan.`);
      setTimeout(() => setSavedNotice(''), 3000);
    } finally {
      setSaving(false);
    }
  }

  function markAllStudents(status: AttendanceRecord['status']) {
    const updated: Record<string, { status: AttendanceRecord['status']; catatan: string }> = {};
    for (const s of activeStudents) {
      updated[s.id] = { status, catatan: studentDraft[s.id]?.catatan || '' };
    }
    setStudentDraft(updated);
  }

  function handleExportRekap() {
    downloadCsv(
      `rekap-absensi-kelas-${kelas}-${todayIso()}.csv`,
      ['NISN', 'Nama Siswa', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Persentase Hadir'],
      activeStudents.map((s) => {
        const recs = db.attendance.filter((a) => a.studentId === s.id);
        const h = recs.filter((r) => r.status === 'H').length;
        const sk = recs.filter((r) => r.status === 'S').length;
        const iz = recs.filter((r) => r.status === 'I').length;
        const al = recs.filter((r) => r.status === 'A').length;
        const pct = recs.length > 0 ? `${Math.round((h / recs.length) * 100)}%` : '100%';
        return [s.nisn, s.nama, h, sk, iz, al, pct];
      })
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Controls */}
      <div className="bg-white border border-emerald-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-emerald-50/80 border border-emerald-100 rounded-lg">
            <button
              onClick={() => setSubTab('siswa')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                subTab === 'siswa' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Presensi Siswa
            </button>
            <button
              onClick={() => setSubTab('ptk')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                subTab === 'ptk' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Presensi Guru & Tendik
            </button>
            <button
              onClick={() => setSubTab('rekap')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                subTab === 'rekap' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Rekap Semester (Terhubung ke Rapor)
            </button>
          </div>

          {subTab !== 'ptk' && (
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {KELAS_LIST.map((kls) => (
                <button
                  key={kls}
                  onClick={() => setKelas(kls)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    kelas === kls ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Kls {kls}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {subTab !== 'rekap' && (
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
            />
          )}

          {subTab === 'siswa' && (
            <>
              <button
                onClick={() => markAllStudents('H')}
                className="px-3 py-2 text-xs font-medium border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Tandai Semua Hadir
              </button>
              <button
                onClick={handleSaveStudents}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Absensi'}
              </button>
            </>
          )}

          {subTab === 'ptk' && (
            <button
              onClick={handleSavePtk}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Presensi PTK'}
            </button>
          )}

          {subTab === 'rekap' && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => void exportAttendanceRekapToWord(kelas, db)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word
              </button>
              <button
                onClick={handleExportRekap}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Ekspor Rekap CSV
              </button>
            </div>
          )}
        </div>
      </div>

      {savedNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-2.5 rounded-lg flex items-center gap-2">
          <Check className="w-4 h-4" />
          {savedNotice}
        </div>
      )}

      {/* SubTab Content */}
      {subTab === 'siswa' && (
        <div className="bg-white border border-emerald-200/70 rounded-xl overflow-hidden">
          {activeStudents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada siswa aktif di Kelas {kelas}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-emerald-200/80 bg-emerald-50/70 text-xs font-semibold text-emerald-950">
                    <th className="py-3 px-4 w-28">NISN</th>
                    <th className="py-3 px-4">Nama Peserta Didik</th>
                    <th className="py-3 px-4">Status Kehadiran</th>
                    <th className="py-3 px-4">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {activeStudents.map((s) => {
                    const entry = studentDraft[s.id] || { status: 'H', catatan: '' };
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                          {s.nisn}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{s.nama}</td>
                        <td className="py-2.5 px-4">
                          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                            {(
                              [
                                { code: 'H', label: 'Hadir', activeClass: 'bg-emerald-600 text-white' },
                                { code: 'S', label: 'Sakit', activeClass: 'bg-amber-600 text-white' },
                                { code: 'I', label: 'Izin', activeClass: 'bg-slate-700 text-white' },
                                { code: 'A', label: 'Alpa', activeClass: 'bg-red-600 text-white' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.code}
                                type="button"
                                onClick={() =>
                                  setStudentDraft({
                                    ...studentDraft,
                                    [s.id]: { ...entry, status: opt.code },
                                  })
                                }
                                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                                  entry.status === opt.code
                                    ? opt.activeClass
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="text"
                            value={entry.catatan}
                            onChange={(e) =>
                              setStudentDraft({
                                ...studentDraft,
                                [s.id]: { ...entry, catatan: e.target.value },
                              })
                            }
                            placeholder="Catatan izin/sakit..."
                            className="w-full max-w-xs px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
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

      {subTab === 'ptk' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama PTK</th>
                  <th className="py-3 px-4">Jabatan</th>
                  <th className="py-3 px-4">Status Kehadiran</th>
                  <th className="py-3 px-4">Keterangan / Tugas Luar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.ptk
                  .filter((p) => p.status === 'Aktif')
                  .map((p) => {
                    const entry = ptkDraft[p.id] || { status: 'H', catatan: '' };
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-medium text-slate-900">{p.nama}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-600">
                          {p.jabatan}
                          {p.waliKelas ? ` (Kelas ${p.waliKelas})` : ''}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                            {(
                              [
                                { code: 'H', label: 'Hadir', activeClass: 'bg-emerald-600 text-white' },
                                { code: 'DL', label: 'Dinas Luar', activeClass: 'bg-teal-700 text-white' },
                                { code: 'S', label: 'Sakit', activeClass: 'bg-amber-600 text-white' },
                                { code: 'I', label: 'Izin', activeClass: 'bg-slate-700 text-white' },
                                { code: 'A', label: 'Alpa', activeClass: 'bg-red-600 text-white' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.code}
                                type="button"
                                onClick={() =>
                                  setPtkDraft({
                                    ...ptkDraft,
                                    [p.id]: { ...entry, status: opt.code },
                                  })
                                }
                                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                                  entry.status === opt.code
                                    ? opt.activeClass
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="text"
                            value={entry.catatan}
                            onChange={(e) =>
                              setPtkDraft({
                                ...ptkDraft,
                                [p.id]: { ...entry, catatan: e.target.value },
                              })
                            }
                            placeholder="Agenda supervisi / dinas..."
                            className="w-full max-w-xs px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                          />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'rekap' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-xs text-slate-600">
            Akumulasi ketidakhadiran di bawah ini otomatis dimasukkan ke dalam kolom{' '}
            <strong className="text-slate-900">Ketidakhadiran Rapor Siswa</strong>.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">NISN</th>
                  <th className="py-3 px-4">Nama Peserta Didik</th>
                  <th className="py-3 px-4 text-right">Hadir</th>
                  <th className="py-3 px-4 text-right">Sakit</th>
                  <th className="py-3 px-4 text-right">Izin</th>
                  <th className="py-3 px-4 text-right">Alpa</th>
                  <th className="py-3 px-4 text-right">Kehadiran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {activeStudents.map((s) => {
                  const recs = db.attendance.filter((a) => a.studentId === s.id);
                  const h = recs.filter((r) => r.status === 'H').length;
                  const sk = recs.filter((r) => r.status === 'S').length;
                  const iz = recs.filter((r) => r.status === 'I').length;
                  const al = recs.filter((r) => r.status === 'A').length;
                  const pct = recs.length > 0 ? Math.round((h / recs.length) * 100) : 100;

                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">
                        {s.nisn}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{s.nama}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-emerald-700 font-medium">{h}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-amber-700">{sk}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">{iz}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-red-700">{al}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-slate-900">
                        {pct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
