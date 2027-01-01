import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Gift, Heart, Loader2, Sparkles } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  exportGiftCardPng,
  getGiftCardThemeMeta,
  type GiftCardRecord,
  type GiftCardTheme,
} from '../utils/giftCard';
import { LuxuryGiftCardVisual } from './LuxuryGiftCardVisual';

interface GiftCardViewerProps {
  giftId: string;
  initialCard?: GiftCardRecord | null;
  isKm?: boolean;
}

const FLOATING_PETALS = [
  { left: '6%', delay: '0s', duration: '9.5s', size: 13 },
  { left: '16%', delay: '2.2s', duration: '12s', size: 10 },
  { left: '29%', delay: '1.1s', duration: '10.5s', size: 14 },
  { left: '44%', delay: '0.4s', duration: '11.5s', size: 11 },
  { left: '61%', delay: '2.8s', duration: '10s', size: 15 },
  { left: '75%', delay: '1.5s', duration: '9s', size: 12 },
  { left: '89%', delay: '3.2s', duration: '12.5s', size: 11 },
];

const SHIMMER_SPECKS = [
  { left: '12%', top: '18%', size: 4, delay: '0.2s' },
  { left: '26%', top: '74%', size: 5, delay: '1.1s' },
  { left: '48%', top: '12%', size: 3, delay: '0.7s' },
  { left: '71%', top: '24%', size: 5, delay: '1.6s' },
  { left: '84%', top: '68%', size: 4, delay: '0.4s' },
  { left: '91%', top: '38%', size: 3, delay: '2.1s' },
  { left: '18%', top: '46%', size: 3, delay: '1.8s' },
];

/**
 * Strictly isolated recipient-only view rendered for /?gift=<giftId> links.
 * Intentionally hides all storefront navigation, catalog, and top-up controls so
 * the recipient experiences ONLY the romantic gift card and heartfelt message.
 */
export const GiftCardViewer: React.FC<GiftCardViewerProps> = ({
  giftId,
  initialCard = null,
  isKm = true,
}) => {
  const [card, setCard] = useState<GiftCardRecord | null>(initialCard);
  const [loading, setLoading] = useState<boolean>(!initialCard);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [revealed, setRevealed] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [downloadingPng, setDownloadingPng] = useState<boolean>(false);

  useEffect(() => {
    if (initialCard && initialCard.id === giftId) {
      setCard(initialCard);
      setLoading(false);
      setNotFound(false);
      return;
    }

    let active = true;
    async function loadGift() {
      setLoading(true);
      setNotFound(false);

      // Primary source: Firestore (works on every phone, browser & domain)
      try {
        const snap = await getDoc(doc(db, 'giftCards', giftId));
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data();
          const rawTheme = String(data.theme ?? 'sakura');
          const theme: GiftCardTheme =
            rawTheme === 'velvet' || rawTheme === 'champagne' ? rawTheme : 'sakura';
          const rawMethod = String(data.paymentMethod ?? 'aba');
          const paymentMethod: 'khqr' | 'aba' | 'wallet' =
            rawMethod === 'khqr' || rawMethod === 'wallet' ? rawMethod : 'aba';
          const ts = data.createdAt?.toDate ? data.createdAt.toDate() : null;
          setCard({
            id: String(data.id ?? giftId),
            serviceId: String(data.serviceId ?? ''),
            serviceTitle: String(data.serviceTitle ?? ''),
            packageLabel: String(data.packageLabel ?? ''),
            amountUsd: Number(data.amountUsd ?? 0),
            senderName: String(data.senderName ?? ''),
            recipientName: String(data.recipientName ?? ''),
            recipientHandle: data.recipientHandle ? String(data.recipientHandle) : undefined,
            message: String(data.message ?? ''),
            theme,
            paymentMethod,
            paymentReference: data.paymentReference ? String(data.paymentReference) : undefined,
            createdAtIso: ts ? ts.toISOString() : undefined,
          });
          setLoading(false);
          return;
        }
      } catch (err) {
        console.error('Could not load gift card from Firestore:', err);
      }

      // Local backup fallback (only present on the creator's own device)
      try {
        const cached = window.localStorage.getItem(`sakura_gift_${giftId}`);
        if (cached && active) {
          const parsed = JSON.parse(cached) as GiftCardRecord;
          if (parsed && parsed.id === giftId) {
            setCard(parsed);
            setLoading(false);
            return;
          }
        }
      } catch {
        // ignore
      }

      if (active) {
        setNotFound(true);
        setLoading(false);
      }
    }

    void loadGift();
    return () => {
      active = false;
    };
  }, [giftId, initialCard]);

  const themeMeta = getGiftCardThemeMeta(card?.theme ?? 'sakura');
  const isDarkTheme = card?.theme === 'velvet';

  const bgClass = isDarkTheme
    ? 'bg-gradient-to-br from-[#1C0A15] via-[#341126] to-[#120714]'
    : card?.theme === 'champagne'
      ? 'bg-gradient-to-br from-[#FFFBF2] via-[#F7ECDA] to-[#FFF7EA]'
      : 'bg-gradient-to-br from-[#FFF1F7] via-[#FFE2EE] to-[#F8FAFC]';

  const handleCopyCode = async () => {
    if (!card) return;
    try {
      await navigator.clipboard.writeText(card.id);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      // ignore
    }
  };

  const handleDownloadPng = async () => {
    if (!card || downloadingPng) return;
    setDownloadingPng(true);
    try {
      const dataUrl = await exportGiftCardPng(card, isKm);
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `Sakura-Gift-${card.id}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      // ignore
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div
      className={`relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10 sm:px-6 ${bgClass}`}
    >
      {/* Subtle romantic radial glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 opacity-60 ${
          isDarkTheme
            ? 'bg-[radial-gradient(circle_at_50%_20%,rgba(255,146,193,0.22),transparent_58%)]'
            : 'bg-[radial-gradient(circle_at_50%_15%,rgba(255,107,172,0.22),transparent_60%)]'
        }`}
      />

      {/* Delicate floating sakura petals & golden shimmer dust */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {FLOATING_PETALS.map((petal, idx) => (
          <span
            key={idx}
            style={{
              left: petal.left,
              width: `${petal.size}px`,
              height: `${petal.size}px`,
              animationDelay: petal.delay,
              animationDuration: petal.duration,
            }}
            className="animate-petal-fall absolute -top-6 rounded-tl-full rounded-br-full bg-gradient-to-br from-[#FFC4DD] via-[#F985BA] to-[#0052CC]/75 opacity-70 blur-[0.25px]"
          />
        ))}
        {SHIMMER_SPECKS.map((s, idx) => (
          <span
            key={`s-${idx}`}
            style={{
              left: s.left,
              top: s.top,
              width: `${s.size}px`,
              height: `${s.size}px`,
              animationDelay: s.delay,
            }}
            className="animate-pulse absolute rounded-full bg-gradient-to-br from-[#FFF3C4] to-[#E5B84B] opacity-70 shadow-[0_0_12px_rgba(235,190,85,0.85)]"
          />
        ))}
      </div>

      <div className="relative z-10 w-full max-w-[660px]">
        {loading && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-[32px] border border-white/60 bg-white/80 p-12 text-center shadow-2xl backdrop-blur-xl">
            <Loader2 className="h-8 w-8 animate-spin text-[#0052CC]" />
            <p className="text-sm font-semibold text-[#334155]">
              {isKm ? 'កំពុងបើកកាតកាដូពិសេសរបស់អ្នក...' : 'Unwrapping your special gift...'}
            </p>
          </div>
        )}

        {!loading && notFound && (
          <div className="rounded-[32px] border border-[#E5E7EB] bg-white/92 p-10 text-center shadow-2xl backdrop-blur-xl">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0052CC]">
              <Gift className="h-7 w-7" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#0F172A]">
              {isKm ? 'រកមិនឃើញកាតកាដូនេះទេ' : 'Gift Card Not Found'}
            </h1>
            <p className="mt-2 text-sm text-[#475569]">
              {isKm
                ? 'សូមពិនិត្យលីងកាតកាដូឡើងវិញ ឬសុំអ្នកផ្ញើផ្ញើលីងពេញលេញឱ្យអ្នកម្តងទៀត។'
                : 'Please double-check your gift card link with the sender.'}
            </p>
          </div>
        )}

        {!loading && card && !revealed && (
          <div
            className={`relative mx-auto overflow-hidden rounded-[34px] border-2 p-8 text-center shadow-[0_38px_90px_-24px_rgba(15, 23, 42,0.52)] backdrop-blur-xl sm:p-11 ${
              isDarkTheme
                ? 'border-[#F7D794]/45 bg-gradient-to-br from-[#2B0C1F]/95 via-[#3B122A]/95 to-[#1E0816]/95 text-[#F8FAFC]'
                : card.theme === 'champagne'
                  ? 'border-[#D4B064]/70 bg-gradient-to-br from-[#FFFDF7] via-[#FBF1DF] to-[#FFF9EE] text-[#3B260C]'
                  : 'border-[#F0B6CE]/90 bg-gradient-to-br from-[#F8FAFC] via-[#FFEBF3] to-[#F8FAFC] text-[#0F172A]'
            }`}
          >
            {/* Double hairline foil frame inside envelope */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-3 rounded-[24px] border ${
                isDarkTheme
                  ? 'border-[#F7D794]/28'
                  : card.theme === 'champagne'
                    ? 'border-[#C99A3F]/35'
                    : 'border-[#DF84AC]/40'
              }`}
            />

            {/* Silk satin ribbon crosslines */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-1/2 w-[38px] -translate-x-1/2 opacity-22 ${
                isDarkTheme
                  ? 'bg-gradient-to-r from-transparent via-[#F7D794] to-transparent'
                  : card.theme === 'champagne'
                    ? 'bg-gradient-to-r from-transparent via-[#C99A3F] to-transparent'
                    : 'bg-gradient-to-r from-transparent via-[#E55B98] to-transparent'
              }`}
            />
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 top-[96px] h-[28px] opacity-18 ${
                isDarkTheme
                  ? 'bg-gradient-to-b from-transparent via-[#F7D794] to-transparent'
                  : card.theme === 'champagne'
                    ? 'bg-gradient-to-b from-transparent via-[#C99A3F] to-transparent'
                    : 'bg-gradient-to-b from-transparent via-[#E55B98] to-transparent'
              }`}
            />

            <div className="relative z-10">
              {/* Sculpted wax-seal heart button */}
              <button
                type="button"
                onClick={() => setRevealed(true)}
                aria-label={isKm ? 'បើកកាតកាដូ' : 'Break wax seal and open gift card'}
                className="group relative mx-auto flex h-24 w-24 cursor-pointer items-center justify-center rounded-full transition-transform duration-300 hover:scale-105 active:scale-95"
              >
                <span className="absolute inset-0 animate-ping rounded-full bg-[#E5A93D]/25" />
                <span className="absolute inset-0 rounded-full bg-gradient-to-br from-[#F7D794] via-[#C8933A] to-[#8C5E18] p-[3px] shadow-[0_18px_36px_-8px_rgba(155,18,76,0.55),inset_0_2px_4px_rgba(255,255,255,0.65)]">
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-[#B81458] via-[#9B104A] to-[#6E0A33] shadow-[inset_0_3px_8px_rgba(255,220,235,0.35),inset_0_-4px_10px_rgba(40,4,20,0.6)]">
                    <Heart className="h-9 w-9 fill-[#FFF3C4] text-[#FFF3C4] drop-shadow-[0_2px_6px_rgba(0,0,0,0.4)] transition-transform duration-300 group-hover:scale-110" />
                  </span>
                </span>
              </button>

              <div
                className={`mt-6 inline-flex items-center gap-1.5 rounded-full border px-4 py-1 text-xs font-bold ${
                  isDarkTheme
                    ? 'border-[#F7D794]/40 bg-[#1B0612]/60 text-[#FDE8B8]'
                    : card.theme === 'champagne'
                      ? 'border-[#CFA553]/60 bg-white/80 text-[#7C4F16]'
                      : 'border-[#F2B7CF] bg-white/85 text-[#9B124A]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{isKm ? 'ស្រោមសំបុត្រកាដូពិសេស' : 'Sealed Gift For You'}</span>
              </div>

              <h1 className="mt-4 font-display text-2xl font-bold sm:text-3xl">
                {isKm ? `សួស្តី ${card.recipientName}!` : `Dear ${card.recipientName}!`}
              </h1>
              <p
                className={`mx-auto mt-2 max-w-md text-sm leading-relaxed ${
                  isDarkTheme ? 'text-[#F2CBD9]' : card.theme === 'champagne' ? 'text-[#6F4B1E]' : 'text-[#475569]'
                }`}
              >
                {isKm ? (
                  <>
                    <strong className={isDarkTheme ? 'text-[#F9D69C]' : 'text-[#B81458]'}>{card.senderName}</strong>{' '}
                    បានផ្ញើកាតកាដូ <strong>{card.serviceTitle}</strong> និងសារផ្អែមល្ហែមមួយជូនអ្នក។
                  </>
                ) : (
                  <>
                    <strong className={isDarkTheme ? 'text-[#F9D69C]' : 'text-[#B81458]'}>{card.senderName}</strong>{' '}
                    sent you a <strong>{card.serviceTitle}</strong> gift card with a special note.
                  </>
                )}
              </p>

              <button
                type="button"
                onClick={() => setRevealed(true)}
                className={`mt-7 inline-flex min-h-[54px] cursor-pointer items-center justify-center gap-2.5 rounded-full px-9 text-base font-bold shadow-[0_16px_38px_-10px_rgba(184,20,88,0.6)] transition-all hover:-translate-y-0.5 hover:brightness-105 ${
                  isDarkTheme
                    ? 'bg-gradient-to-r from-[#F5C97B] via-[#E7A85C] to-[#F5C97B] text-[#2A0D1C]'
                    : 'btn-hd-primary text-white'
                }`}
              >
                <Sparkles className="h-5 w-5" />
                <span>{isKm ? 'ចុចបើកកាតកាដូ' : 'Open Your Gift Card'}</span>
              </button>
            </div>
          </div>
        )}

        {!loading && card && revealed && (
          <div className="animate-qr-pop space-y-5">
            {/* Romantic greeting header */}
            <div className="text-center">
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1 text-xs font-bold backdrop-blur-md ${
                  isDarkTheme
                    ? 'border-[#F4C2D7]/40 bg-[#0F172A]/70 text-[#FFE6F0]'
                    : 'border-[#F0C2D5] bg-white/85 text-[#9B124A]'
                }`}
              >
                <Heart className="h-3.5 w-3.5 fill-current" />
                <span>
                  {isKm ? `កាតកាដូជូន ${card.recipientName}` : `Gift Card for ${card.recipientName}`}
                </span>
              </div>
            </div>

            {/* Photorealistic HD Gift Card */}
            <LuxuryGiftCardVisual
              theme={card.theme}
              serviceTitle={card.serviceTitle}
              packageLabel={card.packageLabel}
              amountUsd={card.amountUsd}
              senderName={card.senderName}
              recipientName={card.recipientName}
              code={card.id}
              isKm={isKm}
            />

            {/* Heartfelt Message / Description card */}
            <div
              className={`rounded-[30px] border p-6 text-center shadow-[0_24px_60px_-24px_rgba(15, 23, 42,0.4)] backdrop-blur-xl sm:p-8 ${
                isDarkTheme
                  ? 'border-[#F0BDD2]/30 bg-[#260D1C]/82 text-[#F8FAFC]'
                  : card.theme === 'champagne'
                    ? 'border-[#E5C98B]/70 bg-[#FFFDF8]/92 text-[#3B260C]'
                    : 'border-[#E5E7EB] bg-white/92 text-[#0F172A]'
              }`}
            >
              <div
                className={`mx-auto mb-2.5 flex h-9 w-9 items-center justify-center rounded-full ${
                  isDarkTheme ? 'bg-[#FF6BAB]/25 text-[#FFC8E0]' : 'bg-[#EFF6FF] text-[#0052CC]'
                }`}
              >
                <Heart className="h-4 w-4 fill-current" />
              </div>

              <div
                className={`text-[11px] font-bold tracking-[0.16em] uppercase ${
                  isDarkTheme ? 'text-[#F6B7D3]' : card.theme === 'champagne' ? 'text-[#8C5B14]' : 'text-[#B81458]'
                }`}
              >
                {isKm ? `សារពី ${card.senderName}` : `A Note From ${card.senderName}`}
              </div>

              <p className="mx-auto mt-3 max-w-lg whitespace-pre-wrap text-base leading-[1.85] font-medium sm:text-lg">
                “{card.message}”
              </p>

              {/* Service & Gift Code row (strictly gift info, no store nav) */}
              <div
                className={`mt-6 flex flex-wrap items-center justify-center gap-3 border-t pt-5 ${
                  isDarkTheme ? 'border-white/15' : 'border-[#F1DCE6]'
                }`}
              >
                <div
                  className={`rounded-2xl border px-4 py-2 text-left text-xs ${
                    isDarkTheme
                      ? 'border-white/20 bg-white/8 text-[#FFEBF3]'
                      : 'border-[#F2D5E2] bg-[#F8FAFC] text-[#334155]'
                  }`}
                >
                  <div className="text-[10px] opacity-75">{isKm ? 'សេវាកម្មដែលបានជូន' : 'Gifted Service'}</div>
                  <div className="font-bold">
                    {card.serviceTitle} · {card.packageLabel}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void handleCopyCode();
                  }}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border px-4 py-2.5 font-mono text-xs font-bold transition-all hover:scale-[1.02] ${themeMeta.badgeClass}`}
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCode ? (isKm ? 'បានចម្លងកូដ!' : 'Copied!') : card.id}</span>
                </button>

                <button
                  type="button"
                  disabled={downloadingPng}
                  onClick={() => {
                    void handleDownloadPng();
                  }}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold transition-all hover:scale-[1.02] disabled:opacity-60 ${
                    isDarkTheme
                      ? 'border-[#F7D794]/50 bg-[#F7D794]/18 text-[#FFEBC2]'
                      : card.theme === 'champagne'
                        ? 'border-[#CFA553]/70 bg-[#FFF3D8] text-[#6F440D]'
                        : 'border-[#F0B6CE] bg-[#EFF6FF] text-[#9B124A]'
                  }`}
                >
                  {downloadingPng ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  <span>{isKm ? 'ទាញយករូបកាត HD' : 'Download PNG'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
