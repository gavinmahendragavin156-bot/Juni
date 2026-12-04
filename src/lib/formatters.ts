import type { GradeRecord, SchoolProfile } from '../types/school';

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatRupiah(nominal: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(nominal);
}

const SATUAN_TERBILANG = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function terbilangRekursif(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num === 0) return '';
  if (num < 12) return SATUAN_TERBILANG[num];
  if (num < 20) return `${terbilangRekursif(num - 10)} Belas`;
  if (num < 100) {
    return `${terbilangRekursif(Math.floor(num / 10))} Puluh ${terbilangRekursif(num % 10)}`.trim();
  }
  if (num < 200) {
    return `Seratus ${terbilangRekursif(num - 100)}`.trim();
  }
  if (num < 1000) {
    return `${terbilangRekursif(Math.floor(num / 100))} Ratus ${terbilangRekursif(num % 100)}`.trim();
  }
  if (num < 2000) {
    return `Seribu ${terbilangRekursif(num - 1000)}`.trim();
  }
  if (num < 1_000_000) {
    return `${terbilangRekursif(Math.floor(num / 1000))} Ribu ${terbilangRekursif(num % 1000)}`.trim();
  }
  if (num < 1_000_000_000) {
    return `${terbilangRekursif(Math.floor(num / 1_000_000))} Juta ${terbilangRekursif(num % 1_000_000)}`.trim();
  }
  if (num < 1_000_000_000_000) {
    return `${terbilangRekursif(Math.floor(num / 1_000_000_000))} Miliar ${terbilangRekursif(
      num % 1_000_000_000
    )}`.trim();
  }
  return `${terbilangRekursif(Math.floor(num / 1_000_000_000_000))} Triliun ${terbilangRekursif(
    num % 1_000_000_000_000
  )}`.trim();
}

export function terbilangRupiah(nominal: number): string {
  const rounded = Math.round(nominal || 0);
  if (rounded === 0) return 'Nol Rupiah';
  const prefix = rounded < 0 ? 'Minus ' : '';
  return `${prefix}${terbilangRekursif(rounded)} Rupiah`;
}

export const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function getNamaBulan(bulan: number): string {
  return BULAN_ID[Math.max(0, Math.min(11, bulan - 1))] || '-';
}

const ROMAWI_BULAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function formatTanggalIndo(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${day} ${BULAN_ID[monthIdx]} ${year}`;
}

export function formatShortDateIndo(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function formatHariTanggalIndo(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return formatTanggalIndo(isoDate);
  const hari = HARI_ID[d.getDay()] || '';
  return `${hari}, ${formatTanggalIndo(isoDate)}`;
}

export function formatAngkaRibuan(nominal: number): string {
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.round(nominal || 0));
}

export function hitungNilaiAkhir(g: Pick<GradeRecord, 'formatif' | 'sumatifLingkup' | 'pts' | 'pas'>): number {
  const avg = g.formatif * 0.3 + g.sumatifLingkup * 0.3 + g.pts * 0.2 + g.pas * 0.2;
  return Math.round(avg);
}

export function predikatNilai(nilai: number, kkm = 75): { huruf: string; label: string } {
  if (nilai >= 90) return { huruf: 'A', label: 'Sangat Baik' };
  if (nilai >= 80) return { huruf: 'B', label: 'Baik' };
  if (nilai >= kkm) return { huruf: 'C', label: 'Cukup' };
  return { huruf: 'D', label: 'Perlu Bimbingan' };
}

export function generateNomorSurat(existingCount: number, isoDate: string): string {
  const parts = isoDate.split('-');
  const year = parts[0] || String(new Date().getFullYear());
  const monthIdx = Math.max(0, Math.min(11, (Number(parts[1]) || 1) - 1));
  const seq = String(existingCount + 41).padStart(3, '0');
  return `421.2/${seq}/SDN-SLD/${ROMAWI_BULAN[monthIdx]}/${year}`;
}

export function generateKopInfo(profile: SchoolProfile) {
  const alamatParts = [
    profile.alamat,
    profile.desa ? `Desa ${profile.desa}` : '',
    profile.kecamatan ? `Kec. ${profile.kecamatan}` : '',
    profile.kabupaten ? `Kab. ${profile.kabupaten}` : '',
    profile.provinsi,
    profile.kodePos,
  ].filter(Boolean);

  const kontakParts = [
    profile.npsn ? `NPSN: ${profile.npsn}` : '',
    profile.nss ? `NSS: ${profile.nss}` : '',
    profile.email ? `Email: ${profile.email}` : '',
  ].filter(Boolean);

  return {
    pemerintah: profile.kabupaten
      ? `PEMERINTAH KABUPATEN ${profile.kabupaten.toUpperCase()}`
      : 'PEMERINTAH DAERAH KABUPATEN / KOTA',
    dinas: 'DINAS PENDIDIKAN DAN KEBUDAYAAN',
    sekolah: (profile.namaSekolah || 'NAMA SEKOLAH').toUpperCase(),
    alamatBaris: alamatParts.length > 0 ? alamatParts.join(', ') : 'Alamat sekolah belum dilengkapi',
    kontakBaris: kontakParts.length > 0 ? kontakParts.join(' · ') : 'Profil kontak sekolah belum diisi',
  };
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function fileToNormalizedImageDataUrl(
  file: File,
  maxDim = 320,
  format: 'image/png' | 'image/jpeg' = 'image/jpeg'
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar dari File Manager.'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const w = Math.max(32, Math.round((img.width || maxDim) * scale));
        const h = Math.max(32, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(
          format === 'image/jpeg'
            ? canvas.toDataURL('image/jpeg', 0.88)
            : canvas.toDataURL('image/png')
        );
      };
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
