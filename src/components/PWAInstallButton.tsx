import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBefore = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBefore);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBefore);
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

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, install };
}

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF] hover:bg-[#EFF2EF] dark:hover:bg-[#232A27] transition-colors whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF] hover:bg-[#EFF2EF] dark:hover:bg-[#232A27] transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Install on iPhone
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-6">
              <div className="flex items-start justify-between">
                <h3 className="text-base font-semibold text-[#141916] dark:text-[#EEF2EF]">
                  Add Habitly to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1 text-[#5A625D] dark:text-[#9EA8A2]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-sm text-[#5A625D] dark:text-[#9EA8A2] leading-relaxed">
                1. Tap the <strong className="text-[#141916] dark:text-[#EEF2EF]">Share</strong>{' '}
                button in Safari.
                <br />
                2. Scroll down and select{' '}
                <strong className="text-[#141916] dark:text-[#EEF2EF]">Add to Home Screen</strong>.
                <br />
                3. Open Habitly from your home screen for push notifications.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[40px] rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] text-sm font-medium"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
