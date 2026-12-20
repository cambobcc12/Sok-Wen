/**
 * Editable placeholder configuration for the 4-card Boutique Service Packages section.
 * Replace names, descriptions, and price labels below with your real service details anytime.
 */
export interface BoutiquePackageItem {
  id: 'basic' | 'standard' | 'premium' | 'vip';
  name: string;
  priceLabel: string;
  description: string;
  features: string[];
  badgeText?: string;
  ctaLabel: string;
  frozenSpecial?: boolean;
  palette: 'arctic' | 'ocean' | 'purple' | 'gold';
}

export const DEFAULT_BOUTIQUE_PACKAGES: BoutiquePackageItem[] = [
  {
    id: 'basic',
    name: 'Basic Package',
    priceLabel: '[Set Price]',
    description: 'Editable starter package details — add your real service description here.',
    features: ['[Feature 1 placeholder]', '[Feature 2 placeholder]', '[Delivery time placeholder]'],
    ctaLabel: 'Select Basic',
    palette: 'arctic',
  },
  {
    id: 'standard',
    name: 'Standard Package',
    priceLabel: '[Set Price]',
    description: 'Editable popular choice details — add your real service description here.',
    features: ['[Feature 1 placeholder]', '[Feature 2 placeholder]', '[Bonus placeholder]'],
    badgeText: 'Most Popular',
    ctaLabel: 'Select Standard',
    palette: 'ocean',
  },
  {
    id: 'premium',
    name: 'Special Ice Package',
    priceLabel: '[Set Price]',
    description: 'Exclusive hidden deal revealed after shattering the blue ice crystal seal.',
    features: ['[Exclusive perk placeholder]', '[Special bonus placeholder]', '[Priority support]'],
    badgeText: 'Frozen Exclusive',
    ctaLabel: 'Purchase Special',
    frozenSpecial: true,
    palette: 'purple',
  },
  {
    id: 'vip',
    name: 'VIP Package',
    priceLabel: '[Set Price]',
    description: 'Editable top-tier VIP package details — add your real service description here.',
    features: ['[VIP perk 1 placeholder]', '[VIP perk 2 placeholder]', '[Best value placeholder]'],
    badgeText: 'Best Value',
    ctaLabel: 'Select VIP',
    palette: 'gold',
  },
];
