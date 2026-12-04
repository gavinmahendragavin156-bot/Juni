export type KelasLevel = '1' | '2' | '3' | '4' | '5' | '6';

export interface SchoolProfile {
  namaSekolah: string;
  npsn: string;
  nss: string;
  akreditasi: string;
  alamat: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  kodePos: string;
  email: string;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  kepalaSekolahNama: string;
  kepalaSekolahNip: string;
  bendaharaBosNama: string;
  bendaharaBosNip: string;
  operatorNama: string;
  operatorNip: string;
  tanggalRapor: string;
  kotaTandaTangan: string;
  logoKabupatenDataUrl?: string;
  logoSekolahDataUrl?: string;
  logoProfilDataUrl?: string;
  visiMisiMode?: 'otomatis_digitalisasi' | 'manual';
  visi?: string;
  misi?: string;
  kataSambutanMode?: 'otomatis' | 'manual';
  kataSambutan?: string;
  fotoGuruBersamaDataUrl?: string;
  pembuatNama?: string;
  pembuatNip?: string;
  stempelDataUrl?: string;
  tteQrEnabled?: boolean;
}

export interface Student {
  id: string;
  nis: string;
  nisn: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  alamat: string;
  namaOrtu: string;
  noHpOrtu: string;
  kelas: KelasLevel;
  status: 'Aktif' | 'Mutasi Keluar' | 'Lulus';
  tanggalMasuk: string;
}

export interface PTK {
  id: string;
  nip: string;
  nuptk: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  statusKepegawaian: 'PNS' | 'PPPK' | 'Honorer';
  jabatan:
    | 'Guru Kelas'
    | 'Guru PJOK'
    | 'Guru PAI'
    | 'Operator Sekolah'
    | 'Penjaga Sekolah';
  waliKelas: KelasLevel | '';
  pendidikan: string;
  noHp: string;
  status: 'Aktif' | 'Cuti' | 'Pensiun';
  fotoDataUrl?: string;
}

export interface Subject {
  id: string;
  kode: string;
  nama: string;
  singkatan: string;
  kkm: number;
  fase: string;
}

export interface ScheduleSlot {
  id: string;
  kelas: KelasLevel;
  hari: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
  jamKe: number;
  waktu: string;
  mapelId: string;
  ptkId: string;
  ruang: string;
}

export interface AttendanceRecord {
  id: string;
  tanggal: string;
  kelas: KelasLevel;
  studentId: string;
  status: 'H' | 'S' | 'I' | 'A';
  catatan: string;
}

export interface TeacherAttendanceRecord {
  id: string;
  tanggal: string;
  ptkId: string;
  status: 'H' | 'S' | 'I' | 'DL' | 'A';
  catatan: string;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  kelas: KelasLevel;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  mapelId: string;
  formatif: number;
  sumatifLingkup: number;
  pts: number;
  pas: number;
  deskripsi: string;
}

export interface DailyGradeRecord {
  id: string;
  studentId: string;
  kelas: KelasLevel;
  mapelId: string;
  tanggal: string;
  bulan: number;
  tahun: number;
  nilai: number;
  jenis: 'Tugas' | 'UH' | 'Praktik' | 'Keaktifan';
  catatan: string;
}

export interface StudentRaporNote {
  id: string;
  studentId: string;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  catatanWali: string;
  ekskulNama: string;
  ekskulPredikat: 'Sangat Baik' | 'Baik' | 'Cukup';
  keputusanNaik: string;
}

export type BosPajakJenis = 'Tidak Ada' | 'PPN 11%' | 'PPh 21' | 'PPh 22' | 'PPh 23';

export interface RkasPendapatanInfo {
  tahunAnggaran: string;
  uraian: string;
  volume: number;
  satuanHarga: number;
  jumlahTotal: number;
  tahap1: number;
  tahap2: number;
}

export interface RkasItem {
  id: string;
  tahunAnggaran: string;
  sumberDanaBos: 'BOSP Reguler' | 'BOSP Kinerja' | 'Silpa BOS';
  komponen: string;
  standarSnp?: string;
  kelompokBelanja?: string;
  subKegiatan?: string;
  kodeKegiatanArkas: string;
  kodeRekeningArkas: string;
  uraian: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  jumlahAnggaran: number;
  paguSebelumPerubahan?: number;
  berkurang?: number;
  bertambah?: number;
  paguTahap1?: number;
  paguTahap2?: number;
  urutan?: number;
  bulanRencana?: number;
}

export interface BosMonthlyClosure {
  id: string;
  tahun: number;
  bulan: number;
  tanggalPenutupan: string;
  saldoAwal: number;
  totalPenerimaan: number;
  totalPengeluaran: number;
  saldoAkhirBuku: number;
  saldoBankFisik: number;
  saldoTunaiBrankas: number;
  catatanPemeriksaan: string;
  locked: boolean;
}

export interface BosReceiptLineItem {
  nama: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  subtotal: number;
}

export interface BosTransaction {
  id: string;
  tanggal: string;
  tanggalKwitansi?: string;
  noBukti: string;
  jenis: 'Penerimaan' | 'Pengeluaran' | 'Mutasi Kas';
  akunKas?: 'Bank' | 'Tunai';
  mutasiArah?: 'Bank ke Tunai' | 'Tunai ke Bank';
  komponen: string;
  uraian: string;
  nominal: number;
  ptkNama: string;
  linkedAssetId?: string;
  semester: 'Ganjil' | 'Genap';
  sumberDanaBos?: string;
  tahunAnggaran?: string;
  kodeProgramKegiatan?: string;
  namaProgramKegiatan?: string;
  kodeSubKomponen?: string;
  namaSubKomponen?: string;
  kodeKegiatanArkas?: string;
  kodeRekeningArkas?: string;
  namaRekeningObjek?: string;
  sudahTerimaDari?: string;
  rincianKwitansi?: BosReceiptLineItem[];
  volume?: number;
  satuan?: string;
  hargaSatuan?: number;
  rkasItemId?: string;
  pajakJenis?: BosPajakJenis;
  pajakNominal?: number;
  pajakStatus?: 'Belum Disetor' | 'Sudah Disetor';
  ntpn?: string;
  tanggalSetorPajak?: string;
  namaTokoAtauPenerima?: string;
  lampiranNotaDataUrl?: string;
  lampiranNama?: string;
}

export interface BosBudgetPlan {
  id: string;
  komponen: string;
  paguAnggaran: number;
  tahunAnggaran: string;
  kodeKegiatanArkas?: string;
  kodeRekeningArkas?: string;
}

export interface InventoryItem {
  id: string;
  kodeBarang: string;
  namaBarang: string;
  kategori:
    | 'Meubelair'
    | 'Elektronik & TIK'
    | 'Buku Perpustakaan'
    | 'Alat Peraga & Olahraga'
    | 'Sarana Ruangan';
  ruangan: string;
  jumlah: number;
  kondisi: 'Baik' | 'Rusak Ringan' | 'Rusak Berat';
  sumberDana: 'BOS' | 'DAK' | 'Hibah' | 'APBD';
  tahunPerolehan: string;
  nilaiSatuan: number;
  penanggungJawabNama: string;
  linkedBosId?: string;
}

export interface SchoolLetter {
  id: string;
  jenis: 'Surat Keluar' | 'Surat Masuk';
  kategori:
    | 'Surat Keterangan Aktif'
    | 'Surat Mutasi Siswa'
    | 'Surat Tugas PTK'
    | 'Undangan Rapat'
    | 'Berita Acara Sarpras'
    | 'Surat Dinas Umum';
  nomorSurat: string;
  tanggal: string;
  perihal: string;
  tujuanAtauPengirim: string;
  isiSurat: string;
  studentId?: string;
  ptkId?: string;
  assetId?: string;
  status: 'Arsip' | 'Terkirim' | 'Ditindaklanjuti';
}

export interface AcademicEvent {
  id: string;
  tanggal: string;
  tanggalSelesai: string;
  judul: string;
  kategori: 'Akademik' | 'Rapat' | 'Kegiatan Siswa' | 'Libur' | 'Keuangan/BOS';
  deskripsi: string;
  ptkPenanggungJawabNama?: string;
}

export interface SchoolDatabase {
  profile: SchoolProfile;
  students: Student[];
  ptk: PTK[];
  subjects: Subject[];
  schedules: ScheduleSlot[];
  attendance: AttendanceRecord[];
  teacherAttendance: TeacherAttendanceRecord[];
  grades: GradeRecord[];
  dailyGrades: DailyGradeRecord[];
  raporNotes: StudentRaporNote[];
  bosTransactions: BosTransaction[];
  bosBudgets: BosBudgetPlan[];
  rkasItems?: RkasItem[];
  rkasPendapatan?: RkasPendapatanInfo;
  bosMonthlyClosures?: BosMonthlyClosure[];
  inventory: InventoryItem[];
  letters: SchoolLetter[];
  events: AcademicEvent[];
  lastUpdated: string;
}

export interface ChangeLogEntry {
  id: string;
  timestamp: string;
  modul: string;
  aksi: 'Tambah' | 'Ubah' | 'Hapus' | 'Simpan Massal' | 'Pulihkan' | 'Inisialisasi';
  ringkasan: string;
  snapshot?: string;
}

export interface RecoveryBundle {
  appVersion: string;
  exportedAt: string;
  database: SchoolDatabase;
  changeLog: ChangeLogEntry[];
}

export type ModuleKey =
  | 'dashboard'
  | 'siswa'
  | 'ptk'
  | 'jadwal'
  | 'absensi'
  | 'nilai'
  | 'bos'
  | 'inventaris'
  | 'surat'
  | 'kalender'
  | 'impor'
  | 'riwayat'
  | 'pengaturan';
