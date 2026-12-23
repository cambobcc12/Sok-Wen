import React, { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';

interface FaqGuideSectionProps {
  isKm: boolean;
}

interface FaqItem {
  id: string;
  qKm: string;
  qEn: string;
  aKm: string;
  aEn: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'delivery-time',
    qKm: 'ក្រោយបង់លុយរួច តើពេជ្រ ឬសេវាកម្មចូលក្នុងគណនីប៉ុន្មាននាទី?',
    qEn: 'How fast will my top-up arrive after payment?',
    aKm: 'ការបញ្ជាទិញភាគច្រើនចូលក្នុងគណនីត្រឹមតែ 1–3 នាទីប៉ុណ្ណោះ។ អ្នកអាចតាមដានស្ថានភាពពិតប្រាកដគ្រប់ពេលតាមលេខកូដ Order (SK-XXXX)។',
    aEn: 'Most orders complete within 1–3 minutes after payment confirmation. You can track real-time status anytime using your SK-XXXX Order ID.',
  },
  {
    id: 'find-id',
    qKm: 'របៀបរក Player ID និង Server ID (Zone ID) ឱ្យបានត្រឹមត្រូវ?',
    qEn: 'Where do I find my Player ID and Server/Zone ID?',
    aKm: 'សម្រាប់ Mobile Legends៖ ចុចលើរូប Profile ជ្រុងខាងលើឆ្វេង អ្នកនឹងឃើញលេខ ID វែង និងលេខក្នុងវង់ក្រចក (Server ID)។ សូមពិនិត្យឱ្យច្បាស់មុនចុចបង់លុយ។',
    aEn: 'For Mobile Legends, tap your profile avatar in the top-left corner to see your User ID and the bracketed Server/Zone ID. Double-check before paying.',
  },
  {
    id: 'payment-safe',
    qKm: 'តើការទូទាត់តាម ABA ឬ KHQR Bakong មានសុវត្ថិភាពដែរឬទេ?',
    qEn: 'Are ABA Pay and KHQR Bakong payments safe?',
    aKm: 'មានសុវត្ថិភាព 100%! រាល់ប្រតិបត្តិការមានបង្កាន់ដៃផ្លូវការ និងអាចទូទាត់ពីធនាគារកម្ពុជាណាក៏បានដែលគាំទ្រ KHQR (ABA, ACLEDA, Wing, AMK...)។',
    aEn: 'Yes, 100% secure. Every order generates an instant receipt, and KHQR works across Cambodian banks including ABA, ACLEDA, Wing, AMK, and more.',
  },
  {
    id: 'vip-referral',
    qKm: 'តើប្រព័ន្ធសន្សំពិន្ទុ VIP និងណែនាំមិត្តដំណើរការយ៉ាងម៉េច?',
    qEn: 'How do VIP cashback and friend referrals work?',
    aKm: 'រាល់ការទិញទទួលបាន Cashback 1% ចូលគណនី។ ពេលអ្នកណែនាំមិត្តចូលទិញគ្រប់ 10 នាក់ អ្នកនឹងទទួលបានប្រាក់រង្វាន់ $0.50 ភ្លាមៗ!',
    aEn: 'Earn 1% VIP cashback on completed orders. Plus, earn $0.50 for every 10 friends who join and place an order through your referral link.',
  },
];

export const FaqGuideSection: React.FC<FaqGuideSectionProps> = ({ isKm }) => {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mx-auto max-w-[1360px] px-3 pb-10 sm:px-6"
    >
      <div className="card-hd-frost rounded-[24px] p-4 sm:rounded-[28px] sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 border-[#BAE6FD] bg-[#F0F9FF] text-[#0284C7] dark:border-[#1E4761] dark:bg-[#142533] dark:text-[#38BDF8]">
            <HelpCircle className="h-5 w-5" />
          </span>
          <div>
            <h2
              id="faq-heading"
              className="font-display text-base font-extrabold text-[#2A1121] sm:text-lg dark:text-zinc-100"
            >
              {isKm ? 'សំណួរញឹកញាប់ & មគ្គុទ្ទេសក៍ទិញ' : 'FAQ & Buying Guide'}
            </h2>
            <p className="text-[11px] text-[#6E455C] sm:text-xs dark:text-zinc-400">
              {isKm
                ? 'ចម្លើយរហ័សសម្រាប់អតិថិជនថ្មី និងសមាជិក Sakura TopUp'
                : 'Quick answers for first-time buyers and returning members'}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 items-start gap-2.5 md:grid-cols-2">

          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div
                key={item.id}
                className={`overflow-hidden rounded-2xl border-2 transition-colors ${
                  isOpen
                    ? 'border-[#FF85B8] bg-[#FFF8FB] dark:border-[#7A2A50] dark:bg-[#1F151E]'
                    : 'border-[#E5E5E5] bg-white hover:border-[#D4D4D4] dark:border-[#2A2A38] dark:bg-[#1B1B24] dark:hover:border-[#3D3D52]'
                }`}
              >
                <button
                  type="button"
                  data-testid={`faq-toggle-${item.id}`}
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <span className="font-display text-[13px] font-bold leading-snug text-[#2A1121] sm:text-sm dark:text-zinc-100">
                    {isKm ? item.qKm : item.qEn}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#8A717E] transition-transform duration-200 dark:text-zinc-400 ${
                      isOpen ? 'rotate-180 text-[#D81B68] dark:text-[#FF85B8]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[#F3D2E0] px-4 py-3 text-xs leading-relaxed text-[#5C3A4C] sm:text-[13px] dark:border-[#3A2232] dark:text-zinc-300">
                    {isKm ? item.aKm : item.aEn}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
