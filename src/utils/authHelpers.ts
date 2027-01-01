export type AuthAccountKind = 'email' | 'phone' | 'telegram';

export interface CountryDialCode {
  iso: string;
  dial: string;
  nameEn: string;
  nameKm: string;
  flag: string;
}

export const COUNTRY_DIAL_CODES: CountryDialCode[] = [
  { iso: 'KH', dial: '+855', nameEn: 'Cambodia', nameKm: 'កម្ពុជា', flag: '🇰🇭' },
  { iso: 'TH', dial: '+66', nameEn: 'Thailand', nameKm: 'ថៃ', flag: '🇹🇭' },
  { iso: 'VN', dial: '+84', nameEn: 'Vietnam', nameKm: 'វៀតណាម', flag: '🇻🇳' },
  { iso: 'MY', dial: '+60', nameEn: 'Malaysia', nameKm: 'ម៉ាឡេស៊ី', flag: '🇲🇾' },
  { iso: 'SG', dial: '+65', nameEn: 'Singapore', nameKm: 'សិង្ហបុរី', flag: '🇸🇬' },
  { iso: 'KR', dial: '+82', nameEn: 'South Korea', nameKm: 'កូរ៉េខាងត្បូង', flag: '🇰🇷' },
  { iso: 'JP', dial: '+81', nameEn: 'Japan', nameKm: 'ជប៉ុន', flag: '🇯🇵' },
  { iso: 'US', dial: '+1', nameEn: 'USA / Canada', nameKm: 'អាមេរិក / កាណាដា', flag: '🇺🇸' },
];

export interface CarrierInfo {
  id: 'smart' | 'cellcard' | 'metfone' | 'seatel' | 'yes' | 'international' | 'unknown';
  label: string;
  colorHex: string;
}

export function normalizeEmailInput(raw: string): string {
  return raw.trim().toLowerCase().slice(0, 160);
}

export function isValidEmailAddress(raw: string): boolean {
  const email = normalizeEmailInput(raw);
  if (email.length < 5 || email.length > 160) return false;
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,12}$/i.test(email);
}

export function validatePasswordPair(
  password: string,
  confirmPassword: string,
  isKm: boolean,
): { ok: true } | { ok: false; message: string } {
  if (password.length < 6) {
    return {
      ok: false,
      message: isKm
        ? 'លេខសម្ងាត់ត្រូវមានយ៉ាងតិច 6 តួអក្សរ។'
        : 'Password must be at least 6 characters.',
    };
  }
  if (password.length > 128) {
    return {
      ok: false,
      message: isKm ? 'លេខសម្ងាត់វែងពេក (អតិបរមា 128 តួអក្សរ)។' : 'Password is too long (max 128 characters).',
    };
  }
  if (password !== confirmPassword) {
    return {
      ok: false,
      message: isKm
        ? 'លេខសម្ងាត់ និងការបញ្ជាក់លេខសម្ងាត់មិនដូចគ្នាទេ។'
        : 'Password and confirm password do not match.',
    };
  }
  return { ok: true };
}

export function normalizePhoneE164(
  dialCode: string,
  rawLocal: string,
): { ok: true; e164: string; localDigits: string; dial: string } | { ok: false; error: string } {
  const dialDigits = dialCode.replace(/\D/g, '');
  if (!dialDigits || dialDigits.length > 4) {
    return { ok: false, error: 'Invalid country dial code' };
  }
  const dial = `+${dialDigits}`;
  let local = rawLocal.replace(/[^\d]/g, '');

  // If user pasted full international number with country code, strip it once
  if (rawLocal.trim().startsWith('+') && local.startsWith(dialDigits)) {
    local = local.slice(dialDigits.length);
  }
  // Strip single leading trunk 0 (common in Cambodia/SEA: 012 345 678 -> 12345678)
  if (local.startsWith('0')) {
    local = local.slice(1);
  }

  if (dial === '+855') {
    if (local.length < 8 || local.length > 9) {
      return { ok: false, error: 'Cambodia phone numbers require 8 or 9 digits after 0' };
    }
  } else if (local.length < 6 || local.length > 12) {
    return { ok: false, error: 'Phone number must be between 6 and 12 digits' };
  }

  return {
    ok: true,
    dial,
    localDigits: local,
    e164: `${dial}${local}`,
  };
}

export function detectCambodiaCarrier(dialCode: string, rawLocal: string): CarrierInfo {
  const norm = normalizePhoneE164(dialCode, rawLocal);
  if (!norm.ok) {
    return { id: 'unknown', label: '', colorHex: '#64748B' };
  }
  if (norm.dial !== '+855') {
    return { id: 'international', label: 'International SMS', colorHex: '#2563EB' };
  }
  const p2 = norm.localDigits.slice(0, 2);
  const p3 = norm.localDigits.slice(0, 3);

  // Smart Axiata: 010, 015, 016, 069, 070, 081, 086, 087, 093, 096, 098
  if (['10', '15', '16', '69', '70', '81', '86', '87', '93', '96', '98'].includes(p2)) {
    return { id: 'smart', label: 'Smart', colorHex: '#00A651' };
  }
  // Cellcard (CamGSM): 011, 012, 014, 017, 061, 076, 077, 078, 079, 085, 089, 092, 095, 099
  if (['11', '12', '14', '17', '61', '76', '77', '78', '79', '85', '89', '92', '95', '99'].includes(p2)) {
    return { id: 'cellcard', label: 'Cellcard', colorHex: '#F59E0B' };
  }
  // Metfone (Viettel): 031, 060, 066, 067, 068, 071, 088, 090, 097
  if (['31', '60', '66', '67', '68', '71', '88', '90', '97'].includes(p2)) {
    return { id: 'metfone', label: 'Metfone', colorHex: '#E11D48' };
  }
  // Seatel: 018
  if (p2 === '18') {
    return { id: 'seatel', label: 'Seatel', colorHex: '#0EA5E9' };
  }
  // qb / CooTel / others
  if (['13', '80', '83', '84', '38'].includes(p2) || p3 === '389') {
    return { id: 'yes', label: 'Local Network', colorHex: '#6366F1' };
  }
  return { id: 'unknown', label: 'Cambodia', colorHex: '#2563EB' };
}

export function formatPhonePretty(e164: string): string {
  if (e164.startsWith('+855')) {
    const rest = e164.slice(4);
    if (rest.length === 8) return `+855 ${rest.slice(0, 2)} ${rest.slice(2, 5)} ${rest.slice(5)}`;
    if (rest.length === 9) return `+855 ${rest.slice(0, 2)} ${rest.slice(2, 5)} ${rest.slice(5)}`;
  }
  return e164;
}

export interface WalletPresetTier {
  amountUsd: number;
  labelEn: string;
  labelKm: string;
  bonusPercent: number;
}

export const WALLET_PRESET_TIERS: WalletPresetTier[] = [
  { amountUsd: 5, labelEn: 'Starter', labelKm: 'ចាប់ផ្តើម', bonusPercent: 0 },
  { amountUsd: 10, labelEn: 'Popular', labelKm: 'ពេញនិយម', bonusPercent: 1 },
  { amountUsd: 20, labelEn: 'Value', labelKm: 'ចំណេញ', bonusPercent: 1.5 },
  { amountUsd: 50, labelEn: 'Pro', labelKm: 'ប្រូ', bonusPercent: 2 },
  { amountUsd: 100, labelEn: 'Elite', labelKm: 'ពិសេស', bonusPercent: 3 },
];

export function computeWalletBonusPreview(amountUsd: number): {
  bonusPercent: number;
  bonusUsd: number;
} {
  if (!Number.isFinite(amountUsd) || amountUsd < 10) {
    return { bonusPercent: 0, bonusUsd: 0 };
  }
  let bonusPercent = 1;
  if (amountUsd >= 100) bonusPercent = 3;
  else if (amountUsd >= 50) bonusPercent = 2;
  else if (amountUsd >= 20) bonusPercent = 1.5;
  const bonusUsd = Math.round(amountUsd * (bonusPercent / 100) * 100) / 100;
  return { bonusPercent, bonusUsd };
}

export function isSafeAvatarUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  return (
    /^https:\/\//i.test(trimmed) ||
    trimmed.startsWith('/api/telegram/avatar/') ||
    trimmed.startsWith('/api/auth/avatar/') ||
    trimmed.startsWith('/assets/aistudio/')
  );
}

export function defaultNameFromEmail(email: string): string {
  const local = normalizeEmailInput(email).split('@')[0] ?? 'Member';
  const cleaned = local.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Sakura Member';
  return cleaned
    .split(' ')
    .map((part) => (part[0] ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ')
    .slice(0, 48);
}

export function computeRewardCoins(orders: Array<{ totalUsd?: number }>): number {
  const spent = orders.reduce(
    (sum, o) => sum + (typeof o.totalUsd === 'number' && Number.isFinite(o.totalUsd) ? Math.max(0, o.totalUsd) : 0),
    0,
  );
  return Math.floor(spent * 10);
}

export const PROFILE_AVATAR_PRESETS = [
  { id: 'sakura', label: 'Sakura', url: '/assets/aistudio/sakura_logo_transparent.png' },
  { id: 'blossom', label: 'Blossom', url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=SakuraBlossom' },
  { id: 'sky', label: 'Sky', url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=PhnomPenhSky' },
  { id: 'star', label: 'Star', url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=GoldenStar' },
  { id: 'cyber', label: 'Cyber', url: 'https://api.dicebear.com/9.x/adventurer/svg?seed=CyberKhmer' },
] as const;

export type AccountBadgeKind = 'owner' | 'admin' | 'verified' | null;

/**
 * Single source of truth mapping user status to visual badge:
 * - Official store Owner -> 'owner' (blue verified checkmark / blue OWNER pill)
 * - Admin-verified account -> 'admin' (unique SakuraTopup crown crest)
 * - Verified member -> 'verified' (blue verified checkmark)
 */
export function resolveAccountBadgeKind(params: {
  isOwner?: boolean;
  verifiedRole?: 'admin' | 'verified' | null;
}): AccountBadgeKind {
  if (params.isOwner) return 'owner';
  if (params.verifiedRole === 'admin') return 'admin';
  if (params.verifiedRole === 'verified') return 'verified';
  return null;
}

export interface ServerBadgeOverlay {
  email?: string;
  verifiedRole?: 'admin' | 'verified' | null;
  photoUrl?: string;
  displayName?: string;
}

/**
 * Merges a Firebase profile with a matching email member session or server badge overlay
 * so badges and uploaded avatars never vanish when switching between Home and Account views.
 */
export function mergeUserBadgeAndAvatar<
  T extends {
    email: string;
    photoUrl: string;
    displayName: string;
    verifiedRole?: 'admin' | 'verified' | null;
  },
>(primary: T, fallbackMember: ServerBadgeOverlay | null | undefined, serverOverlay?: ServerBadgeOverlay | null): T {
  const primaryEmail = normalizeEmailInput(primary.email);
  const memberMatches =
    Boolean(fallbackMember) &&
    Boolean(primaryEmail) &&
    normalizeEmailInput(fallbackMember?.email ?? '') === primaryEmail;
  const overlayMatches =
    Boolean(serverOverlay) &&
    (!serverOverlay?.email || normalizeEmailInput(serverOverlay.email) === primaryEmail);

  const matchedOverlay = overlayMatches ? serverOverlay : null;
  const matchedMember = memberMatches ? fallbackMember : null;

  const mergedRole: 'admin' | 'verified' | null =
    matchedOverlay && matchedOverlay.verifiedRole !== undefined
      ? matchedOverlay.verifiedRole
      : primary.verifiedRole ?? matchedMember?.verifiedRole ?? null;

  const primaryPhoto = primary.photoUrl.trim();
  const overlayPhoto = (matchedOverlay?.photoUrl ?? '').trim();
  const memberPhoto = (matchedMember?.photoUrl ?? '').trim();

  // Prefer explicit photo on primary; fall back to matching member/server uploaded avatar
  const mergedPhoto =
    primaryPhoto ||
    (overlayPhoto && isSafeAvatarUrl(overlayPhoto) ? overlayPhoto : '') ||
    (memberPhoto && isSafeAvatarUrl(memberPhoto) ? memberPhoto : '');

  return {
    ...primary,
    photoUrl: mergedPhoto,
    verifiedRole: mergedRole,
  };
}

/**
 * Computes honest reward coins earned for a Pro App plan price.
 * Matches computeRewardCoins: 10 coins per $1 USD spent.
 */
export function computeProPlanCoins(priceUsd: number): number {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return 0;
  return Math.floor(priceUsd * 10);
}

/**
 * Normalizes an email, phone, or Telegram handle into a canonical lookup key
 * so Firestore verifiedBadges documents match consistently across providers.
 */
export function normalizeBadgeIdentifier(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned.startsWith('email:')) return cleaned.slice(6).trim();
  if (cleaned.startsWith('phone:')) {
    const digits = cleaned.slice(6).replace(/\D/g, '');
    return digits ? `phone:+${digits}` : '';
  }
  if (cleaned.startsWith('tg:')) {
    const handle = cleaned.slice(3).replace(/^@+/, '').trim();
    return handle ? `tg:@${handle}` : '';
  }
  if (cleaned.includes('@') && cleaned.includes('.')) {
    return cleaned;
  }
  if (cleaned.startsWith('@')) {
    const handle = cleaned.slice(1).trim();
    return handle ? `tg:@${handle}` : '';
  }
  if (/^\+?\d{7,15}$/.test(cleaned.replace(/[\s-]/g, ''))) {
    const digits = cleaned.replace(/\D/g, '');
    return digits ? `phone:+${digits}` : '';
  }
  return cleaned;
}

/**
 * Produces a deterministic, non-PII Firestore document ID (`vb_<32 hex>`)
 * from any normalized account identifier using SHA-256.
 */
export async function computeBadgeDocId(rawIdentifier: string): Promise<string> {
  const normalized = normalizeBadgeIdentifier(rawIdentifier);
  if (!normalized) return '';
  const data = new TextEncoder().encode(`sakura_badge_v1:${normalized}`);
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const buf = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
    return `vb_${hex.slice(0, 32)}`;
  }
  // Safe deterministic fallback for non-secure contexts
  let h1 = 0xdeadbeef ^ data.length;
  let h2 = 0x41c6ce57 ^ data.length;
  for (let i = 0; i < data.length; i += 1) {
    const ch = data[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `vb_${part1}${part2}${part1}${part2}`;
}


