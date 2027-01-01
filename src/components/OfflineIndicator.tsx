import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC<{ isKm: boolean }> = ({ isKm }) => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[82px] left-3 z-[60] flex items-center gap-2 rounded-lg border border-amber-400/50 bg-[#0F172A] px-3 py-2 text-xs font-bold text-amber-300 shadow-lg sm:bottom-5 sm:left-5"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>{isKm ? 'គ្មានអ៊ីនធឺណិត — កំពុងប្រើទិន្នន័យរក្សាទុក' : 'Offline — Using cached data'}</span>
    </div>
  );
};
