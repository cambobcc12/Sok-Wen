import { useEffect, useState } from 'react';

type UpdateFn = (reloadPage?: boolean) => Promise<void>;

let needRefreshFlag = false;
let updateSWRef: UpdateFn | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function registerAppUpdateController(updateSW: UpdateFn): void {
  updateSWRef = updateSW;
}

export function markAppUpdateAvailable(): void {
  needRefreshFlag = true;
  notify();
}

export async function applyAppUpdateAndReload(): Promise<void> {
  // 1. Activate waiting service worker if present
  if (updateSWRef) {
    try {
      await updateSWRef(true);
    } catch {
      // fall through to cache clear & reload
    }
  }

  // 2. Ask any registered SW to check for updates immediately
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          try {
            await reg.update();
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
          } catch {
            // ignore
          }
        })
      );
    } catch {
      // ignore
    }
  }

  // 3. Clear app caches so latest assets load cleanly (preserve font caches for fast paint)
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((k) => !k.includes('google-fonts') && !k.includes('gstatic-fonts'))
          .map((k) => window.caches.delete(k))
      );
    } catch {
      // ignore
    }
  }

  // 4. Hard reload to pick up the newest version
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

export function useAppUpdate() {
  const [needRefresh, setNeedRefresh] = useState<boolean>(needRefreshFlag);

  useEffect(() => {
    const onChange = () => setNeedRefresh(needRefreshFlag);
    listeners.add(onChange);
    setNeedRefresh(needRefreshFlag);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return {
    needRefresh,
    applyUpdate: applyAppUpdateAndReload,
  };
}
