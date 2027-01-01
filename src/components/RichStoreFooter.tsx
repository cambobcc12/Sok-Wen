import React from 'react';
import { CheckCircle2, Clock, Download, Monitor, Moon, Sun } from 'lucide-react';
import { CambodiaBankStrip } from './CambodiaBankLogos';
import { SakuraLogoMark, SakuraWordmark } from './BrandLogo';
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
  onOpenTelegramMarket: () => void;
  onOpenSpin: () => void;
  onOpenProfile: () => void;
  isAppInstalled?: boolean;
  onInstallApp?: () => void;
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
  onOpenTelegramMarket,
  onOpenSpin,
  onOpenProfile,
  isAppInstalled = false,
  onInstallApp,
}) => {

  const safeFacebookUrl =
    facebookUrl && /^https:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.com|fb\.watch)\//i.test(facebookUrl.trim())
      ? facebookUrl.trim()
      : 'https://www.facebook.com/';

  return (
    <footer className="mt-0 bg-[#141418] text-zinc-300">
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

          {/* Col 4: Direct One-Tap Install App + Follow Us */}
          <div className="col-span-2 md:col-span-1">
            <h3 className="font-display text-sm font-extrabold text-white">
              {isKm ? 'ដំឡើង App' : 'Install App'}
            </h3>
            <div className="mt-3.5">
              <button
                type="button"
                data-testid="footer-install-app-btn"
                aria-label={
                  isAppInstalled
                    ? isKm
                      ? 'បានដំឡើង Sakura TopUp រួចហើយ'
                      : 'Sakura TopUp installed'
                    : isKm
                      ? 'ដំឡើង Sakura TopUp App ភ្លាមៗ'
                      : 'Install Sakura TopUp App'
                }
                onClick={() => onInstallApp?.()}
                className={`group inline-flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left transition-colors ${
                  isAppInstalled
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/15 bg-black text-white hover:border-[#0066FF] hover:bg-[#0B1528]'
                }`}
              >
                <img
                  src="/pwa-192x192.png"
                  alt="Sakura TopUp App"
                  className="h-9 w-9 shrink-0 rounded-[8px] object-cover ring-1 ring-white/15"
                />
                <span className="min-w-0 leading-tight">
                  <span className="block text-[12px] font-extrabold text-white whitespace-nowrap">
                    SakuraTopup
                  </span>
                  <span
                    className={`mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-bold whitespace-nowrap ${
                      isAppInstalled ? 'text-emerald-400' : 'text-[#60A5FA]'
                    }`}
                  >
                    {isAppInstalled ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>{isKm ? 'បានដំឡើងរួច' : 'Installed'}</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3 w-3 shrink-0 transition-transform group-hover:translate-y-0.5" />
                        <span>{isKm ? 'ដំឡើង App' : 'Install App'}</span>
                      </>
                    )}
                  </span>
                </span>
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
                        ? 'bg-[#0066FF]/25 text-[#60A5FA] ring-1 ring-[#0066FF]/50'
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
              <SakuraLogoMark size={24} className="brand-logo-glow shrink-0" />
              <SakuraWordmark onDark className="text-[15px]" />
            </div>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span data-testid="footer-safety-text" className="text-[11px] leading-snug text-zinc-500">
              {safetyText}
            </span>
          </div>
          <span className="shrink-0">© 2026 Sakura TopUp</span>
        </div>
      </div>
    </footer>
  );
};
