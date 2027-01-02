import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Megaphone,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  normalizeSystemNotice,
  sanitizeNoticeImageUrl,
  sanitizeTelegramLink,
  type SiteConfig,
  type SystemNotice,
  type SystemNoticeType,
} from '../utils/storeLogic';
import { SystemNoticeModal } from './SystemNoticeModal';

interface AdminSystemBroadcastCardProps {
  siteConfig: SiteConfig;
  isKm: boolean;
  saving: boolean;
  onSaveSiteConfig: (next: SiteConfig) => Promise<boolean>;
  onToast: (msg: string) => void;
}

const PRESETS: Array<{
  id: 'channel_promo' | 'issue' | 'fixed' | 'updating' | 'ready' | 'general';
  labelKm: string;
  labelEn: string;
  type: SystemNoticeType;
  data: Partial<SystemNotice>;
}> = [
  {
    id: 'channel_promo',
    labelKm: 'ប្រូម៉ូសិន / ចូល Channel',
    labelEn: 'Promo / Join Channel',
    type: 'info',
    data: {
      titleKm: 'Join Channel Telegram និងទទួលបាន promotion ជាច្រើនពី Admin',
      titleEn: 'Join our Telegram Channel for exclusive deals & promos',
      messageKm:
        'ចូល Telegram Channel របស់យើង ដើម្បីទទួលបាន 🔥 Flash Sale, Coupon Code, Product ថ្មីៗ និងតម្លៃពិសេសមុនគេ!\n\n✅ Discount ពិសេស\n✅ Product ថ្មីៗ\n✅ Limited-Time Deals\n✅ Fast Support\n\nចូលឥឡូវនេះ កុំអោយខកខាន 🎉',
      messageEn:
        'Join our Telegram Channel to get 🔥 Flash Sales, Coupon Codes, New Products, and early access to special prices!\n\n✅ Exclusive Discounts\n✅ New Products\n✅ Limited-Time Deals\n✅ Fast Support\n\nJoin now and never miss a deal 🎉',
      showChannelBtn: true,
      showAdminBtn: false,
      showUpdateBtn: false,
    },
  },
  {
    id: 'issue',
    labelKm: 'មានបញ្ហាបន្តិចបន្តួច',
    labelEn: 'Minor Issue',
    type: 'maintenance',
    data: {
      titleKm: 'វេបសាយកំពុងមានបញ្ហាបន្តិចបន្តួច',
      titleEn: 'Temporary Website Issue',
      messageKm:
        'សូមអភ័យទោស! បច្ចុប្បន្នប្រព័ន្ធកំពុងមានបញ្ហាបន្តិចបន្តួច។ បងប្អូនអាចចុចចូល Channel ដើម្បីតាមដានព័ត៌មាន ឬទាក់ទងមក Admin ផ្ទាល់ដើម្បីបញ្ជាទិញក្រៅបាន។',
      messageEn:
        'We are experiencing a temporary issue. Please join our Telegram Channel for live updates or contact Admin directly to place an order.',
      showChannelBtn: true,
      showAdminBtn: true,
      showUpdateBtn: false,
    },
  },
  {
    id: 'fixed',
    labelKm: 'ជួសជុលរួចរាល់',
    labelEn: 'Fixed & Back Online',
    type: 'fixed',
    data: {
      titleKm: 'វេបសាយត្រូវបានជួសជុលរួចរាល់ហើយ! ✅',
      titleEn: 'Website is Fixed & Back Online! ✅',
      messageKm:
        'សូមអរគុណសម្រាប់ការរង់ចាំ! ឥឡូវនេះប្រព័ន្ធ Sakura TopUp ត្រូវបានជួសជុល និងដំណើរការជាធម្មតាវិញហើយ។\n\n✅ ទិញពេជ្រ & App Pro បានរហ័សដូចដើម\n✅ បញ្ជាទិញ និងទូទាត់ KHQR ដំណើរការរលូន\n\nសូមរីករាយជាមួយការទិញទំនិញរបស់អ្នក 🎉',
      messageEn:
        'Thank you for your patience! Sakura TopUp has been fixed and is running smoothly again.\n\n✅ Fast top-ups & Pro Apps restored\n✅ KHQR checkout working normally\n\nEnjoy your shopping 🎉',
      showChannelBtn: true,
      showAdminBtn: false,
      showUpdateBtn: false,
    },
  },
  {
    id: 'updating',
    labelKm: 'កំពុងអាប់ដេតប្រព័ន្ធ',
    labelEn: 'Updating Now',
    type: 'maintenance',
    data: {
      titleKm: 'ប្រព័ន្ធកំពុងធ្វើការអាប់ដេត',
      titleEn: 'System Update in Progress',
      messageKm:
        'យើងកំពុងអាប់ដេតប្រព័ន្ធឱ្យកាន់តែលឿន និងរលូនជាងមុន។ សូមរង់ចាំបន្តិច ឬទាក់ទង Admin ប្រសិនបើត្រូវការបញ្ចូលពេជ្របន្ទាន់។',
      messageEn:
        'We are updating the platform to make it faster and smoother. Please wait a moment or message Admin if you need an urgent top-up.',
      showChannelBtn: true,
      showAdminBtn: true,
      showUpdateBtn: false,
    },
  },
  {
    id: 'ready',
    labelKm: 'អាប់ដេតរួចរាល់ (បង្ខំ Update)',
    labelEn: 'Update Ready',
    type: 'update',
    data: {
      titleKm: 'មានកំណែអាប់ដេតថ្មីរួចរាល់!',
      titleEn: 'New App Update Available!',
      messageKm:
        'យើងបានអាប់ដេតប្រព័ន្ធ និងកែសម្រួលរួចរាល់ហើយ។ សូមចុចប៊ូតុង «ដំឡើង Update ឥឡូវនេះ» ខាងក្រោមដើម្បីទទួលបានកំណែថ្មីបំផុត។',
      messageEn:
        'Our latest update is live! Tap "Update Now" below to refresh your app to the newest version right away.',
      showChannelBtn: false,
      showAdminBtn: false,
      showUpdateBtn: true,
    },
  },
  {
    id: 'general',
    labelKm: 'ដំណឹងទូទៅ',
    labelEn: 'General Notice',
    type: 'info',
    data: {
      titleKm: 'សេចក្តីជូនដំណឹងពិសេស',
      titleEn: 'Special Announcement',
      messageKm:
        'សូមអរគុណដែលតែងតែគាំទ្រ Sakura TopUp! កុំភ្លេចចូលរួម Channel ដើម្បីទទួលបានប្រូម៉ូសិនថ្មីៗ។',
      messageEn:
        'Thank you for choosing Sakura TopUp! Join our Telegram Channel for the latest promos and rewards.',
      showChannelBtn: true,
      showAdminBtn: false,
      showUpdateBtn: false,
    },
  },
];

async function compressBannerImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file'));
    el.src = dataUrl;
  });

  const maxW = 960;
  const maxH = 540;
  const scale = Math.min(1, maxW / img.width, maxH / img.height);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  let compressed = canvas.toDataURL('image/jpeg', 0.8);
  if (compressed.length > 220000) {
    compressed = canvas.toDataURL('image/jpeg', 0.64);
  }
  if (compressed.length > 220000) {
    compressed = canvas.toDataURL('image/webp', 0.62);
  }
  if (compressed.length > 240000) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(w * 0.72));
    smallCanvas.height = Math.max(1, Math.round(h * 0.72));
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#FFFFFF';
      sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
      sCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
      compressed = smallCanvas.toDataURL('image/jpeg', 0.65);
    }
  }
  return compressed;
}

export const AdminSystemBroadcastCard: React.FC<AdminSystemBroadcastCardProps> = ({
  siteConfig,
  isKm,
  saving,
  onSaveSiteConfig,
  onToast,
}) => {
  const [notice, setNotice] = useState<SystemNotice>(() =>
    normalizeSystemNotice(siteConfig.systemNotice, siteConfig.telegramUrl),
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNotice(normalizeSystemNotice(siteConfig.systemNotice, siteConfig.telegramUrl));
  }, [siteConfig.systemNotice, siteConfig.telegramUrl]);

  const applyPreset = (presetId: (typeof PRESETS)[number]['id']) => {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setNotice((prev) => ({
      ...prev,
      type: preset.type,
      titleKm: preset.data.titleKm ?? prev.titleKm,
      titleEn: preset.data.titleEn ?? prev.titleEn,
      messageKm: preset.data.messageKm ?? prev.messageKm,
      messageEn: preset.data.messageEn ?? prev.messageEn,
      showChannelBtn: preset.data.showChannelBtn ?? prev.showChannelBtn,
      showAdminBtn: preset.data.showAdminBtn ?? prev.showAdminBtn,
      showUpdateBtn: preset.data.showUpdateBtn ?? prev.showUpdateBtn,
      channelUrl:
        prev.channelUrl ||
        sanitizeTelegramLink(siteConfig.telegramUrl) ||
        'https://t.me/sakuratopup_kh',
    }));
  };

  const handleBannerFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast(isKm ? 'សូមជ្រើសរើសឯកសាររូបភាព (PNG/JPG/WebP)!' : 'Please choose an image file.');
      return;
    }
    setUploadingBanner(true);
    try {
      const compressed = await compressBannerImage(file);
      const safe = sanitizeNoticeImageUrl(compressed);
      if (!safe) {
        onToast(
          isKm
            ? 'រូបភាពធំពេក សូមជ្រើសរើសរូបភាពតូចជាងនេះ ឬដាក់ Link https://'
            : 'Image is still too large after compression. Try a smaller image or HTTPS URL.',
        );
        return;
      }
      setNotice((prev) => ({ ...prev, imageUrl: safe }));
      onToast(isKm ? 'បានដាក់រូប Banner រួចរាល់!' : 'Banner image ready!');
    } catch {
      onToast(isKm ? 'មិនអាចអានរូបភាពនេះបានទេ។' : 'Could not process this image.');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handlePublishAll = async () => {
    const cleanTitle = (notice.titleKm || notice.titleEn).trim();
    if (!cleanTitle) {
      onToast(
        isKm ? 'សូមបញ្ចូលចំណងជើងមុនពេលផ្សព្វផ្សាយ!' : 'Please enter a title before publishing.',
      );
      return;
    }

    const nextChannel = sanitizeTelegramLink(notice.channelUrl);
    if (notice.channelUrl.trim() && !nextChannel) {
      onToast(
        isKm
          ? 'លីង Channel ត្រូវចាប់ផ្ដើមដោយ https://t.me/...'
          : 'Channel URL must start with https://t.me/...',
      );
      return;
    }

    const rawImg = (notice.imageUrl ?? '').trim();
    const safeImg = rawImg ? sanitizeNoticeImageUrl(rawImg) : '';
    if (rawImg && !safeImg) {
      onToast(
        isKm
          ? 'Link រូបភាពត្រូវចាប់ផ្ដើមដោយ https:// ឬបញ្ចូលរូបពីទូរស័ព្ទ/កុំព្យូទ័រ។'
          : 'Banner image URL must start with https:// or be an uploaded image.',
      );
      return;
    }

    const nextNotice: SystemNotice = {
      ...notice,
      enabled: true,
      revision: `rev_${Date.now()}`,
      titleKm: notice.titleKm.trim().slice(0, 120),
      titleEn: notice.titleEn.trim().slice(0, 120),
      messageKm: notice.messageKm.trim().slice(0, 800),
      messageEn: notice.messageEn.trim().slice(0, 800),
      imageUrl: safeImg,
      channelUrl: nextChannel || sanitizeTelegramLink(siteConfig.telegramUrl),
      appVersion: notice.appVersion.trim().slice(0, 32) || 'v1.0',
    };

    const ok = await onSaveSiteConfig({
      ...siteConfig,
      systemNotice: nextNotice,
    });
    if (ok) {
      setNotice(nextNotice);
      onToast(
        isKm
          ? 'បានប្រកាសផ្សព្វផ្សាយទៅ User ទាំងអស់រួចរាល់!'
          : 'Broadcast published to all users!',
      );
    }
  };

  const handleDisable = async () => {
    const nextNotice: SystemNotice = {
      ...notice,
      enabled: false,
    };
    const ok = await onSaveSiteConfig({
      ...siteConfig,
      systemNotice: nextNotice,
    });
    if (ok) {
      setNotice(nextNotice);
      onToast(isKm ? 'បានបិទការប្រកាសប្រព័ន្ធរួចហើយ។' : 'System broadcast turned off.');
    }
  };

  const currentBanner = sanitizeNoticeImageUrl(notice.imageUrl ?? '');

  return (
    <div
      data-testid="admin-system-broadcast-card"
      className="mb-5 rounded-[12px] border border-[#BFDBFE] bg-[#F8FAFC] p-4 sm:p-5 dark:border-[#1E3A8A] dark:bg-[#0F172A]/80"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#0066FF] text-white">
            <Megaphone className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3 className="font-display text-sm font-extrabold text-[#0F172A] sm:text-base dark:text-white">
              {isKm ? 'ប្រកាសប្រព័ន្ធ / ប្រូម៉ូសិន & Update' : 'System Broadcast, Promo & Update'}
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-zinc-400">
              {isKm
                ? 'ដាក់រូប Banner, សារ និង Link Channel ឱ្យលោតផ្ទាំងភ្លាមៗទៅ User ទាំងអស់'
                : 'Push a banner popup with text, image, Channel link & Update button to all users'}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[11px] font-extrabold ${
            siteConfig.systemNotice?.enabled
              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-[#CBD5E1] bg-white text-[#64748B] dark:border-[#334155] dark:bg-[#1E293B] dark:text-zinc-400'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              siteConfig.systemNotice?.enabled ? 'bg-emerald-500' : 'bg-[#94A3B8]'
            }`}
          />
          {siteConfig.systemNotice?.enabled
            ? isKm
              ? 'កំពុងបើកបង្ហាញ'
              : 'Live to All'
            : isKm
              ? 'កំពុងបិទ'
              : 'Off'}
        </span>
      </div>

      {/* Quick Presets */}
      <div className="mt-4">
        <p className="mb-2 text-[11px] font-bold text-[#475569] dark:text-zinc-300">
          {isKm ? 'គំរូរហ័ស (ចុច ១ ដង)' : 'Quick Templates'}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => {
            const PresetIcon =
              p.id === 'fixed'
                ? CheckCircle2
                : p.id === 'issue' || p.id === 'updating'
                  ? Wrench
                  : p.id === 'ready'
                    ? Sparkles
                    : p.id === 'channel_promo'
                      ? Send
                      : Megaphone;
            const iconColor =
              p.id === 'fixed'
                ? 'text-emerald-600 dark:text-emerald-400'
                : p.id === 'issue'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[#0066FF] dark:text-[#60A5FA]';
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`broadcast-preset-${p.id}`}
                onClick={() => applyPreset(p.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] transition-colors hover:border-[#0066FF] hover:text-[#0066FF] dark:border-[#334155] dark:bg-[#161D2C] dark:text-zinc-200 dark:hover:border-[#60A5FA]"
              >
                <PresetIcon className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} />
                <span>{isKm ? p.labelKm : p.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Type + Version */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_130px]">
        <div>
          <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-zinc-300">
            {isKm ? 'ប្រភេទផ្ទាំងប្រកាស' : 'Notice Type'}
          </label>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {(
              [
                { id: 'info', km: 'ទូទៅ/Promo', en: 'Promo', icon: Megaphone },
                { id: 'maintenance', km: 'មានបញ្ហា', en: 'Issue', icon: Wrench },
                { id: 'fixed', km: 'ជួសជុលរួច', en: 'Fixed', icon: CheckCircle2 },
                { id: 'update', km: 'អាប់ដេត', en: 'Update', icon: RefreshCw },
                { id: 'warning', km: 'សំខាន់', en: 'Warning', icon: AlertTriangle },
              ] as const
            ).map(({ id, km, en, icon: TIcon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setNotice((prev) => ({ ...prev, type: id }))}
                className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-[6px] border px-2 py-2 text-[11px] font-bold transition-colors ${
                  notice.type === id
                    ? id === 'fixed'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-[#0066FF] bg-[#0066FF] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#475569] hover:border-[#60A5FA] dark:border-[#334155] dark:bg-[#161D2C] dark:text-zinc-300'
                }`}
              >
                <TIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{isKm ? km : en}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-zinc-300">
            {isKm ? 'កំណែ App' : 'App Version'}
          </label>
          <input
            type="text"
            maxLength={32}
            value={notice.appVersion}
            onChange={(e) => setNotice((prev) => ({ ...prev, appVersion: e.target.value }))}
            placeholder="v2.1"
            className="min-h-[38px] w-full rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 font-mono text-xs font-bold text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#161D2C] dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-[#161D2C]"
          />
        </div>
      </div>

      {/* Banner Image Upload / URL */}
      <div className="mt-3 rounded-[10px] border border-dashed border-[#CBD5E1] bg-white p-3 dark:border-[#334155] dark:bg-[#131926]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-[11px] font-bold text-[#475569] dark:text-zinc-300">
            {isKm ? 'រូបភាព Banner ខាងលើ (ស្រេចចិត្ត)' : 'Top Banner Image (Optional)'}
          </label>
          <div className="flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                void handleBannerFileChange(e);
              }}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingBanner}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[6px] border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1.5 text-[11px] font-bold text-[#0052CC] transition-colors hover:bg-[#DBEAFE] disabled:opacity-60 dark:border-[#1E3A8A] dark:bg-[#111C2D] dark:text-[#60A5FA]"
            >
              {uploadingBanner ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              <span>{isKm ? 'បញ្ចូលរូបភាព' : 'Upload Image'}</span>
            </button>
            {notice.imageUrl && (
              <button
                type="button"
                onClick={() => setNotice((prev) => ({ ...prev, imageUrl: '' }))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-[6px] border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-950/35 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isKm ? 'លុបរូប' : 'Remove'}</span>
              </button>
            )}
          </div>
        </div>

        <input
          type="text"
          value={notice.imageUrl?.startsWith('data:') ? '' : (notice.imageUrl ?? '')}
          onChange={(e) => setNotice((prev) => ({ ...prev, imageUrl: e.target.value }))}
          placeholder={
            notice.imageUrl?.startsWith('data:')
              ? isKm
                ? 'បានបញ្ចូលរូបភាពពីឧបករណ៍រួចហើយ (ចុច «លុបរូប» បើចង់ដាក់ Link)'
                : 'Uploaded image attached (click Remove to paste a URL instead)'
              : isKm
                ? 'ឬបិទភ្ជាប់ Link រូបភាព https://...'
                : 'Or paste banner image URL https://...'
          }
          className="mt-2 min-h-[36px] w-full rounded-[6px] border border-[#CBD5E1] bg-[#F8FAFC] px-3 font-mono text-[11px] text-[#0F172A] placeholder:font-sans placeholder:text-[#94A3B8] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#161D2C] dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-[#60A5FA] dark:focus:bg-[#161D2C]"
        />

        {currentBanner && (
          <div className="mt-2.5 overflow-hidden rounded-[8px] border border-[#E5E7EB] dark:border-[#334155]">
            <img
              src={currentBanner}
              alt="Banner preview"
              className="block max-h-[150px] w-full object-cover object-center"
            />
          </div>
        )}
      </div>

      {/* Titles & Messages */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-zinc-300">
            {isKm ? 'ចំណងជើង (ខ្មែរ) *' : 'Title (Khmer) *'}
          </label>
          <input
            type="text"
            data-testid="broadcast-title-km"
            maxLength={120}
            value={notice.titleKm}
            onChange={(e) => setNotice((prev) => ({ ...prev, titleKm: e.target.value }))}
            placeholder="ឧ. Join Channel Telegram និងទទួលបាន promotion"
            className="min-h-[38px] w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#161D2C] dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-[#161D2C]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-zinc-300">
            {isKm ? 'ចំណងជើង (English)' : 'Title (English)'}
          </label>
          <input
            type="text"
            maxLength={120}
            value={notice.titleEn}
            onChange={(e) => setNotice((prev) => ({ ...prev, titleEn: e.target.value }))}
            placeholder="e.g. Join our Telegram Channel for promos"
            className="min-h-[38px] w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#161D2C] dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-[#161D2C]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-zinc-300">
            {isKm ? 'សារជូនដំណឹង (ខ្មែរ)' : 'Message (Khmer)'}
          </label>
          <textarea
            rows={4}
            data-testid="broadcast-message-km"
            maxLength={800}
            value={notice.messageKm}
            onChange={(e) => setNotice((prev) => ({ ...prev, messageKm: e.target.value }))}
            placeholder="សរសេរព័ត៌មានលម្អិត (អាចដាក់ ✅ ឬ emoji បាន)..."
            className="w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#161D2C] dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-[#161D2C]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-zinc-300">
            {isKm ? 'សារជូនដំណឹង (English)' : 'Message (English)'}
          </label>
          <textarea
            rows={4}
            maxLength={800}
            value={notice.messageEn}
            onChange={(e) => setNotice((prev) => ({ ...prev, messageEn: e.target.value }))}
            placeholder="Write details for English users..."
            className="w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#161D2C] dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-[#161D2C]"
          />
        </div>
      </div>

      {/* Channel URL + Action Toggles */}
      <div className="mt-3">
        <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-zinc-300">
          {isKm
            ? 'លីង Telegram Channel (https://t.me/...)'
            : 'Telegram Channel URL (https://t.me/...)'}
        </label>
        <input
          type="url"
          maxLength={200}
          value={notice.channelUrl}
          onChange={(e) => setNotice((prev) => ({ ...prev, channelUrl: e.target.value }))}
          placeholder="https://t.me/sakuratopup_kh"
          className="min-h-[38px] w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3 font-mono text-xs text-[#0F172A] focus:border-[#0066FF] focus:outline-none dark:border-[#334155] dark:bg-[#161D2C] dark:text-white dark:focus:border-[#60A5FA] dark:focus:bg-[#161D2C]"
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-3 text-xs font-bold text-[#0F172A] dark:text-zinc-200">
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={notice.showChannelBtn}
            onChange={(e) => setNotice((prev) => ({ ...prev, showChannelBtn: e.target.checked }))}
            className="h-4 w-4 accent-[#0066FF]"
          />
          <span>{isKm ? 'ប៊ូតុង Join Telegram / Channel' : 'Channel Button'}</span>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={notice.showAdminBtn}
            onChange={(e) => setNotice((prev) => ({ ...prev, showAdminBtn: e.target.checked }))}
            className="h-4 w-4 accent-[#0066FF]"
          />
          <span>{isKm ? 'ប៊ូតុងទាក់ទង Admin' : 'Admin Button'}</span>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={notice.showUpdateBtn}
            onChange={(e) => setNotice((prev) => ({ ...prev, showUpdateBtn: e.target.checked }))}
            className="h-4 w-4 accent-[#0066FF]"
          />
          <span>{isKm ? 'ប៊ូតុងដំឡើង Update App' : 'Update App Button'}</span>
        </label>
      </div>

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="broadcast-publish-btn"
          disabled={saving}
          onClick={() => {
            void handlePublishAll();
          }}
          className="btn-hd-primary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[8px] px-4 text-xs font-extrabold text-white disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          <span>{isKm ? 'ផ្សព្វផ្សាយទៅ User ទាំងអស់' : 'Broadcast to All Users'}</span>
        </button>

        <button
          type="button"
          data-testid="broadcast-preview-btn"
          onClick={() => setPreviewOpen(true)}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#CBD5E1] bg-white px-3.5 text-xs font-bold text-[#0F172A] transition-colors hover:border-[#0066FF] hover:text-[#0066FF] dark:border-[#334155] dark:bg-[#161D2C] dark:text-zinc-200"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{isKm ? 'មើលជាមុន' : 'Preview'}</span>
        </button>

        {siteConfig.systemNotice?.enabled && (
          <button
            type="button"
            data-testid="broadcast-disable-btn"
            disabled={saving}
            onClick={() => {
              void handleDisable();
            }}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[8px] border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 dark:border-rose-500/35 dark:bg-rose-950/35 dark:text-rose-300"
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>{isKm ? 'បិទការប្រកាស' : 'Turn Off'}</span>
          </button>
        )}
      </div>

      <SystemNoticeModal
        open={previewOpen}
        notice={notice}
        isKm={isKm}
        adminTelegramUrl={siteConfig.telegramUrl}
        adminTelegramHandle={siteConfig.telegramHandle}
        isPreview
        onClose={() => setPreviewOpen(false)}
        onUpdateApp={() => setPreviewOpen(false)}
      />
    </div>
  );
};
