import type { ChangeLogEntry, SchoolDatabase } from '../types/school';

export interface BuildStageNote {
  tahap: string;
  judul: string;
  status: 'Selesai';
  uraian: string;
  komponenTerkait: string;
}

export interface FeatureInventoryItem {
  no: number;
  modul: string;
  fiturUtama: string;
  keterhubunganSistem: string;
  status: 'Tersedia & Aktif';
}

export interface MissingFeatureItem {
  no: number;
  area: string;
  kekuranganSaatIni: string;
  dampak: string;
  saranPengembangan: 'Prioritas Tinggi' | 'Prioritas Menengah' | 'Opsional';
}

export const APP_IDENTITY_NOTES = {
  namaAplikasi: 'Sistem Administrasi Sekolah Terpadu — SD Negeri Saladang',
  arsitektur:
    'React 19, TypeScript, Vite, Tailwind CSS, Express Server, Penyimpanan Lokal Terisolasi (IndexedDB + localStorage), Generator Word (.docx), Generator PDF (.pdf), Ekspor Format Baku ARKAS (.xlsx), Generator QR Code Verifikasi TTE & Stempel Sekolah, Impor File Manager (.docx/.pdf/.xlsx/.csv), serta PWA Offline-Ready untuk Windows (Desktop/Laptop) & Android.',
  prinsipPrivasi:
    'Tautan aplikasi yang dibagikan ke pengguna lain selalu terbuka dalam keadaan kosong tanpa membawa data pribadi sekolah pengirim; setiap perubahan dicatat lokal beserta titik pemulihan (maksimal 60 snapshot + seluruh log teks permanen) dan arsip JSON.',
};

export const APP_BUILD_STAGES: BuildStageNote[] = [
  {
    tahap: 'Tahap 1',
    judul: 'Fondasi Arsitektur Data & Keterhubungan 13 Modul Sekolah',
    status: 'Selesai',
    uraian:
      'Merancang skema SchoolDatabase terpadu sehingga seluruh modul saling terhubung otomatis: Data Siswa terhubung ke Absensi, Nilai Harian, Leger, E-Rapor, dan Surat Mutasi; Data PTK terhubung ke Wali Kelas, Jadwal Mengajar, Surat Tugas, dan Penanggung Jawab Inventaris; Transaksi Pembelian Dana BOS otomatis membuat aset KIB Inventaris; Agenda Kalender terhubung ke Undangan Rapat.',
    komponenTerkait: 'Skema Data Terpadu, Navigasi Sidebar & Pencarian Global',
  },
  {
    tahap: 'Tahap 2',
    judul: 'Penghapusan Data Pejabat Dummy & Mode Berbagi Tanpa Kebocoran Data',
    status: 'Selesai',
    uraian:
      'Menghapus data bawaan Kepala Sekolah dan Bendahara BOS agar diisi mandiri oleh pengguna masing-masing sekolah. Mengubah penyimpanan ke IndexedDB + localStorage per perangkat sehingga saat link aplikasi dibagikan ke siapa saja, penerima selalu memulai dari workspace bersih dan mengisi datanya sendiri.',
    komponenTerkait: 'Template Kosong, Penyimpanan Lokal Terisolasi, Pengaturan Sekolah',
  },
  {
    tahap: 'Tahap 3',
    judul: 'Sistem Catatan Permanen, Titik Pemulihan (Snapshot) & Arsip Pemulihan',
    status: 'Selesai',
    uraian:
      'Membangun mesin pencatatan otomatis (recordMutation) untuk setiap aksi Tambah, Ubah, Hapus, Simpan Massal, dan Pulihkan. Menyimpan hingga 60 titik snapshot keadaan aplikasi untuk pemulihan sekali klik, ekspor/impor berkas pemulihan (.json), serta ekspor riwayat ke dokumen resmi.',
    komponenTerkait: 'Catatan & Pemulihan, Arsip Pemulihan JSON',
  },
  {
    tahap: 'Tahap 4',
    judul: 'Generator Ekspor Dokumen Word (.docx) Resmi Siap Cetak',
    status: 'Selesai',
    uraian:
      'Menyusun pembuat file Microsoft Word (.docx) standar administrasi sekolah dengan Kop Surat resmi, tabel berbingkai rapi, tanda tangan Kepala Sekolah, Bendahara BOS, Wali Kelas, dan Orang Tua untuk Surat Dinas, E-Rapor, Leger, Nilai Harian, Rekap Absensi, BKU & RKAS BOS, KIB Inventaris, Jadwal Pelajaran, Data Siswa, dan PTK.',
    komponenTerkait: 'Ekspor Word (.docx) di Seluruh Modul',
  },
  {
    tahap: 'Tahap 5',
    judul: 'Nilai Harian Berbasis Bulan & Tahun, Leger Nilai, dan Keputusan Rapor',
    status: 'Selesai',
    uraian:
      'Menambahkan tab input Nilai Harian berdasarkan tanggal, bulan, dan tahun (Tugas, UH, Praktik, Keaktifan), fitur sinkronisasi otomatis rata-rata nilai harian ke komponen Formatif, tampilan Leger Nilai satu kelas penuh, serta kotak Keputusan Akhir E-Rapor (Lulus, Naik Kelas, Tidak Naik Kelas, Tidak Lulus, Lanjut Semester) baik di cetak A4 maupun Word.',
    komponenTerkait: 'Nilai & E-Rapor, Cetak A4, Ekspor Leger & Nilai Harian',
  },
  {
    tahap: 'Tahap 6',
    judul: 'Impor Dokumen File Manager (Word, PDF, Excel, CSV), 3 Logo & Identitas SD Negeri Saladang',
    status: 'Selesai',
    uraian:
      'Menghadirkan modul Impor langsung dari File Manager perangkat untuk membaca file .docx, .pdf, .xlsx, .xls, dan .csv menjadi data Siswa, PTK, BOS, Inventaris, Surat, atau Visi & Misi. Menambahkan gambar sekolah bertuliskan SD NEGERI SALADANG, dukungan upload 3 logo (Kabupaten, Sekolah, Profil), mode Visi & Misi otomatis bertema digitalisasi + pilihan manual, serta penyelarasan palet warna setiap modul.',
    komponenTerkait: 'Impor Word/PDF/Excel, Profil & Pengaturan, Kop Surat',
  },
  {
    tahap: 'Tahap 7',
    judul: 'Dukungan Aplikasi Versi Windows (PC/Laptop) & Android (PWA Offline-Ready)',
    status: 'Selesai',
    uraian:
      'Mengonfigurasi Web App Manifest lengkap dengan Taskbar Shortcuts, ikon PWA (192px, 512px, maskable), dan Service Worker Workbox agar aplikasi dapat di-install sebagai aplikasi desktop mandiri di Windows 10/11 (Desktop, Start Menu, Taskbar) maupun di HP Android dan tetap berjalan offline. Sekaligus memperbaiki konflik WebSocket Vite HMR di Express server agar preview berjalan stabil.',
    komponenTerkait: 'PWA Installer Windows & Android, Indikator Offline, Server Express + Vite',
  },
  {
    tahap: 'Tahap 8',
    judul: 'Desain Ulang Beranda Terbingkai, Foto Guru dari File Manager & Dokumentasi Word/PDF',
    status: 'Selesai',
    uraian:
      'Merapikan Halaman Beranda agar khusus menampilkan 4 elemen utama dalam bingkai elegan: Gambar SD Negeri Saladang, Kata Sambutan Kepala Sekolah otomatis/manual, Visi & Misi berbingkai ornamen, dan Galeri Foto Dewan Guru + potret per guru yang dapat diambil langsung dari File Manager. Melengkapi halaman Catatan dengan inventarisasi fitur lengkap (sudah ada vs masih kurang) serta ekspor Word (.docx) dan PDF (.pdf) yang rapi.',
    komponenTerkait: 'Beranda Terbingkai, PTK Foto File Manager, Ekspor Catatan PDF & Word',
  },
  {
    tahap: 'Tahap 9',
    judul: 'Format Baku ARKAS (.xlsx), Ekspor E-Rapor Massal 1 Kelas, & TTE QR Verifikasi + Stempel',
    status: 'Selesai',
    uraian:
      'Mengimplementasikan 3 fitur lanjutan dari daftar audit: (1) Pemetaan Sumber Dana, Kode Kegiatan ARKAS, Kode Rekening Belanja, Volume, dan Satuan pada Dana BOS serta ekspor Excel multi-sheet Format Baku ARKAS (.xlsx: BKU_ARKAS_RESMI, KERTAS_KERJA_RKAS, IDENTITAS_SEKOLAH); (2) Ekspor E-Rapor Massal 1 Kelas sekaligus dalam 1 file Word (.docx) berhalaman terpisah; (3) Tanda Tangan Elektronik (QR Code verifikasi kode unik TTE) dan unggah Stempel Sekolah transparan yang tampil otomatis di layar, Word, dan PDF untuk Rapor, Surat Resmi, Kwitansi BOS, dan Lembar Catatan.',
    komponenTerkait: 'Format Baku ARKAS, E-Rapor Massal 1 Kelas, TTE QR & Stempel Sekolah',
  },
  {
    tahap: 'Tahap 10',
    judul: 'Pembukuan BKU Pintar & Sinkronisasi RKAS Perubahan Otomatis',
    status: 'Selesai',
    uraian:
      'Memperluas modul Dana BOS dengan pembukuan lanjutan dan sinkronisasi penuh RKAS↔BKU: (1) Impor Excel RKAS Perubahan resmi otomatis membaca baris Pendapatan BOS, kode rekening terpecah 6 kolom, Standar SNP, rincian volume/harga, dan Rencana Penarikan Tahap I & Tahap II tanpa menghitung ganda baris subtotal; (2) Checklist & pilih belanja RKAS langsung menjadi transaksi BKU massal maupun satuan disertai pencocokan otomatis BKU↔RKAS; (3) Pemisahan Buku Pembantu Bank vs Kas Tunai, mutasi tarik tunai, dan Buku Pembantu Pajak PPN/PPh + NTPN; (4) Tutup Buku BKU, kalkulator brankas & Berita Acara Kas; (5) Scan Foto Nota / PDF Rekening Koran via server Gemini AI; (6) Ekspor Paket SPJ/LPJ Lengkap & Pemeriksa Juknis BOSP.',
    komponenTerkait: 'RKAS Perubahan & Sinkron BKU, Scan Nota AI, Bank/Tunai/Pajak, Paket SPJ',
  },
];

export const APP_COMPLETED_FEATURES: FeatureInventoryItem[] = [
  {
    no: 1,
    modul: 'Beranda Sekolah',
    fiturUtama:
      'Menampilkan khusus 4 bingkai resmi: Gambar SD Negeri Saladang berlogo 3 instansi, Kata Sambutan Kepala Sekolah (Otomatis/Manual), Bingkai Ornamen Visi & Misi, serta Galeri Foto Dewan Guru + potret per guru.',
    keterhubunganSistem:
      'Mengambil data langsung dari Profil Sekolah & PTK; foto guru bisa diunggah langsung dari File Manager pada halaman Beranda.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 2,
    modul: 'Data Siswa',
    fiturUtama:
      'Tambah, ubah, hapus, pencarian, filter per kelas (1–6) & status (Aktif, Mutasi, Lulus), tombol langsung "Ambil File (PDF / Word / Excel)" dari File Manager (mendukung tabel, biodata, maupun daftar bernomor beserta deteksi duplikat), serta ekspor CSV & Word (.docx).',
    keterhubunganSistem:
      'Terhubung ke Absensi, Nilai Harian, Leger, E-Rapor, dan Persuratan (Surat Keterangan Aktif & Mutasi).',
    status: 'Tersedia & Aktif',
  },
  {
    no: 3,
    modul: 'Guru & PTK',
    fiturUtama:
      'Kelola data PNS/PPPK/Honorer, penugasan Wali Kelas, unggah pasfoto guru langsung dari File Manager (di tabel maupun modal edit), ekspor CSV & Word.',
    keterhubunganSistem:
      'Menampilkan jumlah JP mengajar otomatis dari Jadwal, jumlah aset dikelola dari Inventaris, dan tombol buat Surat Tugas.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 4,
    modul: 'Jadwal Pelajaran',
    fiturUtama:
      'Penyusunan jadwal Senin–Sabtu per kelas, deteksi bentrok otomatis jika guru mengajar di 2 kelas pada hari & jam yang sama, ekspor Word per kelas.',
    keterhubunganSistem:
      'Menggunakan daftar Mata Pelajaran & PTK aktif; otomatis menghitung total beban JP tiap guru.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 5,
    modul: 'Absensi Harian',
    fiturUtama:
      'Presensi harian Siswa (H/S/I/A) per kelas & tanggal, presensi PTK (H/S/I/DL/A), rekap persentase kehadiran bulanan, ekspor CSV & Word.',
    keterhubunganSistem:
      'Total ketidakhadiran Sakit/Izin/Alpa otomatis masuk ke lembar E-Rapor & hasil unduhan Word Rapor siswa.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 6,
    modul: 'Nilai & E-Rapor',
    fiturUtama:
      '4 mode lengkap: (1) Input Nilai Harian berdasarkan tanggal, bulan & tahun; (2) Nilai Semester Kurikulum Merdeka; (3) Leger Nilai satu kelas; (4) Cetak E-Rapor A4 & Ekspor E-Rapor Massal 1 Kelas sekaligus (.docx) lengkap dengan Keputusan Lulus / Naik Kelas / Tidak Naik Kelas, QR TTE & Stempel Sekolah.',
    keterhubunganSistem:
      'Rata-rata nilai harian per bulan dapat disinkronkan sekali klik ke nilai Formatif; data Kepala Sekolah, Wali Kelas, & Absensi otomatis terisi ke Rapor.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 7,
    modul: 'Keuangan Dana BOS & BKU Pintar',
    fiturUtama:
      'Buku Kas Umum (BKU) per bulan/tahun dengan Saldo Awal/Akhir otomatis, pilih cepat dari rincian RKAS, Buku Pembantu Bank & Tunai, Buku Pembantu Pajak (PPN/PPh + NTPN), Scan Foto Nota / PDF Rekening Koran AI, Tutup Buku & Berita Acara Kas, Paket SPJ Lengkap (.docx) ber-Terbilang, Pemeriksa Juknis BOSP, serta ekspor Excel Format Baku ARKAS 7 sheet.',
    keterhubunganSistem:
      'Pengeluaran belanja barang/modal pada BOS otomatis tercatat sebagai aset baru ke Inventaris Sarpras (KIB) dan terhubung ke Kwitansi QR TTE & Stempel.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 8,
    modul: 'Inventaris Sarpras',
    fiturUtama:
      'Pencatatan KIB barang per kategori, ruangan, kondisi (Baik/Rusak Ringan/Rusak Berat), nilai satuan, ekspor CSV & Word KIB.',
    keterhubunganSistem:
      'Terhubung dengan nama PTK penanggung jawab, transaksi pembelian Dana BOS, dan Berita Acara Sarpras di menu Persuratan.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 9,
    modul: 'Persuratan Resmi',
    fiturUtama:
      'Template 6 kategori surat resmi (Keterangan Aktif, Mutasi Siswa, Surat Tugas PTK, Undangan Rapat, Berita Acara Sarpras, Surat Dinas Umum) siap cetak & unduh Word ber-Kop Surat 3 logo dilengkapi QR Code Verifikasi TTE dan Stempel Sekolah.',
    keterhubunganSistem:
      'Memilih siswa/PTK/aset/agenda langsung mengisi draf surat; pembuatan Surat Mutasi dapat otomatis mengubah status siswa menjadi Mutasi Keluar.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 10,
    modul: 'Kalender Akademik',
    fiturUtama:
      'Pencatatan agenda akademik, rapat, kegiatan siswa, libur, dan keuangan beserta rentang tanggal serta koordinator kegiatan.',
    keterhubunganSistem:
      'Setiap agenda memiliki pintasan "Buat Undangan" yang langsung mengarahkan ke draf Surat Undangan Rapat di menu Persuratan.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 11,
    modul: 'Impor Word / PDF / Excel',
    fiturUtama:
      'Membaca berkas dari File Manager (.docx, .pdf, .xlsx, .xls, .csv) dengan deteksi kolom/teks dan pratinjau sebelum dimasukkan ke database.',
    keterhubunganSistem:
      'Dapat mengimpor langsung menjadi Data Siswa, Data PTK, Transaksi BOS, Inventaris Sarpras, Arsip Surat, atau Visi & Misi Sekolah.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 12,
    modul: 'Profil, Visi Misi, Stempel/TTE, Windows & Android (PWA)',
    fiturUtama:
      'Pengisian nama Kepala Sekolah & Bendahara BOS mandiri, upload 3 logo (Kabupaten, Sekolah, Profil), Stempel Sekolah transparan, pengaktifan QR Verifikasi TTE, Foto Dewan Guru, Visi Misi Digitalisasi otomatis/manual, Kata Sambutan otomatis/manual, salin tautan berbagi kosong, serta pasang aplikasi versi Windows (Desktop/Laptop) dan Android.',
    keterhubunganSistem:
      'Semua perubahan profil langsung memperbarui Beranda, Kop Surat, E-Rapor, Kwitansi BOS, Surat Resmi, dan Lembar Catatan.',
    status: 'Tersedia & Aktif',
  },
  {
    no: 13,
    modul: 'Catatan, Dokumentasi & Pemulihan',
    fiturUtama:
      'Merekam permanen seluruh perubahan pengguna, menyimpan 60 titik snapshot pemulihan, ekspor/impor bundel JSON, serta menyimpan catatan aplikasi lengkap beserta daftar fitur ke Word (.docx) dan PDF (.pdf) dengan 1 TTD resmi Hak Cipta Pembuat Aplikasi + QR Verifikasi TTE & Stempel.',
    keterhubunganSistem:
      'Memantau setiap perubahan dari seluruh 12 modul lainnya dan memungkinkan pengembalian kondisi aplikasi kapan saja.',
    status: 'Tersedia & Aktif',
  },
];

export const APP_MISSING_FEATURES: MissingFeatureItem[] = [
  {
    no: 1,
    area: 'Sinkronisasi Cloud & Multi-Perangkat Real-Time',
    kekuranganSaatIni:
      'Penyimpanan saat ini berbasis lokal di browser masing-masing perangkat (IndexedDB & localStorage). Data yang diinput di HP tidak otomatis muncul di komputer lain secara real-time.',
    dampak: 'Pemindahan data antar perangkat masih harus melalui ekspor & impor file pemulihan (.json).',
    saranPengembangan: 'Prioritas Tinggi',
  },
  {
    no: 2,
    area: 'Login Multi-Pengguna & Hak Akses Peran (RBAC)',
    kekuranganSaatIni:
      'Belum tersedia akun login terpisah untuk Kepala Sekolah, Bendahara BOS, Operator Sekolah, dan masing-masing Wali Kelas.',
    dampak: 'Siapa pun yang membuka perangkat yang sama dapat melihat dan mengubah seluruh modul administrasi.',
    saranPengembangan: 'Prioritas Tinggi',
  },
  {
    no: 3,
    area: 'Kenaikan Kelas & Kelulusan Massal Akhir Tahun',
    kekuranganSaatIni:
      'Status Lulus / Naik Kelas / Tidak Naik Kelas sudah tercetak rapi di E-Rapor, tetapi belum ada tombol otomatis untuk memindahkan rombongan siswa Kelas 1→2 s.d. 6→Lulus secara serentak.',
    dampak: 'Perpindahan kelas siswa di tahun ajaran baru masih diubah per siswa atau via impor ulang daftar siswa.',
    saranPengembangan: 'Prioritas Tinggi',
  },
  {
    no: 4,
    area: 'Pasfoto Siswa & Cetak Kartu Pelajar',
    kekuranganSaatIni:
      'Unggah foto dari File Manager baru tersedia untuk Dewan Guru/PTK, 3 logo instansi, dan Stempel Sekolah; data siswa belum memiliki kolom pasfoto dan templat cetak Kartu Pelajar/Kartu Ujian.',
    dampak: 'Sekolah belum dapat mencetak kartu identitas peserta didik langsung dari aplikasi.',
    saranPengembangan: 'Prioritas Menengah',
  },
  {
    no: 5,
    area: 'Unggah Foto Gedung Sekolah Sendiri di Beranda',
    kekuranganSaatIni:
      'Foto Dewan Guru dan Stempel Sekolah sudah dapat diganti langsung dari File Manager, sedangkan foto gedung sekolah utama di Beranda masih menggunakan ilustrasi baku SD Negeri Saladang.',
    dampak: 'Jika pengguna sekolah lain menggunakan tautan aplikasi yang dibagikan, foto gedung belum bisa diganti foto sekolah mereka sendiri.',
    saranPengembangan: 'Prioritas Menengah',
  },
  {
    no: 6,
    area: 'Sinkronisasi API Real-Time Langsung ke Server Dapodik / ARKAS Pusat',
    kekuranganSaatIni:
      'Ekspor Excel Format Baku ARKAS (.xlsx 3 sheet lengkap dengan Kode Kegiatan & Rekening Belanja) sudah tersedia, namun sinkronisasi langsung dua arah secara API online ke server Kemendikbudristek (Dapodik & ARKAS pusat) belum tersedia karena aplikasi berjalan lokal.',
    dampak: 'Operator tetap perlu mengunggah file Excel Format Baku ARKAS tersebut secara manual ke portal resmi Kemendikbudristek.',
    saranPengembangan: 'Opsional',
  },
  {
    no: 7,
    area: 'Modul Tambahan (Perpustakaan, UKS, Bimbingan Konseling, Buku Tamu)',
    kekuranganSaatIni:
      'Fokus aplikasi saat ini mencakup inti tata usaha, akademik, BOS, sarpras, surat, dan kalender; modul sirkulasi buku perpustakaan, rekam UKS, catatan konseling BK, dan buku tamu digital belum tersedia.',
    dampak: 'Administrasi unit penunjang tersebut belum tercatat dalam sistem terpadu.',
    saranPengembangan: 'Opsional',
  },
  {
    no: 8,
    area: 'Cadangan Otomatis Terjadwal ke Google Drive',
    kekuranganSaatIni:
      'Cadangan permanen tersimpan di browser dan diunduh manual melalui berkas .json, Word, PDF, maupun Format Baku ARKAS (.xlsx).',
    dampak: 'Pengguna tetap perlu sesekali menekan tombol Arsip Pemulihan agar punya salinan di luar perangkat.',
    saranPengembangan: 'Opsional',
  },
];

export function buildDocumentationSummaryRows(db: SchoolDatabase, changeLog: ChangeLogEntry[]) {
  const activeStudents = db.students.filter((s) => s.status === 'Aktif').length;
  const activePtk = db.ptk.filter((p) => p.status === 'Aktif').length;
  return [
    { label: 'Nama Sekolah & NPSN', value: `${db.profile.namaSekolah} (${db.profile.npsn || '-'})` },
    {
      label: 'Tahun Pelajaran & Semester',
      value: `${db.profile.tahunPelajaran} · Semester ${db.profile.semester}`,
    },
    {
      label: 'Kepala Sekolah',
      value: db.profile.kepalaSekolahNama
        ? `${db.profile.kepalaSekolahNama}${db.profile.kepalaSekolahNip ? ` (NIP. ${db.profile.kepalaSekolahNip})` : ''}`
        : 'Belum diisi (diisi mandiri di Pengaturan)',
    },
    {
      label: 'Bendahara BOS',
      value: db.profile.bendaharaBosNama
        ? `${db.profile.bendaharaBosNama}${db.profile.bendaharaBosNip ? ` (NIP. ${db.profile.bendaharaBosNip})` : ''}`
        : 'Belum diisi (diisi mandiri di Pengaturan)',
    },
    {
      label: 'Volume Data Tersimpan Saat Ini',
      value: `${activeStudents} Siswa Aktif (${db.students.length} total) · ${activePtk} PTK Aktif · ${db.schedules.length} Jadwal · ${db.dailyGrades.length} Nilai Harian · ${db.grades.length} Nilai Semester · ${db.bosTransactions.length} Transaksi BOS · ${db.inventory.length} Aset KIB · ${db.letters.length} Surat · ${db.events.length} Agenda`,
    },
    {
      label: 'Total Riwayat Aktivitas Pengguna',
      value: `${changeLog.length} Catatan Perubahan Permanen`,
    },
  ];
}
