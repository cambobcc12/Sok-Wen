import React, { useState } from 'react';
import { Clock, Monitor, Moon, QrCode, Sun, X } from 'lucide-react';
import { CambodiaBankStrip } from './CambodiaBankLogos';
import { SakuraLogoMark } from './BrandLogo';
import type { BankLogoItem } from '../utils/storeLogic';
import type { ThemeMode } from '../utils/platformAnalytics';


interface RichStoreFooterProps {
  isKm: boolean;
  safetyText: string;
  footerNote: string;
  hoursText: string;
  telegramHandle: string;
  telegramUrl: string;
  facebookUrl?: string;
  bankLogos?: BankLogoItem[];
  themeMode: ThemeMode;
  onSetThemeMode: (next: ThemeMode) => void;
  onGoHome: () => void;
  onOpenTracker: () => void;
  onOpenHistory: () => void;
  onOpenGiftCards: () => void;
  onOpenTelegramMarket: () => void;
  onOpenSpin: () => void;
  onOpenProfile: () => void;
}


export const RichStoreFooter: React.FC<RichStoreFooterProps> = ({
  isKm,
  safetyText,
  footerNote,
  hoursText,
  telegramHandle,
  telegramUrl,
  facebookUrl,
  bankLogos,
  themeMode,
  onSetThemeMode,
  onGoHome,
  onOpenTracker,
  onOpenHistory,
  onOpenGiftCards,
  onOpenTelegramMarket,
  onOpenSpin,
  onOpenProfile,
}) => {

  const safeFacebookUrl =
    facebookUrl && /^https:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.com|fb\.watch)\//i.test(facebookUrl.trim())
      ? facebookUrl.trim()
      : 'https://www.facebook.com/';
  const [showQrModal, setShowQrModal] = useState(false);

  return (
    <footer className="mt-6 bg-[#141418] text-zinc-300">
      {/* Row 1: Cambodian Bank & E-Wallet Logos Strip (LootBar style) */}
      <div className="border-b border-white/10">
        <div className="mx-auto max-w-[1360px] px-3 py-4 sm:px-6 sm:py-5">
          <CambodiaBankStrip bankLogos={bankLogos} />
        </div>
      </div>

      {/* Row 2: Clean 4-column Links + Download App + Follow Us */}
      <div className="mx-auto max-w-[1360px] px-4 py-9 sm:px-6 sm:py-11">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4 lg:grid-cols-[1fr_1fr_1fr_1.45fr] lg:gap-10">
          {/* Col 1: Site Navigation */}
          <div>
            <h3 className="font-display text-sm font-extrabold text-white">
              {isKm ? 'ម៉ឺនុយទំព័រ' : 'Site Navigation'}
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-xs font-medium text-zinc-400">
              <li>
                <button
                  type="button"
                  onClick={onGoHome}
                  className="cursor-pointer transition-colors hover:text-white"
                >
                  {isKm ? 'ទំព័រដើម Sakura TopUp' : 'Sakura TopUp Home'}
                </button>
              </li>
              <li>
                <a href="#promos" className="inline-flex items-center gap-1 transition-colors hover:text-white">
                  <span>{isKm ? 'ប្រូម៉ូសិន Flash Sale' : 'Flash Sale Promos'}</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FF5A2A]" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a href="#catalog" className="transition-colors hover:text-white">
                  {isKm ? 'បញ្ជីទំនិញទាំងអស់' : 'All Top-Up Products'}
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenTracker}
                  className="cursor-pointer transition-colors hover:text-white"
                >
                  {isKm ? 'តាមដាន Order (SK-XXXX)' : 'Track Order (SK-XXXX)'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="cursor-pointer transition-colors hover:text-white"
                >
                  {isKm ? 'ប្រវត្តិការបញ្ជាទិញ' : 'Order History'}
                </button>
              </li>
            </ul>
          </div>

          {/* Col 2: Services */}
          <div>
            <h3 className="font-display text-sm font-extrabold text-white">
              {isKm ? 'សេវាកម្ម' : 'Services'}
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-xs font-medium text-zinc-400">
              <li>
                <button
                  type="button"
                  onClick={onOpenGiftCards}
                  className="cursor-pointer transition-colors hover:text-white"
                >
                  {isKm ? 'កាដូកាត (Gift Studio)' : 'Gift Card Studio'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenTelegramMarket}
                  className="cursor-pointer transition-colors hover:text-white"
                >
                  {isKm ? 'TG Gift & Fragment' : 'TG Gift & Fragment'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenSpin}
                  className="cursor-pointer transition-colors hover:text-white"
                >
                  {isKm ? 'កង់សំណាង Lucky Spin' : 'Lucky Spin Rewards'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="cursor-pointer transition-colors hover:text-white"
                >
                  {isKm ? 'សន្សំពិន្ទុ VIP & ណែនាំមិត្ត' : 'VIP Points & Referrals'}
                </button>
              </li>
              <li>
                <a href="#faq" className="transition-colors hover:text-white">
                  {isKm ? 'សំណួរញឹកញាប់ (FAQ)' : 'FAQ & Buying Guide'}
                </a>
              </li>
              <li>
                <a href="#support" className="transition-colors hover:text-white">
                  {isKm ? 'គោលការណ៍សុវត្ថិភាព' : 'Safety & Support'}
                </a>
              </li>
            </ul>
          </div>


          {/* Col 3: Contact */}
          <div className="col-span-2 md:col-span-1">
            <h3 className="font-display text-sm font-extrabold text-white">
              {isKm ? 'ទំនាក់ទំនង' : 'Contact Us'}
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-xs font-medium text-zinc-400">
              <li>
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="footer-telegram-btn"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#38BDF8] transition-colors hover:text-[#7DD3FC]"
                >
                  <span>Telegram: {telegramHandle}</span>
                </a>
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span>{hoursText}</span>
              </li>
              <li className="leading-relaxed text-zinc-500">
                {footerNote}
              </li>
            </ul>
          </div>

          {/* Col 4: Download App + Follow Us (LootBar style) */}
          <div className="col-span-2 md:col-span-1">
            <h3 className="font-display text-sm font-extrabold text-white">
              {isKm ? 'ទាញយក App' : 'Download App'}
            </h3>
            <div className="mt-3.5 flex flex-wrap items-center gap-2 lg:flex-nowrap">
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  setShowQrModal(true);
                }}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-black px-2.5 text-white transition-colors hover:border-white/35"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-white" aria-hidden="true">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.68-.83 1.14-1.99 1.01-3.15-.98.04-2.17.65-2.87 1.48-.63.73-1.18 1.91-1.03 3.04 1.1.09 2.22-.55 2.89-1.37z" />
                </svg>
                <span className="leading-none">
                  <span className="block text-[8px] font-medium text-zinc-400">Download on the</span>
                  <span className="block text-[11px] font-bold">App Store</span>
                </span>
              </a>

              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  setShowQrModal(true);
                }}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-black px-2.5 text-white transition-colors hover:border-white/35"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                  <path d="M3 20.5V3.5c0-.6.3-1.1.8-1.3l10.4 9.8-10.4 9.8c-.5-.2-.8-.7-.8-1.3z" fill="#32BBFF" />
                  <path d="M14.2 12L17.9 8.5 5.4 1.4C4.9 1.1 4.2 1.2 3.8 1.6L14.2 12z" fill="#32D74B" />
                  <path d="M14.2 12L3.8 22.4c.4.4 1.1.5 1.6.2l12.5-7.1L14.2 12z" fill="#FF3B30" />
                  <path d="M21 10.6l-3.1-2.1-3.7 3.5 3.7 3.5 3.1-2.1c.9-.6.9-2.2 0-2.8z" fill="#FFD60A" />
                </svg>
                <span className="leading-none">
                  <span className="block text-[8px] font-medium text-zinc-400">GET IT ON</span>
                  <span className="block text-[11px] font-bold">Google Play</span>
                </span>
              </a>

              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                aria-label={isKm ? 'ស្កេន QR ទាញយក' : 'Show QR'}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-black text-zinc-200 transition-colors hover:border-white/40 hover:text-white"
              >
                <QrCode className="h-5 w-5" />
              </button>
            </div>

            <h4 className="mt-5 font-display text-xs font-extrabold text-white">
              {isKm ? 'តាមដានពួកយើង' : 'Follow Us'}
            </h4>
            <div className="mt-2.5 flex items-center gap-2.5">
              {/* Telegram */}
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Telegram"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#229ED9] text-white transition-transform hover:-translate-y-0.5"
              >
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-white" aria-hidden="true">
                  <path d="M17.36 7.42l-2.02 9.53c-.15.67-.55.83-1.12.52l-3.1-2.28-1.5 1.44c-.16.16-.3.3-.62.3l.22-3.16 5.75-5.2c.25-.22-.05-.34-.39-.12L7.48 12.9l-3.05-.95c-.66-.2-.67-.66.14-.98l11.93-4.6c.55-.2 1.03.13.86 1.05z" />
                </svg>
              </a>
              {/* Facebook */}
              <a
                href={safeFacebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1877F2] text-white transition-transform hover:-translate-y-0.5"
              >
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-white" aria-hidden="true">
                  <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
                </svg>
              </a>
            </div>

            <h4 className="mt-5 font-display text-xs font-extrabold text-white">
              {isKm ? 'ពន្លឺ & ផ្ទាំងងងឹត' : 'Light & Dark Mode'}
            </h4>
            <div
              role="group"
              aria-label={isKm ? 'ប្តូរពន្លឺ និងផ្ទាំងងងឹត' : 'Theme mode switcher'}
              data-testid="footer-theme-switcher"
              className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 p-1"
            >
              {(
                [
                  { id: 'system', icon: Monitor, label: isKm ? 'ស្វ័យប្រវត្តិ' : 'System' },
                  { id: 'light', icon: Sun, label: isKm ? 'ភ្លឺ' : 'Light' },
                  { id: 'dark', icon: Moon, label: isKm ? 'ងងឹត' : 'Dark' },
                ] as const
              ).map(({ id, icon: Icon, label }) => {
                const active = themeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-label={label}
                    aria-pressed={active}
                    data-testid={`theme-btn-${id}`}
                    onClick={() => onSetThemeMode(id)}
                    className={`flex h-8 w-10 cursor-pointer items-center justify-center rounded-full transition-colors ${
                      active
                        ? 'bg-[#FF4D94]/25 text-[#FF85B8] ring-1 ring-[#FF4D94]/50'
                        : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>


        {/* Bottom Legal & Brand Line */}
        <div className="mt-8 flex flex-col gap-3 border-t border-white/10 pt-5 text-[11px] text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <SakuraLogoMark size={24} className="shrink-0" />
              <span className="font-display text-sm font-extrabold text-white">Sakura TopUp</span>
            </div>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span data-testid="footer-safety-text" className="text-[11px] leading-snug text-zinc-500">
              {safetyText}
            </span>
          </div>
          <span className="shrink-0">© 2026 Sakura TopUp</span>
        </div>
      </div>

      {/* Clean Inline QR App Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="relative w-full max-w-xs rounded-3xl border-2 border-[#E5E5E5] bg-white p-5 text-center text-[#2F2F2F] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              aria-label="Close"
              className="absolute top-3 right-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
            <SakuraLogoMark size={40} className="mx-auto" />
            <h3 className="mt-2 font-display text-base font-extrabold">
              {isKm ? 'ដំឡើង Sakura TopUp លើទូរស័ព្ទ' : 'Install Sakura TopUp App'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6B6B6B]">
              {isKm
                ? 'បើក Safari / Chrome រួចចុច "Add to Home Screen" ដើម្បីប្រើលឿនដូច App ពិតៗ!'
                : 'Open in Safari / Chrome and tap "Add to Home Screen" to use it like a native app!'}
            </p>
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="btn-hd-primary mt-4 inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center rounded-2xl text-xs font-extrabold text-white"
            >
              {isKm ? 'យល់ព្រម' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </footer>
  );
};
