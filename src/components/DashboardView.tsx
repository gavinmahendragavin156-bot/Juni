import { useState } from 'react';
import { Camera, Check, ImagePlus, RotateCcw } from 'lucide-react';
import type { KelasLevel, ModuleKey, SchoolDatabase, SchoolProfile } from '../types/school';
import { fileToNormalizedImageDataUrl } from '../lib/formatters';
import {
  generateDefaultKataSambutan,
  generateDigitalVisiMisi,
} from '../lib/emptyTemplate';
import { KabupatenCrest, ProfilBadge, SchoolCrest } from './SchoolCrest';

interface DashboardViewProps {
  db: SchoolDatabase;
  onNavigate?: (mod: ModuleKey, context?: { kelas?: KelasLevel; studentId?: string }) => void;
  onUpdateProfile?: (patch: Partial<SchoolProfile>) => Promise<void>;
  onUpdatePtkPhoto?: (ptkId: string, fotoDataUrl: string) => Promise<void>;
}

export function DashboardView({
  db,
  onUpdateProfile,
  onUpdatePtkPhoto,
}: DashboardViewProps) {
  const [photoNotice, setPhotoNotice] = useState('');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const activePtk = db.ptk.filter((p) => p.status === 'Aktif');

  const alamatRingkas = [
    db.profile.alamat,
    db.profile.desa ? `Desa ${db.profile.desa}` : '',
    db.profile.kecamatan ? `Kec. ${db.profile.kecamatan}` : '',
    db.profile.kabupaten ? `Kab. ${db.profile.kabupaten}` : '',
    db.profile.provinsi,
  ]
    .filter(Boolean)
    .join(', ');

  const defaultVisiMisi = generateDigitalVisiMisi(db.profile.namaSekolah);
  const visiText = db.profile.visi?.trim() || defaultVisiMisi.visi;
  const misiLines = (db.profile.misi?.trim() || defaultVisiMisi.misi)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const sambutanText =
    db.profile.kataSambutanMode === 'manual' && db.profile.kataSambutan?.trim()
      ? db.profile.kataSambutan.trim()
      : generateDefaultKataSambutan({
          namaSekolah: db.profile.namaSekolah,
          kepalaSekolahNama: db.profile.kepalaSekolahNama,
          kabupaten: db.profile.kabupaten,
          tahunPelajaran: db.profile.tahunPelajaran,
        });

  const sambutanParagraphs = sambutanText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const kepsekNama = db.profile.kepalaSekolahNama.trim();
  const groupPhotoSrc =
    db.profile.fotoGuruBersamaDataUrl?.trim() ||
    '/src/assets/images/guru_sdn_saladang_1796278596401.jpg';

  function showNotice(msg: string) {
    setPhotoNotice(msg);
    setTimeout(() => setPhotoNotice(''), 4000);
  }

  async function handlePickGroupTeacherPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateProfile) return;
    setUploadingKey('group');
    try {
      const dataUrl = await fileToNormalizedImageDataUrl(file, 1200, 'image/jpeg');
      await onUpdateProfile({ fotoGuruBersamaDataUrl: dataUrl });
      showNotice('Foto Dewan Guru berhasil diambil dari File Manager dan disimpan.');
    } catch {
      showNotice('Gagal memuat foto. Gunakan file gambar JPG, PNG, atau WEBP.');
    } finally {
      setUploadingKey(null);
    }
  }

  async function handlePickIndividualTeacherPhoto(
    ptkId: string,
    ptkNama: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdatePtkPhoto) return;
    setUploadingKey(ptkId);
    try {
      const dataUrl = await fileToNormalizedImageDataUrl(file, 320, 'image/jpeg');
      await onUpdatePtkPhoto(ptkId, dataUrl);
      showNotice(`Foto ${ptkNama} berhasil diambil dari File Manager dan disimpan.`);
    } catch {
      showNotice('Gagal memuat foto guru. Gunakan file gambar JPG, PNG, atau WEBP.');
    } finally {
      setUploadingKey(null);
    }
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* 1. Bingkai Gambar Sekolah + Kata Sambutan Otomatis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Bingkai Gambar Sekolah */}
        <div className="lg:col-span-7 bg-gradient-to-br from-teal-900 via-teal-800 to-emerald-900 p-2.5 rounded-2xl shadow-sm flex flex-col">
          <div className="bg-amber-100/90 p-1.5 rounded-xl border border-amber-300/80 flex-1 flex flex-col">
            <div className="bg-white rounded-lg overflow-hidden border border-slate-200 flex-1 flex flex-col">
              <div className="relative flex-1 min-h-[260px] sm:min-h-[320px] bg-teal-950">
                <img
                  src="/src/assets/images/sd_negeri_saladang_campus_1796275876965.jpg"
                  alt={`Gambar ${db.profile.namaSekolah}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/20 flex flex-col justify-between p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 bg-white/92 backdrop-blur-sm px-2.5 py-1.5 rounded-lg border border-amber-200 shadow-sm">
                      <KabupatenCrest src={db.profile.logoKabupatenDataUrl} className="w-7 h-7" />
                      <SchoolCrest src={db.profile.logoSekolahDataUrl} className="w-7 h-7" />
                      <ProfilBadge src={db.profile.logoProfilDataUrl} className="w-7 h-7" />
                    </div>
                    {db.profile.akreditasi && db.profile.akreditasi !== '-' && (
                      <span className="bg-amber-500/95 text-slate-950 text-[11px] font-bold px-2.5 py-1 rounded-md shadow-sm">
                        Akreditasi {db.profile.akreditasi}
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight font-display drop-shadow">
                      {db.profile.namaSekolah}
                    </h2>
                    <p className="text-xs text-teal-100 mt-0.5 drop-shadow">
                      {alamatRingkas ||
                        (db.profile.npsn
                          ? `NPSN ${db.profile.npsn} · Tahun Pelajaran ${db.profile.tahunPelajaran}`
                          : `Tahun Pelajaran ${db.profile.tahunPelajaran} · Semester ${db.profile.semester}`)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bingkai Kata Sambutan Kepala Sekolah (Otomatis) */}
        <div className="lg:col-span-5 bg-gradient-to-br from-amber-800 via-amber-700 to-teal-900 p-2 rounded-2xl shadow-sm flex flex-col">
          <div className="bg-gradient-to-b from-amber-50 via-white to-teal-50/40 border border-amber-200 rounded-xl p-6 flex-1 flex flex-col justify-between relative">
            <div className="space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-amber-200/80">
                <div className="p-0.5 rounded-full border-2 border-amber-400/70 bg-white shrink-0">
                  <ProfilBadge src={db.profile.logoProfilDataUrl} className="w-11 h-11" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold tracking-wider uppercase text-amber-800">
                    Kata Sambutan
                  </div>
                  <h3 className="text-base font-bold text-slate-900 font-display">
                    Kepala {db.profile.namaSekolah}
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5 text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                {sambutanParagraphs.map((para, idx) => (
                  <p key={idx} className={idx === 0 ? 'font-semibold text-teal-900 italic' : ''}>
                    {para}
                  </p>
                ))}
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-amber-200/70 text-right">
              <div className="text-xs font-bold text-slate-900">
                {kepsekNama || 'Kepala Sekolah'}
              </div>
              <div className="text-[11px] text-slate-500">
                Kepala {db.profile.namaSekolah}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Bingkai Visi & Misi Sekolah */}
      <div className="bg-gradient-to-br from-teal-950 via-teal-900 to-emerald-950 p-3 rounded-2xl shadow-sm">
        <div className="bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 p-1 rounded-xl">
          <div className="relative bg-gradient-to-b from-amber-50/70 via-white to-teal-50/40 rounded-lg px-6 py-7 sm:px-10 sm:py-8 border border-amber-400/60">
            {/* Ornamental Frame Corners */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-amber-600/70 rounded-tl-sm"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-amber-600/70 rounded-tr-sm"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-amber-600/70 rounded-bl-sm"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-amber-600/70 rounded-br-sm"
            />

            <div className="text-center max-w-3xl mx-auto space-y-2 pb-5 border-b border-amber-200/80">
              <div className="text-[11px] font-bold tracking-[0.2em] uppercase text-amber-800">
                Visi &amp; Misi Sekolah
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-teal-950 font-display">
                {db.profile.namaSekolah}
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-start">
              <div className="lg:col-span-5 bg-white/90 border-2 border-teal-800/20 rounded-xl p-5 shadow-xs">
                <div className="text-xs font-bold tracking-wider uppercase text-teal-800 pb-2 mb-2.5 border-b border-teal-100">
                  Visi
                </div>
                <p className="text-sm sm:text-base font-medium text-slate-900 leading-relaxed">
                  “{visiText}”
                </p>
              </div>

              <div className="lg:col-span-7 bg-white/90 border-2 border-amber-700/20 rounded-xl p-5 shadow-xs">
                <div className="text-xs font-bold tracking-wider uppercase text-amber-800 pb-2 mb-2.5 border-b border-amber-100">
                  Misi
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-800 leading-relaxed">
                  {misiLines.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Bingkai Galeri Foto Guru */}
      <div className="bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-900 p-2.5 rounded-2xl shadow-sm">
        <div className="bg-amber-100/90 p-1.5 rounded-xl border border-amber-300/70">
          <div className="bg-white rounded-lg p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <div className="text-[11px] font-bold tracking-wider uppercase text-indigo-700">
                  Pendidik &amp; Tenaga Kependidikan
                </div>
                <h3 className="text-lg font-bold text-slate-900 font-display">
                  Foto Dewan Guru {db.profile.namaSekolah}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activePtk.length > 0 && (
                  <span className="text-xs font-semibold text-slate-600 tabular-nums mr-1">
                    {activePtk.length} Guru &amp; PTK
                  </span>
                )}
                {onUpdateProfile && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 cursor-pointer whitespace-nowrap">
                    <ImagePlus className="w-3.5 h-3.5" />
                    {uploadingKey === 'group' ? 'Memuat...' : 'Ambil Foto Guru (File Manager)'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handlePickGroupTeacherPhoto(e)}
                      className="hidden"
                    />
                  </label>
                )}
                {onUpdateProfile && db.profile.fotoGuruBersamaDataUrl && (
                  <button
                    type="button"
                    onClick={() => void onUpdateProfile({ fotoGuruBersamaDataUrl: '' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" /> Bawaan
                  </button>
                )}
              </div>
            </div>

            {photoNotice && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-3.5 py-2 rounded-lg flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{photoNotice}</span>
              </div>
            )}

            {/* Framed Group Photo */}
            <div className="p-2 bg-slate-100 border-2 border-slate-200 rounded-xl">
              <div className="relative rounded-lg overflow-hidden aspect-[16/8] sm:aspect-[21/9] bg-slate-900">
                <img
                  src={groupPhotoSrc}
                  alt={`Foto Dewan Guru ${db.profile.namaSekolah}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 to-transparent px-4 py-3">
                  <p className="text-xs sm:text-sm font-semibold text-white">
                    Keluarga Besar Dewan Guru &amp; Staf {db.profile.namaSekolah}
                  </p>
                </div>
              </div>
            </div>

            {/* Individual Teacher Framed Portraits when PTK data exists */}
            {activePtk.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 pt-1">
                {activePtk.map((ptk) => {
                  const initials = ptk.nama
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || '')
                    .join('');
                  return (
                    <div
                      key={ptk.id}
                      className="p-1.5 bg-gradient-to-b from-amber-100/70 to-slate-100 border border-amber-300/70 rounded-xl text-center"
                    >
                      <div className="bg-white rounded-lg overflow-hidden border border-slate-200 flex flex-col h-full">
                        <div className="relative aspect-[4/4] bg-indigo-50 flex items-center justify-center overflow-hidden">
                          {ptk.fotoDataUrl ? (
                            <img
                              src={ptk.fotoDataUrl}
                              alt={ptk.nama}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xl font-bold text-indigo-800 font-display">
                              {initials || 'PTK'}
                            </span>
                          )}
                        </div>
                        <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-slate-900 truncate" title={ptk.nama}>
                              {ptk.nama}
                            </div>
                            <div className="text-[11px] text-indigo-700 font-medium truncate mt-0.5">
                              {ptk.waliKelas ? `Wali Kelas ${ptk.waliKelas}` : ptk.jabatan}
                            </div>
                          </div>
                          {onUpdatePtkPhoto && (
                            <label className="inline-flex items-center justify-center gap-1 w-full px-2 py-1 text-[11px] font-medium bg-indigo-50 text-indigo-800 border border-indigo-200/80 rounded-md hover:bg-indigo-100 cursor-pointer whitespace-nowrap">
                              <Camera className="w-3 h-3 shrink-0" />
                              {uploadingKey === ptk.id
                                ? 'Memuat...'
                                : ptk.fotoDataUrl
                                  ? 'Ganti Foto'
                                  : 'File Manager'}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) =>
                                  void handlePickIndividualTeacherPhoto(ptk.id, ptk.nama, e)
                                }
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
