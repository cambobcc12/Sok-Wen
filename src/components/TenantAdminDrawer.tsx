import React, { useState } from 'react';
import { ImagePlus, Save, Settings, Upload, X } from 'lucide-react';
import {
  BACKGROUND_IMAGE_GUIDE,
  STORE_TEMPLATES,
  WORDMARK_ANIMATIONS,
  compressImageFileForStore,
  getStoreTemplate,
  type TenantStoreConfig,
  type WordmarkAnimationId,
} from '../utils/tenantStores';
import { updateTenantStoreAsOwner } from '../utils/tenantStoresRepo';
import { TenantBrandLockup } from './BrandLogo';

interface TenantAdminDrawerProps {
  open: boolean;
  isKm: boolean;
  store: TenantStoreConfig;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const TenantAdminDrawer: React.FC<TenantAdminDrawerProps> = ({
  open,
  isKm,
  store,
  onClose,
  onToast,
}) => {
  const [draft, setDraft] = useState<TenantStoreConfig>(store);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'logo' | 'bg' | null>(null);

  if (!open) return null;

  const handleUpload = async (field: 'logo' | 'bg', file: File | undefined) => {
    if (!file) return;
    setUploading(field);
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
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Image too large.');
    } finally {
      setUploading(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateTenantStoreAsOwner(store.slug, {
        name: draft.name,
        tagline: draft.tagline,
        templateId: draft.templateId,
        wordmarkAnim: draft.wordmarkAnim,
        accentColor: draft.accentColor,
        secondaryColor: draft.secondaryColor,
        logoUrl: draft.logoUrl,
        backgroundImageUrl: draft.backgroundImageUrl,
        backgroundOverlayOpacity: draft.backgroundOverlayOpacity,
        telegramUrl: draft.telegramUrl,
        telegramHandle: draft.telegramHandle,
        showAnnouncements: draft.showAnnouncements,
        showTgMarket: draft.showTgMarket,
        showReviews: draft.showReviews,
        showSnow: draft.showSnow,
      });
      onToast(isKm ? 'បានរក្សាទុកការកំណត់ហាងរបស់អ្នក!' : 'Your store settings are saved!');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save store settings.');
    } finally {
      setSaving(false);
    }
  };

  const tpl = getStoreTemplate(draft.templateId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5" role="dialog" aria-modal="true">
      <div className="flex max-h-[90vh] w-full max-w-[540px] flex-col overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-2xl dark:border-[#2C354A] dark:bg-[#111622]">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 dark:border-[#242C3D]">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#0066FF]" />
            <h2 className="font-display text-base font-black text-[#0F172A] dark:text-white">
              {isKm ? 'គ្រប់គ្រងហាងរបស់អ្នក' : 'Manage Your Store'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 overflow-y-auto px-5 py-4 text-xs">
          <div
            style={{ backgroundColor: tpl.canvasBg }}
            className="flex min-h-[68px] items-center justify-center rounded-2xl border border-black/10 p-3"
          >
            <TenantBrandLockup
              name={draft.name || 'MY STORE'}
              logoUrl={draft.logoUrl}
              accentColor={draft.accentColor}
              animation={draft.wordmarkAnim}
            />
          </div>

          <label className="block space-y-1">
            <span className="font-bold text-[#334155] dark:text-zinc-200">{isKm ? 'ឈ្មោះហាង' : 'Store Name'}</span>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
              placeholder={isKm ? 'បញ្ចូលឈ្មោះហាងរបស់អ្នក' : 'Enter your store name'}
              className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="font-bold text-[#334155] dark:text-zinc-200">{isKm ? 'ម៉ូតពណ៌ហាង' : 'Theme'}</span>
              <select
                value={draft.templateId}
                onChange={(e) => {
                  const next = getStoreTemplate(e.target.value);
                  setDraft((prev) => ({
                    ...prev,
                    templateId: next.id,
                    accentColor: next.accentColor,
                    secondaryColor: next.secondaryColor,
                  }));
                }}
                className="min-h-[38px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
              >
                {STORE_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>{isKm ? t.nameKm : t.nameEn}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-bold text-[#334155] dark:text-zinc-200">{isKm ? 'ចលនាឈ្មោះហាង' : 'Animation'}</span>
              <select
                value={draft.wordmarkAnim}
                onChange={(e) => setDraft((prev) => ({ ...prev, wordmarkAnim: e.target.value as WordmarkAnimationId }))}
                className="min-h-[38px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
              >
                {WORDMARK_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>{isKm ? a.labelKm : a.labelEn}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 rounded-2xl border border-[#E2E8F0] p-3 dark:border-[#334155]">
              <div className="font-bold text-[#334155] dark:text-zinc-200">{isKm ? 'ឡូហ្គោហាង' : 'Store Logo'}</div>
              <div className="text-[10.5px] text-[#64748B]">{BACKGROUND_IMAGE_GUIDE.logoSize}</div>
              <div className="flex items-center gap-2">
                <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#EFF6FF] px-3 font-bold text-[#0052CC] dark:bg-blue-500/20 dark:text-blue-300">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploading === 'logo' ? '...' : isKm ? 'ប្ដូរ Logo' : 'Upload Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => void handleUpload('logo', e.target.files?.[0])}
                  />
                </label>
                {draft.logoUrl && (
                  <button type="button" onClick={() => setDraft((prev) => ({ ...prev, logoUrl: '' }))} className="cursor-pointer font-bold text-red-500">
                    {isKm ? 'លុប' : 'Clear'}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5 rounded-2xl border border-[#E2E8F0] p-3 dark:border-[#334155]">
              <div className="font-bold text-[#334155] dark:text-zinc-200">{isKm ? 'រូបផ្ទៃខាងក្រោយ' : 'Background'}</div>
              <div className="text-[10.5px] text-[#64748B]">{BACKGROUND_IMAGE_GUIDE.desktopSize}</div>
              <div className="flex items-center gap-2">
                <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#EFF6FF] px-3 font-bold text-[#0052CC] dark:bg-blue-500/20 dark:text-blue-300">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploading === 'bg' ? '...' : isKm ? 'ដាក់រូបផ្ទៃ' : 'Upload BG'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => void handleUpload('bg', e.target.files?.[0])}
                  />
                </label>
                {draft.backgroundImageUrl && (
                  <button type="button" onClick={() => setDraft((prev) => ({ ...prev, backgroundImageUrl: '' }))} className="cursor-pointer font-bold text-red-500">
                    {isKm ? 'លុប' : 'Clear'}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] p-2.5 text-[11px] text-[#475569] dark:bg-[#1B2231] dark:text-zinc-300">
            <ImagePlus className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
            <span>{BACKGROUND_IMAGE_GUIDE.mobileSafeNoteKm}</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="font-bold text-[#334155] dark:text-zinc-200">Telegram Handle</span>
              <input
                type="text"
                value={draft.telegramHandle}
                onChange={(e) => setDraft((prev) => ({ ...prev, telegramHandle: e.target.value }))}
                placeholder="@your_shop"
                className="min-h-[38px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-[#334155] dark:text-zinc-200">Telegram Link</span>
              <input
                type="url"
                value={draft.telegramUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, telegramUrl: e.target.value }))}
                placeholder="https://t.me/your_shop"
                className="min-h-[38px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#1B2231] dark:text-zinc-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['showAnnouncements', isKm ? 'បង្ហាញផ្សព្វផ្សាយ' : 'Announcements'],
                ['showTgMarket', isKm ? 'បង្ហាញ TG Gift' : 'TG Gift Market'],
                ['showReviews', isKm ? 'បង្ហាញមតិភ្ញៀវ' : 'Reviews'],
                ['showSnow', isKm ? 'ព្រិលធ្លាក់' : 'Snow'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 font-semibold text-[#334155] dark:border-[#334155] dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={Boolean(draft[k])}
                  onChange={(e) => setDraft((prev) => ({ ...prev, [k]: e.target.checked }))}
                  className="h-4 w-4 accent-[#0066FF]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-[#242C3D]">
            <button type="button" onClick={onClose} className="min-h-[40px] cursor-pointer rounded-xl border border-[#CBD5E1] px-4 font-bold text-[#334155] dark:border-[#334155] dark:text-zinc-200">
              {isKm ? 'បិទ' : 'Close'}
            </button>
            <button
              type="submit"
              disabled={saving || Boolean(uploading)}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0066FF] px-5 font-extrabold text-white hover:bg-[#0052CC] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? (isKm ? 'កំពុងរក្សាទុក...' : 'Saving...') : (isKm ? 'រក្សាទុក' : 'Save')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
