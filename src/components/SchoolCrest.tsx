import { useEffect, useState } from 'react';
import type { SchoolProfile } from '../types/school';
import { generateKopInfo } from '../lib/formatters';
import {
  buildVerificationCode,
  generateVerificationQrDataUrl,
  type VerificationPayload,
} from '../lib/qrVerification';

export function KabupatenCrest({
  className = 'w-10 h-10',
  src,
}: {
  className?: string;
  src?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt="Logo Kabupaten"
        referrerPolicy="no-referrer"
        className={`${className} object-contain`}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Lambang Kabupaten"
    >
      <path
        d="M12 10H52V32C52 44.5 42.5 53.2 32 57C21.5 53.2 12 44.5 12 32V10Z"
        fill="#1E3A8A"
        stroke="#F59E0B"
        strokeWidth="2.5"
      />
      <path
        d="M17 15H47V31.5C47 41 39.8 48 32 51.2C24.2 48 17 41 17 31.5V15Z"
        fill="#1D4ED8"
      />
      <path
        d="M32 18L34.5 23.4L40.4 24L36 28L37.2 33.8L32 30.8L26.8 33.8L28 28L23.6 24L29.5 23.4L32 18Z"
        fill="#FCD34D"
      />
      <path
        d="M21 38C24.8 36 28.5 36.2 32 38C35.5 36.2 39.2 36 43 38V42.5C39.2 40.6 35.5 40.8 32 42.5C28.5 40.8 24.8 40.6 21 42.5V38Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function SchoolCrest({
  className = 'w-10 h-10',
  src,
}: {
  className?: string;
  src?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt="Logo Sekolah"
        referrerPolicy="no-referrer"
        className={`${className} object-contain rounded-lg`}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Lambang SD Negeri Saladang"
    >
      <circle cx="32" cy="32" r="29" fill="#0F766E" stroke="#115E59" strokeWidth="2" />
      <circle cx="32" cy="32" r="24" stroke="#FCD34D" strokeWidth="1.25" strokeDasharray="3 2" />
      <path
        d="M32 14L34.2 19.6L40 20L35.4 23.8L37 29.5L32 26.2L27 29.5L28.6 23.8L24 20L29.8 19.6L32 14Z"
        fill="#FCD34D"
      />
      <path
        d="M17 31.5C21.5 29.5 27.2 30.2 32 33.4C36.8 30.2 42.5 29.5 47 31.5V46C42.5 44 36.8 44.7 32 47.8C27.2 44.7 21.5 44 17 46V31.5Z"
        fill="#FFFFFF"
      />
      <path d="M32 33.4V47.8" stroke="#0F766E" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ProfilBadge({
  className = 'w-10 h-10',
  src,
  label = 'Profil Sekolah',
}: {
  className?: string;
  src?: string;
  label?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt={label}
        referrerPolicy="no-referrer"
        className={`${className} object-cover rounded-full border border-slate-200 bg-white`}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={label}
    >
      <circle cx="32" cy="32" r="30" fill="#ECFDF5" stroke="#0F766E" strokeWidth="2" />
      <circle cx="32" cy="24" r="10" fill="#0F766E" />
      <path
        d="M15 50C17.5 41.5 24 37 32 37C40 37 46.5 41.5 49 50"
        stroke="#0F766E"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SchoolStampVisual({
  src,
  namaSekolah = 'SD Negeri Saladang',
  className = 'w-14 h-14',
}: {
  src?: string;
  namaSekolah?: string;
  className?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt={`Stempel ${namaSekolah}`}
        referrerPolicy="no-referrer"
        className={`${className} object-contain opacity-90`}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} opacity-85`}
      aria-label={`Stempel ${namaSekolah}`}
    >
      <circle cx="50" cy="50" r="46" stroke="#1E3A8A" strokeWidth="2.8" />
      <circle cx="50" cy="50" r="40" stroke="#1E3A8A" strokeWidth="1" />
      <circle cx="50" cy="50" r="24" stroke="#1E3A8A" strokeWidth="1.5" />
      <text
        x="50"
        y="22"
        textAnchor="middle"
        fill="#1E3A8A"
        fontSize="6.5"
        fontWeight="700"
        letterSpacing="0.8"
      >
        PEMERINTAH KAB.
      </text>
      <text
        x="50"
        y="48"
        textAnchor="middle"
        fill="#1E3A8A"
        fontSize="6.8"
        fontWeight="700"
      >
        DINAS PENDIDIKAN
      </text>
      <text
        x="50"
        y="57"
        textAnchor="middle"
        fill="#1E3A8A"
        fontSize="6.2"
        fontWeight="700"
      >
        {namaSekolah.slice(0, 18).toUpperCase()}
      </text>
      <text
        x="50"
        y="83"
        textAnchor="middle"
        fill="#1E3A8A"
        fontSize="6"
        fontWeight="700"
        letterSpacing="0.6"
      >
        STEMPEL RESMI
      </text>
    </svg>
  );
}

export function QrTteSignatureMark({
  profile,
  payload,
  showStamp = true,
}: {
  profile: SchoolProfile;
  payload: VerificationPayload;
  showStamp?: boolean;
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const enabled = profile.tteQrEnabled !== false;
  const verificationCode = buildVerificationCode(profile, payload);

  useEffect(() => {
    let cancelled = false;
    if (!enabled) {
      setQrDataUrl('');
      return;
    }
    void generateVerificationQrDataUrl(profile, payload)
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    profile.namaSekolah,
    profile.npsn,
    payload.jenisDokumen,
    payload.nomorAtauId,
    payload.penandaTangan,
    payload.nip,
    payload.tanggal,
    payload.extra,
  ]);

  if (!enabled && !profile.stempelDataUrl) {
    return <div className="h-16" />;
  }

  return (
    <div className="my-2 flex flex-col items-center justify-center">
      <div className="flex items-center justify-center gap-2 min-h-[58px]">
        {showStamp && (
          <SchoolStampVisual
            src={profile.stempelDataUrl}
            namaSekolah={profile.namaSekolah}
            className="w-14 h-14 shrink-0"
          />
        )}
        {enabled && qrDataUrl && (
          <img
            src={qrDataUrl}
            alt={`QR Verifikasi ${verificationCode}`}
            className="w-14 h-14 border border-slate-300 bg-white p-0.5 shrink-0"
          />
        )}
      </div>
      {enabled && (
        <div className="text-[9px] font-mono text-slate-600 mt-0.5 tracking-tight">
          TTE: {verificationCode}
        </div>
      )}
    </div>
  );
}

export function KopSurat({ profile }: { profile: SchoolProfile }) {
  const kop = generateKopInfo(profile);
  return (
    <div className="border-b-2 border-slate-900 pb-3 mb-5">
      <div className="flex items-center gap-4 border-b border-slate-900 pb-3">
        <KabupatenCrest
          src={profile.logoKabupatenDataUrl}
          className="w-14 h-14 shrink-0"
        />
        <div className="flex-1 text-center leading-tight">
          <div className="text-xs font-semibold tracking-wider text-slate-800">{kop.pemerintah}</div>
          <div className="text-xs font-semibold tracking-wider text-slate-800">{kop.dinas}</div>
          <div className="text-lg font-bold tracking-wide text-slate-950 mt-0.5 font-display">
            {kop.sekolah}
          </div>
          <div className="text-[11px] text-slate-700 mt-0.5">{kop.alamatBaris}</div>
          <div className="text-[11px] text-slate-700 font-mono">{kop.kontakBaris}</div>
        </div>
        <SchoolCrest
          src={profile.logoSekolahDataUrl}
          className="w-14 h-14 shrink-0"
        />
      </div>
    </div>
  );
}
