import { useMemo, useState } from 'react';
import { Download, Edit3, FileDown, FileText, Plus, Search, Trash2, X } from 'lucide-react';
import type { InventoryItem, ModuleKey, SchoolDatabase } from '../types/school';
import { downloadCsv, formatRupiah, todayIso } from '../lib/formatters';
import { exportInventoryToWord } from '../lib/wordExport';

interface InventoryViewProps {
  db: SchoolDatabase;
  onCreate: (item: Omit<InventoryItem, 'id'>) => Promise<void>;
  onUpdate: (id: string, item: Partial<InventoryItem>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNavigateLetterForAsset: (
    mod: ModuleKey,
    ctx: { assetId: string; letterTemplate: 'sarpras' }
  ) => void;
}

const EMPTY_ASSET: Omit<InventoryItem, 'id'> = {
  kodeBarang: '',
  namaBarang: '',
  kategori: 'Meubelair',
  ruangan: 'Ruang Kelas 1',
  jumlah: 1,
  kondisi: 'Baik',
  sumberDana: 'BOS',
  tahunPerolehan: '2026',
  nilaiSatuan: 0,
  penanggungJawabNama: '',
};

export function InventoryView({
  db,
  onCreate,
  onUpdate,
  onDelete,
  onNavigateLetterForAsset,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [kondisiFilter, setKondisiFilter] = useState<string>('Semua');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState<Omit<InventoryItem, 'id'>>(EMPTY_ASSET);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.inventory.filter((i) => {
      if (kondisiFilter !== 'Semua' && i.kondisi !== kondisiFilter) return false;
      if (!q) return true;
      return (
        i.namaBarang.toLowerCase().includes(q) ||
        i.kodeBarang.toLowerCase().includes(q) ||
        i.ruangan.toLowerCase().includes(q)
      );
    });
  }, [db.inventory, search, kondisiFilter]);

  const totalNilaiAset = db.inventory.reduce((sum, i) => sum + i.jumlah * i.nilaiSatuan, 0);
  const totalUnit = db.inventory.reduce((sum, i) => sum + i.jumlah, 0);

  function openAdd() {
    setEditing(null);
    setForm({
      ...EMPTY_ASSET,
      kodeBarang: `KIB-B.01.${String(db.inventory.length + 1).padStart(3, '0')}`,
      penanggungJawabNama: db.profile.operatorNama || db.ptk[0]?.nama || '',
    });
    setIsModalOpen(true);
  }

  function openEdit(item: InventoryItem) {
    setEditing(item);
    const { id: _id, ...rest } = item;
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
      `inventaris-kib-sdn-saladang-${todayIso()}.csv`,
      ['Kode Barang', 'Nama Barang', 'Kategori', 'Ruangan', 'Jumlah', 'Kondisi', 'Sumber Dana', 'Tahun', 'Nilai Total'],
      filtered.map((i) => [
        i.kodeBarang,
        i.namaBarang,
        i.kategori,
        i.ruangan,
        i.jumlah,
        i.kondisi,
        i.sumberDana,
        i.tahunPerolehan,
        i.jumlah * i.nilaiSatuan,
      ])
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-orange-200/80 rounded-xl p-4">
          <div className="text-xs text-orange-800 font-medium">Total Unit Sarpras Terdaftar</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums font-display">
            {totalUnit} unit
          </div>
        </div>
        <div className="bg-white border border-teal-200/80 rounded-xl p-4">
          <div className="text-xs text-teal-800 font-medium">Estimasi Nilai Perolehan Aset</div>
          <div className="text-2xl font-bold text-teal-700 mt-1 tabular-nums font-display">
            {formatRupiah(totalNilaiAset)}
          </div>
        </div>
        <div className="bg-white border border-amber-200/80 rounded-xl p-4">
          <div className="text-xs text-amber-800 font-medium">Aset Perlu Perbaikan</div>
          <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums font-display">
            {db.inventory.filter((i) => i.kondisi !== 'Baik').length} item
          </div>
        </div>
      </div>

      <div className="bg-white border border-orange-200/80 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-orange-50/80 border border-orange-100 rounded-lg">
          {['Semua', 'Baik', 'Rusak Ringan', 'Rusak Berat'].map((k) => (
            <button
              key={k}
              onClick={() => setKondisiFilter(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                kondisiFilter === k ? 'bg-white text-orange-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {k}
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
              placeholder="Cari kode, nama barang, ruang..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            />
          </div>

          <button
            onClick={() => void exportInventoryToWord(filtered, db)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word
          </button>

          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Ekspor KIB
          </button>

          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-orange-700 text-white rounded-lg hover:bg-orange-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Barang
          </button>
        </div>
      </div>

      <div className="bg-white border border-orange-200/70 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-orange-200/80 bg-orange-50/70 text-xs font-semibold text-orange-950">
                <th className="py-3 px-4">Kode KIB</th>
                <th className="py-3 px-4">Nama Barang & Sumber</th>
                <th className="py-3 px-4">Lokasi & PJ</th>
                <th className="py-3 px-4 text-right">Jumlah</th>
                <th className="py-3 px-4">Kondisi</th>
                <th className="py-3 px-4 text-right">Nilai Total</th>
                <th className="py-3 px-4 text-right">Aksi Terhubung</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((item) => {
                const linkedBos = item.linkedBosId
                  ? db.bosTransactions.find((b) => b.id === item.linkedBosId)
                  : null;

                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600">{item.kodeBarang}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{item.namaBarang}</div>
                      <div className="text-xs text-slate-500">
                        {item.kategori} · {item.sumberDana} ({item.tahunPerolehan})
                        {linkedBos ? ` · Bukti ${linkedBos.noBukti}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <div className="text-slate-800 font-medium">{item.ruangan}</div>
                      <div className="text-slate-500">{item.penanggungJawabNama || '-'}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{item.jumlah}</td>
                    <td className="py-2.5 px-4 text-xs font-medium">
                      <span
                        className={
                          item.kondisi === 'Baik'
                            ? 'text-emerald-700'
                            : item.kondisi === 'Rusak Ringan'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }
                      >
                        {item.kondisi}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatRupiah(item.jumlah * item.nilaiSatuan)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            onNavigateLetterForAsset('surat', {
                              assetId: item.id,
                              letterTemplate: 'sarpras',
                            })
                          }
                          title="Buat Berita Acara Sarpras"
                          className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded-md cursor-pointer"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(item)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm(`Hapus aset ${item.namaBarang}?`)) {
                              void onDelete(item.id);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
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
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">
                {editing ? 'Edit Inventaris Barang' : 'Tambah Barang Inventaris'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kode Barang</label>
                <input
                  required
                  value={form.kodeBarang}
                  onChange={(e) => setForm({ ...form, kodeBarang: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kategori</label>
                <select
                  value={form.kategori}
                  onChange={(e) =>
                    setForm({ ...form, kategori: e.target.value as InventoryItem['kategori'] })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Meubelair">Meubelair</option>
                  <option value="Elektronik & TIK">Elektronik & TIK</option>
                  <option value="Buku Perpustakaan">Buku Perpustakaan</option>
                  <option value="Alat Peraga & Olahraga">Alat Peraga & Olahraga</option>
                  <option value="Sarana Ruangan">Sarana Ruangan</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Barang</label>
                <input
                  required
                  value={form.namaBarang}
                  onChange={(e) => setForm({ ...form, namaBarang: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ruangan</label>
                <input
                  required
                  value={form.ruangan}
                  onChange={(e) => setForm({ ...form, ruangan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kondisi</label>
                <select
                  value={form.kondisi}
                  onChange={(e) =>
                    setForm({ ...form, kondisi: e.target.value as InventoryItem['kondisi'] })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Baik">Baik</option>
                  <option value="Rusak Ringan">Rusak Ringan</option>
                  <option value="Rusak Berat">Rusak Berat</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jumlah</label>
                <input
                  type="number"
                  min={1}
                  value={form.jumlah}
                  onChange={(e) => setForm({ ...form, jumlah: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nilai Satuan (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={form.nilaiSatuan}
                  onChange={(e) => setForm({ ...form, nilaiSatuan: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Sumber Dana</label>
                <select
                  value={form.sumberDana}
                  onChange={(e) =>
                    setForm({ ...form, sumberDana: e.target.value as InventoryItem['sumberDana'] })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="BOS">BOS</option>
                  <option value="DAK">DAK</option>
                  <option value="APBD">APBD</option>
                  <option value="Hibah">Hibah</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Penanggung Jawab</label>
                <input
                  value={form.penanggungJawabNama}
                  onChange={(e) => setForm({ ...form, penanggungJawabNama: e.target.value })}
                  placeholder="Nama penanggung jawab barang"
                  list="inv-pj-options"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
                <datalist id="inv-pj-options">
                  {db.profile.operatorNama && <option value={db.profile.operatorNama} />}
                  {db.ptk.map((p) => (
                    <option key={p.id} value={p.nama} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Barang'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
