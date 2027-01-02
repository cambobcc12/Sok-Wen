/**
 * Pure Multi-Store Factory data model, 4 distinct storefront templates,
 * wordmark animation presets, recommended image dimensions, and validation helpers.
 */

export type StoreTemplateId =
  | 'sakura_cute'
  | 'royal_arena'
  | 'emerald_frost'
  | 'shiryu_clean';

export type WordmarkAnimationId =
  | 'white_shimmer'
  | 'beam_flash'
  | 'neon_pulse'
  | 'none';

export type StoreStatus = 'active' | 'paused';

export interface TenantStoreConfig {
  id: string;
  slug: string;
  customDomain?: string;
  name: string;
  tagline: string;
  ownerEmail: string;
  templateId: StoreTemplateId;
  wordmarkAnim: WordmarkAnimationId;
  accentColor: string;
  secondaryColor: string;
  logoUrl: string;
  backgroundImageUrl: string;
  backgroundOverlayOpacity: number;
  telegramUrl: string;
  telegramHandle: string;
  showAnnouncements: boolean;
  showTgMarket: boolean;
  showReviews: boolean;
  showSnow: boolean;
  status: StoreStatus;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface StoreTemplateMeta {
  id: StoreTemplateId;
  nameKm: string;
  nameEn: string;
  descKm: string;
  descEn: string;
  sampleName: string;
  accentColor: string;
  secondaryColor: string;
  canvasBg: string;
  cardBg: string;
  buttonBg: string;
  buttonText: string;
  headerBg: string;
  headerText: string;
  defaultWordmarkAnim: WordmarkAnimationId;
  defaultShowAnnouncements: boolean;
  defaultShowTgMarket: boolean;
  defaultShowReviews: boolean;
  defaultShowSnow: boolean;
  badgeKm: string;
  badgeEn: string;
}

export const STORE_TEMPLATES: readonly StoreTemplateMeta[] = [
  {
    id: 'sakura_cute',
    nameKm: 'ផ្កាឈូកពេញៗ Cute',
    nameEn: 'Sakura Cute Pink',
    descKm: 'ផ្ទៃពណ៌ផ្កាឈូកស្រស់Cute ប៊ូតុង berry មូលស្អាត ដូចស្ទីល Lin Store',
    descEn: 'Soft blush-pink canvas, plump rose buttons & glossy cute cards.',
    sampleName: 'LIN STORE',
    accentColor: '#E11D6F',
    secondaryColor: '#FB7185',
    canvasBg: '#FFF1F5',
    cardBg: '#FFFFFF',
    buttonBg: '#E11D6F',
    buttonText: '#FFFFFF',
    headerBg: '#FFFFFF',
    headerText: '#9F1239',
    defaultWordmarkAnim: 'white_shimmer',
    defaultShowAnnouncements: true,
    defaultShowTgMarket: true,
    defaultShowReviews: true,
    defaultShowSnow: false,
    badgeKm: 'Cute Pink',
    badgeEn: 'Cute Pink',
  },
  {
    id: 'royal_arena',
    nameKm: 'ខៀវលឿង Gaming Pro',
    nameEn: 'Royal Arena Blue',
    descKm: 'ផ្ទៃខៀវជ្រៅបែប esports ប៊ូតុងមាសលឿងច្បាស់ ដូចស្ទីល PorPor TopUp',
    descEn: 'Deep royal navy storefront with glowing amber-gold buy buttons.',
    sampleName: 'PORPOR TOPUP',
    accentColor: '#1D4ED8',
    secondaryColor: '#F59E0B',
    canvasBg: '#0B1D42',
    cardBg: '#112958',
    buttonBg: '#F59E0B',
    buttonText: '#0B1D42',
    headerBg: '#081533',
    headerText: '#F8FAFC',
    defaultWordmarkAnim: 'beam_flash',
    defaultShowAnnouncements: true,
    defaultShowTgMarket: true,
    defaultShowReviews: true,
    defaultShowSnow: false,
    badgeKm: 'Gaming Arena',
    badgeEn: 'Gaming Arena',
  },
  {
    id: 'emerald_frost',
    nameKm: 'បៃតងត្បូង Frost',
    nameEn: 'Emerald Frost',
    descKm: 'ពណ៌បៃតងមរកតត្រជាក់ភ្នែក កាតស្អាតទំនើប ដូចស្ទីល Yuki Store',
    descEn: 'Fresh emerald-mint palette with crisp cool frosted action buttons.',
    sampleName: 'YUKI STORE',
    accentColor: '#059669',
    secondaryColor: '#14B8A6',
    canvasBg: '#ECFDF5',
    cardBg: '#FFFFFF',
    buttonBg: '#059669',
    buttonText: '#FFFFFF',
    headerBg: '#064E3B',
    headerText: '#FFFFFF',
    defaultWordmarkAnim: 'neon_pulse',
    defaultShowAnnouncements: true,
    defaultShowTgMarket: true,
    defaultShowReviews: true,
    defaultShowSnow: true,
    badgeKm: 'Fresh Mint',
    badgeEn: 'Fresh Mint',
  },
  {
    id: 'shiryu_clean',
    nameKm: 'សខៀវ Clean Pro (គ្មានផ្សព្វផ្សាយ)',
    nameEn: 'Clean Digital Pro',
    descKm: 'ស្អាតសាមញ្ញបែប shiryupremium.com ហើយដកផ្នែកផ្សព្វផ្សាយចេញរួចស្រេច',
    descEn: 'Minimalist white & royal-blue store with News/Announcements hidden.',
    sampleName: 'PREMIUM SHOP',
    accentColor: '#0047FF',
    secondaryColor: '#0EA5E9',
    canvasBg: '#F4F7FC',
    cardBg: '#FFFFFF',
    buttonBg: '#0047FF',
    buttonText: '#FFFFFF',
    headerBg: '#FFFFFF',
    headerText: '#0F172A',
    defaultWordmarkAnim: 'white_shimmer',
    defaultShowAnnouncements: false,
    defaultShowTgMarket: false,
    defaultShowReviews: true,
    defaultShowSnow: false,
    badgeKm: 'No News Tab',
    badgeEn: 'No News Tab',
  },
] as const;

export const WORDMARK_ANIMATIONS: ReadonlyArray<{
  id: WordmarkAnimationId;
  labelKm: string;
  labelEn: string;
  descKm: string;
}> = [
  {
    id: 'white_shimmer',
    labelKm: 'ពន្លឺពណ៌សរត់ចែងចាំងលើអក្សរ',
    labelEn: 'White Shimmer Sweep',
    descKm: 'ពន្លឺពណ៌សរត់កាត់លើឈ្មោះហាងបែបរលោងស្អាត',
  },
  {
    id: 'beam_flash',
    labelKm: 'ពន្លឺរត់បុក Logo + អក្សរលោត',
    labelEn: 'Energy Beam & Flash',
    descKm: 'ចលនាពន្លឺរត់បុក Logo រួចអក្សរលោតចេញម្ដងមួយៗ',
  },
  {
    id: 'neon_pulse',
    labelKm: 'ពន្លឺ Neon ចែងចាំងថ្នមៗ',
    labelEn: 'Soft Neon Glow',
    descKm: 'អក្សរឈ្មោះហាងភ្លឺចែងចាំងថ្នមៗតាមពណ៌ហាង',
  },
  {
    id: 'none',
    labelKm: 'ស្ងៀម (គ្មានចលនា)',
    labelEn: 'Static (No Animation)',
    descKm: 'បង្ហាញឈ្មោះហាងធម្មតា សាមញ្ញ និងស្រាលបំផុត',
  },
];

export const BACKGROUND_IMAGE_GUIDE = {
  desktopSize: '1920 × 1080 px (16:9)',
  mobileSafeNoteKm:
    'ប្រើរូបតែ 1 សន្លឹក 1920×1080 px (ដាក់ចំណុចសំខាន់នៅកណ្ដាលរូប) — វានឹងលាតពេញស្អាតទាំងលើកុំព្យូទ័រ និងទូរសព្ទដោយស្វ័យប្រវត្តិ។ បើចង់ផ្តោតទូរសព្ទជាពិសេស អាចប្រើ 1080×1920 px (9:16)។',
  logoSize: '512 × 512 px (PNG ថ្លា / 1:1)',
  bannerSize: '1200 × 500 px (JPG / WebP)',
  maxFileSizeNote: '< 220 KB (WebP / JPG)',
} as const;

export function getStoreTemplate(templateId: StoreTemplateId | string | undefined): StoreTemplateMeta {
  return STORE_TEMPLATES.find((t) => t.id === templateId) ?? STORE_TEMPLATES[0];
}

export function normalizeStoreSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-\s_]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function isValidStoreSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{2,39}$/.test(slug);
}

export function isValidOwnerEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) && clean.length <= 160;
}

export function sanitizeStoreImageUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https:\/\//i.test(trimmed)) return trimmed.slice(0, 500);
  if (/^\/[a-zA-Z0-9_./-]+$/.test(trimmed)) return trimmed.slice(0, 260);
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed.length <= 320000) {
    return trimmed;
  }
  return '';
}

export function sanitizeTelegramUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https:\/\/(t|telegram)\.me\/[a-zA-Z0-9_/+.-]+$/i.test(trimmed)) {
    return trimmed.slice(0, 200);
  }
  return '';
}

export function sanitizeHexColor(raw: string | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function isTenantOwnerEmail(
  store: Pick<TenantStoreConfig, 'ownerEmail'> | null | undefined,
  userEmail: string | null | undefined,
): boolean {
  if (!store?.ownerEmail || !userEmail) return false;
  return store.ownerEmail.trim().toLowerCase() === userEmail.trim().toLowerCase();
}

export function normalizeCustomDomain(raw: string | undefined): string {
  const cleaned = (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
  return cleaned.slice(0, 120);
}

export function isValidCustomDomain(raw: string | undefined): boolean {
  const domain = normalizeCustomDomain(raw);
  if (!domain) return true; // optional field
  if (domain.length > 120 || domain === 'localhost' || domain.endsWith('.localhost')) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(domain)) return false; // reject bare IPv4
  if (isPlatformDefaultHost(domain)) return false; // prevent hijacking shared hostnames
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain);
}

export function domainToDocId(domain: string): string {
  return normalizeCustomDomain(domain).replace(/\./g, '__');
}

export function isPlatformDefaultHost(hostname: string | undefined): boolean {
  const host = (hostname ?? '').trim().toLowerCase().replace(/:\d+$/, '');
  if (!host) return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  if (
    host === 'sakuratopup.onrender.com' ||
    host.endsWith('.onrender.com') ||
    host.endsWith('.run.app') ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com') ||
    host.endsWith('.aistudio.google.com')
  ) {
    return true;
  }
  return false;
}

export function getCandidateLookupDomains(hostname: string | undefined): string[] {
  const host = normalizeCustomDomain(hostname);
  if (!host || isPlatformDefaultHost(host)) return [];
  const out = [host];
  if (host.startsWith('www.') && host.length > 4) {
    out.push(host.slice(4));
  }
  return out;
}

export function createDraftTenantStore(templateId: StoreTemplateId): TenantStoreConfig {
  const tpl = getStoreTemplate(templateId);
  return {
    id: '',
    slug: '',
    customDomain: '',
    name: '',
    tagline: '',
    ownerEmail: '',
    templateId: tpl.id,
    wordmarkAnim: tpl.defaultWordmarkAnim,
    accentColor: tpl.accentColor,
    secondaryColor: tpl.secondaryColor,
    logoUrl: '',
    backgroundImageUrl: '',
    backgroundOverlayOpacity: tpl.id === 'royal_arena' ? 0.55 : 0.25,
    telegramUrl: '',
    telegramHandle: '',
    showAnnouncements: tpl.defaultShowAnnouncements,
    showTgMarket: tpl.defaultShowTgMarket,
    showReviews: tpl.defaultShowReviews,
    showSnow: tpl.defaultShowSnow,
    status: 'active',
  };
}

export function createPreviewTenantStore(
  templateId: StoreTemplateId,
  wordmarkAnimOverride?: WordmarkAnimationId,
): TenantStoreConfig {
  const tpl = getStoreTemplate(templateId);
  return {
    id: `preview-${tpl.id}`,
    slug: `preview-${tpl.id}`,
    customDomain: '',
    name: tpl.sampleName,
    tagline: tpl.descKm,
    ownerEmail: '',
    templateId: tpl.id,
    wordmarkAnim: wordmarkAnimOverride ?? tpl.defaultWordmarkAnim,
    accentColor: tpl.accentColor,
    secondaryColor: tpl.secondaryColor,
    logoUrl: '',
    backgroundImageUrl: '',
    backgroundOverlayOpacity: tpl.id === 'royal_arena' ? 0.45 : 0.2,
    telegramUrl: '',
    telegramHandle: '',
    showAnnouncements: tpl.defaultShowAnnouncements,
    showTgMarket: tpl.defaultShowTgMarket,
    showReviews: tpl.defaultShowReviews,
    showSnow: tpl.defaultShowSnow,
    status: 'active',
  };
}

export function getStoreShareUrl(slug: string, origin?: string, customDomain?: string): string {
  const cleanDomain = normalizeCustomDomain(customDomain);
  if (cleanDomain && isValidCustomDomain(cleanDomain)) {
    return `https://${cleanDomain}`;
  }
  const base =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://sakuratopup.onrender.com');
  return `${base.replace(/\/+$/, '')}/?store=${encodeURIComponent(slug)}`;
}

/**
 * Compresses an uploaded image file cleanly in the browser to WebP/JPEG data URL
 * so logos and full-page backgrounds stay crisp while fitting well under Firestore doc limits.
 */
export async function compressImageFileForStore(
  file: File,
  opts: { maxWidth: number; maxHeight: number; quality?: number; maxChars?: number },
): Promise<string> {
  const quality = opts.quality ?? 0.8;
  const maxChars = opts.maxChars ?? 280000;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image'));
    el.src = dataUrl;
  });

  const ratio = Math.min(1, opts.maxWidth / img.width, opts.maxHeight / img.height);
  let width = Math.max(1, Math.round(img.width * ratio));
  let height = Math.max(1, Math.round(img.height * ratio));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl.slice(0, maxChars);

  const isPng = file.type === 'image/png' && opts.maxWidth <= 512;
  const attempts: Array<{ scale: number; q: number; mime: string }> = isPng
    ? [
        { scale: 1, q: 0.92, mime: 'image/png' },
        { scale: 0.75, q: 0.88, mime: 'image/webp' },
        { scale: 0.6, q: 0.8, mime: 'image/webp' },
      ]
    : [
        { scale: 1, q: quality, mime: 'image/webp' },
        { scale: 0.85, q: 0.72, mime: 'image/webp' },
        { scale: 0.7, q: 0.62, mime: 'image/jpeg' },
        { scale: 0.55, q: 0.55, mime: 'image/jpeg' },
      ];

  for (const step of attempts) {
    canvas.width = Math.max(1, Math.round(width * step.scale));
    canvas.height = Math.max(1, Math.round(height * step.scale));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const encoded = canvas.toDataURL(step.mime, step.q);
    if (encoded.length <= maxChars) return encoded;
  }

  throw new Error('Image is still too large after compression. Please pick a smaller image.');
}
