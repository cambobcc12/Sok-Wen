import React, { useCallback, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Gift,
  Heart,
  Loader2,
  Send,
  ShoppingBag,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  formatUsd,
  type OrderRecord,
  type PaymentMethodId,
  type ProductItem,
  type UserProfileData,
} from '../utils/storeLogic';
import {
  buildGiftCardShareUrl,
  exportGiftCardPng,
  generateGiftCardId,
  GIFT_CARD_THEMES,
  GIFT_MESSAGE_PRESETS_EN,
  GIFT_MESSAGE_PRESETS_KM,
  PUBLIC_STORE_ORIGIN,
  type GiftCardRecord,
  type GiftCardTheme,
} from '../utils/giftCard';
import { PaymentLogo } from './BrandLogo';
import { ProductArtwork } from './ProductArtwork';
import { LuxuryGiftCardVisual } from './LuxuryGiftCardVisual';
import { OrderReceiptView } from './OrderReceiptView';
import { QrPaymentOverlay, type KhqrOrderDraft } from './QrPaymentOverlay';

interface GiftCardStudioViewProps {
  services: ProductItem[];
  user: UserProfileData | null;
  isKm: boolean;
  onBack: () => void;
  onOpenGiftPreview: (card: GiftCardRecord) => void;
  onDeductWalletAndRecordOrder?: (order: {
    id: string;
    productId: string;
    productTitle: string;
    packageLabel: string;
    playerId: string;
    telegramUsername?: string;
    buyerName?: string;
    quantity: number;
    subtotalUsd: number;
    discountUsd: number;
    totalUsd: number;
    paymentMethod: PaymentMethodId;
    createdAt: string;
  }) => Promise<void>;
  onOpenLogin: () => void;
  onOpenDeposit: () => void;
  onOpenHistory?: () => void;
  onToast: (message: string) => void;
}

const BANK_METHODS: Array<{ id: Exclude<PaymentMethodId, 'wallet'>; name: string }> = [
  { id: 'aba', name: 'ABA QR / Pay' },
  { id: 'khqr', name: 'KHQR Bakong' },
];

export const GiftCardStudioView: React.FC<GiftCardStudioViewProps> = ({
  services,
  user,
  isKm,
  onBack,
  onOpenGiftPreview,
  onDeductWalletAndRecordOrder,
  onOpenLogin,
  onOpenDeposit,
  onOpenHistory,
  onToast,
}) => {
  const selectableServices = useMemo(
    () =>
      services.filter(
        (p) => !p.locked && !p.deleted && p.stockStatus === 'in_stock' && p.id !== 'love-gift-card' && p.packages.length > 0,
      ),
    [services],
  );

  const [step, setStep] = useState<'service' | 'customize' | 'done'>('service');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [theme, setTheme] = useState<GiftCardTheme>('sakura');
  const [senderName, setSenderName] = useState<string>(user?.displayName ?? '');
  const [recipientName, setRecipientName] = useState<string>('');
  const [recipientHandle, setRecipientHandle] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('aba');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [pendingGiftId, setPendingGiftId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdCard, setCreatedCard] = useState<GiftCardRecord | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const selectedService = useMemo(
    () => selectableServices.find((s) => s.id === selectedServiceId) ?? selectableServices[0],
    [selectableServices, selectedServiceId],
  );

  const selectedPackage = useMemo(() => {
    if (!selectedService) return null;
    return selectedService.packages.find((pkg) => pkg.id === selectedPackageId) ?? selectedService.packages[0];
  }, [selectedService, selectedPackageId]);

  const amountUsd = selectedPackage?.priceUsd ?? 0;
  const presets = isKm ? GIFT_MESSAGE_PRESETS_KM : GIFT_MESSAGE_PRESETS_EN;

  const handleChooseService = (service: ProductItem) => {
    setSelectedServiceId(service.id);
    const popular = service.packages.find((p) => p.popular) ?? service.packages[0];
    setSelectedPackageId(popular?.id ?? '');
    if (!senderName && user?.displayName) setSenderName(user.displayName);
    setErrorMsg(null);
    setStep('customize');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const khqrOrderDraft = useMemo<KhqrOrderDraft | undefined>(() => {
    if (!qrOpen || !pendingGiftId || !selectedService || !selectedPackage) return undefined;
    return {
      referenceId: pendingGiftId,
      amount: amountUsd,
      currency: 'USD',
      productTitle: `Gift Card · ${selectedService.title}`,
      packageLabel: `${selectedPackage.label} (For ${recipientName.trim() || 'Special One'})`,
      playerId: recipientHandle.trim() || recipientName.trim() || pendingGiftId,
      telegramUsername: recipientHandle.trim().startsWith('@')
        ? recipientHandle.trim()
        : user?.provider === 'telegram'
          ? user.email
          : '',
      buyerName: senderName.trim() || user?.displayName,
      quantity: 1,
    };
  }, [qrOpen, pendingGiftId, selectedService, selectedPackage, amountUsd, recipientName, recipientHandle, senderName, user]);

  const finalizeGiftCard = useCallback(
    async (giftId: string, paymentMeta?: { paymentId?: string; referenceId?: string }) => {
      if (!selectedService || !selectedPackage) return;
      const cleanSender = senderName.trim().slice(0, 80);
      const cleanRecipient = recipientName.trim().slice(0, 80);
      const cleanMessage = message.trim().slice(0, 500);
      const cleanHandle = recipientHandle.trim().slice(0, 80);

      const record: GiftCardRecord = {
        id: giftId,
        serviceId: selectedService.id,
        serviceTitle: selectedService.title.slice(0, 120),
        packageLabel: selectedPackage.label.slice(0, 120),
        amountUsd: Math.round(selectedPackage.priceUsd * 100) / 100,
        senderName: cleanSender,
        recipientName: cleanRecipient,
        ...(cleanHandle ? { recipientHandle: cleanHandle } : {}),
        message: cleanMessage,
        theme,
        paymentMethod,
        ...(paymentMeta?.paymentId ? { paymentReference: paymentMeta.paymentId.slice(0, 80) } : {}),
        createdAtIso: new Date().toISOString(),
      };

      // Save permanently to Firestore so share links work on every device/phone
      try {
        const firestorePayload: Record<string, unknown> = {
          id: record.id,
          serviceId: record.serviceId,
          serviceTitle: record.serviceTitle,
          packageLabel: record.packageLabel,
          amountUsd: record.amountUsd,
          senderName: record.senderName,
          recipientName: record.recipientName,
          message: record.message,
          theme: record.theme,
          paymentMethod: record.paymentMethod,
          createdAt: serverTimestamp(),
        };
        if (cleanHandle) firestorePayload.recipientHandle = cleanHandle;
        if (record.paymentReference) firestorePayload.paymentReference = record.paymentReference;
        await setDoc(doc(db, 'giftCards', record.id), firestorePayload);
      } catch (err) {
        console.error('Could not save gift card to Firestore:', err);
      }

      // Local backup cache on creator's browser for instant preview
      try {
        window.localStorage.setItem(`sakura_gift_${record.id}`, JSON.stringify(record));
      } catch {
        // ignore quota errors
      }

      // Also record normal order + deduct wallet if paying with Wallet & notify Telegram admin bot
      const nowLabel = new Date().toLocaleString(isKm ? 'km-KH' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: 'short',
      });
      const orderPayload: OrderRecord = {
        id: record.id,
        productId: selectedService.id,
        productTitle: `🎁 Gift Card · ${selectedService.title}`,
        packageLabel: `${selectedPackage.label} → ${cleanRecipient}`,
        playerId: cleanHandle || cleanRecipient,
        telegramUsername: cleanHandle.startsWith('@')
          ? cleanHandle
          : user?.provider === 'telegram'
            ? user.email
            : undefined,
        buyerName: cleanSender,
        quantity: 1,
        subtotalUsd: record.amountUsd,
        discountUsd: 0,
        totalUsd: record.amountUsd,
        paymentMethod,
        createdAt: nowLabel,
        status: 'pending',
      };

      if (onDeductWalletAndRecordOrder) {
        await onDeductWalletAndRecordOrder({
          id: orderPayload.id,
          productId: orderPayload.productId,
          productTitle: orderPayload.productTitle,
          packageLabel: orderPayload.packageLabel,
          playerId: orderPayload.playerId,
          telegramUsername: orderPayload.telegramUsername,
          buyerName: orderPayload.buyerName,
          quantity: orderPayload.quantity,
          subtotalUsd: orderPayload.subtotalUsd,
          discountUsd: orderPayload.discountUsd,
          totalUsd: orderPayload.totalUsd,
          paymentMethod: orderPayload.paymentMethod,
          createdAt: orderPayload.createdAt,
        });
      }

      setCreatedCard(record);
      setCreatedOrder(orderPayload);
      setQrOpen(false);
      setStep('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [selectedService, selectedPackage, senderName, recipientName, message, recipientHandle, theme, paymentMethod, onDeductWalletAndRecordOrder, isKm, user],
  );

  const handleProceedToPay = async () => {
    setErrorMsg(null);
    if (!selectedService || !selectedPackage) {
      setErrorMsg(isKm ? 'សូមជ្រើសរើសសេវាកម្ម និងកញ្ចប់ជាមុនសិន។' : 'Please choose a service and package.');
      return;
    }
    if (!senderName.trim()) {
      setErrorMsg(isKm ? 'សូមបញ្ចូលឈ្មោះអ្នកផ្ញើ។' : 'Please enter your name (From).');
      return;
    }
    if (!recipientName.trim()) {
      setErrorMsg(isKm ? 'សូមបញ្ចូលឈ្មោះសង្សារ ឬអ្នកទទួលកាដូ។' : 'Please enter the recipient name (To).');
      return;
    }
    if (message.trim().length < 2) {
      setErrorMsg(
        isKm
          ? 'សូមសរសេរសារ (Description) ផ្ញើទៅកាន់មនុស្សជាទីស្រឡាញ់របស់អ្នក។'
          : 'Please write a heartfelt message for your recipient.',
      );
      return;
    }

    const giftId = generateGiftCardId();
    setPendingGiftId(giftId);

    if (paymentMethod === 'wallet') {
      if (!user) {
        onOpenLogin();
        return;
      }
      if (user.walletBalanceUsd + 1e-6 < amountUsd) {
        setErrorMsg(
          isKm
            ? 'ទឹកប្រាក់ក្នុងកាបូបមិនគ្រប់គ្រាន់ទេ។ សូមបញ្ចូលប្រាក់បន្ថែម ឬរើស KHQR/ABA។'
            : 'Insufficient wallet balance. Please deposit or choose KHQR/ABA.',
        );
        return;
      }
      setSubmitting(true);
      try {
        await finalizeGiftCard(giftId);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setQrOpen(true);
  };

  const shareUrl = createdCard ? buildGiftCardShareUrl(createdCard.id) : '';

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      onToast(isKm ? 'បានចម្លងលីងកាតកាដូ! ផ្ញើឱ្យសង្សារបានភ្លាមៗ 💖' : 'Gift card link copied! Share it now 💖');
      window.setTimeout(() => setCopiedLink(false), 2600);
    } catch {
      onToast(shareUrl);
    }
  };

  const handleDownloadPng = async () => {
    if (!createdCard || downloadingPng) return;
    setDownloadingPng(true);
    try {
      const dataUrl = await exportGiftCardPng(createdCard, isKm);
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `Sakura-Gift-${createdCard.id}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      onToast(isKm ? 'បានទាញយករូបកាតកាដូ HD រួចរាល់! 💖' : 'HD gift card PNG downloaded! 💖');
    } catch {
      onToast(isKm ? 'មិនអាចទាញយករូបភាពបានទេ សូមព្យាយាមម្តងទៀត។' : 'Could not export image. Please try again.');
    } finally {
      setDownloadingPng(false);
    }
  };

  const telegramShareHref = createdCard
    ? `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(
        isKm
          ? `🎁 ${createdCard.senderName} បានផ្ញើកាតកាដូ ${createdCard.serviceTitle} (${createdCard.packageLabel}) ជូន ${createdCard.recipientName}! ចុចបើកមើលសារពិសេស 💖`
          : `🎁 ${createdCard.senderName} sent a ${createdCard.serviceTitle} (${createdCard.packageLabel}) Gift Card to ${createdCard.recipientName}! Open your surprise 💖`,
      )}`
    : '';

  return (
    <section className="mx-auto max-w-[1120px] px-4 pt-6 pb-16 sm:px-6">
      {/* Top back bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (step === 'customize') {
              setStep('service');
            } else {
              onBack();
            }
          }}
          className="btn-glass-top inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-2xl px-4 text-sm font-bold text-[#1E3A8A]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{step === 'customize' ? (isKm ? 'ប្តូរសេវាកម្ម' : 'Change service') : isKm ? 'ត្រឡប់ទំព័រដើម' : 'Back to store'}</span>
        </button>

        <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white/85 px-4 py-1.5 text-xs font-bold text-[#9B124A]">
          <Heart className="h-3.5 w-3.5 fill-current" />
          <span>
            {step === 'service'
              ? isKm ? 'ជំហាន 1/3 · ជ្រើសសេវាកម្ម' : 'Step 1/3 · Choose Service'
              : step === 'customize'
                ? isKm ? 'ជំហាន 2/3 · រចនាកាត & សរសេរសារ' : 'Step 2/3 · Design & Message'
                : isKm ? 'រួចរាល់ · ចែករំលែកលីង!' : 'Ready · Share Link!'}
          </span>
        </div>
      </div>

      {/* STEP 1: CHOOSE WHICH SERVICE TO GIFT */}
      {step === 'service' && (
        <div className="space-y-6">
          <div className="relative overflow-hidden rounded-[30px] border border-[#E5E7EB] bg-gradient-to-br from-[#F1F5F9] via-[#FFE6F0] to-[#F8FAFC] p-6 text-center shadow-[0_18px_45px_-26px_rgba(15, 23, 42,0.3)] sm:p-8">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF5CA1] to-[#0052CC] text-white shadow-lg">
              <Gift className="h-7 w-7" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0F172A] sm:text-3xl">
              {isKm ? 'តើអ្នកចង់ទិញកាដូក្នុងសេវាកម្មមួយណា?' : 'Which service would you like to gift?'}
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#475569]">
              {isKm
                ? 'ជ្រើសរើសសេវាកម្មខាងក្រោម (Telegram, TikTok, ហ្គេម ឬកម្មវិធីប្រូ) រួចរចនាកាតកាដូដ៏ស្រស់ស្អាត និងសរសេរសារផ្ញើជូនសង្សារ ឬមនុស្សជាទីស្រឡាញ់របស់អ្នក។'
                : 'Pick any service below (Telegram, TikTok, games, or pro apps), design a luxury gift card, write a heartfelt note, and share a private gift link!'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
            {selectableServices.map((svc) => {
              const lowest = svc.packages.reduce((min, p) => (p.priceUsd < min ? p.priceUsd : min), svc.packages[0].priceUsd);
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => handleChooseService(svc)}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-[24px] border border-[#E5E7EB] bg-white p-3 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#E55B98] hover:shadow-[0_18px_36px_-18px_rgba(15, 23, 42,0.38)]"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F1F5F9]">
                    <ProductArtwork product={svc} compact />
                    <div className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[#0052CC] shadow-sm">
                      <Gift className="h-3.5 w-3.5" />
                    </div>
                  </div>
                  <div className="mt-3 line-clamp-1 font-display text-sm font-bold text-[#0F172A]">
                    {svc.title}
                  </div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-[#64748B]">
                    {svc.packages.length} {isKm ? 'កញ្ចប់' : 'packages'} · {isKm ? 'ចាប់ពី' : 'from'} {formatUsd(lowest)}
                  </div>
                  <div className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-[#0052CC]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{isKm ? 'រើសធ្វើជាកាដូ' : 'Gift this'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 2: CUSTOMIZE CARD + PACKAGE + LOVE NOTE + PAY */}
      {step === 'customize' && selectedService && selectedPackage && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left sticky live card preview */}
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-24 space-y-4">
              <LuxuryGiftCardVisual
                theme={theme}
                serviceTitle={selectedService.title}
                packageLabel={selectedPackage.label}
                amountUsd={amountUsd}
                senderName={senderName}
                recipientName={recipientName}
                isKm={isKm}
                compact
              />

              {/* Theme picker */}
              <div className="rounded-[24px] border border-[#E5E7EB] bg-white p-4">
                <div className="mb-2.5 text-xs font-bold text-[#334155]">
                  {isKm ? 'ជ្រើសរើសម៉ូដកាតកាដូ' : 'Choose Card Design'}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {GIFT_CARD_THEMES.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      className={`group overflow-hidden rounded-2xl border-2 p-1 text-center transition-all cursor-pointer ${
                        theme === opt.id
                          ? 'border-[#D11665] shadow-md'
                          : 'border-transparent hover:border-[#F0BBD1]'
                      }`}
                    >
                      <div className="aspect-[16/9] w-full overflow-hidden rounded-xl">
                        <img src={opt.imageUrl} alt="" className="h-full w-full object-cover" />
                      </div>
                      <div className="mt-1 text-[10px] font-bold text-[#4D2438]">
                        {isKm ? opt.labelKm : opt.labelEn}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Message preview under card */}
              {message.trim() && (
                <div className="rounded-[24px] border border-[#E5E7EB] bg-[#FFFFFF] p-4 text-center">
                  <div className="text-[10px] font-bold tracking-[0.14em] text-[#B81458] uppercase">
                    {isKm ? 'មើលសារជាមុន' : 'Message Preview'}
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#3D1B2C]">
                    “{message.trim()}”
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right customization form */}
          <div className="space-y-5 lg:col-span-7">
            {/* Package value selector */}
            <div className="rounded-[28px] border border-[#E5E7EB] bg-white p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  1. {isKm ? `ជ្រើសតម្លៃកញ្ចប់ (${selectedService.title})` : `Choose Package (${selectedService.title})`}
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {selectedService.packages.map((pkg) => {
                  const active = pkg.id === selectedPackage.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.id)}
                      className={`cursor-pointer rounded-2xl border p-3 text-left transition-all ${
                        active
                          ? 'border-[#D11665] bg-gradient-to-br from-[#EFF6FF] to-[#FFE2EE] shadow-sm'
                          : 'border-[#F0D0DF] bg-[#FFFFFF] hover:border-[#E798BA]'
                      }`}
                    >
                      <div className="line-clamp-2 text-xs font-bold text-[#0F172A]">{pkg.label}</div>
                      <div className="mt-1 font-display text-base font-bold text-[#0052CC]">
                        {formatUsd(pkg.priceUsd)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Names + heartfelt message */}
            <div className="space-y-4 rounded-[28px] border border-[#E5E7EB] bg-white p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                2. {isKm ? 'ព័ត៌មានអ្នកផ្ញើ & សារជូនសង្សារ' : 'Sender Info & Your Love Note'}
              </h2>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ឈ្មោះអ្នកផ្ញើ (ពី) *' : 'Your Name (From) *'}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder={isKm ? 'ឧ. សុខា / បង' : 'e.g. Sokha'}
                    className="min-h-[44px] w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm text-[#0F172A] focus:border-[#D11665] focus:outline-none focus:ring-2 focus:ring-[#D11665]/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {isKm ? 'ឈ្មោះសង្សារ ឬអ្នកទទួល (ជូន) *' : 'Recipient Name (To) *'}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder={isKm ? 'ឧ. ដារ៉ា / អូនសម្លាញ់' : 'e.g. Dara / My Love'}
                    className="min-h-[44px] w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm text-[#0F172A] focus:border-[#D11665] focus:outline-none focus:ring-2 focus:ring-[#D11665]/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {isKm ? 'Telegram @username ឬ ID អ្នកទទួល (សម្រាប់ហាងបញ្ជូនកាដូ)' : 'Recipient Telegram @username / Game ID (for delivery)'}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={recipientHandle}
                  onChange={(e) => setRecipientHandle(e.target.value)}
                  placeholder={isKm ? 'ឧ. @username ឬ Player ID' : 'e.g. @username or Player ID'}
                  className="min-h-[44px] w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 font-mono text-sm text-[#0F172A] focus:border-[#D11665] focus:outline-none focus:ring-2 focus:ring-[#D11665]/15"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#334155]">
                    {isKm ? 'សារផ្ញើជូន (Description) *' : 'Heartfelt Message (Description) *'}
                  </label>
                  <span className="text-[11px] text-[#64748B]">{message.length}/500</span>
                </div>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    isKm
                      ? 'សរសេរពាក្យផ្អែមល្ហែម ឬសារពិសេសផ្ញើទៅសង្សាររបស់អ្នក...'
                      : 'Write a sweet message for your special someone...'
                  }
                  className="w-full resize-none rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 text-sm leading-relaxed text-[#0F172A] focus:border-[#D11665] focus:outline-none focus:ring-2 focus:ring-[#D11665]/15"
                />

                {/* Quick preset love notes */}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {presets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMessage(preset)}
                      className="cursor-pointer rounded-full border border-[#F0C9DA] bg-[#F8FAFC] px-3 py-1 text-[11px] font-medium text-[#1E40AF] transition-colors hover:bg-[#FFE3EE]"
                    >
                      + {preset.slice(0, 26)}…
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Payment method */}
            <div className="space-y-3 rounded-[28px] border border-[#E5E7EB] bg-white p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                3. {isKm ? 'ជ្រើសវិធីទូទាត់ប្រាក់' : 'Choose Payment Method'}
              </h2>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {BANK_METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`flex min-h-[54px] cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 transition-all ${
                      paymentMethod === m.id
                        ? 'border-[#D11665] bg-[#EFF6FF] shadow-sm'
                        : 'border-[#F0D0DF] bg-[#FFFFFF]'
                    }`}
                  >
                    <PaymentLogo method={m.id} className="h-6" />
                    <span className="text-xs font-bold text-[#0F172A]">{m.name}</span>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      onOpenLogin();
                      return;
                    }
                    setPaymentMethod('wallet');
                  }}
                  className={`flex min-h-[54px] cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3.5 transition-all ${
                    paymentMethod === 'wallet'
                      ? 'border-[#D11665] bg-[#EFF6FF] shadow-sm'
                      : 'border-[#F0D0DF] bg-[#FFFFFF]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-[#0052CC]" />
                    <span className="text-xs font-bold text-[#0F172A]">
                      {isKm ? 'កាបូប' : 'Wallet'}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-[#0052CC]">
                    {user ? formatUsd(user.walletBalanceUsd) : isKm ? 'ចូល' : 'Login'}
                  </span>
                </button>
              </div>

              {paymentMethod === 'wallet' && user && user.walletBalanceUsd < amountUsd && (
                <button
                  type="button"
                  onClick={onOpenDeposit}
                  className="cursor-pointer text-xs font-bold text-[#0052CC] hover:underline"
                >
                  {isKm ? '+ បញ្ចូលប្រាក់ក្នុងកាបូបបន្ថែម' : '+ Deposit funds into Wallet'}
                </button>
              )}

              {errorMsg && (
                <p className="rounded-xl bg-[#FFF0F0] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                  {errorMsg}
                </p>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  void handleProceedToPay();
                }}
                className="btn-hd-primary inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-bold text-white disabled:opacity-60"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>
                  {isKm
                    ? `ទូទាត់ ${formatUsd(amountUsd)} & បង្កើតកាតកាដូ`
                    : `Pay ${formatUsd(amountUsd)} & Create Gift Card`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: UNIFIED RECEIPT + LUXURY GIFT CARD SHARE SECTION */}
      {step === 'done' && createdCard && createdOrder && (
        <OrderReceiptView
          order={createdOrder}
          liveStatus="pending"
          isKm={isKm}
          onOpenHistory={onOpenHistory}
          onBack={onBack}
          extraSection={
            <div className="mt-5 space-y-4 border-t border-dashed border-[#E5E7EB] pt-5 text-left">
              <div className="text-center text-xs font-bold text-[#1E40AF]">
                {isKm
                  ? 'កាតកាដូ និងលីងផ្ញើជូនអ្នកពិសេសរបស់អ្នក'
                  : 'Your Luxury Gift Card & Share Link'}
              </div>

              <LuxuryGiftCardVisual
                theme={createdCard.theme}
                serviceTitle={createdCard.serviceTitle}
                packageLabel={createdCard.packageLabel}
                amountUsd={createdCard.amountUsd}
                senderName={createdCard.senderName}
                recipientName={createdCard.recipientName}
                code={createdCard.id}
                isKm={isKm}
              />

              <div className="rounded-2xl border border-[#F3D1DF] bg-[#F8FAFC] p-3.5">
                <div className="text-[10px] font-bold tracking-[0.14em] text-[#B81458] uppercase">
                  {isKm ? 'សារផ្ញើជូន (Description)' : 'Your Message'}
                </div>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#3D1B2C]">
                  “{createdCard.message}”
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 font-mono text-xs text-[#4D2438]"
                />
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyShareLink();
                  }}
                  className="btn-hd-primary inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>
                    {copiedLink ? (isKm ? 'បានចម្លង!' : 'Copied!') : isKm ? 'ចម្លងលីង' : 'Copy Link'}
                  </span>
                </button>
              </div>

              <p className="text-[11px] text-[#64748B]">
                {isKm
                  ? `លីងផ្ញើចូលផ្ទាល់ទៅវេបសាយពិត (${PUBLIC_STORE_ORIGIN.replace(/^https?:\/\//, '')})`
                  : `Share link points directly to your live site (${PUBLIC_STORE_ORIGIN.replace(/^https?:\/\//, '')})`}
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={downloadingPng}
                  onClick={() => {
                    void handleDownloadPng();
                  }}
                  className="btn-hd-secondary inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-bold text-[#1E3A8A] disabled:opacity-60"
                >
                  {downloadingPng ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  <span>{isKm ? 'ទាញយក PNG' : 'Download PNG'}</span>
                </button>
                <a
                  href={telegramShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#229ED9] px-3 text-[11px] font-bold text-white shadow-sm hover:brightness-105"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isKm ? 'ផ្ញើ Telegram' : 'Share Telegram'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => onOpenGiftPreview(createdCard)}
                  className="btn-hd-secondary inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-bold text-[#1E3A8A]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{isKm ? 'មើលទម្រង់' : 'Preview'}</span>
                </button>
              </div>
            </div>
          }
        />
      )}

      {/* Real KHQRPay Overlay */}
      <QrPaymentOverlay
        open={qrOpen && paymentMethod !== 'wallet'}
        seed={`gift-${pendingGiftId}-${amountUsd}`}
        amountText={formatUsd(amountUsd)}
        merchant="Sakura Gift Card"
        method={paymentMethod === 'khqr' ? 'khqr' : 'aba'}
        title={isKm ? 'ស្កេន QR ដើម្បីទូទាត់កាតកាដូ' : 'Scan QR to Pay Gift Card'}
        hint={
          isKm
            ? 'ស្កេនទូទាត់រួច កាតកាដូដ៏ស្រស់ស្អាត និងលីងចែករំលែកនឹងបង្ហាញភ្លាមៗ'
            : 'Once paid, your luxury gift card & private share link will appear instantly.'
        }
        cancelLabel={isKm ? 'បោះបង់' : 'Cancel'}
        confirmLabel={isKm ? 'បញ្ជាក់បង់រួច' : 'Confirm Paid'}
        submitting={submitting}
        isKm={isKm}
        orderDraft={khqrOrderDraft}
        onCancel={() => setQrOpen(false)}
        onConfirm={(meta) => {
          if (pendingGiftId) {
            void finalizeGiftCard(pendingGiftId, meta);
          }
        }}
      />
    </section>
  );
};
