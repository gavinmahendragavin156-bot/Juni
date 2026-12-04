import { useMemo, useState } from 'react';
import { AlertTriangle, BookOpen, FileDown, Plus, Printer, Trash2, X } from 'lucide-react';
import type { KelasLevel, ScheduleSlot, SchoolDatabase, Subject } from '../types/school';
import { exportScheduleToWord } from '../lib/wordExport';
import { KopSurat } from './SchoolCrest';

interface ScheduleViewProps {
  db: SchoolDatabase;
  onCreateSchedule: (slot: Omit<ScheduleSlot, 'id'>) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
  onCreateSubject: (subject: Omit<Subject, 'id'>) => Promise<void>;
  onDeleteSubject: (id: string) => Promise<void>;
}

const KELAS_LIST: KelasLevel[] = ['1', '2', '3', '4', '5', '6'];
const HARI_LIST: ScheduleSlot['hari'][] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const JAM_OPTIONS = [
  { jamKe: 1, waktu: '07:30 - 08:05' },
  { jamKe: 2, waktu: '08:05 - 08:40' },
  { jamKe: 3, waktu: '08:40 - 09:15' },
  { jamKe: 4, waktu: '09:30 - 10:05' },
  { jamKe: 5, waktu: '10:05 - 10:40' },
  { jamKe: 6, waktu: '10:40 - 11:15' },
];

export function ScheduleView({
  db,
  onCreateSchedule,
  onDeleteSchedule,
  onCreateSubject,
  onDeleteSubject,
}: ScheduleViewProps) {
  const [tab, setTab] = useState<'jadwal' | 'mapel'>('jadwal');
  const [selectedKelas, setSelectedKelas] = useState<KelasLevel>('6');
  const [isAddSlotOpen, setIsAddSlotOpen] = useState(false);
  const [isAddMapelOpen, setIsAddMapelOpen] = useState(false);

  const [slotForm, setSlotForm] = useState<Omit<ScheduleSlot, 'id'>>({
    kelas: '6',
    hari: 'Senin',
    jamKe: 1,
    waktu: '07:30 - 08:05',
    mapelId: db.subjects[0]?.id || '',
    ptkId: db.ptk[0]?.id || '',
    ruang: 'Ruang Kelas 6',
  });

  const [mapelForm, setMapelForm] = useState<Omit<Subject, 'id'>>({
    kode: '',
    nama: '',
    singkatan: '',
    kkm: 75,
    fase: 'Semua',
  });

  const waliKelas = db.ptk.find((p) => p.waliKelas === selectedKelas);

  const classSlots = useMemo(
    () => db.schedules.filter((s) => s.kelas === selectedKelas),
    [db.schedules, selectedKelas]
  );

  // Real-time teacher schedule conflict detector
  const teacherConflict = useMemo(() => {
    return db.schedules.find(
      (s) =>
        s.hari === slotForm.hari &&
        s.jamKe === slotForm.jamKe &&
        s.ptkId === slotForm.ptkId &&
        s.kelas !== slotForm.kelas
    );
  }, [db.schedules, slotForm]);

  const classSlotConflict = useMemo(() => {
    return db.schedules.find(
      (s) => s.hari === slotForm.hari && s.jamKe === slotForm.jamKe && s.kelas === slotForm.kelas
    );
  }, [db.schedules, slotForm]);

  function openAddSlot(hari?: ScheduleSlot['hari'], jamKe?: number) {
    const jamObj = JAM_OPTIONS.find((j) => j.jamKe === (jamKe || 1)) || JAM_OPTIONS[0];
    setSlotForm({
      kelas: selectedKelas,
      hari: hari || 'Senin',
      jamKe: jamObj.jamKe,
      waktu: jamObj.waktu,
      mapelId: db.subjects[0]?.id || '',
      ptkId: waliKelas?.id || db.ptk[0]?.id || '',
      ruang: `Ruang Kelas ${selectedKelas}`,
    });
    setIsAddSlotOpen(true);
  }

  async function handleSaveSlot(e: React.FormEvent) {
    e.preventDefault();
    await onCreateSchedule(slotForm);
    setIsAddSlotOpen(false);
  }

  async function handleSaveMapel(e: React.FormEvent) {
    e.preventDefault();
    await onCreateSubject(mapelForm);
    setMapelForm({ kode: '', nama: '', singkatan: '', kkm: 75, fase: 'Semua' });
    setIsAddMapelOpen(false);
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print bg-white border border-violet-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-violet-50/80 border border-violet-100 rounded-lg">
            <button
              onClick={() => setTab('jadwal')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'jadwal' ? 'bg-white text-violet-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Jadwal Pelajaran
            </button>
            <button
              onClick={() => setTab('mapel')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'mapel' ? 'bg-white text-violet-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Daftar Mata Pelajaran ({db.subjects.length})
            </button>
          </div>

          {tab === 'jadwal' && (
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {KELAS_LIST.map((kls) => (
                <button
                  key={kls}
                  onClick={() => setSelectedKelas(kls)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    selectedKelas === kls
                      ? 'bg-white text-violet-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Kelas {kls}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {tab === 'jadwal' ? (
            <>
              <button
                onClick={() => void exportScheduleToWord(selectedKelas, db)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Jadwal
              </button>
              <button
                onClick={() => openAddSlot()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-violet-700 text-white rounded-lg hover:bg-violet-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Jam Mengajar
              </button>
            </>
          ) : (
            <button
              onClick={() => setIsAddMapelOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-violet-700 text-white rounded-lg hover:bg-violet-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Mata Pelajaran
            </button>
          )}
        </div>
      </div>

      {tab === 'jadwal' ? (
        <div className="bg-white border border-violet-200/70 rounded-xl p-5 print-sheet">
          <div className="hidden print:block">
            <KopSurat profile={db.profile} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">
                Jadwal Pelajaran Kelas {selectedKelas} · {db.profile.tahunPelajaran} ({db.profile.semester})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Wali Kelas: {waliKelas?.nama || 'Belum ditetapkan di menu PTK'}
              </p>
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              Total terjadwal: {classSlots.length} jam pelajaran
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="bg-violet-50/70 text-xs font-semibold text-violet-950">
                  <th className="py-2.5 px-3 border border-slate-200 w-32">Jam & Waktu</th>
                  {HARI_LIST.map((hari) => (
                    <th key={hari} className="py-2.5 px-3 border border-slate-200 min-w-[140px]">
                      {hari}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-xs">
                {JAM_OPTIONS.map((jam) => (
                  <tr key={jam.jamKe}>
                    <td className="py-2.5 px-3 border border-slate-200 bg-slate-50/50 align-top">
                      <div className="font-semibold text-slate-900 tabular-nums">Jam Ke-{jam.jamKe}</div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {jam.waktu}
                      </div>
                    </td>
                    {HARI_LIST.map((hari) => {
                      const slot = classSlots.find((s) => s.hari === hari && s.jamKe === jam.jamKe);
                      const mapel = slot ? db.subjects.find((m) => m.id === slot.mapelId) : null;
                      const guru = slot ? db.ptk.find((p) => p.id === slot.ptkId) : null;

                      return (
                        <td key={hari} className="py-2 px-2.5 border border-slate-200 align-top">
                          {slot ? (
                            <div className="group relative">
                              <div className="font-semibold text-slate-900">
                                {mapel?.singkatan || mapel?.nama || 'Mapel'}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-1">
                                {guru?.nama || 'Guru'}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">{slot.ruang}</div>
                              <button
                                onClick={() => void onDeleteSchedule(slot.id)}
                                title="Hapus slot jadwal"
                                className="no-print opacity-0 group-hover:opacity-100 absolute top-0 right-0 p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => openAddSlot(hari, jam.jamKe)}
                              className="no-print w-full py-2 text-[11px] text-slate-400 hover:text-teal-700 hover:bg-teal-50/60 rounded transition-colors cursor-pointer"
                            >
                              + Isi
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Kode</th>
                <th className="py-3 px-4">Nama Mata Pelajaran</th>
                <th className="py-3 px-4">Fase / Jenjang</th>
                <th className="py-3 px-4 text-right">KKM / KKTP</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {db.subjects.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600">{m.kode}</td>
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-slate-900 flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-teal-700" /> {m.nama}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{m.fase}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">{m.kkm}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      onClick={() => {
                        if (window.confirm(`Hapus mata pelajaran ${m.nama}?`)) {
                          void onDeleteSubject(m.id);
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Tambah Jadwal */}
      {isAddSlotOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSlot}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">
                Tambah Jadwal · Kelas {slotForm.kelas}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddSlotOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Hari</label>
                  <select
                    value={slotForm.hari}
                    onChange={(e) =>
                      setSlotForm({ ...slotForm, hari: e.target.value as ScheduleSlot['hari'] })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {HARI_LIST.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Jam Ke</label>
                  <select
                    value={slotForm.jamKe}
                    onChange={(e) => {
                      const j = JAM_OPTIONS.find((x) => x.jamKe === Number(e.target.value));
                      setSlotForm({
                        ...slotForm,
                        jamKe: Number(e.target.value),
                        waktu: j?.waktu || slotForm.waktu,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {JAM_OPTIONS.map((j) => (
                      <option key={j.jamKe} value={j.jamKe}>
                        Jam {j.jamKe} ({j.waktu})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Mata Pelajaran</label>
                <select
                  value={slotForm.mapelId}
                  onChange={(e) => setSlotForm({ ...slotForm, mapelId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {db.subjects.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Guru Pengampu (PTK)</label>
                <select
                  value={slotForm.ptkId}
                  onChange={(e) => setSlotForm({ ...slotForm, ptkId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {db.ptk.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nama} ({p.jabatan})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ruangan / Lokasi</label>
                <input
                  value={slotForm.ruang}
                  onChange={(e) => setSlotForm({ ...slotForm, ruang: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              {teacherConflict && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Bentrok jadwal terdeteksi: Guru ini sudah terjadwal di{' '}
                    <strong>Kelas {teacherConflict.kelas}</strong> pada hari dan jam yang sama.
                  </span>
                </div>
              )}

              {classSlotConflict && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Slot Kelas {slotForm.kelas} pada jam ini sudah terisi. Hapus slot lama terlebih
                    dahulu jika ingin menggantinya.
                  </span>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddSlotOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={Boolean(classSlotConflict)}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                Simpan Jadwal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Tambah Mapel */}
      {isAddMapelOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMapel}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">Tambah Mata Pelajaran</h3>
              <button
                type="button"
                onClick={() => setIsAddMapelOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kode</label>
                  <input
                    required
                    placeholder="MULOK"
                    value={mapelForm.kode}
                    onChange={(e) => setMapelForm({ ...mapelForm, kode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Singkatan</label>
                  <input
                    required
                    placeholder="B. Daerah"
                    value={mapelForm.singkatan}
                    onChange={(e) => setMapelForm({ ...mapelForm, singkatan: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Mata Pelajaran</label>
                <input
                  required
                  placeholder="Muatan Lokal Bahasa Daerah Tolitoli"
                  value={mapelForm.nama}
                  onChange={(e) => setMapelForm({ ...mapelForm, nama: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">KKTP / KKM</label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={mapelForm.kkm}
                    onChange={(e) => setMapelForm({ ...mapelForm, kkm: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Fase</label>
                  <input
                    value={mapelForm.fase}
                    onChange={(e) => setMapelForm({ ...mapelForm, fase: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddMapelOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                Simpan Mapel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
