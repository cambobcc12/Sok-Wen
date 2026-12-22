import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  ChevronDown,
  HelpCircle,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { TelegramLogoSvg } from './BrandLogo';

interface QuickToolsModalProps {
  open: boolean;
  isKm: boolean;
  telegramUrl: string;
  telegramHandle: string;
  onClose: () => void;
}

const DEFAULT_KHR_RATE = 4050;
const QUICK_USD_PRESETS = [1, 2.5, 5, 10, 20, 50];

interface FaqItem {
  id: string;
  qKm: string;
  qEn: string;
  aKm: string;
  aEn: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'speed',
    qKm: 'តើក្រោយទូទាត់រួច រង់ចាំប៉ុន្មាននាទីទើបទទួលបានទំនិញ?',
    qEn: 'How long does delivery take after payment?',
    aKm: 'ជាទូទៅប្រព័ន្ធបញ្ចូលពេជ្រ និងសេវាកម្មស្វ័យប្រវត្តិត្រឹម 1–3 នាទីប៉ុណ្ណោះ។ សម្រាប់កញ្ចប់ពិសេសឬប៊ូសអាចចំណាយពេល 5–15 នាទី ដោយអាចតាមដានតាម Order ID (SK-XXXX) បានភ្លាមៗ។',
    aEn: 'Most automated game top-ups arrive within 1–3 minutes. Boost and special packages typically complete in 5–15 minutes, trackable live with your SK-XXXX Order ID.',
  },
  {
    id: 'id-check',
    qKm: 'តើត្រូវបញ្ចូល ID ហ្គេម ឬលីងប៊ូសបែបណាឱ្យត្រឹមត្រូវ?',
    qEn: 'How should I enter my Game ID or Boost link?',
    aKm: 'សម្រាប់ហ្គេម (MLBB, Free Fire...) សូមបញ្ចូល User ID និង Server ID ឱ្យត្រឹមត្រូវ។ ចំណែកសេវាកម្មប៊ូស Telegram ត្រូវប្រើលីង Channel/Post (t.me/...) ហើយ TikTok ប្រើលីងវីដេអូឬប្រូហ្វាល់ TikTok។',
    aEn: 'For games, enter your exact User ID and Server ID. For Telegram boost, use a valid t.me channel/post link, and for TikTok use your TikTok video or profile URL.',
  },
  {
    id: 'khqr',
    qKm: 'បើផ្ទេរលុយតាម ABA/KHQR រួចហើយ តែមិនទាន់ឡើងស្ថានភាព ត្រូវធ្វើម៉េច?',
    qEn: 'What if I paid via ABA/KHQR and the status has not updated?',
    aKm: 'សូមរក្សាវិក្កយបត្រ (Screenshot) ឬលេខ Order ID (SK-XXXX) ទុក រួចផ្ញើទៅ Telegram Admin ផ្ទាល់។ ក្រុមការងារនឹងពិនិត្យ និងបញ្ចូលជូនភ្លាមៗក្នុងម៉ោងធ្វើការ។',
    aEn: 'Keep your payment screenshot and SK-XXXX Order ID, then send them directly to our Telegram support team. We will verify and fulfill it promptly.',
  },
  {
    id: 'vip',
    qKm: 'ប្រព័ន្ធពិន្ទុ VIP Cashback និងណែនាំមិត្តដំណើរការយ៉ាងដូចម្តេច?',
    qEn: 'How do VIP Cashback and Referral bonuses work?',
    aKm: 'រាល់ការបញ្ជាទិញដែលជោគជ័យ អ្នកទទួលបាន Cashback 1%–3% តាមកម្រិត VIP។ ចុចបើកទំព័រ VIP ក្នុងគណនីដើម្បីចម្លងលីងណែនាំមិត្តភក្តិ និងទទួលប្រាក់រង្វាន់បន្ថែម។',
    aEn: 'Completed orders earn 1%–3% VIP cashback depending on your tier. Open the VIP panel in your profile to copy your referral link and earn bonus rewards.',
  },
];

export const QuickToolsModal: React.FC<QuickToolsModalProps> = ({
  open,
  isKm,
  telegramUrl,
  telegramHandle,
  onClose,
}) => {
  const [tab, setTab] = useState<'calc' | 'faq'>('calc');
  const [direction, setDirection] = useState<'usd_to_khr' | 'khr_to_usd'>('usd_to_khr');
  const [inputValue, setInputValue] = useState('10');
  const [openFaqId, setOpenFaqId] = useState<string>('speed');

  const numericValue = useMemo(() => {
    const cleaned = inputValue.replace(/,/g, '').trim();
    const num = parseFloat(cleaned);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }, [inputValue]);

  const convertedDisplay = useMemo(() => {
    if (direction === 'usd_to_khr') {
      const khr = Math.round((numericValue * DEFAULT_KHR_RATE) / 100) * 100;
      return `${khr.toLocaleString('en-US')} ៛`;
    }
    const usd = numericValue / DEFAULT_KHR_RATE;
    return `$${usd.toFixed(2)}`;
  }, [numericValue, direction]);

  if (!open) return null;

  const safeTgUrl = /^https:\/\/(t|telegram)\.me\//i.test(telegramUrl)
    ? telegramUrl
    : 'https://t.me/sakuratopup_kh';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A1121]/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isKm ? 'គណនាលុយ & សំណួរញឹកញាប់' : 'Currency Calculator & FAQ'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card-hd-frost relative max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] p-4 pb-6 sm:rounded-[28px] sm:p-6">
        <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[#cbd5e1] sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#10b981] to-[#0ea5e9] text-white shadow-[0_6px_16px_-4px_rgba(16,185,129,0.55)]">
              <Calculator className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-extrabold text-[#2A1121] sm:text-lg">
                {isKm ? 'គណនាលុយ & ជំនួយរហ័ស' : 'Converter & Quick Help'}
              </h2>
              <p className="text-[11px] font-medium text-[#0f766e]">
                {isKm
                  ? `អត្រាប្តូរប្រាក់: $1 ≈ ${DEFAULT_KHR_RATE.toLocaleString()} ៛`
                  : `Ref rate: $1 ≈ ${DEFAULT_KHR_RATE.toLocaleString()} KHR`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-glass-top flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#7D1844]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Distinct dual tab switcher */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('calc')}
            className={`${
              tab === 'calc' ? 'btn-neon-emerald' : 'btn-hd-secondary text-[#0f766e]'
            } inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold`}
          >
            <Calculator className="h-3.5 w-3.5 shrink-0" />
            <span>{isKm ? 'គណនា $ ↔ ៛' : '$ ↔ KHR'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('faq')}
            className={`${
              tab === 'faq' ? 'btn-royal-violet' : 'btn-hd-secondary text-[#6d28d9]'
            } inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold`}
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{isKm ? 'សំណួរញឹកញាប់' : 'Quick FAQ'}</span>
          </button>
        </div>

        {tab === 'calc' && (
          <div className="mt-4 space-y-3.5">
            <div className="rounded-2xl border border-[#a7f3d0] bg-white/95 p-3.5 shadow-xs">
              <div className="mb-2 flex items-center justify-between gap-2">
                <label htmlFor="quick-calc-input" className="text-xs font-bold text-[#065f46]">
                  {direction === 'usd_to_khr'
                    ? isKm
                      ? 'បញ្ចូលទឹកប្រាក់ (USD $)'
                      : 'Enter amount (USD $)'
                    : isKm
                      ? 'បញ្ចូលទឹកប្រាក់ (រៀល ៛)'
                      : 'Enter amount (KHR ៛)'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setDirection((prev) => (prev === 'usd_to_khr' ? 'khr_to_usd' : 'usd_to_khr'));
                    setInputValue((prev) => {
                      const n = parseFloat(prev) || 0;
                      if (direction === 'usd_to_khr') {
                        return String(Math.round((n * DEFAULT_KHR_RATE) / 100) * 100 || 20000);
                      }
                      return String(Math.max(1, Math.round((n / DEFAULT_KHR_RATE) * 100) / 100));
                    });
                  }}
                  className="btn-obsidian-chrome inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[10px] font-bold"
                >
                  <ArrowLeftRight className="h-3 w-3" />
                  <span>{direction === 'usd_to_khr' ? 'USD → ៛' : '៛ → USD'}</span>
                </button>
              </div>

              <input
                id="quick-calc-input"
                type="number"
                inputMode="decimal"
                min="0"
                step={direction === 'usd_to_khr' ? '0.1' : '100'}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#6ee7b7] bg-[#ecfdf5]/50 px-3.5 font-display text-lg font-extrabold tabular-nums text-[#064e3b] focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#10b981]/25"
              />

              {direction === 'usd_to_khr' && (
                <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {QUICK_USD_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setInputValue(String(amt))}
                      className="cursor-pointer rounded-lg border border-[#a7f3d0] bg-[#f0fdfa] py-1.5 font-display text-[11px] font-bold text-[#0f766e] hover:bg-[#ccfbf1]"
                    >
                      ${amt}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#047857] to-[#0284c7] px-4 py-3 text-white shadow-sm">
                <span className="text-[11px] font-semibold text-emerald-100">
                  {isKm ? 'តម្លៃប្តូរប្រមាណ:' : 'Estimated value:'}
                </span>
                <span className="font-display text-xl font-extrabold tabular-nums tracking-tight">
                  {convertedDisplay}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-[#bae6fd] bg-[#f0f9ff] p-3 text-[11px] leading-relaxed text-[#0c4a6e]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0284c7]" />
              <span>
                {isKm
                  ? 'តម្លៃនេះសម្រាប់ជួយប៉ាន់ស្មានមុនផ្ទេរ។ ពេលបង្កើត KHQR ពិតប្រាកដ ប្រព័ន្ធនឹងគណនាចំនួនទឹកប្រាក់ស្វ័យប្រវត្តិយ៉ាងជាក់លាក់។'
                  : 'Reference estimate only. Exact payment totals are calculated automatically when your KHQR code is created.'}
              </span>
            </div>
          </div>
        )}

        {tab === 'faq' && (
          <div className="mt-4 space-y-2">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-[#ddd6fe] bg-white/95"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                    aria-expanded={isOpen}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-3 text-left text-xs font-extrabold text-[#2A1121]"
                  >
                    <span className="min-w-0 leading-snug">{isKm ? item.qKm : item.qEn}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#7c3aed] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[#ede9fe] bg-[#faf5ff]/70 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#4c1d95]">
                      {isKm ? item.aKm : item.aEn}
                    </div>
                  )}
                </div>
              );
            })}

            <a
              href={safeTgUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-sunset-coral mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-extrabold"
            >
              <TelegramLogoSvg className="h-4 w-4 shrink-0" />
              <span>
                {isKm ? `សួរ Admin ផ្ទាល់ (${telegramHandle})` : `Chat with Admin (${telegramHandle})`}
              </span>
              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
            </a>
          </div>
        )}

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[10.5px] font-semibold text-[#64748b]">
          <Sparkles className="h-3 w-3 text-[#f59e0b]" />
          <span>{isKm ? 'Sakura TopUp · ងាយស្រួល លឿន និងសុវត្ថិភាព' : 'Sakura TopUp · Fast, easy & secure'}</span>
        </div>
      </div>
    </div>
  );
};
