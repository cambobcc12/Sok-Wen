export type ProductCategory = 'games' | 'pro_apps' | 'boost' | 'giftcards' | 'membership';
export type StockStatus = 'in_stock' | 'out_of_stock';
export type StockFilter = 'all' | StockStatus;
export type CategoryFilter = 'all' | ProductCategory;
export type PaymentMethodId = 'aba' | 'khqr' | 'wallet';
export type AuthProviderType = 'google' | 'telegram' | 'email' | 'phone';
export type BillingMode = 'standard' | 'monthly' | 'fixed_yearly' | 'boost_link';

export interface WalletTransaction {
  id: string;
  type: 'deposit' | 'purchase';
  method: PaymentMethodId;
  amountUsd: number;
  description: string;
  createdAt: string;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  photoUrl: string;
  provider: AuthProviderType;
  walletBalanceUsd: number;
  verifiedRole?: 'admin' | 'verified' | null;
}

export interface TopUpPackage {
  id: string;
  label: string;
  bonus?: string;
  priceUsd: number;
  originalPriceUsd?: number;
  discountPercent?: number;
  months?: number;
  popular?: boolean;
  specialDiscount?: boolean;
  isVipCard?: boolean;
  iconUrl?: string;
}

export type OrderStatus = 'confirmed' | 'pending' | 'checking' | 'completed';

export interface ProductItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  publisher: string;
  category: ProductCategory;
  stockStatus: StockStatus;
  locked?: boolean;
  deleted?: boolean;
  deliveryNote: string;
  needsServerId: boolean;
  playerIdLabel: string;
  playerIdPlaceholder: string;
  serverIdPlaceholder?: string;
  currencyUnit: string;
  billingMode?: BillingMode;
  discountPercent?: number;
  imageUrl?: string;
  artworkVariant:
    | 'moba'
    | 'royale'
    | 'rpg'
    | 'giftcard'
    | 'valorant'
    | 'roblox'
    | 'steam'
    | 'starlight'
    | 'music'
    | 'pro_apps'
    | 'boost'
    | 'telegram';
  discountTag?: string;
  demoDeliveryEmail?: string;
  demoDeliveryPassword?: string;
  packages: TopUpPackage[];
}

export interface PromoBanner {
  id: string;
  kicker: string;
  headline: string;
  description: string;
  promoCode: string;
  discountText: string;
  ctaLabel: string;
  targetProductId: string;
  imageUrl: string;
}

export interface PromoCodeRule {
  code: string;
  discountPercent: number;
  minUsd: number;
  label: string;
  active: boolean;
}

export interface CustomTelegramGift {
  id: string;
  inputCode: string;
  kind: 'star_gift' | 'nft_gift';
  title: string;
  emoji: string;
  priceUsd: number;
  stars?: number;
  animationUrl?: string;
  animationFormat?: 'tgs' | 'webm' | 'image';
  thumbUrl?: string;
  sourceUrl?: string;
  attributes?: string;
  backdropCenterColor?: string;
  backdropEdgeColor?: string;
  backdropPatternColor?: string;
  backdropTextColor?: string;
  backdropPatternUrl?: string;
  active: boolean;
}

export interface BankLogoItem {
  id: string;
  name: string;
  imageUrl: string;
  active: boolean;
}

export const DEFAULT_BANK_LOGOS: BankLogoItem[] = [
  { id: 'aba', name: 'ABA Bank', imageUrl: '', active: true },
  { id: 'acleda', name: 'ACLEDA Bank', imageUrl: '', active: true },
  { id: 'khqr', name: 'KHQR', imageUrl: '', active: true },
  { id: 'bakong', name: 'Bakong', imageUrl: '', active: true },
  { id: 'amk', name: 'AMK Microfinance', imageUrl: '', active: true },
  { id: 'wing', name: 'Wing Bank', imageUrl: '', active: true },
  { id: 'canadia', name: 'Canadia Bank', imageUrl: '', active: true },
  { id: 'sathapana', name: 'Sathapana Bank', imageUrl: '', active: true },
  { id: 'truemoney', name: 'TrueMoney', imageUrl: '', active: true },
  { id: 'chipmong', name: 'Chip Mong Bank', imageUrl: '', active: true },
  { id: 'pipay', name: 'Pi Pay', imageUrl: '', active: true },
  { id: 'prince', name: 'Prince Bank', imageUrl: '', active: true },
];

export type SystemNoticeType = 'info' | 'warning' | 'update' | 'maintenance' | 'fixed';

export interface SystemNotice {
  enabled: boolean;
  revision: string;
  type: SystemNoticeType;
  titleKm: string;
  titleEn: string;
  messageKm: string;
  messageEn: string;
  imageUrl?: string;
  showChannelBtn: boolean;
  channelUrl: string;
  showAdminBtn: boolean;
  showUpdateBtn: boolean;
  appVersion: string;
}

export const DEFAULT_SYSTEM_NOTICE: SystemNotice = {
  enabled: false,
  revision: 'rev_initial',
  type: 'info',
  titleKm: '',
  titleEn: '',
  messageKm: '',
  messageEn: '',
  imageUrl: '',
  showChannelBtn: true,
  channelUrl: 'https://t.me/sakuratopup_kh',
  showAdminBtn: true,
  showUpdateBtn: false,
  appVersion: 'v1.0',
};

export function sanitizeTelegramLink(raw: string): string {
  const trimmed = String(raw || '').trim().slice(0, 200);
  if (!trimmed) return '';
  return /^https:\/\/(t|telegram)\.me\/.*/i.test(trimmed) ? trimmed : '';
}

export function sanitizeNoticeImageUrl(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > 240000) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (/^https:\/\/.+/i.test(trimmed) && trimmed.length <= 500) {
    return trimmed;
  }
  if (/^\/[a-zA-Z0-9_./-]+$/.test(trimmed) && !trimmed.startsWith('//') && trimmed.length <= 300) {
    return trimmed;
  }
  return '';
}

export function normalizeSystemNotice(raw: unknown, fallbackTelegramUrl = ''): SystemNotice {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SYSTEM_NOTICE,
      channelUrl: sanitizeTelegramLink(fallbackTelegramUrl) || DEFAULT_SYSTEM_NOTICE.channelUrl,
    };
  }
  const src = raw as Record<string, unknown>;
  const rawType = String(src.type ?? 'info');
  const type: SystemNoticeType =
    rawType === 'warning' ||
    rawType === 'update' ||
    rawType === 'maintenance' ||
    rawType === 'fixed'
      ? rawType
      : 'info';
  const rawChannel = sanitizeTelegramLink(String(src.channelUrl ?? ''));
  const fallbackChannel = sanitizeTelegramLink(fallbackTelegramUrl);
  const cleanImageUrl = sanitizeNoticeImageUrl(String(src.imageUrl ?? ''));
  return {
    enabled: src.enabled === true,
    revision: String(src.revision ?? 'rev_initial').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'rev_initial',
    type,
    titleKm: String(src.titleKm ?? '').slice(0, 120),
    titleEn: String(src.titleEn ?? '').slice(0, 120),
    messageKm: String(src.messageKm ?? '').slice(0, 800),
    messageEn: String(src.messageEn ?? '').slice(0, 800),
    imageUrl: cleanImageUrl,
    showChannelBtn: src.showChannelBtn !== false,
    channelUrl: rawChannel || fallbackChannel,
    showAdminBtn: src.showAdminBtn !== false,
    showUpdateBtn: src.showUpdateBtn === true,
    appVersion: String(src.appVersion ?? 'v1.0').trim().slice(0, 32) || 'v1.0',
  };
}

export interface SiteConfig {
  footerSafetyKm: string;
  footerSafetyEn: string;
  footerNoteKm: string;
  footerNoteEn: string;
  telegramUrl: string;
  telegramHandle: string;
  facebookUrl?: string;
  bankLogos?: BankLogoItem[];
  heroBanners: PromoBanner[];
  promoCodes?: PromoCodeRule[];
  customTelegramGifts?: CustomTelegramGift[];
  christmasSnowEnabled?: boolean;
  systemNotice?: SystemNotice;
}

export interface OrderRecord {
  id: string;
  productId: string;
  productTitle: string;
  packageLabel: string;
  playerId: string;
  serverId?: string;
  telegramUsername?: string;
  verifiedName?: string;
  buyerName?: string;
  monthsSelected?: number;
  quantity: number;
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  promoCode?: string;
  paymentMethod: PaymentMethodId;
  createdAt: string;
  updatedAt?: string;
  status: OrderStatus;
  deliveryEmail?: string;
  deliveryPassword?: string;
}

export function normalizeTelegramUsername(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
    .replace(/^@+/, '')
    .split(/[/?#]/)[0]
    ?.trim();
  if (!cleaned || !/^[a-zA-Z0-9_]{3,32}$/.test(cleaned)) {
    return null;
  }
  return `@${cleaned}`;
}

export type BoostPlatform =
  | 'telegram'
  | 'tiktok'
  | 'facebook'
  | 'youtube'
  | 'instagram'
  | 'other';

export function isBoostProduct(
  product: Pick<ProductItem, 'id' | 'slug' | 'title' | 'category' | 'billingMode'>,
): boolean {
  if (product.category === 'boost' || product.billingMode === 'boost_link') {
    return true;
  }
  const hay = `${product.id} ${product.slug} ${product.title}`.toLowerCase();
  return hay.includes('boost') || hay.includes('ប៊ូស') || hay.includes('បូស');
}

export function isRobloxProduct(
  product: Pick<ProductItem, 'id' | 'slug' | 'title' | 'artworkVariant'>,
): boolean {
  if (product.id === 'roblox' || product.artworkVariant === 'roblox') {
    return true;
  }
  return /\b(roblox|robux)\b/i.test(`${product.id} ${product.slug} ${product.title}`);
}

export function detectBoostPlatform(
  product: Pick<ProductItem, 'id' | 'slug' | 'title'>,
): BoostPlatform {
  const hay = `${product.id} ${product.slug} ${product.title}`.toLowerCase();
  if (hay.includes('telegram') || hay.includes('តេឡេក្រាម') || /\btg\b/.test(hay)) {
    return 'telegram';
  }
  if (hay.includes('tiktok') || hay.includes('ធីកថក') || hay.includes('ទិកតុក')) {
    return 'tiktok';
  }
  if (hay.includes('facebook') || hay.includes('ហ្វេសប៊ុក') || /\bfb\b/.test(hay)) {
    return 'facebook';
  }
  if (hay.includes('youtube') || hay.includes('យូធូប') || /\byt\b/.test(hay)) {
    return 'youtube';
  }
  if (hay.includes('instagram') || hay.includes('អ៊ីនស្តាក្រាម') || /\big\b/.test(hay)) {
    return 'instagram';
  }
  return 'other';
}

export function isTelegramBoostProduct(
  product: Pick<ProductItem, 'id' | 'slug' | 'title' | 'category' | 'billingMode'>,
): boolean {
  const hay = `${product.id} ${product.slug} ${product.title}`.toLowerCase();
  const mentionsTelegram =
    hay.includes('telegram') || hay.includes('តេឡេក្រាម') || /\btg\b/.test(hay);
  const mentionsBoostOrChannel =
    product.category === 'boost' ||
    product.billingMode === 'boost_link' ||
    hay.includes('boost') ||
    hay.includes('channel') ||
    hay.includes('ឆានែល') ||
    hay.includes('member') ||
    hay.includes('subscriber') ||
    hay.includes('view') ||
    hay.includes('ប៊ូស') ||
    hay.includes('បូស');
  return mentionsTelegram && mentionsBoostOrChannel;
}

export interface TelegramChannelValidationResult {
  valid: boolean;
  normalized: string | null;
  isInvite?: boolean;
  errorKm: string | null;
  errorEn: string | null;
}

/**
 * Strict validator for Telegram channel / group links used on Telegram Boost services.
 * Rejects wrong domains (TikTok, Facebook, etc.), spaces, malformed paths, and short/invalid handles.
 */
export function validateTelegramChannelLink(raw: string): TelegramChannelValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: null,
      errorKm: 'សូមបញ្ចូលលីង Bot Channel ឬ Public Channel Telegram (ឧ. https://t.me/my_channel ឬ https://t.me/my_bot)។',
      errorEn: 'Please enter a Telegram Bot Channel or Channel link (e.g. https://t.me/my_channel or https://t.me/my_bot).',
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalized: null,
      errorKm: 'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! លីង Telegram មិនអាចមានដកឃ្លា (space) ទេ។',
      errorEn: 'Invalid Telegram channel link! Links cannot contain spaces.',
    };
  }

  const lower = trimmed.toLowerCase();
  const wrongDomains = [
    'tiktok.com',
    'vm.tiktok.com',
    'vt.tiktok.com',
    'facebook.com',
    'fb.com',
    'fb.watch',
    'instagram.com',
    'youtube.com',
    'youtu.be',
    'twitter.com',
    'x.com',
    'whatsapp.com',
  ];
  if (wrongDomains.some((d) => lower.includes(d))) {
    return {
      valid: false,
      normalized: null,
      errorKm:
        'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! នេះមិនមែនជាលីង Telegram ទេ — សូមដាក់លីង t.me/ឈ្មោះឆានែល។',
      errorEn:
        'Wrong channel link! That is not a Telegram link — please use https://t.me/yourchannel.',
    };
  }

  // Case 1: Full URL or t.me/ / telegram.me/ prefix
  const hasScheme = /^https?:\/\//i.test(trimmed);
  const looksLikeDomain = /^[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(trimmed);
  if (hasScheme || looksLikeDomain) {
    let url: URL;
    try {
      url = new URL(hasScheme ? trimmed : `https://${trimmed}`);
    } catch {
      return {
        valid: false,
        normalized: null,
        errorKm: 'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! ទម្រង់ URL មិនត្រឹមត្រូវ (ឧ. https://t.me/mychannel)។',
        errorEn: 'Invalid Telegram channel URL format (e.g. https://t.me/mychannel).',
      };
    }
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 't.me' && host !== 'telegram.me' && host !== 'telegram.dog') {
      return {
        valid: false,
        normalized: null,
        errorKm: `លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! គេហទំព័រ "${host}" មិនមែនជា Telegram ទេ (ត្រូវប្រើ https://t.me/...)។`,
        errorEn: `Wrong domain "${host}"! Telegram channel links must use https://t.me/...`,
      };
    }

    const segments = url.pathname.split('/').filter(Boolean);
    if (segments.length === 0) {
      return {
        valid: false,
        normalized: null,
        errorKm: 'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! ខ្វះឈ្មោះឆានែលបន្ទាប់ពី t.me/ (ឧ. https://t.me/mychannel)។',
        errorEn: 'Missing channel name after t.me/ (e.g. https://t.me/mychannel).',
      };
    }

    const first = segments[0];
    // Private invite link: https://t.me/+AbCdEfGhIjK or https://t.me/joinchat/AbCdEfGh
    if (first.startsWith('+')) {
      const code = first.slice(1);
      if (/^[A-Za-z0-9_-]{8,64}$/.test(code)) {
        return {
          valid: true,
          normalized: `https://t.me/+${code}`,
          isInvite: true,
          errorKm: null,
          errorEn: null,
        };
      }
      return {
        valid: false,
        normalized: null,
        errorKm: 'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! កូដ Invite ឆានែលឯកជនមិនពេញលេញទេ។',
        errorEn: 'Invalid private Telegram invite link.',
      };
    }
    if (first.toLowerCase() === 'joinchat') {
      const code = segments[1] ?? '';
      if (/^[A-Za-z0-9_-]{8,64}$/.test(code)) {
        return {
          valid: true,
          normalized: `https://t.me/joinchat/${code}`,
          isInvite: true,
          errorKm: null,
          errorEn: null,
        };
      }
      return {
        valid: false,
        normalized: null,
        errorKm: 'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! កូដ joinchat មិនត្រឹមត្រូវទេ។',
        errorEn: 'Invalid Telegram joinchat invite link.',
      };
    }

    // Disallow /s/ preview wrapper? Support /s/channelname transparently -> normalize to https://t.me/channelname
    const handle = first.toLowerCase() === 's' ? (segments[1] ?? '') : first;
    if (!/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(handle)) {
      return {
        valid: false,
        normalized: null,
        errorKm:
          'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! ឈ្មោះឆានែលត្រូវចាប់ផ្តើមដោយអក្សរ និងមាន 4–32 តួ (a-z, 0-9, _)។',
        errorEn:
          'Invalid Telegram channel username! Must start with a letter and be 4–32 chars (a-z, 0-9, _).',
      };
    }
    if (handle.endsWith('_') || handle.includes('__')) {
      return {
        valid: false,
        normalized: null,
        errorKm: 'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! ឈ្មោះឆានែល Telegram មិនអាចបញ្ចប់ដោយ "_" ឬមាន "__" ទេ។',
        errorEn: 'Invalid Telegram channel username (cannot end with "_" or contain "__").',
      };
    }

    return {
      valid: true,
      normalized: `https://t.me/${handle}`,
      isInvite: false,
      errorKm: null,
      errorEn: null,
    };
  }

  // Case 2: User pasted bare phone number or pure numeric ID
  if (/^\+?[0-9-]{5,}$/.test(trimmed)) {
    return {
      valid: false,
      normalized: null,
      errorKm:
        'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! សូមកុំដាក់លេខទូរស័ព្ទ ឬ ID លេខ — សូមដាក់ https://t.me/ឈ្មោះឆានែល។',
      errorEn: 'Do not enter a phone number or numeric ID — enter https://t.me/yourchannel.',
    };
  }

  // Case 3: @channelname
  if (trimmed.startsWith('@')) {
    const handle = trimmed.slice(1);
    if (!/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(handle) || handle.endsWith('_') || handle.includes('__')) {
      return {
        valid: false,
        normalized: null,
        errorKm:
          'លោកអ្នកបានដាក់លីងប៊ូតឆានែលខុសហើយ! @username ឆានែលត្រូវចាប់ផ្តើមដោយអក្សរ និងមាន 4–32 តួ (ឧ. @mychannel)។',
        errorEn:
          'Invalid @channel handle! Must start with a letter and be 4–32 characters (e.g. @mychannel).',
      };
    }
    return {
      valid: true,
      normalized: `https://t.me/${handle}`,
      isInvite: false,
      errorKm: null,
      errorEn: null,
    };
  }

  // Anything else without t.me/ or @ (reject ambiguous plain text so wrong inputs get caught loudly)
  return {
    valid: false,
    normalized: null,
    errorKm:
      'លោកអ្នកបានដាក់លីងប៊ូសឆានែលខុសហើយ! សូមប្រើលីង Bot Channel ឬ Channel Telegram (ឧ. https://t.me/my_channel ឬ https://t.me/my_bot)។',
    errorEn:
      'Invalid Telegram Bot Channel / Channel link! Please use https://t.me/my_channel or https://t.me/my_bot.',
  };
}

export interface BoostLinkValidationResult {
  valid: boolean;
  normalized: string | null;
  platform: BoostPlatform;
  isInvite?: boolean;
  errorKm: string | null;
  errorEn: string | null;
}

const PLATFORM_DOMAIN_RULES: Record<
  Exclude<BoostPlatform, 'telegram' | 'other'>,
  {
    hosts: string[];
    labelKm: string;
    labelEn: string;
    example: string;
  }
> = {
  tiktok: {
    hosts: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
    labelKm: 'TikTok',
    labelEn: 'TikTok',
    example: 'https://www.tiktok.com/@username/video/123456',
  },
  facebook: {
    hosts: ['facebook.com', 'm.facebook.com', 'web.facebook.com', 'fb.com', 'fb.watch'],
    labelKm: 'Facebook',
    labelEn: 'Facebook',
    example: 'https://www.facebook.com/yourpage',
  },
  youtube: {
    hosts: ['youtube.com', 'm.youtube.com', 'youtu.be'],
    labelKm: 'YouTube',
    labelEn: 'YouTube',
    example: 'https://www.youtube.com/watch?v=VIDEO_ID',
  },
  instagram: {
    hosts: ['instagram.com', 'instagr.am'],
    labelKm: 'Instagram',
    labelEn: 'Instagram',
    example: 'https://www.instagram.com/username',
  },
};

function matchesAllowedHost(hostname: string, allowedHosts: string[]): boolean {
  const clean = hostname.toLowerCase().replace(/^www\./, '');
  return allowedHosts.some((h) => clean === h || clean.endsWith(`.${h}`));
}

/**
 * Strict link-only validator for ALL Boost services across platforms.
 * Telegram delegates to validateTelegramChannelLink; TikTok/Facebook/YouTube/Instagram/Other
 * require a valid URL matching that exact platform with no spaces.
 */
export function validateBoostLink(raw: string, platform: BoostPlatform): BoostLinkValidationResult {
  if (platform === 'telegram') {
    const res = validateTelegramChannelLink(raw);
    return { ...res, platform };
  }

  const trimmed = raw.trim();
  const meta =
    platform === 'other'
      ? {
          labelKm: 'សេវាកម្ម',
          labelEn: 'service',
          example: 'https://example.com/your-link',
        }
      : PLATFORM_DOMAIN_RULES[platform];

  if (!trimmed) {
    return {
      valid: false,
      normalized: null,
      platform,
      errorKm: `សូមបញ្ចូលលីង ${meta.labelKm} របស់អ្នក (ឧ. ${meta.example})។`,
      errorEn: `Please enter your ${meta.labelEn} link (e.g. ${meta.example}).`,
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalized: null,
      platform,
      errorKm: `លីងប៊ូស ${meta.labelKm} មិនត្រឹមត្រូវ! លីងមិនអាចមានដកឃ្លា (space) ទេ។`,
      errorEn: `Invalid ${meta.labelEn} boost link! Links cannot contain spaces.`,
    };
  }

  if (/^\+?[0-9-]{4,}$/.test(trimmed)) {
    return {
      valid: false,
      normalized: null,
      platform,
      errorKm: `សេវាកម្មប៊ូសត្រូវការលីងប៉ុណ្ណោះ — សូមកុំដាក់លេខ ID ឬលេខទូរស័ព្ទ! (ឧ. ${meta.example})`,
      errorEn: `Boost services require a link only — do not enter a numeric ID or phone number (e.g. ${meta.example}).`,
    };
  }

  const hasScheme = /^https?:\/\//i.test(trimmed);
  const looksLikeDomain = /^[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(trimmed);
  if (!hasScheme && !looksLikeDomain) {
    return {
      valid: false,
      normalized: null,
      platform,
      errorKm: `លីងប៊ូស ${meta.labelKm} មិនត្រឹមត្រូវ! សូមចម្លងលីងពេញលេញ (ឧ. ${meta.example})។`,
      errorEn: `Invalid ${meta.labelEn} link! Please paste the full URL (e.g. ${meta.example}).`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(hasScheme ? trimmed : `https://${trimmed}`);
  } catch {
    return {
      valid: false,
      normalized: null,
      platform,
      errorKm: `ទម្រង់លីង ${meta.labelKm} មិនត្រឹមត្រូវ! (ឧ. ${meta.example})`,
      errorEn: `Invalid ${meta.labelEn} URL format (e.g. ${meta.example}).`,
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      normalized: null,
      platform,
      errorKm: 'សូមប្រើលីងដែលចាប់ផ្តើមដោយ https:// ឬ http://។',
      errorEn: 'Please use a link starting with https:// or http://.',
    };
  }

  if (platform !== 'other') {
    const allowedHosts = PLATFORM_DOMAIN_RULES[platform].hosts;
    if (!matchesAllowedHost(parsed.hostname, allowedHosts)) {
      const cleanHost = parsed.hostname.toLowerCase().replace(/^www\./, '');
      return {
        valid: false,
        normalized: null,
        platform,
        errorKm: `លោកអ្នកដាក់លីងខុសប្រភេទហើយ! "${cleanHost}" មិនមែនជាលីង ${meta.labelKm} ទេ — សូមដាក់លីង ${meta.labelKm} (ឧ. ${meta.example})។`,
        errorEn: `Wrong platform link! "${cleanHost}" is not a ${meta.labelEn} link (e.g. ${meta.example}).`,
      };
    }
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length === 0) {
    return {
      valid: false,
      normalized: null,
      platform,
      errorKm: `លីង ${meta.labelKm} មិនពេញលេញទេ! សូមចម្លងលីងគណនី ឬវីដេអូ/ផុសពេញលេញ (ឧ. ${meta.example})។`,
      errorEn: `Incomplete ${meta.labelEn} link! Please paste the full profile, post, or video URL (e.g. ${meta.example}).`,
    };
  }

  const normalized = hasScheme ? parsed.toString() : `https://${trimmed}`;
  return {
    valid: true,
    normalized,
    platform,
    errorKm: null,
    errorEn: null,
  };
}

export function getOrderDeliveryMeta(status: OrderStatus): {
  stepIndex: 0 | 1 | 2;
  percent: number;
  labelKm: string;
  labelEn: string;
  shortKm: string;
  shortEn: string;
} {
  if (status === 'completed') {
    return {
      stepIndex: 2,
      percent: 100,
      labelKm: 'ទំនិញរបស់អ្នករួចរាល់',
      labelEn: 'Your order is completed',
      shortKm: 'រួចរាល់',
      shortEn: 'Completed',
    };
  }
  if (status === 'checking') {
    return {
      stepIndex: 1,
      percent: 50,
      labelKm: 'ទំនិញរបស់អ្នកកំពុងត្រួតពិនិត្យ',
      labelEn: 'Your order is being checked',
      shortKm: 'កំពុងត្រួតពិនិត្យ',
      shortEn: 'Checking',
    };
  }
  return {
    stepIndex: 0,
    percent: 14,
    labelKm: 'បានទទួលការបញ្ជាទិញ · កំពុងរង់ចាំទិញ',
    labelEn: 'Order received · Waiting to process',
    shortKm: 'រង់ចាំទិញ',
    shortEn: 'Waiting',
  };
}

export const PROMO_CODES: Record<string, { discountRate: number; label: string; minUsd: number }> = {
  SAKURA10: { discountRate: 0.1, label: 'បញ្ចុះតម្លៃ 10%', minUsd: 1 },
  PINK20: { discountRate: 0.2, label: 'បញ្ចុះតម្លៃ 20%', minUsd: 10 },
  MLBB5: { discountRate: 0.05, label: 'បញ្ចុះតម្លៃ 5%', minUsd: 0.5 },
};

export const DEFAULT_PROMO_CODES: PromoCodeRule[] = [
  { code: 'SAKURA10', discountPercent: 10, minUsd: 1, label: 'បញ្ចុះតម្លៃ 10%', active: true },
  { code: 'PINK20', discountPercent: 20, minUsd: 10, label: 'បញ្ចុះតម្លៃ 20%', active: true },
  { code: 'MLBB5', discountPercent: 5, minUsd: 0.5, label: 'បញ្ចុះតម្លៃ 5%', active: true },
];

/**
 * Red Ice Border for high discounts (>= 15%), White/Pearl Ice Border otherwise.
 */
export function getIceBorderTier(discountPercent?: number): 'red' | 'white' {
  const safe = Number(discountPercent ?? 0);
  return safe >= 15 ? 'red' : 'white';
}

export function getEffectiveDiscountPercent(
  priceUsd: number,
  originalPriceUsd?: number,
  explicitDiscount?: number,
): number {
  if (typeof explicitDiscount === 'number' && explicitDiscount > 0) {
    return Math.round(explicitDiscount);
  }
  if (originalPriceUsd && originalPriceUsd > priceUsd) {
    return Math.round(((originalPriceUsd - priceUsd) / originalPriceUsd) * 100);
  }
  return 0;
}

/**
 * Honest format check for Game IDs & Boost links.
 * Live cross-game nickname lookup requires a paid merchant API key on a backend server.
 */
export function checkAccountFormat(input: {
  billingMode?: BillingMode;
  playerId: string;
  serverId?: string;
  needsServerId: boolean;
}): { ok: boolean; displayLabel: string; messageKm: string; messageEn: string } {
  const cleanId = input.playerId.trim();
  const cleanServer = (input.serverId ?? '').trim();

  if (input.billingMode === 'boost_link') {
    const looksLikeUrl =
      /^https?:\/\/.+/i.test(cleanId) || cleanId.includes('tiktok.com') || cleanId.startsWith('@');
    if (!looksLikeUrl || cleanId.length < 4) {
      return {
        ok: false,
        displayLabel: '',
        messageKm: 'សូមបញ្ចូល Link ឬ @username ឲ្យបានត្រឹមត្រូវ។',
        messageEn: 'Please enter a valid profile URL or @username.',
      };
    }
    return {
      ok: true,
      displayLabel: cleanId.slice(0, 40),
      messageKm: 'ទម្រង់ Link ត្រឹមត្រូវ (Preview Check)',
      messageEn: 'Link format valid (Preview Check)',
    };
  }

  if (cleanId.length < 4) {
    return {
      ok: false,
      displayLabel: '',
      messageKm: 'សូមបញ្ចូល ID គណនីឲ្យបានយ៉ាងតិច 4 តួអក្សរ។',
      messageEn: 'Account ID must be at least 4 characters.',
    };
  }
  if (input.needsServerId && cleanServer.length < 2) {
    return {
      ok: false,
      displayLabel: '',
      messageKm: 'សូមបញ្ចូល Server / Zone ID។',
      messageEn: 'Please enter a Server / Zone ID.',
    };
  }

  return {
    ok: true,
    displayLabel: cleanServer ? `${cleanId} (${cleanServer})` : cleanId,
    messageKm: 'ទម្រង់ ID ត្រឹមត្រូវ · សម្រាប់ឆែកឈ្មោះពិត ត្រូវភ្ជាប់ Merchant API Key',
    messageEn: 'ID format valid · Live nickname lookup requires a Merchant API Key',
  };
}

export function filterProducts(
  products: ProductItem[],
  options: {
    stockFilter: StockFilter;
    categoryFilter: CategoryFilter;
    query: string;
    includeLocked?: boolean;
  },
): ProductItem[] {
  const normalizedQuery = options.query.trim().toLowerCase();

  return products.filter((item) => {
    if (item.deleted) return false;
    if (!options.includeLocked && item.locked) return false;
    if (options.stockFilter !== 'all' && item.stockStatus !== options.stockFilter) {
      return false;
    }
    if (options.categoryFilter !== 'all' && item.category !== options.categoryFilter) {
      return false;
    }
    if (normalizedQuery.length > 0) {
      const haystack = `${item.title} ${item.subtitle} ${item.publisher} ${item.currencyUnit}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });
}

export function getStartingPrice(item: ProductItem): number {
  if (item.packages.length === 0) return 0;
  return Math.min(...item.packages.map((pkg) => pkg.priceUsd));
}

export function countByStock(products: ProductItem[], includeLocked = false): {
  all: number;
  inStock: number;
  outOfStock: number;
} {
  let inStock = 0;
  let outOfStock = 0;
  for (const item of products) {
    if (item.deleted) continue;
    if (!includeLocked && item.locked) continue;
    if (item.stockStatus === 'in_stock') {
      inStock += 1;
    } else {
      outOfStock += 1;
    }
  }
  return {
    all: inStock + outOfStock,
    inStock,
    outOfStock,
  };
}

export interface PriceBreakdown {
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  appliedCode: string | null;
  promoError: string | null;
}

export function calculatePriceBreakdown(
  unitPriceUsd: number,
  quantity: number,
  rawPromoCode: string,
  customPromoCodes?: PromoCodeRule[],
): PriceBreakdown {
  const safeQty = Math.max(1, Math.min(20, Math.floor(quantity || 1)));
  const safeUnit = Math.max(0, unitPriceUsd);
  const subtotalUsd = roundMoney(safeUnit * safeQty);
  const normalized = rawPromoCode.trim().toUpperCase();

  if (!normalized) {
    return {
      subtotalUsd,
      discountUsd: 0,
      totalUsd: subtotalUsd,
      appliedCode: null,
      promoError: null,
    };
  }

  let promo: { discountRate: number; label: string; minUsd: number } | undefined;
  let hintCodes: string[] = [];

  if (Array.isArray(customPromoCodes)) {
    const activeList = customPromoCodes.filter((p) => p.active);
    hintCodes = activeList.slice(0, 3).map((p) => p.code.trim().toUpperCase());
    const found = activeList.find((p) => p.code.trim().toUpperCase() === normalized);
    if (found) {
      const pct = Math.max(1, Math.min(90, Number(found.discountPercent) || 0));
      promo = {
        discountRate: pct / 100,
        label: found.label || `បញ្ចុះតម្លៃ ${pct}%`,
        minUsd: Math.max(0, Number(found.minUsd) || 0),
      };
    }
  } else {
    hintCodes = ['SAKURA10', 'PINK20'];
    promo = PROMO_CODES[normalized];
  }

  if (!promo) {
    const hintText = hintCodes.length > 0 ? ` សូមសាកល្បង ${hintCodes.join(' ឬ ')}។` : '';
    return {
      subtotalUsd,
      discountUsd: 0,
      totalUsd: subtotalUsd,
      appliedCode: null,
      promoError: `កូដបញ្ចុះតម្លៃមិនត្រឹមត្រូវ ឬត្រូវបានបិទ។${hintText}`,
    };
  }

  if (subtotalUsd < promo.minUsd) {
    return {
      subtotalUsd,
      discountUsd: 0,
      totalUsd: subtotalUsd,
      appliedCode: null,
      promoError: `កូដ ${normalized} ត្រូវការការទិញចាប់ពី $${promo.minUsd.toFixed(2)} ឡើងទៅ។`,
    };
  }

  const discountUsd = roundMoney(subtotalUsd * promo.discountRate);
  const totalUsd = roundMoney(Math.max(0, subtotalUsd - discountUsd));

  return {
    subtotalUsd,
    discountUsd,
    totalUsd,
    appliedCode: normalized,
    promoError: null,
  };
}

export function validateTopUpForm(input: {
  playerId: string;
  serverId?: string;
  needsServerId: boolean;
}): { valid: boolean; playerIdError: string | null; serverIdError: string | null } {
  const cleanId = input.playerId.trim();
  const cleanServer = (input.serverId ?? '').trim();

  let playerIdError: string | null = null;
  let serverIdError: string | null = null;

  if (cleanId.length < 4) {
    playerIdError = 'សូមបញ្ចូល ID គណនីឲ្យបានយ៉ាងតិច 4 តួអក្សរ។';
  }
  if (input.needsServerId && cleanServer.length < 2) {
    serverIdError = 'សូមបញ្ចូល Server / Zone ID។';
  }

  return {
    valid: !playerIdError && !serverIdError,
    playerIdError,
    serverIdError,
  };
}

export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function generateOrderId(seedNumber: number): string {
  const padded = String(1000 + (Math.abs(Math.floor(seedNumber)) % 9000));
  return `SK-${padded}`;
}

export function canPayWithWallet(balanceUsd: number, totalUsd: number): boolean {
  return roundMoney(balanceUsd) >= roundMoney(totalUsd) && totalUsd >= 0;
}

export function applyWalletDeposit(currentBalanceUsd: number, amountUsd: number): number {
  const safeCurrent = Math.max(0, currentBalanceUsd);
  const safeDeposit = Math.max(0, Math.min(5000, amountUsd));
  return roundMoney(Math.min(100000, safeCurrent + safeDeposit));
}

export function applyWalletDeduction(currentBalanceUsd: number, amountUsd: number): number | null {
  if (!canPayWithWallet(currentBalanceUsd, amountUsd)) {
    return null;
  }
  return roundMoney(currentBalanceUsd - amountUsd);
}

// ── VIP Loyalty & Cashback, Referral, Flash Sale & Order Tracking ────────────

export type VipTierId = 'bronze' | 'silver' | 'gold';

export interface VipStatus {
  tier: VipTierId;
  labelKm: string;
  labelEn: string;
  cashbackRate: number;
  totalSpentUsd: number;
  points: number;
  nextTierLabelKm: string | null;
  nextTierLabelEn: string | null;
  nextTierSpentUsd: number | null;
  progressPercent: number;
  estimatedLifetimeCashbackUsd: number;
}

export const VIP_TIERS: Array<{
  tier: VipTierId;
  minSpentUsd: number;
  rate: number;
  labelKm: string;
  labelEn: string;
}> = [
  { tier: 'bronze', minSpentUsd: 0, rate: 0.01, labelKm: 'សមាជិក សំរឹទ្ធ (Bronze)', labelEn: 'Bronze VIP' },
  { tier: 'silver', minSpentUsd: 25, rate: 0.02, labelKm: 'សមាជិក ប្រាក់ (Silver)', labelEn: 'Silver VIP' },
  { tier: 'gold', minSpentUsd: 100, rate: 0.03, labelKm: 'សមាជិក មាស (Gold)', labelEn: 'Gold VIP' },
];

export function computeVipStatus(orders: ReadonlyArray<Pick<OrderRecord, 'totalUsd'>>): VipStatus {
  const totalSpentUsd = roundMoney(
    orders.reduce((acc, ord) => acc + Math.max(0, Number(ord.totalUsd) || 0), 0),
  );
  const points = Math.floor(totalSpentUsd * 10);

  let currentIdx = 0;
  for (let i = 0; i < VIP_TIERS.length; i += 1) {
    if (totalSpentUsd >= VIP_TIERS[i].minSpentUsd) {
      currentIdx = i;
    }
  }
  const current = VIP_TIERS[currentIdx];
  const next = VIP_TIERS[currentIdx + 1] ?? null;
  const progressPercent = next
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((totalSpentUsd - current.minSpentUsd) / (next.minSpentUsd - current.minSpentUsd)) * 100,
          ),
        ),
      )
    : 100;

  return {
    tier: current.tier,
    labelKm: current.labelKm,
    labelEn: current.labelEn,
    cashbackRate: current.rate,
    totalSpentUsd,
    points,
    nextTierLabelKm: next ? next.labelKm : null,
    nextTierLabelEn: next ? next.labelEn : null,
    nextTierSpentUsd: next ? next.minSpentUsd : null,
    progressPercent,
    estimatedLifetimeCashbackUsd: roundMoney(totalSpentUsd * current.rate),
  };
}

export function computeClaimableCashback(
  orders: ReadonlyArray<Pick<OrderRecord, 'id' | 'totalUsd'>>,
  claimedOrderIds: ReadonlySet<string> | ReadonlyArray<string>,
): {
  claimableUsd: number;
  unclaimedOrderIds: string[];
  alreadyClaimedUsd: number;
  cashbackRate: number;
} {
  const claimedSet =
    claimedOrderIds instanceof Set ? claimedOrderIds : new Set(claimedOrderIds);
  const vip = computeVipStatus(orders);
  let claimable = 0;
  let alreadyClaimed = 0;
  const unclaimedOrderIds: string[] = [];

  for (const ord of orders) {
    const amount = Math.max(0, Number(ord.totalUsd) || 0);
    if (amount <= 0) continue;
    const reward = roundMoney(Math.max(0.01, amount * vip.cashbackRate));
    if (claimedSet.has(ord.id)) {
      alreadyClaimed += reward;
    } else {
      claimable += reward;
      unclaimedOrderIds.push(ord.id);
    }
  }

  return {
    claimableUsd: roundMoney(claimable),
    unclaimedOrderIds,
    alreadyClaimedUsd: roundMoney(alreadyClaimed),
    cashbackRate: vip.cashbackRate,
  };
}

export function generateReferralCode(seed: string): string {
  const clean = seed.trim().toLowerCase() || 'sakura-member';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  let code = '';
  let current = hash >>> 0;
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[current % alphabet.length];
    current = (Math.imul(current ^ (i + 11), 2246822519) >>> 0) || hash + i + 7;
  }
  return `SKREF-${code}`;
}

export const REFERRAL_FRIENDS_PER_BONUS = 10;
export const REFERRAL_BONUS_USD_PER_MILESTONE = 0.5;

export interface ReferralMilestoneStatus {
  referredCount: number;
  friendsPerBonus: number;
  bonusPerMilestoneUsd: number;
  completedMilestones: number;
  earnedBonusUsd: number;
  progressInCurrentTier: number;
  remainingToNext: number;
  progressPercent: number;
}

export function computeReferralMilestone(referredCount: number): ReferralMilestoneStatus {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(referredCount) ? referredCount : 0));
  const completedMilestones = Math.floor(safeCount / REFERRAL_FRIENDS_PER_BONUS);
  const earnedBonusUsd = Math.round(completedMilestones * REFERRAL_BONUS_USD_PER_MILESTONE * 100) / 100;
  const progressInCurrentTier = safeCount % REFERRAL_FRIENDS_PER_BONUS;
  const remainingToNext = REFERRAL_FRIENDS_PER_BONUS - progressInCurrentTier;
  const progressPercent = Math.round((progressInCurrentTier / REFERRAL_FRIENDS_PER_BONUS) * 100);

  return {
    referredCount: safeCount,
    friendsPerBonus: REFERRAL_FRIENDS_PER_BONUS,
    bonusPerMilestoneUsd: REFERRAL_BONUS_USD_PER_MILESTONE,
    completedMilestones,
    earnedBonusUsd,
    progressInCurrentTier,
    remainingToNext,
    progressPercent,
  };
}

export const FLASH_SALE_CYCLE_MS = 6 * 60 * 60 * 1000; // rolling 6-hour window

export function getFlashSaleEndTimestamp(nowMs: number = Date.now()): number {
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  return (Math.floor(safeNow / FLASH_SALE_CYCLE_MS) + 1) * FLASH_SALE_CYCLE_MS;
}

export function formatCountdown(msRemaining: number): {
  hours: string;
  minutes: string;
  seconds: string;
  expired: boolean;
} {
  const safe = Math.max(0, Math.floor(msRemaining / 1000));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return {
    hours: String(hrs).padStart(2, '0'),
    minutes: String(mins).padStart(2, '0'),
    seconds: String(secs).padStart(2, '0'),
    expired: msRemaining <= 0,
  };
}

export function maskOrderTarget(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '***';

  // Email
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
    const [local, domain] = clean.split('@');
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain}`;
  }

  // URL
  if (/^https?:\/\//i.test(clean)) {
    try {
      const parsed = new URL(clean);
      const host = parsed.hostname.replace(/^www\./i, '');
      const path = parsed.pathname.replace(/^\//, '');
      if (!path) return `${host}/***`;
      const lead = path.slice(0, Math.min(2, path.length));
      const tail = path.length > 4 ? path.slice(-2) : '';
      return `${host}/${lead}***${tail}`;
    } catch {
      return '***';
    }
  }

  // Telegram handle
  if (clean.startsWith('@') && clean.length > 3) {
    const body = clean.slice(1);
    return `@${body.slice(0, 2)}***${body.slice(-2)}`;
  }

  // Numeric Player ID / generic identifier
  if (clean.length <= 4) {
    return `${clean.slice(0, 1)}***`;
  }
  return `${clean.slice(0, 2)}***${clean.slice(-2)}`;
}

// ── Daily Check-In & Lucky Spin helpers ────────────────────────────────────

export function getLocalDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeNextCheckInStreak(
  lastDayKey: string | null,
  currentStreak: number,
  today: Date = new Date(),
): { alreadyCheckedIn: boolean; nextStreak: number; todayKey: string } {
  const todayKey = getLocalDayKey(today);
  if (lastDayKey === todayKey) {
    return {
      alreadyCheckedIn: true,
      nextStreak: Math.max(1, currentStreak),
      todayKey,
    };
  }
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayKey = getLocalDayKey(yesterday);
  const continued = lastDayKey === yesterdayKey;
  const nextRaw = continued ? Math.max(0, currentStreak) + 1 : 1;
  return {
    alreadyCheckedIn: false,
    nextStreak: nextRaw > 7 ? 1 : nextRaw,
    todayKey,
  };
}

export interface SpinPrize {
  id: string;
  labelKm: string;
  labelEn: string;
  shortLabel: string;
  color: string;
  promoCode?: string;
  bonusPoints?: number;
}

export const DEFAULT_SPIN_PRIZES: SpinPrize[] = [
  {
    id: 'sakura5',
    labelKm: 'កូប៉ុងបញ្ចុះ 5% (MLBB5)',
    labelEn: '5% Off Coupon (MLBB5)',
    shortLabel: '5% OFF',
    color: '#e11d48',
    promoCode: 'MLBB5',
  },
  {
    id: 'pts10',
    labelKm: 'ពិន្ទុបន្ថែម +10 Pts',
    labelEn: '+10 Bonus Points',
    shortLabel: '+10 PTS',
    color: '#0284c7',
    bonusPoints: 10,
  },
  {
    id: 'sakura10',
    labelKm: 'កូប៉ុងបញ្ចុះ 10% (SAKURA10)',
    labelEn: '10% Off Coupon (SAKURA10)',
    shortLabel: '10% OFF',
    color: '#f59e0b',
    promoCode: 'SAKURA10',
  },
  {
    id: 'pts25',
    labelKm: 'ពិន្ទុបន្ថែម +25 Pts',
    labelEn: '+25 Bonus Points',
    shortLabel: '+25 PTS',
    color: '#0ea5e9',
    bonusPoints: 25,
  },
  {
    id: 'pink20',
    labelKm: 'Jackpot បញ្ចុះ 20% (PINK20)',
    labelEn: 'Jackpot 20% Off (PINK20)',
    shortLabel: '20% OFF',
    color: '#be123c',
    promoCode: 'PINK20',
  },
  {
    id: 'pts5',
    labelKm: 'ពិន្ទុបន្ថែម +5 Pts',
    labelEn: '+5 Bonus Points',
    shortLabel: '+5 PTS',
    color: '#38bdf8',
    bonusPoints: 5,
  },
];


