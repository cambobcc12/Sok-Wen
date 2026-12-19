import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { KHQRPayError } from 'khqrpay';
import {
  canSafelyCancelExpiredPayment,
  createKhqrWebhookHandler,
  createOrderKhqrPayment,
  FileKhqrOrderStore,
  getKhqrRuntimeConfig,
  retrieveKhqrPayment,
  retrieveKhqrUsage,
  simulateKhqrPaymentStatus,
} from './server/khqrpay.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 3000);

interface VerifyResponse {
  ok: boolean;
  live: boolean;
  nickname?: string;
  extra?: string;
  avatarUrl?: string;
  source: string;
  messageKm: string;
  messageEn: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#([0-9]+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)));
}

function extractTelegramHandle(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
    .replace(/^@+/, '')
    .split(/[/?#]/)[0]
    ?.trim();
  if (!cleaned || !/^[a-zA-Z0-9_]{3,32}$/.test(cleaned)) return null;
  return cleaned;
}

function extractTikTokHandle(raw: string): string | null {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/tiktok\.com\/@([a-zA-Z0-9._-]{2,32})/i);
  if (urlMatch?.[1]) return urlMatch[1];
  const bare = trimmed.replace(/^@+/, '');
  if (/^[a-zA-Z0-9._]{2,32}$/.test(bare)) return bare;
  return null;
}

const TELEGRAM_CACHE_TTL_MS = 15 * 60 * 1000;
const TELEGRAM_CACHE_MAX = 500;
const telegramProfileCache = new Map<string, { value: VerifyResponse; expiresAt: number }>();

function getCachedTelegramProfile(handle: string): VerifyResponse | null {
  const key = handle.toLowerCase();
  const hit = telegramProfileCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    telegramProfileCache.delete(key);
    return null;
  }
  return hit.value;
}

function setCachedTelegramProfile(handle: string, value: VerifyResponse): void {
  const key = handle.toLowerCase();
  if (telegramProfileCache.size >= TELEGRAM_CACHE_MAX && !telegramProfileCache.has(key)) {
    const oldestKey = telegramProfileCache.keys().next().value;
    if (oldestKey) telegramProfileCache.delete(oldestKey);
  }
  telegramProfileCache.set(key, { value, expiresAt: Date.now() + TELEGRAM_CACHE_TTL_MS });
}

function parseTelegramProfileHtml(html: string, handle: string): VerifyResponse | null {
  const titleDivMatch = html.match(
    /<div class="tgme_page_title"[^>]*>([\s\S]*?)<\/div>/i,
  );
  const ogTitleMatch =
    html.match(/<meta\s+[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["']/i) ??
    html.match(/<meta\s+[^>]*content=["']([^"']*)["'][^>]*property=["']og:title["']/i) ??
    html.match(/<meta\s+[^>]*name=["']twitter:title["'][^>]*content=["']([^"']*)["']/i);
  const ogImgMatch =
    html.match(/<meta\s+[^>]*property=["']og:image["'][^>]*content=["']([^"']*)["']/i) ??
    html.match(/<meta\s+[^>]*content=["']([^"']*)["'][^>]*property=["']og:image["']/i);

  const rawTitle = ogTitleMatch?.[1]?.trim()
    ? ogTitleMatch[1].trim()
    : titleDivMatch?.[1]
      ? titleDivMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      : '';
  const nickname = decodeHtmlEntities(rawTitle).trim();

  // Telegram's edge nodes sometimes return a bare "Telegram: Contact @handle" page with no og:title
  if (
    !nickname ||
    /^Telegram:\s*Contact\s*@/i.test(nickname) ||
    nickname.toLowerCase() === 'telegram'
  ) {
    return null;
  }

  const safeAvatar =
    ogImgMatch?.[1] &&
    /^https:\/\/cdn[0-9]*\.telesco\.pe\//i.test(ogImgMatch[1])
      ? ogImgMatch[1]
      : undefined;

  return {
    ok: true,
    live: true,
    nickname,
    extra: `@${handle}`,
    avatarUrl: safeAvatar,
    source: 'Telegram Live',
    messageKm: `បានទាញឈ្មោះពិតពី Telegram (@${handle}) រួចរាល់។`,
    messageEn: `Live name verified from Telegram (@${handle}).`,
  };
}

async function verifyTelegram(raw: string): Promise<VerifyResponse> {
  const handle = extractTelegramHandle(raw);
  if (!handle) {
    return {
      ok: false,
      live: false,
      source: 'Telegram Public',
      messageKm: 'សូមបញ្ចូល Telegram Username ត្រឹមត្រូវ (ឧ. @durov ឬ @username)',
      messageEn: 'Enter a valid Telegram username (e.g. @durov).',
    };
  }

  const cached = getCachedTelegramProfile(handle);
  if (cached) return cached;

  const hosts = [
    'https://t.me',
    'https://telegram.me',
    'https://t.me',
    'https://telegram.me',
    'https://t.me',
    'https://telegram.me',
  ];
  let sawNetworkError = false;
  let sawOkHtml = false;

  for (let i = 0; i < hosts.length; i++) {
    const url = `${hosts[i]}/${encodeURIComponent(handle)}`;
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'text/html',
          'Cache-Control': 'no-cache',
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;
      sawOkHtml = true;
      const html = await res.text();
      const parsed = parseTelegramProfileHtml(html, handle);
      if (parsed) {
        setCachedTelegramProfile(handle, parsed);
        return parsed;
      }
    } catch {
      sawNetworkError = true;
    }
    if (i < hosts.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 180 + i * 110));
    }
  }

  if (!sawOkHtml && sawNetworkError) {
    return {
      ok: false,
      live: false,
      source: 'Telegram Public',
      messageKm: 'មិនអាចភ្ជាប់ទៅ Telegram បានទេនៅពេលនេះ។ សូមសាកម្តងទៀត។',
      messageEn: 'Could not reach Telegram right now. Please try again.',
    };
  }

  return {
    ok: false,
    live: false,
    source: 'Telegram Public',
    messageKm: `Telegram មិនទាន់ផ្ដល់ឈ្មោះ Public សម្រាប់ @${handle} ទេនៅពេលនេះ (អាចមកពី Telegram កំណត់ការទាញបណ្តោះអាសន្ន ឬគណនីបិទ Public)។ សូមចុច «ឆែកឈ្មោះ» ម្តងទៀត។`,
    messageEn: `Telegram did not return a public name for @${handle} right now (it may be temporarily throttled or private). Please tap Verify again.`,
  };
}

async function verifyGenshin(rawUid: string): Promise<VerifyResponse> {
  const uid = rawUid.trim();
  if (!/^[1-9][0-9]{8,9}$/.test(uid)) {
    return {
      ok: false,
      live: false,
      source: 'Enka.Network',
      messageKm: 'សូមបញ្ចូល Genshin UID 9–10 ខ្ទង់ត្រឹមត្រូវ (ឧ. 800000000)។',
      messageEn: 'Enter a valid 9–10 digit Genshin Impact UID.',
    };
  }

  try {
    const res = await fetch(`https://enka.network/api/uid/${uid}/?info`, {
      headers: {
        'User-Agent': 'SakuraTopUp/1.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (res.status === 404) {
      return {
        ok: false,
        live: false,
        source: 'Enka.Network',
        messageKm: `រកមិនឃើញ UID ${uid} ក្នុងប្រព័ន្ធ Genshin Impact ទេ។`,
        messageEn: `UID ${uid} was not found in Genshin Impact.`,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        live: false,
        source: 'Enka.Network',
        messageKm: 'Enka.Network កំពុងរវល់ ឬបិទបណ្តោះអាសន្ន។ សូមសាកម្តងទៀត។',
        messageEn: 'Enka.Network is temporarily unavailable. Please retry.',
      };
    }

    const data = (await res.json()) as {
      playerInfo?: { nickname?: string; level?: number };
    };
    const nickname = data.playerInfo?.nickname?.trim();
    if (!nickname) {
      return {
        ok: false,
        live: false,
        source: 'Enka.Network',
        messageKm: `រកមិនឃើញឈ្មោះអ្នកលេងសម្រាប់ UID ${uid}។`,
        messageEn: `No player nickname returned for UID ${uid}.`,
      };
    }

    return {
      ok: true,
      live: true,
      nickname,
      extra: typeof data.playerInfo?.level === 'number' ? `AR ${data.playerInfo.level}` : undefined,
      source: 'Enka.Network Live',
      messageKm: 'បានទាញឈ្មោះពិតពី Genshin Impact (Enka.Network)។',
      messageEn: 'Live player name verified via Enka.Network.',
    };
  } catch {
    return {
      ok: false,
      live: false,
      source: 'Enka.Network',
      messageKm: 'មិនអាចភ្ជាប់ទៅ Enka.Network បានទេនៅពេលនេះ។',
      messageEn: 'Could not reach Enka.Network right now.',
    };
  }
}

async function verifyTikTok(raw: string): Promise<VerifyResponse> {
  const handle = extractTikTokHandle(raw);
  if (!handle) {
    return {
      ok: false,
      live: false,
      source: 'TikTok oEmbed',
      messageKm: 'សូមបញ្ចូល Link ឬ @username TikTok ត្រឹមត្រូវ (ឧ. @tiktok)។',
      messageEn: 'Enter a valid TikTok profile URL or @username.',
    };
  }

  try {
    const profileUrl = `https://www.tiktok.com/@${encodeURIComponent(handle)}`;
    const res = await fetch(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(profileUrl)}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SakuraTopUpVerifier/1.0)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      },
    );

    if (res.ok) {
      const data = (await res.json()) as {
        author_name?: string;
        author_unique_id?: string;
        title?: string;
      };
      const nickname = (data.author_name ?? data.title ?? '').trim();
      if (nickname) {
        return {
          ok: true,
          live: true,
          nickname,
          extra: data.author_unique_id ? `@${data.author_unique_id}` : `@${handle}`,
          source: 'TikTok Live',
          messageKm: `បានទាញឈ្មោះពិតពី TikTok (@${handle})។`,
          messageEn: `Live profile name verified from TikTok (@${handle}).`,
        };
      }
    }

    return {
      ok: false,
      live: false,
      source: 'TikTok oEmbed',
      messageKm: `រកមិនឃើញគណនី TikTok @${handle} ឬគណនីបិទ Private។`,
      messageEn: `TikTok account @${handle} not found or is private.`,
    };
  } catch {
    return {
      ok: false,
      live: false,
      source: 'TikTok oEmbed',
      messageKm: 'មិនអាចភ្ជាប់ទៅ TikTok បានទេនៅពេលនេះ។',
      messageEn: 'Could not reach TikTok right now.',
    };
  }
}

async function verifyRoblox(rawUsername: string): Promise<VerifyResponse> {
  const username = rawUsername.trim().replace(/^@+/, '');
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    return {
      ok: false,
      live: false,
      source: 'Roblox Public API',
      messageKm: 'សូមបញ្ចូល Roblox Username ត្រឹមត្រូវ (3–20 តួអក្សរ)។',
      messageEn: 'Enter a valid Roblox username (3–20 characters).',
    };
  }

  try {
    const res = await fetch('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      return {
        ok: false,
        live: false,
        source: 'Roblox Public API',
        messageKm: 'Roblox API កំពុងរវល់។ សូមសាកម្តងទៀត។',
        messageEn: 'Roblox API is temporarily busy. Please retry.',
      };
    }

    const data = (await res.json()) as {
      data?: Array<{ id: number; name: string; displayName: string }>;
    };
    const match = data.data?.[0];
    if (!match) {
      return {
        ok: false,
        live: false,
        source: 'Roblox Public API',
        messageKm: `រកមិនឃើញគណនី Roblox "${username}" ទេ។`,
        messageEn: `Roblox username "${username}" was not found.`,
      };
    }

    return {
      ok: true,
      live: true,
      nickname: match.displayName,
      extra: `@${match.name} · ID ${match.id}`,
      source: 'Roblox Live',
      messageKm: 'បានទាញឈ្មោះពិតពី Roblox Official API។',
      messageEn: 'Live nickname verified from Roblox API.',
    };
  } catch {
    return {
      ok: false,
      live: false,
      source: 'Roblox Public API',
      messageKm: 'មិនអាចភ្ជាប់ទៅ Roblox API បានទេ។',
      messageEn: 'Could not reach Roblox API right now.',
    };
  }
}

async function verifyViaIsanApi(
  route: 'ml' | 'ff' | 'valo',
  label: string,
  playerId: string,
  serverId: string,
): Promise<VerifyResponse | null> {
  try {
    const query =
      route === 'ml'
        ? `id=${encodeURIComponent(playerId)}&server=${encodeURIComponent(serverId)}`
        : `id=${encodeURIComponent(playerId)}`;
    const res = await fetch(`https://api.isan.eu.org/nickname/${route}?${query}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SakuraTopUpVerifier/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });

    const text = await res.text();
    if (!text.trim().startsWith('{')) {
      // Upstream worker returned plain error (e.g. Cloudflare 1101 on nonexistent ID/zone)
      return {
        ok: false,
        live: false,
        source: `${label} Live`,
        messageKm: `រកមិនឃើញគណនី ${label} សម្រាប់ ID ${playerId}${serverId ? ` (${serverId})` : ''} ទេ។ សូមពិនិត្យលេខឡើងវិញ។`,
        messageEn: `${label} account not found for ID ${playerId}${serverId ? ` (${serverId})` : ''}. Please double-check.`,
      };
    }

    const data = JSON.parse(text) as {
      success?: boolean;
      name?: string;
      country?: string;
      message?: string;
    };

    const nickname = typeof data.name === 'string' ? data.name.trim() : '';
    if (data.success && nickname) {
      const parts: string[] = [];
      if (route === 'ml' && serverId) parts.push(`ID ${playerId} (${serverId})`);
      else if (route === 'ff') parts.push(`UID ${playerId}`);
      if (data.country) parts.push(data.country);
      return {
        ok: true,
        live: true,
        nickname,
        extra: parts.length > 0 ? parts.join(' · ') : undefined,
        source: `${label} Live`,
        messageKm: `បានទាញឈ្មោះពិតពី ${label} រួចរាល់។`,
        messageEn: `Live player nickname verified from ${label}.`,
      };
    }

    // Some Free Fire lookups return { success: true } without "name" when ID doesn't exist
    if (data.success === false || !nickname) {
      return {
        ok: false,
        live: false,
        source: `${label} Live`,
        messageKm: `រកមិនឃើញឈ្មោះ ${label} សម្រាប់ ID ${playerId}${serverId ? ` (${serverId})` : ''} ទេ។`,
        messageEn: `No ${label} player name found for ID ${playerId}${serverId ? ` (${serverId})` : ''}.`,
      };
    }

    return null;
  } catch {
    return null;
  }
}

async function verifyViaCekIdFallback(
  gameKey: 'mobile-legends' | 'free-fire',
  label: string,
  playerId: string,
  serverId: string,
): Promise<VerifyResponse | null> {
  try {
    const typeName = gameKey === 'mobile-legends' ? 'mobile_legends' : 'free_fire';
    const qs =
      gameKey === 'mobile-legends'
        ? `type_name=${typeName}&userId=${encodeURIComponent(playerId)}&zoneId=${encodeURIComponent(serverId)}`
        : `type_name=${typeName}&userId=${encodeURIComponent(playerId)}`;
    const res = await fetch(`https://api-cek-id-game-ten.vercel.app/api/check-id-game?${qs}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      status?: boolean;
      data?: { username?: string };
      message?: string;
    };
    const nickname = data.data?.username?.trim();
    if (data.status && nickname) {
      return {
        ok: true,
        live: true,
        nickname,
        extra: serverId ? `ID ${playerId} (${serverId})` : `UID ${playerId}`,
        source: `${label} Live`,
        messageKm: `បានទាញឈ្មោះពិតពី ${label} រួចរាល់។`,
        messageEn: `Live player nickname verified from ${label}.`,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function verifyViaRapidApiOrHonestNotice(
  gameKey: 'mobile-legends' | 'free-fire' | 'pubgm-global' | 'valorant',
  label: string,
  playerId: string,
  serverId: string,
): Promise<VerifyResponse> {
  // 1. Try free public api.isan.eu.org endpoint first for MLBB, Free Fire & Valorant
  if (gameKey === 'mobile-legends' || gameKey === 'free-fire' || gameKey === 'valorant') {
    const route =
      gameKey === 'mobile-legends' ? 'ml' : gameKey === 'free-fire' ? 'ff' : 'valo';
    const isanResult = await verifyViaIsanApi(route, label, playerId, serverId);
    if (isanResult && isanResult.ok) return isanResult;

    // 1b. Secondary free fallback for MLBB / Free Fire when api.isan.eu.org returns 1101 or no name
    if (gameKey === 'mobile-legends' || gameKey === 'free-fire') {
      const cekResult = await verifyViaCekIdFallback(gameKey, label, playerId, serverId);
      if (cekResult && cekResult.ok) return cekResult;
    }

    const apiKeyPresent = Boolean(process.env.RAPIDAPI_GAME_CHECK_KEY?.trim());
    if (isanResult && !apiKeyPresent) return isanResult;
  }

  // 2. Optional RapidAPI fallback (needed for PUBG Mobile or commercial rate limits)
  const apiKey = process.env.RAPIDAPI_GAME_CHECK_KEY?.trim();
  const apiHost = process.env.RAPIDAPI_GAME_CHECK_HOST?.trim();

  if (apiKey && apiHost && /^[a-z0-9.-]+\.rapidapi\.com$/i.test(apiHost)) {
    try {
      const pathPart =
        gameKey === 'mobile-legends'
          ? `/game-id-checker/mobile-legends/${encodeURIComponent(playerId)}/${encodeURIComponent(serverId)}`
          : `/game-id-checker/${gameKey}/${encodeURIComponent(playerId)}`;
      const res = await fetch(`https://${apiHost}${pathPart}`, {
        headers: {
          'x-rapidapi-key': apiKey,
          'x-rapidapi-host': apiHost,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) {
        const payload = (await res.json()) as {
          username?: string;
          nickname?: string;
          data?: { username?: string; nickname?: string; name?: string };
        };
        const found =
          payload.username ??
          payload.nickname ??
          payload.data?.username ??
          payload.data?.nickname ??
          payload.data?.name;
        if (found) {
          return {
            ok: true,
            live: true,
            nickname: String(found).trim(),
            extra: serverId ? `ID ${playerId} (${serverId})` : `ID ${playerId}`,
            source: `${label} Live`,
            messageKm: `បានទាញឈ្មោះពិតពី ${label}។`,
            messageEn: `Live nickname verified from ${label}.`,
          };
        }
      }
      return {
        ok: false,
        live: false,
        source: label,
        messageKm: `រកមិនឃើញឈ្មោះ ${label} សម្រាប់ ID នេះទេ។`,
        messageEn: `No ${label} nickname found for this ID.`,
      };
    } catch {
      return {
        ok: false,
        live: false,
        source: label,
        messageKm: `មិនអាចភ្ជាប់ទៅ API ផ្ទៀងផ្ទាត់ ${label} បានទេនៅពេលនេះ។`,
        messageEn: `Could not reach the ${label} lookup API right now.`,
      };
    }
  }

  return {
    ok: false,
    live: false,
    source: `${label} (Needs API Key)`,
    messageKm: `បច្ចុប្បន្ន Telegram, Mobile Legends, Free Fire, Valorant, Genshin, TikTok និង Roblox អាចឆែកឈ្មោះពិតផ្ទាល់បានទាំងអស់! សម្រាប់ ${label} សូមបន្ថែម RAPIDAPI_GAME_CHECK_KEY ក្នុង Secrets។`,
    messageEn: `Live verification works free for Telegram, Mobile Legends, Free Fire, Valorant, Genshin, TikTok, and Roblox. For ${label}, add RAPIDAPI_GAME_CHECK_KEY in Secrets.`,
  };
}

const require = createRequire(import.meta.url);
const firebaseAppletConfig = require('./firebase-applet-config.json') as {
  apiKey?: string;
};

const ADMIN_ALLOWLIST = new Set([
  'rokikacambo@gmail.com',
  'swen93562@gmail.com',
  'rovistarbot@gmail.com',
]);

type OrderStatusValue = 'confirmed' | 'pending' | 'checking' | 'completed';

interface StoredOrderStatus {
  id: string;
  productTitle: string;
  packageLabel: string;
  playerId: string;
  serverId?: string;
  verifiedName?: string;
  telegramUsername: string;
  buyerName?: string;
  quantity: number;
  totalUsd: number;
  paymentMethod: string;
  status: OrderStatusValue;
  telegramMessageId?: number;
  telegramChatId?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

const DATA_DIR = path.resolve(__dirname, '.data');
const ORDERS_FILE = path.resolve(DATA_DIR, 'orders-status.json');
const WEBHOOK_SECRET =
  process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ||
  crypto.randomBytes(24).toString('hex');

const orderStore = new Map<string, StoredOrderStatus>();

function loadOrdersStore(): void {
  try {
    if (!fs.existsSync(ORDERS_FILE)) return;
    const raw = fs.readFileSync(ORDERS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, StoredOrderStatus>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v.id === 'string' && typeof v.status === 'string') {
          orderStore.set(k, v);
        }
      }
    }
  } catch (err) {
    console.error('Could not read orders-status.json:', err);
  }
}

function saveOrdersStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const obj: Record<string, StoredOrderStatus> = {};
    // Cap stored entries to keep file compact
    const entries = Array.from(orderStore.entries()).slice(-500);
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    fs.writeFileSync(ORDERS_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (err) {
    console.error('Could not persist orders-status.json:', err);
  }
}

loadOrdersStore();

function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeOrderId(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{3,64}$/.test(s)) return null;
  return s;
}

function getTelegramConfig(): { token: string; chatId: string; configured: boolean } {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() ?? '';
  return {
    token,
    chatId,
    configured: Boolean(token && chatId),
  };
}

function buildOrderTelegramMessage(order: StoredOrderStatus): {
  text: string;
  replyMarkup?: {
    inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
  };
} {
  const tgHandle = order.telegramUsername.startsWith('@')
    ? order.telegramUsername
    : `@${order.telegramUsername}`;
  const cleanHandle = tgHandle.replace(/^@+/, '');
  const idDisplay = order.serverId
    ? `${order.playerId} (${order.serverId})`
    : order.playerId;

  const statusHeader =
    order.status === 'completed'
      ? '✅ <b>User ម្នាក់នេះអ្នកបានទិញឱ្យរួចហើយ (រួចរាល់)</b>'
      : order.status === 'checking'
        ? '⏳ <b>ស្ថានភាព៖ ទំនិញរបស់អ្នកកំពុងទិញ / ត្រួតពិនិត្យ</b>'
        : '🛒 <b>មានការបញ្ជាទិញថ្មី! សូមទិញឱ្យភ្ញៀវ</b>';

  const lines = [
    statusHeader,
    '━━━━━━━━━━━━━━━━━━━━',
    `🆔 លេខបញ្ជាទិញ៖ <code>${escapeHtml(order.id)}</code>`,
    `🎮 ទំនិញ៖ <b>${escapeHtml(order.productTitle)}</b>`,
    `💎 កញ្ចប់/ពេជ្រ៖ <b>${escapeHtml(order.packageLabel)}</b> × ${Number(order.quantity)}`,
    `💰 តម្លៃសរុប៖ <b>$${Number(order.totalUsd).toFixed(2)}</b> (${escapeHtml(order.paymentMethod.toUpperCase())})`,
    `🎯 ID របស់ភ្ញៀវ៖ <code>${escapeHtml(idDisplay)}</code>`,
  ];
  if (order.verifiedName) {
    lines.push(`👤 ឈ្មោះក្នុងហ្គេម៖ <b>${escapeHtml(order.verifiedName)}</b>`);
  }
  if (order.buyerName) {
    lines.push(`🧾 អ្នកបញ្ជាទិញ៖ ${escapeHtml(order.buyerName)}`);
  }
  lines.push(
    `📲 Telegram ភ្ញៀវ៖ <a href="https://t.me/${encodeURIComponent(cleanHandle)}">${escapeHtml(tgHandle)}</a>`,
    '━━━━━━━━━━━━━━━━━━━━',
  );

  if (order.status === 'completed') {
    lines.push('🎉 បានបញ្ចប់ការទិញឱ្យភ្ញៀវរួចរាល់ — កុំឱ្យច្រឡំជាមួយភ្ញៀវផ្សេង!');
    return { text: lines.join('\n') };
  }

  const buttons: Array<Array<{ text: string; callback_data: string }>> = [];
  if (order.status === 'checking') {
    lines.push('🚚 នៅលើ Website ភ្ញៀវ៖ កំពុងបង្ហាញ «ទំនិញរបស់អ្នកកំពុងត្រួតពិនិត្យ» (ឡានឈប់ពាក់កណ្តាលផ្លូវ)');
    buttons.push([
      { text: '✅ រួចរាល់ (បានទិញឱ្យភ្ញៀវរួច)', callback_data: `done:${order.id}` },
    ]);
  } else {
    lines.push('👇 សូមចម្លង ID ខាងលើទៅទិញឱ្យភ្ញៀវ រួចចុចប៊ូតុងខាងក្រោម៖');
    buttons.push([
      { text: '⏳ ទំនិញរបស់អ្នកកំពុងទិញ', callback_data: `checking:${order.id}` },
    ]);
    buttons.push([
      { text: '✅ រួចរាល់', callback_data: `done:${order.id}` },
    ]);
  }

  return {
    text: lines.join('\n'),
    replyMarkup: { inline_keyboard: buttons },
  };
}

async function telegramApiCall(
  token: string,
  method: string,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; result?: unknown; description?: string }> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  return (await res.json()) as { ok: boolean; result?: unknown; description?: string };
}

async function updateOrderAndSyncTelegram(
  orderId: string,
  nextStatus: 'checking' | 'completed',
): Promise<StoredOrderStatus | null> {
  const order = orderStore.get(orderId);
  if (!order) return null;
  if (order.status === 'completed' && nextStatus === 'checking') {
    return order; // Keep completed orders terminal
  }
  order.status = nextStatus;
  order.updatedAtIso = new Date().toISOString();
  orderStore.set(orderId, order);
  saveOrdersStore();

  const { token } = getTelegramConfig();
  if (token && order.telegramChatId && order.telegramMessageId) {
    const built = buildOrderTelegramMessage(order);
    try {
      await telegramApiCall(token, 'editMessageText', {
        chat_id: order.telegramChatId,
        message_id: order.telegramMessageId,
        text: built.text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        reply_markup: built.replyMarkup ?? { inline_keyboard: [] },
      });
    } catch (err) {
      console.error('Failed to edit Telegram message:', err);
    }
  }
  return order;
}

async function processTelegramCallbackQuery(callbackQuery: {
  id?: string;
  data?: string;
  from?: { id?: number };
  message?: { chat?: { id?: number | string }; message_id?: number };
}): Promise<void> {
  const { token, chatId } = getTelegramConfig();
  if (!token) return;

  const data = String(callbackQuery.data ?? '');
  const cbId = String(callbackQuery.id ?? '');
  const incomingChatId = String(callbackQuery.message?.chat?.id ?? '');

  // Verify button click comes from the configured admin chat when set
  if (chatId && incomingChatId && incomingChatId !== chatId) {
    await telegramApiCall(token, 'answerCallbackQuery', {
      callback_query_id: cbId,
      text: 'គ្មានសិទ្ធិគ្រប់គ្រងការបញ្ជាទិញនេះទេ។',
      show_alert: true,
    }).catch(() => {});
    return;
  }

  const [action, rawOrderId] = data.split(':');
  const orderId = safeOrderId(rawOrderId);
  if (!orderId || (action !== 'checking' && action !== 'done')) {
    return;
  }

  const targetStatus: 'checking' | 'completed' =
    action === 'done' ? 'completed' : 'checking';

  const existing = orderStore.get(orderId);
  if (!existing) {
    await telegramApiCall(token, 'answerCallbackQuery', {
      callback_query_id: cbId,
      text: `រកមិនឃើញលេខបញ្ជាទិញ ${orderId} ទេ។`,
      show_alert: true,
    }).catch(() => {});
    return;
  }

  if (callbackQuery.message?.message_id) {
    existing.telegramMessageId = callbackQuery.message.message_id;
  }
  if (incomingChatId) {
    existing.telegramChatId = incomingChatId;
  }

  await updateOrderAndSyncTelegram(orderId, targetStatus);

  await telegramApiCall(token, 'answerCallbackQuery', {
    callback_query_id: cbId,
    text:
      targetStatus === 'completed'
        ? `✅ ${orderId}: បានបញ្ជាក់រួចរាល់!`
        : `⏳ ${orderId}: បានប្តូរទៅ «កំពុងត្រួតពិនិត្យ»`,
    show_alert: false,
  }).catch(() => {});
}

// Verify Firebase ID token via Google Identity Toolkit without requiring IAM Admin SDK
async function verifyAdminRequest(
  req: express.Request,
): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  const authHeader = String(req.headers.authorization ?? '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();
  if (!idToken) {
    return { ok: false, status: 401, error: 'Missing Authorization Bearer token' };
  }
  const apiKey = firebaseAppletConfig.apiKey;
  if (!apiKey) {
    return { ok: false, status: 500, error: 'Firebase API key unavailable' };
  }
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(7000),
      },
    );
    if (!res.ok) {
      return { ok: false, status: 401, error: 'Invalid or expired sign-in token' };
    }
    const payload = (await res.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    const email = String(user?.email ?? '').trim().toLowerCase();
    if (!user?.emailVerified || !ADMIN_ALLOWLIST.has(email)) {
      return { ok: false, status: 403, error: 'Forbidden: verified admin email required' };
    }
    return { ok: true, email };
  } catch {
    return { ok: false, status: 500, error: 'Auth verification failed' };
  }
}

// Lightweight background long-polling when TELEGRAM_BOT_TOKEN is configured and no webhook is active
let telegramPollingActive = false;
async function maybeStartTelegramPolling(): Promise<void> {
  const { token } = getTelegramConfig();
  if (!token || telegramPollingActive) return;

  try {
    const info = (await telegramApiCall(token, 'getWebhookInfo', {})) as {
      ok: boolean;
      result?: { url?: string };
    };
    if (info.ok && info.result?.url) {
      // A webhook is already configured — do not compete with getUpdates
      console.log('Telegram Bot webhook is active; skipping long-polling.');
      return;
    }
  } catch {
    return;
  }

  telegramPollingActive = true;
  let offset = 0;
  console.log('Telegram Bot long-polling enabled for inline order buttons.');

  const loop = async () => {
    while (telegramPollingActive) {
      try {
        const res = await fetch(
          `https://api.telegram.org/bot${token}/getUpdates?timeout=25&offset=${offset}&allowed_updates=${encodeURIComponent(JSON.stringify(['callback_query']))}`,
          { signal: AbortSignal.timeout(32000) },
        );
        if (!res.ok) {
          await new Promise((r) => setTimeout(r, 5000));
          continue;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          result?: Array<{
            update_id: number;
            callback_query?: {
              id?: string;
              data?: string;
              from?: { id?: number };
              message?: { chat?: { id?: number | string }; message_id?: number };
            };
          }>;
        };
        if (data.ok && Array.isArray(data.result)) {
          for (const upd of data.result) {
            offset = Math.max(offset, upd.update_id + 1);
            if (upd.callback_query) {
              await processTelegramCallbackQuery(upd.callback_query);
            }
          }
        }
      } catch {
        await new Promise((r) => setTimeout(r, 4000));
      }
    }
  };

  void loop();
}

const khqrStore = new FileKhqrOrderStore(DATA_DIR);

async function dispatchTelegramForOrder(record: StoredOrderStatus): Promise<boolean> {
  const { token, chatId, configured } = getTelegramConfig();
  if (!configured) return false;
  const built = buildOrderTelegramMessage(record);
  const tgRes = await telegramApiCall(token, 'sendMessage', {
    chat_id: chatId,
    text: built.text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: built.replyMarkup,
  });
  if (tgRes.ok && tgRes.result && typeof tgRes.result === 'object') {
    const msgId = (tgRes.result as { message_id?: number }).message_id;
    if (typeof msgId === 'number') {
      record.telegramMessageId = msgId;
      record.telegramChatId = chatId;
      orderStore.set(record.id, record);
      saveOrdersStore();
    }
    return true;
  }
  return false;
}

async function startServer() {
  const app = express();

  // Requirement 1: Mount KHQRPay webhook with raw body parser BEFORE express.json()!
  app.post(
    '/api/webhooks/khqrpay',
    express.raw({ type: 'application/json', limit: '64kb' }),
    createKhqrWebhookHandler({
      store: khqrStore,
      getWebhookSecret: () => getKhqrRuntimeConfig().webhookSecret,
      expectedLivemode: () => getKhqrRuntimeConfig().expectedLivemode,
      onOrderPaid: async (paidOrder, payment) => {
        // Trigger Telegram fulfillment notification in background ONLY after verified payment.completed
        const nowIso = new Date().toISOString();
        const existing = orderStore.get(paidOrder.referenceId);
        const tgHandle = extractTelegramHandle(paidOrder.telegramUsername ?? '');
        const record: StoredOrderStatus = existing ?? {
          id: paidOrder.referenceId,
          productTitle: paidOrder.productTitle ?? 'Sakura Order',
          packageLabel: paidOrder.packageLabel ?? '',
          playerId: paidOrder.playerId ?? '',
          serverId: paidOrder.serverId,
          verifiedName: paidOrder.verifiedName,
          telegramUsername: tgHandle ? `@${tgHandle}` : '@customer',
          buyerName: paidOrder.buyerName,
          quantity: paidOrder.quantity ?? 1,
          totalUsd: Number(paidOrder.expectedAmount),
          paymentMethod: `KHQR (${payment.amount} ${payment.currency}${paidOrder.late ? ' · LATE' : ''})`,
          status: 'pending',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };
        orderStore.set(record.id, record);
        saveOrdersStore();
        await dispatchTelegramForOrder(record).catch((err) => {
          console.error('Telegram notification after KHQRPay payment failed:', err);
        });
      },
    }),
  );

  app.use(express.json({ limit: '64kb' }));

  app.post('/api/verify-account', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        productId?: string;
        playerId?: string;
        serverId?: string;
      };
      const productId = String(body.productId ?? '').trim().toLowerCase();
      const playerId = String(body.playerId ?? '').trim();
      const serverId = String(body.serverId ?? '').trim();

      if (!playerId) {
        res.status(400).json({
          ok: false,
          live: false,
          source: 'validation',
          messageKm: 'សូមបញ្ចូល ID ឬ @username មុនចុចឆែកឈ្មោះ។',
          messageEn: 'Please enter an ID or @username first.',
        });
        return;
      }

      // Check explicit product routes FIRST so @tiktok / @roblox handles aren't hijacked by Telegram
      if (productId === 'genshin') {
        res.json(await verifyGenshin(playerId));
        return;
      }

      if (productId === 'tiktok-boost' || productId === 'tiktok') {
        res.json(await verifyTikTok(playerId));
        return;
      }

      if (productId === 'roblox') {
        res.json(await verifyRoblox(playerId));
        return;
      }

      if (
        productId.includes('telegram') ||
        /t\.me\//i.test(playerId) ||
        (playerId.startsWith('@') &&
          productId !== 'mlbb' &&
          productId !== 'starlight-pass' &&
          productId !== 'free-fire' &&
          productId !== 'valorant' &&
          productId !== 'pubg')
      ) {
        const result = await verifyTelegram(playerId);
        res.json(result);
        return;
      }

      if (productId === 'mlbb' || productId === 'starlight-pass') {
        if (!/^[0-9]{5,15}$/.test(playerId) || !/^[0-9]{3,6}$/.test(serverId)) {
          res.json({
            ok: false,
            live: false,
            source: 'Mobile Legends',
            messageKm: 'សូមបញ្ចូល Player ID (លេខ 5–15 ខ្ទង់) និង Server/Zone ID (3–6 ខ្ទង់) ត្រឹមត្រូវ។',
            messageEn: 'Enter a valid numeric Player ID (5–15 digits) and Zone ID (3–6 digits).',
          });
          return;
        }
        res.json(
          await verifyViaRapidApiOrHonestNotice('mobile-legends', 'Mobile Legends', playerId, serverId),
        );
        return;
      }

      if (productId === 'free-fire') {
        if (!/^[0-9]{6,14}$/.test(playerId)) {
          res.json({
            ok: false,
            live: false,
            source: 'Free Fire',
            messageKm: 'សូមបញ្ចូល Free Fire UID ជាលេខ 6–14 ខ្ទង់។',
            messageEn: 'Enter a valid numeric Free Fire UID (6–14 digits).',
          });
          return;
        }
        res.json(
          await verifyViaRapidApiOrHonestNotice('free-fire', 'Free Fire', playerId, serverId),
        );
        return;
      }

      if (productId === 'pubg') {
        res.json({
          ok: false,
          live: false,
          source: 'Removed',
          messageKm: 'ហ្គេម PUBG Mobile ត្រូវបានដកចេញពីហាងហើយ។ សូមជ្រើសទំនិញផ្សេងដែលអាចផ្ទៀងផ្ទាត់ឈ្មោះបានផ្ទាល់។',
          messageEn: 'PUBG Mobile has been removed from the storefront. Please choose a live-verified product.',
        });
        return;
      }

      if (productId === 'valorant') {
        if (!/^.{2,24}#[a-zA-Z0-9]{2,8}$/.test(playerId)) {
          res.json({
            ok: false,
            live: false,
            source: 'Valorant',
            messageKm: 'សូមបញ្ចូល Riot ID ទម្រង់ Name#TAG (ឧ. Sakura#KH1)។',
            messageEn: 'Enter a valid Riot ID format like Name#TAG.',
          });
          return;
        }
        res.json(
          await verifyViaRapidApiOrHonestNotice('valorant', 'Valorant', playerId, serverId),
        );
        return;
      }

      // Generic email/contact validation for gift cards & pro apps
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(playerId);
      if (isEmail) {
        res.json({
          ok: true,
          live: false,
          nickname: playerId,
          source: 'Email Format',
          messageKm: 'ទម្រង់អ៊ីមែលត្រឹមត្រូវ (សម្រាប់ទទួលគណនី ឬកូដ)។ ដាក់ @username ប្រសិនបើចង់ឆែកឈ្មោះ Telegram ផ្ទាល់!',
          messageEn: 'Valid email format for delivery. Enter a Telegram @username to look up the real profile name!',
        });
        return;
      }

      res.json({
        ok: false,
        live: false,
        source: 'Validation',
        messageKm: 'សូមបញ្ចូលអ៊ីមែល ឬ Telegram @username ត្រឹមត្រូវ។',
        messageEn: 'Enter a valid email address or Telegram @username.',
      });
    } catch (err) {
      console.error('verify-account error:', err);
      res.status(500).json({
        ok: false,
        live: false,
        source: 'server',
        messageKm: 'មានបញ្ហាបណ្តោះអាសន្នក្នុងការផ្ទៀងផ្ទាត់។',
        messageEn: 'Temporary error while verifying account.',
      });
    }
  });

  // ── Telegram Bot Order Notification & Live Status Endpoints ──────────────────
  app.post('/api/telegram/notify-order', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const id = safeOrderId(body.id);
      const productTitle = String(body.productTitle ?? '').trim().slice(0, 120);
      const packageLabel = String(body.packageLabel ?? '').trim().slice(0, 120);
      const playerId = String(body.playerId ?? '').trim().slice(0, 80);
      const serverId = body.serverId ? String(body.serverId).trim().slice(0, 40) : undefined;
      const verifiedName = body.verifiedName
        ? String(body.verifiedName).trim().slice(0, 80)
        : undefined;
      const buyerName = body.buyerName ? String(body.buyerName).trim().slice(0, 100) : undefined;
      const rawTg = String(body.telegramUsername ?? '').trim().slice(0, 64);
      const tgHandle = extractTelegramHandle(rawTg);
      const quantity = Math.max(1, Math.min(20, Math.floor(Number(body.quantity ?? 1))));
      const totalUsd = Math.max(0, Math.min(10000, Number(body.totalUsd ?? 0)));
      const paymentMethod = String(body.paymentMethod ?? 'aba').trim().slice(0, 20);

      if (!id || !productTitle || !packageLabel || !playerId || !tgHandle) {
        res.status(400).json({
          ok: false,
          sent: false,
          error: 'Missing required order fields or valid Telegram username',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const record: StoredOrderStatus = {
        id,
        productTitle,
        packageLabel,
        playerId,
        serverId,
        verifiedName,
        telegramUsername: `@${tgHandle}`,
        buyerName,
        quantity,
        totalUsd,
        paymentMethod,
        status: 'pending',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      orderStore.set(id, record);
      saveOrdersStore();

      const { token, chatId, configured } = getTelegramConfig();
      if (!configured) {
        res.json({
          ok: true,
          sent: false,
          status: record.status,
          reason: 'telegram_not_configured',
        });
        return;
      }

      const built = buildOrderTelegramMessage(record);
      const tgRes = await telegramApiCall(token, 'sendMessage', {
        chat_id: chatId,
        text: built.text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        reply_markup: built.replyMarkup,
      });

      if (tgRes.ok && tgRes.result && typeof tgRes.result === 'object') {
        const msgId = (tgRes.result as { message_id?: number }).message_id;
        if (typeof msgId === 'number') {
          record.telegramMessageId = msgId;
          record.telegramChatId = chatId;
          orderStore.set(id, record);
          saveOrdersStore();
        }
        res.json({ ok: true, sent: true, status: record.status });
        return;
      }

      res.json({
        ok: true,
        sent: false,
        status: record.status,
        reason: tgRes.description ?? 'telegram_api_error',
      });
    } catch (err) {
      console.error('notify-order error:', err);
      res.status(500).json({ ok: false, sent: false, error: 'Failed to process order notification' });
    }
  });

  // Live order status lookup for Delivery Truck tracker on all receipts
  app.get('/api/orders/status', (req, res) => {
    const rawIds = String(req.query.ids ?? '').trim();
    if (!rawIds) {
      res.json({ ok: true, statuses: {} });
      return;
    }
    const ids = rawIds
      .split(',')
      .map((s) => safeOrderId(s))
      .filter((s): s is string => Boolean(s))
      .slice(0, 50);

    const statuses: Record<string, { status: OrderStatusValue; updatedAtIso: string }> = {};
    for (const id of ids) {
      const rec = orderStore.get(id);
      if (rec) {
        statuses[id] = {
          status: rec.status,
          updatedAtIso: rec.updatedAtIso,
        };
      }
    }
    res.json({ ok: true, statuses });
  });

  // Telegram Bot Webhook endpoint (handles inline keyboard button clicks)
  app.post('/api/telegram/webhook', async (req, res) => {
    try {
      const configuredSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
      if (configuredSecret) {
        const incomingSecret = String(req.headers['x-telegram-bot-api-secret-token'] ?? '');
        if (incomingSecret !== configuredSecret) {
          res.status(401).json({ ok: false });
          return;
        }
      }
      const update = (req.body ?? {}) as {
        callback_query?: {
          id?: string;
          data?: string;
          from?: { id?: number };
          message?: { chat?: { id?: number | string }; message_id?: number };
        };
      };
      if (update.callback_query) {
        await processTelegramCallbackQuery(update.callback_query);
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('telegram webhook error:', err);
      res.json({ ok: true });
    }
  });

  // Protected Admin endpoint: Telegram Bot status (never leaks token!)
  app.get('/api/admin/telegram-status', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const { token, chatId, configured } = getTelegramConfig();
    let webhookUrl = '';
    if (token) {
      try {
        const info = (await telegramApiCall(token, 'getWebhookInfo', {})) as {
          ok: boolean;
          result?: { url?: string };
        };
        webhookUrl = info.ok ? String(info.result?.url ?? '') : '';
      } catch {
        webhookUrl = '';
      }
    }
    res.json({
      ok: true,
      hasToken: Boolean(token),
      hasChatId: Boolean(chatId),
      configured,
      webhookUrl,
      pollingActive: telegramPollingActive,
      trackedOrders: orderStore.size,
      appUrlConfigured: Boolean(process.env.APP_URL?.trim()),
    });
  });

  // Protected Admin endpoint: send a test notification to verify the bot connection
  app.post('/api/admin/telegram-test', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const { token, chatId, configured } = getTelegramConfig();
    if (!configured) {
      res.status(400).json({
        ok: false,
        error: 'សូមបន្ថែម TELEGRAM_BOT_TOKEN និង TELEGRAM_ADMIN_CHAT_ID នៅក្នុង Secrets ជាមុនសិន។',
      });
      return;
    }
    try {
      const result = await telegramApiCall(token, 'sendMessage', {
        chat_id: chatId,
        text: '✅ <b>Sakura TopUp Telegram Bot បានភ្ជាប់ជោគជ័យ!</b>\nពេលមានភ្ញៀវបញ្ជាទិញ ប្រព័ន្ធនឹងផ្ញើ ID ភ្ញៀវ + Telegram Username និងប៊ូតុងទាំង ២ មកទីនេះភ្លាមៗ។',
        parse_mode: 'HTML',
      });
      res.json({
        ok: result.ok,
        error: result.ok ? undefined : (result.description ?? 'Telegram API error'),
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to reach Telegram Bot API' });
    }
  });

  // Protected Admin endpoint: register webhook with Telegram Bot API using APP_URL
  app.post('/api/admin/telegram-set-webhook', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const { token } = getTelegramConfig();
    const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, '');
    if (!token) {
      res.status(400).json({ ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured' });
      return;
    }
    if (!appUrl || !appUrl.startsWith('https://')) {
      res.status(400).json({ ok: false, error: 'A valid https:// APP_URL is required for webhooks' });
      return;
    }
    try {
      const webhookUrl = `${appUrl}/api/telegram/webhook`;
      const result = await telegramApiCall(token, 'setWebhook', {
        url: webhookUrl,
        allowed_updates: ['callback_query'],
        secret_token: WEBHOOK_SECRET,
      });
      if (result.ok) {
        telegramPollingActive = false;
      }
      res.json({
        ok: result.ok,
        webhookUrl: result.ok ? webhookUrl : undefined,
        error: result.ok ? undefined : (result.description ?? 'Failed to set webhook'),
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to register webhook' });
    }
  });

  // Protected Admin endpoint: list all tracked orders for Admin Panel
  app.get('/api/admin/orders', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const list = Array.from(orderStore.values()).sort((a, b) =>
      b.createdAtIso.localeCompare(a.createdAtIso),
    );
    res.json({ ok: true, orders: list.slice(0, 100) });
  });

  // Protected Admin endpoint: update order status from Admin Panel & sync Telegram message
  app.post('/api/admin/orders/:orderId/status', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const orderId = safeOrderId(req.params.orderId);
    const nextStatus = String((req.body as { status?: string })?.status ?? '');
    if (!orderId || (nextStatus !== 'checking' && nextStatus !== 'completed')) {
      res.status(400).json({ ok: false, error: 'Invalid orderId or status' });
      return;
    }
    const updated = await updateOrderAndSyncTelegram(orderId, nextStatus);
    if (!updated) {
      // Allow creating lightweight tracking entry if order only existed in Firestore/local
      const nowIso = new Date().toISOString();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const fallback: StoredOrderStatus = {
        id: orderId,
        productTitle: String(body.productTitle ?? 'Order').slice(0, 120),
        packageLabel: String(body.packageLabel ?? '').slice(0, 120),
        playerId: String(body.playerId ?? '').slice(0, 80),
        telegramUsername: String(body.telegramUsername ?? '@customer').slice(0, 64),
        quantity: Math.max(1, Number(body.quantity ?? 1)),
        totalUsd: Math.max(0, Number(body.totalUsd ?? 0)),
        paymentMethod: String(body.paymentMethod ?? 'aba').slice(0, 20),
        status: nextStatus,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      orderStore.set(orderId, fallback);
      saveOrdersStore();
      res.json({ ok: true, order: fallback });
      return;
    }
    res.json({ ok: true, order: updated });
  });

  // ── KHQRPay Real Payment Endpoints (server-only secret keys!) ────────────────
  app.get('/api/khqrpay/config', (_req, res) => {
    const cfg = getKhqrRuntimeConfig();
    res.json({
      ok: true,
      configured: cfg.configured,
      mode: cfg.mode,
      livemode: cfg.mode === 'live',
    });
  });

  app.post('/api/khqrpay/create-payment', async (req, res) => {
    const cfg = getKhqrRuntimeConfig();
    if (!cfg.configured) {
      res.status(503).json({
        ok: false,
        code: 'khqrpay_not_configured',
        error: 'សូមបន្ថែម KHQRPAY_SECRET_KEY និង KHQRPAY_WEBHOOK_SECRET ក្នុង Secrets ជាមុនសិន។',
      });
      return;
    }

    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const referenceId = safeOrderId(body.referenceId);
      const amount = Number(body.amount);
      const currency = String(body.currency ?? 'USD').toUpperCase() === 'KHR' ? 'KHR' : 'USD';
      const attemptNumber = Math.max(1, Math.min(20, Math.floor(Number(body.attemptNumber ?? 1))));

      if (!referenceId || !Number.isFinite(amount) || amount <= 0 || amount > 10000) {
        res.status(400).json({
          ok: false,
          code: 'invalid_request',
          error: 'Invalid order reference or amount.',
        });
        return;
      }

      const result = await createOrderKhqrPayment(
        {
          referenceId,
          attemptNumber,
          amount,
          currency,
          productTitle: body.productTitle ? String(body.productTitle).slice(0, 120) : undefined,
          packageLabel: body.packageLabel ? String(body.packageLabel).slice(0, 120) : undefined,
          playerId: body.playerId ? String(body.playerId).slice(0, 80) : undefined,
          serverId: body.serverId ? String(body.serverId).slice(0, 40) : undefined,
          telegramUsername: body.telegramUsername
            ? String(body.telegramUsername).slice(0, 64)
            : undefined,
          verifiedName: body.verifiedName ? String(body.verifiedName).slice(0, 80) : undefined,
          buyerName: body.buyerName ? String(body.buyerName).slice(0, 100) : undefined,
          quantity: Math.max(1, Math.min(20, Math.floor(Number(body.quantity ?? 1)))),
          metadata: {
            product: String(body.productTitle ?? '').slice(0, 80),
            tg: String(body.telegramUsername ?? '').slice(0, 40),
          },
        },
        khqrStore,
      );

      res.status(201).json({
        ok: true,
        paymentId: result.payment.id,
        referenceId: result.orderRecord.referenceId,
        status: result.payment.status,
        livemode: result.payment.livemode,
        amount: result.payment.amount,
        currency: result.payment.currency,
        requestedAmount: result.payment.requested_amount ?? result.orderRecord.expectedAmount,
        requestedCurrency: result.payment.requested_currency ?? result.orderRecord.expectedCurrency,
        conversionRate: result.payment.conversion_rate ?? null,
        qrString: result.payment.qr_string,
        qrImageUrl: result.qrImageUrl,
        checkoutUrl: result.payment.checkout_url,
        expiresAt: result.payment.expires_at,
      });
    } catch (err) {
      if (err instanceof KHQRPayError) {
        if (err.retryAfter) {
          res.setHeader('Retry-After', String(err.retryAfter));
        }
        const statusCode =
          err.code === 'quota_exceeded'
            ? 402
            : err.code === 'rate_limited'
              ? 429
              : err.code === 'unauthorized'
                ? 401
                : err.code === 'payment_link_not_found'
                  ? 404
                  : err.code === 'temporarily_unavailable'
                    ? 503
                    : err.code === 'payment_provider_error'
                      ? 502
                      : err.code === 'internal_error'
                        ? 500
                        : 400;
        res.status(statusCode).json({
          ok: false,
          code: err.code,
          error: err.message,
          retryAfter: err.retryAfter,
        });
        return;
      }
      console.error('create-payment error:', err);
      res.status(500).json({ ok: false, code: 'internal_error', error: 'Failed to create KHQR payment' });
    }
  });

  // Read order payment status strictly from our local store (never polls KHQRPay API per client poll!)
  app.get('/api/khqrpay/payment-status/:referenceId', (req, res) => {
    const refId = safeOrderId(req.params.referenceId);
    if (!refId) {
      res.status(400).json({ ok: false, error: 'Invalid referenceId' });
      return;
    }
    const rec = khqrStore.getOrderByReference(refId);
    if (!rec) {
      res.status(404).json({ ok: false, error: 'Order payment not found' });
      return;
    }
    res.json({
      ok: true,
      referenceId: rec.referenceId,
      paymentId: rec.paymentId,
      status: rec.status,
      livemode: rec.livemode,
      late: Boolean(rec.late),
      monitoringGap: Boolean(rec.monitoringGap),
      expiresAt: rec.expiresAtIso,
      paidAt: rec.paidAtIso,
    });
  });

  // Protected Admin endpoint: KHQRPay status, usage quota, webhook URL & manual review queue (no secrets!)
  app.get('/api/admin/khqrpay-status', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const cfg = getKhqrRuntimeConfig();
    const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, '') ?? '';
    let usage: unknown = null;
    let usageError: string | null = null;
    if (cfg.configured) {
      try {
        usage = await retrieveKhqrUsage();
      } catch (err) {
        usageError = err instanceof KHQRPayError ? err.code : 'unavailable';
      }
    }
    res.json({
      ok: true,
      configured: cfg.configured,
      webhookSecretConfigured: cfg.webhookSecretConfigured,
      mode: cfg.mode,
      expectedLivemode: cfg.expectedLivemode,
      webhookUrl: appUrl ? `${appUrl}/api/webhooks/khqrpay` : '/api/webhooks/khqrpay',
      usage,
      usageError,
      recentPayments: khqrStore.listOrders().slice(0, 30),
      manualReviews: khqrStore.listManualReviews().slice(0, 30),
    });
  });

  // Protected Admin endpoint: simulate test-mode payment state (kp_test_ keys only)
  app.post('/api/admin/khqrpay-simulate', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const cfg = getKhqrRuntimeConfig();
    if (!cfg.configured || cfg.mode !== 'test') {
      res.status(400).json({
        ok: false,
        error: 'Simulate works only when KHQRPAY_SECRET_KEY is a kp_test_ key.',
      });
      return;
    }
    const body = (req.body ?? {}) as { paymentId?: string; status?: string };
    const paymentId = String(body.paymentId ?? '').trim();
    const status = String(body.status ?? '').trim();
    if (
      !paymentId ||
      (status !== 'scanned' && status !== 'paid' && status !== 'expired' && status !== 'failed')
    ) {
      res.status(400).json({ ok: false, error: 'Invalid paymentId or status' });
      return;
    }
    try {
      const updated = await simulateKhqrPaymentStatus(paymentId, status);
      res.json({ ok: true, payment: updated });
    } catch (err) {
      const code = err instanceof KHQRPayError ? err.code : 'simulate_failed';
      res.status(400).json({ ok: false, code, error: err instanceof Error ? err.message : code });
    }
  });

  // Protected Admin endpoint: manual re-read of a payment (late check / monitoring_gap inspection)
  app.post('/api/admin/khqrpay-check-payment/:paymentId', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const paymentId = String(req.params.paymentId ?? '').trim();
    if (!paymentId) {
      res.status(400).json({ ok: false, error: 'Missing paymentId' });
      return;
    }
    try {
      const payment = await retrieveKhqrPayment(paymentId);
      if (!payment) {
        res.status(503).json({ ok: false, error: 'KHQRPay not configured' });
        return;
      }
      res.json({
        ok: true,
        payment,
        canSafelyCancel: canSafelyCancelExpiredPayment(payment),
      });
    } catch (err) {
      const code = err instanceof KHQRPayError ? err.code : 'retrieve_failed';
      res.status(400).json({ ok: false, code, error: err instanceof Error ? err.message : code });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(500).send('Build output missing');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Sakura TopUp server listening on http://localhost:${port}`);
    void maybeStartTelegramPolling();
  });
}

void startServer();
