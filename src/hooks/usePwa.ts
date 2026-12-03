import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export interface PwaState {
  offlineReady: boolean;
  needRefresh: boolean;
  isOnline: boolean;
  isStandalone: boolean;
  storagePersisted: boolean | null;
  applyUpdate: () => void;
  dismissUpdate: () => void;
}

export function usePwa(): PwaState {
  const [offlineReady, setOfflineReady] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [updateFn, setUpdateFn] = useState<(() => Promise<void>) | null>(null);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      setOfflineReady(true);
    }

    const updateSW = registerSW({
      immediate: true,
      onOfflineReady() {
        setOfflineReady(true);
      },
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration?.active) {
          setOfflineReady(true);
        }
      },
    });
    setUpdateFn(() => updateSW);

    if (navigator.storage?.persist) {
      navigator.storage
        .persist()
        .then((granted) => setStoragePersisted(granted))
        .catch(() => setStoragePersisted(false));
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return {
    offlineReady,
    needRefresh,
    isOnline,
    isStandalone,
    storagePersisted,
    applyUpdate: () => {
      if (updateFn) {
        void updateFn();
      } else {
        window.location.reload();
      }
    },
    dismissUpdate: () => setNeedRefresh(false),
  };
}
