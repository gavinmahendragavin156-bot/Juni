import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  HelpCircle,
  Laptop,
  Monitor,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

type GuideTab = 'windows' | 'android' | 'ios';

export function PWAInstallButton({
  compact = false,
  showGuideTrigger = false,
}: {
  compact?: boolean;
  showGuideTrigger?: boolean;
}) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isWindows,
    isAndroid,
    platform,
    browser,
    isInIframe,
    install,
  } = usePWAInstall();

  const defaultTab: GuideTab = isIOS ? 'ios' : isAndroid ? 'android' : 'windows';
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<GuideTab>(defaultTab);
  const [installFeedback, setInstallFeedback] = useState('');

  function openGuide(tab: GuideTab = defaultTab) {
    setActiveTab(tab);
    setInstallFeedback('');
    setShowGuide(true);
  }

  async function handleClick() {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstallFeedback(
          isWindows
            ? 'Berhasil dipasang! Buka dari Desktop atau Start Menu Windows.'
            : 'Aplikasi berhasil dipasang di perangkat Anda.'
        );
      }
    } else {
      openGuide(defaultTab);
    }
  }

  const buttonLabel = isWindows
    ? compact
      ? 'Install Windows'
      : 'Install Versi Windows'
    : isAndroid
      ? compact
        ? 'Install Android'
        : 'Install Versi Android'
      : isIOS
        ? 'Install iOS'
        : platform === 'mac'
          ? 'Install Mac'
          : 'Install Aplikasi';

  const ButtonIcon = isWindows
    ? Monitor
    : isAndroid || isIOS
      ? Smartphone
      : compact
        ? Laptop
        : Download;

  const fullWindowUrl =
    typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <>
      <div className="inline-flex flex-wrap items-center gap-2">
        {isInstalled ? (
          !compact && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
              {isWindows
                ? 'Terpasang sebagai Aplikasi Windows'
                : 'Aplikasi Terpasang di Perangkat'}
            </span>
          )
        ) : (
          <button
            type="button"
            onClick={() => void handleClick()}
            title={
              isWindows
                ? 'Pasang aplikasi ini sebagai aplikasi desktop Windows (Start Menu, Desktop, Offline)'
                : 'Pasang aplikasi ke perangkat Anda'
            }
            className={`inline-flex items-center gap-1.5 font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              compact
                ? 'px-3 py-1.5 text-xs bg-teal-700 text-white hover:bg-teal-800'
                : 'px-4 py-2 text-xs bg-teal-700 text-white hover:bg-teal-800'
            }`}
          >
            <ButtonIcon className="w-3.5 h-3.5" />
            <span>{buttonLabel}</span>
          </button>
        )}

        {showGuideTrigger && (
          <button
            type="button"
            onClick={() => openGuide('windows')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 text-teal-700" />
            <span>Panduan Windows & Android</span>
          </button>
        )}
      </div>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto text-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 font-display">
                <Monitor className="w-4 h-4 text-teal-700" />
                Install Aplikasi Versi Windows & Android
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {installFeedback && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-3 py-2 rounded-lg flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{installFeedback}</span>
              </div>
            )}

            {/* Platform switcher */}
            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('windows')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  activeTab === 'windows'
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Windows PC</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('android')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  activeTab === 'android'
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Android</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ios')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  activeTab === 'ios'
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>iPhone / iPad</span>
              </button>
            </div>

            {activeTab === 'windows' && (
              <div className="text-xs text-slate-700 space-y-3 leading-relaxed">
                <p>
                  Aplikasi <strong>SD Negeri Saladang</strong> dapat dipasang langsung di{' '}
                  <strong>Windows 10 / Windows 11</strong> sebagai aplikasi desktop mandiri
                  (tampil tanpa bilah alamat browser, memiliki ikon di{' '}
                  <strong>Desktop</strong>, <strong>Start Menu</strong>,{' '}
                  <strong>Taskbar</strong> lengkap dengan pintasan klik kanan, serta tetap bisa
                  dibuka offline).
                </p>

                {isInstallable ? (
                  <div className="bg-teal-50 border border-teal-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-teal-900">
                        Siap Dipasang Langsung ke Windows!
                      </div>
                      <div className="text-[11px] text-teal-800 mt-0.5">
                        Klik tombol di samping untuk memunculkan konfirmasi pemasangan resmi Windows.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleClick()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Install ke Windows</span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-sky-50 border border-sky-200 rounded-lg p-3.5 space-y-2">
                    <div className="font-semibold text-sky-900">
                      {isInIframe
                        ? 'Sedang Dibuka di Dalam Pratinjau Editor'
                        : 'Pasang via Microsoft Edge atau Google Chrome di Windows'}
                    </div>
                    <p className="text-[11px] text-sky-800">
                      {isInIframe
                        ? 'Browser Windows memblokir tombol install otomatis saat aplikasi berada di dalam frame pratinjau. Buka di tab browser penuh agar ikon Install Windows langsung aktif:'
                        : 'Gunakan langkah berikut pada browser Microsoft Edge atau Google Chrome di Windows Anda:'}
                    </p>
                    {isInIframe && (
                      <a
                        href={fullWindowUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-sky-700 text-white rounded-lg hover:bg-sky-800"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Buka di Tab Baru untuk Install Windows</span>
                      </a>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    className={`border rounded-lg p-3 space-y-1.5 ${
                      browser === 'edge'
                        ? 'border-teal-300 bg-teal-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="font-bold text-slate-900">
                      1. Via Microsoft Edge (Bawaan Windows)
                    </div>
                    <ol className="list-decimal pl-4 space-y-1 text-[11px]">
                      <li>
                        Klik ikon <strong>App Available (⊞+)</strong> di sisi kanan bilah alamat,
                        atau klik menu <strong>⋯ (titik tiga)</strong> di pojok kanan atas.
                      </li>
                      <li>
                        Pilih <strong>Aplikasi (Apps)</strong> &rarr;{' '}
                        <strong>Install situs ini sebagai aplikasi</strong>.
                      </li>
                      <li>
                        Centang <strong>Pin to Taskbar</strong> /{' '}
                        <strong>Create Desktop shortcut</strong> agar muncul di Desktop & Start Menu.
                      </li>
                    </ol>
                  </div>

                  <div
                    className={`border rounded-lg p-3 space-y-1.5 ${
                      browser === 'chrome'
                        ? 'border-teal-300 bg-teal-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="font-bold text-slate-900">
                      2. Via Google Chrome (Windows 10/11)
                    </div>
                    <ol className="list-decimal pl-4 space-y-1 text-[11px]">
                      <li>
                        Klik ikon <strong>Install (komputer + panah)</strong> di sisi kanan bilah
                        alamat URL Chrome.
                      </li>
                      <li>
                        Atau buka menu <strong>⋮ (titik tiga)</strong> &rarr;{' '}
                        <strong>Simpan dan bagikan (Cast, save, and share)</strong> &rarr;{' '}
                        <strong>Install halaman sebagai aplikasi...</strong>
                      </li>
                      <li>
                        Klik <strong>Install</strong> &mdash; aplikasi langsung terbuka dalam jendela
                        Windows tersendiri.
                      </li>
                    </ol>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500">
                  Tip Windows: Setelah terpasang, klik kanan ikon <strong>SDN Saladang</strong> di
                  Taskbar Windows untuk langsung membuka menu <em>Data Siswa</em>,{' '}
                  <em>Nilai &amp; E-Rapor</em>, <em>Dana BOS</em>, atau <em>Persuratan Resmi</em>.
                </p>
              </div>
            )}

            {activeTab === 'android' && (
              <div className="text-xs text-slate-700 space-y-2.5 leading-relaxed">
                <p>
                  Aplikasi ini mendukung pemasangan langsung di HP / Tablet Android (PWA) sehingga
                  tampil layar penuh dan tetap bisa dibuka meski offline:
                </p>
                <ol className="list-decimal pl-4 space-y-1.5">
                  <li>
                    Buka tautan aplikasi di browser <strong>Google Chrome</strong> pada HP Android
                    Anda (di luar pratinjau editor).
                  </li>
                  <li>
                    Ketuk menu <strong>titik tiga (⋮)</strong> di pojok kanan atas Chrome.
                  </li>
                  <li>
                    Pilih <strong>Install aplikasi</strong> atau{' '}
                    <strong>Tambahkan ke layar utama</strong>, lalu konfirmasi{' '}
                    <strong>Install</strong>.
                  </li>
                </ol>
                {isInIframe && (
                  <a
                    href={fullWindowUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 mt-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka di Tab Baru Chrome</span>
                  </a>
                )}
              </div>
            )}

            {activeTab === 'ios' && (
              <div className="text-xs text-slate-700 space-y-2 leading-relaxed">
                <p>Untuk memasang aplikasi ini di iPhone / iPad:</p>
                <ol className="list-decimal pl-4 space-y-1.5">
                  <li>
                    Buka tautan aplikasi di browser <strong>Safari</strong>.
                  </li>
                  <li>
                    Ketuk tombol <strong>Bagikan (Share)</strong> di bagian bawah layar.
                  </li>
                  <li>
                    Pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                  </li>
                </ol>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-700 px-3 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode Offline — Data lokal tetap tersimpan &amp; bisa digunakan.</span>
    </div>
  );
}
