import type { SchoolDatabase, SchoolProfile } from '../types/school';

const CREATOR_COPYRIGHT_KEY = 'sdn_saladang_creator_copyright_v1';

export function loadCreatorCopyright(): { nama: string; nip: string } {
  if (typeof window === 'undefined') return { nama: '', nip: '' };
  try {
    const raw = window.localStorage.getItem(CREATOR_COPYRIGHT_KEY);
    if (!raw) return { nama: '', nip: '' };
    const parsed = JSON.parse(raw) as { nama?: string; nip?: string };
    return {
      nama: String(parsed?.nama || '').trim(),
      nip: String(parsed?.nip || '').trim(),
    };
  } catch {
    return { nama: '', nip: '' };
  }
}

export function saveCreatorCopyright(nama: string, nip: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CREATOR_COPYRIGHT_KEY,
      JSON.stringify({ nama: nama.trim(), nip: nip.trim() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveCreatorTtd(profile: SchoolProfile): { nama: string; nip: string } {
  const saved = loadCreatorCopyright();
  const nama =
    profile.pembuatNama?.trim() ||
    saved.nama ||
    profile.operatorNama?.trim() ||
    profile.kepalaSekolahNama?.trim() ||
    '....................';
  const nip =
    profile.pembuatNip?.trim() ||
    saved.nip ||
    profile.operatorNip?.trim() ||
    profile.kepalaSekolahNip?.trim() ||
    '....................';
  return { nama, nip };
}

export function generateDigitalVisiMisi(namaSekolah = 'SD Negeri Saladang'): {
  visi: string;
  misi: string;
} {
  const nama = namaSekolah.trim() || 'SD Negeri Saladang';
  return {
    visi: `Terwujudnya peserta didik ${nama} yang berakhlak mulia, unggul dalam prestasi, literat digital, adaptif terhadap transformasi teknologi, serta berbudaya lingkungan berlandaskan Profil Pelajar Pancasila.`,
    misi: [
      `1. Menyelenggarakan pembelajaran aktif, kreatif, dan menyenangkan berbasis teknologi informasi serta media pembelajaran digital interaktif di ${nama}.`,
      '2. Meningkatkan literasi membaca, numerasi, dan kecakapan digital bagi peserta didik serta pendidik secara berkelanjutan.',
      '3. Mewujudkan tata kelola administrasi sekolah, keuangan BOS, sarpras, dan penilaian E-Rapor berbasis sistem digital yang transparan dan akuntabel.',
      '4. Menanamkan nilai keimanan, ketakwaan, karakter disiplin, gotong royong, dan kepedulian terhadap kelestarian lingkungan sekolah.',
      '5. Mengembangkan bakat, minat, dan kemandirian peserta didik melalui kegiatan kokurikuler serta ekstrakurikuler yang terintegrasi.',
    ].join('\n'),
  };
}

export function generateDefaultKataSambutan(params?: {
  namaSekolah?: string;
  kepalaSekolahNama?: string;
  kabupaten?: string;
  tahunPelajaran?: string;
}): string {
  const sekolah = params?.namaSekolah?.trim() || 'SD Negeri Saladang';
  const kepsek = params?.kepalaSekolahNama?.trim();
  const kab = params?.kabupaten?.trim();
  const ta = params?.tahunPelajaran?.trim() || '';

  return [
    "Assalamu'alaikum Warahmatullahi Wabarakatuh, Salam Sejahtera untuk kita semua.",
    `Puji syukur ke hadirat Tuhan Yang Maha Esa atas rahmat dan karunia-Nya sehingga keluarga besar ${sekolah}${kab ? ` Kabupaten ${kab}` : ''} terus berkomitmen menghadirkan layanan pendidikan dasar yang bermutu, berkarakter, dan adaptif terhadap perkembangan teknologi digital.`,
    `Melalui portal administrasi terpadu ${sekolah}${ta ? ` Tahun Pelajaran ${ta}` : ''}, kami berupaya mewujudkan tata kelola sekolah yang tertib, transparan, serta memperkuat sinergi antara pendidik, peserta didik, orang tua, dan masyarakat demi mencetak generasi penerus yang berakhlak mulia, cerdas, dan kreatif.`,
    kepsek
      ? `Mari bersama-sama memajukan ${sekolah} dengan semangat kebersamaan dan keteladanan.`
      : `Mari bersama-sama memajukan ${sekolah} dengan semangat kebersamaan, keteladanan, dan pelayanan terbaik bagi peserta didik.`,
  ].join('\n\n');
}

export function createEmptyDatabase(): SchoolDatabase {
  const now = new Date();
  const year = now.getFullYear();
  const today = `${year}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const defaultVisiMisi = generateDigitalVisiMisi('SD Negeri Saladang');
  const defaultSambutan = generateDefaultKataSambutan({
    namaSekolah: 'SD Negeri Saladang',
    tahunPelajaran: `${year}/${year + 1}`,
  });

  const savedCreator = loadCreatorCopyright();
  return {
    profile: {
      namaSekolah: 'SD Negeri Saladang',
      npsn: '',
      nss: '',
      akreditasi: '-',
      alamat: '',
      desa: '',
      kecamatan: '',
      kabupaten: '',
      provinsi: '',
      kodePos: '',
      email: '',
      tahunPelajaran: `${year}/${year + 1}`,
      semester: 'Ganjil',
      kepalaSekolahNama: '',
      kepalaSekolahNip: '',
      bendaharaBosNama: '',
      bendaharaBosNip: '',
      operatorNama: '',
      operatorNip: '',
      tanggalRapor: today,
      kotaTandaTangan: '',
      logoKabupatenDataUrl: '',
      logoSekolahDataUrl: '',
      logoProfilDataUrl: '',
      visiMisiMode: 'otomatis_digitalisasi',
      visi: defaultVisiMisi.visi,
      misi: defaultVisiMisi.misi,
      kataSambutanMode: 'otomatis',
      kataSambutan: defaultSambutan,
      fotoGuruBersamaDataUrl: '',
      pembuatNama: savedCreator.nama,
      pembuatNip: savedCreator.nip,
      stempelDataUrl: '',
      tteQrEnabled: true,
    },
    students: [],
    ptk: [],
    subjects: [
      { id: 'mapel-1', kode: 'PAI', nama: 'Pendidikan Agama & Budi Pekerti', singkatan: 'PA-BP', kkm: 75, fase: 'Semua' },
      { id: 'mapel-2', kode: 'PPKN', nama: 'Pendidikan Pancasila', singkatan: 'Pancasila', kkm: 75, fase: 'Semua' },
      { id: 'mapel-3', kode: 'BIND', nama: 'Bahasa Indonesia', singkatan: 'B. Indo', kkm: 75, fase: 'Semua' },
      { id: 'mapel-4', kode: 'MTK', nama: 'Matematika', singkatan: 'MTK', kkm: 72, fase: 'Semua' },
      { id: 'mapel-5', kode: 'IPAS', nama: 'Ilmu Pengetahuan Alam & Sosial', singkatan: 'IPAS', kkm: 75, fase: 'Fase B & C (3-6)' },
      { id: 'mapel-6', kode: 'PJOK', nama: 'Pendidikan Jasmani, Olahraga & Kesehatan', singkatan: 'PJOK', kkm: 78, fase: 'Semua' },
      { id: 'mapel-7', kode: 'SBDP', nama: 'Seni Budaya & Prakarya', singkatan: 'Seni', kkm: 75, fase: 'Semua' },
      { id: 'mapel-8', kode: 'BING', nama: 'Bahasa Inggris', singkatan: 'B. Ing', kkm: 72, fase: 'Fase B & C (3-6)' },
    ],
    schedules: [],
    attendance: [],
    teacherAttendance: [],
    grades: [],
    dailyGrades: [],
    raporNotes: [],
    bosTransactions: [],
    bosBudgets: [
      { id: 'rkas-1', komponen: 'Pengembangan Perpustakaan', paguAnggaran: 0, tahunAnggaran: String(year) },
      { id: 'rkas-2', komponen: 'Kegiatan Pembelajaran & Ekskul', paguAnggaran: 0, tahunAnggaran: String(year) },
      { id: 'rkas-3', komponen: 'Pemeliharaan Sarpras', paguAnggaran: 0, tahunAnggaran: String(year) },
      { id: 'rkas-4', komponen: 'Langganan Daya & Jasa', paguAnggaran: 0, tahunAnggaran: String(year) },
      { id: 'rkas-5', komponen: 'Honorarium Guru/Tendik', paguAnggaran: 0, tahunAnggaran: String(year) },
      { id: 'rkas-6', komponen: 'Administrasi Sekolah', paguAnggaran: 0, tahunAnggaran: String(year) },
    ],
    rkasItems: [],
    bosMonthlyClosures: [],
    inventory: [],
    letters: [],
    events: [],
    lastUpdated: now.toISOString(),
  };
}

export function normalizeSchoolDatabase(rawDb: Partial<SchoolDatabase>): SchoolDatabase {
  const base = createEmptyDatabase();
  const savedCreator = loadCreatorCopyright();
  const mergedProfile = {
    ...base.profile,
    ...(rawDb.profile || {}),
  };
  if (!mergedProfile.pembuatNama && savedCreator.nama) {
    mergedProfile.pembuatNama = savedCreator.nama;
  }
  if (!mergedProfile.pembuatNip && savedCreator.nip) {
    mergedProfile.pembuatNip = savedCreator.nip;
  }
  return {
    ...base,
    ...rawDb,
    profile: mergedProfile,
    students: Array.isArray(rawDb.students) ? rawDb.students : base.students,
    ptk: Array.isArray(rawDb.ptk) ? rawDb.ptk : base.ptk,
    subjects:
      Array.isArray(rawDb.subjects) && rawDb.subjects.length > 0 ? rawDb.subjects : base.subjects,
    schedules: Array.isArray(rawDb.schedules) ? rawDb.schedules : base.schedules,
    attendance: Array.isArray(rawDb.attendance) ? rawDb.attendance : base.attendance,
    teacherAttendance: Array.isArray(rawDb.teacherAttendance)
      ? rawDb.teacherAttendance
      : base.teacherAttendance,
    grades: Array.isArray(rawDb.grades) ? rawDb.grades : base.grades,
    dailyGrades: Array.isArray(rawDb.dailyGrades) ? rawDb.dailyGrades : base.dailyGrades,
    raporNotes: Array.isArray(rawDb.raporNotes) ? rawDb.raporNotes : base.raporNotes,
    bosTransactions: Array.isArray(rawDb.bosTransactions)
      ? rawDb.bosTransactions
      : base.bosTransactions,
    bosBudgets:
      Array.isArray(rawDb.bosBudgets) && rawDb.bosBudgets.length > 0
        ? rawDb.bosBudgets
        : base.bosBudgets,
    rkasItems: Array.isArray(rawDb.rkasItems) ? rawDb.rkasItems : [],
    rkasPendapatan: rawDb.rkasPendapatan,
    bosMonthlyClosures: Array.isArray(rawDb.bosMonthlyClosures)
      ? rawDb.bosMonthlyClosures
      : [],
    inventory: Array.isArray(rawDb.inventory) ? rawDb.inventory : base.inventory,
    letters: Array.isArray(rawDb.letters) ? rawDb.letters : base.letters,
    events: Array.isArray(rawDb.events) ? rawDb.events : base.events,
    lastUpdated: rawDb.lastUpdated || base.lastUpdated,
  };
}

