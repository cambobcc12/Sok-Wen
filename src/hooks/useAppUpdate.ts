import { useEffect, useState } from 'react';

type UpdateFn = (reloadPage?: boolean) => Promise<void>;

const CLIENT_BUILD_ID =
  typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__ ? __APP_BUILD_ID__ : 'dev';

let needRefreshFlag = false;
let latestBuildId: string | null = null;
let updateSWRef: UpdateFn | null = null;
let checkInFlight = false;
let lastCheckedAt = 0;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function registerAppUpdateController(updateSW: UpdateFn): void {
  updateSWRef = updateSW;
}

export function markAppUpdateAvailable(remoteBuildId?: string): void {
  if (remoteBuildId && remoteBuildId !== 'dev') {
    latestBuildId = remoteBuildId;
  }
  needRefreshFlag = true;
  notify();
}

export function shouldShowAutoUpdate(currentBuildId: string, remoteBuildId: string): boolean {
  const cur = String(currentBuildId ?? '').trim();
  const rem = String(remoteBuildId ?? '').trim();
  if (!cur || !rem || cur === 'dev' || rem === 'dev') return false;
  return cur !== rem;
}

export async function checkForNewBuild(force = false): Promise<boolean> {
  if (typeof window === 'undefined' || CLIENT_BUILD_ID === 'dev') return false;
  const now = Date.now();
  if (checkInFlight) return needRefreshFlag;
  if (!force && now - lastCheckedAt < 15_000) return needRefreshFlag;

  checkInFlight = true;
  lastCheckedAt = now;
  try {
    const res = await fetch(`/api/app-version?t=${now}`, {
      method: 'GET',
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { buildId?: string };
    const remoteBuildId = String(data.buildId ?? '').trim();
    if (shouldShowAutoUpdate(CLIENT_BUILD_ID, remoteBuildId)) {
      markAppUpdateAvailable(remoteBuildId);
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    checkInFlight = false;
  }
}

export async function applyAppUpdateAndReload(): Promise<void> {
  // 1. Activate waiting service worker if present
  if (updateSWRef) {
    try {
      await updateSWRef(false);
    } catch {
      // fall through to cache clear & reload
    }
  }

  // 2. Ask any registered SW to check for updates & activate immediately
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
        }),
      );
    } catch {
      // ignore
    }
  }

  // 3. Clear app caches so latest assets load cleanly (preserve font caches & localStorage logins!)
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((k) => !k.includes('google-fonts') && !k.includes('gstatic-fonts'))
          .map((k) => window.caches.delete(k)),
      );
    } catch {
      // ignore
    }
  }

  // 4. Reload with clean cache-busting param so the browser loads the brand-new deploy immediately
  if (typeof window !== 'undefined') {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('appv', latestBuildId || String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  }
}

export function useAppUpdate() {
  const [state, setState] = useState<{ needRefresh: boolean; latestBuildId: string | null }>({
    needRefresh: needRefreshFlag,
    latestBuildId,
  });

  useEffect(() => {
    const onChange = () => setState({ needRefresh: needRefreshFlag, latestBuildId });
    listeners.add(onChange);
    onChange();

    // Check automatically right after initial paint, when returning to app/tab, and every 2 minutes
    const initTimer = window.setTimeout(() => {
      void checkForNewBuild(true);
    }, 1500);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForNewBuild(false);
      }
    }, 120_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkForNewBuild(false);
      }
    };
    const onFocus = () => {
      void checkForNewBuild(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);

    return () => {
      listeners.delete(onChange);
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  return {
    needRefresh: state.needRefresh,
    latestBuildId: state.latestBuildId,
    currentBuildId: CLIENT_BUILD_ID,
    applyUpdate: applyAppUpdateAndReload,
  };
}
