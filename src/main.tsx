import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { initPWAInstallListener } from './hooks/usePWAInstall';
import { markAppUpdateAvailable, registerAppUpdateController } from './hooks/useAppUpdate';
import App from './App.tsx';
import './index.css';

initPWAInstallListener();

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    markAppUpdateAvailable();
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    // Check for a fresh app build whenever the user returns to the app/tab
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void registration.update().catch(() => {});
      }
    });
  },
});

registerAppUpdateController(updateSW);

createRoot(document.getElementById('root')!).render(<App />);
