import QRCode from 'qrcode';
import type { SchoolProfile } from '../types/school';

export interface VerificationPayload {
  jenisDokumen: string;
  nomorAtauId: string;
  penandaTangan: string;
  nip?: string;
  tanggal: string;
  extra?: string;
}

export function buildVerificationCode(profile: SchoolProfile, payload: VerificationPayload): string {
  const seed = [
    profile.npsn || profile.namaSekolah,
    payload.jenisDokumen,
    payload.nomorAtauId,
    payload.penandaTangan,
    payload.tanggal,
  ].join('|');
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const year = (payload.tanggal || new Date().toISOString()).slice(0, 4);
  return `TTE-${year}-${hex}`;
}

export function buildVerificationText(profile: SchoolProfile, payload: VerificationPayload): string {
  const code = buildVerificationCode(profile, payload);
  return [
    'DOKUMEN SAH TANDA TANGAN ELEKTRONIK (TTE)',
    `Kode Verifikasi: ${code}`,
    `Sekolah: ${profile.namaSekolah}${profile.npsn ? ` (NPSN: ${profile.npsn})` : ''}`,
    `Dokumen: ${payload.jenisDokumen}`,
    `Identitas/No: ${payload.nomorAtauId}`,
    `Penanda Tangan: ${payload.penandaTangan || '-'}`,
    `NIP: ${payload.nip || '-'}`,
    `Tanggal: ${payload.tanggal}`,
    payload.extra ? `Ket: ${payload.extra}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function generateVerificationQrDataUrl(
  profile: SchoolProfile,
  payload: VerificationPayload
): Promise<string> {
  const text = buildVerificationText(profile, payload);
  return QRCode.toDataURL(text, {
    width: 180,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}
