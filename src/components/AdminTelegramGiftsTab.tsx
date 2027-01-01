import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  Loader2,
  Plus,
  SearchCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  formatUsd,
  type CustomTelegramGift,
  type SiteConfig,
} from '../utils/storeLogic';
import { TelegramGiftBackdrop, TelegramGiftMedia } from './TelegramGiftMedia';

interface AdminTelegramGiftsTabProps {
  siteConfig: SiteConfig;
  isKm: boolean;
  saving?: boolean;
  onSaveSiteConfig: (next: SiteConfig) => Promise<boolean>;
}

interface LookupDraft {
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
  backdropCenterColor?: string;
  backdropEdgeColor?: string;
  backdropPatternColor?: string;
  backdropTextColor?: string;
  backdropPatternUrl?: string;
}

interface BackdropState {
  backdropCenterColor?: string;
  backdropEdgeColor?: string;
  backdropPatternColor?: string;
  backdropTextColor?: string;
  backdropPatternUrl?: string;
  fullAnimationUrl?: string;
  fullThumbUrl?: string;
}

export const AdminTelegramGiftsTab: React.FC<AdminTelegramGiftsTabProps> = ({
  siteConfig,
  isKm,
  saving = false,
  onSaveSiteConfig,
}) => {
  const [inputCode, setInputCode] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [previewDraft, setPreviewDraft] = useState<LookupDraft | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [liveBackdrops, setLiveBackdrops] = useState<Record<string, BackdropState>>({});
  const requestedBackdropsRef = useRef<Set<string>>(new Set());

  const customGifts = siteConfig.customTelegramGifts ?? [];

  useEffect(() => {
    const missing = customGifts.filter(
      (g) =>
        g.kind === 'nft_gift' &&
        !g.animationUrl?.includes('.lottie.json') &&
        !requestedBackdropsRef.current.has(g.id) &&
        (g.sourceUrl || g.inputCode),
    );
    if (missing.length === 0) return;

    let cancelled = false;
    for (const gift of missing) {
      requestedBackdropsRef.current.add(gift.id);
      const source = gift.sourceUrl || gift.inputCode;
      void fetch(`/api/telegram/nft-backdrop?source=${encodeURIComponent(source)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: ({ ok?: boolean } & BackdropState) | null) => {
          if (cancelled || !data?.ok) return;
          setLiveBackdrops((prev) => ({
            ...prev,
            [gift.id]: {
              backdropCenterColor: data.backdropCenterColor,
              backdropEdgeColor: data.backdropEdgeColor,
              backdropPatternColor: data.backdropPatternColor,
              backdropTextColor: data.backdropTextColor,
              backdropPatternUrl: data.backdropPatternUrl,
              fullAnimationUrl: data.fullAnimationUrl,
              fullThumbUrl: data.fullThumbUrl,
            },
          }));
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [customGifts]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputCode.trim();
    if (!trimmed) return;

    setLookingUp(true);
    setLookupError(null);
    setPreviewDraft(null);

    try {
      const idToken = (await auth.currentUser?.getIdToken()) ?? '';
      const res = await fetch('/api/telegram/lookup-gift', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({ input: trimmed }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        gift?: LookupDraft;
        messageKm?: string;
        messageEn?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.gift) {
        setLookupError(
          (isKm ? data.messageKm : data.messageEn) ??
            data.error ??
            (isKm
              ? 'រកមិនឃើញ Gift នេះទេ។ សូមពិនិត្យលេខកូដ Gift ID ឬលីង t.me/nft/... ឡើងវិញ។'
              : 'Could not find this Telegram Gift. Check the ID or t.me/nft/... link.'),
        );
        return;
      }

      setPreviewDraft(data.gift);
      setCustomTitle(data.gift.title);
      setCustomPrice(String(data.gift.suggestedPriceUsd.toFixed(2)));
    } catch {
      setLookupError(
        isKm
          ? 'មិនអាចភ្ជាប់ទៅ Server បានទេ។ សូមសាកម្តងទៀត។'
          : 'Could not reach server. Please retry.',
      );
    } finally {
      setLookingUp(false);
    }
  };

  const handleAddGift = async () => {
    if (!previewDraft) return;
    const price = Math.max(0.01, Math.min(10000, Number(customPrice) || previewDraft.suggestedPriceUsd));

    const entry: CustomTelegramGift = {
      id: previewDraft.id,
      inputCode: previewDraft.inputCode,
      kind: previewDraft.kind,
      title: (customTitle.trim() || previewDraft.title).slice(0, 100),
      emoji: previewDraft.emoji,
      priceUsd: Math.round(price * 100) / 100,
      stars: previewDraft.stars,
      animationUrl: previewDraft.animationUrl,
      animationFormat: previewDraft.animationFormat,
      thumbUrl: previewDraft.thumbUrl,
      sourceUrl: previewDraft.sourceUrl,
      attributes: previewDraft.attributes,
      backdropCenterColor: previewDraft.backdropCenterColor,
      backdropEdgeColor: previewDraft.backdropEdgeColor,
      backdropPatternColor: previewDraft.backdropPatternColor,
      backdropTextColor: previewDraft.backdropTextColor,
      backdropPatternUrl: previewDraft.backdropPatternUrl,
      active: true,
    };

    const nextList = [
      entry,
      ...customGifts.filter((g) => g.id !== entry.id),
    ].slice(0, 50);

    const ok = await onSaveSiteConfig({
      ...siteConfig,
      customTelegramGifts: nextList,
    });
    if (ok) {
      setPreviewDraft(null);
      setInputCode('');
      setCustomTitle('');
      setCustomPrice('');
    }
  };

  const handleToggleActive = async (id: string) => {
    const nextList = customGifts.map((g) =>
      g.id === id ? { ...g, active: !g.active } : g,
    );
    await onSaveSiteConfig({
      ...siteConfig,
      customTelegramGifts: nextList,
    });
  };

  const handleDelete = async (id: string) => {
    const nextList = customGifts.filter((g) => g.id !== id);
    await onSaveSiteConfig({
      ...siteConfig,
      customTelegramGifts: nextList,
    });
  };

  return (
    <div className="mt-6 space-y-6">
      {/* Add by Gift ID or t.me/nft/ Link */}
      <div className="rounded-[26px] border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] via-white to-[#F8FAFC] p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0EA5E9] to-[#0284C7] text-white shadow-sm">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0C4A6E]">
              {isKm
                ? 'បញ្ចូល Telegram Gift មានចលនាផ្ទាល់ (Gift ID / Link)'
                : 'Import Live Animated Telegram Gift'}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#475569]">
              {isKm
                ? 'បិទភ្ជាប់លេខកូដ Gift ID ពី Telegram (ឧ. 5170145012310081615) ឬលីង Collectible NFT Gift (ឧ. https://t.me/nft/PlushPepe-1) វានឹងទាញរូបមានចលនាពិត (.tgs / .webm) មកបង្ហាញភ្លាមៗ!'
                : 'Paste a Telegram Gift ID (e.g. 5170145012310081615) or a collectible link (e.g. https://t.me/nft/PlushPepe-1) to pull the exact animated gift artwork (.tgs / .webm).'}
            </p>
          </div>
        </div>

        <form onSubmit={handleLookup} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value)}
            placeholder={
              isKm
                ? '5170145012310081615 ឬ https://t.me/nft/PlushPepe-1'
                : '5170145012310081615 or https://t.me/nft/PlushPepe-1'
            }
            className="min-h-[44px] flex-1 rounded-xl border border-[#7DD3FC] bg-white px-4 font-mono text-sm text-[#0F172A] placeholder:font-sans placeholder:text-[#94A3B8] focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
          />
          <button
            type="submit"
            disabled={lookingUp}
            className="btn-hd-primary inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-xs font-bold text-white disabled:opacity-60"
          >
            {lookingUp ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <SearchCheck className="h-4 w-4" />
            )}
            <span>{isKm ? 'ទាញរូបមានចលនា' : 'Fetch Animated Gift'}</span>
          </button>
        </form>

        {lookupError && (
          <div className="mt-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]">
            {lookupError}
          </div>
        )}

        {/* Live Animated Preview Before Saving */}
        {previewDraft && (
          <div className="mt-5 grid grid-cols-1 items-center gap-5 rounded-2xl border-2 border-[#7DD3FC] bg-white p-4 shadow-sm sm:grid-cols-12 sm:p-5">
            <div className="flex flex-col items-center justify-center sm:col-span-4">
              {(() => {
                const isFull = Boolean(previewDraft.animationUrl?.includes('.lottie.json'));
                return (
                  <TelegramGiftBackdrop
                    centerColor={isFull ? null : previewDraft.backdropCenterColor}
                    edgeColor={isFull ? null : previewDraft.backdropEdgeColor}
                    patternColor={previewDraft.backdropPatternColor}
                    patternUrl={previewDraft.backdropPatternUrl}
                    className={`h-40 w-40 rounded-2xl shadow-inner ${isFull ? 'p-0' : 'p-3'}`}
                  >
                    <TelegramGiftMedia
                      animationUrl={previewDraft.animationUrl}
                      animationFormat={previewDraft.animationFormat}
                      thumbUrl={previewDraft.thumbUrl}
                      emoji={previewDraft.emoji}
                      alt={previewDraft.title}
                    />
                  </TelegramGiftBackdrop>
                );
              })()}
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-bold text-[#0369A1]">
                <Sparkles className="h-3 w-3" />
                <span>
                  {previewDraft.animationFormat === 'tgs'
                    ? isKm ? 'រូបមានចលនា (.tgs)' : 'Live Lottie (.tgs)'
                    : previewDraft.animationFormat === 'webm'
                      ? isKm ? 'វីដេអូមានចលនា (.webm)' : 'Live Video (.webm)'
                      : isKm ? 'រូបភាពច្បាស់' : 'HD Image'}
                </span>
              </span>
            </div>

            <div className="space-y-3 sm:col-span-8">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0E7250]">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {isKm
                    ? 'ទាញរូប Gift មានចលនាពិតពី Telegram បានជោគជ័យ!'
                    : 'Fetched real animated Telegram gift!'}
                </span>
              </div>

              {previewDraft.attributes && (
                <div className="rounded-xl bg-[#F0F9FF] px-3 py-1.5 text-[11px] font-medium text-[#0369A1]">
                  {previewDraft.attributes}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#475569]">
                    {isKm ? 'ឈ្មោះបង្ហាញលើវេបសាយ' : 'Display Title'}
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#475569]">
                    {isKm ? 'តម្លៃលក់ (USD)' : 'Selling Price (USD)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] px-3 font-display text-sm font-bold text-[#0052CC] focus:border-[#0284C7] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAddGift()}
                className="btn-hd-primary inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-bold text-white disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {isKm
                    ? 'រក្សាទុកដាក់បង្ហាញលើទំព័រ Telegram Gifts'
                    : 'Save to Telegram Gifts Storefront'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Saved Custom Telegram Gifts List */}
      <div>
        <h3 className="mb-3 font-display text-base font-bold text-[#0F172A]">
          {isKm
            ? `Telegram Gifts ដែលបងបានបញ្ចូល (${customGifts.length})`
            : `Imported Telegram Gifts (${customGifts.length})`}
        </h3>

        {customGifts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#BAE6FD] bg-white p-8 text-center text-xs text-[#64748B]">
            {isKm
              ? 'មិនទាន់មាន Gift ដែលបងបញ្ចូលដោយដៃទេ — សូមបិទភ្ជាប់ Gift ID ឬលីង t.me/nft/... ខាងលើ។'
              : 'No custom imported gifts yet — paste a Gift ID or t.me/nft/... link above.'}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {customGifts.map((gift) => {
              const hydrated = liveBackdrops[gift.id];
              const effectiveAnimUrl = hydrated?.fullAnimationUrl ?? gift.animationUrl;
              const effectiveAnimFormat = hydrated?.fullAnimationUrl
                ? 'tgs'
                : gift.animationFormat;
              const effectiveThumbUrl = hydrated?.fullThumbUrl ?? gift.thumbUrl;
              const isFull = Boolean(effectiveAnimUrl?.includes('.lottie.json'));
              return (
              <div
                key={gift.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-3.5 shadow-xs ${
                  gift.active ? 'border-[#7DD3FC]' : 'border-[#E2E8F0] opacity-60'
                }`}
              >
                <div>
                  <TelegramGiftBackdrop
                    centerColor={isFull ? null : (gift.backdropCenterColor ?? hydrated?.backdropCenterColor)}
                    edgeColor={isFull ? null : (gift.backdropEdgeColor ?? hydrated?.backdropEdgeColor)}
                    patternColor={gift.backdropPatternColor ?? hydrated?.backdropPatternColor}
                    patternUrl={gift.backdropPatternUrl ?? hydrated?.backdropPatternUrl}
                    className={`aspect-square rounded-xl ${isFull ? 'p-0' : 'p-3'}`}
                  >
                    <TelegramGiftMedia
                      animationUrl={effectiveAnimUrl}
                      animationFormat={effectiveAnimFormat}
                      thumbUrl={effectiveThumbUrl}
                      emoji={gift.emoji}
                      alt={gift.title}
                    />
                  </TelegramGiftBackdrop>
                  <div className="mt-2.5 line-clamp-2 text-xs font-bold text-[#0C4A6E]">
                    {gift.title}
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="font-display text-sm font-extrabold text-[#0052CC]">
                      {formatUsd(gift.priceUsd)}
                    </span>
                    <span className="rounded bg-[#E0F2FE] px-1.5 py-0.5 text-[9px] font-bold text-[#0369A1]">
                      {gift.kind === 'nft_gift' ? 'NFT' : `${gift.stars ?? ''} ⭐`}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleToggleActive(gift.id)}
                    className="btn-hd-secondary inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl text-[11px] font-bold text-[#0C4A6E]"
                  >
                    {gift.active ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>{isKm ? 'បង្ហាញ' : 'Shown'}</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>{isKm ? 'លាក់' : 'Hidden'}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDelete(gift.id)}
                    aria-label={isKm ? 'លុប' : 'Delete'}
                    title={isKm ? 'លុប' : 'Delete'}
                    className="inline-flex min-h-[34px] w-9 cursor-pointer items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
