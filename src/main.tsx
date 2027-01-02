import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { initPWAInstallListener } from './hooks/usePWAInstall';
import {
  checkForNewBuild,
  markAppUpdateAvailable,
  registerAppUpdateController,
} from './hooks/useAppUpdate';
import App from './App.tsx';
import './index.css';

// Clean up transient update reload query param without triggering navigation
try {
  const url = new URL(window.location.href);
  if (url.searchParams.has('appv')) {
    url.searchParams.delete('appv');
    window.history.replaceState({}, '', url.toString());
  }
} catch {
  // ignore
}

initPWAInstallListener();

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    markAppUpdateAvailable();
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    const triggerCheck = () => {
      void registration.update().catch(() => {});
      void checkForNewBuild(false);
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerCheck();
      }
    });
    window.addEventListener('focus', triggerCheck);
    window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        triggerCheck();
      }
    }, 120_000);
  },
});

registerAppUpdateController(updateSW);

createRoot(document.getElementById('root')!).render(<App />);
