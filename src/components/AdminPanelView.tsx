import React, { useCallback, useEffect, useState } from 'react';
import { BUNDLED_IMAGES, resolveAssetUrl } from '../utils/assetUrls';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Gift,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  Megaphone,
  Package,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type { Translations } from '../lib/i18n';
import {
  DEFAULT_BANK_LOGOS,
  DEFAULT_PROMO_CODES,
  formatUsd,
  getIceBorderTier,
  isRobloxProduct,
  type BillingMode,
  type OrderRecord,
  type OrderStatus,
  type ProductCategory,
  type ProductItem,
  type PromoBanner,
  type PromoCodeRule,
  type SiteConfig,
  type StockStatus,
  type TopUpPackage,
} from '../utils/storeLogic';
import { PaymentLogo, TelegramLogoSvg } from './BrandLogo';
import { DeliveryStatusTrack } from './DeliveryStatusTrack';
import { AdminTelegramGiftsTab } from './AdminTelegramGiftsTab';
import { AdminBankLogosSection } from './AdminBankLogosSection';
import { AdminAnalyticsCard } from './AdminAnalyticsCard';
import { AdminEngagementTool } from './AdminEngagementTool';
import { AdminMembersTab } from './AdminMembersTab';
import { AdminSystemBroadcastCard } from './AdminSystemBroadcastCard';
import { isVipCardKind, resolvePackageKind } from '../utils/platformAnalytics';
import { PackageArtIcon } from './PackageBadgeIcons';
import { processPackageIconUpload } from '../utils/imageBgRemove';


interface AdminPanelViewProps {
  products: ProductItem[];
  siteConfig: SiteConfig;
  orders: OrderRecord[];
  adminEmail: string;
  adminWalletBalanceUsd?: number;
  saving?: boolean;
  t: Translations;
  onBack: () => void;
  onSaveProduct: (product: ProductItem, isNew: boolean) => Promise<boolean>;
  onToggleLockProduct: (product: ProductItem) => Promise<void>;
  onDeleteProduct: (product: ProductItem) => Promise<void>;
  onSaveSiteConfig: (next: SiteConfig) => Promise<boolean>;
  onResetDefaults: () => Promise<void>;
  onOpenAnnouncements?: () => void;
  onOpenStoreHub?: () => void;
  onAdminSetOwnWallet?: (amountUsd: number, mode: 'add' | 'set') => Promise<number>;
  onToast?: (message: string) => void;
}

interface TelegramStatusInfo {
  hasToken: boolean;
  hasChatId: boolean;
  recipientCount?: number;
  configured: boolean;
  webhookUrl: string;
  pollingActive: boolean;
  trackedOrders: number;
  appUrlConfigured: boolean;
}

interface ServerTrackedOrder {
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
  status: OrderStatus;
  createdAtIso: string;
}

interface KhqrUsageInfo {
  plan?: string;
  limit?: number;
  used?: number;
  remaining?: number;
  free_link?: { limit: number; used: number; remaining: number; period_end?: string };
}

interface KhqrRecentPayment {
  referenceId: string;
  paymentId: string;
  expectedAmount: string;
  expectedCurrency: string;
  status: string;
  livemode: boolean;
  late?: boolean;
  monitoringGap?: boolean;
  createdAtIso: string;
}

interface KhqrManualReview {
  id: string;
  eventId: string;
  paymentId: string;
  referenceId: string;
  reason: string;
  detail: string;
  createdAtIso: string;
}

interface KhqrStatusInfo {
  configured: boolean;
  webhookSecretConfigured: boolean;
  mode: 'live' | 'test' | 'unconfigured';
  expectedLivemode: boolean;
  webhookUrl: string;
  usage: KhqrUsageInfo | null;
  usageError: string | null;
  recentPayments: KhqrRecentPayment[];
  manualReviews: KhqrManualReview[];
}

type AdminTab = 'products' | 'tg_gifts' | 'site' | 'promos' | 'orders' | 'members' | 'news_boost' | 'integrations';

interface CompressImageOptions {
  maxWidth: number;
  quality?: number;
  maxBytes: number;
}

/**
 * Optimize an uploaded image to a sharp HD WebP (or original bytes when already compact),
 * keeping high-quality canvas smoothing and fitting safely within Firestore size caps.
 */
function compressImageFile(file: File, options: CompressImageOptions): Promise<string> {
  const { maxWidth, quality = 0.9, maxBytes } = options;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const originalDataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const safeOriginalType =
          file.type === 'image/webp' || file.type === 'image/png' || file.type === 'image/jpeg';
        if (safeOriginalType && img.width <= maxWidth && originalDataUrl.length <= maxBytes) {
          resolve(originalDataUrl);
          return;
        }

        const scaleBase = img.width > maxWidth ? maxWidth / img.width : 1;
        const testCanvas = document.createElement('canvas');
        const supportsWebp = testCanvas.toDataURL('image/webp').startsWith('data:image/webp');
        const outputMime = supportsWebp ? 'image/webp' : 'image/jpeg';

        const renderAt = (targetW: number, q: number): string => {
          const ratio = targetW / Math.max(1, img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(targetW));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          const ctx = canvas.getContext('2d');
          if (!ctx) return originalDataUrl;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          if (outputMime === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL(outputMime, q);
        };

        const qualitySteps = Array.from(
          new Set([quality, 0.86, 0.82, 0.78, 0.72, 0.65].filter((q) => q <= quality)),
        );
        let targetWidth = Math.max(1, Math.round(img.width * scaleBase));
        let best = originalDataUrl;

        for (let pass = 0; pass < 4; pass += 1) {
          for (const q of qualitySteps) {
            const candidate = renderAt(targetWidth, q);
            best = candidate;
            if (candidate.length <= maxBytes) {
              resolve(candidate);
              return;
            }
          }
          targetWidth = Math.max(360, Math.round(targetWidth * 0.85));
        }

        resolve(best);
      };
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = originalDataUrl;
    };
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

function createEmptyProduct(): ProductItem {
  const id = `item-${Date.now()}`;
  return {
    id,
    slug: id,
    title: '',
    subtitle: '',
    publisher: '',
    category: 'games',
    stockStatus: 'in_stock',
    locked: false,
    deleted: false,
    deliveryNote: 'ចូលភ្លាម 1–3 នាទី',
    needsServerId: false,
    playerIdLabel: 'Player ID',
    playerIdPlaceholder: '123456789',
    currencyUnit: 'Diamonds',
    billingMode: 'standard',
    discountPercent: 0,
    artworkVariant: 'moba',
    packages: [{ id: `pkg-${Date.now()}`, label: 'Standard Pack', priceUsd: 1.99, popular: true }],
  };
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  products,
  siteConfig,
  orders,
  adminEmail,
  adminWalletBalanceUsd = 0,
  saving = false,
  t,
  onBack,
  onSaveProduct,
  onToggleLockProduct,
  onDeleteProduct,
  onSaveSiteConfig,
  onResetDefaults,
  onOpenAnnouncements,
  onOpenStoreHub,
  onAdminSetOwnWallet,
  onToast,
}) => {
  const isKm = t.nav.home === 'ទំព័រដើម';
  const [tab, setTab] = useState<AdminTab>('products');
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [draftSite, setDraftSite] = useState<SiteConfig>(siteConfig);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Telegram Bot + KHQRPay + Live Orders state
  const [tgStatus, setTgStatus] = useState<TelegramStatusInfo | null>(null);
  const [tgMessage, setTgMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [tgBusy, setTgBusy] = useState(false);
  const [khqrStatus, setKhqrStatus] = useState<KhqrStatusInfo | null>(null);
  const [khqrMessage, setKhqrMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [khqrBusy, setKhqrBusy] = useState(false);
  const [serverOrders, setServerOrders] = useState<ServerTrackedOrder[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Promo code creator state
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoPercentInput, setPromoPercentInput] = useState('10');
  const [promoMinUsdInput, setPromoMinUsdInput] = useState('1');
  const [promoLabelInput, setPromoLabelInput] = useState('');
  const [promoMessage, setPromoMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDraftSite(siteConfig);
  }, [siteConfig]);

  const activePromoList: PromoCodeRule[] = Array.isArray(draftSite.promoCodes)
    ? draftSite.promoCodes
    : DEFAULT_PROMO_CODES;

  const handleAddPromoCode = async (event: React.FormEvent) => {
    event.preventDefault();
    setPromoMessage(null);
    const code = promoCodeInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
    const pct = Math.max(1, Math.min(90, Math.round(Number(promoPercentInput) || 0)));
    const minUsd = Math.max(0, Math.min(10000, Number(promoMinUsdInput) || 0));

    if (code.length < 2) {
      setPromoMessage({
        ok: false,
        text: isKm
          ? 'សូមបញ្ចូលកូដយ៉ាងតិច 2 តួអក្សរ (ឧ. VIP15, KHMER20)។'
          : 'Enter at least 2 alphanumeric characters (e.g. VIP15).',
      });
      return;
    }
    if (activePromoList.length >= 30 && !activePromoList.some((p) => p.code === code)) {
      setPromoMessage({
        ok: false,
        text: isKm ? 'អាចបង្កើតគូប៉ុងបានអតិបរមា 30 កូដ។' : 'Maximum 30 promo codes allowed.',
      });
      return;
    }

    const nextRule: PromoCodeRule = {
      code,
      discountPercent: pct,
      minUsd,
      label: promoLabelInput.trim() || (isKm ? `បញ្ចុះតម្លៃ ${pct}%` : `${pct}% off`),
      active: true,
    };

    const existingIdx = activePromoList.findIndex((p) => p.code === code);
    const nextList =
      existingIdx >= 0
        ? activePromoList.map((p, i) => (i === existingIdx ? nextRule : p))
        : [nextRule, ...activePromoList];

    const nextSite: SiteConfig = { ...draftSite, promoCodes: nextList };
    setDraftSite(nextSite);
    const ok = await onSaveSiteConfig(nextSite);
    if (ok) {
      setPromoCodeInput('');
      setPromoLabelInput('');
      setPromoMessage({
        ok: true,
        text: isKm
          ? `បានបង្កើត និងរក្សាទុកគូប៉ុង ${code} (-${pct}%) រួចរាល់!`
          : `Saved promo code ${code} (-${pct}%).`,
      });
    }
  };

  const handleTogglePromoCode = async (code: string) => {
    const nextList = activePromoList.map((p) =>
      p.code === code ? { ...p, active: !p.active } : p,
    );
    const nextSite: SiteConfig = { ...draftSite, promoCodes: nextList };
    setDraftSite(nextSite);
    await onSaveSiteConfig(nextSite);
  };

  const handleDeletePromoCode = async (code: string) => {
    const nextList = activePromoList.filter((p) => p.code !== code);
    const nextSite: SiteConfig = { ...draftSite, promoCodes: nextList };
    setDraftSite(nextSite);
    await onSaveSiteConfig(nextSite);
  };

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = await auth.currentUser?.getIdToken();
    return token
      ? {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        }
      : { 'Content-Type': 'application/json' };
  }, []);

  const loadAdminOrdersAndBot = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      const [statusRes, ordersRes] = await Promise.all([
        fetch('/api/admin/telegram-status', { headers }),
        fetch('/api/admin/orders', { headers }),
      ]);
      if (statusRes.ok) {
        const sData = (await statusRes.json()) as { ok?: boolean } & TelegramStatusInfo;
        if (sData.ok) {
          setTgStatus({
            hasToken: Boolean(sData.hasToken),
            hasChatId: Boolean(sData.hasChatId),
            configured: Boolean(sData.configured),
            webhookUrl: sData.webhookUrl ?? '',
            pollingActive: Boolean(sData.pollingActive),
            trackedOrders: Number(sData.trackedOrders ?? 0),
            appUrlConfigured: Boolean(sData.appUrlConfigured),
          });
        }
      }
      if (ordersRes.ok) {
        const oData = (await ordersRes.json()) as { ok?: boolean; orders?: ServerTrackedOrder[] };
        if (oData.ok && Array.isArray(oData.orders)) {
          setServerOrders(oData.orders);
        }
      }
    } catch {
      // ignore transient error
    }
  }, [getAuthHeaders]);

  const loadKhqrStatus = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/khqrpay-status', { headers });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean } & KhqrStatusInfo;
        if (data.ok) {
          setKhqrStatus({
            configured: Boolean(data.configured),
            webhookSecretConfigured: Boolean(data.webhookSecretConfigured),
            mode: data.mode,
            expectedLivemode: Boolean(data.expectedLivemode),
            webhookUrl: data.webhookUrl ?? '/api/webhooks/khqrpay',
            usage: data.usage ?? null,
            usageError: data.usageError ?? null,
            recentPayments: Array.isArray(data.recentPayments) ? data.recentPayments : [],
            manualReviews: Array.isArray(data.manualReviews) ? data.manualReviews : [],
          });
        }
      }
    } catch {
      // ignore transient error
    }
  }, [getAuthHeaders]);

  const handleSimulateKhqr = async (
    paymentId: string,
    status: 'scanned' | 'paid' | 'expired' | 'failed',
  ) => {
    setKhqrBusy(true);
    setKhqrMessage(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/khqrpay-simulate', {
        method: 'POST',
        headers,
        body: JSON.stringify({ paymentId, status }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (data.ok) {
        setKhqrMessage({
          ok: true,
          text: isKm
            ? `បានសាកល្បងប្តូរ ${paymentId} → ${status} រួចរាល់!`
            : `Simulated ${paymentId} → ${status}.`,
        });
        await loadKhqrStatus();
      } else {
        setKhqrMessage({ ok: false, text: data.error ?? 'Simulate failed' });
      }
    } catch {
      setKhqrMessage({ ok: false, text: 'Could not reach server.' });
    } finally {
      setKhqrBusy(false);
    }
  };

  useEffect(() => {
    if (tab !== 'orders' && tab !== 'integrations') return;
    void loadAdminOrdersAndBot();
    if (tab === 'integrations') {
      void loadKhqrStatus();
    }
    const timer = window.setInterval(() => {
      void loadAdminOrdersAndBot();
      if (tab === 'integrations') void loadKhqrStatus();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [tab, loadAdminOrdersAndBot, loadKhqrStatus]);

  const handleTestTelegramBot = async () => {
    setTgBusy(true);
    setTgMessage(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/telegram-test', { method: 'POST', headers });
      const data = (await res.json()) as {
        ok?: boolean;
        sent?: number;
        failed?: number;
        total?: number;
        results?: Array<{ index: number; ok: boolean; error?: string }>;
        error?: string;
      };
      const failedItems = Array.isArray(data.results)
        ? data.results.filter((r) => !r.ok)
        : [];
      const failedSummary =
        failedItems.length > 0
          ? failedItems
              .map((r) => `#${r.index}: ${r.error || 'failed'}`)
              .join(' | ')
          : '';
      if (data.ok) {
        const sentLabel =
          typeof data.sent === 'number' && typeof data.total === 'number'
            ? ` (${data.sent}/${data.total})`
            : '';
        const partialHint =
          failedItems.length > 0
            ? isKm
              ? ` — មិនបានផ្ញើ ${failedSummary} (សូមឱ្យម្ចាស់ Bot នោះចុច START លើ Bot និងពិនិត្យ TELEGRAM_ADMIN_CHAT_ID លើ Render)`
              : ` — Failed: ${failedSummary} (Ask that admin to press START on the bot & verify TELEGRAM_ADMIN_CHAT_ID on Render)`
            : '';
        setTgMessage({
          ok: failedItems.length === 0,
          text: isKm
            ? `បានផ្ញើសារសាកល្បងទៅ Telegram ជោគជ័យ${sentLabel}! សូមពិនិត្យ Admin / Group របស់អ្នក។${partialHint}`
            : `Test message sent${sentLabel}! Check your Telegram admin chats & group.${partialHint}`,
        });
      } else {
        setTgMessage({
          ok: false,
          text: failedSummary
            ? `${data.error ?? 'Failed to send test message.'} (${failedSummary})`
            : (data.error ?? 'Failed to send test message.'),
        });
      }
    } catch {
      setTgMessage({ ok: false, text: 'Could not reach server.' });
    } finally {
      setTgBusy(false);
    }
  };

  const handleRegisterWebhook = async () => {
    setTgBusy(true);
    setTgMessage(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/admin/telegram-set-webhook', { method: 'POST', headers });
      const data = (await res.json()) as { ok?: boolean; webhookUrl?: string; error?: string };
      if (data.ok) {
        setTgMessage({
          ok: true,
          text: isKm
            ? `បានភ្ជាប់ Webhook ជោគជ័យ៖ ${data.webhookUrl}`
            : `Webhook registered: ${data.webhookUrl}`,
        });
        await loadAdminOrdersAndBot();
      } else {
        setTgMessage({ ok: false, text: data.error ?? 'Failed to register webhook.' });
      }
    } catch {
      setTgMessage({ ok: false, text: 'Could not reach server.' });
    } finally {
      setTgBusy(false);
    }
  };

  const handleUpdateOrderStatus = async (
    order: {
      id: string;
      productTitle: string;
      packageLabel: string;
      playerId: string;
      telegramUsername?: string;
      quantity: number;
      totalUsd: number;
      paymentMethod: string;
    },
    nextStatus: 'checking' | 'completed',
  ) => {
    setBusyId(order.id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}/status`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          status: nextStatus,
          productTitle: order.productTitle,
          packageLabel: order.packageLabel,
          playerId: order.playerId,
          telegramUsername: order.telegramUsername ?? '@customer',
          quantity: order.quantity,
          totalUsd: order.totalUsd,
          paymentMethod: order.paymentMethod,
        }),
      });
      if (res.ok) {
        await loadAdminOrdersAndBot();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyText = (key: string, text: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(key);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === key ? null : cur));
    }, 1500);
  };

  const visibleProducts = products.filter((p) => !p.deleted);

  // Merge server tracked orders with user's local/Firestore orders so admin sees every order
  const mergedOrders: Array<{
    id: string;
    productTitle: string;
    packageLabel: string;
    playerId: string;
    serverId?: string;
    telegramUsername?: string;
    buyerName?: string;
    quantity: number;
    totalUsd: number;
    paymentMethod: string;
    status: OrderStatus;
    createdAt: string;
  }> = (() => {
    const map = new Map<string, (typeof mergedOrders)[number]>();
    for (const o of serverOrders) {
      map.set(o.id, {
        id: o.id,
        productTitle: o.productTitle,
        packageLabel: o.packageLabel,
        playerId: o.playerId,
        serverId: o.serverId,
        telegramUsername: o.telegramUsername,
        buyerName: o.buyerName,
        quantity: o.quantity,
        totalUsd: o.totalUsd,
        paymentMethod: o.paymentMethod,
        status: o.status,
        createdAt: new Date(o.createdAtIso).toLocaleString(isKm ? 'km-KH' : 'en-US', {
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    }
    for (const o of orders) {
      if (!map.has(o.id)) {
        map.set(o.id, {
          id: o.id,
          productTitle: o.productTitle,
          packageLabel: o.packageLabel,
          playerId: o.playerId,
          serverId: o.serverId,
          telegramUsername: o.telegramUsername,
          buyerName: o.buyerName,
          quantity: o.quantity,
          totalUsd: o.totalUsd,
          paymentMethod: o.paymentMethod,
          status: o.status,
          createdAt: o.createdAt,
        });
      }
    }
    return Array.from(map.values());
  })();

  const handleOpenAdd = () => {
    setIsNew(true);
    setEditing(createEmptyProduct());
  };

  const handleOpenEdit = (item: ProductItem) => {
    setIsNew(false);
    setEditing({
      ...item,
      packages: item.packages.map((p) => ({ ...p })),
    });
  };

  const handleProductImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !editing) return;
    setUploadingId('product');
    try {
      const dataUrl = await compressImageFile(file, {
        maxWidth: 1080,
        quality: 0.9,
        maxBytes: 310000,
      });
      setEditing((prev) => (prev ? { ...prev, imageUrl: dataUrl } : prev));
    } finally {
      setUploadingId(null);
      event.target.value = '';
    }
  };

  const handleBannerImageUpload = async (
    bannerId: string,
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingId(bannerId);
    try {
      const dataUrl = await compressImageFile(file, {
        maxWidth: 1440,
        quality: 0.88,
        maxBytes: 185000,
      });
      setDraftSite((prev) => ({
        ...prev,
        heroBanners: prev.heroBanners.map((b) =>
          b.id === bannerId ? { ...b, imageUrl: dataUrl } : b,
        ),
      }));
    } finally {
      setUploadingId(null);
      event.target.value = '';
    }
  };

  const handleSaveEditingProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing || !editing.title.trim()) return;
    const cleanPackages = editing.packages.filter((p) => p.label.trim().length > 0);
    const finalized: ProductItem = {
      ...editing,
      title: editing.title.trim(),
      subtitle: editing.subtitle.trim() || editing.currencyUnit,
      publisher: editing.publisher.trim() || 'Sakura Store',
      locked: Boolean(editing.locked),
      deleted: false,
      discountPercent: Math.max(0, Math.min(90, Number(editing.discountPercent ?? 0))),
      packages:
        cleanPackages.length > 0
          ? cleanPackages
          : [{ id: `pkg-${Date.now()}`, label: 'Standard Pack', priceUsd: 1.0, popular: true }],
    };

    const ok = await onSaveProduct(finalized, isNew);
    if (ok) {
      setEditing(null);
    }
  };

  const updatePackage = (idx: number, patch: Partial<TopUpPackage>) => {
    setEditing((prev) => {
      if (!prev) return prev;
      const nextPkgs = prev.packages.map((p, i) => (i === idx ? { ...p, ...patch } : p));
      return { ...prev, packages: nextPkgs };
    });
  };

  const addPackageRow = () => {
    setEditing((prev) =>
      prev
        ? {
            ...prev,
            packages: [
              ...prev.packages,
              { id: `pkg-${Date.now()}`, label: '', priceUsd: 1.99, discountPercent: prev.discountPercent ?? 0 },
            ],
          }
        : prev,
    );
  };

  const removePackageRow = (idx: number) => {
    setEditing((prev) =>
      prev
        ? { ...prev, packages: prev.packages.filter((_, i) => i !== idx) }
        : prev,
    );
  };

  const [uploadingPkgIconId, setUploadingPkgIconId] = useState<string | null>(null);
  const [pkgIconError, setPkgIconError] = useState<string | null>(null);

  const handleUploadPackageIcon = async (idx: number, pkgId: string, file: File) => {
    setPkgIconError(null);
    setUploadingPkgIconId(pkgId);
    try {
      const transparentDataUrl = await processPackageIconUpload(file, {
        removeBg: true,
        maxSize: 256,
        tolerance: 40,
      });
      if (transparentDataUrl.length > 115000) {
        setPkgIconError(
          isKm
            ? 'រូបភាពធំពេក សូមជ្រើសរូបតូចជាងនេះបន្តិច។'
            : 'Image is too large even after compression. Please pick a simpler image.',
        );
        return;
      }
      updatePackage(idx, { iconUrl: transparentDataUrl });
    } catch {
      setPkgIconError(
        isKm
          ? 'មិនអាចដំណើរការរូបភាពបានទេ។ សូមសាក PNG ឬ JPG ផ្សេងទៀត។'
          : 'Could not process image. Please try another PNG or JPG.',
      );
    } finally {
      setUploadingPkgIconId(null);
    }
  };

  const updateBanner = (bannerId: string, patch: Partial<PromoBanner>) => {
    setDraftSite((prev) => ({
      ...prev,
      heroBanners: prev.heroBanners.map((b) => (b.id === bannerId ? { ...b, ...patch } : b)),
    }));
  };

  const addBanner = () => {
    const newBanner: PromoBanner = {
      id: `banner-${Date.now()}`,
      kicker: 'ប្រូម៉ូសិនថ្មី',
      headline: 'បញ្ចុះតម្លៃពិសេស',
      description: 'ទូទាត់ងាយស្រួលតាម ABA និង KHQR Bakong។',
      promoCode: 'SAKURA10',
      discountText: '-10%',
      ctaLabel: 'ទិញឥឡូវនេះ',
      targetProductId: visibleProducts[0]?.id ?? 'telegram',
      imageUrl: BUNDLED_IMAGES.heroPromoSakura,
    };
    setDraftSite((prev) => ({ ...prev, heroBanners: [...prev.heroBanners, newBanner] }));
  };

  const removeBanner = (bannerId: string) => {
    setDraftSite((prev) => ({
      ...prev,
      heroBanners: prev.heroBanners.filter((b) => b.id !== bannerId),
    }));
  };

  return (
    <section
      aria-label={t.admin.title}
      data-testid="admin-panel"
      className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8"
    >
      {/* Top row */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="btn-glass-top inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-sm font-semibold text-[#1E3A8A] whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>{t.admin.backToProfile}</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => {
            void onResetDefaults();
          }}
          className="btn-glass-top inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-semibold text-[#9B1C1C] whitespace-nowrap disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span>{t.admin.resetDefaults}</span>
        </button>
      </div>

      {/* Header card */}
      <div className="rounded-[28px] border border-[#E5E7EB] bg-gradient-to-br from-[#EFF6FF] via-[#DBEAFE] to-[#F7C6DA] p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#0052CC] shadow-sm">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0F172A]">{t.admin.title}</h1>
              <p className="text-xs text-[#475569]">
                {t.admin.subtitle} ({adminEmail})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'products', label: t.admin.tabProducts, Icon: Package },
                { id: 'tg_gifts', label: isKm ? `កាដូ Telegram (${(siteConfig.customTelegramGifts ?? []).length})` : `TG Gifts (${(siteConfig.customTelegramGifts ?? []).length})`, Icon: Gift },
                { id: 'promos', label: isKm ? `គូប៉ុងបញ្ចុះ (${activePromoList.length})` : `Promos (${activePromoList.length})`, Icon: Tag },
                { id: 'site', label: t.admin.tabSite, Icon: Settings2 },
                { id: 'orders', label: `${t.admin.tabOrders} (${mergedOrders.length})`, Icon: ShoppingBag },
                { id: 'members', label: isKm ? 'សមាជិក & ស្ថិតិ' : 'Members & Stats', Icon: Users },
                { id: 'news_boost', label: isKm ? 'ព័ត៌មាន & Boost' : 'News & Boost', Icon: Sparkles },
                { id: 'integrations', label: isKm ? 'ភ្ជាប់ KHQR & Bot' : 'Integrations', Icon: KeyRound },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-bold whitespace-nowrap transition-all ${
                  tab === id
                    ? 'btn-hd-primary text-white shadow-[0_8px_20px_-8px_rgba(0, 102, 255,0.65)]'
                    : 'btn-glass-top text-[#1E3A8A] hover:border-[#E59CB9] hover:bg-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
            {onOpenAnnouncements && (
              <button
                type="button"
                onClick={onOpenAnnouncements}
                className="btn-glass-top inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-bold whitespace-nowrap text-[#1E3A8A] transition-all hover:border-[#E59CB9] hover:bg-white"
              >
                <Megaphone className="h-4 w-4 shrink-0 text-[#0052CC]" />
                <span>{isKm ? 'ផ្សព្វផ្សាយ' : 'News'}</span>
              </button>
            )}
            {onOpenStoreHub && (
              <button
                type="button"
                data-testid="admin-open-store-hub-btn"
                onClick={onOpenStoreHub}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl bg-gradient-to-r from-[#0052CC] to-[#7C3AED] px-4 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-95"
              >
                <Store className="h-4 w-4 shrink-0" />
                <span>{isKm ? 'ផ្ទាំងវេបសាយមេ (4)' : 'Store Hub (4)'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Dedicated prominent Master Store Builder & Custom Domain entry (Super Owner only) */}
        {onOpenStoreHub && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/80 bg-white/90 p-4 shadow-sm backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0052CC] to-[#7C3AED] text-white shadow-sm">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <div className="font-display text-sm font-black text-[#0F172A] sm:text-base">
                  {isKm
                    ? 'ផ្ទាំងវេបសាយមេ — បង្កើតហាងឱ្យភ្ញៀវ & ភ្ជាប់ Domain (4 ប្រភេទ)'
                    : 'Master Store Builder & Custom Domains (4 Templates)'}
                </div>
                <p className="text-[11.5px] font-medium text-[#475569]">
                  {isKm
                    ? 'សម្ងាត់ឃើញតែបងម្នាក់ឯង · បង្កើតហាងពណ៌ផ្សេងៗ ដាក់ Gmail ម្ចាស់ហាង និងភ្ជាប់ Domain ផ្ទាល់ខ្លួន'
                    : 'Super Owner only · Create client stores, assign owner Gmail & connect custom domains'}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="admin-store-hub-banner-btn"
              onClick={onOpenStoreHub}
              className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#0052CC] to-[#7C3AED] px-4 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95"
            >
              <Store className="h-4 w-4" />
              <span>{isKm ? 'បើកផ្ទាំងវេបសាយមេ →' : 'Open Store Hub →'}</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: PRODUCTS CRUD + PERSISTENT LOCK/HIDE */}
      {tab === 'products' && (
        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-[#475569]">
              <span className="rounded-xl border border-[#BFDBFE] bg-[#FFF1F6] px-3 py-1 font-semibold text-[#B91C1C]">
                {t.admin.redIceHint}
              </span>
              <span className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-1 font-semibold text-[#334155]">
                {t.admin.whiteIceHint}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 font-semibold text-[#B45309]">
                <Lock className="h-3 w-3" />
                <span>
                  {isKm ? 'ចុចរូបសោ ដើម្បីឡុក/លាក់ទំនិញជាអចិន្ត្រៃយ៍' : 'Tap lock to hide permanently'}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="btn-hd-primary inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>{t.admin.addProduct}</span>
            </button>
          </div>

          {editing && (
            <form
              onSubmit={(e) => {
                void handleSaveEditingProduct(e);
              }}
              className="rounded-[26px] border border-[#E7B5CD] bg-white p-5 shadow-[0_14px_34px_-22px_rgba(15, 23, 42,0.28)] sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  {isNew ? t.admin.addProduct : t.admin.editProduct}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="btn-hd-secondary flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#1E3A8A]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ឈ្មោះទំនិញ' : 'Title'}
                  </label>
                  <input
                    required
                    type="text"
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ឈ្មោះរង / ការពិពណ៌នាខ្លី' : 'Subtitle'}
                  </label>
                  <input
                    type="text"
                    value={editing.subtitle}
                    onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ក្រុមហ៊ុន / អ្នកផលិត' : 'Publisher'}
                  </label>
                  <input
                    type="text"
                    value={editing.publisher}
                    onChange={(e) => setEditing({ ...editing, publisher: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ប្រភេទទំនិញ' : 'Category'}
                  </label>
                  <select
                    value={editing.category}
                    onChange={(e) => {
                      const cat = e.target.value as ProductCategory;
                      setEditing({
                        ...editing,
                        category: cat,
                        artworkVariant:
                          cat === 'pro_apps' ? 'pro_apps' : cat === 'boost' ? 'boost' : editing.artworkVariant,
                        currencyUnit:
                          cat === 'pro_apps' && editing.currencyUnit === 'Diamonds'
                            ? 'Pro Plan'
                            : editing.currencyUnit,
                      });
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    <option value="games">{isKm ? 'ហ្គេម' : 'Games'}</option>
                    <option value="pro_apps">{isKm ? 'កម្មវិធី Pro' : 'Pro Apps'}</option>
                    <option value="boost">{isKm ? 'សេវាប៊ូស' : 'Boost Services'}</option>
                    <option value="giftcards">{isKm ? 'កាតអំណោយ' : 'Gift Cards'}</option>
                    <option value="membership">{isKm ? 'សមាជិក / កាត VIP' : 'Membership'}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ស្ទីលរូបភាព' : 'Artwork Style'}
                  </label>
                  <select
                    value={editing.artworkVariant}
                    onChange={(e) => {
                      const nextVariant = e.target.value as ProductItem['artworkVariant'];
                      if (nextVariant === 'roblox') {
                        const isDefaultLabel =
                          !editing.playerIdLabel.trim() ||
                          editing.playerIdLabel.trim() === 'Player ID';
                        const isDefaultPlaceholder =
                          !editing.playerIdPlaceholder.trim() ||
                          editing.playerIdPlaceholder.trim() === '123456789';
                        setEditing({
                          ...editing,
                          artworkVariant: nextVariant,
                          needsServerId: false,
                          playerIdLabel: isDefaultLabel ? 'Roblox Username' : editing.playerIdLabel,
                          playerIdPlaceholder: isDefaultPlaceholder
                            ? 'ឧ. Builderman'
                            : editing.playerIdPlaceholder,
                        });
                        return;
                      }
                      setEditing({
                        ...editing,
                        artworkVariant: nextVariant,
                      });
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    <option value="moba">{isKm ? 'ហ្គេម MOBA / ប្រយុទ្ធ' : 'MOBA / Arena'}</option>
                    <option value="royale">{isKm ? 'ហ្គេមបាញ់គ្នា (Battle Royale)' : 'Battle Royale'}</option>
                    <option value="rpg">{isKm ? 'ហ្គេមផ្សងព្រេង (RPG)' : 'Fantasy RPG'}</option>
                    <option value="telegram">{isKm ? 'Telegram' : 'Telegram'}</option>
                    <option value="pro_apps">{isKm ? 'កម្មវិធី Pro' : 'Pro Apps'}</option>
                    <option value="boost">{isKm ? 'សេវាប៊ូសបណ្ដាញសង្គម' : 'Social Boost'}</option>
                    <option value="giftcard">{isKm ? 'កាតអំណោយ' : 'Gift Card'}</option>
                    <option value="valorant">{isKm ? 'Battle Pass' : 'Battle Pass'}</option>
                    <option value="steam">{isKm ? 'Riot / Steam' : 'Riot / Steam'}</option>
                    <option value="roblox">{isKm ? 'Roblox' : 'Roblox'}</option>
                    <option value="starlight">{isKm ? 'កាតសមាជិក VIP' : 'Starlight VIP'}</option>
                    <option value="music">{isKm ? 'តន្ត្រី / វីដេអូ' : 'Music / Media'}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ទម្រង់ការទិញ' : 'Billing Mode'}
                  </label>
                  <select
                    value={editing.billingMode ?? 'standard'}
                    onChange={(e) =>
                      setEditing({ ...editing, billingMode: e.target.value as BillingMode })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    <option value="standard">{isKm ? 'ធម្មតា (ដាក់ Game ID)' : 'Standard (Game ID)'}</option>
                    <option value="monthly">{isKm ? 'កម្មវិធី Pro (រើសប្រចាំខែ)' : 'Pro App (Monthly Picker)'}</option>
                    <option value="fixed_yearly">{isKm ? 'កម្មវិធី Pro (១ ឆ្នាំ)' : 'Pro App (Fixed 1-Year)'}</option>
                    <option value="boost_link">{isKm ? 'ប៊ូស (ដាក់ Link / @username / Telegram)' : 'Boost (Link / @username / Telegram Channel)'}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ស្ថានភាពស្តុប' : 'Stock Status'}
                  </label>
                  <select
                    value={editing.stockStatus}
                    onChange={(e) =>
                      setEditing({ ...editing, stockStatus: e.target.value as StockStatus })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    <option value="in_stock">{isKm ? 'មានស្តុប' : 'In Stock'}</option>
                    <option value="out_of_stock">{isKm ? 'អស់ស្តុប' : 'Out of Stock'}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ស្ថានភាពបង្ហាញលើហាង' : 'Store Visibility (Lock)'}
                  </label>
                  <select
                    value={editing.locked ? 'locked' : 'visible'}
                    onChange={(e) =>
                      setEditing({ ...editing, locked: e.target.value === 'locked' })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    <option value="visible">{isKm ? 'បង្ហាញលើហាង (បើក)' : 'Visible in store'}</option>
                    <option value="locked">{isKm ? 'បានឡុក / លាក់ពីហាង' : 'Locked / Hidden'}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm
                      ? `បញ្ចុះតម្លៃ % (ស៊ុម៖ ${getIceBorderTier(editing.discountPercent) === 'red' ? 'ក្រហមពិសេស' : 'សធម្មតា'})`
                      : `Discount % (Border: ${getIceBorderTier(editing.discountPercent) === 'red' ? 'Special' : 'Regular'})`}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={editing.discountPercent ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, discountPercent: Number(e.target.value) })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ខ្នាតឯកតា (ឧ. ពេជ្រ / កញ្ចប់)' : 'Currency Unit'}
                  </label>
                  <input
                    type="text"
                    value={editing.currencyUnit}
                    onChange={(e) => setEditing({ ...editing, currencyUnit: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                  />
                </div>

                {/* Upload image from device */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'រូបភាពទំនិញ' : 'Product Image'}
                  </label>
                  <label className="btn-hd-secondary inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold text-[#1E3A8A]">
                    <ImagePlus className="h-4 w-4 shrink-0" />
                    <span>
                      {uploadingId === 'product'
                        ? isKm ? 'កំពុងបង្រួមរូប...' : 'Compressing...'
                        : t.admin.uploadImage}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        void handleProductImageUpload(e);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex items-end">
                  <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 text-xs font-semibold text-[#334155]">
                    <input
                      type="checkbox"
                      checked={editing.needsServerId}
                      onChange={(e) =>
                        setEditing({ ...editing, needsServerId: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#0052CC]"
                    />
                    <span>{isKm ? 'ត្រូវការ Server / Zone ID' : 'Requires Server / Zone ID'}</span>
                  </label>
                </div>

                {isRobloxProduct(editing) ? (
                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#86EFAC] bg-[#F0FDF4] px-3.5 py-2.5 text-xs text-[#166534]">
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                      <span>
                        {isKm
                          ? 'បើកការផ្ទៀងផ្ទាត់ឈ្មោះ Roblox Username ស្វ័យប្រវត្តិ (Live + រូប Avatar)'
                          : 'Live Roblox Username verification enabled (Display Name + Avatar)'}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#15803D]">
                      {editing.playerIdLabel || 'Roblox Username'}
                    </span>
                  </div>
                ) : (
                  editing.category === 'games' && (
                    <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F3D0E0] bg-[#F8FAFC] px-3.5 py-2 text-[11px] text-[#475569]">
                      <span>
                        {isKm
                          ? 'ប្រសិនបើទំនិញនេះជា Roblox សូមជ្រើសស្ទីលរូបភាព "Roblox" ដើម្បីបើកការផ្ទៀងផ្ទាត់ Username ស្វ័យប្រវត្តិ។'
                          : 'For Roblox items, choose Artwork Style "Roblox" to enable live username verification.'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            artworkVariant: 'roblox',
                            needsServerId: false,
                            playerIdLabel: 'Roblox Username',
                            playerIdPlaceholder: 'ឧ. Builderman',
                          })
                        }
                        className="btn-hd-secondary cursor-pointer rounded-xl px-3 py-1 text-[11px] font-bold text-[#1E3A8A]"
                      >
                        {isKm ? 'បើក Roblox Verify' : 'Enable Roblox Verify'}
                      </button>
                    </div>
                  )
                )}

                {(editing.category === 'pro_apps' ||
                  editing.billingMode === 'monthly' ||
                  editing.billingMode === 'fixed_yearly') && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334155]">
                        {isKm ? 'Gmail / សារណែនាំផ្ញើជូនភ្ញៀវ (សរសេរសេរី)' : 'Delivery Gmail / Note (Free Text)'}
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={editing.demoDeliveryEmail ?? ''}
                        onChange={(e) =>
                          setEditing({ ...editing, demoDeliveryEmail: e.target.value })
                        }
                        placeholder={isKm ? 'ឧ. សូមចុច link ខាងក្រោម ឬ Gmail...' : 'e.g. Click the link below or Gmail...'}
                        className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#334155]">
                        {isKm ? 'Password / លីងចូលប្រើ (សរសេរសេរី)' : 'Delivery Password / Access Link'}
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={editing.demoDeliveryPassword ?? ''}
                        onChange={(e) =>
                          setEditing({ ...editing, demoDeliveryPassword: e.target.value })
                        }
                        placeholder={isKm ? 'ឧ. https://... ឬ ពាក្យសម្ងាត់' : 'e.g. https://... or password'}
                        className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                      />
                    </div>
                  </>
                )}
              </div>

              {editing.imageUrl && (
                <div className="mt-3 flex items-center gap-3">
                  <img
                    src={resolveAssetUrl(editing.imageUrl) ?? editing.imageUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-16 w-24 rounded-xl border border-[#E2E8F0] object-cover"
                  />
                  <span className="text-[11px] text-[#64748B]">{t.admin.imageHint}</span>
                </div>
              )}

              {/* Packages editor */}
              <div className="mt-5 border-t border-[#F4D2E2] pt-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#0F172A]">
                      {isKm ? 'កញ្ចប់តម្លៃ' : 'Packages'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FDA4AF] bg-[#FFF1F2] px-2.5 py-0.5 text-[10px] font-bold text-[#BE123C]">
                      <Sparkles className="h-3 w-3" />
                      {isKm
                        ? `កញ្ចប់ពិសេស: ${editing.packages.filter((p) => p.specialDiscount).length}`
                        : `Special: ${editing.packages.filter((p) => p.specialDiscount).length}`}
                    </span>
                    <span className="rounded-full border border-[#E5CAD7] bg-[#FFF9FB] px-2.5 py-0.5 text-[10px] font-semibold text-[#475569]">
                      {isKm
                        ? `កញ្ចប់ធម្មតា: ${editing.packages.filter((p) => !p.specialDiscount).length}`
                        : `Regular: ${editing.packages.filter((p) => !p.specialDiscount).length}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={addPackageRow}
                    className="btn-hd-secondary inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#1E3A8A]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isKm ? 'បន្ថែមកញ្ចប់' : 'Add Package'}
                  </button>
                </div>
                <p className="mb-2.5 text-[11px] leading-relaxed text-[#64748B]">
                  {isKm
                    ? editing.category === 'pro_apps'
                      ? 'កម្មវិធី Pro ប្រើបញ្ជីជ្រើសរើសទឹកកកស្អាតៗ (ដករូបពេជ្រចេញដោយស្វ័យប្រវត្តិ) — អ្នកអាចបញ្ចូលរូបផ្ទាល់ខ្លួនបើចង់ដាក់។'
                      : 'គូសធីក «កាត VIP» លើកញ្ចប់ណាដែលជាកាតសមាជិក ឬចុច «បញ្ចូលរូប» ដើម្បីដាក់រូបពិតដោយខ្លួនឯង — ប្រព័ន្ធនឹងកាត់ផ្ទៃខាងក្រោយចោលដោយស្វ័យប្រវត្តិ!'
                    : editing.category === 'pro_apps'
                      ? 'Pro Apps use the frosted-ice duration selector with automatic diamond icons disabled — upload a custom icon only if needed.'
                      : 'Check "VIP Card" on any membership/pass pack, or upload your own icon — the background is automatically removed to a crisp transparent cutout!'}
                </p>
                {pkgIconError && (
                  <div className="mb-2 rounded-lg border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-1.5 text-[11px] font-semibold text-[#9B1C1C]">
                    {pkgIconError}
                  </div>
                )}

                <div className="space-y-2.5">
                  {editing.packages.map((pkg, idx) => {
                    const isSpecial = Boolean(pkg.specialDiscount);
                    const pkgKind = resolvePackageKind(pkg, editing.category);
                    const isVipChecked = isVipCardKind(pkgKind);
                    const isUploadingThis = uploadingPkgIconId === pkg.id;
                    return (
                      <div
                        key={pkg.id}
                        className={`space-y-2 rounded-xl border p-2.5 transition-colors ${
                          isSpecial
                            ? 'border-[#FB7185] bg-[#FFF1F2]/75'
                            : isVipChecked
                              ? 'border-[#F59E0B] bg-[#FFFBEB]/75'
                              : 'border-[#F0D6E2] bg-white'
                        }`}
                      >
                        <div className="grid grid-cols-12 items-center gap-2">
                          <input
                            type="text"
                            placeholder={isKm ? 'ឈ្មោះកញ្ចប់' : 'Label'}
                            value={pkg.label}
                            onChange={(e) => updatePackage(idx, { label: e.target.value })}
                            className="col-span-12 min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs sm:col-span-4"
                          />
                          <input
                            type="number"
                            step="0.01"
                            placeholder={isKm ? 'តម្លៃ ($)' : 'Price $'}
                            value={pkg.priceUsd}
                            onChange={(e) =>
                              updatePackage(idx, { priceUsd: Number(e.target.value) })
                            }
                            className="col-span-4 min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs sm:col-span-2"
                          />
                          <input
                            type="number"
                            placeholder={isKm ? 'បញ្ចុះ (%)' : 'Disc %'}
                            value={pkg.discountPercent ?? 0}
                            onChange={(e) =>
                              updatePackage(idx, { discountPercent: Number(e.target.value) })
                            }
                            className="col-span-4 min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs sm:col-span-2"
                          />
                          <button
                            type="button"
                            onClick={() => updatePackage(idx, { specialDiscount: !isSpecial })}
                            title={
                              isKm
                                ? 'ដាក់ចូលប្រអប់កញ្ចប់ពិសេស / ប្រូម៉ូសិន'
                                : 'Place in top Special Discount section'
                            }
                            className={`col-span-3 inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition-all sm:col-span-3 ${
                              isSpecial
                                ? 'bg-gradient-to-r from-[#E11D48] to-[#9F1239] text-white shadow-sm'
                                : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#1E3A8A] hover:border-[#FB7185] hover:bg-[#FFF1F2]'
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {isSpecial
                                ? isKm ? 'កញ្ចប់ពិសេស' : 'Special'
                                : isKm ? 'ធម្មតា' : 'Regular'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removePackageRow(idx)}
                            title={isKm ? 'លុបកញ្ចប់' : 'Delete package'}
                            aria-label={isKm ? 'លុបកញ្ចប់' : 'Delete package'}
                            className="col-span-1 flex min-h-[40px] cursor-pointer items-center justify-center rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] text-[#9B1C1C] transition-colors hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Sub-row: VIP Card checkbox + transparent icon preview + upload with auto background removal */}
                        <div className="flex flex-wrap items-center gap-2 border-t border-black/5 pt-2">
                          <div
                            className="flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E5CAD7] bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:10px_10px] p-1"
                            title={isKm ? 'រូបភាពកញ្ចប់ (គ្មាន Background)' : 'Package icon preview (transparent)'}
                          >
                            {isUploadingThis ? (
                              <Loader2 className="h-4 w-4 animate-spin text-[#0052CC]" />
                            ) : (editing.category === 'pro_apps'
                                ? Boolean(pkg.iconUrl)
                                : isVipChecked || pkgKind === 'diamond' || Boolean(pkg.iconUrl)) ? (
                              <PackageArtIcon
                                kind={editing.category === 'pro_apps' ? 'default' : pkgKind}
                                customIconUrl={pkg.iconUrl}
                                className="max-h-full max-w-full object-contain"
                              />
                            ) : (
                              <span className="text-[9px] font-semibold text-[#94A3B8]">—</span>
                            )}
                          </div>

                          <label
                            className={`inline-flex min-h-[34px] cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                              isVipChecked
                                ? 'border-[#D97706] bg-gradient-to-r from-[#FEF3C7] to-[#FDE68A] text-[#92400E]'
                                : 'border-[#E5CAD7] bg-white text-[#475569] hover:border-[#F59E0B] hover:bg-[#FFFBEB]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isVipChecked}
                              onChange={(e) => updatePackage(idx, { isVipCard: e.target.checked })}
                              className="h-3.5 w-3.5 cursor-pointer accent-[#D97706]"
                            />
                            <Crown className="h-3.5 w-3.5 shrink-0 fill-current text-[#D97706]" />
                            <span>{isKm ? 'កាត VIP' : 'VIP Card'}</span>
                          </label>

                          <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[#D89AB6] bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#1E40AF] transition-colors hover:border-[#0052CC] hover:bg-[#FFF1F7]">
                            {isUploadingThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>
                              {isUploadingThis
                                ? isKm ? 'កំពុងកាត់ផ្ទៃ...' : 'Removing BG...'
                                : isKm ? 'បញ្ចូលរូប (កាត់ផ្ទៃស្វ័យប្រវត្តិ)' : 'Upload Icon (Auto Remove BG)'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              disabled={isUploadingThis}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  void handleUploadPackageIcon(idx, pkg.id, file);
                                }
                                e.target.value = '';
                              }}
                            />
                          </label>

                          {pkg.iconUrl && (
                            <button
                              type="button"
                              onClick={() => updatePackage(idx, { iconUrl: '' })}
                              title={isKm ? 'ដករូបផ្ទាល់ខ្លួន ត្រឡប់ទៅរូបដើម' : 'Clear custom icon'}
                              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-[#F5C2C7] bg-white px-2 text-[10.5px] font-semibold text-[#9B1C1C] hover:bg-[#FFF5F5]"
                            >
                              <X className="h-3 w-3" />
                              <span>{isKm ? 'ប្រើរូបដើម' : 'Reset'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-hd-primary inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-bold text-white disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>{saving ? (isKm ? 'កំពុងរក្សាទុក...' : 'Saving...') : t.admin.saveProduct}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="btn-hd-secondary inline-flex min-h-[42px] cursor-pointer items-center rounded-xl px-4 text-xs font-semibold text-[#1E3A8A]"
                >
                  {t.admin.cancel}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((item) => {
              const tier = getIceBorderTier(item.discountPercent);
              const isLocked = Boolean(item.locked);
              const catLabel = isKm
                ? item.category === 'games'
                  ? 'ហ្គេម'
                  : item.category === 'pro_apps'
                    ? 'កម្មវិធី Pro'
                    : item.category === 'boost'
                      ? 'សេវាប៊ូស'
                      : item.category === 'giftcards'
                        ? 'កាតអំណោយ'
                        : 'សមាជិក'
                : item.category;
              const billingLabel = isKm
                ? item.billingMode === 'monthly'
                  ? 'ប្រចាំខែ'
                  : item.billingMode === 'fixed_yearly'
                    ? '១ ឆ្នាំ'
                    : item.billingMode === 'boost_link'
                      ? 'ប៊ូស'
                      : 'ធម្មតា'
                : (item.billingMode ?? 'standard');
              return (
                <div
                  key={item.id}
                  data-testid={`admin-product-${item.id}`}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 shadow-xs transition-colors ${
                    isLocked
                      ? 'border-2 border-[#F59E0B]/70 bg-[#FFFBEB]/90'
                      : tier === 'red'
                        ? 'border-[#BFDBFE] bg-gradient-to-br from-[#FFF1F6] to-white'
                        : 'border-[#E5E7EB] bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="text-[#64748B]">{catLabel}</span>
                      <span
                        className={
                          item.stockStatus === 'in_stock' ? 'text-[#0E7250]' : 'text-[#9B1C1C]'
                        }
                      >
                        {item.stockStatus === 'in_stock'
                          ? isKm ? 'មានស្តុប' : 'In Stock'
                          : isKm ? 'អស់ស្តុប' : 'Out'}
                      </span>
                      {isLocked && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[#B45309]">
                          <Lock className="h-2.5 w-2.5" />
                          {isKm ? 'បានឡុក' : 'LOCKED'}
                        </span>
                      )}
                      {(item.discountPercent ?? 0) > 0 && (
                        <span className="text-[#D61C4E]">-{item.discountPercent}%</span>
                      )}
                    </div>
                    <div className={`truncate text-sm font-bold ${isLocked ? 'text-[#92400E]' : 'text-[#0F172A]'}`}>
                      {item.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
                      <span>
                        {isKm
                          ? `${item.packages.length} កញ្ចប់ · ${billingLabel}`
                          : `${item.packages.length} pkg · ${billingLabel}`}
                      </span>
                      {item.packages.some((p) => p.specialDiscount) && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-[#FFE4E6] px-1.5 py-0.5 text-[10px] font-bold text-[#BE123C]">
                          <Sparkles className="h-2.5 w-2.5" />
                          {item.packages.filter((p) => p.specialDiscount).length}{' '}
                          {isKm ? 'ពិសេស' : 'special'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      data-testid={`lock-product-${item.id}`}
                      onClick={() => {
                        void onToggleLockProduct(item);
                      }}
                      className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-all ${
                        isLocked
                          ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#B45309] hover:bg-[#FDE68A]'
                          : 'border-[#E2E8F0] bg-white text-[#1E3A8A] hover:border-[#0052CC] hover:bg-[#EFF6FF]'
                      }`}
                      title={isLocked ? (isKm ? 'ដោះសោបង្ហាញវិញ' : 'Unlock & show') : (isKm ? 'ឡុក/លាក់ពីហាង' : 'Lock & hide')}
                      aria-label={isLocked ? (isKm ? `ដោះសោ ${item.title}` : `Unlock ${item.title}`) : (isKm ? `ឡុក ${item.title}` : `Lock ${item.title}`)}
                    >
                      {isLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(item)}
                      className="btn-hd-secondary flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#1E3A8A]"
                      title={isKm ? 'កែប្រែ' : 'Edit'}
                      aria-label={isKm ? `កែប្រែ ${item.title}` : `Edit ${item.title}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        void onDeleteProduct(item);
                      }}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] text-[#9B1C1C] transition-colors hover:bg-[#FEE2E2]"
                      title={isKm ? 'លុប' : 'Delete'}
                      aria-label={isKm ? `លុប ${item.title}` : `Delete ${item.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: HERO BANNERS FILE UPLOAD & FOOTER TEXT */}
      {tab === 'site' && (
        <div className="mt-6 space-y-6">
          <AdminSystemBroadcastCard
            siteConfig={siteConfig}
            isKm={isKm}
            saving={saving}
            onSaveSiteConfig={onSaveSiteConfig}
            onToast={onToast ?? (() => {})}
          />
          <div className="rounded-[26px] border border-[#E5E7EB] bg-white p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                {t.admin.bannersTitle}
              </h2>
              <button
                type="button"
                onClick={addBanner}
                className="btn-hd-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-[#1E3A8A]"
              >
                <Plus className="h-4 w-4" />
                {isKm ? 'បន្ថែមផ្ទាំងថ្មី' : 'Add Banner'}
              </button>
            </div>

            {draftSite.heroBanners.reduce((sum, b) => sum + (b.imageUrl?.length ?? 0), 0) > 820000 && (
              <div className="mb-4 flex items-center gap-2 rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-semibold text-[#92400E]">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
                <span>
                  {isKm
                    ? 'ទំហំរូបភាពបដាសរុបជិតពេញដែនកំណត់រក្សាទុក (1MB)។ បើរក្សាទុកមិនជាប់ សូមលុបបដាចាស់ៗខ្លះ។'
                    : 'Total banner image size is nearing the 1MB save limit. Remove unused banners if saving fails.'}
                </span>
              </div>
            )}

            <div className="space-y-4">
              {draftSite.heroBanners.map((b) => (
                <div
                  key={b.id}
                  className="grid grid-cols-1 gap-4 rounded-2xl border border-[#F3CFE0] bg-[#FFFFFF] p-4 md:grid-cols-12"
                >
                  <div className="space-y-2 md:col-span-4">
                    <img
                      src={resolveAssetUrl(b.imageUrl) ?? b.imageUrl}
                      alt={b.headline}
                      referrerPolicy="no-referrer"
                      className="aspect-[16/9] w-full rounded-xl border border-[#E2E8F0] object-cover"
                    />
                    <label className="btn-hd-secondary inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold text-[#1E3A8A]">
                      <ImagePlus className="h-4 w-4 shrink-0" />
                      <span>
                        {uploadingId === b.id
                          ? isKm ? 'កំពុងបង្រួមរូប...' : 'Compressing...'
                          : t.admin.uploadImage}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          void handleBannerImageUpload(b.id, e);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:col-span-8">
                    <input
                      type="text"
                      value={b.kicker}
                      onChange={(e) => updateBanner(b.id, { kicker: e.target.value })}
                      placeholder={isKm ? 'ចំណងជើងតូចខាងលើ' : 'Kicker'}
                      className="min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs"
                    />
                    <input
                      type="text"
                      value={b.discountText}
                      onChange={(e) => updateBanner(b.id, { discountText: e.target.value })}
                      placeholder="-20%"
                      className="min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs"
                    />
                    <input
                      type="text"
                      value={b.headline}
                      onChange={(e) => updateBanner(b.id, { headline: e.target.value })}
                      placeholder={isKm ? 'ចំណងជើងធំ' : 'Headline'}
                      className="min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs sm:col-span-2"
                    />
                    <textarea
                      rows={2}
                      value={b.description}
                      onChange={(e) => updateBanner(b.id, { description: e.target.value })}
                      placeholder={isKm ? 'ការពិពណ៌នាខ្លី' : 'Description'}
                      className="rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-xs sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={b.promoCode}
                      onChange={(e) => updateBanner(b.id, { promoCode: e.target.value })}
                      placeholder={isKm ? 'កូដគូប៉ុងបញ្ចុះតម្លៃ' : 'Promo Code'}
                      className="min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white px-3 font-mono text-xs"
                    />
                    {draftSite.heroBanners.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeBanner(b.id)}
                        className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#F5C2C7] bg-[#FFF5F5] px-3 text-xs font-bold text-[#9B1C1C] transition-colors hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {isKm ? 'លុប' : 'Delete'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[26px] border border-[#E5E7EB] bg-white p-5 sm:p-6">
            <h2 className="mb-4 font-display text-lg font-bold text-[#0F172A]">
              {t.admin.footerTitle}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'ព័ត៌មានសុវត្ថិភាពខាងក្រោម (ភាសាខ្មែរ)' : 'Footer Safety Description (KM)'}
                </label>
                <textarea
                  rows={3}
                  value={draftSite.footerSafetyKm}
                  onChange={(e) => setDraftSite({ ...draftSite, footerSafetyKm: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E8F0] p-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'ព័ត៌មានសុវត្ថិភាពខាងក្រោម (ភាសាអង់គ្លេស)' : 'Footer Safety Description (EN)'}
                </label>
                <textarea
                  rows={3}
                  value={draftSite.footerSafetyEn}
                  onChange={(e) => setDraftSite({ ...draftSite, footerSafetyEn: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E8F0] p-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'លីងជំនួយ Telegram' : 'Telegram Support URL'}
                </label>
                <input
                  type="url"
                  value={draftSite.telegramUrl}
                  onChange={(e) => setDraftSite({ ...draftSite, telegramUrl: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'ឈ្មោះគណនី Telegram (@handle)' : 'Telegram Handle'}
                </label>
                <input
                  type="text"
                  value={draftSite.telegramHandle}
                  onChange={(e) => setDraftSite({ ...draftSite, telegramHandle: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'លីងទំព័រ Facebook' : 'Facebook Page URL'}
                </label>
                <input
                  type="url"
                  value={draftSite.facebookUrl ?? ''}
                  placeholder="https://www.facebook.com/yourpage"
                  onChange={(e) => setDraftSite({ ...draftSite, facebookUrl: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-xs"
                />
              </div>
            </div>

            <AdminBankLogosSection
              bankLogos={
                Array.isArray(draftSite.bankLogos) && draftSite.bankLogos.length > 0
                  ? draftSite.bankLogos
                  : DEFAULT_BANK_LOGOS
              }
              isKm={isKm}
              onChange={(nextBankLogos) =>
                setDraftSite({ ...draftSite, bankLogos: nextBankLogos })
              }
            />

            {/* Optional festive snow toggle */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#FFF9FB] p-4">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#0F172A]">
                  {isKm ? 'បែបផែនព្រិលធ្លាក់ (ពិធីបុណ្យ)' : 'Festive Snowfall Effect'}
                </div>
                <p className="mt-0.5 text-xs text-[#475569]">
                  {isKm
                    ? 'អាចបើក ឬបិទបែបផែនព្រិលធ្លាក់លើផ្ទាំងវេបសាយបានគ្រប់ពេល។ ប៊ូតុងជ្រើសកញ្ចប់ទាំងអស់ប្រើស្ទីលធម្មតាស្អាតងាយចុច។'
                    : 'Toggle optional decorative snowfall anytime. Package buttons stay clean and normal.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draftSite.christmasSnowEnabled !== false}
                onClick={() =>
                  setDraftSite({
                    ...draftSite,
                    christmasSnowEnabled: draftSite.christmasSnowEnabled === false ? true : false,
                  })
                }
                className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-extrabold transition-all ${
                  draftSite.christmasSnowEnabled !== false
                    ? 'btn-hd-primary text-white'
                    : 'btn-hd-secondary text-[#64748b]'
                }`}
              >
                <span>
                  {draftSite.christmasSnowEnabled !== false
                    ? isKm ? 'កំពុងបើក' : 'ON'
                    : isKm ? 'បានបិទ' : 'OFF'}
                </span>
              </button>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => {
                void onSaveSiteConfig({
                  ...draftSite,
                  systemNotice: siteConfig.systemNotice,
                });
              }}
              className="btn-hd-primary mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl px-6 text-sm font-bold text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>{t.admin.saveSiteBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB: PROMO / DISCOUNT CODES MANAGER */}
      {tab === 'promos' && (
        <div className="mt-6 space-y-5">
          <form
            onSubmit={(e) => {
              void handleAddPromoCode(e);
            }}
            className="rounded-[26px] border border-[#E5E7EB] bg-white p-5 sm:p-6"
          >
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0052CC]">
                <Tag className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  {isKm ? 'បង្កើតគូប៉ុងបញ្ចុះតម្លៃថ្មី' : 'Create Promo / Discount Code'}
                </h2>
                <p className="text-xs text-[#475569]">
                  {isKm
                    ? 'រក្សាទុកជាអចិន្ត្រៃយ៍ក្នុង Firestore — ភ្ញៀវអាចប្រើភ្លាមនៅពេលបង់ប្រាក់'
                    : 'Saved permanently to Firestore — customers can apply codes immediately at checkout.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'កូដគូប៉ុង *' : 'Promo Code *'}
                </label>
                <input
                  required
                  type="text"
                  value={promoCodeInput}
                  onChange={(e) =>
                    setPromoCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
                  }
                  placeholder="VIP15"
                  maxLength={24}
                  className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 font-mono text-sm uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'បញ្ចុះតម្លៃ (%)' : 'Discount (%)'}
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  max={90}
                  value={promoPercentInput}
                  onChange={(e) => setPromoPercentInput(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'ទិញចាប់ពី ($)' : 'Min Order ($)'}
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  step="0.1"
                  value={promoMinUsdInput}
                  onChange={(e) => setPromoMinUsdInput(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'កំណត់សម្គាល់ (ស្រេចចិត្ត)' : 'Label (Optional)'}
                </label>
                <input
                  type="text"
                  value={promoLabelInput}
                  onChange={(e) => setPromoLabelInput(e.target.value)}
                  placeholder={isKm ? 'ប្រូម៉ូសិនចុងសប្តាហ៍' : 'Weekend Deal'}
                  maxLength={80}
                  className="min-h-[42px] w-full rounded-xl border border-[#E2E8F0] px-3 text-sm"
                />
              </div>
            </div>

            {promoMessage && (
              <div
                className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  promoMessage.ok
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {promoMessage.text}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="btn-hd-primary mt-4 inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-5 text-xs font-bold text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>{isKm ? 'បង្កើត & រក្សាទុកគូប៉ុង' : 'Create & Save Promo Code'}</span>
            </button>
          </form>

          <div className="rounded-[26px] border border-[#E5E7EB] bg-white p-5 sm:p-6">
            <h3 className="mb-3 font-display text-base font-bold text-[#0F172A]">
              {isKm
                ? `បញ្ជីគូប៉ុងទាំងអស់ (${activePromoList.length})`
                : `All Promo Codes (${activePromoList.length})`}
            </h3>
            {activePromoList.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B]">
                {isKm ? 'មិនទាន់មានគូប៉ុងបញ្ចុះតម្លៃទេ។' : 'No promo codes yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {activePromoList.map((promo) => (
                  <div
                    key={promo.code}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                      promo.active
                        ? 'border-[#F3C8DB] bg-[#FFFFFF]'
                        : 'border-[#E5E7EB] bg-[#F9FAFB] opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-sm font-bold text-[#0052CC]">
                          {promo.code}
                        </span>
                        <span className="rounded-md bg-[#DBEAFE] px-1.5 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                          -{promo.discountPercent}%
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            promo.active
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : 'bg-[#E5E7EB] text-[#4B5563]'
                          }`}
                        >
                          {promo.active ? (isKm ? 'សកម្ម' : 'ON') : (isKm ? 'បិទ' : 'OFF')}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-[11px] text-[#475569]">
                        {promo.label} · {isKm ? `ចាប់ពី $${promo.minUsd.toFixed(2)}` : `Min $${promo.minUsd.toFixed(2)}`}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCopyText(`promo-${promo.code}`, promo.code)}
                        className="btn-hd-secondary flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#1E3A8A]"
                        title={isKm ? 'ចម្លងកូដ' : 'Copy code'}
                        aria-label={isKm ? 'ចម្លងកូដ' : 'Copy code'}
                      >
                        {copiedId === `promo-${promo.code}` ? (
                          <Check className="h-3.5 w-3.5 text-[#047857]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          void handleTogglePromoCode(promo.code);
                        }}
                        className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-xs ${
                          promo.active
                            ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                            : 'border-[#F59E0B] bg-[#FFFBEB] text-[#B45309]'
                        }`}
                        title={promo.active ? (isKm ? 'បិទគូប៉ុង' : 'Disable') : (isKm ? 'បើកគូប៉ុង' : 'Enable')}
                      >
                        {promo.active ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          void handleDeletePromoCode(promo.code);
                        }}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#F5C2C7] bg-[#FFF5F5] text-[#9B1C1C]"
                        title={isKm ? 'លុបគូប៉ុង' : 'Delete'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'tg_gifts' && (
        <AdminTelegramGiftsTab
          siteConfig={siteConfig}
          isKm={isKm}
          saving={saving}
          onSaveSiteConfig={onSaveSiteConfig}
        />
      )}

      {/* TAB 3: SALES ANALYTICS, TELEGRAM BOT FULFILLMENT & ORDERS LIST */}
      {tab === 'orders' && (
        <div className="mt-6 space-y-5">
          {/* Live Sales & Top Products Analytics + CSV Export */}
          <AdminAnalyticsCard orders={mergedOrders} isKm={isKm} />

          {/* Telegram Bot Connection Card */}

          <div className="rounded-[26px] border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] to-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <TelegramLogoSvg className="mt-0.5 h-9 w-9 shrink-0" />
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0C4A6E]">
                    {isKm ? 'ប្រព័ន្ធផ្ញើសារ «ការបញ្ជាទិញបានជោគជ័យ» Telegram' : 'Telegram Order Succeeded Bot'}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#0369A1]">
                    {tgStatus?.configured
                      ? isKm
                        ? `បានភ្ជាប់ · ${tgStatus.recipientCount ?? 1} អ្នកទទួល (Admin/Group) · ពេលភ្ញៀវទិញនឹងលោត «ការបញ្ជាទិញបានជោគជ័យ» + ឈ្មោះ + Username + Telegram (${tgStatus.webhookUrl ? 'Webhook' : tgStatus.pollingActive ? 'Live' : 'រួចរាល់'})`
                        : `Connected · ${tgStatus.recipientCount ?? 1} recipients · Orders send "Order Succeeded" with buyer name, username & Telegram (${tgStatus.webhookUrl ? 'Webhook' : tgStatus.pollingActive ? 'Live Polling' : 'Ready'}).`
                      : isKm
                        ? 'សូមបន្ថែម TELEGRAM_BOT_TOKEN និង TELEGRAM_ADMIN_CHAT_ID (អាចដាក់ 2 Admin + Group ID ញែកដោយសញ្ញាក្បៀស) ក្នុង Secrets។'
                        : 'Add TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID (comma-separated for 2 admins + group ID) in Secrets.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={tgBusy}
                  onClick={() => {
                    void loadAdminOrdersAndBot();
                  }}
                  className="btn-hd-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[#0C4A6E]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${tgBusy ? 'animate-spin' : ''}`} />
                  <span>{isKm ? 'ទាញថ្មី' : 'Refresh'}</span>
                </button>
                <button
                  type="button"
                  disabled={tgBusy || !tgStatus?.configured}
                  onClick={() => {
                    void handleTestTelegramBot();
                  }}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0284C7] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0369A1] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isKm ? 'សាកល្បងផ្ញើសារ' : 'Test Bot'}</span>
                </button>
                <button
                  type="button"
                  disabled={tgBusy || !tgStatus?.hasToken || !tgStatus?.appUrlConfigured}
                  onClick={() => {
                    void handleRegisterWebhook();
                  }}
                  className="btn-hd-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-[#0C4A6E] disabled:opacity-50"
                >
                  <span>{isKm ? 'ភ្ជាប់ប្រព័ន្ធស្វ័យប្រវត្តិ' : 'Register Webhook'}</span>
                </button>
              </div>
            </div>

            {tgMessage && (
              <div
                className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  tgMessage.ok
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {tgMessage.text}
              </div>
            )}
          </div>

          {/* Orders List with Delivery Truck Tracker & 2 Synced Buttons */}
          <div className="rounded-[26px] border border-[#E5E7EB] bg-white p-5 sm:p-6">
            {mergedOrders.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#475569]">{t.admin.noOrders}</p>
            ) : (
              <div className="space-y-4">
                {mergedOrders.map((order) => {
                  const idFull = order.serverId
                    ? `${order.playerId} (${order.serverId})`
                    : order.playerId;
                  const isDone = order.status === 'completed';
                  const isChecking = order.status === 'checking';
                  const isBusy = busyId === order.id;

                  return (
                    <div
                      key={`${order.id}-${order.createdAt}`}
                      className="space-y-3 rounded-2xl border border-[#F5D0E0] bg-[#FFFFFF] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-mono font-bold text-[#0052CC]">{order.id}</span>
                            <span className="text-[#64748B]">{order.createdAt}</span>
                            {order.buyerName && (
                              <span className="font-semibold text-[#334155]">· {order.buyerName}</span>
                            )}
                          </div>
                          <div className="text-sm font-bold text-[#0F172A]">
                            {order.productTitle} — {order.packageLabel} × {order.quantity}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2 py-0.5 font-mono font-semibold text-[#0F172A]">
                              <span>ID: {idFull}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(`id-${order.id}`, order.playerId)}
                                className="cursor-pointer text-[#0052CC] hover:text-[#1E40AF]"
                                title={isKm ? 'ចម្លង ID' : 'Copy Player ID'}
                                aria-label={isKm ? 'ចម្លង ID' : 'Copy Player ID'}
                              >
                                {copiedId === `id-${order.id}` ? (
                                  <Check className="h-3 w-3 text-[#059669]" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </span>
                            {order.telegramUsername && (
                              <a
                                href={`https://t.me/${encodeURIComponent(order.telegramUsername.replace(/^@+/, ''))}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-2 py-0.5 font-mono font-semibold text-[#0284C7] hover:underline"
                              >
                                <TelegramLogoSvg className="h-3.5 w-3.5" />
                                <span>{order.telegramUsername}</span>
                              </a>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <PaymentLogo
                            method={
                              order.paymentMethod === 'khqr' || order.paymentMethod === 'wallet'
                                ? order.paymentMethod
                                : 'aba'
                            }
                            className="h-6"
                          />
                          <span className="font-display text-base font-bold tabular-nums text-[#0052CC]">
                            {formatUsd(order.totalUsd)}
                          </span>
                        </div>
                      </div>

                      <DeliveryStatusTrack status={order.status} isKm={isKm} compact />

                      <div className="flex flex-wrap items-center gap-2">
                        {!isDone && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy || isChecking}
                              onClick={() => {
                                void handleUpdateOrderStatus(order, 'checking');
                              }}
                              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#F59E0B] bg-[#FFFBEB] px-3.5 text-xs font-bold text-[#B45309] transition hover:bg-[#FEF3C7] disabled:opacity-55"
                            >
                              <Truck className="h-4 w-4" />
                              <span>
                                {isKm ? 'កំពុងទិញ / ត្រួតពិនិត្យ' : 'Mark Checking'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                void handleUpdateOrderStatus(order, 'completed');
                              }}
                              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#047857] disabled:opacity-55"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>{isKm ? 'បញ្ចប់រួចរាល់' : 'Mark Completed'}</span>
                            </button>
                          </>
                        )}
                        {isDone && (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-bold text-[#047857]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {isKm
                                ? 'ការបញ្ជាទិញត្រូវបានជោគជ័យ'
                                : 'Order completed successfully'}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
      {tab === 'members' && (
        <AdminMembersTab
          isKm={isKm}
          adminEmail={adminEmail}
          adminWalletBalanceUsd={adminWalletBalanceUsd}
          onAdminSetOwnWallet={onAdminSetOwnWallet}
          onToast={(msg) => onToast?.(msg)}
        />
      )}
      {tab === 'news_boost' && (
        <AdminEngagementTool
          isKm={isKm}
          onToast={(msg) => onToast?.(msg)}
          onOpenAnnouncements={onOpenAnnouncements}
        />
      )}
      {/* TAB 4: INTEGRATIONS (KHQRPay & Telegram Bot — Secrets stay strictly server-side!) */}
      {tab === 'integrations' && (
        <div className="mt-6 space-y-5">
          {/* Security notice explaining why keys go in Secrets, never in browser */}
          <div className="rounded-[24px] border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs leading-relaxed text-[#92400E]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
              <div>
                <div className="font-bold">
                  {isKm
                    ? 'ការការពារសុវត្ថិភាព៖ លេខកូដសម្ងាត់ (API Keys) មិនបញ្ចូលលើ Browser ទេ'
                    : 'Security Safeguard: Secret keys are never entered in or sent to the browser'}
                </div>
                <p className="mt-0.5">
                  {isKm
                    ? 'ដើម្បីការពារប្រាក់ ABA និង Bot Telegram របស់បងកុំឱ្យអ្នកដទៃលួចបាន សូមបញ្ចូល Key ទាំងអស់នៅក្នុង AI Studio → Secrets ប៉ុណ្ណោះ។ ផ្ទាំងនេះបង្ហាញស្ថានភាពតភ្ជាប់ Webhook URL និងការសាកល្បងដោយសុវត្ថិភាព។'
                    : 'To keep your ABA funds and Telegram Bot protected, configure keys strictly inside AI Studio → Secrets. This panel displays live connection status, webhook URLs, quota, and test controls safely.'}
                </p>
              </div>
            </div>
          </div>

          {/* KHQRPay Status Card */}
          <div className="rounded-[26px] border border-[#E5E7EB] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0052CC]">
                  <QrCode className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-[#0F172A]">
                      {isKm ? 'ប្រព័ន្ធបង់ប្រាក់ ABA KHQR ពិតប្រាកដ' : 'KHQRPay (Real ABA KHQR)'}
                    </h2>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        khqrStatus?.mode === 'live'
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : khqrStatus?.mode === 'test'
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-[#FEE2E2] text-[#B91C1C]'
                      }`}
                    >
                      {isKm
                        ? khqrStatus?.mode === 'live'
                          ? 'ដំណើរការពិត'
                          : khqrStatus?.mode === 'test'
                            ? 'សាកល្បង'
                            : 'មិនទាន់ភ្ជាប់'
                        : (khqrStatus?.mode ?? 'unconfigured')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#475569]">
                    {isKm
                      ? 'ដាក់លេខកូដសម្ងាត់បង់ប្រាក់ KHQR នៅក្នុងការកំណត់សម្ងាត់ (Secrets) ដោយសុវត្ថិភាព'
                      : 'Add in Secrets: KHQRPAY_SECRET_KEY (kp_test_ or kp_live_) and KHQRPAY_WEBHOOK_SECRET (whsec_...)'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={khqrBusy}
                onClick={() => {
                  void loadKhqrStatus();
                }}
                className="btn-hd-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-[#1E3A8A]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${khqrBusy ? 'animate-spin' : ''}`} />
                <span>{isKm ? 'ពិនិត្យម្តងទៀត' : 'Refresh'}</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#F5D0E0] bg-[#FFFFFF] p-3.5 text-xs">
                <div className="text-[#64748B]">
                  {isKm ? 'កូនសោបង់ប្រាក់ (Secret Key)' : 'KHQRPAY_SECRET_KEY'}
                </div>
                <div className={`mt-1 font-bold ${khqrStatus?.configured ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                  {khqrStatus?.configured ? (isKm ? 'បានភ្ជាប់រួច' : 'Configured') : (isKm ? 'មិនទាន់ដាក់' : 'Not set')}
                </div>
              </div>
              <div className="rounded-2xl border border-[#F5D0E0] bg-[#FFFFFF] p-3.5 text-xs">
                <div className="text-[#64748B]">
                  {isKm ? 'កូនសោផ្ទៀងផ្ទាត់ (Webhook Secret)' : 'KHQRPAY_WEBHOOK_SECRET'}
                </div>
                <div className={`mt-1 font-bold ${khqrStatus?.webhookSecretConfigured ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                  {khqrStatus?.webhookSecretConfigured ? (isKm ? 'បានភ្ជាប់រួច' : 'Configured') : (isKm ? 'មិនទាន់ដាក់' : 'Not set')}
                </div>
              </div>
              <div className="rounded-2xl border border-[#F5D0E0] bg-[#FFFFFF] p-3.5 text-xs">
                <div className="text-[#64748B]">{isKm ? 'កូតាប្រើប្រាស់' : 'Usage Quota'}</div>
                <div className="mt-1 font-bold text-[#0F172A]">
                  {khqrStatus?.usage
                    ? `${khqrStatus.usage.used ?? 0} / ${khqrStatus.usage.limit ?? 0} (${khqrStatus.usage.plan ?? (isKm ? 'ឥតគិតថ្លៃ' : 'free')})`
                    : khqrStatus?.usageError
                      ? khqrStatus.usageError
                      : '—'}
                </div>
                {khqrStatus?.usage?.free_link && (
                  <div className="mt-0.5 text-[10px] text-[#475569]">
                    {isKm ? 'លីង ABA ឥតគិតថ្លៃ៖' : 'ABA Free Link:'} {khqrStatus.usage.free_link.used} / {khqrStatus.usage.free_link.limit}
                  </div>
                )}
              </div>
            </div>

            {/* Webhook URL Copy Row */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-[#FFF9FB] px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-[#64748B]">
                  {isKm ? 'អាសយដ្ឋានតភ្ជាប់ KHQRPay (Webhook URL)' : 'KHQRPay Webhook URL (POST)'}
                </div>
                <div className="truncate font-mono font-bold text-[#0F172A]">
                  {khqrStatus?.webhookUrl ?? '/api/webhooks/khqrpay'}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleCopyText('khqr-wh', khqrStatus?.webhookUrl ?? '/api/webhooks/khqrpay')
                }
                className="btn-hd-secondary inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-bold text-[#1E3A8A]"
              >
                {copiedId === 'khqr-wh' ? (
                  <Check className="h-3.5 w-3.5 text-[#047857]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === 'khqr-wh' ? (isKm ? 'បានចម្លង' : 'Copied') : (isKm ? 'ចម្លង' : 'Copy')}</span>
              </button>
            </div>

            {khqrMessage && (
              <div
                className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  khqrMessage.ok
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {khqrMessage.text}
              </div>
            )}

            {/* Recent KHQRPay payments + Test-mode Simulate buttons */}
            {(khqrStatus?.recentPayments?.length ?? 0) > 0 && (
              <div className="mt-5 space-y-2.5">
                <h3 className="text-xs font-bold text-[#334155]">
                  {isKm ? 'ប្រតិបត្តិការបង់ប្រាក់ថ្មីៗ' : 'Recent KHQRPay Payments'}
                </h3>
                {khqrStatus!.recentPayments.map((p) => (
                  <div
                    key={p.paymentId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5D0E0] bg-[#FFFFFF] px-3.5 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#0052CC]">{p.referenceId}</span>
                        <span className="font-mono text-[11px] text-[#475569]">{p.paymentId}</span>
                        <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#374151]">
                          {isKm
                            ? p.status === 'paid'
                              ? 'បង់រួច'
                              : p.status === 'scanned'
                                ? 'បានស្កេន'
                                : p.status === 'expired'
                                  ? 'ផុតកំណត់'
                                  : p.status === 'pending'
                                    ? 'កំពុងរង់ចាំ'
                                    : p.status
                            : p.status}
                        </span>
                        {p.late && (
                          <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold text-[#B45309]">
                            {isKm ? 'បង់យឺត' : 'LATE'}
                          </span>
                        )}
                        {p.monitoringGap && (
                          <span className="rounded bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                            {isKm ? 'ដាច់ការតាមដាន' : 'GAP'}
                          </span>
                        )}
                      </div>
                      <div className="font-semibold text-[#0F172A]">
                        {p.expectedAmount} {p.expectedCurrency}
                      </div>
                    </div>
                    {!p.livemode && khqrStatus?.mode === 'test' && (
                      <div className="flex flex-wrap gap-1.5">
                        {(['scanned', 'paid', 'expired'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={khqrBusy}
                            onClick={() => {
                              void handleSimulateKhqr(p.paymentId, st);
                            }}
                            className="cursor-pointer rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1.5 text-[11px] font-bold text-[#0369A1] transition-colors hover:bg-[#E0F2FE] disabled:opacity-50"
                          >
                            {isKm
                              ? st === 'scanned'
                                ? 'សាក: ស្កេន'
                                : st === 'paid'
                                  ? 'សាក: បង់រួច'
                                  : 'សាក: ផុតកំណត់'
                              : `Sim ${st}`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Manual Review Queue */}
            {(khqrStatus?.manualReviews?.length ?? 0) > 0 && (
              <div className="mt-5 space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#B91C1C]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>
                    {isKm
                      ? `ប្រតិបត្តិការត្រូវពិនិត្យដោយដៃ (${khqrStatus!.manualReviews.length})`
                      : `Manual Review Queue (${khqrStatus!.manualReviews.length})`}
                  </span>
                </h3>
                {khqrStatus!.manualReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
                  >
                    <div className="font-bold">
                      {rev.referenceId} · {rev.reason}
                    </div>
                    <div className="mt-0.5 text-[11px]">{rev.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Telegram Bot Quick Status Card */}
          <div className="rounded-[26px] border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] to-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <TelegramLogoSvg className="mt-0.5 h-9 w-9 shrink-0" />
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0C4A6E]">
                    {isKm
                      ? `ប្រព័ន្ធ Telegram Bot (${tgStatus?.configured ? `បានភ្ជាប់ · ${tgStatus.recipientCount ?? 1} អ្នកទទួល` : 'មិនទាន់ភ្ជាប់'})`
                      : `Telegram Bot (${tgStatus?.configured ? `Connected · ${tgStatus.recipientCount ?? 1} recipients` : 'Not Configured'})`}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#0369A1]">
                    {isKm
                      ? 'ផ្ញើសារ «ការបញ្ជាទិញបានជោគជ័យ» ទៅ Admin ២ នាក់ ឬ Group ព្រមគ្នាបាន៖ ដាក់ Chat ID ញែកដោយសញ្ញាក្បៀស (,) ក្នុង Secrets ឈ្មោះ TELEGRAM_ADMIN_CHAT_ID (ឧ. 111111111,222222222,-100987654321)។ ចង់បាន Group ID៖ បន្ថែម Bot ចូល Group រួចវាយ /id ក្នុង Group!'
                      : 'Send "Order Succeeded" alerts to 2+ Admins and/or a Group simultaneously: put comma-separated IDs in Secrets → TELEGRAM_ADMIN_CHAT_ID (e.g. 111111111,222222222,-100987654321). Add the bot to your Telegram group and send /id to copy the group ID.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={tgBusy || !tgStatus?.configured}
                  onClick={() => {
                    void handleTestTelegramBot();
                  }}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0284C7] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#0369A1] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isKm ? 'សាកល្បងផ្ញើសារ' : 'Test Bot'}</span>
                </button>
                <button
                  type="button"
                  disabled={tgBusy || !tgStatus?.hasToken || !tgStatus?.appUrlConfigured}
                  onClick={() => {
                    void handleRegisterWebhook();
                  }}
                  className="btn-hd-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-[#0C4A6E] disabled:opacity-50"
                >
                  <span>{isKm ? 'ភ្ជាប់ប្រព័ន្ធស្វ័យប្រវត្តិ' : 'Register Webhook'}</span>
                </button>
              </div>
            </div>
            {tgMessage && (
              <div
                className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  tgMessage.ok
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {tgMessage.text}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
