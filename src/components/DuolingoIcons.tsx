import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Playful full-color flat-illustrated Duolingo/KamLingual-style SVG icons
 * designed with rounded shapes, crisp highlights, and joyful two-tone fills.
 */

export const IconLuckyWheel: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="16" cy="17" r="12.5" fill="#E2E8F0" />
    <circle cx="16" cy="16" r="12" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="1.6" />
    <path d="M16 4 A12 12 0 0 1 28 16 L16 16 Z" fill="#FF4D94" />
    <path d="M28 16 A12 12 0 0 1 16 28 L16 16 Z" fill="#FFD43B" />
    <path d="M16 28 A12 12 0 0 1 4 16 L16 16 Z" fill="#58CC02" />
    <path d="M4 16 A12 12 0 0 1 16 4 L16 16 Z" fill="#38BDF8" />
    <circle cx="16" cy="16" r="4.2" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
    <circle cx="16" cy="16" r="2.2" fill="#FF4D94" />
    <path d="M13 2.2 H19 L16 7.5 Z" fill="#FF4B4B" stroke="#FFFFFF" strokeWidth="1" strokeLinejoin="round" />
  </svg>
);

export const IconTrackParcel: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="3" y="8" width="19" height="19" rx="4.5" fill="#FBBF24" />
    <path d="M3 13 H22 V22.5 A4.5 4.5 0 0 1 17.5 27 H7.5 A4.5 4.5 0 0 1 3 22.5 Z" fill="#F59E0B" />
    <rect x="10.5" y="8" width="4" height="8" rx="1" fill="#FEF3C7" />
    <rect x="3" y="8" width="19" height="5" rx="2.5" fill="#FCD34D" />
    <circle cx="21.5" cy="19.5" r="7" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.4" />
    <circle cx="21.5" cy="19.5" r="4.8" fill="#BAE6FD" />
    <path d="M19.2 17.5 A3 3 0 0 1 22.2 16.8" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    <path d="M26.2 24.4 L29.4 27.6" stroke="#0369A1" strokeWidth="3.2" strokeLinecap="round" />
  </svg>
);

export const IconVipCrown: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M4 22 L3 10.5 L10.5 16 L16 6.5 L21.5 16 L29 10.5 L28 22 A3.5 3.5 0 0 1 24.5 25.5 H7.5 A3.5 3.5 0 0 1 4 22 Z"
      fill="#FFD43B"
      stroke="#E69500"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <rect x="5" y="22.5" width="22" height="4" rx="2" fill="#F59E0B" />
    <circle cx="16" cy="6.5" r="2.6" fill="#FFEC99" stroke="#E69500" strokeWidth="1.2" />
    <circle cx="3.8" cy="10.5" r="2.2" fill="#FFEC99" stroke="#E69500" strokeWidth="1.2" />
    <circle cx="28.2" cy="10.5" r="2.2" fill="#FFEC99" stroke="#E69500" strokeWidth="1.2" />
    <circle cx="16" cy="18.2" r="2.3" fill="#FF4D94" />
    <circle cx="9.8" cy="19" r="1.6" fill="#FFFFFF" opacity="0.9" />
    <circle cx="22.2" cy="19" r="1.6" fill="#FFFFFF" opacity="0.9" />
  </svg>
);

export const IconShoppingBag: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M11 11 V8.5 A5 5 0 0 1 21 8.5 V11" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" fill="none" />
    <rect x="5" y="10" width="22" height="18" rx="5.5" fill="#FFFFFF" />
    <path d="M5 18 H27 V22.5 A5.5 5.5 0 0 1 21.5 28 H10.5 A5.5 5.5 0 0 1 5 22.5 Z" fill="#FCE7F3" />
    <circle cx="12" cy="14" r="1.8" fill="#FF4D94" />
    <circle cx="20" cy="14" r="1.8" fill="#FF4D94" />
    <path d="M16 17.5 L17.3 20.1 L20.2 20.5 L18.1 22.5 L18.6 25.3 L16 24 L13.4 25.3 L13.9 22.5 L11.8 20.5 L14.7 20.1 Z" fill="#FFD43B" />
  </svg>
);

export const IconHeartPlump: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M16 27.5 C16 27.5 4.5 20.6 4.5 12 C4.5 7.9 7.8 5 11.5 5 C13.8 5 15.2 6.2 16 7.8 C16.8 6.2 18.2 5 20.5 5 C24.2 5 27.5 7.9 27.5 12 C27.5 20.6 16 27.5 16 27.5 Z"
      fill="#FF4D94"
      stroke="#E11D6D"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <ellipse cx="10.8" cy="10.5" rx="2.6" ry="1.5" transform="rotate(-30 10.8 10.5)" fill="#FFC2DC" />
  </svg>
);

export const IconGiftBox: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M16 10 C12.5 5 7.5 6.5 9.5 9.5 C10.8 11.4 16 10 16 10 Z" fill="#FFD43B" stroke="#E69500" strokeWidth="1.1" />
    <path d="M16 10 C19.5 5 24.5 6.5 22.5 9.5 C21.2 11.4 16 10 16 10 Z" fill="#FFD43B" stroke="#E69500" strokeWidth="1.1" />
    <rect x="4" y="10" width="24" height="6" rx="2.5" fill="#FFFFFF" />
    <rect x="6" y="15" width="20" height="13" rx="3.5" fill="#FFE4E6" />
    <rect x="13.5" y="10" width="5" height="18" fill="#FFD43B" />
    <rect x="14.5" y="10" width="1.6" height="18" fill="#FFF3BF" />
  </svg>
);

export const IconTelegramSpark: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="16" cy="16" r="13" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.6" />
    <path d="M8.5 16.2 L22.6 10.4 C23.4 10.1 24.1 10.7 23.9 11.5 L21.4 22.2 C21.2 23 20.3 23.4 19.6 22.9 L16 20.2 L14 22 C13.6 22.3 13 22 13 21.5 V18.1 L20.8 12.2 L12.3 17.5 L8.8 16.8 C8.1 16.6 8 16.4 8.5 16.2 Z" fill="#FFFFFF" />
    <circle cx="25" cy="7.5" r="3" fill="#FFD43B" />
    <path d="M25 5.6 L25.6 6.9 L27 7.5 L25.6 8.1 L25 9.4 L24.4 8.1 L23 7.5 L24.4 6.9 Z" fill="#FFFFFF" />
  </svg>
);

export const IconCouponTicket: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M3 10.5 A3 3 0 0 1 6 7.5 H26 A3 3 0 0 1 29 10.5 V13.5 A2.5 2.5 0 0 0 29 18.5 V21.5 A3 3 0 0 1 26 24.5 H6 A3 3 0 0 1 3 21.5 V18.5 A2.5 2.5 0 0 0 3 13.5 Z"
      fill="#FFD43B"
      stroke="#E69500"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <line x1="12" y1="8.5" x2="12" y2="23.5" stroke="#FFFFFF" strokeWidth="1.8" strokeDasharray="2.5 2.5" />
    <path d="M20.5 11.8 L21.7 14.3 L24.4 14.7 L22.4 16.6 L22.9 19.3 L20.5 18 L18.1 19.3 L18.6 16.6 L16.6 14.7 L19.3 14.3 Z" fill="#FFFFFF" />
  </svg>
);

export const IconReviewBubble: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M4.5 15 C4.5 8.9 9.6 4.5 16 4.5 C22.4 4.5 27.5 8.9 27.5 15 C27.5 21.1 22.4 25.5 16 25.5 C14.1 25.5 12.4 25.1 10.8 24.4 L5.5 27 L7 21.7 C5.4 19.8 4.5 17.5 4.5 15 Z"
      fill="#FFD43B"
      stroke="#E69500"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M16 9 L17.6 12.3 L21.2 12.8 L18.6 15.3 L19.2 18.9 L16 17.2 L12.8 18.9 L13.4 15.3 L10.8 12.8 L14.4 12.3 Z" fill="#FFFFFF" />
  </svg>
);

export const IconTrophyCup: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M9 8 H5.5 A3 3 0 0 0 5.5 14 H9" stroke="#F59E0B" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <path d="M23 8 H26.5 A3 3 0 0 1 26.5 14 H23" stroke="#F59E0B" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <path d="M9 6 H23 V14 C23 18.2 19.9 21.2 16 21.2 C12.1 21.2 9 18.2 9 14 Z" fill="#FFD43B" stroke="#E69500" strokeWidth="1.3" />
    <rect x="13.5" y="21" width="5" height="4.2" fill="#F59E0B" />
    <rect x="10" y="24.5" width="12" height="3.5" rx="1.75" fill="#FF4D94" />
    <ellipse cx="13" cy="11" rx="1.6" ry="3.2" fill="#FFF3BF" opacity="0.85" />
  </svg>
);

export const IconFlashFlame: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M16.6 3 C18 7.5 24 10.6 24 17.5 C24 23.2 20.4 27.5 16 27.5 C11.1 27.5 7.5 23.4 7.5 18.2 C7.5 14.5 9.6 11.4 12.2 9.4 C11.8 11.8 12.8 13.4 14 14 C13.5 10.4 14.5 6.4 16.6 3 Z"
      fill="#FF4B4B"
    />
    <path
      d="M16.4 12 C17.6 14.8 20.5 16.6 20.5 20.2 C20.5 23.2 18.5 25.5 16 25.5 C13.5 25.5 11.5 23.4 11.5 20.4 C11.5 17.5 13.8 15.2 16.4 12 Z"
      fill="#FFD43B"
    />
  </svg>
);

export const IconReorderBadge: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="16" cy="16" r="12" fill="#FFFFFF" stroke="#E69500" strokeWidth="1.4" />
    <path d="M10.5 16 A5.5 5.5 0 1 1 13.8 21" stroke="#FF4D94" strokeWidth="2.8" strokeLinecap="round" fill="none" />
    <path d="M10 11.8 V16.4 H14.6" stroke="#FF4D94" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

export const IconPromoRocket: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="16" cy="16" r="12" fill="#FFFFFF" opacity="0.95" />
    <path d="M11 16 H20.5 M16.5 11.5 L21 16 L16.5 20.5" stroke="#FF4D94" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

export const IconHomeCute: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M6.5 15 L16 6.5 L25.5 15 V25.5 A2.5 2.5 0 0 1 23 28 H9 A2.5 2.5 0 0 1 6.5 25.5 Z" fill="#FFF0F6" stroke="#FF4D94" strokeWidth="2" strokeLinejoin="round" />
    <path d="M3.5 16 L16 5 L28.5 16" stroke="#FF4D94" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <rect x="13" y="19" width="6" height="9" rx="2" fill="#FF4D94" />
  </svg>
);

export const IconBagCute: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M11 11 V8.5 A5 5 0 0 1 21 8.5 V11" stroke="#E11D6D" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <rect x="5.5" y="10" width="21" height="17.5" rx="5" fill="#FF85B8" stroke="#D81B68" strokeWidth="1.6" />
    <circle cx="12" cy="14.5" r="1.5" fill="#FFFFFF" />
    <circle cx="20" cy="14.5" r="1.5" fill="#FFFFFF" />
  </svg>
);

export const IconUserCute: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="16" cy="16" r="13" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.8" />
    <circle cx="16" cy="12.2" r="4.5" fill="#38BDF8" />
    <path d="M8.5 24.2 C9.8 19.8 12.6 18 16 18 C19.4 18 22.2 19.8 23.5 24.2" fill="#0284C7" />
  </svg>
);

export const IconChatWrite: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M4.5 14.5 C4.5 8.8 9.6 4.5 16 4.5 C22.4 4.5 27.5 8.8 27.5 14.5 C27.5 20.2 22.4 24.5 16 24.5 C14.2 24.5 12.5 24.1 10.9 23.4 L5.5 26.2 L7 21 C5.4 19.2 4.5 16.9 4.5 14.5 Z" fill="#FF4D94" />
    <path d="M16 10 V19 M11.5 14.5 H20.5" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
  </svg>
);
