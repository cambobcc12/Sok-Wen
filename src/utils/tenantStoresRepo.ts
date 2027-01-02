import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  domainToDocId,
  getCandidateLookupDomains,
  getStoreTemplate,
  isValidCustomDomain,
  isValidOwnerEmail,
  isValidStoreSlug,
  normalizeCustomDomain,
  sanitizeHexColor,
  sanitizeStoreImageUrl,
  sanitizeTelegramUrl,
  type TenantStoreConfig,
} from './tenantStores';

const COLLECTION_NAME = 'tenantStores';
const DOMAIN_COLLECTION = 'tenantDomains';

function mapDocToTenantStore(id: string, data: Record<string, unknown>): TenantStoreConfig {
  const tpl = getStoreTemplate(typeof data.templateId === 'string' ? data.templateId : 'sakura_cute');
  const createdRaw = data.createdAt as { toMillis?: () => number } | undefined;
  const updatedRaw = data.updatedAt as { toMillis?: () => number } | undefined;
  return {
    id,
    slug: typeof data.slug === 'string' ? data.slug : id,
    customDomain: typeof data.customDomain === 'string' ? normalizeCustomDomain(data.customDomain) : '',
    name: typeof data.name === 'string' ? data.name : '',
    tagline: typeof data.tagline === 'string' ? data.tagline : '',
    ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail : '',
    templateId: tpl.id,
    wordmarkAnim:
      data.wordmarkAnim === 'white_shimmer' ||
      data.wordmarkAnim === 'beam_flash' ||
      data.wordmarkAnim === 'neon_pulse' ||
      data.wordmarkAnim === 'none'
        ? data.wordmarkAnim
        : tpl.defaultWordmarkAnim,
    accentColor: sanitizeHexColor(typeof data.accentColor === 'string' ? data.accentColor : '', tpl.accentColor),
    secondaryColor: sanitizeHexColor(
      typeof data.secondaryColor === 'string' ? data.secondaryColor : '',
      tpl.secondaryColor,
    ),
    logoUrl: sanitizeStoreImageUrl(typeof data.logoUrl === 'string' ? data.logoUrl : ''),
    backgroundImageUrl: sanitizeStoreImageUrl(
      typeof data.backgroundImageUrl === 'string' ? data.backgroundImageUrl : '',
    ),
    backgroundOverlayOpacity:
      typeof data.backgroundOverlayOpacity === 'number' && Number.isFinite(data.backgroundOverlayOpacity)
        ? Math.min(0.85, Math.max(0, data.backgroundOverlayOpacity))
        : 0.35,
    telegramUrl: sanitizeTelegramUrl(typeof data.telegramUrl === 'string' ? data.telegramUrl : ''),
    telegramHandle: typeof data.telegramHandle === 'string' ? data.telegramHandle.slice(0, 64) : '',
    showAnnouncements:
      typeof data.showAnnouncements === 'boolean' ? data.showAnnouncements : tpl.defaultShowAnnouncements,
    showTgMarket: typeof data.showTgMarket === 'boolean' ? data.showTgMarket : tpl.defaultShowTgMarket,
    showReviews: typeof data.showReviews === 'boolean' ? data.showReviews : tpl.defaultShowReviews,
    showSnow: typeof data.showSnow === 'boolean' ? data.showSnow : tpl.defaultShowSnow,
    status: data.status === 'paused' ? 'paused' : 'active',
    createdAtMs: typeof createdRaw?.toMillis === 'function' ? createdRaw.toMillis() : undefined,
    updatedAtMs: typeof updatedRaw?.toMillis === 'function' ? updatedRaw.toMillis() : undefined,
  };
}

export function subscribeAllTenantStores(
  onUpdate: (stores: TenantStoreConfig[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db, COLLECTION_NAME),
    (snap) => {
      const items = snap.docs
        .map((d) => mapDocToTenantStore(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      onUpdate(items);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export function subscribeTenantStoreBySlug(
  slug: string,
  onUpdate: (store: TenantStoreConfig | null) => void,
): Unsubscribe {
  const clean = slug.trim().toLowerCase();
  if (!isValidStoreSlug(clean)) {
    onUpdate(null);
    return () => undefined;
  }
  return onSnapshot(
    doc(db, COLLECTION_NAME, clean),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(mapDocToTenantStore(snap.id, snap.data() as Record<string, unknown>));
    },
    () => {
      onUpdate(null);
    },
  );
}

export async function fetchTenantStoreBySlug(slug: string): Promise<TenantStoreConfig | null> {
  const clean = slug.trim().toLowerCase();
  if (!isValidStoreSlug(clean)) return null;
  const snap = await getDoc(doc(db, COLLECTION_NAME, clean));
  if (!snap.exists()) return null;
  return mapDocToTenantStore(snap.id, snap.data() as Record<string, unknown>);
}

export async function resolveStoreSlugByHostname(hostname: string): Promise<string> {
  const candidates = getCandidateLookupDomains(hostname);
  for (const domain of candidates) {
    const docId = domainToDocId(domain);
    if (!docId) continue;
    try {
      const snap = await getDoc(doc(db, DOMAIN_COLLECTION, docId));
      if (snap.exists()) {
        const data = snap.data() as { slug?: unknown };
        if (typeof data.slug === 'string' && isValidStoreSlug(data.slug)) {
          return data.slug;
        }
      }
    } catch {
      // Fall through to next candidate domain safely
    }
  }
  return '';
}

export async function saveTenantStoreAsAdmin(
  store: TenantStoreConfig,
  isCreate: boolean,
  previousCustomDomain?: string,
): Promise<void> {
  const cleanSlug = store.slug.trim().toLowerCase();
  if (!isValidStoreSlug(cleanSlug)) {
    throw new Error('Invalid store link slug. Use 3–40 lowercase letters, numbers, or hyphens.');
  }
  const cleanOwner = store.ownerEmail.trim().toLowerCase();
  if (!isValidOwnerEmail(cleanOwner)) {
    throw new Error('Please enter a valid owner Gmail address.');
  }
  const cleanDomain = normalizeCustomDomain(store.customDomain);
  if (!isValidCustomDomain(cleanDomain)) {
    throw new Error('Invalid custom domain. Example: linstore.com or shop.client.kh');
  }
  const prevDomain = normalizeCustomDomain(previousCustomDomain);

  // Prevent reassigning a domain that already belongs to a different store
  if (cleanDomain) {
    const domRef = doc(db, DOMAIN_COLLECTION, domainToDocId(cleanDomain));
    const existingDom = await getDoc(domRef);
    if (existingDom.exists()) {
      const data = existingDom.data() as { slug?: unknown };
      if (typeof data.slug === 'string' && data.slug !== cleanSlug) {
        throw new Error(`Domain "${cleanDomain}" is already connected to another store (${data.slug}).`);
      }
    }
  }

  const tpl = getStoreTemplate(store.templateId);
  const payload = {
    id: cleanSlug,
    slug: cleanSlug,
    customDomain: cleanDomain,
    name: store.name.trim().slice(0, 80),
    tagline: store.tagline.trim().slice(0, 140),
    ownerEmail: cleanOwner,
    templateId: tpl.id,
    wordmarkAnim: store.wordmarkAnim,
    accentColor: sanitizeHexColor(store.accentColor, tpl.accentColor),
    secondaryColor: sanitizeHexColor(store.secondaryColor, tpl.secondaryColor),
    logoUrl: sanitizeStoreImageUrl(store.logoUrl),
    backgroundImageUrl: sanitizeStoreImageUrl(store.backgroundImageUrl),
    backgroundOverlayOpacity: Math.min(0.85, Math.max(0, Number(store.backgroundOverlayOpacity) || 0)),
    telegramUrl: sanitizeTelegramUrl(store.telegramUrl),
    telegramHandle: store.telegramHandle.trim().slice(0, 64),
    showAnnouncements: Boolean(store.showAnnouncements),
    showTgMarket: Boolean(store.showTgMarket),
    showReviews: Boolean(store.showReviews),
    showSnow: Boolean(store.showSnow),
    status: store.status === 'paused' ? 'paused' : 'active',
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  const storeRef = doc(db, COLLECTION_NAME, cleanSlug);
  if (isCreate) {
    batch.set(storeRef, { ...payload, createdAt: serverTimestamp() });
  } else {
    batch.update(storeRef, payload);
  }

  if (prevDomain && prevDomain !== cleanDomain) {
    batch.delete(doc(db, DOMAIN_COLLECTION, domainToDocId(prevDomain)));
  }
  if (cleanDomain) {
    const domId = domainToDocId(cleanDomain);
    batch.set(doc(db, DOMAIN_COLLECTION, domId), {
      id: domId,
      domain: cleanDomain,
      slug: cleanSlug,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

export async function updateTenantStoreAsOwner(
  storeSlug: string,
  patch: Pick<
    TenantStoreConfig,
    | 'name'
    | 'tagline'
    | 'templateId'
    | 'wordmarkAnim'
    | 'accentColor'
    | 'secondaryColor'
    | 'logoUrl'
    | 'backgroundImageUrl'
    | 'backgroundOverlayOpacity'
    | 'telegramUrl'
    | 'telegramHandle'
    | 'showAnnouncements'
    | 'showTgMarket'
    | 'showReviews'
    | 'showSnow'
  >,
): Promise<void> {
  const cleanSlug = storeSlug.trim().toLowerCase();
  if (!isValidStoreSlug(cleanSlug)) throw new Error('Invalid store ID');
  const tpl = getStoreTemplate(patch.templateId);
  await updateDoc(doc(db, COLLECTION_NAME, cleanSlug), {
    name: patch.name.trim().slice(0, 80),
    tagline: patch.tagline.trim().slice(0, 140),
    templateId: tpl.id,
    wordmarkAnim: patch.wordmarkAnim,
    accentColor: sanitizeHexColor(patch.accentColor, tpl.accentColor),
    secondaryColor: sanitizeHexColor(patch.secondaryColor, tpl.secondaryColor),
    logoUrl: sanitizeStoreImageUrl(patch.logoUrl),
    backgroundImageUrl: sanitizeStoreImageUrl(patch.backgroundImageUrl),
    backgroundOverlayOpacity: Math.min(0.85, Math.max(0, Number(patch.backgroundOverlayOpacity) || 0)),
    telegramUrl: sanitizeTelegramUrl(patch.telegramUrl),
    telegramHandle: patch.telegramHandle.trim().slice(0, 64),
    showAnnouncements: Boolean(patch.showAnnouncements),
    showTgMarket: Boolean(patch.showTgMarket),
    showReviews: Boolean(patch.showReviews),
    showSnow: Boolean(patch.showSnow),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteTenantStoreAsAdmin(storeSlug: string, customDomain?: string): Promise<void> {
  const cleanSlug = storeSlug.trim().toLowerCase();
  if (!isValidStoreSlug(cleanSlug)) throw new Error('Invalid store ID');
  const batch = writeBatch(db);
  batch.delete(doc(db, COLLECTION_NAME, cleanSlug));
  const cleanDomain = normalizeCustomDomain(customDomain);
  if (cleanDomain) {
    batch.delete(doc(db, DOMAIN_COLLECTION, domainToDocId(cleanDomain)));
  }
  await batch.commit();
}
