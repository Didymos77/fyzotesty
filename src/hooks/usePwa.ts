import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export interface PwaState {
  offlineReady: boolean;
  needRefresh: boolean;
  isOnline: boolean;
  isStandalone: boolean;
  storagePersisted: boolean | null;
  applyUpdate: () => void;
  dismissUpdate: () => void;
  /** Looks for a new service worker; resolves with the outcome. Never reloads by itself. */
  checkForUpdate: () => Promise<UpdateCheckResult>;
}

export type UpdateCheckResult = 'update-available' | 'up-to-date' | 'offline' | 'unavailable';

const UPDATE_WAIT_MS = 8000;

export function usePwa(): PwaState {
  const [offlineReady, setOfflineReady] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [updateFn, setUpdateFn] = useState<(() => Promise<void>) | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const needRefreshRef = useRef(false);
  needRefreshRef.current = needRefresh;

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
        registrationRef.current = registration ?? null;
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

  const checkForUpdate = useCallback(async (): Promise<UpdateCheckResult> => {
    if (needRefreshRef.current) return 'update-available';
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
    const registration =
      registrationRef.current ??
      ('serviceWorker' in navigator
        ? ((await navigator.serviceWorker.getRegistration()) ?? null)
        : null);
    if (!registration) return 'unavailable';
    try {
      await registration.update();
    } catch {
      return navigator.onLine ? 'unavailable' : 'offline';
    }
    const deadline = Date.now() + UPDATE_WAIT_MS;
    while (Date.now() < deadline) {
      if (needRefreshRef.current || registration.waiting) return 'update-available';
      if (!registration.installing) return 'up-to-date';
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    }
    return needRefreshRef.current || registration.waiting ? 'update-available' : 'up-to-date';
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
    checkForUpdate,
  };
}
