import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { IconCouponTicket, IconGiftBox, IconTelegramSpark } from './DuolingoIcons';

interface MallHighlightStripProps {
  isKm: boolean;
  onOpenCoupons: () => void;
  onOpenGiftCards: () => void;
  onOpenTelegramMarket: () => void;
}

export const MallHighlightStrip: React.FC<MallHighlightStripProps> = ({
  isKm,
  onOpenCoupons,
  onOpenGiftCards,
  onOpenTelegramMarket,
}) => {
  const cards = [
    {
      id: 'coupons',
      testId: 'mall-card-coupons',
      title: isKm ? 'កូប៉ុងបញ្ចុះតម្លៃ' : 'Coupons & Deals',
      desc: isKm ? 'ទទួលកូដរហូតដល់ -20% ភ្លាមៗ' : 'Claim up to -20% instant promo codes',
      accent:
        'border-[#FFE08A] bg-gradient-to-br from-[#FFFDF2] to-[#FFF6D6] hover:border-[#F59E0B] dark:border-[#5C4618] dark:from-[#211C11] dark:to-[#191612] dark:hover:border-[#F59E0B]',
      iconBg: 'bg-white border-[#FFE08A] dark:bg-[#2C2415] dark:border-[#6B511A]',
      icon: <IconCouponTicket className="h-6 w-6 sm:h-7 sm:w-7" />,
      onClick: onOpenCoupons,
    },
    {
      id: 'gifts',
      testId: 'mall-card-gifts',
      title: isKm ? 'កាដូកាត Gift Studio' : 'Gift Card Studio',
      desc: isKm ? 'ផ្ញើកាដូឌីជីថលមានសារ & ឈ្មោះ' : 'Send styled digital cards with custom notes',
      accent:
        'border-[#F7C6DA] bg-gradient-to-br from-[#FFF8FB] to-[#FFEAF2] hover:border-[#FF4D94] dark:border-[#59233B] dark:from-[#22151C] dark:to-[#1B1319] dark:hover:border-[#FF4D94]',
      iconBg: 'bg-white border-[#F7C6DA] dark:bg-[#2E1A24] dark:border-[#6B2A48]',
      icon: <IconGiftBox className="h-6 w-6 sm:h-7 sm:w-7" />,
      onClick: onOpenGiftCards,
    },
    {
      id: 'tg-market',
      testId: 'mall-card-tg-market',
      title: isKm ? 'TG Gift & Fragment' : 'TG Gift & Fragment',
      desc: isKm ? 'ទិញ Stars, Gifts និង NFT Telegram' : 'Telegram Stars, collectible gifts & NFTs',
      accent:
        'border-[#BAE6FD] bg-gradient-to-br from-[#F4FBFF] to-[#E3F4FF] hover:border-[#38BDF8] dark:border-[#1E4761] dark:from-[#121D27] dark:to-[#121821] dark:hover:border-[#38BDF8]',
      iconBg: 'bg-white border-[#BAE6FD] dark:bg-[#182938] dark:border-[#24597A]',
      icon: <IconTelegramSpark className="h-6 w-6 sm:h-7 sm:w-7" />,
      onClick: onOpenTelegramMarket,
    },
  ];

  return (
    <section
      aria-label={isKm ? 'ផ្នែកសេវាកម្មពិសេស' : 'Featured Storefront Hubs'}
      className="mx-auto mt-3 max-w-[1360px] px-3 sm:mt-4 sm:px-6"
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3.5">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            data-testid={card.testId}
            onClick={card.onClick}
            className={`group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 sm:px-4 sm:py-3.5 ${card.accent}`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border shadow-xs sm:h-12 sm:w-12 ${card.iconBg}`}
              >
                {card.icon}
              </span>
              <div className="min-w-0">
                <div className="truncate font-display text-[13px] font-extrabold text-[#2A1121] sm:text-sm dark:text-zinc-100">
                  {card.title}
                </div>
                <div className="mt-0.5 truncate text-[11px] font-medium text-[#6B4E5E] sm:text-xs dark:text-zinc-400">
                  {card.desc}
                </div>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-[#8A717E] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#D81B68] dark:text-zinc-500 dark:group-hover:text-[#FF85B8]" />
          </button>
        ))}
      </div>
    </section>
  );
};
