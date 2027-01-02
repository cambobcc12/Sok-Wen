import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  ImagePlus,
  LayoutGrid,
  Loader2,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  BACKGROUND_IMAGE_GUIDE,
  STORE_TEMPLATES,
  WORDMARK_ANIMATIONS,
  compressImageFileForStore,
  createDraftTenantStore,
  getStoreShareUrl,
  getStoreTemplate,
  isValidCustomDomain,
  isValidOwnerEmail,
  isValidStoreSlug,
  normalizeCustomDomain,
  normalizeStoreSlug,
  type StoreTemplateId,
  type TenantStoreConfig,
  type WordmarkAnimationId,
} from '../utils/tenantStores';
import {
  deleteTenantStoreAsAdmin,
  saveTenantStoreAsAdmin,
  subscribeAllTenantStores,
} from '../utils/tenantStoresRepo';
import { TenantBrandLockup } from './BrandLogo';

interface MasterStoreHubViewProps {
  isKm: boolean;
  initialCreateTemplateId?: StoreTemplateId | null;
  onClearInitialCreate?: () => void;
  onBack: () => void;
  onOpenStoreSlug: (slug: string) => void;
  onPreviewTemplate: (templateId: StoreTemplateId) => void;
  onToast: (msg: string) => void;
}

const TemplateMiniPreview: React.FC<{
  templateId: StoreTemplateId;
  active?: boolean;
}> = ({ templateId, active }) => {
  const tpl = getStoreTemplate(templateId);
  return (
    <div
      style={{ backgroundColor: tpl.canvasBg }}
      className={`relative mx-auto flex h-[196px] w-full max-w-[150px] flex-col overflow-hidden rounded-[22px] border-[3px] shadow-md transition-transform ${
        active ? 'border-[#0066FF] ring-2 ring-[#0066FF]/25' : 'border-[#0F172A]/85'
      }`}
    >
      {/* Mini notch */}
      <div className="mx-auto mt-1.5 h-1.5 w-10 rounded-full bg-black/15" />
      {/* Mini header */}
      <div
        style={{ backgroundColor: tpl.headerBg, color: tpl.headerText }}
        className="mt-1 flex items-center justify-between px-2 py-1.5 text-[7px] font-black"
      >
        <span className="truncate">{tpl.sampleName}</span>
        <span
          style={{ backgroundColor: tpl.accentColor }}
          className="h-2.5 w-2.5 rounded-full"
        />
      </div>
      {/* Mini banner */}
      <div
        style={{
          background: `linear-gradient(125deg, ${tpl.accentColor}, ${tpl.secondaryColor})`,
        }}
        className="mx-2 mt-1.5 flex h-11 items-center justify-center rounded-lg px-1.5 text-center text-[7px] font-extrabold text-white shadow-sm"
      >
        {tpl.id === 'shiryu_clean' ? 'PRO DIGITAL · NO NEWS' : 'TOP-UP & DEALS'}
      </div>
      {/* Mini product grid */}
      <div className="grid flex-1 grid-cols-2 gap-1.5 p-2">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            style={{ backgroundColor: tpl.cardBg }}
            className="flex flex-col justify-between rounded-md p-1 shadow-xs ring-1 ring-black/5"
          >
            <div
              style={{
                background:
                  n % 2 === 0
                    ? `linear-gradient(135deg, ${tpl.secondaryColor}55, ${tpl.accentColor}44)`
                    : `linear-gradient(135deg, ${tpl.accentColor}55, ${tpl.secondaryColor}33)`,
              }}
              className="h-6 rounded-sm"
            />
            <div
              style={{ backgroundColor: tpl.buttonBg, color: tpl.buttonText }}
              className="mt-1 rounded-[3px] py-0.5 text-center text-[5.5px] font-bold"
            >
              Buy
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const MasterStoreHubView: React.FC<MasterStoreHubViewProps> = ({
  isKm,
  initialCreateTemplateId = null,
  onClearInitialCreate,
  onBack,
  onOpenStoreSlug,
  onPreviewTemplate,
  onToast,
}) => {
  const [stores, setStores] = useState<TenantStoreConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingIsCreate, setEditingIsCreate] = useState(true);
  const [draft, setDraft] = useState<TenantStoreConfig>(() => createDraftTenantStore('sakura_cute'));
  const [editingPreviousDomain, setEditingPreviousDomain] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'logo' | 'bg' | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [domainStatus, setDomainStatus] = useState<{
    loaded: boolean;
    porkbunConfigured: boolean;
    renderConfigured: boolean;
    targetHost: string;
  }>({
    loaded: false,
    porkbunConfigured: false,
    renderConfigured: false,
    targetHost: 'sakuratopup.onrender.com',
  });
  const [connectingDomain, setConnectingDomain] = useState(false);
  const [connectResult, setConnectResult] = useState<{
    ok: boolean;
    porkbun: { status: string; message: string };
    render: { status: string; message: string };
  } | null>(null);

  useEffect(() => {
    if (!initialCreateTemplateId) return;
    setDraft(createDraftTenantStore(initialCreateTemplateId));
    setEditingPreviousDomain('');
    setEditingIsCreate(true);
    setConnectResult(null);
    setEditorOpen(true);
    onClearInitialCreate?.();
  }, [initialCreateTemplateId, onClearInitialCreate]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const resp = await fetch('/api/admin/domain-integrations', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          porkbunConfigured?: boolean;
          renderConfigured?: boolean;
          targetHost?: string;
        };
        if (!cancelled && data.ok) {
          setDomainStatus({
            loaded: true,
            porkbunConfigured: Boolean(data.porkbunConfigured),
            renderConfigured: Boolean(data.renderConfigured),
            targetHost: data.targetHost || 'sakuratopup.onrender.com',
          });
        }
      } catch {
        // leave default status
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsub = subscribeAllTenantStores(
      (list) => {
        setStores(list);
        setLoading(false);
        setLoadError(null);
      },
      (err) => {
        setLoading(false);
        setLoadError(err instanceof Error ? err.message : 'Failed to load stores');
      },
    );
    return () => unsub();
  }, []);

  const openCreateFromTemplate = (templateId: StoreTemplateId) => {
    setDraft(createDraftTenantStore(templateId));
    setEditingPreviousDomain('');
    setConnectResult(null);
    setEditingIsCreate(true);
    setEditorOpen(true);
  };

  const openEditStore = (store: TenantStoreConfig) => {
    setDraft({ ...store, customDomain: store.customDomain ?? '' });
    setEditingPreviousDomain(normalizeCustomDomain(store.customDomain));
    setConnectResult(null);
    setEditingIsCreate(false);
    setEditorOpen(true);
  };

  const handleAutoConnectDomain = async () => {
    const cleanDomain = normalizeCustomDomain(draft.customDomain);
    if (!cleanDomain || !isValidCustomDomain(cleanDomain)) {
      onToast(
        isKm
          ? 'សូមវាយ Domain ឱ្យត្រឹមត្រូវសិន (ឧ. linstore.com)'
          : 'Please enter a valid domain first (e.g. linstore.com).',
      );
      return;
    }
    setDraft((prev) => ({ ...prev, customDomain: cleanDomain }));
    setConnectingDomain(true);
    setConnectResult(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error(isKm ? 'សូមចូលគណនី Super Owner ឡើងវិញ។' : 'Please sign in again.');
      }
      const resp = await fetch('/api/admin/domain-connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ domain: cleanDomain }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        porkbun?: { status: string; message: string };
        render?: { status: string; message: string };
      };
      if (!resp.ok && data.error) {
        throw new Error(data.error);
      }
      const result = {
        ok: Boolean(data.ok),
        porkbun: data.porkbun ?? { status: 'error', message: 'No response from Porkbun.' },
        render: data.render ?? { status: 'missing_keys', message: 'Render API not configured.' },
      };
      setConnectResult(result);
      onToast(
        result.ok
          ? isKm
            ? `បានភ្ជាប់ Domain ${cleanDomain} ស្វ័យប្រវត្តិរួចរាល់!`
            : `Auto-connected ${cleanDomain}!`
          : isKm
            ? 'មិនទាន់ភ្ជាប់បានទេ — សូមពិនិត្យសារពន្យល់ខាងក្រោម។'
            : 'Could not auto-connect yet — check details below.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed.';
      setConnectResult({
        ok: false,
        porkbun: { status: 'error', message: msg },
        render: { status: 'missing_keys', message: '' },
      });
      onToast(msg);
    } finally {
      setConnectingDomain(false);
    }
  };

  const handleUploadImage = async (field: 'logo' | 'bg', file: File | undefined) => {
    if (!file) return;
    setUploadingField(field);
    try {
      const dataUrl = await compressImageFileForStore(
        file,
        field === 'logo'
          ? { maxWidth: 512, maxHeight: 512, quality: 0.9, maxChars: 240000 }
          : { maxWidth: 1920, maxHeight: 1080, quality: 0.78, maxChars: 290000 },
      );
      setDraft((prev) =>
        field === 'logo'
          ? { ...prev, logoUrl: dataUrl }
          : { ...prev, backgroundImageUrl: dataUrl },
      );
      onToast(
        field === 'logo'
          ? isKm
            ? 'បានដាក់រូប Logo រួចរាល់!'
            : 'Logo image uploaded!'
          : isKm
            ? 'បានដាក់ផ្ទៃខាងក្រោយពេញទំហំរួចរាល់!'
            : 'Background image uploaded!',
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : isKm
            ? 'រូបភាពធំពេក សូមជ្រើសរូបតូចជាងនេះ។'
            : 'Image too large, please pick a smaller file.',
      );
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSlug = normalizeStoreSlug(draft.slug || draft.name);
    if (!isValidStoreSlug(cleanSlug)) {
      onToast(
        isKm
          ? 'សូមបញ្ចូល Link Slug ជាអក្សរអង់គ្លេសតូច និងលេខ (3–40 តួ ឧ. lin-store)។'
          : 'Enter a valid store slug (3–40 lowercase letters, digits, or hyphens).',
      );
      return;
    }
    if (!isValidOwnerEmail(draft.ownerEmail)) {
      onToast(
        isKm
          ? 'សូមបញ្ចូល Gmail ម្ចាស់ហាងឱ្យបានត្រឹមត្រូវ។'
          : 'Enter a valid owner Gmail address.',
      );
      return;
    }
    if (editingIsCreate && stores.some((s) => s.slug === cleanSlug)) {
      onToast(
        isKm
          ? `Link "${cleanSlug}" មានរួចហើយ! សូមប្ដូរឈ្មោះ Slug ផ្សេង។`
          : `Store link "${cleanSlug}" already exists.`,
      );
      return;
    }
    const cleanDomain = normalizeCustomDomain(draft.customDomain);
    if (!isValidCustomDomain(cleanDomain)) {
      onToast(
        isKm
          ? 'Domain មិនត្រឹមត្រូវទេ — សូមវាយឧទាហរណ៍ linstore.com ឬ shop.client.kh (កុំដាក់ https:// ឬ /)'
          : 'Invalid custom domain. Example: linstore.com or shop.client.kh',
      );
      return;
    }
    if (
      cleanDomain &&
      stores.some((s) => s.slug !== cleanSlug && normalizeCustomDomain(s.customDomain) === cleanDomain)
    ) {
      onToast(
        isKm
          ? `Domain "${cleanDomain}" ត្រូវបានភ្ជាប់ជាមួយហាងផ្សេងរួចហើយ!`
          : `Domain "${cleanDomain}" is already assigned to another store.`,
      );
      return;
    }
    setSaving(true);
    try {
      await saveTenantStoreAsAdmin(
        { ...draft, id: cleanSlug, slug: cleanSlug, customDomain: cleanDomain },
        editingIsCreate,
        editingPreviousDomain,
      );
      setEditorOpen(false);
      onToast(
        editingIsCreate
          ? isKm
            ? `បានបង្កើតហាង "${draft.name || cleanSlug}" រួចរាល់! អាចផ្ញើ Link ឱ្យភ្ញៀវបានហើយ។`
            : `Store "${draft.name || cleanSlug}" created!`
          : isKm
            ? 'បានរក្សាទុកការកែសម្រួលហាង!'
            : 'Store updated!',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (store: TenantStoreConfig) => {
    try {
      await saveTenantStoreAsAdmin(
        { ...store, status: store.status === 'active' ? 'paused' : 'active' },
        false,
        store.customDomain,
      );
      onToast(
        store.status === 'active'
          ? isKm
            ? `បានបិទបណ្ដោះអាសន្នហាង ${store.name || store.slug}`
            : `Paused ${store.name || store.slug}`
          : isKm
            ? `បានបើកដំណើរការហាង ${store.name || store.slug} វិញ`
            : `Activated ${store.name || store.slug}`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDelete = async (store: TenantStoreConfig) => {
    try {
      await deleteTenantStoreAsAdmin(store.slug, store.customDomain);
      onToast(
        isKm
          ? `បានលុបហាង ${store.name || store.slug} រួចរាល់`
          : `Deleted ${store.name || store.slug}`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCopyLink = async (slug: string, customDomain?: string) => {
    const url = getStoreShareUrl(slug, undefined, customDomain);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 1800);
      onToast(isKm ? 'បានចម្លង Link ហាងរួចរាល់!' : 'Store link copied!');
    } catch {
      onToast(url);
    }
  };

  const activeTpl = getStoreTemplate(draft.templateId);

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4 dark:border-[#1E293B]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] transition hover:border-[#0066FF] dark:border-[#2C2C3A] dark:bg-[#181822] dark:text-zinc-100"
            aria-label={isKm ? 'ត្រឡប់ក្រោយ' : 'Back'}
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#0052CC] dark:text-[#60A5FA]">
              <ShieldCheck className="h-4 w-4" />
              <span>{isKm ? 'ផ្ទាំងសម្ងាត់ · ឃើញតែម្ចាស់វេបសាយធំមេម្នាក់ឯង' : 'Private · Super Owner Only'}</span>
            </div>
            <h1 className="font-display text-xl font-black text-[#0F172A] sm:text-2xl dark:text-white">
              {isKm ? 'ផ្ទាំងវេបសាយធំមេ — បង្កើតហាងឱ្យភ្ញៀវ (4 ប្រភេទ)' : 'Master Store Builder Hub (4 Templates)'}
            </h1>
          </div>
        </div>

        <button
          type="button"
          data-testid="hub-create-store-btn"
          onClick={() => openCreateFromTemplate('sakura_cute')}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-[#0066FF] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#0052CC]"
        >
          <Plus className="h-4 w-4" />
          <span>{isKm ? 'បង្កើតហាងថ្មីឱ្យភ្ញៀវ' : 'Create Client Store'}</span>
        </button>
      </div>

      {/* 4 Store Templates Gallery */}
      <section className="mt-6">
        <div className="mb-3 flex items-center gap-2">
          <LayoutGrid className="h-4.5 w-4.5 text-[#0066FF] dark:text-[#60A5FA]" />
          <h2 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white">
            {isKm
              ? 'ជ្រើសគំរូវេបសាយទាំង ៤ ប្រភេទ (ពណ៌ ចលនាឈ្មោះ និងមុខងារខុសៗគ្នា)'
              : 'Pick from 4 Distinct Storefront Templates'}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STORE_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              data-testid={`template-card-${tpl.id}`}
              className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition hover:border-[#0066FF]/60 dark:border-[#242C3D] dark:bg-[#131823]"
            >
              <TemplateMiniPreview templateId={tpl.id} />
              <div className="mt-3 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-black text-[#0F172A] dark:text-white">
                    {isKm ? tpl.nameKm : tpl.nameEn}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-zinc-400">
                  {isKm ? tpl.descKm : tpl.descEn}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-semibold text-[#475569] dark:text-zinc-300">
                  <span>{tpl.defaultShowAnnouncements ? '✓ ផ្សព្វផ្សាយ' : '✕ គ្មានផ្សព្វផ្សាយ'}</span>
                  <span>·</span>
                  <span>KHQR/ABA</span>
                </div>
              </div>
              <div className="mt-3 flex flex-col gap-1.5">
                <button
                  type="button"
                  data-testid={`preview-template-btn-${tpl.id}`}
                  onClick={() => onPreviewTemplate(tpl.id)}
                  className="inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-bold text-[#0F172A] transition hover:border-[#0066FF] hover:bg-white dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                >
                  <Eye className="h-3.5 w-3.5 text-[#0052CC] dark:text-[#60A5FA]" />
                  <span>{isKm ? 'មើលសាកល្បង' : 'Live Preview'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateFromTemplate(tpl.id)}
                  style={{ backgroundColor: tpl.buttonBg, color: tpl.buttonText }}
                  className="min-h-[38px] w-full cursor-pointer rounded-xl text-xs font-extrabold transition hover:opacity-90"
                >
                  {isKm ? 'ប្រើគំរូនេះបង្កើតហាង' : 'Use This Template'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recommended Image Sizes Guide */}
      <section className="mt-6 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 dark:border-blue-500/30 dark:bg-[#101C30]">
        <div className="flex items-start gap-2.5">
          <ImagePlus className="mt-0.5 h-5 w-5 shrink-0 text-[#0052CC] dark:text-[#60A5FA]" />
          <div className="space-y-1 text-xs leading-relaxed text-[#1E3A8A] dark:text-blue-100">
            <div className="font-display text-sm font-extrabold">
              {isKm ? 'ទំហំរូបភាពណែនាំ (ពេញស្អាតទាំងលើកុំព្យូទ័រ និងទូរសព្ទ)' : 'Recommended Image Sizes (PC & Mobile)'}
            </div>
            <div>
              <strong>{isKm ? 'ផ្ទៃខាងក្រោយវេបសាយ (Background)៖' : 'Background Image:'}</strong>{' '}
              {BACKGROUND_IMAGE_GUIDE.desktopSize} · {BACKGROUND_IMAGE_GUIDE.maxFileSizeNote}
            </div>
            <div>{BACKGROUND_IMAGE_GUIDE.mobileSafeNoteKm}</div>
            <div>
              <strong>{isKm ? 'ឡូហ្គោហាង (Logo)៖' : 'Store Logo:'}</strong>{' '}
              {BACKGROUND_IMAGE_GUIDE.logoSize} · <strong>{isKm ? 'បដាផ្សាយ៖' : 'Banner:'}</strong>{' '}
              {BACKGROUND_IMAGE_GUIDE.bannerSize}
            </div>
          </div>
        </div>
      </section>

      {/* Client Stores List */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Store className="h-4.5 w-4.5 text-[#0066FF] dark:text-[#60A5FA]" />
            <h2 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white">
              {isKm ? `ហាងភ្ញៀវដែលបានបង្កើត (${stores.length})` : `Created Client Stores (${stores.length})`}
            </h2>
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B] dark:border-[#242C3D] dark:bg-[#131823]">
            {isKm ? 'កំពុងទាញបញ្ជីហាង...' : 'Loading client stores...'}
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300">
            {loadError}
          </div>
        ) : stores.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white/80 p-8 text-center dark:border-[#2E384D] dark:bg-[#131823]">
            <p className="text-sm font-semibold text-[#475569] dark:text-zinc-300">
              {isKm
                ? 'មិនទាន់មានហាងភ្ញៀវទេ — សូមចុចជ្រើសគំរូ ១ ក្នុងចំណោម ៤ ខាងលើ ដើម្បីបង្កើតហាងដំបូងឱ្យភ្ញៀវ!'
                : 'No client stores yet — pick one of the 4 templates above to launch your first client store.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {stores.map((st) => {
              const tpl = getStoreTemplate(st.templateId);
              const shareUrl = getStoreShareUrl(st.slug, undefined, st.customDomain);
              const fallbackUrl = getStoreShareUrl(st.slug);
              return (
                <div
                  key={st.slug}
                  data-testid={`hub-store-item-${st.slug}`}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#242C3D] dark:bg-[#131823]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <TenantBrandLockup
                        name={st.name || st.slug}
                        logoUrl={st.logoUrl}
                        accentColor={st.accentColor}
                        animation={st.wordmarkAnim}
                      />
                      <div className="mt-1.5 space-y-0.5 text-xs text-[#475569] dark:text-zinc-300">
                        <div>
                          <strong>Gmail ម្ចាស់៖</strong>{' '}
                          <span className="font-mono">{st.ownerEmail}</span>
                        </div>
                        {st.customDomain && (
                          <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                            <Globe className="h-3.5 w-3.5 shrink-0" />
                            <span className="font-mono font-bold">{st.customDomain}</span>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#64748B] dark:text-zinc-400">
                          <span>{isKm ? tpl.nameKm : tpl.nameEn}</span>
                          <span>·</span>
                          <span>{st.showAnnouncements ? 'មានផ្សព្វផ្សាយ' : 'ដកផ្សព្វផ្សាយ'}</span>
                          <span>·</span>
                          <span className={st.status === 'active' ? 'font-bold text-emerald-600' : 'font-bold text-amber-600'}>
                            {st.status === 'active' ? 'បើកដំណើរការ' : 'បិទបណ្ដោះអាសន្ន'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1 rounded-xl bg-[#F8FAFC] px-3 py-2 font-mono text-[11px] text-[#334155] break-all dark:bg-[#1B2231] dark:text-zinc-300">
                    <div className={st.customDomain ? 'font-bold text-[#0052CC] dark:text-[#60A5FA]' : ''}>{shareUrl}</div>
                    {st.customDomain && (
                      <div className="text-[10px] text-[#64748B] dark:text-zinc-400">
                        {isKm ? 'Link បម្រុង៖ ' : 'Preview: '}
                        {fallbackUrl}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyLink(st.slug, st.customDomain)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#0F172A] hover:border-[#0066FF] dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                    >
                      {copiedSlug === st.slug ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedSlug === st.slug ? 'បានចម្លង' : isKm ? 'ចម្លង Link' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenStoreSlug(st.slug)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0066FF] px-3 text-xs font-bold text-white hover:bg-[#0052CC]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{isKm ? 'បើកមើលហាង' : 'Open'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditStore(st)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#0F172A] hover:border-[#0066FF] dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>{isKm ? 'កែ' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleStatus(st)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#0F172A] hover:border-amber-500 dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                    >
                      {st.status === 'active' ? <PauseCircle className="h-3.5 w-3.5 text-amber-500" /> : <PlayCircle className="h-3.5 w-3.5 text-emerald-500" />}
                      <span>{st.status === 'active' ? (isKm ? 'បិទ' : 'Pause') : (isKm ? 'បើក' : 'Resume')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(st)}
                      className="ml-auto inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-600 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isKm ? 'លុប' : 'Delete'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Create / Edit Store Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[92vh] w-full max-w-[680px] flex-col overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-2xl dark:border-[#2C354A] dark:bg-[#111622]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 dark:border-[#242C3D]">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#0066FF]" />
                <h3 className="font-display text-base font-black text-[#0F172A] dark:text-white">
                  {editingIsCreate
                    ? isKm
                      ? 'បង្កើតហាងថ្មីឱ្យភ្ញៀវ'
                      : 'Create New Client Store'
                    : isKm
                      ? `កែសម្រួលហាង៖ ${draft.name || draft.slug}`
                      : `Edit Store: ${draft.name || draft.slug}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 overflow-y-auto px-5 py-4 text-xs">
              {/* Live Brand Lockup Preview */}
              <div
                style={{
                  backgroundColor: draft.backgroundImageUrl ? '#0F172A' : activeTpl.canvasBg,
                  backgroundImage: draft.backgroundImageUrl ? `url("${draft.backgroundImageUrl}")` : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
                className="relative flex min-h-[82px] items-center justify-between overflow-hidden rounded-2xl border border-black/10 p-4"
              >
                {draft.backgroundImageUrl && (
                  <div
                    style={{ backgroundColor: `rgba(15, 23, 42, ${draft.backgroundOverlayOpacity})` }}
                    className="absolute inset-0"
                  />
                )}
                <div className="relative z-10 rounded-xl bg-white/85 px-3 py-1.5 backdrop-blur-sm">
                  <TenantBrandLockup
                    name={draft.name || 'MY STORE'}
                    logoUrl={draft.logoUrl}
                    accentColor={draft.accentColor}
                    animation={draft.wordmarkAnim}
                  />
                </div>
                <span className="relative z-10 rounded-lg bg-black/55 px-2.5 py-1 text-[10px] font-bold text-white">
                  {isKm ? 'មើលគំរូ' : 'Live Preview'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="font-bold text-[#334155] dark:text-zinc-200">
                    {isKm ? 'ឈ្មោះហាង (ទទេដើម — ម្ចាស់កែបាន)' : 'Store Name (Blank default)'}
                  </span>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        name: val,
                        slug: editingIsCreate && !prev.slug ? normalizeStoreSlug(val) : prev.slug,
                      }));
                    }}
                    placeholder={isKm ? 'ឧ. Lin Store' : 'e.g. Lin Store'}
                    className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-bold text-[#334155] dark:text-zinc-200">
                    {isKm ? 'Link Slug (ឧ. lin-store)' : 'Store Link Slug'}
                  </span>
                  <input
                    type="text"
                    disabled={!editingIsCreate}
                    value={draft.slug}
                    onChange={(e) => setDraft((prev) => ({ ...prev, slug: normalizeStoreSlug(e.target.value) }))}
                    placeholder="lin-store"
                    className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 font-mono text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none disabled:opacity-60 dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-[#334155] dark:text-zinc-200">
                  {isKm ? 'Gmail ម្ចាស់ហាង (ពេលគាត់ឡុកអ៊ីន ឃើញប៊ូតុងគ្រប់គ្រងហាងគាត់)' : 'Assigned Owner Gmail'}
                </span>
                <input
                  type="email"
                  required
                  value={draft.ownerEmail}
                  onChange={(e) => setDraft((prev) => ({ ...prev, ownerEmail: e.target.value }))}
                  placeholder="client@gmail.com"
                  className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 font-mono text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                />
              </label>

              {/* Custom Domain Mapping + Porkbun One-Click Auto-Connect (Super Owner Only) */}
              <div className="space-y-2.5 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/75 p-3.5 dark:border-blue-500/30 dark:bg-[#101C30]/75">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-blue-100">
                    <Globe className="h-3.5 w-3.5 text-[#0052CC] dark:text-[#60A5FA]" />
                    <span>
                      {isKm
                        ? 'ភ្ជាប់ Domain ផ្ទាល់ខ្លួនស្វ័យប្រវត្តិ (Porkbun)'
                        : 'Auto-Connect Custom Domain (Porkbun)'}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        domainStatus.porkbunConfigured
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      Porkbun: {domainStatus.porkbunConfigured ? 'Ready' : 'Key needed'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        domainStatus.renderConfigured
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Render: {domainStatus.renderConfigured ? 'Auto' : 'Manual'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    data-testid="hub-custom-domain-input"
                    value={draft.customDomain ?? ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, customDomain: e.target.value }))}
                    onBlur={(e) => setDraft((prev) => ({ ...prev, customDomain: normalizeCustomDomain(e.target.value) }))}
                    placeholder="linstore.com  ឬ  shop.client.kh"
                    className="min-h-[40px] flex-1 rounded-xl border border-[#93C5FD] bg-white px-3 font-mono text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    data-testid="hub-auto-connect-domain-btn"
                    disabled={connectingDomain}
                    onClick={() => void handleAutoConnectDomain()}
                    className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0052CC] to-[#059669] px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
                  >
                    {connectingDomain ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Zap className="h-3.5 w-3.5" />
                    )}
                    <span>{connectingDomain ? (isKm ? 'កំពុងភ្ជាប់...' : 'Connecting...') : isKm ? 'ភ្ជាប់ភ្លាមៗ' : 'Connect Now'}</span>
                  </button>
                </div>

                {connectResult && (
                  <div
                    className={`space-y-1 rounded-xl border px-3 py-2 text-[11px] font-semibold ${
                      connectResult.ok
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200'
                        : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200'
                    }`}
                  >
                    <div>Porkbun DNS: {connectResult.porkbun.message}</div>
                    {connectResult.render.message && <div>Render: {connectResult.render.message}</div>}
                  </div>
                )}

                <div className="space-y-0.5 text-[11px] leading-relaxed text-[#1E3A8A] dark:text-blue-200">
                  <div>
                    {isKm ? '1. បើក API Access លើ Domain ក្នុង ' : '1. Enable API Access on the domain in '}
                    <a
                      href="https://porkbun.com/account/domainsSpeedy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold underline"
                    >
                      Porkbun Domains
                    </a>
                    {isKm
                      ? ' រួចដាក់ PORKBUN_API_KEY & PORKBUN_SECRET_API_KEY នៅលើ Render Env។'
                      : ' and set PORKBUN_API_KEY & PORKBUN_SECRET_API_KEY on Render.'}
                  </div>
                  <div>
                    {isKm
                      ? `2. បើចង់ឱ្យបន្ថែម Render Domain ដោយស្វ័យប្រវត្តិដែរ ដាក់ RENDER_API_KEY & RENDER_SERVICE_ID (គោលដៅ៖ ${domainStatus.targetHost})។`
                      : `2. Optional: set RENDER_API_KEY & RENDER_SERVICE_ID for auto Render setup (target: ${domainStatus.targetHost}).`}
                  </div>
                  <div>
                    {isKm
                      ? '3. បន្ថែម Domain ភ្ញៀវក្នុង Firebase → Authentication → Authorized domains ដើម្បីឱ្យ Google Login ដំណើរការ។'
                      : '3. Add the domain in Firebase → Authentication → Authorized domains for Google Login.'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="font-bold text-[#334155] dark:text-zinc-200">
                    {isKm ? 'ប្រភេទស្ទីលហាង' : 'Store Template'}
                  </span>
                  <select
                    value={draft.templateId}
                    onChange={(e) => {
                      const next = getStoreTemplate(e.target.value);
                      setDraft((prev) => ({
                        ...prev,
                        templateId: next.id,
                        accentColor: next.accentColor,
                        secondaryColor: next.secondaryColor,
                        wordmarkAnim: next.defaultWordmarkAnim,
                        showAnnouncements: next.defaultShowAnnouncements,
                        showTgMarket: next.defaultShowTgMarket,
                        showSnow: next.defaultShowSnow,
                      }));
                    }}
                    className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                  >
                    {STORE_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {isKm ? t.nameKm : t.nameEn}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-bold text-[#334155] dark:text-zinc-200">
                    {isKm ? 'ចលនាឈ្មោះហាង' : 'Wordmark Animation'}
                  </span>
                  <select
                    value={draft.wordmarkAnim}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        wordmarkAnim: e.target.value as WordmarkAnimationId,
                      }))
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                  >
                    {WORDMARK_ANIMATIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {isKm ? a.labelKm : a.labelEn}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 dark:border-[#334155]">
                  <input
                    type="color"
                    value={draft.accentColor}
                    onChange={(e) => setDraft((prev) => ({ ...prev, accentColor: e.target.value }))}
                    className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                  />
                  <span className="font-bold text-[#334155] dark:text-zinc-200">{isKm ? 'ពណ៌ចម្បង' : 'Primary Color'}</span>
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 dark:border-[#334155]">
                  <input
                    type="color"
                    value={draft.secondaryColor}
                    onChange={(e) => setDraft((prev) => ({ ...prev, secondaryColor: e.target.value }))}
                    className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                  />
                  <span className="font-bold text-[#334155] dark:text-zinc-200">{isKm ? 'ពណ៌រង' : 'Secondary Color'}</span>
                </label>
              </div>

              {/* Upload Logo & Full-Page Background Image */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 rounded-2xl border border-[#E2E8F0] p-3 dark:border-[#334155]">
                  <div className="font-bold text-[#334155] dark:text-zinc-200">
                    {isKm ? 'ឡូហ្គោហាង (ទទេដើម)' : 'Store Logo (Optional)'}
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">{BACKGROUND_IMAGE_GUIDE.logoSize}</div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#EFF6FF] px-3 font-bold text-[#0052CC] hover:bg-[#DBEAFE] dark:bg-blue-500/20 dark:text-blue-300">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingField === 'logo' ? '...' : isKm ? 'ដាក់រូប Logo' : 'Upload Logo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleUploadImage('logo', e.target.files?.[0])}
                      />
                    </label>
                    {draft.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, logoUrl: '' }))}
                        className="cursor-pointer font-bold text-red-500 hover:underline"
                      >
                        {isKm ? 'លុប' : 'Clear'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 rounded-2xl border border-[#E2E8F0] p-3 dark:border-[#334155]">
                  <div className="font-bold text-[#334155] dark:text-zinc-200">
                    {isKm ? 'ផ្ទៃខាងក្រោយពេញវេបសាយ' : 'Full-Page Background'}
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">{BACKGROUND_IMAGE_GUIDE.desktopSize}</div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#EFF6FF] px-3 font-bold text-[#0052CC] hover:bg-[#DBEAFE] dark:bg-blue-500/20 dark:text-blue-300">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingField === 'bg' ? '...' : isKm ? 'ដាក់រូបផ្ទៃខាងក្រោយ' : 'Upload BG'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleUploadImage('bg', e.target.files?.[0])}
                      />
                    </label>
                    {draft.backgroundImageUrl && (
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, backgroundImageUrl: '' }))}
                        className="cursor-pointer font-bold text-red-500 hover:underline"
                      >
                        {isKm ? 'លុប' : 'Clear'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="font-bold text-[#334155] dark:text-zinc-200">Telegram Handle</span>
                  <input
                    type="text"
                    value={draft.telegramHandle}
                    onChange={(e) => setDraft((prev) => ({ ...prev, telegramHandle: e.target.value }))}
                    placeholder="@lin_store"
                    className="min-h-[38px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-[#334155] dark:text-zinc-200">Telegram Link</span>
                  <input
                    type="url"
                    value={draft.telegramUrl}
                    onChange={(e) => setDraft((prev) => ({ ...prev, telegramUrl: e.target.value }))}
                    placeholder="https://t.me/lin_store"
                    className="min-h-[38px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
                  />
                </label>
              </div>

              {/* Feature Toggles */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                {(
                  [
                    ['showAnnouncements', isKm ? 'បង្ហាញ «ផ្សព្វផ្សាយ»' : 'Show Announcements'],
                    ['showTgMarket', isKm ? 'បង្ហាញ TG Gift & Fragment' : 'Show TG Market'],
                    ['showReviews', isKm ? 'បង្ហាញមតិ & កំពូលអ្នកទិញ' : 'Show Reviews'],
                    ['showSnow', isKm ? 'បង្ហាញព្រិលធ្លាក់' : 'Snow Effect'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 font-semibold text-[#334155] dark:border-[#334155] dark:text-zinc-200"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(draft[key])}
                      onChange={(e) => setDraft((prev) => ({ ...prev, [key]: e.target.checked }))}
                      className="h-4 w-4 accent-[#0066FF]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-[#242C3D]">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="min-h-[40px] cursor-pointer rounded-xl border border-[#CBD5E1] px-4 font-bold text-[#334155] dark:border-[#334155] dark:text-zinc-200"
                >
                  {isKm ? 'បោះបង់' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving || Boolean(uploadingField)}
                  className="min-h-[40px] cursor-pointer rounded-xl bg-[#0066FF] px-5 font-extrabold text-white shadow-sm hover:bg-[#0052CC] disabled:opacity-60"
                >
                  {saving ? (isKm ? 'កំពុងរក្សាទុក...' : 'Saving...') : editingIsCreate ? (isKm ? 'បង្កើតហាងឥឡូវ' : 'Create Store') : (isKm ? 'រក្សាទុក' : 'Save Changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
