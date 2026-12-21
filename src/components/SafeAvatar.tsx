import React, { useEffect, useState } from 'react';

interface SafeAvatarProps {
  src?: string | null;
  telegramHandle?: string | null;
  alt: string;
  className: string;
  fallback: React.ReactNode;
}

function cleanHandle(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
    .replace(/^@+/, '')
    .split(/[/?#]/)[0]
    ?.trim();
  if (!cleaned || !/^[a-zA-Z0-9_]{3,32}$/.test(cleaned)) return null;
  return cleaned;
}

/**
 * Resilient avatar renderer that never displays a broken <img> icon.
 * If a Telegram CDN URL expires (e.g. cdn*.telesco.pe token TTL), it automatically
 * retries the server-side `/api/telegram/avatar/:username` proxy once before showing
 * the clean fallback element.
 */
export const SafeAvatar: React.FC<SafeAvatarProps> = ({
  src,
  telegramHandle,
  alt,
  className,
  fallback,
}) => {
  const normalizedHandle = cleanHandle(telegramHandle);
  const proxyUrl = normalizedHandle
    ? `/api/telegram/avatar/${encodeURIComponent(normalizedHandle)}`
    : null;

  const initialSrc = (() => {
    const trimmed = (src ?? '').trim();
    if (trimmed) return trimmed;
    return proxyUrl ?? '';
  })();

  const [currentSrc, setCurrentSrc] = useState<string>(initialSrc);
  const [triedProxy, setTriedProxy] = useState<boolean>(
    Boolean(!src && proxyUrl),
  );
  const [failed, setFailed] = useState<boolean>(!initialSrc);

  useEffect(() => {
    const trimmed = (src ?? '').trim();
    const next = trimmed || proxyUrl || '';
    setCurrentSrc(next);
    setTriedProxy(Boolean(!trimmed && proxyUrl));
    setFailed(!next);
  }, [src, proxyUrl]);

  if (failed || !currentSrc) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!triedProxy && proxyUrl && currentSrc !== proxyUrl) {
          setTriedProxy(true);
          setCurrentSrc(proxyUrl);
          return;
        }
        setFailed(true);
      }}
      className={className}
    />
  );
};
