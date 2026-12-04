import { useEffect, useState } from 'react';
import { Eye, FileDown, Plus, Printer, Trash2, X } from 'lucide-react';
import type { SchoolDatabase, SchoolLetter } from '../types/school';
import { formatTanggalIndo, generateNomorSurat, todayIso } from '../lib/formatters';
import { exportLetterToWord } from '../lib/wordExport';
import { KopSurat, QrTteSignatureMark } from './SchoolCrest';

interface LettersViewProps {
  db: SchoolDatabase;
  prefill?: {
    studentId?: string;
    ptkId?: string;
    assetId?: string;
    letterTemplate?: 'aktif' | 'mutasi' | 'tugas' | 'sarpras' | 'undangan';
    eventTitle?: string;
    eventDate?: string;
  };
  onCreateLetter: (payload: {
    letter: Omit<SchoolLetter, 'id'>;
    markStudentMutasi?: boolean;
  }) => Promise<void>;
  onDeleteLetter: (id: string) => Promise<void>;
}

export function LettersView({
  db,
  prefill,
  onCreateLetter,
  onDeleteLetter,
}: LettersViewProps) {
  const [filterJenis, setFilterJenis] = useState<'Semua' | 'Surat Keluar' | 'Surat Masuk'>('Semua');
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [previewLetter, setPreviewLetter] = useState<SchoolLetter | null>(db.letters[0] || null);
  const [markMutasi, setMarkMutasi] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<Omit<SchoolLetter, 'id'>>({
    jenis: 'Surat Keluar',
    kategori: 'Surat Keterangan Aktif',
    nomorSurat: generateNomorSurat(db.letters.length, todayIso()),
    tanggal: todayIso(),
    perihal: '',
    tujuanAtauPengirim: '',
    isiSurat: '',
    status: 'Terkirim',
  });

  function applyTemplate(
    tpl: 'aktif' | 'mutasi' | 'tugas' | 'sarpras' | 'undangan' | 'umum',
    opts?: { studentId?: string; ptkId?: string; assetId?: string; eventTitle?: string; eventDate?: string }
  ) {
    const tgl = todayIso();
    const nomor = generateNomorSurat(db.letters.length, tgl);

    if (tpl === 'aktif' || tpl === 'mutasi') {
      const stu = db.students.find((s) => s.id === (opts?.studentId || db.students[0]?.id));
      if (!stu) return;
      if (tpl === 'aktif') {
        setMarkMutasi(false);
        setForm({
          jenis: 'Surat Keluar',
          kategori: 'Surat Keterangan Aktif',
          nomorSurat: nomor,
          tanggal: tgl,
          perihal: `Surat Keterangan Siswa Aktif a.n. ${stu.nama}`,
          tujuanAtauPengirim: `Orang Tua / Wali (${stu.namaOrtu})`,
          isiSurat: `Yang bertanda tangan di bawah ini Kepala ${db.profile.namaSekolah} Kecamatan ${db.profile.kecamatan} Kabupaten ${db.profile.kabupaten}, menerangkan dengan sesungguhnya bahwa:\n\nNama Lengkap : ${stu.nama}\nNIS / NISN : ${stu.nis} / ${stu.nisn}\nTempat, Tanggal Lahir : ${stu.tempatLahir}, ${formatTanggalIndo(stu.tanggalLahir)}\nKelas : Kelas ${stu.kelas}\nNama Orang Tua/Wali : ${stu.namaOrtu}\nAlamat : ${stu.alamat}\n\nAdalah benar peserta didik aktif pada ${db.profile.namaSekolah} Tahun Pelajaran ${db.profile.tahunPelajaran} Semester ${db.profile.semester}.\nDemikian surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.`,
          studentId: stu.id,
          status: 'Terkirim',
        });
      } else {
        setMarkMutasi(true);
        setForm({
          jenis: 'Surat Keluar',
          kategori: 'Surat Mutasi Siswa',
          nomorSurat: nomor,
          tanggal: tgl,
          perihal: `Surat Keterangan Pindah / Mutasi Siswa a.n. ${stu.nama}`,
          tujuanAtauPengirim: 'Sekolah Tujuan / Orang Tua Siswa',
          isiSurat: `Yang bertanda tangan di bawah ini Kepala ${db.profile.namaSekolah} menerangkan bahwa peserta didik:\n\nNama Lengkap : ${stu.nama}\nNIS / NISN : ${stu.nis} / ${stu.nisn}\nKelas Terakhir : Kelas ${stu.kelas}\nNama Orang Tua/Wali : ${stu.namaOrtu}\n\nBerdasarkan permohonan orang tua/wali, peserta didik tersebut telah disetujui untuk pindah sekolah (Mutasi Keluar) pada Tahun Pelajaran ${db.profile.tahunPelajaran}.`,
          studentId: stu.id,
          status: 'Terkirim',
        });
      }
      return;
    }

    if (tpl === 'tugas') {
      const ptk = db.ptk.find((p) => p.id === (opts?.ptkId || db.ptk[0]?.id));
      if (!ptk) return;
      setMarkMutasi(false);
      setForm({
        jenis: 'Surat Keluar',
        kategori: 'Surat Tugas PTK',
        nomorSurat: nomor,
        tanggal: tgl,
        perihal: `Surat Perintah Tugas a.n. ${ptk.nama}`,
        tujuanAtauPengirim: ptk.nama,
        isiSurat: `Kepala ${db.profile.namaSekolah} Kabupaten ${db.profile.kabupaten} dengan ini menugaskan kepada:\n\nNama : ${ptk.nama}\nNIP : ${ptk.nip || '-'}\nJabatan : ${ptk.jabatan}\nStatus : ${ptk.statusKepegawaian}\n\nUntuk melaksanakan tugas kedinasan mewakili ${db.profile.namaSekolah} sesuai agenda kegiatan yang ditetapkan. Setelah selesai agar menyampaikan laporan pelaksanaan tugas kepada Kepala Sekolah.`,
        ptkId: ptk.id,
        status: 'Terkirim',
      });
      return;
    }

    if (tpl === 'sarpras') {
      const asset = db.inventory.find((a) => a.id === (opts?.assetId || db.inventory[0]?.id));
      setMarkMutasi(false);
      setForm({
        jenis: 'Surat Keluar',
        kategori: 'Berita Acara Sarpras',
        nomorSurat: nomor,
        tanggal: tgl,
        perihal: `Berita Acara Pemeriksaan Kondisi Sarpras (${asset?.namaBarang || 'Barang'})`,
        tujuanAtauPengirim: 'Arsip Pengurus Barang & Kepala Sekolah',
        isiSurat: `Pada hari ini tanggal ${formatTanggalIndo(tgl)}, telah dilakukan pemeriksaan fisik barang inventaris milik ${db.profile.namaSekolah}:\n\nKode Barang : ${asset?.kodeBarang || '-'}\nNama Barang : ${asset?.namaBarang || '-'}\nRuangan : ${asset?.ruangan || '-'}\nJumlah : ${asset?.jumlah || 1} unit\nKondisi Saat Ini : ${asset?.kondisi || '-'}\n\nBerita acara ini dibuat untuk dasar tindak lanjut pemeliharaan atau penganggaran pada RKAS Dana BOS.`,
        assetId: asset?.id,
        status: 'Arsip',
      });
      return;
    }

    if (tpl === 'undangan') {
      setMarkMutasi(false);
      setForm({
        jenis: 'Surat Keluar',
        kategori: 'Undangan Rapat',
        nomorSurat: nomor,
        tanggal: tgl,
        perihal: `Undangan ${opts?.eventTitle || 'Rapat Dewan Guru & Komite Sekolah'}`,
        tujuanAtauPengirim: 'Bapak/Ibu Guru dan Orang Tua/Wali Murid',
        isiSurat: `Dengan hormat, mengharap kehadiran Bapak/Ibu pada kegiatan ${opts?.eventTitle || 'Rapat Sekolah'} yang insya Allah akan dilaksanakan pada:\n\nTanggal : ${formatTanggalIndo(opts?.eventDate || tgl)}\nWaktu : Pukul 09.00 WITA s.d. selesai\nTempat : Ruang Kelas / Aula ${db.profile.namaSekolah}\n\nMengingat pentingnya agenda tersebut, dimohon kehadiran Bapak/Ibu tepat pada waktunya.`,
        status: 'Terkirim',
      });
      return;
    }

    setMarkMutasi(false);
    setForm({
      jenis: 'Surat Masuk',
      kategori: 'Surat Dinas Umum',
      nomorSurat: '',
      tanggal: tgl,
      perihal: '',
      tujuanAtauPengirim: '',
      isiSurat: '',
      status: 'Arsip',
    });
  }

  useEffect(() => {
    if (prefill?.letterTemplate) {
      applyTemplate(prefill.letterTemplate, prefill);
      setIsComposerOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const filtered = db.letters.filter(
    (l) => filterJenis === 'Semua' || l.jenis === filterJenis
  );
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';

  async function handleSaveLetter(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onCreateLetter({
        letter: form,
        markStudentMutasi: form.kategori === 'Surat Mutasi Siswa' && markMutasi,
      });
      setIsComposerOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="no-print bg-white border border-teal-200/80 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-teal-50/80 border border-teal-100 rounded-lg self-start">
          {(['Semua', 'Surat Keluar', 'Surat Masuk'] as const).map((j) => (
            <button
              key={j}
              onClick={() => setFilterJenis(j)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                filterJenis === j ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {j}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              applyTemplate('aktif');
              setIsComposerOpen(true);
            }}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            + Surat Aktif Siswa
          </button>
          <button
            onClick={() => {
              applyTemplate('tugas');
              setIsComposerOpen(true);
            }}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            + Surat Tugas PTK
          </button>
          <button
            onClick={() => {
              applyTemplate('umum');
              setIsComposerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Catat / Buat Surat
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Letter List */}
        <div className="no-print xl:col-span-5 bg-white border border-teal-200/70 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-teal-200/80 bg-teal-50/70 text-xs font-semibold text-teal-950">
            Agenda Persuratan ({filtered.length})
          </div>
          <div className="divide-y divide-slate-100">
            {filtered.map((l) => (
              <div
                key={l.id}
                onClick={() => setPreviewLetter(l)}
                className={`p-4 cursor-pointer transition-colors ${
                  previewLetter?.id === l.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {l.jenis} · {l.kategori}
                  </span>
                  <span className="font-mono tabular-nums">{formatTanggalIndo(l.tanggal)}</span>
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{l.perihal}</div>
                <div className="flex items-center justify-between mt-2 text-xs">
                  <span className="font-mono text-slate-500">{l.nomorSurat}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-teal-700 font-medium inline-flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" /> Lihat
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`Hapus arsip surat ${l.nomorSurat}?`)) {
                          void onDeleteLetter(l.id);
                          if (previewLetter?.id === l.id) setPreviewLetter(null);
                        }
                      }}
                      className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Printable Official Letter Preview */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-8 print-sheet">
          {previewLetter ? (
            <div>
              <div className="no-print flex items-center justify-between pb-3 mb-4 border-b border-slate-200">
                <span className="text-xs font-semibold text-slate-500">
                  Pratinjau Dokumen Resmi ({previewLetter.jenis})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void exportLetterToWord(previewLetter, db)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Cetak Surat
                  </button>
                </div>
              </div>

              <KopSurat profile={db.profile} />

              <div className="text-center mb-6">
                <div className="text-sm font-bold uppercase underline text-slate-950">
                  {previewLetter.kategori}
                </div>
                <div className="text-xs font-mono text-slate-800 mt-0.5">
                  Nomor: {previewLetter.nomorSurat}
                </div>
              </div>

              <div className="text-xs space-y-1 mb-5 text-slate-800">
                <div>
                  <span className="font-semibold">Perihal:</span> {previewLetter.perihal}
                </div>
                <div>
                  <span className="font-semibold">
                    {previewLetter.jenis === 'Surat Masuk' ? 'Pengirim' : 'Kepada Yth.'}:
                  </span>{' '}
                  {previewLetter.tujuanAtauPengirim}
                </div>
              </div>

              <div className="text-xs leading-relaxed text-slate-900 whitespace-pre-line min-h-[180px]">
                {previewLetter.isiSurat}
              </div>

              <div className="flex justify-end mt-10 text-xs text-center">
                <div className="w-64">
                  <div>
                    {db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, {formatTanggalIndo(previewLetter.tanggal)}
                  </div>
                  <div>Kepala {db.profile.namaSekolah}</div>
                  <QrTteSignatureMark
                    profile={db.profile}
                    payload={{
                      jenisDokumen: previewLetter.kategori,
                      nomorAtauId: previewLetter.nomorSurat || previewLetter.id,
                      penandaTangan: kepsekNama,
                      nip: kepsekNip,
                      tanggal: previewLetter.tanggal,
                      extra: previewLetter.perihal,
                    }}
                  />
                  <div className="font-bold underline">{kepsekNama}</div>
                  {kepsekNip && <div className="font-mono text-[11px]">NIP. {kepsekNip}</div>}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-16 text-center text-sm text-slate-500">
              Pilih surat di sebelah kiri atau buat surat baru.
            </div>
          )}
        </div>
      </div>

      {/* Composer Modal */}
      {isComposerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveLetter}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">
                Buat / Arsipkan Surat Resmi
              </h3>
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="text-slate-500 py-1 mr-1">Template Otomatis:</span>
              {(
                [
                  { id: 'aktif', label: 'Ket. Aktif Siswa' },
                  { id: 'mutasi', label: 'Mutasi Siswa' },
                  { id: 'tugas', label: 'Surat Tugas PTK' },
                  { id: 'sarpras', label: 'Berita Acara Sarpras' },
                  { id: 'undangan', label: 'Undangan Rapat' },
                  { id: 'umum', label: 'Surat Masuk/Umum' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyTemplate(t.id)}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 rounded-md font-medium cursor-pointer"
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jenis Surat</label>
                <select
                  value={form.jenis}
                  onChange={(e) =>
                    setForm({ ...form, jenis: e.target.value as SchoolLetter['jenis'] })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Surat Keluar">Surat Keluar</option>
                  <option value="Surat Masuk">Surat Masuk</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nomor Surat</label>
                <input
                  required
                  value={form.nomorSurat}
                  onChange={(e) => setForm({ ...form, nomorSurat: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>

              {(form.kategori === 'Surat Keterangan Aktif' ||
                form.kategori === 'Surat Mutasi Siswa') && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Pilih Siswa (Otomatis Mengisi Biodata)
                  </label>
                  <select
                    value={form.studentId || ''}
                    onChange={(e) =>
                      applyTemplate(
                        form.kategori === 'Surat Mutasi Siswa' ? 'mutasi' : 'aktif',
                        { studentId: e.target.value }
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {db.students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nama} — Kelas {s.kelas} (NISN {s.nisn})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {form.kategori === 'Surat Tugas PTK' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Pilih PTK (Otomatis Mengisi NIP & Jabatan)
                  </label>
                  <select
                    value={form.ptkId || ''}
                    onChange={(e) => applyTemplate('tugas', { ptkId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {db.ptk.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama} ({p.jabatan})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Surat</label>
                <input
                  type="date"
                  required
                  value={form.tanggal}
                  onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tujuan / Pengirim
                </label>
                <input
                  required
                  value={form.tujuanAtauPengirim}
                  onChange={(e) => setForm({ ...form, tujuanAtauPengirim: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Perihal</label>
                <input
                  required
                  value={form.perihal}
                  onChange={(e) => setForm({ ...form, perihal: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Isi Surat Resmi</label>
                <textarea
                  required
                  rows={6}
                  value={form.isiSurat}
                  onChange={(e) => setForm({ ...form, isiSurat: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs leading-relaxed"
                />
              </div>
            </div>

            {form.kategori === 'Surat Mutasi Siswa' && form.studentId && (
              <label className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs font-medium text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markMutasi}
                  onChange={(e) => setMarkMutasi(e.target.checked)}
                />
                Otomatis ubah status siswa di Buku Induk menjadi &ldquo;Mutasi Keluar&rdquo;
              </label>
            )}

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Terbitkan & Arsipkan Surat'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
