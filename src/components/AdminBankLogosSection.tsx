import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  ImagePlus,
  Landmark,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_BANK_LOGOS, type BankLogoItem } from '../utils/storeLogic';
import { BankLogoBadge, CambodiaBankStrip } from './CambodiaBankLogos';

interface AdminBankLogosSectionProps {
  bankLogos: BankLogoItem[];
  isKm: boolean;
  onChange: (next: BankLogoItem[]) => void;
}

/** Compress an uploaded bank logo image while preserving transparency where possible (< 38KB). */
function compressBankLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 320;
        const maxH = 170;
        const scale = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const pngUrl = canvas.toDataURL('image/png');
        if (pngUrl.length <= 48000) {
          resolve(pngUrl);
          return;
        }
        const webpUrl = canvas.toDataURL('image/webp', 0.9);
        if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= 48000) {
          resolve(webpUrl);
          return;
        }
        // Fallback JPEG with white background for very dense photos
        const jpgCanvas = document.createElement('canvas');
        jpgCanvas.width = canvas.width;
        jpgCanvas.height = canvas.height;
        const jCtx = jpgCanvas.getContext('2d');
        if (!jCtx) {
          resolve(webpUrl.slice(0, 48000));
          return;
        }
        jCtx.imageSmoothingEnabled = true;
        jCtx.imageSmoothingQuality = 'high';
        jCtx.fillStyle = '#FFFFFF';
        jCtx.fillRect(0, 0, jpgCanvas.width, jpgCanvas.height);
        jCtx.drawImage(canvas, 0, 0);
        resolve(jpgCanvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

export const AdminBankLogosSection: React.FC<AdminBankLogosSectionProps> = ({
  bankLogos,
  isKm,
  onChange,
}) => {
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const items = bankLogos.length > 0 ? bankLogos : DEFAULT_BANK_LOGOS;

  const updateItem = (id: string, patch: Partial<BankLogoItem>) => {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleUpload = async (id: string, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg(
        isKm ? 'សូមជ្រើសរើសឯកសាររូបភាព (PNG, JPG, WebP)!' : 'Please choose an image file (PNG, JPG, WebP).',
      );
      return;
    }
    setErrorMsg(null);
    setUploadingId(id);
    try {
      const dataUrl = await compressBankLogoFile(file);
      if (dataUrl.length > 44000) {
        setErrorMsg(
          isKm
            ? 'រូបភាពធំពេក សូមប្រើរូបឡូហ្គោទំហំតូច ឬបិទភ្ជាប់ Link URL!'
            : 'Image is too large even after compression. Please use a smaller logo or an https:// URL.',
        );
        return;
      }
      updateItem(id, { imageUrl: dataUrl });
    } catch {
      setErrorMsg(
        isKm ? 'មិនអាចអានរូបភាពនេះបានទេ។ សូមសាកម្តងទៀត។' : 'Could not process this image file.',
      );
    } finally {
      setUploadingId(null);
    }
  };

  const handleAddBank = () => {
    if (items.length >= 24) {
      setErrorMsg(isKm ? 'អាចដាក់ធនាគារបានអតិបរមា 24។' : 'Maximum 24 banks allowed.');
      return;
    }
    setErrorMsg(null);
    const id = `bank-${Date.now().toString(36)}`;
    onChange([
      ...items,
      {
        id,
        name: isKm ? 'ធនាគារថ្មី' : 'New Bank',
        imageUrl: '',
        active: true,
      },
    ]);
  };

  const handleDeleteBank = (id: string) => {
    setErrorMsg(null);
    onChange(items.filter((item) => item.id !== id));
  };

  const handleResetBanks = () => {
    setErrorMsg(null);
    onChange(DEFAULT_BANK_LOGOS);
  };

  return (
    <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#141418] text-white">
            <Landmark className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="font-display text-sm font-extrabold text-[#0F172A]">
              {isKm ? 'គ្រប់គ្រងរូបឡូហ្គោធនាគារពិត (ផ្នែកខាងក្រោម)' : 'Real Bank Logos (Footer Strip)'}
            </h3>
            <p className="mt-0.5 text-xs text-[#475569]">
              {isKm
                ? 'ផ្ទុកឡើងរូបឡូហ្គោពិត (PNG/JPG/WebP) ឬបិទភ្ជាប់ Link https:// សម្រាប់ធនាគារនីមួយៗ រួចចុច «រក្សាទុកការកំណត់» ខាងក្រោម។'
                : 'Upload real logo images (PNG/JPG/WebP) or paste https:// URLs for each bank, then click Save Site Settings below.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddBank}
            className="btn-hd-primary inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isKm ? 'បន្ថែមធនាគារ' : 'Add Bank'}</span>
          </button>
          <button
            type="button"
            onClick={handleResetBanks}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-[11px] font-bold text-[#1E3A8A] hover:bg-[#EFF6FF]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isKm ? 'ស្តារដើម' : 'Reset'}</span>
          </button>
        </div>
      </div>

      {/* Live Footer Preview */}
      <div className="mt-3.5 overflow-hidden rounded-xl bg-[#141418] px-3 py-2.5">
        <div className="mb-1 text-[10px] font-bold tracking-wide text-zinc-400 uppercase">
          {isKm ? 'មើលជាមុន' : 'Live Footer Preview'}
        </div>
        <CambodiaBankStrip bankLogos={items} />
      </div>

      {errorMsg && (
        <div className="mt-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((bank) => (
          <div
            key={bank.id}
            className={`rounded-2xl border bg-white p-3 transition-opacity ${
              bank.active !== false ? 'border-[#E2E8F0]' : 'border-zinc-200 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-h-[54px] min-w-0 flex-1 items-center justify-center rounded-xl bg-[#141418] px-3 py-2">
                <BankLogoBadge bank={bank} />
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => updateItem(bank.id, { active: bank.active === false })}
                  title={bank.active !== false ? (isKm ? 'លាក់' : 'Hide') : (isKm ? 'បង្ហាញ' : 'Show')}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#EFF6FF]"
                >
                  {bank.active !== false ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteBank(bank.id)}
                  title={isKm ? 'លុប' : 'Delete'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-2.5 space-y-2">
              <input
                type="text"
                value={bank.name}
                onChange={(e) => updateItem(bank.id, { name: e.target.value })}
                placeholder={isKm ? 'ឈ្មោះធនាគារ' : 'Bank name'}
                className="min-h-[34px] w-full rounded-lg border border-[#E2E8F0] px-2.5 text-xs font-bold text-[#0F172A] focus:border-[#0052CC] focus:outline-none"
              />

              <div className="flex items-center gap-1.5">
                <label className="inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#0052CC]/60 bg-[#EFF6FF] px-2.5 text-[11px] font-bold text-[#9D174D] hover:bg-[#DBEAFE]">
                  {uploadingId === bank.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  <span>{isKm ? 'បញ្ចូលរូបពិត' : 'Upload Logo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      void handleUpload(bank.id, file);
                      e.target.value = '';
                    }}
                  />
                </label>

                {bank.imageUrl && (
                  <button
                    type="button"
                    onClick={() => updateItem(bank.id, { imageUrl: '' })}
                    title={isKm ? 'ដករូបចេញ (ប្រើស្លាកដើម)' : 'Clear image (use default badge)'}
                    className="inline-flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <input
                type="url"
                value={bank.imageUrl.startsWith('data:') ? '' : bank.imageUrl}
                onChange={(e) => updateItem(bank.id, { imageUrl: e.target.value })}
                placeholder={
                  bank.imageUrl.startsWith('data:')
                    ? isKm
                      ? 'បានផ្ទុករូបឡើងរួចរាល់ ✓'
                      : 'Custom image uploaded ✓'
                    : isKm
                      ? 'ឬបិទភ្ជាប់ Link https://...'
                      : 'Or paste https:// logo URL'
                }
                className="min-h-[32px] w-full rounded-lg border border-[#E2E8F0] px-2.5 text-[11px] text-[#334155] placeholder:text-[#9CA3AF] focus:border-[#0052CC] focus:outline-none"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
