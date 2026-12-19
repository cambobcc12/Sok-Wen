import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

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

  try {
    const res = await fetch(`https://t.me/${encodeURIComponent(handle)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SakuraTopUpVerifier/1.0)',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      return {
        ok: false,
        live: false,
        source: 'Telegram Public',
        messageKm: `រកមិនឃើញគណនី Telegram @${handle} ទេ។`,
        messageEn: `Telegram account @${handle} could not be fetched.`,
      };
    }

    const html = await res.text();
    const titleDivMatch = html.match(
      /<div class="tgme_page_title"[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/i,
    );
    const ogTitleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i);
    const ogImgMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i);

    const rawTitle = titleDivMatch?.[1]
      ? titleDivMatch[1].replace(/<[^>]+>/g, '').trim()
      : ogTitleMatch?.[1]?.trim() ?? '';
    const nickname = decodeHtmlEntities(rawTitle).trim();

    // t.me returns "Telegram: Contact @handle" when the username does not exist publicly
    if (
      !nickname ||
      /^Telegram:\s*Contact\s*@/i.test(nickname) ||
      nickname.toLowerCase() === 'telegram'
    ) {
      return {
        ok: false,
        live: false,
        source: 'Telegram Public',
        messageKm: `រកមិនឃើញឈ្មោះពិតសម្រាប់ @${handle} (គណនីមិនមាន ឬបិទ Public)។`,
        messageEn: `No public Telegram profile found for @${handle}.`,
      };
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
  } catch {
    return {
      ok: false,
      live: false,
      source: 'Telegram Public',
      messageKm: 'មិនអាចភ្ជាប់ទៅ Telegram បានទេនៅពេលនេះ។ សូមសាកម្តងទៀត។',
      messageEn: 'Could not reach Telegram right now. Please try again.',
    };
  }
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
    // If api.isan.eu.org returned a clear "not found" and no RapidAPI key is configured, return it directly!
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

async function startServer() {
  const app = express();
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

      // If user explicitly enters a Telegram handle / link for Pro Apps or Telegram Login
      if (
        productId === 'telegram' ||
        (productId === 'capcut-pro' || productId === 'canva-pro' || productId === 'steam-card') &&
          (playerId.startsWith('@') || /t\.me\//i.test(playerId))
      ) {
        const result = await verifyTelegram(playerId);
        res.json(result);
        return;
      }

      if (productId === 'genshin') {
        res.json(await verifyGenshin(playerId));
        return;
      }

      if (productId === 'tiktok-boost') {
        res.json(await verifyTikTok(playerId));
        return;
      }

      if (productId === 'roblox') {
        res.json(await verifyRoblox(playerId));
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
        if (!/^[0-9]{6,14}$/.test(playerId)) {
          res.json({
            ok: false,
            live: false,
            source: 'PUBG Mobile',
            messageKm: 'សូមបញ្ចូល PUBG Character ID ជាលេខ 6–14 ខ្ទង់ (ឧ. 5151139163)។',
            messageEn: 'Enter a valid numeric PUBG Character ID (6–14 digits, e.g. 5151139163).',
          });
          return;
        }
        const rapidResult = await verifyViaRapidApiOrHonestNotice(
          'pubgm-global',
          'PUBG Mobile',
          playerId,
          serverId,
        );
        // If RapidAPI is configured and returned a real live result, return it directly
        if (rapidResult.live || Boolean(process.env.RAPIDAPI_GAME_CHECK_KEY?.trim())) {
          res.json(rapidResult);
          return;
        }
        // Otherwise, honestly confirm valid PUBG Character ID format so customers can order smoothly
        // (Tencent/Midasbuy restricts live unauthenticated nickname queries behind anti-bot walls)
        res.json({
          ok: true,
          live: false,
          nickname: `PUBG ID: ${playerId}`,
          extra: 'ទម្រង់ Character ID ត្រឹមត្រូវ · រួចរាល់សម្រាប់បញ្ជាទិញ',
          source: 'PUBG ID Validated',
          messageKm: `លេខ Character ID ${playerId} មានទម្រង់ត្រឹមត្រូវ! សូមផ្ទៀងផ្ទាត់លេខ ID ក្នុងហ្គេមម្តងទៀតមុនទូទាត់ (ប្រសិនបើ Admin ចង់ទាញឈ្មោះពិតស្វ័យប្រវត្តិពី Midasbuy សូមបន្ថែម RAPIDAPI_GAME_CHECK_KEY ក្នុង Secrets)។`,
          messageEn: `PUBG Character ID ${playerId} format is valid and ready to order! Please double-check the digits in-game before paying (admins can enable automatic live nickname lookup by adding RAPIDAPI_GAME_CHECK_KEY in Secrets).`,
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
