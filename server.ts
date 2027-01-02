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
  toMinorUnits,
} from './server/khqrpay.ts';
import {
  fetchAllowedNftAsset,
  fetchFragmentUsernames,
  fetchLiveTelegramGifts,
  fetchNftGiftBackdrop,
  fetchTelegramGiftFile,
  lookupTelegramGiftByCode,
} from './server/telegramMarket.ts';
import {
  fetchFragmentUsernameContract,
  fetchTonWalletBalance,
  getTonFeeConfig,
} from './server/tonConfig.ts';
import {
  containsSpamUrl,
  detectAttackPattern,
  DuplicateOrderGuard,
  hasHoneypotTrap,
  hasPrototypePollutionKey,
  isAllowedSameOriginRequest,
  isSuspiciousReviewContent,
  isWalletDepositDraft,
  sanitizeClientIp,
  sanitizeOrderText,
  SecurityEventLog,
  SlidingWindowLimiter,
  TelegramSecurityAlertCooldown,
  trimEntriesPreservingProtected,
  validateOrderPricing,
} from './server/orderSecurity.ts';
import {
  generateContextualComments,
  type AiCommentLanguage,
  type AiCommentVibe,
} from './server/aiComments.ts';
import {
  registerMemberAuthRoutes,
  type MemberAuthAccount,
} from './server/memberAuth.ts';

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
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#([0-9]+);/g, (_, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    });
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
  const titleDivMatch =
    html.match(/<div class="tgme_page_title"[^>]*>([\s\S]*?)<\/div>/i) ??
    html.match(/<div class="tgme_channel_info_header_title"[^>]*>([\s\S]*?)<\/div>/i);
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
    /^Telegram:\s*View\s*@/i.test(nickname) ||
    nickname.toLowerCase() === 'telegram' ||
    nickname.toLowerCase() === 'telegram messenger'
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

  const lower = handle.toLowerCase();

  // 1) Check local verified accounts / bot-linked users first for instant accuracy
  const knownAccount = tgAccounts.get(lower);
  if (knownAccount && knownAccount.displayName?.trim()) {
    const res: VerifyResponse = {
      ok: true,
      live: true,
      nickname: knownAccount.displayName.trim(),
      extra: `@${handle}`,
      avatarUrl: knownAccount.photoUrl || undefined,
      source: 'Telegram Verified',
      messageKm: `បានផ្ទៀងផ្ទាត់ឈ្មោះ Telegram (@${handle}) រួចរាល់។`,
      messageEn: `Verified Telegram account (@${handle}).`,
    };
    setCachedTelegramProfile(handle, res);
    return res;
  }

  const knownLink = tgChatLinks.get(lower);
  if (knownLink && knownLink.firstName?.trim()) {
    const res: VerifyResponse = {
      ok: true,
      live: true,
      nickname: knownLink.firstName.trim(),
      extra: `@${handle}`,
      source: 'Telegram Bot Verified',
      messageKm: `បានផ្ទៀងផ្ទាត់ឈ្មោះ Telegram (@${handle}) រួចរាល់។`,
      messageEn: `Verified Telegram account (@${handle}).`,
    };
    setCachedTelegramProfile(handle, res);
    return res;
  }

  // 2) Try official Telegram Bot API getChat (reliable for public channels, groups, and linked users)
  try {
    const { token } = getTelegramConfig();
    if (token) {
      const apiRes = await telegramApiCall(token, 'getChat', { chat_id: `@${handle}` });
      if (apiRes.ok && apiRes.result && typeof apiRes.result === 'object') {
        const chat = apiRes.result as {
          title?: string;
          first_name?: string;
          last_name?: string;
          username?: string;
          photo?: { small_file_id?: string; big_file_id?: string };
        };
        const fullName =
          chat.title?.trim() ||
          [chat.first_name, chat.last_name].filter(Boolean).join(' ').trim();
        if (fullName) {
          const verifiedHandle = chat.username || handle;
          const verified: VerifyResponse = {
            ok: true,
            live: true,
            nickname: fullName,
            extra: `@${verifiedHandle}`,
            avatarUrl: chat.photo?.big_file_id || chat.photo?.small_file_id
              ? `/api/telegram/avatar/${encodeURIComponent(verifiedHandle)}`
              : undefined,
            source: 'Telegram Live',
            messageKm: `បានទាញឈ្មោះពិតពី Telegram (@${verifiedHandle}) រួចរាល់។`,
            messageEn: `Live name verified from Telegram (@${verifiedHandle}).`,
          };
          setCachedTelegramProfile(handle, verified);
          return verified;
        }
      }
    }
  } catch {
    // Fall through to public preview endpoints
  }

  // 3) Public HTML fallbacks — t.me/s/ returns full metadata when t.me/ edge nodes strip og:title
  const candidateUrls = [
    `https://t.me/s/${encodeURIComponent(handle)}`,
    `https://t.me/${encodeURIComponent(handle)}`,
    `https://telegram.me/${encodeURIComponent(handle)}`,
  ];
  let sawNetworkError = false;
  let sawOkHtml = false;

  for (let i = 0; i < candidateUrls.length; i++) {
    const url = candidateUrls[i];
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
    messageKm: `Telegram មិនទាន់ផ្ដល់ឈ្មោះ Public សម្រាប់ @${handle} ទេនៅពេលនេះ (អាចមកពីគណនីបិទ Public ឬ Username មិនទាន់មាន)។ សូមពិនិត្យ Username ហើយសាកម្តងទៀត។`,
    messageEn: `Telegram did not return a public name for @${handle} right now (the account may be private or not exist). Please double-check the username and try again.`,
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

    let avatarUrl: string | undefined;
    try {
      const thumbRes = await fetch(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${encodeURIComponent(
          String(match.id),
        )}&size=150x150&format=Png&isCircular=false`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(3000),
        },
      );
      if (thumbRes.ok) {
        const thumbJson = (await thumbRes.json()) as {
          data?: Array<{ imageUrl?: string; state?: string }>;
        };
        const url = thumbJson.data?.[0]?.imageUrl;
        if (typeof url === 'string' && /^https:\/\//i.test(url)) {
          avatarUrl = url;
        }
      }
    } catch {
      // Non-fatal: still return live nickname and ID
    }

    return {
      ok: true,
      live: true,
      nickname: match.displayName,
      extra: `@${match.name} · ID ${match.id}`,
      avatarUrl,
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
    const rawMsg = typeof data.message === 'string' ? data.message.trim() : '';
    if (/role_null|not\s*found|invalid\s*id|invalid\s*user|no\s*user/i.test(rawMsg)) {
      return {
        ok: false,
        live: false,
        source: `${label} Live`,
        messageKm: `រកមិនឃើញគណនី ${label} សម្រាប់ ID ${playerId}${serverId ? ` (${serverId})` : ''} ទេ។ សូមពិនិត្យលេខ ID ឡើងវិញ។`,
        messageEn: `${label} account not found for ID ${playerId}${serverId ? ` (${serverId})` : ''}. Please double-check.`,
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
  // 1. Try live api-cek-id-game first for MLBB & Free Fire (more reliable than api.isan.eu.org which can return 1101)
  if (gameKey === 'mobile-legends' || gameKey === 'free-fire') {
    const cekResult = await verifyViaCekIdFallback(gameKey, label, playerId, serverId);
    if (cekResult && cekResult.ok) return cekResult;

    const route = gameKey === 'mobile-legends' ? 'ml' : 'ff';
    const isanResult = await verifyViaIsanApi(route, label, playerId, serverId);
    if (isanResult && isanResult.ok) return isanResult;

    const apiKeyPresent = Boolean(process.env.RAPIDAPI_GAME_CHECK_KEY?.trim());
    if (!apiKeyPresent) {
      if (cekResult) return cekResult;
      if (isanResult) return isanResult;
    }
  } else if (gameKey === 'valorant') {
    const isanResult = await verifyViaIsanApi('valo', label, playerId, serverId);
    if (isanResult && isanResult.ok) return isanResult;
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
  verifiedPayment?: boolean;
  sourceAuth?: string;
  telegramMessageId?: number;
  telegramChatId?: string;
  telegramMessages?: Array<{ chatId: string; messageId: number }>;
  createdAtIso: string;
  updatedAtIso: string;
}

const CONFIGURED_PERSISTENT_DIR =
  process.env.PERSISTENT_DATA_DIR?.trim() || process.env.DATA_DIR?.trim() || '';
const DATA_DIR = CONFIGURED_PERSISTENT_DIR
  ? path.resolve(CONFIGURED_PERSISTENT_DIR)
  : path.resolve(__dirname, '.data');
const ORDERS_FILE = path.resolve(DATA_DIR, 'orders-status.json');
const WEBHOOK_SECRET =
  process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ||
  crypto.randomBytes(24).toString('hex');

if (process.env.RENDER === 'true' && !CONFIGURED_PERSISTENT_DIR) {
  console.warn(
    '[Sakura TopUp] WARNING: Running on Render without PERSISTENT_DATA_DIR/DATA_DIR. ' +
      'Telegram accounts, bot links, and order history stored in .data/ will reset on redeploy/restart. ' +
      'Mount a Persistent Disk (e.g. /var/data) and set PERSISTENT_DATA_DIR=/var/data and SESSION_SECRET.',
  );
}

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
    // Preserve paid/verified/completed/checking orders so spam can never evict real orders
    const entries = trimEntriesPreservingProtected(
      Array.from(orderStore.entries()),
      500,
      (o) =>
        Boolean(o.verifiedPayment) ||
        o.status === 'completed' ||
        o.status === 'checking' ||
        o.status === 'confirmed',
    );
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    const tmpFile = `${ORDERS_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmpFile, ORDERS_FILE);
  } catch (err) {
    console.error('Could not persist orders-status.json:', err);
  }
}

loadOrdersStore();

// ---- Customer Reviews Store (persisted in DATA_DIR/reviews.json) ----
interface StoredReview {
  id: string;
  author: string;
  productTitle: string;
  rating: number;
  comment: string;
  createdAtIso: string;
}

const REVIEWS_FILE = path.resolve(DATA_DIR, 'reviews.json');
const reviewStore: StoredReview[] = [];

function loadReviewsStore(): void {
  try {
    if (!fs.existsSync(REVIEWS_FILE)) return;
    const raw = fs.readFileSync(REVIEWS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      reviewStore.length = 0;
      for (const item of parsed.slice(-150)) {
        if (item && typeof item === 'object') {
          const r = item as StoredReview;
          if (r.id && r.author && r.comment && typeof r.rating === 'number') {
            reviewStore.push(r);
          }
        }
      }
    }
  } catch (err) {
    console.error('Could not read reviews.json:', err);
  }
}

function saveReviewsStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${REVIEWS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(reviewStore.slice(-150), null, 2), 'utf8');
    fs.renameSync(tmp, REVIEWS_FILE);
  } catch (err) {
    console.error('Could not persist reviews.json:', err);
  }
}

loadReviewsStore();

// ---- Telegram Account Auth (Password + 6-digit Bot OTP 2FA) ----
const TG_AUTH_FILE = path.resolve(DATA_DIR, 'telegram-auth.json');
const SESSION_SECRET_FILE = path.resolve(DATA_DIR, 'session-secret.key');
function loadOrCreateSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const saved = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}
const SESSION_SECRET = loadOrCreateSessionSecret();

interface StoredWalletTx {
  id: string;
  type: 'deposit' | 'purchase';
  method: 'khqr' | 'aba' | 'wallet';
  amountUsd: number;
  description: string;
  createdAt: string;
}

interface StoredUserOrder {
  id: string;
  productId: string;
  productTitle: string;
  packageLabel: string;
  playerId: string;
  serverId?: string;
  telegramUsername?: string;
  quantity: number;
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  promoCode?: string;
  paymentMethod: 'khqr' | 'aba' | 'wallet';
  buyerName?: string;
  verifiedName?: string;
  monthsSelected?: number;
  deliveryEmail?: string;
  deliveryPassword?: string;
  status: OrderStatusValue;
  createdAt: string;
}

interface TelegramAuthAccount {
  username: string; // normalized lowercase without @ (or email:<addr> / phone:<e164>)
  provider?: 'telegram' | 'email' | 'phone';
  email?: string;
  phoneE164?: string;
  carrier?: string;
  profileCompleted?: boolean;
  displayName: string;
  photoUrl: string;
  passwordSalt: string;
  passwordHash: string;
  walletBalanceUsd?: number;
  verifiedRole?: 'admin' | 'verified' | null;
  transactions?: StoredWalletTx[];
  orders?: StoredUserOrder[];
  claimedCashbackOrderIds?: string[];
  createdAtIso: string;
  updatedAtIso: string;
}

interface TelegramChatLink {
  username: string; // normalized lowercase without @
  chatId: string;
  firstName: string;
  updatedAtIso: string;
}

interface PendingTelegramOtp {
  username: string;
  codeHash: string;
  mode: 'register' | 'login';
  displayName: string;
  photoUrl: string;
  passwordSalt?: string;
  passwordHash?: string;
  expiresAt: number;
  createdAt: number;
  attempts: number;
}

const tgAccounts = new Map<string, TelegramAuthAccount>();
const tgChatLinks = new Map<string, TelegramChatLink>();
const tgPendingOtps = new Map<string, PendingTelegramOtp>();
const creditedPaymentRefs = new Set<string>();
const tgOtpIpHits = new Map<string, number[]>();
const scopedRateHits = new Map<string, number[]>();
const securityLimiter = new SlidingWindowLimiter();
const duplicateOrderGuard = new DuplicateOrderGuard();
const duplicatePaymentGuard = new DuplicateOrderGuard();
const securityEventLog = new SecurityEventLog(120);
const securityAlertCooldown = new TelegramSecurityAlertCooldown();
const notifiedDepositRefs = new Set<string>();
const recentReviewFingerprints = new Set<string>();

let cachedBotUsername: { tokenSuffix: string; username: string; fetchedAt: number } | null = null;

function normalizeTgUsernameKey(raw: string): string | null {
  const handle = extractTelegramHandle(raw);
  if (!handle) return null;
  const lower = handle.toLowerCase();
  if (!/^[a-z0-9_]{3,32}$/.test(lower)) return null;
  return lower;
}

function loadTelegramAuthStore(): void {
  try {
    if (!fs.existsSync(TG_AUTH_FILE)) return;
    const raw = fs.readFileSync(TG_AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as {
      accounts?: Record<string, TelegramAuthAccount>;
      links?: Record<string, TelegramChatLink>;
      creditedPaymentRefs?: string[];
    };
    if (parsed.accounts && typeof parsed.accounts === 'object') {
      for (const [k, v] of Object.entries(parsed.accounts)) {
        if (v && typeof v.username === 'string' && typeof v.passwordHash === 'string' && typeof v.passwordSalt === 'string') {
          tgAccounts.set(k.toLowerCase(), v);
        }
      }
    }
    if (parsed.links && typeof parsed.links === 'object') {
      for (const [k, v] of Object.entries(parsed.links)) {
        if (v && typeof v.chatId === 'string' && typeof v.username === 'string') {
          tgChatLinks.set(k.toLowerCase(), v);
        }
      }
    }
    if (Array.isArray(parsed.creditedPaymentRefs)) {
      for (const ref of parsed.creditedPaymentRefs) {
        if (typeof ref === 'string' && ref.trim()) {
          creditedPaymentRefs.add(ref.trim());
        }
      }
    }
  } catch (err) {
    console.error('Could not read telegram-auth.json:', err);
  }
}

function saveTelegramAuthStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const accounts: Record<string, TelegramAuthAccount> = {};
    for (const [k, v] of Array.from(tgAccounts.entries()).slice(-2000)) {
      accounts[k] = v;
    }
    const links: Record<string, TelegramChatLink> = {};
    for (const [k, v] of Array.from(tgChatLinks.entries()).slice(-5000)) {
      links[k] = v;
    }
    const tmpFile = `${TG_AUTH_FILE}.tmp`;
    fs.writeFileSync(
      tmpFile,
      JSON.stringify(
        {
          accounts,
          links,
          creditedPaymentRefs: Array.from(creditedPaymentRefs).slice(-5000),
        },
        null,
        2,
      ),
      'utf8',
    );
    fs.renameSync(tmpFile, TG_AUTH_FILE);
  } catch (err) {
    console.error('Could not persist telegram-auth.json:', err);
  }
}

loadTelegramAuthStore();

function hashPasswordScrypt(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifyPasswordScrypt(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function hashOtpCode(username: string, code: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${username}:${code}`)
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function createSignedTelegramSessionToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: `tg_${username}`,
      u: username,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

const SESSION_COOKIE_NAME = 'sakura_session';

function readSessionCookie(req: express.Request): string | null {
  const rawCookie = String(req.headers.cookie ?? '');
  if (!rawCookie) return null;
  const parts = rawCookie.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE_NAME) {
      const val = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(val) || null;
      } catch {
        return val || null;
      }
    }
  }
  return null;
}

function isHttpsRequest(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0]?.trim().toLowerCase();
  return req.secure || proto === 'https';
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const maxAgeSec = 60 * 60 * 24 * 30;
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

function verifyTelegramSessionToken(req: express.Request): { ok: true; username: string } | { ok: false; status: number; error: string } {
  const authHeader = String(req.headers.authorization ?? '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim() || readSessionCookie(req);
  if (!token) {
    return { ok: false, status: 401, error: 'Missing Authorization token or session cookie' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, status: 401, error: 'Invalid session token' };
  }
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  try {
    const a = Buffer.from(sigB64);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, status: 401, error: 'Invalid session signature' };
    }
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      u?: string;
      exp?: number;
    };
    const username = String(decoded.u ?? '').trim().toLowerCase();
    if (!username || !decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return { ok: false, status: 401, error: 'Session expired' };
    }
    return { ok: true, username };
  } catch {
    return { ok: false, status: 401, error: 'Invalid session token' };
  }
}

// ── Live Website Visitor Stats (anonymous, persisted to DATA_DIR/visitor-stats.json) ──
const VISITOR_STATS_FILE = path.resolve(DATA_DIR, 'visitor-stats.json');
const ONLINE_WINDOW_MS = 5 * 60 * 1000;
const activeVisitors = new Map<string, number>();

interface PersistedVisitorStats {
  totalVisits: number;
  todayKey: string;
  todayVisitorIds: string[];
}

function getCambodiaDayKey(): string {
  const shifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

let visitorStatsState: { totalVisits: number; todayKey: string; todaySet: Set<string> } = {
  totalVisits: 0,
  todayKey: getCambodiaDayKey(),
  todaySet: new Set<string>(),
};

function loadVisitorStats(): void {
  try {
    if (!fs.existsSync(VISITOR_STATS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(VISITOR_STATS_FILE, 'utf8')) as Partial<PersistedVisitorStats>;
    const currentDay = getCambodiaDayKey();
    const totalVisits =
      typeof raw.totalVisits === 'number' && Number.isFinite(raw.totalVisits) && raw.totalVisits >= 0
        ? Math.floor(raw.totalVisits)
        : 0;
    const sameDay = raw.todayKey === currentDay;
    const todaySet = new Set<string>(
      sameDay && Array.isArray(raw.todayVisitorIds)
        ? raw.todayVisitorIds.filter((x): x is string => typeof x === 'string' && x.length <= 64).slice(0, 5000)
        : [],
    );
    visitorStatsState = { totalVisits, todayKey: currentDay, todaySet };
  } catch {
    // keep default empty stats
  }
}

function saveVisitorStats(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const payload: PersistedVisitorStats = {
      totalVisits: visitorStatsState.totalVisits,
      todayKey: visitorStatsState.todayKey,
      todayVisitorIds: Array.from(visitorStatsState.todaySet).slice(-5000),
    };
    const tmp = `${VISITOR_STATS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, VISITOR_STATS_FILE);
  } catch {
    // ignore disk errors
  }
}

loadVisitorStats();

function rollVisitorDayIfNeeded(): void {
  const day = getCambodiaDayKey();
  if (visitorStatsState.todayKey !== day) {
    visitorStatsState.todayKey = day;
    visitorStatsState.todaySet.clear();
  }
}

function pruneActiveVisitors(): number {
  const cutoff = Date.now() - ONLINE_WINDOW_MS;
  for (const [id, ts] of activeVisitors.entries()) {
    if (ts < cutoff) activeVisitors.delete(id);
  }
  return activeVisitors.size;
}

function roundUsdServer(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function hydrateTelegramAccountState(account: TelegramAuthAccount): {
  walletBalanceUsd: number;
  transactions: StoredWalletTx[];
  orders: StoredUserOrder[];
} {
  const balance =
    typeof account.walletBalanceUsd === 'number' && Number.isFinite(account.walletBalanceUsd)
      ? Math.max(0, roundUsdServer(account.walletBalanceUsd))
      : 0;
  const transactions = Array.isArray(account.transactions) ? account.transactions : [];
  const rawOrders = Array.isArray(account.orders) ? account.orders : [];
  const orders = rawOrders.map((ord) => {
    const live = orderStore.get(ord.id);
    if (live && live.status && live.status !== ord.status) {
      return { ...ord, status: live.status };
    }
    return ord;
  });
  return { walletBalanceUsd: balance, transactions, orders };
}

function getClientIp(req: express.Request): string {
  return sanitizeClientIp(req.ip || req.socket.remoteAddress || 'unknown');
}

function formatCambodiaTime(date = new Date()): string {
  try {
    return date.toLocaleString('en-GB', {
      timeZone: 'Asia/Phnom_Penh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return date.toISOString();
  }
}

const SECURITY_REASON_LABELS: Record<string, string> = {
  sql_injection: 'ការព្យាយាមវាយប្រហារ SQL Injection',
  xss_probe: 'ការព្យាយាមចាក់កូដ XSS / Script',
  path_traversal: 'ការព្យាយាមលួចអានឯកសារ Server (Path Traversal)',
  ssrf_probe: 'ការព្យាយាមហៅ Internal Network (SSRF)',
  scanner_probe: 'Bot/Hacker ស្កេនរកឯកសារសម្ងាត់ (.env/.git/wp-admin)',
  cmd_injection: 'ការព្យាយាមចាក់ពាក្យបញ្ជា Server (Command Injection)',
  null_byte_probe: 'Null-byte Attack Probe',
  prototype_pollution: 'ការព្យាយាមវាយប្រហារ Prototype Pollution',
  honeypot_triggered: 'Bot ស្វ័យប្រវត្តិ (Honeypot Trap)',
  cross_origin_blocked: 'Cross-Origin / CSRF Request ត្រូវបានបិទ',
  global_rate_limit: 'សំណើចូលលឿនខុសប្រក្រតី (Global Rate Limit)',
  global_burst_cap: 'ការវាយប្រហារ Burst Traffic (DDoS Guard)',
  ip_temp_banned: 'IP ត្រូវបានបិទបណ្តោះអាសន្នដោយសាររំលោភម្តងហើយម្តងទៀត',
  unauthorized_admin_probe: 'ព្យាយាមចូលទំព័រ/API Admin ដោយគ្មានសិទ្ធិ',
  invalid_webhook_secret: 'សំណើ Webhook Telegram មាន Secret មិនត្រឹមត្រូវ',
  auth_wrong_password: 'បញ្ចូលលេខសម្ងាត់ Telegram ខុស',
  auth_wrong_otp: 'បញ្ចូលកូដ OTP Telegram ខុស',
  otp_brute_force: 'ព្យាយាមទាយកូដ OTP ច្រើនដងពេក (Brute Force)',
  unauth_wallet_spoof: 'ព្យាយាមក្លែងបន្លំការបង់លុយកាបូប (Wallet Spoof)',
  unverified_wallet_tg: 'ព្យាយាមប្រើ Wallet Order មិនបានផ្ទៀងផ្ទាត់',
  unpaid_khqr_blocked: 'ព្យាយាមដំណើរការ Order ដោយមិនទាន់បង់ KHQR',
  unpaid_khqr_order: 'ព្យាយាមទិញដោយមិនទាន់បង់ KHQR',
  manual_mode_flood: 'បាញ់ Order សាកល្បងច្រើនដងពេក',
  spam_url_blocked: 'តំណ Spam/Phishing ត្រូវបានទប់ស្កាត់',
};

const IMMEDIATE_ALERT_REASONS = new Set(Object.keys(SECURITY_REASON_LABELS));

function sendSecurityAlertTelegram(opts: {
  route: string;
  reason: string;
  ip: string;
  userAgent?: string;
  actor?: string;
  detail?: string;
}): void {
  if (!IMMEDIATE_ALERT_REASONS.has(opts.reason)) return;
  const { token, chatIds, configured } = getTelegramConfig();
  if (!configured) return;

  const dedupeKey = `${opts.reason}|${opts.route}|${opts.ip}`;
  if (!securityAlertCooldown.shouldSend(dedupeKey, { cooldownMs: 90 * 1000, maxPerMinute: 12 })) {
    return;
  }

  const label = SECURITY_REASON_LABELS[opts.reason] ?? opts.reason;
  const cleanUa = sanitizeOrderText(opts.userAgent ?? 'unknown', 120) || 'unknown';
  const cleanRoute = sanitizeOrderText(opts.route, 100);
  const cleanIp = sanitizeClientIp(opts.ip);

  const lines = [
    '🚨 <b>ការជូនដំណឹងសុវត្ថិភាព (Security Alert)</b>',
    '━━━━━━━━━━━━━━━━━━━━',
    `⚠️ ប្រភេទ៖ <b>${escapeHtml(label)}</b>`,
    `🛡️ កូដ៖ <code>${escapeHtml(opts.reason)}</code>`,
    `🌐 IP អ្នកប្រហារ៖ <code>${escapeHtml(cleanIp)}</code>`,
    `📍 ទីតាំង API/Path៖ <code>${escapeHtml(cleanRoute)}</code>`,
  ];
  if (opts.actor) {
    lines.push(`👤 គណនី/User៖ <code>${escapeHtml(sanitizeOrderText(opts.actor, 100))}</code>`);
  }
  if (opts.detail) {
    lines.push(`📝 ព័ត៌មានបន្ថែម៖ ${escapeHtml(sanitizeOrderText(opts.detail, 140))}`);
  }
  lines.push(
    `💻 ឧបករណ៍៖ <code>${escapeHtml(cleanUa)}</code>`,
    `🕒 ម៉ោង៖ <code>${escapeHtml(formatCambodiaTime())}</code> (Cambodia)`,
    '━━━━━━━━━━━━━━━━━━━━',
    '✅ ប្រព័ន្ធបានទប់ស្កាត់សំណើនេះដោយស្វ័យប្រវត្តិ។',
  );

  const text = lines.join('\n');
  for (const cid of chatIds) {
    void telegramApiCall(token, 'sendMessage', {
      chat_id: cid,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }).catch(() => {
      // Never break request handling if Telegram API is temporarily unreachable
    });
  }
}

function recordSecurityEventAndAlert(
  route: string,
  reason: string,
  req: express.Request,
  extra?: { actor?: string; detail?: string },
): void {
  const ip = getClientIp(req);
  securityEventLog.record(route, reason, ip);
  sendSecurityAlertTelegram({
    route,
    reason,
    ip,
    userAgent: String(req.headers['user-agent'] ?? ''),
    actor: extra?.actor,
    detail: extra?.detail,
  });
}

function isIpRateLimited(ip: string, maxRequests = 12, windowMs = 5 * 60 * 1000): boolean {
  const res = securityLimiter.check(`legacy_otp:${ip}`, {
    maxRequests,
    windowMs,
    banThreshold: 3,
    banDurationMs: 15 * 60 * 1000,
  });
  return !res.allowed;
}

function isScopedRateLimited(
  scope: string,
  req: express.Request,
  maxRequests: number,
  windowMs: number,
  opts?: { banThreshold?: number; banDurationMs?: number },
): boolean {
  const ip = getClientIp(req);
  const res = securityLimiter.check(`${scope}:${ip}`, {
    maxRequests,
    windowMs,
    banThreshold: opts?.banThreshold,
    banDurationMs: opts?.banDurationMs,
  });
  return !res.allowed;
}

function isTrustedAvatarUrl(raw: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (
    /^\/api\/telegram\/avatar\/[a-zA-Z0-9_%-]{2,64}$/.test(trimmed) ||
    /^\/assets\/aistudio\/[a-zA-Z0-9_.-]+$/.test(trimmed)
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 't.me' ||
      host === 'telegram.org' ||
      host === 'lh3.googleusercontent.com' ||
      host === 'api.dicebear.com' ||
      /^cdn[0-9]*\.telesco\.pe$/.test(host)
    );
  } catch {
    return false;
  }
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function getTelegramBotUsername(): Promise<string> {
  const { token } = getTelegramConfig();
  if (!token) return '';
  const suffix = token.slice(-8);
  if (
    cachedBotUsername &&
    cachedBotUsername.tokenSuffix === suffix &&
    Date.now() - cachedBotUsername.fetchedAt < 30 * 60 * 1000
  ) {
    return cachedBotUsername.username;
  }
  try {
    const res = (await telegramApiCall(token, 'getMe', {})) as {
      ok?: boolean;
      result?: { username?: string };
    };
    const username = res.ok ? String(res.result?.username ?? '').trim() : '';
    if (username) {
      cachedBotUsername = { tokenSuffix: suffix, username, fetchedAt: Date.now() };
    }
    return username;
  } catch {
    return '';
  }
}

interface TelegramIncomingMessage {
  chat?: { id?: number | string; type?: string };
  from?: { id?: number; username?: string; first_name?: string; last_name?: string };
  text?: string;
}

async function processTelegramMessage(message: TelegramIncomingMessage): Promise<void> {
  const chatType = String(message.chat?.type ?? '');
  const chatId = message.chat?.id !== undefined ? String(message.chat.id) : '';
  const rawUsername = String(message.from?.username ?? '').trim();
  const text = String(message.text ?? '').trim();
  if (!chatId) return;

  const { token } = getTelegramConfig();

  // Allow admins to type /id or /chatid in a Telegram group OR private chat to copy the exact Chat ID
  if (token && /^\/(id|chatid)(@[a-zA-Z0-9_]+)?(\s|$)/i.test(text)) {
    const typeLabel =
      chatType === 'supergroup'
        ? 'Supergroup'
        : chatType === 'group'
          ? 'Group'
          : 'Private Chat';
    await telegramApiCall(token, 'sendMessage', {
      chat_id: chatId,
      text: `🆔 <b>${typeLabel} Chat ID៖</b>\n<code>${escapeHtml(chatId)}</code>\n\nសូមចម្លងលេខខាងលើទៅដាក់ក្នុង Secrets ឈ្មោះ <code>TELEGRAM_ADMIN_CHAT_ID</code> (អាចដាក់ច្រើន Admin និង Group ដោយញែកដោយសញ្ញាក្បៀស <code>,</code>)។`,
      parse_mode: 'HTML',
    }).catch(() => {});
    if (chatType !== 'private') return;
  }

  if (chatType !== 'private') return;

  if (!rawUsername) {
    if (token && text.startsWith('/start')) {
      await telegramApiCall(token, 'sendMessage', {
        chat_id: chatId,
        text: '⚠️ គណនី Telegram របស់អ្នកមិនទាន់មាន <b>@username</b> ទេ។\nសូមចូល Telegram Settings → Username ដើម្បីបង្កើត @username ជាមុនសិន។',
        parse_mode: 'HTML',
      }).catch(() => {});
    }
    return;
  }

  const normalized = rawUsername.toLowerCase();
  const firstName = [message.from?.first_name, message.from?.last_name]
    .filter(Boolean)
    .join(' ')
    .trim();

  tgChatLinks.set(normalized, {
    username: normalized,
    chatId,
    firstName: firstName || `@${rawUsername}`,
    updatedAtIso: new Date().toISOString(),
  });
  saveTelegramAuthStore();

  if (token && text.startsWith('/start')) {
    await telegramApiCall(token, 'sendMessage', {
      chat_id: chatId,
      text: `✅ <b>ភ្ជាប់គណនី @${escapeHtml(rawUsername)} ជោគជ័យ!</b>\n\nឥឡូវអ្នកអាចត្រឡប់ទៅវេបសាយ <b>Sakura TopUp</b> ហើយចុច «ផ្ញើកូដផ្ទៀងផ្ទាត់ទៅ Telegram» ដើម្បីទទួលកូដ 6 ខ្ទង់សម្រាប់ចូលគណនីបាន។`,
      parse_mode: 'HTML',
    }).catch(() => {});
  }
}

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

export function parseTelegramChatIds(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(raw ?? '').split(/[\s,;]+/)) {
    const clean = part.trim();
    if (/^-?\d{5,20}$/.test(clean) && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function getTelegramConfig(): {
  token: string;
  chatId: string;
  chatIds: string[];
  configured: boolean;
} {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
  const rawChatIds = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() ?? '';
  const chatIds = parseTelegramChatIds(rawChatIds);
  return {
    token,
    chatId: chatIds[0] ?? '',
    chatIds,
    configured: Boolean(token && chatIds.length > 0),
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
      ? '✅ <b>ការបញ្ជាទិញត្រូវបានជោគជ័យ</b>'
      : order.status === 'checking'
        ? '⏳ <b>ស្ថានភាព៖ ទំនិញរបស់អ្នកកំពុងទិញ / ត្រួតពិនិត្យ</b>'
        : '✅ <b>ការបញ្ជាទិញត្រូវបានជោគជ័យ</b>';

  const lines = [
    statusHeader,
    '━━━━━━━━━━━━━━━━━━━━',
    `🆔 លេខបញ្ជាទិញ៖ <code>${escapeHtml(order.id)}</code>`,
  ];
  if (order.buyerName) {
    lines.push(`👤 ឈ្មោះភ្ញៀវ (អ្នកទិញ)៖ <b>${escapeHtml(order.buyerName)}</b>`);
  }
  lines.push(
    `📲 Telegram ភ្ញៀវ៖ <a href="https://t.me/${encodeURIComponent(cleanHandle)}">${escapeHtml(tgHandle)}</a>`,
    `🎮 ទំនិញ៖ <b>${escapeHtml(order.productTitle)}</b>`,
    `💎 កញ្ចប់/ពេជ្រ៖ <b>${escapeHtml(order.packageLabel)}</b> × ${Number(order.quantity)}`,
    `💰 តម្លៃសរុប៖ <b>$${Number(order.totalUsd).toFixed(2)}</b> (${escapeHtml(order.paymentMethod.toUpperCase())})`,
    `🎯 ID របស់ភ្ញៀវ៖ <code>${escapeHtml(idDisplay)}</code>`,
  );
  if (order.verifiedName) {
    lines.push(`🏷️ Username ក្នុងហ្គេម៖ <b>${escapeHtml(order.verifiedName)}</b>`);
  }
  lines.push(
    `🕒 ម៉ោង៖ <code>${escapeHtml(formatCambodiaTime())}</code> (Cambodia)`,
    '━━━━━━━━━━━━━━━━━━━━',
  );

  if (order.status === 'completed') {
    lines.push('🎉 ការបញ្ជាទិញត្រូវបានជោគជ័យ — បានបញ្ចប់ការទិញឱ្យភ្ញៀវរួចរាល់!');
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
  if (token) {
    const built = buildOrderTelegramMessage(order);
    const targets: Array<{ chatId: string; messageId: number }> = [];
    if (Array.isArray(order.telegramMessages) && order.telegramMessages.length > 0) {
      targets.push(...order.telegramMessages);
    } else if (order.telegramChatId && order.telegramMessageId) {
      targets.push({ chatId: order.telegramChatId, messageId: order.telegramMessageId });
    }
    await Promise.allSettled(
      targets.map(async (target) => {
        try {
          await telegramApiCall(token, 'editMessageText', {
            chat_id: target.chatId,
            message_id: target.messageId,
            text: built.text,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            reply_markup: built.replyMarkup ?? { inline_keyboard: [] },
          });
        } catch (err) {
          console.error('Failed to edit Telegram message:', err);
        }
      }),
    );
  }
  return order;
}

async function processTelegramCallbackQuery(callbackQuery: {
  id?: string;
  data?: string;
  from?: { id?: number };
  message?: { chat?: { id?: number | string }; message_id?: number };
}): Promise<void> {
  const { token, chatIds } = getTelegramConfig();
  if (!token) return;

  const data = String(callbackQuery.data ?? '');
  const cbId = String(callbackQuery.id ?? '');
  const incomingChatId = String(callbackQuery.message?.chat?.id ?? '');

  // Verify button click comes strictly from one of the configured admin/group chats (fail closed if unset)
  if (chatIds.length === 0 || !incomingChatId || !chatIds.includes(incomingChatId)) {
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

  if (callbackQuery.message?.message_id && incomingChatId) {
    const list = Array.isArray(existing.telegramMessages) ? [...existing.telegramMessages] : [];
    const already = list.some(
      (m) => m.chatId === incomingChatId && m.messageId === callbackQuery.message!.message_id,
    );
    if (!already) {
      list.push({ chatId: incomingChatId, messageId: callbackQuery.message.message_id });
    }
    existing.telegramMessages = list;
    existing.telegramMessageId = callbackQuery.message.message_id;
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

// Verify any signed-in Firebase ID token via Google Identity Toolkit
async function verifyFirebaseUserToken(
  req: express.Request,
): Promise<
  | { ok: true; uid: string; email: string; emailVerified: boolean }
  | { ok: false; status: number; error: string }
> {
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
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    const uid = String(user?.localId ?? '').trim();
    const email = String(user?.email ?? '').trim().toLowerCase();
    if (!uid) {
      return { ok: false, status: 401, error: 'Invalid sign-in token' };
    }
    return { ok: true, uid, email, emailVerified: Boolean(user?.emailVerified) };
  } catch {
    return { ok: false, status: 500, error: 'Auth verification failed' };
  }
}

// Verify Firebase ID token via Google Identity Toolkit without requiring IAM Admin SDK
async function verifyAdminRequest(
  req: express.Request,
): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  const userCheck = await verifyFirebaseUserToken(req);
  if (!userCheck.ok) {
    recordSecurityEventAndAlert(req.path || '/api/admin', 'unauthorized_admin_probe', req, {
      detail: 'Missing or invalid admin token',
    });
    return userCheck;
  }
  if (!userCheck.emailVerified || !ADMIN_ALLOWLIST.has(userCheck.email)) {
    recordSecurityEventAndAlert(req.path || '/api/admin', 'unauthorized_admin_probe', req, {
      actor: userCheck.email || userCheck.uid,
      detail: 'Non-admin account attempted admin route',
    });
    return { ok: false, status: 403, error: 'Forbidden: verified admin email required' };
  }
  return { ok: true, email: userCheck.email };
}

// Shared offset & webhook status so long-polling and on-demand /start checks never collide
let telegramPollingActive = false;
let telegramPollOffset = 0;
let telegramSyncInFlight: Promise<void> | null = null;
let cachedWebhookActive: { active: boolean; checkedAt: number } | null = null;

async function isTelegramWebhookActive(token: string, maxAgeMs = 60_000): Promise<boolean> {
  if (cachedWebhookActive && Date.now() - cachedWebhookActive.checkedAt < maxAgeMs) {
    return cachedWebhookActive.active;
  }
  try {
    const info = (await telegramApiCall(token, 'getWebhookInfo', {})) as {
      ok: boolean;
      result?: { url?: string };
    };
    const active = Boolean(info.ok && info.result?.url);
    cachedWebhookActive = { active, checkedAt: Date.now() };
    return active;
  } catch {
    return cachedWebhookActive?.active ?? false;
  }
}

async function processTelegramUpdateBatch(
  updates: Array<{
    update_id: number;
    callback_query?: {
      id?: string;
      data?: string;
      from?: { id?: number };
      message?: { chat?: { id?: number | string }; message_id?: number };
    };
    message?: TelegramIncomingMessage;
  }>,
): Promise<void> {
  for (const upd of updates) {
    if (upd.update_id + 1 > telegramPollOffset) {
      telegramPollOffset = upd.update_id + 1;
    }
    if (upd.callback_query) {
      await processTelegramCallbackQuery(upd.callback_query);
    }
    if (upd.message) {
      await processTelegramMessage(upd.message);
    }
  }
}

/**
 * On-demand non-blocking sync of pending /start messages from Telegram getUpdates.
 * Safely no-ops if a webhook is active so it never interferes with webhook delivery.
 */
async function syncTelegramBotUpdatesOnce(token: string): Promise<void> {
  if (!token) return;
  if (telegramSyncInFlight) return telegramSyncInFlight;

  const task = (async () => {
    const webhookActive = await isTelegramWebhookActive(token, 45_000);
    if (webhookActive) return;
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${token}/getUpdates?timeout=0&limit=50&offset=${telegramPollOffset}&allowed_updates=${encodeURIComponent(JSON.stringify(['callback_query', 'message']))}`,
        { signal: AbortSignal.timeout(4000) },
      );
      if (!res.ok) return;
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
          message?: TelegramIncomingMessage;
        }>;
      };
      if (data.ok && Array.isArray(data.result) && data.result.length > 0) {
        await processTelegramUpdateBatch(data.result);
      }
    } catch {
      // ignore transient network timeout
    }
  })().finally(() => {
    telegramSyncInFlight = null;
  });

  telegramSyncInFlight = task;
  return task;
}

async function maybeStartTelegramPolling(): Promise<void> {
  const { token } = getTelegramConfig();
  if (!token || telegramPollingActive) return;

  const webhookActive = await isTelegramWebhookActive(token, 0);
  if (webhookActive) {
    // A webhook is already configured — do not compete with getUpdates
    console.log('Telegram Bot webhook is active; skipping long-polling.');
    return;
  }

  telegramPollingActive = true;
  console.log('Telegram Bot long-polling enabled for inline order buttons & /start linking.');

  const loop = async () => {
    while (telegramPollingActive) {
      try {
        const res = await fetch(
          `https://api.telegram.org/bot${token}/getUpdates?timeout=25&offset=${telegramPollOffset}&allowed_updates=${encodeURIComponent(JSON.stringify(['callback_query', 'message']))}`,
          { signal: AbortSignal.timeout(32000) },
        );
        if (res.status === 409) {
          // Another instance or webhook is consuming updates — back off gently
          console.warn('Telegram getUpdates 409 conflict (another polling instance or webhook active).');
          await new Promise((r) => setTimeout(r, 12000));
          continue;
        }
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
            message?: TelegramIncomingMessage;
          }>;
        };
        if (data.ok && Array.isArray(data.result)) {
          await processTelegramUpdateBatch(data.result);
        }
      } catch {
        await new Promise((r) => setTimeout(r, 4000));
      }
    }
  };

  void loop();
}

const khqrStore = new FileKhqrOrderStore(DATA_DIR);

async function dispatchTelegramForWalletDeposit(opts: {
  referenceId: string;
  amountUsd: number;
  buyerEmail?: string;
  telegramUsername?: string;
  buyerName?: string;
  sourceLabel?: string;
}): Promise<boolean> {
  const ref = String(opts.referenceId ?? '').trim();
  if (ref && notifiedDepositRefs.has(ref)) return false;

  const { token, chatIds, configured } = getTelegramConfig();
  if (!configured) return false;

  const tgHandle = opts.telegramUsername ? extractTelegramHandle(opts.telegramUsername) : null;
  const cleanEmail = opts.buyerEmail ? sanitizeOrderText(opts.buyerEmail, 120) : '';
  const cleanName = opts.buyerName ? sanitizeOrderText(opts.buyerName, 100) : '';
  const displayUser = tgHandle
    ? `<a href="https://t.me/${encodeURIComponent(tgHandle)}">@${escapeHtml(tgHandle)}</a>${cleanName && cleanName !== `@${tgHandle}` ? ` (${escapeHtml(cleanName)})` : ''}`
    : escapeHtml(cleanName || 'Sakura Member');

  const lines = [
    '💰 <b>មានអតិថិជនដាក់លុយចូលកាបូប Sakura!</b>',
    '━━━━━━━━━━━━━━━━━━━━',
    `💵 ចំនួនទឹកប្រាក់៖ <b>$${Number(opts.amountUsd).toFixed(2)}</b>`,
  ];
  if (cleanEmail) {
    lines.push(`📧 Gmail៖ <code>${escapeHtml(cleanEmail)}</code>`);
  }
  lines.push(`👤 យូស័រណេម៖ ${displayUser}`);
  if (ref) {
    lines.push(`🆔 លេខយោង៖ <code>${escapeHtml(ref)}</code>`);
  }
  if (opts.sourceLabel) {
    lines.push(`✅ ស្ថានភាព៖ ${escapeHtml(opts.sourceLabel)}`);
  }
  lines.push(
    `🕒 ម៉ោង៖ <code>${escapeHtml(formatCambodiaTime())}</code> (Cambodia)`,
    '━━━━━━━━━━━━━━━━━━━━',
  );

  const text = lines.join('\n');
  const results = await Promise.allSettled(
    chatIds.map((cid) =>
      telegramApiCall(token, 'sendMessage', {
        chat_id: cid,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    ),
  );
  const anyOk = results.some((r) => r.status === 'fulfilled' && r.value.ok);

  if (anyOk && ref) {
    notifiedDepositRefs.add(ref);
    if (notifiedDepositRefs.size > 3000) {
      const oldest = notifiedDepositRefs.values().next().value;
      if (oldest) notifiedDepositRefs.delete(oldest);
    }
  }
  return anyOk;
}

async function dispatchTelegramForOrder(
  record: StoredOrderStatus,
  alertPrefix = '',
): Promise<{ sent: boolean; sentCount: number; failedCount: number; reason?: string }> {
  const { token, chatIds, configured } = getTelegramConfig();
  if (!configured) {
    return { sent: false, sentCount: 0, failedCount: 0, reason: 'telegram_not_configured' };
  }
  const built = buildOrderTelegramMessage(record);
  const sentMessages: Array<{ chatId: string; messageId: number }> = Array.isArray(
    record.telegramMessages,
  )
    ? [...record.telegramMessages]
    : [];
  let sentCount = 0;
  let failedCount = 0;
  let lastError: string | undefined;

  const settled = await Promise.allSettled(
    chatIds.map(async (cid) => {
      const tgRes = await telegramApiCall(token, 'sendMessage', {
        chat_id: cid,
        text: `${alertPrefix}${built.text}`,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        reply_markup: built.replyMarkup,
      });
      return { cid, tgRes };
    }),
  );

  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value.tgRes.ok) {
      sentCount += 1;
      const resObj = item.value.tgRes.result;
      if (resObj && typeof resObj === 'object') {
        const msgId = (resObj as { message_id?: number }).message_id;
        if (typeof msgId === 'number') {
          sentMessages.push({ chatId: item.value.cid, messageId: msgId });
        }
      }
    } else {
      failedCount += 1;
      if (item.status === 'fulfilled' && item.value.tgRes.description) {
        lastError = item.value.tgRes.description;
      }
    }
  }

  if (sentMessages.length > 0) {
    record.telegramMessages = sentMessages;
    record.telegramChatId = sentMessages[0].chatId;
    record.telegramMessageId = sentMessages[0].messageId;
    orderStore.set(record.id, record);
    saveOrdersStore();
  }

  return {
    sent: sentCount > 0,
    sentCount,
    failedCount,
    reason: sentCount > 0 ? undefined : (lastError ?? 'telegram_api_error'),
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (iframe-safe: omits X-Frame-Options for AI Studio preview)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    if (isProduction || req.secure) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Global scanner-path & URL attack probe guard (blocks /.env, /.git, ../, XSS, SQLi in URLs)
  app.use((req, res, next) => {
    const urlProbe = detectAttackPattern(req.originalUrl || req.url || '', {
      checkScannerPath: true,
    });
    if (urlProbe) {
      recordSecurityEventAndAlert(req.path || '/', urlProbe, req);
      res.status(403).json({ ok: false, error: 'Forbidden request.' });
      return;
    }
    next();
  });

  // Global API ceiling rate limiter + Same-Origin guard for state-changing POSTs
  app.use('/api', (req, res, next) => {
    if (req.path === '/webhooks/khqrpay' || req.path === '/telegram/webhook') {
      next();
      return;
    }
    if (isScopedRateLimited('api_global', req, 140, 60 * 1000, { banThreshold: 4, banDurationMs: 5 * 60 * 1000 })) {
      recordSecurityEventAndAlert(req.path, 'global_rate_limit', req);
      res.status(429).json({ ok: false, error: 'Too many requests. Please slow down.' });
      return;
    }
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
      const originOk = isAllowedSameOriginRequest({
        origin: req.get('origin'),
        host: req.get('host'),
        forwardedHost: req.get('x-forwarded-host'),
        appUrl: process.env.APP_URL,
        isProduction,
      });
      if (!originOk) {
        recordSecurityEventAndAlert(req.path, 'cross_origin_blocked', req);
        res.status(403).json({ ok: false, error: 'Cross-origin request blocked.' });
        return;
      }
    }
    next();
  });

  // Requirement 1: Mount KHQRPay webhook with raw body parser BEFORE express.json()!
  app.post(
    '/api/webhooks/khqrpay',
    express.raw({ type: 'application/json', limit: '64kb' }),
    createKhqrWebhookHandler({
      store: khqrStore,
      getWebhookSecret: () => getKhqrRuntimeConfig().webhookSecret,
      expectedLivemode: () => getKhqrRuntimeConfig().expectedLivemode,
      onOrderPaid: async (paidOrder, payment) => {
        // Trigger Telegram alert ONLY after verified payment.completed
        const isWalletDeposit = isWalletDepositDraft({
          referenceId: paidOrder.referenceId,
          orderKind: paidOrder.orderKind,
          productTitle: paidOrder.productTitle,
        });
        if (isWalletDeposit) {
          await dispatchTelegramForWalletDeposit({
            referenceId: paidOrder.referenceId,
            amountUsd: Number(paidOrder.expectedAmount),
            buyerEmail: paidOrder.buyerEmail,
            telegramUsername: paidOrder.telegramUsername,
            buyerName: paidOrder.buyerName,
            sourceLabel: `បង់ប្រាក់ផ្ទៀងផ្ទាត់រួចរាល់ (ABA KHQR · ${payment.amount} ${payment.currency}${paidOrder.late ? ' · LATE' : ''})`,
          }).catch((err) => {
            console.error('Telegram wallet deposit alert failed:', err);
          });
          return;
        }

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
          verifiedPayment: true,
          sourceAuth: 'khqrpay_webhook',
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

  // Protected Admin AI comment generator (route-scoped 1mb limit for inline post images, placed before global 64kb json parser)
  app.post(
    '/api/admin/generate-comments',
    express.json({ limit: '1mb' }),
    async (req, res) => {
      if (isScopedRateLimited('admin_ai_comments', req, 40, 60 * 1000)) {
        res.status(429).json({ ok: false, error: 'Too many AI generation requests. Please wait a moment.' });
        return;
      }
      const authCheck = await verifyAdminRequest(req);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ ok: false, error: authCheck.error });
        return;
      }

      const rawBody = (req.body ?? {}) as Record<string, unknown>;
      if (hasPrototypePollutionKey(rawBody)) {
        res.status(400).json({ ok: false, error: 'Invalid request payload.' });
        return;
      }

      const title = typeof rawBody.title === 'string' ? rawBody.title.trim().slice(0, 180) : '';
      const bodyText = typeof rawBody.body === 'string' ? rawBody.body.trim().slice(0, 4500) : '';
      const tag = typeof rawBody.tag === 'string' ? rawBody.tag.trim().slice(0, 32) : 'news';
      const hasVideo = Boolean(rawBody.hasVideo);
      const imageDataUrl =
        typeof rawBody.imageDataUrl === 'string' && rawBody.imageDataUrl.length <= 500000
          ? rawBody.imageDataUrl
          : undefined;
      const mediaCaptions = Array.isArray(rawBody.mediaCaptions)
        ? rawBody.mediaCaptions.filter((c): c is string => typeof c === 'string').slice(0, 6)
        : [];
      const avoidTexts = Array.isArray(rawBody.avoidTexts)
        ? rawBody.avoidTexts.filter((c): c is string => typeof c === 'string').slice(-90)
        : [];
      const count = Math.max(1, Math.min(35, Math.floor(Number(rawBody.count) || 15)));
      const batchIndex = Math.max(1, Math.floor(Number(rawBody.batchIndex) || 1));

      const rawVibe = String(rawBody.vibe ?? 'funny_personal');
      const vibe: AiCommentVibe =
        rawVibe === 'funny_personal' ||
        rawVibe === 'mixed' ||
        rawVibe === 'praise' ||
        rawVibe === 'questions'
          ? rawVibe
          : 'funny_personal';

      const rawLang = String(rawBody.language ?? 'bilingual');
      const language: AiCommentLanguage =
        rawLang === 'bilingual' || rawLang === 'km' || rawLang === 'en' ? rawLang : 'bilingual';

      if (!title && !bodyText && !imageDataUrl && mediaCaptions.length === 0) {
        res.status(400).json({ ok: false, error: 'Post content is empty. Please choose a post with text or media.' });
        return;
      }

      try {
        const result = await generateContextualComments({
          title,
          body: bodyText,
          tag,
          mediaCaptions,
          hasVideo,
          imageDataUrl,
          count,
          vibe,
          language,
          avoidTexts,
          batchIndex,
        });
        res.json({ ok: true, comments: result.comments, usedImage: result.usedImage });
      } catch (err: unknown) {
        const status =
          err && typeof err === 'object' && 'status' in err && typeof (err as { status?: number }).status === 'number'
            ? (err as { status: number }).status
            : 502;
        const message = err instanceof Error ? err.message : 'Failed to generate AI comments.';
        console.error('AI comment generation failed:', err);
        res.status(status >= 400 && status < 600 ? status : 502).json({
          ok: false,
          error:
            status === 403 || status === 400
              ? 'Gemini API key error — please check GEMINI_API_KEY in Settings > Secrets.'
              : status === 429
                ? 'AI rate limit reached — please wait a few seconds and try again.'
                : status === 503
                  ? message
                  : `AI generation error: ${message}`,
        });
      }
    },
  );

  app.use(express.json({ limit: '64kb' }));

  // Handle malformed JSON safely without leaking stack traces
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in (err as object)) {
      res.status(400).json({ ok: false, error: 'Invalid JSON payload.' });
      return;
    }
    next(err);
  });

  // Prototype-pollution & payload attack-pattern firewall on JSON /api requests
  app.use('/api', (req, res, next) => {
    if (req.path === '/webhooks/khqrpay' || req.path === '/telegram/webhook') {
      next();
      return;
    }
    if (req.body && typeof req.body === 'object') {
      if (hasPrototypePollutionKey(req.body)) {
        recordSecurityEventAndAlert(req.path, 'prototype_pollution', req);
        res.status(400).json({ ok: false, error: 'Forbidden payload structure.' });
        return;
      }
      // Inspect non-password string fields for XSS/SQLi/SSRF/command injection probes
      const scanFields = (obj: unknown, depth = 0): string | null => {
        if (depth > 4 || !obj || typeof obj !== 'object') return null;
        if (Array.isArray(obj)) {
          for (const item of obj.slice(0, 20)) {
            const hit = scanFields(item, depth + 1);
            if (hit) return hit;
          }
          return null;
        }
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
          if (/password|token|secret|signature|qrString/i.test(k)) continue;
          if (typeof v === 'string') {
            const hit = detectAttackPattern(v);
            if (hit) return `${hit} (field: ${k})`;
          } else if (v && typeof v === 'object') {
            const hit = scanFields(v, depth + 1);
            if (hit) return hit;
          }
        }
        return null;
      };
      const payloadHit = scanFields(req.body);
      if (payloadHit) {
        const reasonCode = payloadHit.split(' ')[0];
        recordSecurityEventAndAlert(req.path, reasonCode, req, {
          detail: payloadHit,
        });
        res.status(400).json({ ok: false, error: 'Suspicious input blocked by security shield.' });
        return;
      }
    }
    next();
  });

  app.post('/api/verify-account', async (req, res) => {
    if (isScopedRateLimited('verify_account', req, 25, 60 * 1000)) {
      res.status(429).json({
        ok: false,
        live: false,
        source: 'rate_limit',
        messageKm: 'សូមរង់ចាំបន្តិចមុនឆែកឈ្មោះម្តងទៀត។',
        messageEn: 'Too many lookups. Please wait a moment.',
      });
      return;
    }
    try {
      const body = (req.body ?? {}) as {
        productId?: string;
        playerId?: string;
        serverId?: string;
        artworkVariant?: string;
        productTitle?: string;
      };
      const productId = String(body.productId ?? '').trim().toLowerCase().slice(0, 120);
      const playerId = String(body.playerId ?? '').trim().slice(0, 200);
      const serverId = String(body.serverId ?? '').trim().slice(0, 60);
      const artworkVariant = String(body.artworkVariant ?? '').trim().toLowerCase().slice(0, 40);
      const productTitle = String(body.productTitle ?? '').trim().slice(0, 140);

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

      if (
        productId === 'roblox' ||
        artworkVariant === 'roblox' ||
        /\b(roblox|robux)\b/i.test(`${productId} ${productTitle}`)
      ) {
        res.json(await verifyRoblox(playerId));
        return;
      }

      const lookupHaystack = `${productId} ${artworkVariant} ${productTitle}`;
      const isMlbbLookup =
        productId === 'mlbb' ||
        productId === 'starlight-pass' ||
        artworkVariant === 'starlight' ||
        /(mlbb|mobile[\s_-]*legends?|starlight)/i.test(lookupHaystack);
      const isFreeFireLookup =
        productId === 'free-fire' ||
        /(free[\s_-]*fire|\bff\b)/i.test(lookupHaystack);

      if (
        productId.includes('telegram') ||
        /t\.me\//i.test(playerId) ||
        (playerId.startsWith('@') &&
          !isMlbbLookup &&
          !isFreeFireLookup &&
          productId !== 'valorant' &&
          productId !== 'pubg')
      ) {
        const result = await verifyTelegram(playerId);
        res.json(result);
        return;
      }

      if (isMlbbLookup) {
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

      if (isFreeFireLookup) {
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

  // ── Telegram Bot Order Notification & Live Status Endpoints (STRICTLY HARDENED) ──
  app.post('/api/telegram/notify-order', async (req, res) => {
    const ip = getClientIp(req);

    // 1. Silent honeypot trap for automated bots
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (hasHoneypotTrap(body)) {
      recordSecurityEventAndAlert('/api/telegram/notify-order', 'honeypot_triggered', req);
      res.status(400).json({ ok: false, sent: false, error: 'Invalid order submission' });
      return;
    }

    // 2. Global server-wide burst ceiling (blocks distributed botnets rotating IPs)
    const globalCheck = securityLimiter.check('notify_order_global', {
      maxRequests: 20,
      windowMs: 60 * 1000,
    });
    if (!globalCheck.allowed) {
      recordSecurityEventAndAlert('/api/telegram/notify-order', 'global_burst_cap', req);
      res.setHeader('Retry-After', String(globalCheck.retryAfterSec));
      res.status(429).json({ ok: false, sent: false, error: 'System busy. Please wait a moment.' });
      return;
    }

    // 3. Strict per-IP rate limit with progressive temporary ban on repeat abuse
    const ipCheck = securityLimiter.check(`notify_order_ip:${ip}`, {
      maxRequests: 4,
      windowMs: 10 * 60 * 1000,
      banThreshold: 3,
      banDurationMs: 15 * 60 * 1000,
    });
    if (!ipCheck.allowed) {
      recordSecurityEventAndAlert(
        '/api/telegram/notify-order',
        ipCheck.banned ? 'ip_temp_banned' : 'rate_limited_ip',
        req,
      );
      res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
      res.status(429).json({
        ok: false,
        sent: false,
        error: 'Too many order notifications. Please wait before trying again.',
      });
      return;
    }

    try {
      const id = safeOrderId(body.id);
      const productTitle = sanitizeOrderText(body.productTitle, 120);
      const packageLabel = sanitizeOrderText(body.packageLabel, 120);
      const playerId = sanitizeOrderText(body.playerId, 80);
      const serverId = body.serverId ? sanitizeOrderText(body.serverId, 40) : undefined;
      const verifiedName = body.verifiedName
        ? sanitizeOrderText(body.verifiedName, 80)
        : undefined;
      const buyerName = body.buyerName ? sanitizeOrderText(body.buyerName, 100) : undefined;
      const rawTg = sanitizeOrderText(body.telegramUsername, 64);
      const tgHandle = extractTelegramHandle(rawTg);
      const rawMethod = String(body.paymentMethod ?? 'aba').trim().toLowerCase();
      const paymentMethod: 'aba' | 'khqr' | 'wallet' =
        rawMethod === 'khqr' || rawMethod === 'wallet' ? rawMethod : 'aba';

      const pricing = validateOrderPricing({
        subtotalUsd: body.subtotalUsd ?? body.totalUsd,
        discountUsd: body.discountUsd ?? 0,
        totalUsd: body.totalUsd,
        quantity: body.quantity ?? 1,
        promoCode: body.promoCode,
        minTotalUsd: 0.05,
      });

      if (!id || !productTitle || !packageLabel || !playerId || !tgHandle || !pricing.ok) {
        securityEventLog.record('/api/telegram/notify-order', pricing.reason ?? 'invalid_fields', ip);
        res.status(400).json({
          ok: false,
          sent: false,
          error: 'Missing or invalid order fields',
        });
        return;
      }

      if (containsSpamUrl(productTitle) || containsSpamUrl(packageLabel) || containsSpamUrl(buyerName ?? '')) {
        recordSecurityEventAndAlert('/api/telegram/notify-order', 'spam_url_blocked', req, {
          actor: tgHandle ? `@${tgHandle}` : undefined,
        });
        res.status(400).json({ ok: false, sent: false, error: 'Invalid order text' });
        return;
      }

      // 4. Prevent overwriting existing orders (stops replay/resetting completed orders)
      const existingOrder = orderStore.get(id);
      if (existingOrder) {
        res.json({
          ok: true,
          sent: false,
          status: existingOrder.status,
          reason: 'already_recorded',
        });
        return;
      }

      // 5. Per-playerId target rate limit + duplicate order cooldown (stops targeted spam floods)
      const targetCheck = securityLimiter.check(`notify_target:${playerId.toLowerCase()}`, {
        maxRequests: 2,
        windowMs: 5 * 60 * 1000,
      });
      if (!targetCheck.allowed) {
        securityEventLog.record('/api/telegram/notify-order', 'target_spam_blocked', ip);
        res.setHeader('Retry-After', String(targetCheck.retryAfterSec));
        res.status(429).json({
          ok: false,
          sent: false,
          error: 'Too many orders for this player ID in a short time.',
        });
        return;
      }

      const dupFp = DuplicateOrderGuard.fingerprint({
        playerId,
        productTitle,
        packageLabel,
        quantity: pricing.quantity,
      });
      const dupCheck = duplicateOrderGuard.checkAndMark(dupFp, 90 * 1000);
      if (dupCheck.duplicate) {
        securityEventLog.record('/api/telegram/notify-order', 'duplicate_order_blocked', ip);
        res.setHeader('Retry-After', String(dupCheck.retryAfterSec));
        res.status(409).json({
          ok: false,
          sent: false,
          error: 'Duplicate order detected. Please wait before reordering the same package.',
        });
        return;
      }

      // 6. STRICT payment & session verification (CLOSES wallet spoofing & non-prod bypass!)
      let verifiedPayment = false;
      let sourceAuth = 'manual';
      let authoritativeTotal = pricing.totalUsd;

      if (paymentMethod === 'wallet') {
        // Check Telegram HMAC session FIRST, then Firebase ID token
        const tgAuth = verifyTelegramSessionToken(req);
        if (tgAuth.ok) {
          const account = tgAccounts.get(tgAuth.username);
          const matchedOrder = account?.orders?.find(
            (o) => o.id === id && o.paymentMethod === 'wallet' && o.status === 'confirmed',
          );
          if (!matchedOrder) {
            recordSecurityEventAndAlert('/api/telegram/notify-order', 'unverified_wallet_tg', req, {
              actor: `@${tgAuth.username}`,
            });
            res.status(403).json({
              ok: false,
              sent: false,
              error: 'Wallet payment has not been verified on the server.',
            });
            return;
          }
          verifiedPayment = true;
          sourceAuth = 'telegram_wallet';
          authoritativeTotal = matchedOrder.totalUsd;
        } else {
          const fbAuth = await verifyFirebaseUserToken(req);
          if (!fbAuth.ok) {
            recordSecurityEventAndAlert('/api/telegram/notify-order', 'unauth_wallet_spoof', req, {
              actor: tgHandle ? `@${tgHandle}` : undefined,
            });
            res.status(401).json({
              ok: false,
              sent: false,
              error: 'Sign-in verification required for wallet order notifications.',
            });
            return;
          }
          const userWalletLimit = securityLimiter.check(`notify_fb_wallet:${fbAuth.uid}`, {
            maxRequests: 5,
            windowMs: 10 * 60 * 1000,
          });
          if (!userWalletLimit.allowed) {
            securityEventLog.record('/api/telegram/notify-order', 'user_wallet_flood', ip);
            res.status(429).json({
              ok: false,
              sent: false,
              error: 'Too many wallet orders. Please wait a moment.',
            });
            return;
          }
          verifiedPayment = false;
          sourceAuth = 'firebase_wallet';
        }
      } else {
        const khqrCfg = getKhqrRuntimeConfig();
        if (khqrCfg.configured) {
          const paidRecord = khqrStore.getOrderByReference(id);
          if (!paidRecord || paidRecord.status !== 'paid') {
            recordSecurityEventAndAlert('/api/telegram/notify-order', 'unpaid_khqr_blocked', req, {
              actor: tgHandle ? `@${tgHandle}` : undefined,
              detail: `Ref: ${id}`,
            });
            res.status(402).json({
              ok: false,
              sent: false,
              error: 'Payment verification required before order notification.',
            });
            return;
          }
          verifiedPayment = true;
          sourceAuth = 'khqrpay_verified';
          authoritativeTotal = roundUsdServer(Number(paidRecord.expectedAmount));
        } else {
          // Offline/demo manual QR mode only (when KHQRPAY_SECRET_KEY is not configured)
          const manualCheck = securityLimiter.check(`notify_manual_ip:${ip}`, {
            maxRequests: 2,
            windowMs: 10 * 60 * 1000,
            banThreshold: 2,
            banDurationMs: 20 * 60 * 1000,
          });
          if (!manualCheck.allowed) {
            recordSecurityEventAndAlert('/api/telegram/notify-order', 'manual_mode_flood', req);
            res.status(429).json({
              ok: false,
              sent: false,
              error: 'Too many manual order requests. Please wait.',
            });
            return;
          }
          sourceAuth = 'manual_unverified';
        }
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
        quantity: pricing.quantity,
        totalUsd: authoritativeTotal,
        paymentMethod,
        status: 'pending',
        verifiedPayment,
        sourceAuth,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      orderStore.set(id, record);
      saveOrdersStore();

      const alertPrefix = verifiedPayment
        ? ''
        : '⚠️ <b>(សូមពិនិត្យវិក្កយបត្រ/កាបូបមុនទិញឱ្យភ្ញៀវ)</b>\n';
      const dispatch = await dispatchTelegramForOrder(record, alertPrefix);
      if (dispatch.reason === 'telegram_not_configured') {
        res.json({
          ok: true,
          sent: false,
          status: record.status,
          reason: 'telegram_not_configured',
        });
        return;
      }
      res.json({
        ok: true,
        sent: dispatch.sent,
        sentCount: dispatch.sentCount,
        failedCount: dispatch.failedCount,
        status: record.status,
        verifiedPayment,
        reason: dispatch.reason,
      });
    } catch (err) {
      console.error('notify-order error:', err);
      res.status(500).json({ ok: false, sent: false, error: 'Failed to process order notification' });
    }
  });

  // Live order status lookup for Delivery Truck tracker on all receipts
  app.get('/api/orders/status', (req, res) => {
    if (isScopedRateLimited('orders_status', req, 45, 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Too many status requests' });
      return;
    }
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

  // Public Order ID tracker (read-only, strictly masks PII before returning)
  app.get('/api/orders/track/:id', (req, res) => {
    if (isScopedRateLimited('order_track', req, 30, 60 * 1000)) {
      res.status(429).json({
        ok: false,
        error: 'rate_limited',
        messageKm: 'សូមរង់ចាំបន្តិចមុនស្វែងរកម្តងទៀត។',
        messageEn: 'Too many lookups. Please wait a moment.',
      });
      return;
    }
    const cleanId = safeOrderId(req.params.id);
    if (!cleanId) {
      res.status(400).json({
        ok: false,
        error: 'invalid_order_id',
        messageKm: 'ទម្រង់លេខ Order ID មិនត្រឹមត្រូវទេ (ឧ. SK-1234)។',
        messageEn: 'Invalid Order ID format (e.g. SK-1234).',
      });
      return;
    }

    const rec = orderStore.get(cleanId);
    if (!rec) {
      res.status(404).json({
        ok: false,
        error: 'not_found',
        messageKm: `រកមិនឃើញលេខកុម្ម៉ង់ ${cleanId} នៅក្នុងប្រព័ន្ធទេ។`,
        messageEn: `Order ${cleanId} was not found.`,
      });
      return;
    }

    const maskTarget = (raw: string): string => {
      const value = raw.trim();
      if (!value) return '***';
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
        const [local, domain] = value.split('@');
        return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
      }
      if (/^https?:\/\//i.test(value)) {
        try {
          const parsed = new URL(value);
          const host = parsed.hostname.replace(/^www\./i, '');
          const seg = parsed.pathname.replace(/^\//, '');
          if (!seg) return `${host}/***`;
          return `${host}/${seg.slice(0, Math.min(2, seg.length))}***${seg.length > 4 ? seg.slice(-2) : ''}`;
        } catch {
          return '***';
        }
      }
      if (value.startsWith('@') && value.length > 3) {
        const body = value.slice(1);
        return `@${body.slice(0, 2)}***${body.slice(-2)}`;
      }
      if (value.length <= 4) return `${value.slice(0, 1)}***`;
      return `${value.slice(0, 2)}***${value.slice(-2)}`;
    };

    res.json({
      ok: true,
      order: {
        id: rec.id,
        productTitle: rec.productTitle,
        packageLabel: rec.packageLabel,
        quantity: rec.quantity,
        totalUsd: rec.totalUsd,
        paymentMethod: rec.paymentMethod,
        status: rec.status,
        maskedTarget: maskTarget(rec.playerId || rec.telegramUsername || ''),
        createdAtIso: rec.createdAtIso,
        updatedAtIso: rec.updatedAtIso,
      },
    });
  });

  // Public Community Highlights: real masked verified/completed orders & Top Buyers leaderboard (zero PII!)
  app.get('/api/community/highlights', (req, res) => {
    if (isScopedRateLimited('community_highlights', req, 30, 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Too many requests' });
      return;
    }
    const maskBuyer = (raw?: string): string => {
      const clean = String(raw ?? '').trim();
      if (!clean) return 'Sa***';
      if (clean.startsWith('@') && clean.length > 3) {
        const body = clean.slice(1);
        return `@${body.slice(0, 2)}***${body.slice(-1)}`;
      }
      if (clean.length <= 2) return `${clean.slice(0, 1)}***`;
      return `${clean.slice(0, 2)}***${clean.slice(-1)}`;
    };

    const khqrConfigured = getKhqrRuntimeConfig().configured;
    const allOrders = Array.from(orderStore.values()).filter((o) =>
      khqrConfigured
        ? Boolean(o.verifiedPayment) || o.status === 'completed' || o.status === 'checking'
        : true,
    );
    allOrders.sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));

    const recentActivity = allOrders.slice(0, 12).map((o) => ({
      id: o.id,
      maskedBuyer: maskBuyer(o.buyerName || o.telegramUsername),
      productTitle: o.productTitle,
      packageLabel: o.packageLabel,
      totalUsd: o.totalUsd,
      createdAtIso: o.createdAtIso,
    }));

    const totals = new Map<string, { maskedBuyer: string; orderCount: number; totalUsd: number }>();
    for (const o of allOrders) {
      const key = (o.telegramUsername || o.buyerName || '').trim().toLowerCase();
      if (!key) continue;
      const existing = totals.get(key) ?? {
        maskedBuyer: maskBuyer(o.buyerName || o.telegramUsername),
        orderCount: 0,
        totalUsd: 0,
      };
      existing.orderCount += 1;
      existing.totalUsd = Math.round((existing.totalUsd + Math.max(0, Number(o.totalUsd) || 0)) * 100) / 100;
      totals.set(key, existing);
    }

    const leaderboard = Array.from(totals.values())
      .map((entry) => ({
        ...entry,
        points: Math.floor(Math.max(0, entry.totalUsd) * 10),
      }))
      .sort((a, b) => b.points - a.points || b.totalUsd - a.totalUsd || b.orderCount - a.orderCount)
      .slice(0, 100)
      .map((entry, idx) => ({ rank: idx + 1, ...entry }));

    res.json({
      ok: true,
      recentActivity,
      leaderboard,
      totalOrders: allOrders.length,
    });
  });

  // Public Customer Reviews endpoints
  app.get('/api/reviews', (_req, res) => {
    const ordered = [...reviewStore].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    const avg =
      ordered.length > 0
        ? Math.round((ordered.reduce((sum, r) => sum + r.rating, 0) / ordered.length) * 10) / 10
        : 0;
    res.json({
      ok: true,
      averageRating: avg,
      totalCount: ordered.length,
      reviews: ordered.slice(0, 40),
    });
  });

  app.post('/api/reviews', (req, res) => {
    const ip = getClientIp(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (hasHoneypotTrap(body)) {
      recordSecurityEventAndAlert('/api/reviews', 'honeypot_triggered', req);
      res.status(400).json({ ok: false, messageKm: 'សំណើមិនត្រឹមត្រូវ។', messageEn: 'Invalid submission.' });
      return;
    }

    const globalRev = securityLimiter.check('reviews_global', { maxRequests: 15, windowMs: 60 * 1000 });
    const ipRev = securityLimiter.check(`reviews_ip:${ip}`, {
      maxRequests: 2,
      windowMs: 10 * 60 * 1000,
      banThreshold: 3,
      banDurationMs: 30 * 60 * 1000,
    });
    if (!globalRev.allowed || !ipRev.allowed) {
      securityEventLog.record('/api/reviews', 'review_rate_limited', ip);
      res.status(429).json({
        ok: false,
        messageKm: 'សូមរង់ចាំបន្តិចមុននឹងផ្ញើមតិយោបល់ម្តងទៀត។',
        messageEn: 'Please wait a moment before posting another review.',
      });
      return;
    }

    const author = sanitizeOrderText(body.author, 40);
    const productTitle = sanitizeOrderText(body.productTitle || 'Sakura TopUp', 80);
    const comment = sanitizeOrderText(body.comment, 280);
    const rawRating = Math.round(Number(body.rating ?? 5));
    const rating = Math.max(1, Math.min(5, Number.isFinite(rawRating) ? rawRating : 5));

    const check = isSuspiciousReviewContent(author, comment);
    if (check.suspicious) {
      securityEventLog.record('/api/reviews', `review_rejected_${check.reason ?? 'invalid'}`, ip);
      res.status(400).json({
        ok: false,
        messageKm:
          check.reason === 'contains_url'
            ? 'មិនអនុញ្ញាតឱ្យដាក់ Link ក្នុងមតិយោបល់ទេ។'
            : 'សូមបញ្ចូលឈ្មោះ (យ៉ាងតិច ២ តួ) និងមតិយោបល់ត្រឹមត្រូវ (យ៉ាងតិច ៤ តួ)។',
        messageEn:
          check.reason === 'contains_url'
            ? 'Links are not allowed in customer reviews.'
            : 'Please enter a valid name (2+ chars) and review comment (4+ chars).',
      });
      return;
    }

    const fp = `${author.toLowerCase()}::${comment.toLowerCase()}`;
    if (recentReviewFingerprints.has(fp) || reviewStore.slice(-20).some((r) => `${r.author.toLowerCase()}::${r.comment.toLowerCase()}` === fp)) {
      securityEventLog.record('/api/reviews', 'duplicate_review_blocked', ip);
      res.status(409).json({
        ok: false,
        messageKm: 'មតិយោបល់នេះត្រូវបានផ្ញើរួចហើយ។',
        messageEn: 'This review was already submitted.',
      });
      return;
    }

    const review: StoredReview = {
      id: `RV-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      author,
      productTitle: productTitle || 'Sakura TopUp',
      rating,
      comment,
      createdAtIso: new Date().toISOString(),
    };
    reviewStore.push(review);
    recentReviewFingerprints.add(fp);
    if (recentReviewFingerprints.size > 200) {
      const oldest = recentReviewFingerprints.values().next().value;
      if (oldest) recentReviewFingerprints.delete(oldest);
    }
    if (reviewStore.length > 150) {
      reviewStore.splice(0, reviewStore.length - 150);
    }
    saveReviewsStore();
    res.status(201).json({ ok: true, review });
  });

  // Step 1: Check Telegram username (live name/avatar + registration status + bot link status)
  app.post('/api/auth/telegram/check', async (req, res) => {
    if (isScopedRateLimited('tg_auth_check', req, 15, 5 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'ស្នើសុំច្រើនដងពេក។ សូមរង់ចាំបន្តិច។',
        messageEn: 'Too many requests. Please wait a moment.',
      });
      return;
    }
    try {
      const rawUsername = String(req.body?.username ?? '').trim();
      const normalized = normalizeTgUsernameKey(rawUsername);
      if (!normalized) {
        res.status(400).json({
          ok: false,
          messageKm: 'សូមបញ្ចូល Telegram @username ឱ្យបានត្រឹមត្រូវ (3–32 តួអក្សរ)។',
          messageEn: 'Enter a valid Telegram @username (3–32 characters).',
        });
        return;
      }

      const { token } = getTelegramConfig();
      if (token && !tgChatLinks.has(normalized)) {
        await syncTelegramBotUpdatesOnce(token);
      }
      const [profile, botUsername] = await Promise.all([
        verifyTelegram(`@${normalized}`).catch(() => null),
        token ? getTelegramBotUsername() : Promise.resolve(''),
      ]);

      const existingAccount = tgAccounts.get(normalized);
      const linked = tgChatLinks.get(normalized);
      const displayName =
        (profile?.ok && profile.nickname) ||
        existingAccount?.displayName ||
        linked?.firstName ||
        `@${normalized}`;
      const avatarUrl = (profile?.ok && profile.avatarUrl) || existingAccount?.photoUrl || '';

      res.json({
        ok: true,
        username: `@${normalized}`,
        displayName,
        avatarUrl,
        verifiedPublic: Boolean(profile?.ok && profile.nickname),
        exists: Boolean(existingAccount),
        botConfigured: Boolean(token),
        botLinked: Boolean(linked),
        botUsername,
      });
    } catch (err) {
      console.error('telegram check error:', err);
      res.status(500).json({
        ok: false,
        messageKm: 'មិនអាចពិនិត្យគណនី Telegram បានទេនៅពេលនេះ។',
        messageEn: 'Could not check Telegram account right now.',
      });
    }
  });

  // Step 2: Validate password (and confirmPassword on register) and send 6-digit OTP via Telegram Bot
  app.post('/api/auth/telegram/send-otp', async (req, res) => {
    try {
      const ip = String(req.ip || req.socket.remoteAddress || 'local');
      if (isIpRateLimited(ip, 10, 5 * 60 * 1000)) {
        res.status(429).json({
          ok: false,
          messageKm: 'ស្នើសុំច្រើនដងពេក។ សូមរង់ចាំបន្តិចហើយសាកម្តងទៀត។',
          messageEn: 'Too many requests. Please wait a moment and try again.',
        });
        return;
      }

      const rawUsername = String(req.body?.username ?? '').trim();
      const password = String(req.body?.password ?? '');
      const confirmPassword = String(req.body?.confirmPassword ?? '');
      const displayNameInput = String(req.body?.displayName ?? '').trim().slice(0, 80);
      const photoUrlInput = String(req.body?.photoUrl ?? '').trim();
      const safePhotoUrl = isTrustedAvatarUrl(photoUrlInput) ? photoUrlInput.slice(0, 500) : '';
      const mode = req.body?.mode === 'register' ? 'register' : 'login';

      const normalized = normalizeTgUsernameKey(rawUsername);
      if (!normalized) {
        res.status(400).json({
          ok: false,
          messageKm: 'Telegram @username មិនត្រឹមត្រូវទេ។',
          messageEn: 'Invalid Telegram @username.',
        });
        return;
      }

      // Per-username cross-IP OTP bombing guard
      const otpUserCheck = securityLimiter.check(`otp_user:${normalized}`, {
        maxRequests: 3,
        windowMs: 10 * 60 * 1000,
      });
      if (!otpUserCheck.allowed) {
        securityEventLog.record('/api/auth/telegram/send-otp', 'otp_user_flood', ip);
        res.setHeader('Retry-After', String(otpUserCheck.retryAfterSec));
        res.status(429).json({
          ok: false,
          messageKm: 'គណនីនេះបានស្នើសុំកូដ OTP ច្រើនដងពេក។ សូមរង់ចាំ 10 នាទី។',
          messageEn: 'Too many OTP requests for this account. Please wait 10 minutes.',
        });
        return;
      }

      if (password.length < 6 || password.length > 128) {
        res.status(400).json({
          ok: false,
          messageKm: 'លេខសម្ងាត់ត្រូវមានយ៉ាងតិច 6 តួអក្សរ។',
          messageEn: 'Password must be at least 6 characters.',
        });
        return;
      }

      const existingAccount = tgAccounts.get(normalized);
      let passwordSalt: string | undefined;
      let passwordHash: string | undefined;

      if (mode === 'register') {
        if (existingAccount) {
          res.status(409).json({
            ok: false,
            messageKm: 'គណនី @username នេះបានចុះឈ្មោះរួចហើយ។ សូមចូលដោយប្រើលេខសម្ងាត់។',
            messageEn: 'This @username is already registered. Please log in with your password.',
          });
          return;
        }
        if (password !== confirmPassword) {
          res.status(400).json({
            ok: false,
            messageKm: 'លេខសម្ងាត់ និងការបញ្ជាក់លេខសម្ងាត់មិនដូចគ្នាទេ។',
            messageEn: 'Password and confirmation do not match.',
          });
          return;
        }
        const hashed = hashPasswordScrypt(password);
        passwordSalt = hashed.salt;
        passwordHash = hashed.hash;
      } else {
        if (!existingAccount) {
          res.status(404).json({
            ok: false,
            messageKm: 'មិនទាន់មានគណនីនេះទេ។ សូមបង្កើតលេខសម្ងាត់ថ្មីជាមុនសិន។',
            messageEn: 'Account not found. Please set a password first.',
          });
          return;
        }
        if (!verifyPasswordScrypt(password, existingAccount.passwordSalt, existingAccount.passwordHash)) {
          recordSecurityEventAndAlert('/api/auth/telegram/send-otp', 'auth_wrong_password', req, {
            actor: `@${normalized}`,
          });
          res.status(401).json({
            ok: false,
            messageKm: 'លេខសម្ងាត់មិនត្រឹមត្រូវទេ។ សូមពិនិត្យម្តងទៀត។',
            messageEn: 'Incorrect password. Please try again.',
          });
          return;
        }
      }

      const { token } = getTelegramConfig();
      if (!token) {
        res.status(503).json({
          ok: false,
          messageKm: 'ប្រព័ន្ធ Telegram Bot មិនទាន់បានកំណត់ TELEGRAM_BOT_TOKEN នៅលើ Server ទេ។',
          messageEn: 'Telegram Bot is not configured on the server yet.',
        });
        return;
      }

      let linked = tgChatLinks.get(normalized);
      if (!linked) {
        await syncTelegramBotUpdatesOnce(token);
        linked = tgChatLinks.get(normalized);
      }
      if (!linked) {
        const botUsername = await getTelegramBotUsername();
        res.status(409).json({
          ok: false,
          needsBotStart: true,
          botUsername,
          messageKm: botUsername
            ? `ដើម្បីផ្ញើកូដ 6 ខ្ទង់បាន សូមចុចបើក Bot @${botUsername} ហើយចុច Start ជាមុនសិន។`
            : 'សូមបើក Telegram Bot របស់ហាង ហើយចុច Start ជាមុនសិន ដើម្បីទទួលកូដផ្ទៀងផ្ទាត់។',
          messageEn: botUsername
            ? `Open @${botUsername} and tap Start first so we can send your 6-digit code.`
            : 'Open our Telegram Bot and tap Start first to receive your verification code.',
        });
        return;
      }

      const previous = tgPendingOtps.get(normalized);
      const now = Date.now();
      if (previous && now - previous.createdAt < 45 * 1000) {
        const waitSec = Math.ceil((45 * 1000 - (now - previous.createdAt)) / 1000);
        res.status(429).json({
          ok: false,
          retryAfterSec: waitSec,
          messageKm: `សូមរង់ចាំ ${waitSec} វិនាទី មុនផ្ញើកូដម្តងទៀត។`,
          messageEn: `Please wait ${waitSec}s before requesting another code.`,
        });
        return;
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const codeHash = hashOtpCode(normalized, code);
      const displayName =
        displayNameInput || existingAccount?.displayName || linked.firstName || `@${normalized}`;

      tgPendingOtps.set(normalized, {
        username: normalized,
        codeHash,
        mode,
        displayName,
        photoUrl: safePhotoUrl || existingAccount?.photoUrl || '',
        passwordSalt,
        passwordHash,
        expiresAt: now + 5 * 60 * 1000,
        createdAt: now,
        attempts: 0,
      });

      const sendResult = await telegramApiCall(token, 'sendMessage', {
        chat_id: linked.chatId,
        text:
          mode === 'register'
            ? `🔐 <b>លេខកូដបញ្ជាក់ការចុះឈ្មោះ Sakura TopUp</b>\n\nគណនី៖ <b>@${escapeHtml(normalized)}</b>\nកូដ OTP របស់អ្នក៖ <code>${code}</code>\n\n⏱ មានសុពលភាព 5 នាទី។ កុំចែករំលែកកូដនេះទៅអ្នកផ្សេង!`
            : `🔐 <b>លេខកូដចូលគណនី Sakura TopUp</b>\n\nគណនី៖ <b>@${escapeHtml(normalized)}</b>\nកូដ OTP របស់អ្នក៖ <code>${code}</code>\n\n⏱ មានសុពលភាព 5 នាទី។ បើមិនមែនអ្នកស្នើសុំទេ កុំឱ្យកូដនេះទៅនរណា!`,
        parse_mode: 'HTML',
      });

      if (!sendResult.ok) {
        tgPendingOtps.delete(normalized);
        res.status(502).json({
          ok: false,
          needsBotStart: true,
          botUsername: await getTelegramBotUsername(),
          messageKm: 'ផ្ញើកូដទៅ Telegram មិនបានសម្រេច។ សូមបើក Bot ហើយចុច Start ម្តងទៀត។',
          messageEn: 'Could not send OTP to Telegram. Please open the Bot and tap Start again.',
        });
        return;
      }

      res.json({
        ok: true,
        expiresInSec: 300,
        cooldownSec: 45,
        messageKm: `បានផ្ញើកូដ 6 ខ្ទង់ទៅ Telegram @${normalized} រួចរាល់!`,
        messageEn: `Sent a 6-digit code to Telegram @${normalized}!`,
      });
    } catch (err) {
      console.error('telegram send-otp error:', err);
      res.status(500).json({
        ok: false,
        messageKm: 'មានបញ្ហាបច្ចេកទេសពេលផ្ញើកូដ OTP។',
        messageEn: 'Server error while sending OTP.',
      });
    }
  });

  // Step 3: Verify 6-digit OTP (and finalize account creation on register)
  app.post('/api/auth/telegram/verify', (req, res) => {
    if (isScopedRateLimited('tg_auth_verify', req, 15, 5 * 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'សាកល្បងច្រើនដងពេក។ សូមរង់ចាំបន្តិចហើយសាកម្តងទៀត។',
        messageEn: 'Too many verification attempts. Please wait a moment.',
      });
      return;
    }
    const rawUsername = String(req.body?.username ?? '').trim();
    const code = String(req.body?.code ?? '').replace(/\D/g, '').slice(0, 6);
    const normalized = normalizeTgUsernameKey(rawUsername);

    if (!normalized || code.length !== 6) {
      res.status(400).json({
        ok: false,
        messageKm: 'សូមបញ្ចូលកូដផ្ទៀងផ្ទាត់ 6 ខ្ទង់ឱ្យបានគ្រប់។',
        messageEn: 'Please enter the full 6-digit verification code.',
      });
      return;
    }

    const pending = tgPendingOtps.get(normalized);
    if (!pending) {
      res.status(400).json({
        ok: false,
        messageKm: 'មិនមានកូដផ្ទៀងផ្ទាត់ទេ ឬកូដត្រូវបានប្រើរួចហើយ។ សូមផ្ញើកូដថ្មី។',
        messageEn: 'No active code found or it was already used. Please request a new code.',
      });
      return;
    }

    if (Date.now() > pending.expiresAt) {
      tgPendingOtps.delete(normalized);
      res.status(400).json({
        ok: false,
        messageKm: 'កូដផ្ទៀងផ្ទាត់ផុតកំណត់ហើយ (5 នាទី)។ សូមផ្ញើកូដថ្មី។',
        messageEn: 'Verification code expired (5 minutes). Please request a new one.',
      });
      return;
    }

    if (pending.attempts >= 5) {
      tgPendingOtps.delete(normalized);
      recordSecurityEventAndAlert('/api/auth/telegram/verify', 'otp_brute_force', req, {
        actor: `@${normalized}`,
      });
      res.status(429).json({
        ok: false,
        messageKm: 'បញ្ចូលកូដខុសច្រើនដងពេក។ សូមផ្ញើកូដថ្មី។',
        messageEn: 'Too many wrong attempts. Please request a new code.',
      });
      return;
    }

    const expectedHash = hashOtpCode(normalized, code);
    if (!safeEqualHex(expectedHash, pending.codeHash)) {
      pending.attempts += 1;
      recordSecurityEventAndAlert('/api/auth/telegram/verify', 'auth_wrong_otp', req, {
        actor: `@${normalized}`,
        detail: `Attempt ${pending.attempts}/5`,
      });
      res.status(401).json({
        ok: false,
        messageKm: `កូដផ្ទៀងផ្ទាត់មិនត្រឹមត្រូវទេ (នៅសល់ ${Math.max(0, 5 - pending.attempts)} ដង)។`,
        messageEn: `Invalid code (${Math.max(0, 5 - pending.attempts)} attempts left).`,
      });
      return;
    }

    // Valid OTP — consume immediately (single-use)
    tgPendingOtps.delete(normalized);

    const nowIso = new Date().toISOString();
    let account = tgAccounts.get(normalized);
    if (pending.mode === 'register') {
      if (!pending.passwordSalt || !pending.passwordHash) {
        res.status(500).json({ ok: false, messageKm: 'មិនអាចរក្សាទុកគណនីបានទេ។', messageEn: 'Could not save account.' });
        return;
      }
      account = {
        username: normalized,
        displayName: pending.displayName || `@${normalized}`,
        photoUrl: pending.photoUrl || '',
        passwordSalt: pending.passwordSalt,
        passwordHash: pending.passwordHash,
        walletBalanceUsd: 0,
        transactions: [],
        orders: [],
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      tgAccounts.set(normalized, account);
      saveTelegramAuthStore();
    } else if (!account) {
      res.status(404).json({ ok: false, messageKm: 'រកមិនឃើញគណនីទេ។', messageEn: 'Account not found.' });
      return;
    } else if (pending.photoUrl && pending.photoUrl !== account.photoUrl) {
      account.photoUrl = pending.photoUrl;
      account.updatedAtIso = nowIso;
      tgAccounts.set(normalized, account);
      saveTelegramAuthStore();
    }

    const token = createSignedTelegramSessionToken(normalized);
    setSessionCookie(req, res, token);
    const hydrated = hydrateTelegramAccountState(account);
    res.json({
      ok: true,
      token,
      user: {
        uid: `tg_${normalized}`,
        provider: 'telegram',
        displayName: account.displayName,
        handle: `@${normalized}`,
        photoUrl: account.photoUrl,
        walletBalanceUsd: hydrated.walletBalanceUsd,
        verifiedRole: account.verifiedRole ?? null,
      },
      transactions: hydrated.transactions,
      orders: hydrated.orders,
    });
  });

  // Clear HttpOnly member session cookie on sign out
  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Anonymous website visitor heartbeat (zero PII)
  app.post('/api/analytics/visit', (req, res) => {
    if (isScopedRateLimited('analytics_visit', req, 45, 5 * 60 * 1000)) {
      res.status(429).json({ ok: false });
      return;
    }
    const rawVisitorId = String(req.body?.visitorId ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitorId)) {
      res.status(400).json({ ok: false });
      return;
    }
    const isNewPageView = Boolean(req.body?.isNewPageView);
    rollVisitorDayIfNeeded();
    const wasSeenToday = visitorStatsState.todaySet.has(rawVisitorId);
    activeVisitors.set(rawVisitorId, Date.now());
    pruneActiveVisitors();

    let shouldPersist = false;
    if (!wasSeenToday) {
      visitorStatsState.todaySet.add(rawVisitorId);
      shouldPersist = true;
    }
    if (isNewPageView || !wasSeenToday) {
      visitorStatsState.totalVisits += 1;
      shouldPersist = true;
    }
    if (shouldPersist) {
      saveVisitorStats();
    }
    res.json({ ok: true });
  });

  const buildMemberSessionPayload = (account: TelegramAuthAccount) => {
    const hydrated = hydrateTelegramAccountState(account);
    const detectedProvider =
      account.provider ??
      (account.username.startsWith('email:')
        ? 'email'
        : account.username.startsWith('phone:')
          ? 'phone'
          : 'telegram');
    const cleanHandle =
      detectedProvider === 'email'
        ? account.email || account.username.replace(/^email:/, '')
        : detectedProvider === 'phone'
          ? account.phoneE164 || account.username.replace(/^phone:/, '')
          : `@${account.username}`;
    const adminMatch =
      detectedProvider === 'email' && ADMIN_ALLOWLIST.has(cleanHandle.trim().toLowerCase());
    const verifiedRole: 'admin' | 'verified' | null =
      account.verifiedRole ?? (adminMatch ? 'admin' : null);
    return {
      user: {
        uid:
          detectedProvider === 'telegram'
            ? `tg_${account.username}`
            : account.username,
        provider: detectedProvider,
        displayName: account.displayName,
        handle: cleanHandle,
        photoUrl: account.photoUrl,
        walletBalanceUsd: hydrated.walletBalanceUsd,
        carrier: account.carrier,
        verifiedRole,
        isAdminEmail: adminMatch,
      },
      transactions: hydrated.transactions,
      orders: hydrated.orders,
    };
  };

  // Live deployed app build version endpoint (never cached) for automatic update popups
  const SERVER_BOOT_BUILD_ID =
    process.env.RENDER_GIT_COMMIT?.trim().slice(0, 12) ||
    process.env.BUILD_ID?.trim().slice(0, 24) ||
    'dev';
  app.get('/api/app-version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    try {
      const versionFile = path.resolve(__dirname, 'dist', 'version.json');
      if (fs.existsSync(versionFile)) {
        const parsed = JSON.parse(fs.readFileSync(versionFile, 'utf8')) as {
          buildId?: string;
          builtAt?: string;
        };
        if (parsed.buildId) {
          res.json({
            ok: true,
            buildId: String(parsed.buildId),
            builtAt: String(parsed.builtAt ?? ''),
          });
          return;
        }
      }
    } catch {
      // fall through to env fallback
    }
    res.json({
      ok: true,
      buildId: SERVER_BOOT_BUILD_ID,
      builtAt: '',
    });
  });

  // Silent session probe on page load (returns 200 with authenticated: false for guests so console stays clean)
  app.get('/api/auth/session', (req, res) => {
    const authCheck = verifyTelegramSessionToken(req);
    if (!authCheck.ok) {
      res.json({ ok: true, authenticated: false });
      return;
    }
    const account = tgAccounts.get(authCheck.username);
    if (!account) {
      res.json({ ok: true, authenticated: false });
      return;
    }
    // Sliding renewal: refresh 30-day HttpOnly cookie on every valid visit so active users stay signed in
    setSessionCookie(req, res, createSignedTelegramSessionToken(account.username));
    res.json({
      ok: true,
      authenticated: true,
      ...buildMemberSessionPayload(account),
    });
  });

  // Protected member session endpoint: restores account, balance, badges, transactions & orders via Bearer or HttpOnly cookie
  app.get('/api/telegram/me', (req, res) => {
    const authCheck = verifyTelegramSessionToken(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const account = tgAccounts.get(authCheck.username);
    if (!account) {
      res.status(404).json({ ok: false, error: 'Account not found' });
      return;
    }
    res.json({
      ok: true,
      ...buildMemberSessionPayload(account),
    });
  });

  // Sync the signed-in caller's authoritative badge & avatar (Firebase ID token or HttpOnly session cookie)
  app.get('/api/auth/my-badge', async (req, res) => {
    let matchedAccount: TelegramAuthAccount | undefined;
    let verifiedEmail = '';

    const fbCheck = await verifyFirebaseUserToken(req);
    if (fbCheck.ok) {
      verifiedEmail = fbCheck.email.trim().toLowerCase();
      if (verifiedEmail) {
        matchedAccount = tgAccounts.get(`email:${verifiedEmail}`);
        if (!matchedAccount) {
          for (const acc of tgAccounts.values()) {
            if ((acc.email || '').trim().toLowerCase() === verifiedEmail) {
              matchedAccount = acc;
              break;
            }
          }
        }
      }
      const isOwnerEmail = Boolean(fbCheck.emailVerified && ADMIN_ALLOWLIST.has(verifiedEmail));
      res.json({
        ok: true,
        email: verifiedEmail,
        isOwnerEmail,
        verifiedRole: matchedAccount?.verifiedRole ?? (isOwnerEmail ? 'admin' : null),
        photoUrl: matchedAccount?.photoUrl || '',
        displayName: matchedAccount?.displayName || '',
      });
      return;
    }

    const cookieCheck = verifyTelegramSessionToken(req);
    if (!cookieCheck.ok) {
      res.json({ ok: true, email: '', isOwnerEmail: false, verifiedRole: null, photoUrl: '', displayName: '' });
      return;
    }
    matchedAccount = tgAccounts.get(cookieCheck.username);
    const email = (matchedAccount?.email || matchedAccount?.username.replace(/^email:/, '') || '').trim().toLowerCase();
    const isOwnerEmail = Boolean(matchedAccount?.provider === 'email' && ADMIN_ALLOWLIST.has(email));
    res.json({
      ok: true,
      email,
      isOwnerEmail,
      verifiedRole: matchedAccount?.verifiedRole ?? (isOwnerEmail ? 'admin' : null),
      photoUrl: matchedAccount?.photoUrl || '',
      displayName: matchedAccount?.displayName || '',
    });
  });

  registerMemberAuthRoutes({
    app,
    dataDir: DATA_DIR,
    accounts: tgAccounts as unknown as Map<string, MemberAuthAccount>,
    tgChatLinks,
    saveStore: saveTelegramAuthStore,
    hashPasswordScrypt,
    verifyPasswordScrypt,
    hashOtpCode,
    safeEqualHex,
    createSessionToken: createSignedTelegramSessionToken,
    setSessionCookie,
    clearSessionCookie,
    isAdminEmail: (email: string) => ADMIN_ALLOWLIST.has(email.trim().toLowerCase()),
    verifySessionToken: verifyTelegramSessionToken,
    isScopedRateLimited,
    hydrateAccountState: (acc) =>
      hydrateTelegramAccountState(acc as unknown as TelegramAuthAccount) as unknown as {
        walletBalanceUsd: number;
        transactions: Array<{
          id: string;
          type: 'deposit' | 'purchase';
          method: 'khqr' | 'aba' | 'wallet';
          amountUsd: number;
          description: string;
          createdAt: string;
        }>;
        orders: Array<Record<string, unknown>>;
      },
    getTelegramConfig,
    getTelegramBotUsername,
    telegramApiCall,
    syncTelegramBotUpdatesOnce,
    escapeHtml,
    recordSecurityAlert: recordSecurityEventAndAlert,
  });

  app.post('/api/telegram/deposit', (req, res) => {
    const authCheck = verifyTelegramSessionToken(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const depLimit = securityLimiter.check(`tg_deposit:${authCheck.username}`, {
      maxRequests: 8,
      windowMs: 5 * 60 * 1000,
    });
    if (!depLimit.allowed) {
      securityEventLog.record('/api/telegram/deposit', 'deposit_rate_limited', getClientIp(req));
      res.status(429).json({ ok: false, error: 'Too many deposit requests. Please wait.' });
      return;
    }
    const account = tgAccounts.get(authCheck.username);
    if (!account) {
      res.status(404).json({ ok: false, error: 'Account not found' });
      return;
    }
    const amountRaw = Number(req.body?.amountUsd);
    const methodRaw = req.body?.method === 'khqr' ? 'khqr' : 'aba';
    const paymentRef = safeOrderId(req.body?.paymentReference);
    const description = String(req.body?.description ?? `Wallet deposit (${methodRaw.toUpperCase()})`).trim().slice(0, 160);
    const createdAt = String(req.body?.createdAt ?? new Date().toISOString()).trim().slice(0, 64);

    if (!Number.isFinite(amountRaw) || amountRaw <= 0 || amountRaw > 5000) {
      res.status(400).json({ ok: false, error: 'Invalid deposit amount (must be between $0.01 and $5,000).' });
      return;
    }

    // Strict payment verification: ONLY credit wallet after verified paid KHQRPay webhook (single-use)
    if (!paymentRef) {
      res.status(403).json({
        ok: false,
        code: 'payment_verification_required',
        error: 'Verified KHQR payment reference is required before crediting wallet balance.',
      });
      return;
    }
    if (creditedPaymentRefs.has(paymentRef)) {
      res.status(409).json({
        ok: false,
        code: 'payment_already_credited',
        error: 'This payment reference has already been credited.',
      });
      return;
    }
    const khqrOrder = khqrStore.getOrderByReference(paymentRef);
    if (!khqrOrder || khqrOrder.status !== 'paid' || khqrOrder.expectedCurrency !== 'USD') {
      res.status(402).json({
        ok: false,
        code: 'payment_not_confirmed',
        error: 'KHQR payment has not been confirmed as paid yet.',
      });
      return;
    }
    const expectedMinor = toMinorUnits(khqrOrder.expectedAmount, 'USD');
    const requestedMinor = toMinorUnits(roundUsdServer(amountRaw).toFixed(2), 'USD');
    if (expectedMinor === null || requestedMinor === null || expectedMinor !== requestedMinor) {
      res.status(400).json({
        ok: false,
        code: 'amount_mismatch',
        error: 'Deposit amount does not match the verified payment amount.',
      });
      return;
    }

    const creditUsd = roundUsdServer(Number(khqrOrder.expectedAmount));
    const currentBal =
      typeof account.walletBalanceUsd === 'number' && Number.isFinite(account.walletBalanceUsd)
        ? Math.max(0, account.walletBalanceUsd)
        : 0;
    const nextBalance = Math.min(100000, roundUsdServer(currentBal + creditUsd));
    const tx: StoredWalletTx = {
      id: `TX-${paymentRef}`,
      type: 'deposit',
      method: methodRaw,
      amountUsd: creditUsd,
      description,
      createdAt,
    };

    creditedPaymentRefs.add(paymentRef);
    account.walletBalanceUsd = nextBalance;
    account.transactions = [tx, ...(account.transactions ?? [])].slice(0, 60);
    account.updatedAtIso = new Date().toISOString();
    tgAccounts.set(account.username, account);
    saveTelegramAuthStore();

    res.json({
      ok: true,
      walletBalanceUsd: nextBalance,
      transaction: tx,
    });
  });

  // Server-verified VIP Cashback claim (computes strictly from completed server-side orders)
  app.post('/api/telegram/claim-cashback', (req, res) => {
    const authCheck = verifyTelegramSessionToken(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const cbLimit = securityLimiter.check(`tg_cashback:${authCheck.username}`, {
      maxRequests: 5,
      windowMs: 5 * 60 * 1000,
    });
    if (!cbLimit.allowed) {
      securityEventLog.record('/api/telegram/claim-cashback', 'cashback_rate_limited', getClientIp(req));
      res.status(429).json({ ok: false, error: 'Too many cashback claims. Please wait.' });
      return;
    }
    const account = tgAccounts.get(authCheck.username);
    if (!account) {
      res.status(404).json({ ok: false, error: 'Account not found' });
      return;
    }
    const orders = account.orders ?? [];
    const totalSpent = orders.reduce(
      (sum, o) => sum + (Number.isFinite(o.totalUsd) ? Math.max(0, o.totalUsd) : 0),
      0,
    );
    const rate = totalSpent >= 100 ? 0.03 : totalSpent >= 25 ? 0.02 : 0.01;
    const alreadyClaimed = new Set(account.claimedCashbackOrderIds ?? []);
    const eligible = orders.filter((o) => o.status === 'completed' && !alreadyClaimed.has(o.id));
    if (eligible.length === 0) {
      res.status(400).json({ ok: false, error: 'No claimable cashback from completed orders.' });
      return;
    }
    const claimableUsd = roundUsdServer(
      eligible.reduce((sum, o) => sum + Math.max(0, o.totalUsd) * rate, 0),
    );
    if (claimableUsd <= 0) {
      res.status(400).json({ ok: false, error: 'No cashback available yet.' });
      return;
    }
    const currentBal =
      typeof account.walletBalanceUsd === 'number' && Number.isFinite(account.walletBalanceUsd)
        ? Math.max(0, account.walletBalanceUsd)
        : 0;
    const nextBalance = Math.min(100000, roundUsdServer(currentBal + claimableUsd));
    const tx: StoredWalletTx = {
      id: `CB-${Date.now()}`,
      type: 'deposit',
      method: 'wallet',
      amountUsd: claimableUsd,
      description: `VIP Cashback (${eligible.length} completed order${eligible.length > 1 ? 's' : ''})`,
      createdAt: new Date().toISOString(),
    };
    account.walletBalanceUsd = nextBalance;
    account.claimedCashbackOrderIds = [
      ...Array.from(alreadyClaimed),
      ...eligible.map((o) => o.id),
    ].slice(-500);
    account.transactions = [tx, ...(account.transactions ?? [])].slice(0, 60);
    account.updatedAtIso = new Date().toISOString();
    tgAccounts.set(account.username, account);
    saveTelegramAuthStore();

    res.json({
      ok: true,
      walletBalanceUsd: nextBalance,
      claimedUsd: claimableUsd,
      claimedOrderIds: eligible.map((o) => o.id),
      transaction: tx,
    });
  });

  // Update authenticated Telegram user's display name and/or avatar URL
  app.post('/api/telegram/profile', (req, res) => {
    const authCheck = verifyTelegramSessionToken(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const account = tgAccounts.get(authCheck.username);
    if (!account) {
      res.status(404).json({ ok: false, error: 'Account not found' });
      return;
    }
    const rawName = String(req.body?.displayName ?? '').trim().slice(0, 80);
    const rawPhoto = String(req.body?.photoUrl ?? '').trim();
    if (rawName.length < 2) {
      res.status(400).json({ ok: false, error: 'Display name must be at least 2 characters.' });
      return;
    }
    if (rawPhoto && rawPhoto.length > 500) {
      res.status(400).json({ ok: false, error: 'Photo URL is too long.' });
      return;
    }
    if (
      rawPhoto &&
      !/^https:\/\//i.test(rawPhoto) &&
      !rawPhoto.startsWith('/api/telegram/avatar/') &&
      !rawPhoto.startsWith('/api/auth/avatar/') &&
      !rawPhoto.startsWith('/assets/aistudio/')
    ) {
      res.status(400).json({ ok: false, error: 'Photo URL must use https://' });
      return;
    }
    account.displayName = rawName;
    account.photoUrl = rawPhoto;
    account.updatedAtIso = new Date().toISOString();
    tgAccounts.set(account.username, account);
    saveTelegramAuthStore();
    res.json({
      ok: true,
      displayName: account.displayName,
      photoUrl: account.photoUrl,
    });
  });

  // Protected Admin endpoint: manually credit a Telegram user's wallet after verifying ABA/KHQR screenshot
  app.post('/api/admin/telegram/credit-wallet', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const normalized = normalizeTgUsernameKey(String(req.body?.username ?? ''));
    const amountRaw = Number(req.body?.amountUsd);
    const note = String(req.body?.note ?? 'Admin verified deposit').trim().slice(0, 140);
    if (!normalized || !Number.isFinite(amountRaw) || amountRaw <= 0 || amountRaw > 5000) {
      res.status(400).json({ ok: false, error: 'Invalid username or deposit amount' });
      return;
    }
    const account = tgAccounts.get(normalized);
    if (!account) {
      res.status(404).json({ ok: false, error: 'Telegram account not found' });
      return;
    }
    const creditUsd = roundUsdServer(amountRaw);
    const currentBal =
      typeof account.walletBalanceUsd === 'number' && Number.isFinite(account.walletBalanceUsd)
        ? Math.max(0, account.walletBalanceUsd)
        : 0;
    const nextBalance = Math.min(100000, roundUsdServer(currentBal + creditUsd));
    const tx: StoredWalletTx = {
      id: `ADM-${Date.now()}`,
      type: 'deposit',
      method: 'aba',
      amountUsd: creditUsd,
      description: note,
      createdAt: new Date().toISOString(),
    };
    account.walletBalanceUsd = nextBalance;
    account.transactions = [tx, ...(account.transactions ?? [])].slice(0, 60);
    account.updatedAtIso = new Date().toISOString();
    tgAccounts.set(normalized, account);
    saveTelegramAuthStore();
    void dispatchTelegramForWalletDeposit({
      referenceId: tx.id,
      amountUsd: creditUsd,
      telegramUsername: `@${normalized}`,
      buyerName: account.displayName,
      sourceLabel: `បញ្ចូលដោយ Admin (${authCheck.email})`,
    }).catch(() => {});
    res.json({ ok: true, username: `@${normalized}`, walletBalanceUsd: nextBalance, transaction: tx });
  });

  // Helper to serialize member account safely for Admin panel (never returns password hashes/salts)
  const formatAdminMember = (account: TelegramAuthAccount) => {
    const provider: 'email' | 'phone' | 'telegram' =
      account.provider ??
      (account.username.startsWith('email:')
        ? 'email'
        : account.username.startsWith('phone:')
          ? 'phone'
          : 'telegram');
    const handle =
      provider === 'email'
        ? account.email || account.username.replace(/^email:/, '')
        : provider === 'phone'
          ? account.phoneE164 || account.username.replace(/^phone:/, '')
          : `@${account.username}`;
    const adminMatch = provider === 'email' && ADMIN_ALLOWLIST.has(handle.trim().toLowerCase());
    return {
      key: account.username,
      uid: provider === 'telegram' ? `tg_${account.username}` : account.username,
      provider,
      displayName: account.displayName,
      handle,
      photoUrl: account.photoUrl || '',
      carrier: account.carrier || '',
      walletBalanceUsd: roundUsdServer(
        typeof account.walletBalanceUsd === 'number' && Number.isFinite(account.walletBalanceUsd)
          ? Math.max(0, account.walletBalanceUsd)
          : 0,
      ),
      verifiedRole: account.verifiedRole ?? (adminMatch ? 'admin' : null),
      isAdminEmail: adminMatch,
      ordersCount: Array.isArray(account.orders) ? account.orders.length : 0,
      createdAtIso: account.createdAtIso,
      updatedAtIso: account.updatedAtIso,
    };
  };

  const resolveAdminTargetAccounts = (rawTarget: string): TelegramAuthAccount[] => {
    const cleaned = rawTarget.trim().toLowerCase();
    if (!cleaned) return [];
    const direct = tgAccounts.get(cleaned);
    if (direct) return [direct];

    const strippedHandle = cleaned.replace(/^@+/, '');
    const tgDirect = tgAccounts.get(strippedHandle);
    if (tgDirect) return [tgDirect];

    const emailKey = `email:${cleaned}`;
    if (tgAccounts.has(emailKey)) return [tgAccounts.get(emailKey)!];

    const phoneDigits = cleaned.replace(/[^\d+]/g, '');
    if (phoneDigits.length >= 8) {
      const normalizedKh = phoneDigits.startsWith('+855')
        ? phoneDigits
        : phoneDigits.startsWith('855')
          ? `+${phoneDigits}`
          : phoneDigits.startsWith('0')
            ? `+855${phoneDigits.slice(1)}`
            : `+855${phoneDigits}`;
      const phKey = `phone:${normalizedKh}`;
      if (tgAccounts.has(phKey)) return [tgAccounts.get(phKey)!];
    }

    // Exact case-insensitive display name match
    const matches: TelegramAuthAccount[] = [];
    for (const acc of tgAccounts.values()) {
      const nameLower = (acc.displayName || '').trim().toLowerCase();
      const emailLower = (acc.email || '').trim().toLowerCase();
      const phoneLower = (acc.phoneE164 || '').trim().toLowerCase();
      if (
        nameLower === cleaned ||
        emailLower === cleaned ||
        phoneLower === cleaned ||
        acc.username.toLowerCase() === strippedHandle
      ) {
        matches.push(acc);
      }
    }
    return matches;
  };

  // Protected Admin Stats (live online visitors, daily uniques, total views, member & badge counts)
  app.get('/api/admin/stats', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    rollVisitorDayIfNeeded();
    const onlineNow = pruneActiveVisitors();
    let verifiedCount = 0;
    let adminBadgeCount = 0;
    for (const acc of tgAccounts.values()) {
      const handle = acc.email || acc.username.replace(/^email:/, '');
      const role = acc.verifiedRole ?? (acc.provider === 'email' && ADMIN_ALLOWLIST.has(handle.toLowerCase()) ? 'admin' : null);
      if (role === 'admin') {
        adminBadgeCount += 1;
        verifiedCount += 1;
      } else if (role === 'verified') {
        verifiedCount += 1;
      }
    }
    res.json({
      ok: true,
      onlineNow,
      todayVisitors: visitorStatsState.todaySet.size,
      totalVisits: visitorStatsState.totalVisits,
      totalMembers: tgAccounts.size,
      verifiedCount,
      adminBadgeCount,
      persistentDiskConfigured: Boolean(CONFIGURED_PERSISTENT_DIR),
    });
  });

  // ---- Announcement Engagement Store (comments, replies, post likes, comment likes) ----
  // Enables Email / Phone / Telegram cookie-authenticated members to like, comment, and reply
  // without ever being forced into a Firebase Google login loop.
  interface StoredAnnouncementComment {
    id: string;
    postId: string;
    authorUid: string;
    authorName: string;
    authorPhotoUrl: string;
    isOwner: boolean;
    isAdminVerified?: boolean;
    parentId?: string;
    replyToName?: string;
    likeCount: number;
    likedBy: string[];
    text: string;
    createdAtIso: string;
  }

  interface StoredPostEngagement {
    likedBy: string[];
    comments: StoredAnnouncementComment[];
  }

  const ENGAGEMENT_FILE = path.resolve(DATA_DIR, 'announcements-engagement.json');
  const engagementStore = new Map<string, StoredPostEngagement>();

  const loadEngagementStore = () => {
    try {
      if (!fs.existsSync(ENGAGEMENT_FILE)) return;
      const raw = fs.readFileSync(ENGAGEMENT_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, StoredPostEngagement>;
      if (parsed && typeof parsed === 'object') {
        for (const [postId, entry] of Object.entries(parsed)) {
          if (!/^[a-zA-Z0-9_-]{4,64}$/.test(postId) || !entry || typeof entry !== 'object') continue;
          engagementStore.set(postId, {
            likedBy: Array.isArray(entry.likedBy) ? entry.likedBy.filter((x) => typeof x === 'string') : [],
            comments: Array.isArray(entry.comments) ? entry.comments : [],
          });
        }
      }
    } catch (err) {
      console.error('Could not load announcements-engagement.json:', err);
    }
  };

  const saveEngagementStore = () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const obj: Record<string, StoredPostEngagement> = {};
      for (const [k, v] of Array.from(engagementStore.entries()).slice(-120)) {
        obj[k] = v;
      }
      const tmp = `${ENGAGEMENT_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
      fs.renameSync(tmp, ENGAGEMENT_FILE);
    } catch (err) {
      console.error('Could not save announcements-engagement.json:', err);
    }
  };

  loadEngagementStore();

  const getOrCreatePostEngagement = (postId: string): StoredPostEngagement => {
    const existing = engagementStore.get(postId);
    if (existing) return existing;
    const fresh: StoredPostEngagement = { likedBy: [], comments: [] };
    engagementStore.set(postId, fresh);
    return fresh;
  };

  const isValidAnnouncementIdParam = (raw: string): boolean => /^[a-zA-Z0-9_-]{4,64}$/.test(raw);

  const resolveOptionalActor = async (req: express.Request): Promise<{
    uid: string;
    displayName: string;
    photoUrl: string;
    isOwner: boolean;
    isAdminVerified: boolean;
  } | null> => {
    const fbCheck = await verifyFirebaseUserToken(req);
    if (fbCheck.ok) {
      const email = fbCheck.email.trim().toLowerCase();
      const isOwner = Boolean(fbCheck.emailVerified && ADMIN_ALLOWLIST.has(email));
      const matched = email ? tgAccounts.get(`email:${email}`) : undefined;
      return {
        uid: `fb:${fbCheck.uid}`,
        displayName: (matched?.displayName || email.split('@')[0] || 'Member').slice(0, 80),
        photoUrl: (matched?.photoUrl || '').slice(0, 500),
        isOwner,
        isAdminVerified: matched?.verifiedRole === 'admin',
      };
    }
    const cookieCheck = verifyTelegramSessionToken(req);
    if (cookieCheck.ok) {
      const acc = tgAccounts.get(cookieCheck.username);
      if (!acc) return null;
      const email = (acc.email || acc.username.replace(/^email:/, '')).trim().toLowerCase();
      const isOwner = Boolean(acc.provider === 'email' && ADMIN_ALLOWLIST.has(email));
      return {
        uid: `m:${acc.username}`,
        displayName: (acc.displayName || acc.username || 'Member').slice(0, 80),
        photoUrl: (acc.photoUrl || '').slice(0, 500),
        isOwner,
        isAdminVerified: acc.verifiedRole === 'admin',
      };
    }
    return null;
  };

  app.get('/api/announcements/engagement', async (req, res) => {
    const rawIds = String(req.query?.postIds ?? '').trim();
    const postIds = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter((s) => isValidAnnouncementIdParam(s))
      .slice(0, 40);
    const actor = await resolveOptionalActor(req);
    const summary: Record<string, { likeDelta: number; commentDelta: number; likedByMe: boolean }> = {};
    for (const pid of postIds) {
      const entry = engagementStore.get(pid);
      if (!entry) {
        summary[pid] = { likeDelta: 0, commentDelta: 0, likedByMe: false };
      } else {
        summary[pid] = {
          likeDelta: entry.likedBy.length,
          commentDelta: entry.comments.length,
          likedByMe: Boolean(actor && entry.likedBy.includes(actor.uid)),
        };
      }
    }
    res.json({ ok: true, summary });
  });

  app.get('/api/announcements/:postId/engagement', async (req, res) => {
    const postId = String(req.params.postId ?? '').trim();
    if (!isValidAnnouncementIdParam(postId)) {
      res.status(400).json({ ok: false, error: 'Invalid post ID' });
      return;
    }
    const actor = await resolveOptionalActor(req);
    const entry = engagementStore.get(postId);
    const comments = (entry?.comments ?? []).map((c) => ({
      id: c.id,
      postId: c.postId,
      authorUid: c.authorUid,
      authorName: c.authorName,
      authorPhotoUrl: c.authorPhotoUrl,
      isOwner: Boolean(c.isOwner),
      isAdminVerified: Boolean(c.isAdminVerified),
      parentId: c.parentId,
      replyToName: c.replyToName,
      likeCount: c.likedBy.length,
      text: c.text,
      createdAtIso: c.createdAtIso,
    }));
    const likedCommentIds = actor
      ? (entry?.comments ?? []).filter((c) => c.likedBy.includes(actor.uid)).map((c) => c.id)
      : [];
    res.json({
      ok: true,
      postId,
      actorUid: actor?.uid ?? null,
      postLikeDelta: entry?.likedBy.length ?? 0,
      postCommentDelta: entry?.comments.length ?? 0,
      postLikedByMe: Boolean(actor && entry?.likedBy.includes(actor.uid)),
      likedCommentIds,
      comments,
    });
  });

  app.post('/api/announcements/:postId/like', async (req, res) => {
    const postId = String(req.params.postId ?? '').trim();
    if (!isValidAnnouncementIdParam(postId)) {
      res.status(400).json({ ok: false, error: 'Invalid post ID' });
      return;
    }
    const actor = await resolveOptionalActor(req);
    if (!actor) {
      res.status(401).json({ ok: false, error: 'Please sign in first.' });
      return;
    }
    const entry = getOrCreatePostEngagement(postId);
    const idx = entry.likedBy.indexOf(actor.uid);
    let liked = false;
    if (idx >= 0) {
      entry.likedBy.splice(idx, 1);
      liked = false;
    } else {
      entry.likedBy.push(actor.uid);
      liked = true;
    }
    saveEngagementStore();
    res.json({ ok: true, liked, likeDelta: entry.likedBy.length });
  });

  app.post('/api/announcements/:postId/comments', async (req, res) => {
    const postId = String(req.params.postId ?? '').trim();
    if (!isValidAnnouncementIdParam(postId)) {
      res.status(400).json({ ok: false, error: 'Invalid post ID' });
      return;
    }
    const actor = await resolveOptionalActor(req);
    if (!actor) {
      res.status(401).json({ ok: false, error: 'Please sign in first.' });
      return;
    }
    const rate = securityLimiter.check(`cmt:${actor.uid}`, {
      maxRequests: 15,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) {
      res.status(429).json({ ok: false, error: 'Slow down — too many comments.' });
      return;
    }
    const text = String(req.body?.text ?? '').trim().slice(0, 1200);
    if (!text) {
      res.status(400).json({ ok: false, error: 'Comment text is required.' });
      return;
    }
    const parentIdRaw = typeof req.body?.parentId === 'string' ? req.body.parentId.trim() : '';
    const parentId = parentIdRaw && isValidAnnouncementIdParam(parentIdRaw) ? parentIdRaw : undefined;
    const replyToName =
      typeof req.body?.replyToName === 'string' && req.body.replyToName.trim()
        ? req.body.replyToName.trim().slice(0, 80)
        : undefined;
    const idRaw = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    const commentId =
      idRaw && /^[a-zA-Z0-9_-]{6,64}$/.test(idRaw)
        ? idRaw
        : `cmt_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

    const entry = getOrCreatePostEngagement(postId);
    const created: StoredAnnouncementComment = {
      id: commentId,
      postId,
      authorUid: actor.uid,
      authorName: actor.displayName,
      authorPhotoUrl: actor.photoUrl,
      isOwner: actor.isOwner,
      isAdminVerified: actor.isAdminVerified,
      parentId,
      replyToName,
      likeCount: 0,
      likedBy: [],
      text,
      createdAtIso: new Date().toISOString(),
    };
    entry.comments = [created, ...entry.comments].slice(0, 400);
    saveEngagementStore();
    res.json({
      ok: true,
      comment: {
        id: created.id,
        postId: created.postId,
        authorUid: created.authorUid,
        authorName: created.authorName,
        authorPhotoUrl: created.authorPhotoUrl,
        isOwner: created.isOwner,
        isAdminVerified: created.isAdminVerified,
        parentId: created.parentId,
        replyToName: created.replyToName,
        likeCount: 0,
        text: created.text,
        createdAtIso: created.createdAtIso,
      },
      commentDelta: entry.comments.length,
    });
  });

  app.post('/api/announcements/:postId/comments/:commentId/like', async (req, res) => {
    const postId = String(req.params.postId ?? '').trim();
    const commentId = String(req.params.commentId ?? '').trim();
    if (!isValidAnnouncementIdParam(postId) || !isValidAnnouncementIdParam(commentId)) {
      res.status(400).json({ ok: false, error: 'Invalid ID' });
      return;
    }
    const actor = await resolveOptionalActor(req);
    if (!actor) {
      res.status(401).json({ ok: false, error: 'Please sign in first.' });
      return;
    }
    const entry = engagementStore.get(postId);
    const target = entry?.comments.find((c) => c.id === commentId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Comment not found' });
      return;
    }
    const idx = target.likedBy.indexOf(actor.uid);
    let liked = false;
    if (idx >= 0) {
      target.likedBy.splice(idx, 1);
      liked = false;
    } else {
      target.likedBy.push(actor.uid);
      liked = true;
    }
    target.likeCount = target.likedBy.length;
    saveEngagementStore();
    res.json({ ok: true, liked, likeCount: target.likeCount });
  });

  app.delete('/api/announcements/:postId/comments/:commentId', async (req, res) => {
    const postId = String(req.params.postId ?? '').trim();
    const commentId = String(req.params.commentId ?? '').trim();
    if (!isValidAnnouncementIdParam(postId) || !isValidAnnouncementIdParam(commentId)) {
      res.status(400).json({ ok: false, error: 'Invalid ID' });
      return;
    }
    const actor = await resolveOptionalActor(req);
    if (!actor) {
      res.status(401).json({ ok: false, error: 'Please sign in first.' });
      return;
    }
    const entry = engagementStore.get(postId);
    if (!entry) {
      res.status(404).json({ ok: false, error: 'Post engagement not found' });
      return;
    }
    const target = entry.comments.find((c) => c.id === commentId);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Comment not found' });
      return;
    }
    if (target.authorUid !== actor.uid && !actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Not allowed to delete this comment.' });
      return;
    }
    entry.comments = entry.comments.filter((c) => c.id !== commentId);
    saveEngagementStore();
    res.json({ ok: true, commentDelta: entry.comments.length });
  });

  // Protected Admin Members List / Search
  app.get('/api/admin/members', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const q = String(req.query?.q ?? '').trim().toLowerCase().slice(0, 100);
    const items = Array.from(tgAccounts.values())
      .map(formatAdminMember)
      .filter((m) => {
        if (!q) return true;
        return (
          m.displayName.toLowerCase().includes(q) ||
          m.handle.toLowerCase().includes(q) ||
          m.key.toLowerCase().includes(q) ||
          m.provider.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rank = (r: 'admin' | 'verified' | null) => (r === 'admin' ? 2 : r === 'verified' ? 1 : 0);
        const diff = rank(b.verifiedRole) - rank(a.verifiedRole);
        if (diff !== 0) return diff;
        return String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || ''));
      })
      .slice(0, 200);
    res.json({ ok: true, members: items });
  });

  // Protected Admin Account Verification (assign/remove real Admin or Verified badge)
  app.post('/api/admin/members/verify', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const target = String(req.body?.target ?? '').trim().slice(0, 120);
    const rawRole = req.body?.role;
    const role: 'admin' | 'verified' | null =
      rawRole === 'admin' ? 'admin' : rawRole === 'verified' ? 'verified' : null;
    if (!target) {
      res.status(400).json({ ok: false, error: 'Please enter a member name, email, phone, or @username.' });
      return;
    }
    const matches = resolveAdminTargetAccounts(target);
    if (matches.length === 0) {
      res.status(404).json({ ok: false, error: 'Member not found. Ask them to sign in first or check the exact name/email/phone/@username.' });
      return;
    }
    if (matches.length > 1) {
      res.status(409).json({ ok: false, error: 'Multiple accounts share that name. Please select the account from the list or use email/phone/@username.' });
      return;
    }
    const account = matches[0];
    account.verifiedRole = role;
    account.updatedAtIso = new Date().toISOString();
    tgAccounts.set(account.username, account);
    saveTelegramAuthStore();
    res.json({ ok: true, member: formatAdminMember(account) });
  });

  // Protected Admin Test Wallet Credit (up to $10,000 for testing or setting balance)
  app.post('/api/admin/members/test-credit', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const target = String(req.body?.target ?? '').trim().slice(0, 120);
    const amountRaw = Number(req.body?.amountUsd);
    const mode: 'add' | 'set' = req.body?.mode === 'set' ? 'set' : 'add';
    const noteRaw = String(req.body?.note ?? '').trim().slice(0, 120);

    if (!target || !Number.isFinite(amountRaw)) {
      res.status(400).json({ ok: false, error: 'Invalid member target or amount.' });
      return;
    }
    if (mode === 'set' && (amountRaw < 0 || amountRaw > 10000)) {
      res.status(400).json({ ok: false, error: 'Test wallet balance must be between $0 and $10,000.' });
      return;
    }
    if (mode === 'add' && (amountRaw <= 0 || amountRaw > 10000)) {
      res.status(400).json({ ok: false, error: 'Add amount must be between $0.01 and $10,000.' });
      return;
    }

    const matches = resolveAdminTargetAccounts(target);
    if (matches.length === 0) {
      res.status(404).json({ ok: false, error: 'Member not found. Use an existing member account from the list below.' });
      return;
    }
    if (matches.length > 1) {
      res.status(409).json({ ok: false, error: 'Multiple accounts match that name. Use email/phone/@username or click the member card.' });
      return;
    }

    const account = matches[0];
    const currentBal =
      typeof account.walletBalanceUsd === 'number' && Number.isFinite(account.walletBalanceUsd)
        ? Math.max(0, account.walletBalanceUsd)
        : 0;
    const roundedAmt = roundUsdServer(amountRaw);
    const nextBalance =
      mode === 'set'
        ? Math.min(10000, Math.max(0, roundedAmt))
        : Math.min(100000, roundUsdServer(currentBal + roundedAmt));
    const delta = roundUsdServer(nextBalance - currentBal);
    const txDesc =
      noteRaw ||
      (mode === 'set'
        ? `[Admin Test] Set balance to $${nextBalance.toFixed(2)}`
        : `[Admin Test] Added $${roundedAmt.toFixed(2)} test credit`);
    const tx: StoredWalletTx = {
      id: `TEST-${Date.now()}`,
      type: delta >= 0 ? 'deposit' : 'purchase',
      method: 'wallet',
      amountUsd: Math.abs(delta),
      description: txDesc,
      createdAt: new Date().toISOString(),
    };
    account.walletBalanceUsd = nextBalance;
    account.transactions = [tx, ...(account.transactions ?? [])].slice(0, 60);
    account.updatedAtIso = new Date().toISOString();
    tgAccounts.set(account.username, account);
    saveTelegramAuthStore();
    res.json({
      ok: true,
      member: formatAdminMember(account),
      walletBalanceUsd: nextBalance,
      transaction: tx,
    });
  });

  app.post('/api/telegram/order', (req, res) => {
    const ip = getClientIp(req);
    const authCheck = verifyTelegramSessionToken(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const userLimit = securityLimiter.check(`tg_order_user:${authCheck.username}`, {
      maxRequests: 5,
      windowMs: 5 * 60 * 1000,
      banThreshold: 3,
      banDurationMs: 15 * 60 * 1000,
    });
    const ipLimit = securityLimiter.check(`tg_order_ip:${ip}`, {
      maxRequests: 8,
      windowMs: 5 * 60 * 1000,
    });
    if (!userLimit.allowed || !ipLimit.allowed) {
      securityEventLog.record('/api/telegram/order', 'tg_order_rate_limited', ip);
      res.status(429).json({ ok: false, error: 'Too many orders. Please wait a moment.' });
      return;
    }

    const account = tgAccounts.get(authCheck.username);
    if (!account) {
      res.status(404).json({ ok: false, error: 'Account not found' });
      return;
    }
    const incoming = (req.body?.order ?? {}) as Partial<StoredUserOrder>;
    if (hasHoneypotTrap((req.body ?? {}) as Record<string, unknown>)) {
      recordSecurityEventAndAlert('/api/telegram/order', 'honeypot_triggered', req, {
        actor: `@${authCheck.username}`,
      });
      res.status(400).json({ ok: false, error: 'Invalid order submission' });
      return;
    }
    const orderId = safeOrderId(incoming.id);
    if (!orderId) {
      res.status(400).json({ ok: false, error: 'Invalid order ID' });
      return;
    }
    if ((account.orders ?? []).some((o) => o.id === orderId) || orderStore.has(orderId)) {
      securityEventLog.record('/api/telegram/order', 'duplicate_order_id', ip);
      res.status(409).json({ ok: false, error: 'Order ID already exists' });
      return;
    }

    const paymentMethod =
      incoming.paymentMethod === 'khqr' || incoming.paymentMethod === 'wallet'
        ? incoming.paymentMethod
        : 'aba';
    const pricing = validateOrderPricing({
      subtotalUsd: incoming.subtotalUsd ?? incoming.totalUsd,
      discountUsd: incoming.discountUsd ?? 0,
      totalUsd: incoming.totalUsd,
      quantity: incoming.quantity ?? 1,
      promoCode: incoming.promoCode,
      minTotalUsd: 0.05,
    });
    if (!pricing.ok) {
      securityEventLog.record('/api/telegram/order', pricing.reason ?? 'invalid_pricing', ip);
      res.status(400).json({ ok: false, error: 'Invalid order amount breakdown' });
      return;
    }

    const safePlayerId = sanitizeOrderText(incoming.playerId, 100);
    const safePackageLabel = sanitizeOrderText(incoming.packageLabel || 'Package', 120);
    const safeProductTitle = sanitizeOrderText(incoming.productTitle || 'Item', 120);
    if (!safePlayerId || !safePackageLabel || !safeProductTitle) {
      res.status(400).json({ ok: false, error: 'Missing required order fields' });
      return;
    }

    // Duplicate purchase cooldown (same player + package + qty within 60s)
    const dupFp = DuplicateOrderGuard.fingerprint({
      playerId: safePlayerId,
      productId: incoming.productId ? String(incoming.productId) : safeProductTitle,
      packageLabel: safePackageLabel,
      quantity: pricing.quantity,
    });
    const dupCheck = duplicateOrderGuard.checkAndMark(`tg_ord:${dupFp}`, 60 * 1000);
    if (dupCheck.duplicate) {
      securityEventLog.record('/api/telegram/order', 'duplicate_order_cooldown', ip);
      res.status(409).json({ ok: false, error: 'Duplicate order detected. Please wait a moment.' });
      return;
    }

    let subtotalUsd = pricing.subtotalUsd;
    const discountUsd = pricing.discountUsd;
    let totalUsd = pricing.totalUsd;
    const safeQty = pricing.quantity;

    // For non-wallet KHQR/ABA orders when KHQRPay is enabled, verify a matching KHQRPay order exists
    const khqrCfg = getKhqrRuntimeConfig();
    if (paymentMethod !== 'wallet' && khqrCfg.configured) {
      const khqrOrd = khqrStore.getOrderByReference(orderId);
      if (!khqrOrd || khqrOrd.status !== 'paid') {
        recordSecurityEventAndAlert('/api/telegram/order', 'unpaid_khqr_order', req, {
          actor: `@${authCheck.username}`,
          detail: `Ref: ${orderId}`,
        });
        res.status(402).json({ ok: false, error: 'Verified KHQR payment is required before recording this order.' });
        return;
      }
      totalUsd = roundUsdServer(Number(khqrOrd.expectedAmount));
      subtotalUsd = Math.max(totalUsd, subtotalUsd);
    }

    const currentBal =
      typeof account.walletBalanceUsd === 'number' && Number.isFinite(account.walletBalanceUsd)
        ? Math.max(0, account.walletBalanceUsd)
        : 0;

    let nextBalance = currentBal;
    let purchaseTx: StoredWalletTx | null = null;
    if (paymentMethod === 'wallet') {
      if (totalUsd <= 0 || currentBal + 1e-6 < totalUsd) {
        res.status(400).json({ ok: false, error: 'Insufficient wallet balance' });
        return;
      }
      nextBalance = Math.max(0, roundUsdServer(currentBal - totalUsd));
      purchaseTx = {
        id: `TX-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        type: 'purchase',
        method: 'wallet',
        amountUsd: totalUsd,
        description: `${safeProductTitle.slice(0, 60)} · ${safePackageLabel.slice(0, 60)}`,
        createdAt: sanitizeOrderText(incoming.createdAt || new Date().toISOString(), 64),
      };
      account.walletBalanceUsd = nextBalance;
      account.transactions = [purchaseTx, ...(account.transactions ?? [])].slice(0, 60);
    }

    const storedOrder: StoredUserOrder = {
      id: orderId,
      productId: sanitizeOrderText(incoming.productId || 'item', 64),
      productTitle: safeProductTitle,
      packageLabel: safePackageLabel,
      playerId: safePlayerId,
      serverId: incoming.serverId ? String(incoming.serverId).slice(0, 40) : undefined,
      telegramUsername: incoming.telegramUsername
        ? String(incoming.telegramUsername).slice(0, 64)
        : `@${account.username}`,
      quantity: safeQty,
      subtotalUsd,
      discountUsd,
      totalUsd,
      promoCode: incoming.promoCode ? String(incoming.promoCode).slice(0, 32) : undefined,
      paymentMethod,
      buyerName: incoming.buyerName ? String(incoming.buyerName).slice(0, 100) : account.displayName,
      verifiedName: incoming.verifiedName ? String(incoming.verifiedName).slice(0, 80) : undefined,
      monthsSelected:
        typeof incoming.monthsSelected === 'number' &&
        Number.isFinite(incoming.monthsSelected) &&
        incoming.monthsSelected >= 1 &&
        incoming.monthsSelected <= 36
          ? Math.round(incoming.monthsSelected)
          : undefined,
      // Always start as pending/confirmed — never let clients self-assign completed/checking or delivery secrets
      status: paymentMethod === 'wallet' ? 'confirmed' : 'pending',
      createdAt: String(incoming.createdAt ?? new Date().toISOString()).slice(0, 64),
    };

    account.orders = [storedOrder, ...(account.orders ?? [])].slice(0, 60);
    account.updatedAtIso = new Date().toISOString();
    tgAccounts.set(account.username, account);
    saveTelegramAuthStore();

    res.json({
      ok: true,
      walletBalanceUsd: nextBalance,
      order: storedOrder,
      transaction: purchaseTx,
    });
  });

  // Customers cannot self-promote order status (only verified Admin / Telegram webhook may change status)
  app.post('/api/telegram/order-status', (_req, res) => {
    res.status(403).json({
      ok: false,
      error: 'Order status can only be updated by a verified administrator.',
    });
  });

  // Telegram Bot Webhook endpoint (ALWAYS verifies secret token with constant-time comparison)
  app.post('/api/telegram/webhook', async (req, res) => {
    try {
      const incomingSecret = String(req.headers['x-telegram-bot-api-secret-token'] ?? '');
      if (!incomingSecret || !safeEqualText(incomingSecret, WEBHOOK_SECRET)) {
        recordSecurityEventAndAlert('/api/telegram/webhook', 'invalid_webhook_secret', req);
        res.status(401).json({ ok: false });
        return;
      }
      const update = (req.body ?? {}) as {
        callback_query?: {
          id?: string;
          data?: string;
          from?: { id?: number };
          message?: { chat?: { id?: number | string }; message_id?: number };
        };
        message?: TelegramIncomingMessage;
      };
      if (update.callback_query) {
        await processTelegramCallbackQuery(update.callback_query);
      }
      if (update.message) {
        await processTelegramMessage(update.message);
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
    const { token, chatIds, configured } = getTelegramConfig();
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
      hasChatId: chatIds.length > 0,
      recipientCount: chatIds.length,
      configured,
      webhookUrl,
      pollingActive: telegramPollingActive,
      trackedOrders: orderStore.size,
      appUrlConfigured: Boolean(process.env.APP_URL?.trim()),
    });
  });

  // Protected Admin endpoint: send a test notification to ALL configured admins & groups
  app.post('/api/admin/telegram-test', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const { token, chatIds, configured } = getTelegramConfig();
    if (!configured) {
      res.status(400).json({
        ok: false,
        error: 'សូមបន្ថែម TELEGRAM_BOT_TOKEN និង TELEGRAM_ADMIN_CHAT_ID នៅក្នុង Secrets ជាមុនសិន។',
      });
      return;
    }
    try {
      const text =
        '✅ <b>ការបញ្ជាទិញត្រូវបានជោគជ័យ (សារសាកល្បង)</b>\n━━━━━━━━━━━━━━━━━━━━\nSakura TopUp Telegram Bot បានភ្ជាប់ជោគជ័យ!\nពេលមានភ្ញៀវបញ្ជាទិញ ប្រព័ន្ធនឹងផ្ញើឈ្មោះភ្ញៀវ, Username, Telegram និងប៊ូតុងទាំង ២ មក Admin / Group ទាំងអស់ភ្លាមៗ។';
      const settled = await Promise.allSettled(
        chatIds.map((cid) =>
          telegramApiCall(token, 'sendMessage', {
            chat_id: cid,
            text,
            parse_mode: 'HTML',
          }),
        ),
      );
      let sent = 0;
      let failed = 0;
      let firstError: string | undefined;
      const results: Array<{ index: number; ok: boolean; error?: string }> = [];
      settled.forEach((item, idx) => {
        if (item.status === 'fulfilled' && item.value.ok) {
          sent += 1;
          results.push({ index: idx + 1, ok: true });
        } else {
          failed += 1;
          const desc =
            item.status === 'fulfilled'
              ? (item.value.description ?? 'Telegram API error')
              : 'Network error';
          if (!firstError) firstError = desc;
          results.push({ index: idx + 1, ok: false, error: desc });
        }
      });
      res.json({
        ok: sent > 0,
        sent,
        failed,
        total: chatIds.length,
        results,
        error: sent > 0 ? undefined : (firstError ?? 'Telegram API error'),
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
        allowed_updates: ['callback_query', 'message'],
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
      const rawQty = Number(body.quantity ?? 1);
      const rawTotal = Number(body.totalUsd ?? 0);
      const fallback: StoredOrderStatus = {
        id: orderId,
        productTitle: String(body.productTitle ?? 'Order').slice(0, 120),
        packageLabel: String(body.packageLabel ?? '').slice(0, 120),
        playerId: String(body.playerId ?? '').slice(0, 80),
        telegramUsername: String(body.telegramUsername ?? '@customer').slice(0, 64),
        quantity: Number.isFinite(rawQty) ? Math.max(1, Math.min(20, Math.floor(rawQty))) : 1,
        totalUsd: Number.isFinite(rawTotal) ? Math.max(0, Math.min(10000, roundUsdServer(rawTotal))) : 0,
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
    const ip = getClientIp(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (hasHoneypotTrap(body)) {
      recordSecurityEventAndAlert('/api/khqrpay/create-payment', 'honeypot_triggered', req);
      res.status(400).json({ ok: false, code: 'invalid_request', error: 'Invalid payment request.' });
      return;
    }

    // Server-wide burst cap protects KHQRPay monthly quota against rotating-IP attacks
    const globalPayLimit = securityLimiter.check('khqr_create_global', {
      maxRequests: 25,
      windowMs: 60 * 1000,
    });
    if (!globalPayLimit.allowed) {
      recordSecurityEventAndAlert('/api/khqrpay/create-payment', 'global_burst_cap', req);
      res.setHeader('Retry-After', String(globalPayLimit.retryAfterSec));
      res.status(429).json({
        ok: false,
        code: 'rate_limited',
        error: 'Payment system is busy. Please wait a moment.',
      });
      return;
    }

    if (
      isScopedRateLimited('khqr_create', req, 8, 5 * 60 * 1000, {
        banThreshold: 3,
        banDurationMs: 15 * 60 * 1000,
      })
    ) {
      securityEventLog.record('/api/khqrpay/create-payment', 'rate_limited_ip', ip);
      res.status(429).json({
        ok: false,
        code: 'rate_limited',
        error: 'Too many payment requests. Please wait a moment.',
      });
      return;
    }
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
      const referenceId = safeOrderId(body.referenceId);
      const amount = Number(body.amount);
      const currency = String(body.currency ?? 'USD').toUpperCase() === 'KHR' ? 'KHR' : 'USD';
      const attemptNumber = Math.max(1, Math.min(5, Math.floor(Number(body.attemptNumber ?? 1))));
      const minAmount = currency === 'KHR' ? 200 : 0.05;
      const maxAmount = currency === 'KHR' ? 20_000_000 : 5000;

      if (!referenceId || !Number.isFinite(amount) || amount < minAmount || amount > maxAmount) {
        securityEventLog.record('/api/khqrpay/create-payment', 'invalid_amount_bounds', ip);
        res.status(400).json({
          ok: false,
          code: 'invalid_request',
          error: 'Invalid order reference or amount.',
        });
        return;
      }

      // Block reusing an already-paid referenceId
      const existingRef = khqrStore.getOrderByReference(referenceId);
      if (existingRef && existingRef.status === 'paid') {
        res.status(409).json({
          ok: false,
          code: 'already_paid',
          error: 'This order reference has already been paid.',
        });
        return;
      }

      const safePlayer = body.playerId ? sanitizeOrderText(body.playerId, 80) : '';
      const safeProduct = body.productTitle ? sanitizeOrderText(body.productTitle, 120) : undefined;
      const safePkg = body.packageLabel ? sanitizeOrderText(body.packageLabel, 120) : undefined;
      const rawQty = Number(body.quantity ?? 1);
      const safeQty = Number.isFinite(rawQty) ? Math.max(1, Math.min(20, Math.floor(rawQty))) : 1;

      if (safePlayer) {
        const playerLimit = securityLimiter.check(`khqr_player:${safePlayer.toLowerCase()}`, {
          maxRequests: 4,
          windowMs: 5 * 60 * 1000,
        });
        if (!playerLimit.allowed) {
          securityEventLog.record('/api/khqrpay/create-payment', 'target_payment_flood', ip);
          res.status(429).json({
            ok: false,
            code: 'rate_limited',
            error: 'Too many QR requests for this ID. Please wait a moment.',
          });
          return;
        }
        // Only apply duplicate cooldown on attempt 1 so legitimate expired QR retries work
        if (attemptNumber === 1) {
          const dupFp = DuplicateOrderGuard.fingerprint({
            playerId: safePlayer,
            productTitle: safeProduct,
            packageLabel: safePkg,
            quantity: safeQty,
          });
          const dupRes = duplicatePaymentGuard.checkAndMark(dupFp, 20 * 1000);
          if (dupRes.duplicate) {
            securityEventLog.record('/api/khqrpay/create-payment', 'duplicate_qr_blocked', ip);
            res.status(429).json({
              ok: false,
              code: 'duplicate_attempt',
              error: 'Please wait a few seconds before creating another QR code.',
            });
            return;
          }
        }
      }

      const result = await createOrderKhqrPayment(
        {
          referenceId,
          attemptNumber,
          amount,
          currency,
          productTitle: safeProduct,
          packageLabel: safePkg,
          playerId: safePlayer || undefined,
          serverId: body.serverId ? sanitizeOrderText(body.serverId, 40) : undefined,
          telegramUsername: body.telegramUsername
            ? sanitizeOrderText(body.telegramUsername, 64)
            : undefined,
          verifiedName: body.verifiedName ? sanitizeOrderText(body.verifiedName, 80) : undefined,
          buyerName: body.buyerName ? sanitizeOrderText(body.buyerName, 100) : undefined,
          buyerEmail:
            typeof body.buyerEmail === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.buyerEmail.trim())
              ? sanitizeOrderText(body.buyerEmail.trim().toLowerCase(), 120)
              : undefined,
          orderKind: body.orderKind === 'wallet_deposit' ? 'wallet_deposit' : 'topup',
          quantity: safeQty,
          metadata: {
            kind: body.orderKind === 'wallet_deposit' ? 'wallet_deposit' : 'topup',
            product: String(safeProduct ?? '').slice(0, 80),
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
    if (isScopedRateLimited('khqr_status', req, 40, 60 * 1000)) {
      res.status(429).json({ ok: false, error: 'Too many status checks' });
      return;
    }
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

  // Protected Admin endpoint: anti-spam shield status & redacted blocked attack log (zero PII/secrets)
  app.get('/api/admin/security-status', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const khqrCfg = getKhqrRuntimeConfig();
    const tgCfg = getTelegramConfig();
    res.json({
      ok: true,
      shields: {
        originGuardActive: true,
        paymentVerificationRequired: khqrCfg.configured,
        walletSessionVerificationActive: true,
        telegramWebhookSecretConfigured: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET?.trim()),
        khqrWebhookSecretConfigured: khqrCfg.webhookSecretConfigured,
        telegramBotConfigured: tgCfg.configured,
        realtimeTelegramSecurityAlertsActive: tgCfg.configured,
        payloadFirewallActive: true,
        activeTempBans: securityLimiter.activeBanCount(),
      },
      blocked: securityEventLog.snapshot(),
    });
  });

  // Protected Admin endpoint: Porkbun & Render automatic custom domain integration status (booleans only, zero secrets)
  app.get('/api/admin/domain-integrations', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const targetHost = (process.env.DOMAIN_TARGET_HOST?.trim() || 'sakuratopup.onrender.com').toLowerCase();
    const porkbunConfigured = Boolean(
      process.env.PORKBUN_API_KEY?.trim() && process.env.PORKBUN_SECRET_API_KEY?.trim(),
    );
    const renderConfigured = Boolean(
      process.env.RENDER_API_KEY?.trim() && process.env.RENDER_SERVICE_ID?.trim(),
    );
    res.json({
      ok: true,
      porkbunConfigured,
      renderConfigured,
      targetHost,
    });
  });

  // Protected Admin endpoint: auto-connect a client's custom domain via Porkbun DNS API v3 (+ optional Render API)
  app.post('/api/admin/domain-connect', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const rawDomain = typeof req.body?.domain === 'string' ? req.body.domain : '';
    const domain = rawDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .split('?')[0]
      .split('#')[0]
      .replace(/:\d+$/, '')
      .replace(/\.+$/, '');

    const isValidHostname =
      domain.length >= 4 &&
      domain.length <= 120 &&
      !/^\d{1,3}(\.\d{1,3}){3}$/.test(domain) &&
      domain !== 'localhost' &&
      !domain.endsWith('.onrender.com') &&
      !domain.endsWith('.run.app') &&
      !domain.endsWith('.web.app') &&
      !domain.endsWith('.firebaseapp.com') &&
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain);

    if (!isValidHostname) {
      res.status(400).json({
        ok: false,
        error: 'Invalid domain format. Example: linstore.com or shop.client.kh',
      });
      return;
    }

    const targetHost = (process.env.DOMAIN_TARGET_HOST?.trim() || 'sakuratopup.onrender.com').toLowerCase();
    const porkbunApiKey = process.env.PORKBUN_API_KEY?.trim() || '';
    const porkbunSecretKey = process.env.PORKBUN_SECRET_API_KEY?.trim() || '';
    const renderApiKey = process.env.RENDER_API_KEY?.trim() || '';
    const renderServiceId = process.env.RENDER_SERVICE_ID?.trim() || '';

    const result: {
      ok: boolean;
      domain: string;
      targetHost: string;
      porkbun: { status: 'connected' | 'missing_keys' | 'error'; rootDomain?: string; message: string };
      render: { status: 'connected' | 'exists' | 'missing_keys' | 'error'; message: string };
    } = {
      ok: false,
      domain,
      targetHost,
      porkbun: { status: 'missing_keys', message: 'PORKBUN_API_KEY / PORKBUN_SECRET_API_KEY not configured on server.' },
      render: { status: 'missing_keys', message: 'RENDER_API_KEY / RENDER_SERVICE_ID not configured on server.' },
    };

    const callPorkbun = async (path: string, body: Record<string, unknown>) => {
      const resp = await fetch(`https://api.porkbun.com/api/json/v3${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apikey: porkbunApiKey,
          secretapikey: porkbunSecretKey,
          ...body,
        }),
        signal: AbortSignal.timeout(12000),
      });
      const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      return { ok: resp.ok && json.status === 'SUCCESS', status: resp.status, json };
    };

    // Step 1: Connect DNS on Porkbun
    if (porkbunApiKey && porkbunSecretKey) {
      try {
        const listRes = await callPorkbun('/domain/listAll', { includeLabels: 'no' });
        if (!listRes.ok) {
          throw new Error(String(listRes.json.message || `Porkbun API error (${listRes.status})`));
        }
        const ownedDomains = Array.isArray(listRes.json.domains)
          ? (listRes.json.domains as Array<{ domain?: string }>)
              .map((d) => String(d.domain || '').toLowerCase())
              .filter(Boolean)
          : [];

        // Find longest matching root domain in this Porkbun account (handles .com, .kh, .co.uk, subdomains)
        const matchedRoot = ownedDomains
          .filter((root) => domain === root || domain.endsWith(`.${root}`))
          .sort((a, b) => b.length - a.length)[0];

        if (!matchedRoot) {
          throw new Error(
            `Domain "${domain}" was not found in this Porkbun account or API Access is disabled. Enable API Access in porkbun.com/account/domainsSpeedy.`,
          );
        }

        const isApex = domain === matchedRoot;
        const subName = isApex ? '' : domain.slice(0, -(matchedRoot.length + 1));

        const dnsRes = await callPorkbun(`/dns/retrieve/${encodeURIComponent(matchedRoot)}`, {});
        if (!dnsRes.ok) {
          throw new Error(String(dnsRes.json.message || 'Could not retrieve DNS records from Porkbun.'));
        }
        const existingRecords = Array.isArray(dnsRes.json.records)
          ? (dnsRes.json.records as Array<{ id?: string; name?: string; type?: string; content?: string }>)
          : [];

        const upsertDnsRecord = async (recordName: string, recordType: 'ALIAS' | 'CNAME') => {
          const fqdn = recordName ? `${recordName}.${matchedRoot}` : matchedRoot;
          const conflicts = existingRecords.filter(
            (r) =>
              String(r.name || '').toLowerCase() === fqdn &&
              ['A', 'ALIAS', 'CNAME'].includes(String(r.type || '').toUpperCase()),
          );
          for (const rec of conflicts) {
            if (
              String(rec.type || '').toUpperCase() === recordType &&
              String(rec.content || '').toLowerCase().replace(/\.+$/, '') === targetHost
            ) {
              return; // Already correctly configured
            }
            if (rec.id) {
              await callPorkbun(
                `/dns/delete/${encodeURIComponent(matchedRoot)}/${encodeURIComponent(String(rec.id))}`,
                {},
              );
            }
          }
          const createRes = await callPorkbun(`/dns/create/${encodeURIComponent(matchedRoot)}`, {
            name: recordName,
            type: recordType,
            content: targetHost,
            ttl: '600',
          });
          if (!createRes.ok) {
            throw new Error(
              String(createRes.json.message || `Failed creating ${recordType} record for ${fqdn}`),
            );
          }
        };

        if (isApex) {
          await upsertDnsRecord('', 'ALIAS');
          await upsertDnsRecord('www', 'CNAME');
        } else {
          await upsertDnsRecord(subName, 'CNAME');
        }

        result.porkbun = {
          status: 'connected',
          rootDomain: matchedRoot,
          message: isApex
            ? `Porkbun DNS updated: @ (ALIAS) & www (CNAME) → ${targetHost}`
            : `Porkbun DNS updated: ${subName} (CNAME) → ${targetHost}`,
        };
      } catch (err) {
        result.porkbun = {
          status: 'error',
          message: err instanceof Error ? err.message : 'Porkbun DNS connection failed.',
        };
      }
    }

    // Step 2: Register custom domain on Render automatically (if Render API keys configured)
    if (renderApiKey && renderServiceId) {
      try {
        const renderResp = await fetch(
          `https://api.render.com/v1/services/${encodeURIComponent(renderServiceId)}/custom-domains`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${renderApiKey}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({ name: domain }),
            signal: AbortSignal.timeout(12000),
          },
        );
        if (renderResp.ok) {
          result.render = {
            status: 'connected',
            message: `Render custom domain added: ${domain}`,
          };
        } else if (renderResp.status === 409) {
          result.render = {
            status: 'exists',
            message: `Render custom domain already exists: ${domain}`,
          };
        } else {
          const errText = await renderResp.text().catch(() => '');
          throw new Error(errText.slice(0, 180) || `Render API returned ${renderResp.status}`);
        }
      } catch (err) {
        result.render = {
          status: 'error',
          message: err instanceof Error ? err.message : 'Render custom domain API error.',
        };
      }
    }

    result.ok =
      result.porkbun.status === 'connected' ||
      result.render.status === 'connected' ||
      result.render.status === 'exists';

    res.status(result.ok || result.porkbun.status === 'missing_keys' ? 200 : 502).json(result);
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

  // Live Telegram Gifts from official Bot API `getAvailableGifts` (sold-out auto-hidden)
  app.get('/api/telegram/gifts', async (req, res) => {
    if (isScopedRateLimited('tg_gifts', req, 30, 60 * 1000)) {
      res.status(429).json({
        ok: false,
        live: false,
        gifts: [],
        messageKm: 'សូមរង់ចាំបន្តិចមុនផ្ទុក Gift ម្តងទៀត។',
        messageEn: 'Too many requests. Please wait a moment.',
      });
      return;
    }
    const { token } = getTelegramConfig();
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const result = await fetchLiveTelegramGifts(token, force);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : 503).json(result);
  });

  // Read-only safe proxy for Telegram gift sticker thumbnails (keeps bot token server-side)
  app.get('/api/telegram/gift-file/:fileId', async (req, res) => {
    const { token } = getTelegramConfig();
    const fileId = String(req.params.fileId ?? '').trim();
    const fileRes = await fetchTelegramGiftFile(token, fileId);
    if (!fileRes.ok) {
      res.status(fileRes.status).end();
      return;
    }
    res.setHeader('Content-Type', fileRes.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(fileRes.bytes);
  });

  // Safe read-only proxy for fresh Telegram user/channel avatars (prevents expired cdn*.telesco.pe 404s)
  const avatarCache = new Map<string, { contentType: string; bytes: Buffer; expiresAt: number }>();
  app.get('/api/telegram/avatar/:username', async (req, res) => {
    if (isScopedRateLimited('tg_avatar', req, 40, 60 * 1000)) {
      res.status(429).end();
      return;
    }
    const handle = extractTelegramHandle(String(req.params.username ?? ''));
    if (!handle) {
      res.status(400).end();
      return;
    }

    const cacheKey = handle.toLowerCase();
    const cached = avatarCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.send(cached.bytes);
      return;
    }

    // 1) Try official Telegram Bot API getChat / getFile (works for linked users even with private t.me!)
    try {
      const { token } = getTelegramConfig();
      if (token) {
        const linked = tgChatLinks.get(cacheKey);
        const targetChatId = linked?.chatId || `@${handle}`;
        const chatRes = await telegramApiCall(token, 'getChat', { chat_id: targetChatId });
        const chatObj =
          chatRes.ok && chatRes.result && typeof chatRes.result === 'object'
            ? (chatRes.result as { photo?: { big_file_id?: string; small_file_id?: string } })
            : null;
        const fileId = chatObj?.photo?.big_file_id || chatObj?.photo?.small_file_id || '';
        if (fileId) {
          const fileRes = await telegramApiCall(token, 'getFile', { file_id: fileId });
          const filePath =
            fileRes.ok && fileRes.result && typeof fileRes.result === 'object'
              ? String((fileRes.result as { file_path?: string }).file_path ?? '')
              : '';
          if (filePath && /^[a-zA-Z0-9/_.-]+$/.test(filePath) && !filePath.includes('..')) {
            const imgRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`, {
              signal: AbortSignal.timeout(5500),
            });
            if (imgRes.ok) {
              const ct = (imgRes.headers.get('content-type') || 'image/jpeg').toLowerCase();
              const buf = Buffer.from(await imgRes.arrayBuffer());
              if (buf.length >= 256 && buf.length <= 2 * 1024 * 1024) {
                const safeCt = ct.includes('png')
                  ? 'image/png'
                  : ct.includes('webp')
                    ? 'image/webp'
                    : 'image/jpeg';
                avatarCache.set(cacheKey, {
                  contentType: safeCt,
                  bytes: buf,
                  expiresAt: Date.now() + 30 * 60 * 1000,
                });
                res.setHeader('Content-Type', safeCt);
                res.setHeader('X-Content-Type-Options', 'nosniff');
                res.setHeader('Cache-Control', 'public, max-age=1800');
                res.send(buf);
                return;
              }
            }
          }
        }
      }
    } catch {
      // Fall through to public preview endpoints
    }

    const candidateUrls: string[] = [];
    const profile = await verifyTelegram(`@${handle}`).catch(() => null);
    if (profile?.ok && profile.avatarUrl && /^https:\/\/cdn[0-9]*\.telesco\.pe\//i.test(profile.avatarUrl)) {
      candidateUrls.push(profile.avatarUrl);
    }
    candidateUrls.push(`https://t.me/i/userpic/320/${encodeURIComponent(handle)}.jpg`);

    for (const url of candidateUrls) {
      try {
        let currentUrl = url;
        let upstream: Response | null = null;
        for (let hops = 0; hops < 3; hops += 1) {
          const parsed = new URL(currentUrl);
          const host = parsed.hostname.toLowerCase();
          const allowed = host === 't.me' || host === 'telegram.org' || /^cdn[0-9]*\.telesco\.pe$/.test(host);
          if (!allowed || parsed.protocol !== 'https:') {
            upstream = null;
            break;
          }
          const attempt = await fetch(parsed.toString(), {
            headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'image/*' },
            signal: AbortSignal.timeout(4500),
            redirect: 'manual',
          });
          if (attempt.status >= 300 && attempt.status < 400) {
            const location = attempt.headers.get('location');
            if (!location) {
              upstream = null;
              break;
            }
            currentUrl = new URL(location, currentUrl).toString();
            continue;
          }
          upstream = attempt;
          break;
        }
        if (!upstream || !upstream.ok) continue;

        const ct = (upstream.headers.get('content-type') || '').toLowerCase();
        if (!ct.startsWith('image/jpeg') && !ct.startsWith('image/png') && !ct.startsWith('image/webp')) {
          continue;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        // Skip empty/tiny placeholder stubs (Telegram returns a 42-byte GIF on missing userpic)
        if (buf.length < 512 || buf.length > 2 * 1024 * 1024) continue;

        const safeCt = ct.startsWith('image/png')
          ? 'image/png'
          : ct.startsWith('image/webp')
            ? 'image/webp'
            : 'image/jpeg';

        if (avatarCache.size > 300) {
          const oldest = avatarCache.keys().next().value;
          if (oldest) avatarCache.delete(oldest);
        }
        avatarCache.set(cacheKey, { contentType: safeCt, bytes: buf, expiresAt: Date.now() + 30 * 60 * 1000 });

        res.setHeader('Content-Type', safeCt);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=1800');
        res.send(buf);
        return;
      } catch {
        // try next candidate
      }
    }

    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(404).end();
  });

  // Lookup a specific Telegram Gift by numeric Gift ID or https://t.me/nft/... link
  app.post('/api/telegram/lookup-gift', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const { token } = getTelegramConfig();
    const rawInput = String((req.body as Record<string, unknown> | undefined)?.input ?? '');
    const result = await lookupTelegramGiftByCode(token, rawInput);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : 400).json(result);
  });

  // Allowlisted read-only proxy for NFT Telegram Gift assets (.tgs/.webm/image)
  app.get('/api/telegram/nft-asset', async (req, res) => {
    const rawUrl = String(req.query.u ?? '').trim();
    const fileRes = await fetchAllowedNftAsset(rawUrl);
    if (!fileRes.ok) {
      res.status(fileRes.status).end();
      return;
    }
    res.setHeader('Content-Type', fileRes.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(fileRes.bytes);
  });

  // Read-only official Telegram NFT backdrop gradient colors & symbol pattern URL
  app.get('/api/telegram/nft-backdrop', async (req, res) => {
    const source = String(req.query.source ?? '').trim();
    const result = await fetchNftGiftBackdrop(source);
    if (!result.ok) {
      res.status(result.status).json({ ok: false });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({ ok: true, ...result.backdrop });
  });

  // Live Fragment.com collectible Telegram usernames (sold/unavailable auto-hidden on browse)
  app.get('/api/fragment/usernames', async (req, res) => {
    if (isScopedRateLimited('fragment_usernames', req, 20, 60 * 1000)) {
      res.status(429).json({
        ok: false,
        live: false,
        items: [],
        messageKm: 'សូមរង់ចាំបន្តិចមុនស្វែងរកម្តងទៀត។',
        messageEn: 'Too many requests. Please wait a moment.',
      });
      return;
    }
    const q = String(req.query.q ?? '');
    const filter = String(req.query.filter ?? 'sale');
    const result = await fetchFragmentUsernames(q, filter);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : 503).json(result);
  });

  // Public TON Connect manifest (CORS-enabled so Tonkeeper & Telegram Wallet can fetch it)
  app.get('/tonconnect-manifest.json', (req, res) => {
    const rawProto = String(req.headers['x-forwarded-proto'] ?? req.protocol ?? 'https')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
    const rawHost = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
      .split(',')[0]
      .trim();
    const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : `localhost:${port}`;
    const envAppUrl = String(process.env.APP_URL ?? '').trim().replace(/\/+$/, '');
    const origin =
      /^https?:\/\/[a-zA-Z0-9.:-]+$/i.test(envAppUrl) &&
      !rawHost.startsWith('localhost') &&
      !rawHost.startsWith('127.0.0.1')
        ? envAppUrl
        : `${proto}://${safeHost}`;

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      url: origin,
      name: 'Sakura TopUp',
      iconUrl: `${origin}/assets/aistudio/photo_2026-11-01_10-45-41_add46581.jpg`,
    });
  });

  // Public TON Connect merchant fee configuration (wallet address + fee %)
  app.get('/api/ton/config', (_req, res) => {
    const config = getTonFeeConfig();
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ ok: true, ...config });
  });

  // Live TON wallet balance lookup via TonAPI v2
  app.get('/api/ton/wallet-balance', async (req, res) => {
    if (isScopedRateLimited('ton_wallet_balance', req, 30, 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'សូមរង់ចាំបន្តិចមុនពិនិត្យសមតុល្យ TON ម្តងទៀត។',
        messageEn: 'Too many requests. Please wait a moment.',
      });
      return;
    }
    const address = String(req.query.address ?? '').trim();
    const result = await fetchTonWalletBalance(address);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : result.status).json(result);
  });

  // Live Fragment Telemint NFT contract & auction state lookup via TonAPI v2
  app.get('/api/ton/username-contract', async (req, res) => {
    if (isScopedRateLimited('ton_username_contract', req, 30, 60 * 1000)) {
      res.status(429).json({
        ok: false,
        messageKm: 'សូមរង់ចាំបន្តិចមុនផ្ទៀងផ្ទាត់ Smart Contract ម្តងទៀត។',
        messageEn: 'Too many requests. Please wait a moment.',
      });
      return;
    }
    const handle = String(req.query.handle ?? '').trim();
    const result = await fetchFragmentUsernameContract(handle);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : result.status).json(result);
  });

  // Clean JSON error handler (prevents leaking stack traces on malformed JSON bodies)
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const status = typeof (err as { status?: number })?.status === 'number' ? (err as { status: number }).status : 400;
      res.status(status >= 400 && status < 600 ? status : 400).json({
        ok: false,
        error: status === 400 ? 'Invalid request payload' : 'Request failed',
      });
      return;
    }
    next(err);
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
