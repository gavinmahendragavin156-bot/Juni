import { useMemo, useState } from 'react';
import {
  Check,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderOpen,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  InventoryItem,
  KelasLevel,
  PTK,
  SchoolDatabase,
  SchoolLetter,
  SchoolProfile,
  Student,
  BosTransaction,
} from '../types/school';
import {
  STUDENT_IMPORT_FIELDS,
  extractDefaultKelasFromText,
  findBestStudentSheetIndex,
  mapSheetToStudents,
  parseUploadedFile,
  type ParsedDocumentResult,
} from '../lib/fileImporter';
import { generateNomorSurat, todayIso } from '../lib/formatters';

type ImportTarget = 'siswa' | 'ptk' | 'bos' | 'inventaris' | 'surat' | 'visimisi';

interface ImportViewProps {
  db: SchoolDatabase;
  onImportStudents: (students: Array<Omit<Student, 'id'>>, sourceName: string) => Promise<void>;
  onImportPtk: (ptkList: Array<Omit<PTK, 'id'>>, sourceName: string) => Promise<void>;
  onImportBos: (txs: Array<Omit<BosTransaction, 'id'>>, sourceName: string) => Promise<void>;
  onImportInventory: (items: Array<Omit<InventoryItem, 'id'>>, sourceName: string) => Promise<void>;
  onImportLetter: (letter: Omit<SchoolLetter, 'id'>, sourceName: string) => Promise<void>;
  onImportVisiMisi: (patch: Partial<SchoolProfile>, sourceName: string) => Promise<void>;
}

const TARGET_FIELDS: Record<
  Exclude<ImportTarget, 'surat' | 'visimisi'>,
  Array<{ key: string; label: string; aliases: string[] }>
> = {
  siswa: STUDENT_IMPORT_FIELDS,
  ptk: [
    { key: 'nama', label: 'Nama PTK / Guru (Wajib)', aliases: ['nama', 'nama guru', 'nama ptk', 'nama lengkap'] },
    { key: 'nip', label: 'NIP', aliases: ['nip'] },
    { key: 'nuptk', label: 'NUPTK', aliases: ['nuptk'] },
    { key: 'jenisKelamin', label: 'L/P', aliases: ['jk', 'l/p', 'jenis kelamin'] },
    { key: 'statusKepegawaian', label: 'Status (PNS/PPPK/Honorer)', aliases: ['status', 'kepegawaian', 'asn'] },
    { key: 'jabatan', label: 'Jabatan / Tugas', aliases: ['jabatan', 'tugas', 'jenis ptk'] },
    { key: 'waliKelas', label: 'Wali Kelas (1-6)', aliases: ['wali kelas', 'kelas'] },
    { key: 'pendidikan', label: 'Pendidikan Terakhir', aliases: ['pendidikan', 'ijazah'] },
    { key: 'noHp', label: 'No. HP', aliases: ['hp', 'telepon', 'wa'] },
  ],
  bos: [
    { key: 'uraian', label: 'Uraian Transaksi (Wajib)', aliases: ['uraian', 'keterangan', 'belanja', 'kegiatan'] },
    { key: 'tanggal', label: 'Tanggal', aliases: ['tanggal', 'tgl'] },
    { key: 'noBukti', label: 'No. Bukti / BKU', aliases: ['no bukti', 'bukti', 'nomor', 'kwitansi'] },
    { key: 'jenis', label: 'Jenis (Penerimaan/Pengeluaran)', aliases: ['jenis', 'tipe', 'arus'] },
    { key: 'komponen', label: 'Komponen RKAS', aliases: ['komponen', 'rkas', 'kategori'] },
    { key: 'nominal', label: 'Nominal (Rp)', aliases: ['nominal', 'jumlah', 'nilai', 'harga', 'total'] },
    { key: 'ptkNama', label: 'Penanggung Jawab', aliases: ['pj', 'penanggung jawab', 'bendahara'] },
  ],
  inventaris: [
    { key: 'namaBarang', label: 'Nama Barang (Wajib)', aliases: ['nama barang', 'barang', 'aset', 'nama'] },
    { key: 'kodeBarang', label: 'Kode Barang / KIB', aliases: ['kode', 'kode barang', 'kib'] },
    { key: 'kategori', label: 'Kategori Barang', aliases: ['kategori', 'jenis'] },
    { key: 'ruangan', label: 'Ruangan', aliases: ['ruangan', 'lokasi', 'tempat'] },
    { key: 'jumlah', label: 'Jumlah Unit', aliases: ['jumlah', 'qty', 'unit', 'banyak'] },
    { key: 'kondisi', label: 'Kondisi (Baik/Rusak)', aliases: ['kondisi', 'keadaan'] },
    { key: 'sumberDana', label: 'Sumber Dana (BOS/DAK/Hibah/APBD)', aliases: ['sumber', 'dana'] },
    { key: 'nilaiSatuan', label: 'Nilai Satuan (Rp)', aliases: ['harga', 'nilai', 'satuan'] },
  ],
};

function normalizeKelas(raw: string): KelasLevel {
  const m = raw.match(/[1-6]/);
  return (m ? m[0] : '1') as KelasLevel;
}

function normalizeNominal(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '');
  return Number(digits) || 0;
}

function autoMapColumns(
  headers: string[],
  fields: Array<{ key: string; aliases: string[] }>
): Record<string, number> {
  const mapping: Record<string, number> = {};
  headers.forEach((h, idx) => {
    const clean = h.toLowerCase().trim();
    for (const f of fields) {
      if (mapping[f.key] !== undefined) continue;
      if (f.aliases.some((alias) => clean === alias || clean.includes(alias))) {
        mapping[f.key] = idx;
      }
    }
  });
  return mapping;
}

export function ImportView({
  db,
  onImportStudents,
  onImportPtk,
  onImportBos,
  onImportInventory,
  onImportLetter,
  onImportVisiMisi,
}: ImportViewProps) {
  const [parsed, setParsed] = useState<ParsedDocumentResult | null>(null);
  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
  const [target, setTarget] = useState<ImportTarget>('siswa');
  const [colMap, setColMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // For document -> Surat or Visi/Misi import
  const [letterType, setLetterType] = useState<SchoolLetter['jenis']>('Surat Masuk');
  const [letterPerihal, setLetterPerihal] = useState('');
  const [letterSender, setLetterSender] = useState('');

  const activeSheet = parsed?.sheets[selectedSheetIdx] ?? null;

  function refreshAutoMapping(nextParsed: ParsedDocumentResult, sheetIndex: number, nextTarget: ImportTarget) {
    if (nextTarget === 'surat' || nextTarget === 'visimisi') {
      setColMap({});
      return;
    }
    const sheet = nextParsed.sheets[sheetIndex];
    if (!sheet) {
      setColMap({});
      return;
    }
    setColMap(autoMapColumns(sheet.headers, TARGET_FIELDS[nextTarget]));
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const result = await parseUploadedFile(file);
      const defaultTarget: ImportTarget = result.sheets.length > 0 ? 'siswa' : 'surat';
      const initialSheetIdx =
        defaultTarget === 'siswa' ? findBestStudentSheetIndex(result.sheets) : 0;
      setParsed(result);
      setSelectedSheetIdx(initialSheetIdx);
      setLetterPerihal(file.name.replace(/\.[^.]+$/, ''));
      setLetterSender('Arsip Dokumen Perangkat');
      setTarget(defaultTarget);
      refreshAutoMapping(result, initialSheetIdx, defaultTarget);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file dari File Manager.');
    } finally {
      setLoading(false);
    }
  }

  const mappedPreviewCount = useMemo(() => {
    if (!activeSheet || target === 'surat' || target === 'visimisi') return 0;
    const reqKey = TARGET_FIELDS[target][0].key;
    const reqIdx = colMap[reqKey];
    if (reqIdx === undefined) return 0;
    return activeSheet.rows.filter((r) => (r[reqIdx] || '').trim() !== '').length;
  }, [activeSheet, target, colMap]);

  async function handleCommitImport() {
    if (!parsed) return;
    setLoading(true);
    setError('');
    try {
      if (target === 'surat') {
        await onImportLetter(
          {
            jenis: letterType,
            kategori: 'Surat Dinas Umum',
            nomorSurat: generateNomorSurat(db.letters.length, todayIso()),
            tanggal: todayIso(),
            perihal: letterPerihal || parsed.fileName,
            tujuanAtauPengirim: letterSender || '-',
            isiSurat: parsed.rawText || '(Dokumen kosong)',
            status: 'Arsip',
          },
          parsed.fileName
        );
        setNotice(`Dokumen "${parsed.fileName}" berhasil disimpan ke Arsip Persuratan Resmi.`);
        return;
      }

      if (target === 'visimisi') {
        const lines = parsed.rawText.split('\n').map((l) => l.trim()).filter(Boolean);
        const visiIdx = lines.findIndex((l) => /^visi\b/i.test(l));
        const misiIdx = lines.findIndex((l) => /^misi\b/i.test(l));
        let visiText = '';
        let misiText = '';
        if (visiIdx >= 0 && misiIdx > visiIdx) {
          visiText = lines.slice(visiIdx + 1, misiIdx).join(' ');
          misiText = lines.slice(misiIdx + 1).join('\n');
        } else {
          visiText = lines[0] || '';
          misiText = lines.slice(1).join('\n');
        }
        await onImportVisiMisi(
          {
            visiMisiMode: 'manual',
            visi: visiText || parsed.rawText.slice(0, 300),
            misi: misiText || parsed.rawText,
          },
          parsed.fileName
        );
        setNotice(`Visi & Misi dari "${parsed.fileName}" berhasil diterapkan ke Profil Sekolah.`);
        return;
      }

      if (!activeSheet) {
        setError('File ini tidak memiliki tabel terstruktur. Pilih target "Arsip Persuratan" atau "Visi & Misi".');
        return;
      }

      const cell = (row: string[], key: string) => {
        const idx = colMap[key];
        return idx !== undefined ? (row[idx] || '').trim() : '';
      };

      if (target === 'siswa') {
        const defaultKls = extractDefaultKelasFromText(`${parsed.fileName}\n${parsed.rawText}`, '1');
        const rows = mapSheetToStudents(activeSheet, colMap, {
          existingCount: db.students.length,
          defaultKelas: defaultKls,
        });
        if (rows.length === 0) throw new Error('Kolom Nama Siswa belum dipetakan atau data kosong.');
        await onImportStudents(rows, parsed.fileName);
        setNotice(`${rows.length} data siswa dari "${parsed.fileName}" berhasil ditambahkan ke Data Siswa.`);
      } else if (target === 'ptk') {
        const rows: Array<Omit<PTK, 'id'>> = activeSheet.rows
          .filter((r) => cell(r, 'nama') !== '')
          .map((r) => {
            const jkRaw = cell(r, 'jenisKelamin').toUpperCase();
            const statusRaw = cell(r, 'statusKepegawaian').toUpperCase();
            const statusKepegawaian: PTK['statusKepegawaian'] = statusRaw.includes('PNS')
              ? 'PNS'
              : statusRaw.includes('PPPK')
                ? 'PPPK'
                : 'Honorer';
            const jabRaw = cell(r, 'jabatan').toLowerCase();
            const jabatan: PTK['jabatan'] = jabRaw.includes('pjok')
              ? 'Guru PJOK'
              : jabRaw.includes('pai') || jabRaw.includes('agama')
                ? 'Guru PAI'
                : jabRaw.includes('operator')
                  ? 'Operator Sekolah'
                  : jabRaw.includes('penjaga')
                    ? 'Penjaga Sekolah'
                    : 'Guru Kelas';
            const waliRaw = cell(r, 'waliKelas');
            return {
              nip: cell(r, 'nip') || '-',
              nuptk: cell(r, 'nuptk'),
              nama: cell(r, 'nama'),
              jenisKelamin: jkRaw.startsWith('P') ? 'P' : 'L',
              statusKepegawaian,
              jabatan,
              waliKelas: waliRaw ? normalizeKelas(waliRaw) : '',
              pendidikan: cell(r, 'pendidikan') || 'S1',
              noHp: cell(r, 'noHp'),
              status: 'Aktif',
            };
          });
        if (rows.length === 0) throw new Error('Kolom Nama PTK belum dipetakan atau data kosong.');
        await onImportPtk(rows, parsed.fileName);
        setNotice(`${rows.length} data PTK dari "${parsed.fileName}" berhasil ditambahkan ke Guru & PTK.`);
      } else if (target === 'bos') {
        const rows: Array<Omit<BosTransaction, 'id'>> = activeSheet.rows
          .filter((r) => cell(r, 'uraian') !== '')
          .map((r, i) => {
            const jRaw = cell(r, 'jenis').toLowerCase();
            const jenis: BosTransaction['jenis'] = jRaw.includes('terima') || jRaw.includes('masuk')
              ? 'Penerimaan'
              : 'Pengeluaran';
            return {
              tanggal: cell(r, 'tanggal') || todayIso(),
              noBukti: cell(r, 'noBukti') || `IMP/${String(i + 1).padStart(2, '0')}/${new Date().getFullYear()}`,
              jenis,
              komponen: cell(r, 'komponen') || (jenis === 'Penerimaan' ? 'Penerimaan BOS Reguler' : 'Administrasi Sekolah'),
              uraian: cell(r, 'uraian'),
              nominal: normalizeNominal(cell(r, 'nominal')),
              ptkNama: cell(r, 'ptkNama') || db.profile.bendaharaBosNama || '-',
              semester: db.profile.semester,
            };
          });
        if (rows.length === 0) throw new Error('Kolom Uraian transaksi BOS belum dipetakan.');
        await onImportBos(rows, parsed.fileName);
        setNotice(`${rows.length} transaksi BOS dari "${parsed.fileName}" berhasil masuk ke BKU Dana BOS.`);
      } else if (target === 'inventaris') {
        const rows: Array<Omit<InventoryItem, 'id'>> = activeSheet.rows
          .filter((r) => cell(r, 'namaBarang') !== '')
          .map((r, i) => {
            const konRaw = cell(r, 'kondisi').toLowerCase();
            const kondisi: InventoryItem['kondisi'] = konRaw.includes('berat')
              ? 'Rusak Berat'
              : konRaw.includes('ringan')
                ? 'Rusak Ringan'
                : 'Baik';
            return {
              kodeBarang: cell(r, 'kodeBarang') || `KIB-IMP-${String(db.inventory.length + i + 1).padStart(3, '0')}`,
              namaBarang: cell(r, 'namaBarang'),
              kategori: 'Sarana Ruangan',
              ruangan: cell(r, 'ruangan') || 'Ruang Sekolah',
              jumlah: Math.max(1, Number(cell(r, 'jumlah').replace(/[^0-9]/g, '')) || 1),
              kondisi,
              sumberDana: 'BOS',
              tahunPerolehan: String(new Date().getFullYear()),
              nilaiSatuan: normalizeNominal(cell(r, 'nilaiSatuan')),
              penanggungJawabNama: db.profile.operatorNama || '-',
            };
          });
        if (rows.length === 0) throw new Error('Kolom Nama Barang belum dipetakan.');
        await onImportInventory(rows, parsed.fileName);
        setNotice(`${rows.length} barang inventaris dari "${parsed.fileName}" berhasil masuk ke KIB Sarpras.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengimpor data.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-3 rounded-lg flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs font-medium px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      {/* Upload Dropzone Card */}
      <div className="bg-white border border-indigo-200/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 font-display flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-indigo-600" />
              Ambil Data dari File Manager (Word, PDF & Excel)
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Pilih file Excel (<code>.xlsx</code>, <code>.xls</code>, <code>.csv</code>), Microsoft Word (<code>.docx</code>), atau PDF (<code>.pdf</code>) langsung dari penyimpanan HP Android atau komputer Anda. Semua data otomatis tersimpan permanen dan tercatat di riwayat tanpa mengubah bentuk aplikasi.
            </p>
          </div>
        </div>

        <label className="block border-2 border-dashed border-indigo-200 hover:border-indigo-400 bg-indigo-50/30 hover:bg-indigo-50/60 transition-colors rounded-xl p-8 text-center cursor-pointer">
          <div className="flex justify-center gap-4 mb-3 text-indigo-600">
            <FileSpreadsheet className="w-7 h-7" />
            <FileText className="w-7 h-7" />
            <FileUp className="w-7 h-7" />
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {loading ? 'Sedang membaca isi file...' : 'Klik untuk Membuka File Manager Perangkat'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Mendukung Excel (.xlsx / .xls / .csv), Word (.docx), dan PDF (.pdf)
          </div>
          <input
            type="file"
            accept=".xlsx,.xls,.csv,.docx,.pdf"
            onChange={(e) => void handleFileSelect(e.target.files?.[0])}
            className="hidden"
          />
        </label>
      </div>

      {/* Preview & Column Mapping Panel */}
      {parsed && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <div className="text-xs text-slate-500">
                File Terbaca ({parsed.fileKind.toUpperCase()}) · {parsed.pageOrSheetSummary}
              </div>
              <h4 className="text-sm font-bold text-slate-900 mt-0.5">{parsed.fileName}</h4>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {parsed.sheets.length > 1 && (
                <select
                  value={selectedSheetIdx}
                  onChange={(e) => {
                    const nextIdx = Number(e.target.value);
                    setSelectedSheetIdx(nextIdx);
                    refreshAutoMapping(parsed, nextIdx, target);
                  }}
                  className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                >
                  {parsed.sheets.map((sh, idx) => (
                    <option key={sh.name} value={idx}>
                      {sh.name} ({sh.rows.length} baris)
                    </option>
                  ))}
                </select>
              )}

              <select
                value={target}
                onChange={(e) => {
                  const nextT = e.target.value as ImportTarget;
                  setTarget(nextT);
                  refreshAutoMapping(parsed, selectedSheetIdx, nextT);
                }}
                className="px-3 py-2 text-xs font-semibold border border-indigo-200 rounded-lg bg-indigo-50 text-indigo-900"
              >
                <option value="siswa">Masukkan ke: Data Siswa (Buku Induk)</option>
                <option value="ptk">Masukkan ke: Guru & PTK</option>
                <option value="bos">Masukkan ke: Transaksi Dana BOS</option>
                <option value="inventaris">Masukkan ke: Inventaris Sarpras (KIB)</option>
                <option value="surat">Simpan ke: Arsip Persuratan Resmi</option>
                <option value="visimisi">Terapkan ke: Visi & Misi Sekolah</option>
              </select>

              <button
                type="button"
                disabled={loading}
                onClick={() => void handleCommitImport()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {target === 'surat'
                  ? 'Simpan ke Persuratan'
                  : target === 'visimisi'
                    ? 'Terapkan Visi & Misi'
                    : `Impor ${mappedPreviewCount} Baris Data`}
              </button>
            </div>
          </div>

          {target === 'surat' ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Jenis Surat</label>
                  <select
                    value={letterType}
                    onChange={(e) => setLetterType(e.target.value as SchoolLetter['jenis'])}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Surat Masuk">Surat Masuk</option>
                    <option value="Surat Keluar">Surat Keluar</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Perihal / Judul Dokumen</label>
                  <input
                    value={letterPerihal}
                    onChange={(e) => setLetterPerihal(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Pengirim / Tujuan</label>
                  <input
                    value={letterSender}
                    onChange={(e) => setLetterSender(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg max-h-72 overflow-y-auto whitespace-pre-wrap text-slate-700 font-mono text-[11px]">
                {parsed.rawText || '(Teks tidak terbaca)'}
              </div>
            </div>
          ) : target === 'visimisi' ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2 text-teal-800 font-medium">
                <Sparkles className="w-4 h-4" />
                Pratinjau Teks Visi & Misi yang Akan Diterapkan ke Profil Sekolah
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg max-h-72 overflow-y-auto whitespace-pre-wrap text-slate-700 leading-relaxed">
                {parsed.rawText || '(Teks tidak terbaca)'}
              </div>
            </div>
          ) : activeSheet ? (
            <div className="space-y-4">
              {/* Column Mapper */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                <div className="text-xs font-bold text-slate-800">
                  Pemetaan Kolom Otomatis (Ubah jika kolom file berbeda)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {TARGET_FIELDS[target].map((field) => (
                    <div key={field.key}>
                      <label className="block font-medium text-slate-600 mb-1">{field.label}</label>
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
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                      >
                        <option value="">-- Abaikan --</option>
                        {activeSheet.headers.map((h, idx) => (
                          <option key={idx} value={idx}>
                            Kolom {idx + 1}: {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Raw Preview Table (first 12 rows) */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700">
                      <th className="py-2 px-3 w-10 text-center">#</th>
                      {activeSheet.headers.map((h, idx) => (
                        <th key={idx} className="py-2 px-3 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeSheet.rows.slice(0, 12).map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50">
                        <td className="py-2 px-3 text-center text-slate-400 tabular-nums">
                          {rIdx + 1}
                        </td>
                        {row.map((cellVal, cIdx) => (
                          <td key={cIdx} className="py-2 px-3 text-slate-700 max-w-[200px] truncate">
                            {cellVal || '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {activeSheet.rows.length > 12 && (
                  <div className="px-3 py-2 bg-slate-50 text-[11px] text-slate-500 border-t border-slate-200">
                    Menampilkan 12 dari {activeSheet.rows.length} baris yang terbaca.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-6 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              File PDF/Word ini terbaca sebagai teks dokumen (bukan tabel). Ubah pilihan target di kanan atas ke <strong>Simpan ke: Arsip Persuratan Resmi</strong> atau <strong>Terapkan ke: Visi & Misi Sekolah</strong>.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
