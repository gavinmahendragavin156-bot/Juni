import { useMemo, useState } from 'react';
import { Camera, Download, Edit3, FileDown, FileText, ImagePlus, Plus, Search, Trash2, X } from 'lucide-react';
import type { KelasLevel, ModuleKey, PTK, SchoolDatabase } from '../types/school';
import { downloadCsv, fileToNormalizedImageDataUrl, todayIso } from '../lib/formatters';
import { exportPtkToWord } from '../lib/wordExport';

interface PtkViewProps {
  db: SchoolDatabase;
  onCreate: (ptk: Omit<PTK, 'id'>) => Promise<void>;
  onUpdate: (id: string, ptk: Partial<PTK>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNavigateLetterForPtk: (mod: ModuleKey, ctx: { ptkId: string; letterTemplate: 'tugas' }) => void;
}

const EMPTY_PTK: Omit<PTK, 'id'> = {
  nip: '-',
  nuptk: '',
  nama: '',
  jenisKelamin: 'L',
  statusKepegawaian: 'Honorer',
  jabatan: 'Guru Kelas',
  waliKelas: '',
  pendidikan: 'S1 PGSD',
  noHp: '',
  status: 'Aktif',
  fotoDataUrl: '',
};

export function PtkView({
  db,
  onCreate,
  onUpdate,
  onDelete,
  onNavigateLetterForPtk,
}: PtkViewProps) {
  const [search, setSearch] = useState('');
  const [filterKepegawaian, setFilterKepegawaian] = useState<string>('Semua');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<PTK | null>(null);
  const [form, setForm] = useState<Omit<PTK, 'id'>>(EMPTY_PTK);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.ptk.filter((p) => {
      if (filterKepegawaian !== 'Semua' && p.statusKepegawaian !== filterKepegawaian) return false;
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        p.nip.toLowerCase().includes(q) ||
        p.jabatan.toLowerCase().includes(q)
      );
    });
  }, [db.ptk, search, filterKepegawaian]);

  function openAdd() {
    setEditing(null);
    setForm(EMPTY_PTK);
    setIsModalOpen(true);
  }

  function openEdit(ptk: PTK) {
    setEditing(ptk);
    const { id: _id, ...rest } = ptk;
    setForm(rest);
    setIsModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await onUpdate(editing.id, form);
      } else {
        await onCreate(form);
      }
      setIsModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      `data-ptk-sdn-saladang-${todayIso()}.csv`,
      ['Nama', 'NIP', 'NUPTK', 'L/P', 'Status Kepegawaian', 'Jabatan', 'Wali Kelas', 'Pendidikan', 'No HP', 'Status'],
      filtered.map((p) => [
        p.nama,
        p.nip,
        p.nuptk,
        p.jenisKelamin,
        p.statusKepegawaian,
        p.jabatan,
        p.waliKelas ? `Kelas ${p.waliKelas}` : '-',
        p.pendidikan,
        p.noHp,
        p.status,
      ])
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-indigo-200/80 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-indigo-50/80 border border-indigo-100 rounded-lg">
          {['Semua', 'PNS', 'PPPK', 'Honorer'].map((st) => (
            <button
              key={st}
              onClick={() => setFilterKepegawaian(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterKepegawaian === st
                  ? 'bg-white text-indigo-900 shadow-sm'
                  : 'text-slate-600 hover:text-indigo-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama guru, NIP, jabatan..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <button
            onClick={() => void exportPtkToWord(filtered, db)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word
          </button>

          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Ekspor CSV
          </button>

          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah PTK
          </button>
        </div>
      </div>

      <div className="bg-white border border-indigo-200/70 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-indigo-200/80 bg-indigo-50/70 text-xs font-semibold text-indigo-950">
                <th className="py-3 px-4">Nama & Pendidikan</th>
                <th className="py-3 px-4">NIP / NUPTK</th>
                <th className="py-3 px-4">Jabatan & Tugas</th>
                <th className="py-3 px-4 text-right">Beban Mengajar</th>
                <th className="py-3 px-4 text-right">Aset Dikelola</th>
                <th className="py-3 px-4 text-right">Aksi Terhubung</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((p) => {
                const jpCount = db.schedules.filter((s) => s.ptkId === p.id).length;
                const assetCount = db.inventory.filter(
                  (i) => i.penanggungJawabNama.toLowerCase() === p.nama.toLowerCase()
                ).length;

                return (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <label
                          title="Ambil foto guru dari File Manager"
                          className="relative group cursor-pointer shrink-0 block"
                        >
                          {p.fotoDataUrl ? (
                            <img
                              src={p.fotoDataUrl}
                              alt={p.nama}
                              className="w-10 h-10 rounded-lg object-cover border border-indigo-200"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-xs font-bold text-indigo-800">
                              {p.nama.trim().slice(0, 2).toUpperCase() || 'PTK'}
                            </div>
                          )}
                          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded bg-indigo-700 text-white flex items-center justify-center shadow-xs group-hover:bg-indigo-800">
                            <Camera className="w-2.5 h-2.5" />
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                const url = await fileToNormalizedImageDataUrl(file, 320, 'image/jpeg');
                                await onUpdate(p.id, { fotoDataUrl: url });
                              } catch {
                                // Ignore invalid image
                              }
                            }}
                            className="hidden"
                          />
                        </label>
                        <div>
                          <div className="font-semibold text-slate-900">{p.nama}</div>
                          <div className="text-xs text-slate-500">
                            {p.statusKepegawaian} · {p.pendidikan} · {p.noHp || '-'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                      <div>NIP: {p.nip || '-'}</div>
                      <div className="text-slate-400">NUPTK: {p.nuptk || '-'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{p.jabatan}</div>
                      <div className="text-xs text-slate-500">
                        {p.waliKelas ? `Wali Kelas ${p.waliKelas}` : 'Non-Wali Kelas'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-800">
                      {jpCount} JP / mgg
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                      {assetCount} item
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() =>
                            onNavigateLetterForPtk('surat', { ptkId: p.id, letterTemplate: 'tugas' })
                          }
                          title="Buat Surat Tugas untuk PTK ini"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-md cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" /> Surat Tugas
                        </button>
                        <button
                          onClick={() => openEdit(p)}
                          title="Edit PTK"
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm(`Hapus data PTK ${p.nama}?`)) {
                              void onDelete(p.id);
                            }
                          }}
                          title="Hapus PTK"
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">
                {editing ? 'Edit Data PTK' : 'Tambah Guru / Tendik Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2 flex items-center gap-4 p-3 bg-indigo-50/50 border border-indigo-100 rounded-lg">
                {form.fotoDataUrl ? (
                  <img
                    src={form.fotoDataUrl}
                    alt="Foto Guru"
                    className="w-14 h-14 rounded-lg object-cover border border-indigo-200 shrink-0 bg-white"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-lg bg-white border border-indigo-200 flex items-center justify-center text-xs font-bold text-indigo-700 shrink-0">
                    Foto
                  </div>
                )}
                <div className="space-y-1.5 min-w-0">
                  <div className="text-xs font-semibold text-slate-800">
                    Foto Guru / PTK (Tampil di Bingkai Beranda)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-indigo-700 text-white rounded-md hover:bg-indigo-800 cursor-pointer">
                      <ImagePlus className="w-3 h-3" /> Pilih dari File Manager
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const url = await fileToNormalizedImageDataUrl(file, 320, 'image/jpeg');
                            setForm((prev) => ({ ...prev, fotoDataUrl: url }));
                          } catch {
                            // Ignore invalid image
                          }
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    {form.fotoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, fotoDataUrl: '' }))}
                        className="px-2 py-1.5 text-[11px] text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Lengkap & Gelar</label>
                <input
                  required
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">NIP</label>
                <input
                  value={form.nip}
                  onChange={(e) => setForm({ ...form, nip: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">NUPTK</label>
                <input
                  value={form.nuptk}
                  onChange={(e) => setForm({ ...form, nuptk: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status Kepegawaian</label>
                <select
                  value={form.statusKepegawaian}
                  onChange={(e) =>
                    setForm({ ...form, statusKepegawaian: e.target.value as PTK['statusKepegawaian'] })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="PNS">PNS</option>
                  <option value="PPPK">PPPK</option>
                  <option value="Honorer">Honorer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jabatan Utama</label>
                <select
                  value={form.jabatan}
                  onChange={(e) => setForm({ ...form, jabatan: e.target.value as PTK['jabatan'] })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Guru Kelas">Guru Kelas</option>
                  <option value="Guru PJOK">Guru PJOK</option>
                  <option value="Guru PAI">Guru PAI</option>
                  <option value="Operator Sekolah">Operator Sekolah</option>
                  <option value="Penjaga Sekolah">Penjaga Sekolah</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Penugasan Wali Kelas (otomatis terhubung ke Rapor & Jadwal)
                </label>
                <select
                  value={form.waliKelas}
                  onChange={(e) => setForm({ ...form, waliKelas: e.target.value as KelasLevel | '' })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Bukan Wali Kelas</option>
                  {(['1', '2', '3', '4', '5', '6'] as KelasLevel[]).map((k) => (
                    <option key={k} value={k}>
                      Wali Kelas {k}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Pendidikan Terakhir</label>
                <input
                  value={form.pendidikan}
                  onChange={(e) => setForm({ ...form, pendidikan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">No. HP / WhatsApp</label>
                <input
                  value={form.noHp}
                  onChange={(e) => setForm({ ...form, noHp: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status Aktif</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as PTK['status'] })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Cuti">Cuti</option>
                  <option value="Pensiun">Pensiun</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Data PTK'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
