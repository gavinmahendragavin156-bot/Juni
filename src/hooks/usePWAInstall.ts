import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallPlatform = 'windows' | 'android' | 'ios' | 'mac' | 'other';
export type InstallBrowser = 'edge' | 'chrome' | 'firefox' | 'safari' | 'other';

function detectPlatformAndBrowser(): {
  platform: InstallPlatform;
  browser: InstallBrowser;
  isInIframe: boolean;
} {
  if (typeof window === 'undefined') {
    return { platform: 'other', browser: 'other', isInIframe: false };
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const navWithUAData = window.navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const uaPlatform = (navWithUAData.userAgentData?.platform || '').toLowerCase();

  let platform: InstallPlatform = 'other';
  if (/iphone|ipad|ipod/.test(ua)) {
    platform = 'ios';
  } else if (/android/.test(ua)) {
    platform = 'android';
  } else if (/windows|win32|win64|wow64/.test(ua) || uaPlatform.includes('windows')) {
    platform = 'windows';
  } else if (/macintosh|mac os x/.test(ua) || uaPlatform.includes('mac')) {
    platform = 'mac';
  }

  let browser: InstallBrowser = 'other';
  if (/edg\/|edga\/|edgios\//.test(ua)) {
    browser = 'edge';
  } else if (/firefox|fxios/.test(ua)) {
    browser = 'firefox';
  } else if (/chrome|crios/.test(ua) && !/edg/.test(ua)) {
    browser = 'chrome';
  } else if (/safari/.test(ua) && !/chrome|crios/.test(ua)) {
    browser = 'safari';
  }

  let isInIframe = false;
  try {
    isInIframe = window.self !== window.top;
  } catch {
    isInIframe = true;
  }

  return { platform, browser, isInIframe };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [platform, setPlatform] = useState<InstallPlatform>('other');
  const [browser, setBrowser] = useState<InstallBrowser>('other');
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const detected = detectPlatformAndBrowser();
    setPlatform(detected.platform);
    setBrowser(detected.browser);
    setIsInIframe(detected.isInIframe);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS: platform === 'ios',
    isWindows: platform === 'windows',
    isAndroid: platform === 'android',
    platform,
    browser,
    isInIframe,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  return isOnline;
}
