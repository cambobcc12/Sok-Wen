import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

interface PWAState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
}

const listeners = new Set<() => void>();
let initialized = false;

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(ua);
}

let state: PWAState = {
  deferredPrompt: null,
  isInstalled: false,
  isIOS: false,
};

function notify() {
  listeners.forEach((fn) => fn());
}

/**
 * Attaches global `beforeinstallprompt` and `appinstalled` listeners once at app startup
 * so Chromium install prompts are never missed even if the user interacts immediately.
 */
export function initPWAInstallListener(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  state = {
    deferredPrompt: state.deferredPrompt,
    isInstalled: detectStandalone(),
    isIOS: detectIOS(),
  };

  const handleBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    state = {
      ...state,
      deferredPrompt: e as BeforeInstallPromptEvent,
    };
    notify();
  };

  const handleAppInstalled = () => {
    state = {
      ...state,
      isInstalled: true,
      deferredPrompt: null,
    };
    notify();
  };

  const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
  const handleDisplayModeChange = (e: MediaQueryListEvent) => {
    if (e.matches) {
      state = {
        ...state,
        isInstalled: true,
        deferredPrompt: null,
      };
      notify();
    }
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
  mediaQuery?.addEventListener?.('change', handleDisplayModeChange);
}

export async function triggerDirectInstall(): Promise<InstallOutcome> {
  const promptEvent = state.deferredPrompt;
  if (!promptEvent) return 'unavailable';

  await promptEvent.prompt();
  const { outcome } = await promptEvent.userChoice;

  if (outcome === 'accepted') {
    state = {
      ...state,
      isInstalled: true,
      deferredPrompt: null,
    };
    notify();
    return 'accepted';
  }

  state = {
    ...state,
    deferredPrompt: null,
  };
  notify();
  return 'dismissed';
}

export function usePWAInstall() {
  const [snapshot, setSnapshot] = useState<PWAState>(() => {
    initPWAInstallListener();
    return state;
  });

  useEffect(() => {
    initPWAInstallListener();
    const onChange = () => setSnapshot({ ...state });
    listeners.add(onChange);
    setSnapshot({ ...state });
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return {
    isInstallable: Boolean(snapshot.deferredPrompt),
    isInstalled: snapshot.isInstalled,
    isIOS: snapshot.isIOS,
    install: triggerDirectInstall,
  };
}
