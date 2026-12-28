/**
 * Live server-side helpers for:
 *  1. Official Telegram Bot API `getAvailableGifts` (live stock + real .tgs/.webm animation URLs)
 *  2. Safe read-only media proxy for Telegram gift files (.tgs, .webm, .webp, .png) & NFT assets
 *  3. Lookup a specific Telegram Gift by numeric Gift ID or collectible `https://t.me/nft/<slug>` link
 *  4. Fragment.com public collectible username listings + live TON/USD rate
 *
 * Security invariants:
 *  - Hardcoded allowlisted upstream hosts only (api.telegram.org, t.me, nft.fragment.com, cdn*.telesco.pe, fragment.com, api.coingecko.com).
 *  - Strict input validation on fileId, nft slug, asset URL, search query, and filter parameters.
 *  - Never returns mock/fabricated gifts or usernames if an upstream is unavailable.
 */

export interface LiveTelegramGift {
  id: string;
  emoji: string;
  stars: number;
  priceUsd: number;
  upgradeStars: number | null;
  totalCount: number | null;
  remainingCount: number | null;
  isLimited: boolean;
  animationUrl: string | null;
  animationFormat: 'tgs' | 'webm' | 'image';
  thumbUrl: string | null;
}

export interface NftBackdropInfo {
  backdropCenterColor?: string;
  backdropEdgeColor?: string;
  backdropPatternColor?: string;
  backdropTextColor?: string;
  backdropPatternUrl?: string;
  fullAnimationUrl?: string;
  fullThumbUrl?: string;
}

export interface LookupGiftResult extends NftBackdropInfo {
  id: string;
  inputCode: string;
  kind: 'star_gift' | 'nft_gift';
  title: string;
  emoji: string;
  suggestedPriceUsd: number;
  stars?: number;
  animationUrl?: string;
  animationFormat: 'tgs' | 'webm' | 'image';
  thumbUrl?: string;
  sourceUrl?: string;
  attributes?: string;
}

export interface LiveFragmentUsername {
  handle: string;
  status: 'for_sale' | 'on_auction' | 'sold' | 'unavailable';
  priceTon: number | null;
  priceUsd: number | null;
  endsText: string | null;
  url: string;
}

const GIFTS_CACHE_TTL_MS = 60 * 1000;
const FRAGMENT_CACHE_TTL_MS = 60 * 1000;
const TON_RATE_TTL_MS = 10 * 60 * 1000;
const FILE_CACHE_TTL_MS = 60 * 60 * 1000;
const FILE_CACHE_MAX = 120;

let cachedGifts: { items: LiveTelegramGift[]; starPriceUsd: number; expiresAt: number } | null = null;
let cachedTonUsd: { usd: number; expiresAt: number } | null = null;
const fragmentCache = new Map<
  string,
  { items: LiveFragmentUsername[]; tonUsd: number | null; expiresAt: number }
>();
const giftFileCache = new Map<
  string,
  { contentType: string; bytes: Buffer; expiresAt: number }
>();
const nftBackdropCache = new Map<
  string,
  { backdrop: NftBackdropInfo; expiresAt: number }
>();

const ALLOWED_MEDIA_TYPES = new Set([
  'image/webp',
  'image/png',
  'image/jpeg',
  'image/gif',
  'video/webm',
  'application/x-tgsticker',
  'application/gzip',
  'application/x-gzip',
  'application/json',
]);

export function getStarPriceUsd(): number {
  const raw = Number(process.env.TELEGRAM_STAR_PRICE_USD ?? '');
  if (Number.isFinite(raw) && raw >= 0.005 && raw <= 0.25) {
    return Math.round(raw * 10000) / 10000;
  }
  return 0.018;
}

function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isValidTelegramFileId(raw: string): boolean {
  return /^[A-Za-z0-9_-]{10,160}$/.test(raw);
}

export function isAllowedNftAssetUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'nft.fragment.com' ||
      /^cdn[0-9]*\.telesco\.pe$/i.test(host) ||
      host === 'telegram.org'
    );
  } catch {
    return false;
  }
}

export function sanitizeFragmentQuery(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(fragment\.com\/username\/|t\.me\/)/i, '')
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_]/g, '')
    .slice(0, 32);
}

function extractNftSlug(raw: string): string | null {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/nft\/([a-zA-Z0-9_-]{3,80})/i);
  if (urlMatch?.[1]) return urlMatch[1];
  const bareMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9_]*-[0-9]+)$/);
  if (bareMatch?.[1]) return bareMatch[1];
  return null;
}

function decodeHtml(input: string): string {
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

function sanitizeHexColor(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : undefined;
}

function extractNftBackdropFromHtml(html: string): NftBackdropInfo {
  const result: NftBackdropInfo = {};

  // Official Telegram SVG radialGradient#giftGradient stops (0% center, 100% edge)
  const gradientBlock = html.match(
    /<radialGradient[^>]*id=["']giftGradient["'][^>]*>([\s\S]*?)<\/radialGradient>/i,
  )?.[1];
  if (gradientBlock) {
    const stops = [...gradientBlock.matchAll(/stop-color=["'](#[0-9a-fA-F]{3,8})["']/gi)].map(
      (m) => m[1],
    );
    result.backdropCenterColor = sanitizeHexColor(stops[0]);
    result.backdropEdgeColor = sanitizeHexColor(stops[stops.length - 1] ?? stops[0]);
  }

  // Official Telegram pattern tint color from feFlood#giftGradienPatternColor
  const patternColorMatch = html.match(
    /<feFlood[^>]*id=["']giftGradienPatternColor["'][^>]*flood-color=["'](#[0-9a-fA-F]{3,8})["']/i,
  );
  result.backdropPatternColor = sanitizeHexColor(patternColorMatch?.[1]);

  // Official Telegram collectible number label text color
  const labelColorMatch = html.match(
    /class=["'][^"']*tgme_gift_number_label[^"']*["'][^>]*style=["'][^"']*color:\s*(#[0-9a-fA-F]{3,8})/i,
  );
  result.backdropTextColor = sanitizeHexColor(labelColorMatch?.[1]);

  // Official Telegram background pattern symbol WebP image
  const patternImgMatch = html.match(
    /<image[^>]*id=["']giftPattern["'][^>]*(?:xlink:href|href)=["']([^"']+)["']/i,
  );
  const rawPatternUrl = patternImgMatch?.[1] ? decodeHtml(patternImgMatch[1]).trim() : '';
  if (rawPatternUrl && isAllowedNftAssetUrl(rawPatternUrl)) {
    result.backdropPatternUrl = `/api/telegram/nft-asset?u=${encodeURIComponent(rawPatternUrl)}`;
  }

  return result;
}

async function resolveFragmentFullGiftAssets(
  nftSlug: string,
): Promise<{ fullAnimationUrl?: string; fullThumbUrl?: string }> {
  const lowerSlug = nftSlug.toLowerCase();
  const lottieUrl = `https://nft.fragment.com/gift/${encodeURIComponent(lowerSlug)}.lottie.json`;
  const webpUrl = `https://nft.fragment.com/gift/${encodeURIComponent(lowerSlug)}.webp`;

  try {
    const headRes = await fetch(lottieUrl, {
      method: 'HEAD',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (headRes.ok) {
      return {
        fullAnimationUrl: `/api/telegram/nft-asset?u=${encodeURIComponent(lottieUrl)}`,
        fullThumbUrl: `/api/telegram/nft-asset?u=${encodeURIComponent(webpUrl)}`,
      };
    }
  } catch {
    // Fall through to check webp / HTML fallback
  }

  try {
    const webpRes = await fetch(webpUrl, {
      method: 'HEAD',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (webpRes.ok) {
      return {
        fullThumbUrl: `/api/telegram/nft-asset?u=${encodeURIComponent(webpUrl)}`,
      };
    }
  } catch {
    // Ignore
  }

  return {};
}

export async function fetchNftGiftBackdrop(
  rawSlugOrUrl: string,
): Promise<{ ok: true; backdrop: NftBackdropInfo } | { ok: false; status: number }> {
  const nftSlug = extractNftSlug(rawSlugOrUrl);
  if (!nftSlug) {
    return { ok: false, status: 400 };
  }
  const cacheKey = nftSlug.toLowerCase();
  const hit = nftBackdropCache.get(cacheKey);
  if (hit && Date.now() < hit.expiresAt) {
    return { ok: true, backdrop: hit.backdrop };
  }

  // First try official Fragment 4-layer full composite (.lottie.json includes Background + Pattern + Color Icon + Gift)
  const fullAssets = await resolveFragmentFullGiftAssets(nftSlug);
  if (fullAssets.fullAnimationUrl) {
    const backdrop: NftBackdropInfo = { ...fullAssets };
    if (nftBackdropCache.size >= 120) {
      const oldest = nftBackdropCache.keys().next().value;
      if (oldest) nftBackdropCache.delete(oldest);
    }
    nftBackdropCache.set(cacheKey, {
      backdrop,
      expiresAt: Date.now() + FILE_CACHE_TTL_MS,
    });
    return { ok: true, backdrop };
  }

  // Fallback: scrape official SVG radial gradient & symbol pattern from t.me/nft/<slug>
  const sourceUrl = `https://t.me/nft/${encodeURIComponent(nftSlug)}`;
  try {
    let backdrop: NftBackdropInfo = { ...fullAssets };
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(sourceUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
          'Cache-Control': 'no-cache',
        },
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) break;
      const html = await res.text();
      const parsed = extractNftBackdropFromHtml(html);
      backdrop = { ...fullAssets, ...parsed };
      if (backdrop.backdropCenterColor) break;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }

    if (backdrop.backdropCenterColor || backdrop.fullThumbUrl) {
      if (nftBackdropCache.size >= 120) {
        const oldest = nftBackdropCache.keys().next().value;
        if (oldest) nftBackdropCache.delete(oldest);
      }
      nftBackdropCache.set(cacheKey, {
        backdrop,
        expiresAt: Date.now() + FILE_CACHE_TTL_MS,
      });
    }
    return { ok: true, backdrop };
  } catch {
    if (fullAssets.fullThumbUrl) {
      return { ok: true, backdrop: fullAssets };
    }
    return { ok: false, status: 502 };
  }
}

function sniffImageContentType(bytes: Buffer, fallback: string): string {
  if (bytes.length >= 12) {
    if (
      bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
      bytes.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
      return 'image/gif';
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
  }
  return fallback;
}

interface RawTelegramGift {
  id?: string | number;
  stars?: number;
  upgrade_star_count?: number;
  total_count?: number;
  availability_total?: number;
  remaining_count?: number;
  availability_remains?: number;
  sold_out?: boolean;
  sticker?: {
    emoji?: string;
    file_id?: string;
    is_animated?: boolean;
    is_video?: boolean;
    thumbnail?: { file_id?: string };
    thumb?: { file_id?: string };
  };
}

function inferMediaTypeFromPath(filePath: string, rawType: string): string {
  const lowerPath = filePath.toLowerCase();
  if (lowerPath.endsWith('.lottie.json')) return 'application/json';
  if (lowerPath.endsWith('.tgs')) return 'application/x-tgsticker';
  if (lowerPath.endsWith('.webm')) return 'video/webm';
  if (ALLOWED_MEDIA_TYPES.has(rawType)) return rawType;
  if (lowerPath.endsWith('.webp')) return 'image/webp';
  if (lowerPath.endsWith('.png')) return 'image/png';
  if (lowerPath.endsWith('.jpg') || lowerPath.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerPath.endsWith('.gif')) return 'image/gif';
  return '';
}

export async function fetchLiveTelegramGifts(
  token: string,
  forceRefresh = false,
): Promise<
  | { ok: true; live: true; starPriceUsd: number; updatedAt: string; gifts: LiveTelegramGift[] }
  | { ok: false; live: false; gifts: []; messageKm: string; messageEn: string }
> {
  if (!token) {
    return {
      ok: false,
      live: false,
      gifts: [],
      messageKm:
        'មិនទាន់បានកំណត់ TELEGRAM_BOT_TOKEN នៅលើ Server ទេ — សូមភ្ជាប់ Bot Token ជាមុនសិនដើម្បីទាញបញ្ជី Telegram Gift ផ្ទាល់។',
      messageEn:
        'TELEGRAM_BOT_TOKEN is not configured on the server yet. Add it to load live Telegram Gifts.',
    };
  }

  if (!forceRefresh && cachedGifts && Date.now() < cachedGifts.expiresAt) {
    return {
      ok: true,
      live: true,
      starPriceUsd: cachedGifts.starPriceUsd,
      updatedAt: new Date(cachedGifts.expiresAt - GIFTS_CACHE_TTL_MS).toISOString(),
      gifts: cachedGifts.items,
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getAvailableGifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(9000),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      result?: { gifts?: RawTelegramGift[] };
      description?: string;
    };

    if (!res.ok || !data.ok || !Array.isArray(data.result?.gifts)) {
      return {
        ok: false,
        live: false,
        gifts: [],
        messageKm: 'មិនអាចទាញបញ្ជី Telegram Gift ផ្ទាល់ពី Telegram បានទេនៅពេលនេះ។ សូមសាកម្តងទៀត។',
        messageEn: data.description || 'Could not load available gifts from Telegram right now.',
      };
    }

    const starPriceUsd = getStarPriceUsd();
    const gifts: LiveTelegramGift[] = [];

    for (const raw of data.result.gifts) {
      const id = String(raw.id ?? '').trim();
      const stars = Number(raw.stars ?? 0);
      if (!id || !Number.isFinite(stars) || stars <= 0) continue;

      const totalCount =
        typeof raw.total_count === 'number'
          ? raw.total_count
          : typeof raw.availability_total === 'number'
            ? raw.availability_total
            : null;
      const remainingCount =
        typeof raw.remaining_count === 'number'
          ? raw.remaining_count
          : typeof raw.availability_remains === 'number'
            ? raw.availability_remains
            : null;

      // Auto-hide sold out or zero-stock gifts directly from Telegram
      if (raw.sold_out === true) continue;
      if (typeof remainingCount === 'number' && remainingCount <= 0) continue;

      const mainFileId = raw.sticker?.file_id ?? '';
      const thumbFileId =
        raw.sticker?.thumbnail?.file_id ??
        raw.sticker?.thumb?.file_id ??
        mainFileId;

      const animationFormat: 'tgs' | 'webm' | 'image' = raw.sticker?.is_animated
        ? 'tgs'
        : raw.sticker?.is_video
          ? 'webm'
          : 'image';

      const animationUrl =
        mainFileId && isValidTelegramFileId(mainFileId)
          ? `/api/telegram/gift-file/${encodeURIComponent(mainFileId)}`
          : null;

      const thumbUrl =
        thumbFileId && isValidTelegramFileId(thumbFileId)
          ? `/api/telegram/gift-file/${encodeURIComponent(thumbFileId)}`
          : null;

      gifts.push({
        id,
        emoji: typeof raw.sticker?.emoji === 'string' ? raw.sticker.emoji : '🎁',
        stars,
        priceUsd: Math.max(0.01, roundUsd(stars * starPriceUsd)),
        upgradeStars:
          typeof raw.upgrade_star_count === 'number' ? raw.upgrade_star_count : null,
        totalCount,
        remainingCount,
        isLimited: totalCount !== null || remainingCount !== null,
        animationUrl,
        animationFormat,
        thumbUrl,
      });
    }

    gifts.sort((a, b) => a.stars - b.stars);

    cachedGifts = {
      items: gifts,
      starPriceUsd,
      expiresAt: Date.now() + GIFTS_CACHE_TTL_MS,
    };

    return {
      ok: true,
      live: true,
      starPriceUsd,
      updatedAt: new Date().toISOString(),
      gifts,
    };
  } catch {
    return {
      ok: false,
      live: false,
      gifts: [],
      messageKm: 'ការភ្ជាប់ទៅ Telegram Bot API មានបញ្ហាបណ្តោះអាសន្ន។ សូមសាកម្តងទៀត។',
      messageEn: 'Could not reach Telegram Bot API right now. Please try again.',
    };
  }
}

export async function lookupTelegramGiftByCode(
  token: string,
  rawInput: string,
): Promise<
  | { ok: true; gift: LookupGiftResult }
  | { ok: false; messageKm: string; messageEn: string }
> {
  const input = rawInput.trim();
  if (!input) {
    return {
      ok: false,
      messageKm: 'សូមបញ្ចូលលេខកូដ Gift ID ឬលីង https://t.me/nft/... ជាមុនសិន។',
      messageEn: 'Please enter a Telegram Gift ID or https://t.me/nft/... link.',
    };
  }

  // Case 1: Collectible NFT Gift URL or Slug (e.g. https://t.me/nft/PlushPepe-1 or PlushPepe-1)
  const nftSlug = extractNftSlug(input);
  if (nftSlug) {
    const sourceUrl = `https://t.me/nft/${encodeURIComponent(nftSlug)}`;
    try {
      const res = await fetch(sourceUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) {
        return {
          ok: false,
          messageKm: `រកមិនឃើញ Gift "${nftSlug}" នៅលើ Telegram ទេ។ សូមពិនិត្យលីងឡើងវិញ។`,
          messageEn: `Gift "${nftSlug}" was not found on Telegram.`,
        };
      }
      const html = await res.text();

      const ogTitleMatch =
        html.match(/<meta\s+[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["']/i) ??
        html.match(/<meta\s+[^>]*content=["']([^"']*)["'][^>]*property=["']og:title["']/i);
      const ogImgMatch =
        html.match(/<meta\s+[^>]*property=["']og:image["'][^>]*content=["']([^"']*)["']/i) ??
        html.match(/<meta\s+[^>]*content=["']([^"']*)["'][^>]*property=["']og:image["']/i);
      const tgsSourceMatch = html.match(
        /<source[^>]*type=["']application\/x-tgsticker["'][^>]*srcset=["']([^"'\s,]+)|<source[^>]*src=["']([^"']+\.tgs[^"']*)["']/i,
      );
      const webmSourceMatch = html.match(
        /<source[^>]*type=["']video\/webm["'][^>]*src=["']([^"']+)["']|<source[^>]*src=["']([^"']+\.webm[^"']*)["']/i,
      );

      // Extract model / backdrop table hints safely
      const attrParts: string[] = [];
      const rowMatches = html.matchAll(
        /<th[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/gi,
      );
      for (const m of rowMatches) {
        const key = decodeHtml(m[1].replace(/<[^>]+>/g, '').trim());
        const val = decodeHtml(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
        if (key && val && /model|backdrop|symbol/i.test(key) && attrParts.length < 3) {
          attrParts.push(`${key}: ${val}`);
        }
      }

      const rawTitle = ogTitleMatch?.[1] ? decodeHtml(ogTitleMatch[1]).trim() : nftSlug;
      const rawImg = ogImgMatch?.[1] ? decodeHtml(ogImgMatch[1]).trim() : '';
      const rawTgs = (tgsSourceMatch?.[1] ?? tgsSourceMatch?.[2] ?? '').trim();
      const rawWebm = (webmSourceMatch?.[1] ?? webmSourceMatch?.[2] ?? '').trim();

      let animationUrl: string | undefined;
      let animationFormat: 'tgs' | 'webm' | 'image' = 'image';
      if (rawTgs && isAllowedNftAssetUrl(rawTgs)) {
        animationUrl = `/api/telegram/nft-asset?u=${encodeURIComponent(rawTgs)}`;
        animationFormat = 'tgs';
      } else if (rawWebm && isAllowedNftAssetUrl(rawWebm)) {
        animationUrl = `/api/telegram/nft-asset?u=${encodeURIComponent(rawWebm)}`;
        animationFormat = 'webm';
      }

      const thumbUrl =
        rawImg && isAllowedNftAssetUrl(rawImg)
          ? `/api/telegram/nft-asset?u=${encodeURIComponent(rawImg)}`
          : undefined;

      const fullAssets = await resolveFragmentFullGiftAssets(nftSlug);
      const backdrop = extractNftBackdropFromHtml(html);

      const finalAnimationUrl = fullAssets.fullAnimationUrl ?? animationUrl ?? fullAssets.fullThumbUrl ?? thumbUrl;
      const finalAnimationFormat: 'tgs' | 'webm' | 'image' = fullAssets.fullAnimationUrl
        ? 'tgs'
        : animationFormat;
      const finalThumbUrl = fullAssets.fullThumbUrl ?? thumbUrl;

      if (!finalAnimationUrl && !finalThumbUrl) {
        return {
          ok: false,
          messageKm: `រកមិនឃើញរូបមានចលនាសម្រាប់ "${nftSlug}" ទេ។ សូមពិនិត្យលីង https://t.me/nft/... ម្តងទៀត។`,
          messageEn: `No animated gift artwork found for "${nftSlug}".`,
        };
      }

      return {
        ok: true,
        gift: {
          id: `nft_${nftSlug.replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 64),
          inputCode: sourceUrl,
          kind: 'nft_gift',
          title: rawTitle.slice(0, 100),
          emoji: '🎁',
          suggestedPriceUsd: 5.0,
          animationUrl: finalAnimationUrl,
          animationFormat: finalAnimationFormat,
          thumbUrl: finalThumbUrl,
          sourceUrl,
          attributes: attrParts.length > 0 ? attrParts.join(' · ').slice(0, 160) : undefined,
          ...backdrop,
          ...fullAssets,
        },
      };
    } catch {
      return {
        ok: false,
        messageKm: 'មិនអាចភ្ជាប់ទៅ t.me/nft/ បានទេនៅពេលនេះ។ សូមសាកម្តងទៀត។',
        messageEn: 'Could not reach Telegram NFT page right now. Please retry.',
      };
    }
  }

  // Case 2: Numeric Telegram Gift ID from Bot API `getAvailableGifts`
  if (/^[0-9]{4,30}$/.test(input)) {
    const listRes = await fetchLiveTelegramGifts(token, true);
    if (!listRes.ok) {
      return { ok: false, messageKm: listRes.messageKm, messageEn: listRes.messageEn };
    }
    const found = listRes.gifts.find((g) => g.id === input);
    if (!found) {
      return {
        ok: false,
        messageKm: `រកមិនឃើញ Gift ID "${input}" ក្នុងបញ្ជី Gift ដែលកំពុងលក់របស់ Telegram ទេ (អាចដាច់ស្តុក ឬបិទលក់ហើយ)។ បើជា NFT Gift សូមដាក់លីង https://t.me/nft/...`,
        messageEn: `Gift ID "${input}" is not currently in Telegram's available gifts list (may be sold out or delisted). For collectible gifts, paste the https://t.me/nft/... link instead.`,
      };
    }
    return {
      ok: true,
      gift: {
        id: found.id,
        inputCode: found.id,
        kind: 'star_gift',
        title: `Telegram Gift ${found.emoji} (${found.stars} Stars)`,
        emoji: found.emoji,
        suggestedPriceUsd: found.priceUsd,
        stars: found.stars,
        animationUrl: found.animationUrl ?? found.thumbUrl ?? undefined,
        animationFormat: found.animationFormat,
        thumbUrl: found.thumbUrl ?? undefined,
      },
    };
  }

  return {
    ok: false,
    messageKm:
      'ទម្រង់មិនត្រឹមត្រូវទេ — សូមបញ្ចូលលេខកូដ Gift ID (ឧ. 5170145012310081615) ឬលីង Collectible (ឧ. https://t.me/nft/PlushPepe-1)។',
    messageEn:
      'Invalid format — enter a numeric Telegram Gift ID or a collectible link like https://t.me/nft/PlushPepe-1.',
  };
}

export async function fetchTelegramGiftFile(
  token: string,
  fileId: string,
): Promise<{ ok: true; contentType: string; bytes: Buffer } | { ok: false; status: number }> {
  if (!token || !isValidTelegramFileId(fileId)) {
    return { ok: false, status: 400 };
  }

  const hit = giftFileCache.get(fileId);
  if (hit && Date.now() < hit.expiresAt) {
    return { ok: true, contentType: hit.contentType, bytes: hit.bytes };
  }

  try {
    const metaRes = await fetch(
      `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`,
      { signal: AbortSignal.timeout(7000) },
    );
    if (!metaRes.ok) return { ok: false, status: 404 };
    const meta = (await metaRes.json()) as {
      ok?: boolean;
      result?: { file_path?: string };
    };
    const filePath = String(meta.result?.file_path ?? '').trim();
    if (
      !meta.ok ||
      !filePath ||
      filePath.startsWith('/') ||
      filePath.includes('..') ||
      !/^[a-zA-Z0-9_./-]{1,200}$/.test(filePath)
    ) {
      return { ok: false, status: 404 };
    }

    const binRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`, {
      signal: AbortSignal.timeout(9000),
    });
    if (!binRes.ok) return { ok: false, status: 404 };

    const rawType = (binRes.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const inferredType = inferMediaTypeFromPath(filePath, rawType);
    if (!inferredType) {
      return { ok: false, status: 415 };
    }

    const arrayBuf = await binRes.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 4 * 1024 * 1024) {
      return { ok: false, status: 413 };
    }
    const bytes = Buffer.from(arrayBuf);

    if (giftFileCache.size >= FILE_CACHE_MAX) {
      const oldestKey = giftFileCache.keys().next().value;
      if (oldestKey) giftFileCache.delete(oldestKey);
    }
    giftFileCache.set(fileId, {
      contentType: inferredType,
      bytes,
      expiresAt: Date.now() + FILE_CACHE_TTL_MS,
    });

    return { ok: true, contentType: inferredType, bytes };
  } catch {
    return { ok: false, status: 502 };
  }
}

export async function fetchAllowedNftAsset(
  rawUrl: string,
): Promise<{ ok: true; contentType: string; bytes: Buffer } | { ok: false; status: number }> {
  if (!isAllowedNftAssetUrl(rawUrl)) {
    return { ok: false, status: 403 };
  }
  const hit = giftFileCache.get(`url:${rawUrl}`);
  if (hit && Date.now() < hit.expiresAt) {
    return { ok: true, contentType: hit.contentType, bytes: hit.bytes };
  }

  try {
    let targetUrl = rawUrl;
    let res: Response | null = null;
    for (let hops = 0; hops < 3; hops += 1) {
      if (!isAllowedNftAssetUrl(targetUrl)) {
        return { ok: false, status: 403 };
      }
      const attempt = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(9000),
      });
      if (attempt.status >= 300 && attempt.status < 400) {
        const location = attempt.headers.get('location');
        if (!location) return { ok: false, status: 502 };
        targetUrl = new URL(location, targetUrl).toString();
        continue;
      }
      res = attempt;
      break;
    }
    if (!res || !res.ok) return { ok: false, status: 404 };

    const rawType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const urlPath = new URL(targetUrl).pathname;
    const inferredType = inferMediaTypeFromPath(urlPath, rawType);
    if (!inferredType) return { ok: false, status: 415 };

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 4 * 1024 * 1024) {
      return { ok: false, status: 413 };
    }
    const bytes = Buffer.from(arrayBuf);
    const finalType = sniffImageContentType(bytes, inferredType);

    if (giftFileCache.size >= FILE_CACHE_MAX) {
      const oldestKey = giftFileCache.keys().next().value;
      if (oldestKey) giftFileCache.delete(oldestKey);
    }
    giftFileCache.set(`url:${rawUrl}`, {
      contentType: finalType,
      bytes,
      expiresAt: Date.now() + FILE_CACHE_TTL_MS,
    });

    return { ok: true, contentType: finalType, bytes };
  } catch {
    return { ok: false, status: 502 };
  }
}

export async function fetchLiveTonUsdRate(): Promise<number | null> {
  if (cachedTonUsd && Date.now() < cachedTonUsd.expiresAt) {
    return cachedTonUsd.usd;
  }
  try {
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd',
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!res.ok) return cachedTonUsd?.usd ?? null;
    const data = (await res.json()) as { 'the-open-network'?: { usd?: number } };
    const usd = Number(data['the-open-network']?.usd ?? 0);
    if (!Number.isFinite(usd) || usd <= 0) return cachedTonUsd?.usd ?? null;
    cachedTonUsd = { usd, expiresAt: Date.now() + TON_RATE_TTL_MS };
    return usd;
  } catch {
    return cachedTonUsd?.usd ?? null;
  }
}

function parseTonAmount(text: string): number | null {
  const cleaned = decodeHtml(text).replace(/<[^>]+>/g, ' ').replace(/,/g, '').trim();
  const match = cleaned.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!match?.[1]) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function parseFragmentListingHtml(
  html: string,
  tonUsd: number | null,
  defaultFilter: 'sale' | 'auction',
  maxItems = 120,
): LiveFragmentUsername[] {
  const results: LiveFragmentUsername[] = [];
  const seen = new Set<string>();

  const rowRegex = /<tr[^>]*class="[^"]*tm-row-selectable[^"]*"[^>]*>([\s\S]*?)<\/tr>/gi;
  let match: RegExpExecArray | null;

  while ((match = rowRegex.exec(html)) !== null && results.length < 500) {
    const row = match[1];
    const hrefMatch = row.match(/href="\/username\/([a-zA-Z0-9_]{3,32})"/i);
    if (!hrefMatch?.[1]) continue;
    const handle = hrefMatch[1].toLowerCase();
    if (seen.has(handle)) continue;

    const valueMatch = row.match(
      /<div[^>]*class="[^"]*table-cell-value[^"]*tm-value[^"]*icon-ton[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    );
    const priceTon = valueMatch?.[1] ? parseTonAmount(valueMatch[1]) : null;

    const rowLower = row.toLowerCase();
    let status: LiveFragmentUsername['status'] =
      defaultFilter === 'auction' ? 'on_auction' : 'for_sale';
    if (
      rowLower.includes('tm-status-unavail') ||
      rowLower.includes('>sold<') ||
      rowLower.includes('>unavailable<')
    ) {
      status = 'sold';
    } else if (rowLower.includes('on auction') || rowLower.includes('minimum bid')) {
      status = 'on_auction';
    } else if (rowLower.includes('for sale')) {
      status = 'for_sale';
    }

    if (status === 'sold') continue;

    const timeMatch = row.match(/<time[^>]*>([\s\S]*?)<\/time>/i);
    const endsText = timeMatch?.[1]
      ? decodeHtml(timeMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
      : null;

    seen.add(handle);
    results.push({
      handle,
      status,
      priceTon,
      priceUsd: priceTon !== null && tonUsd !== null ? roundUsd(priceTon * tonUsd) : null,
      endsText: endsText || null,
      url: `https://fragment.com/username/${encodeURIComponent(handle)}`,
    });
  }

  // Always sort cheapest priced usernames first so low-cost listings appear at the top
  results.sort((a, b) => {
    const pa = a.priceTon !== null && a.priceTon > 0 ? a.priceTon : Number.POSITIVE_INFINITY;
    const pb = b.priceTon !== null && b.priceTon > 0 ? b.priceTon : Number.POSITIVE_INFINITY;
    return pa - pb;
  });

  return results.slice(0, maxItems);
}

function parseSingleFragmentUsernameHtml(
  html: string,
  handle: string,
  tonUsd: number | null,
): LiveFragmentUsername | null {
  const lower = html.toLowerCase();
  let status: LiveFragmentUsername['status'] = 'unavailable';

  if (lower.includes('tm-status-avail') || lower.includes('for sale')) {
    status = 'for_sale';
  }
  if (lower.includes('on auction') || lower.includes('minimum bid')) {
    status = 'on_auction';
  }
  if (lower.includes('tm-status-unavail') && lower.includes('unavailable')) {
    status = 'unavailable';
  }
  if (lower.includes('>sold<') || lower.includes('was sold')) {
    status = 'sold';
  }

  const priceMatch = html.match(
    /<div[^>]*class="[^"]*table-cell-value[^"]*tm-value[^"]*icon-before[^"]*icon-ton[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
  );
  const priceTon = priceMatch?.[1] ? parseTonAmount(priceMatch[1]) : null;

  if (status === 'unavailable' && priceTon === null) {
    return null;
  }

  return {
    handle,
    status,
    priceTon,
    priceUsd: priceTon !== null && tonUsd !== null ? roundUsd(priceTon * tonUsd) : null,
    endsText: null,
    url: `https://fragment.com/username/${encodeURIComponent(handle)}`,
  };
}

export async function fetchFragmentUsernames(
  rawQuery: string,
  rawFilter: string,
): Promise<
  | {
      ok: true;
      live: true;
      tonUsd: number | null;
      filter: 'sale' | 'auction';
      query: string;
      items: LiveFragmentUsername[];
      updatedAt: string;
    }
  | {
      ok: false;
      live: false;
      items: [];
      messageKm: string;
      messageEn: string;
    }
> {
  const query = sanitizeFragmentQuery(rawQuery);
  const filter: 'sale' | 'auction' = rawFilter === 'auction' ? 'auction' : 'sale';
  const cacheKey = `${filter}:${query.toLowerCase()}`;

  const hit = fragmentCache.get(cacheKey);
  if (hit && Date.now() < hit.expiresAt) {
    return {
      ok: true,
      live: true,
      tonUsd: hit.tonUsd,
      filter,
      query,
      items: hit.items,
      updatedAt: new Date(hit.expiresAt - FRAGMENT_CACHE_TTL_MS).toISOString(),
    };
  }

  const tonUsd = await fetchLiveTonUsdRate();

  try {
    let html = '';

    // Primary: Fragment's real AJAX endpoint honors sort=price_asc (surfaces 7 TON cheapest listings!)
    try {
      const bootRes = await fetch('https://fragment.com/', {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (bootRes.ok) {
        const bootHtml = await bootRes.text();
        const hash = bootHtml.match(/api\?hash=([a-zA-Z0-9]+)/)?.[1];
        const cookieHeader = (
          typeof bootRes.headers.getSetCookie === 'function'
            ? bootRes.headers.getSetCookie()
            : []
        )
          .map((c) => c.split(';')[0])
          .filter(Boolean)
          .join('; ');
        if (hash) {
          const body = new URLSearchParams({
            type: 'usernames',
            query,
            filter,
            sort: 'price_asc',
            method: 'searchAuctions',
          });
          const apiRes = await fetch(`https://fragment.com/api?hash=${encodeURIComponent(hash)}`, {
            method: 'POST',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
              'X-Requested-With': 'XMLHttpRequest',
              'Content-Type': 'application/x-www-form-urlencoded',
              ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            },
            body: body.toString(),
            signal: AbortSignal.timeout(9000),
          });
          if (apiRes.ok) {
            const apiJson = (await apiRes.json()) as { ok?: boolean; html?: string };
            if (apiJson.ok && typeof apiJson.html === 'string' && apiJson.html.length > 0) {
              html = apiJson.html;
            }
          }
        }
      }
    } catch {
      // Fall back to SSR listing HTML below
    }

    if (!html) {
      const params = new URLSearchParams();
      params.set('sort', 'price_asc');
      params.set('filter', filter);
      if (query) params.set('query', query);

      const listUrl = `https://fragment.com/usernames?${params.toString()}`;
      const res = await fetch(listUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(9000),
      });

      if (!res.ok) {
        return {
          ok: false,
          live: false,
          items: [],
          messageKm:
            'Fragment.com កំពុងរវល់ ឬបដិសេធការតភ្ជាប់បណ្តោះអាសន្ន។ សូមសាកម្តងទៀត ឬចូលមើលផ្ទាល់លើ Fragment.com។',
          messageEn:
            'Fragment.com is temporarily unavailable or rate-limiting requests. Please retry shortly.',
        };
      }

      html = await res.text();
    }

    let items = parseFragmentListingHtml(html, tonUsd, filter, 120);

    if (query.length >= 4 && items.length === 0) {
      const directRes = await fetch(
        `https://fragment.com/username/${encodeURIComponent(query.toLowerCase())}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml',
          },
          signal: AbortSignal.timeout(7000),
        },
      );
      if (directRes.ok) {
        const directHtml = await directRes.text();
        const single = parseSingleFragmentUsernameHtml(
          directHtml,
          query.toLowerCase(),
          tonUsd,
        );
        if (single && single.status !== 'sold' && single.status !== 'unavailable') {
          items = [single];
        }
      }
    }

    if (fragmentCache.size >= 80) {
      const oldest = fragmentCache.keys().next().value;
      if (oldest) fragmentCache.delete(oldest);
    }
    fragmentCache.set(cacheKey, {
      items,
      tonUsd,
      expiresAt: Date.now() + FRAGMENT_CACHE_TTL_MS,
    });

    return {
      ok: true,
      live: true,
      tonUsd,
      filter,
      query,
      items,
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return {
      ok: false,
      live: false,
      items: [],
      messageKm: 'មិនអាចភ្ជាប់ទៅ Fragment.com បានទេនៅពេលនេះ។ សូមពិនិត្យអ៊ីនធឺណិត ឬសាកម្តងទៀត។',
      messageEn: 'Could not reach Fragment.com right now. Please try again later.',
    };
  }
}
