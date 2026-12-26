import sakuraCardArt from '../assets/images/gift_card_sakura_1797756944817.jpg';
import velvetCardArt from '../assets/images/gift_card_midnight_1797756944763.jpg';
import champagneCardArt from '../assets/images/gift_card_champagne_1797756986387.jpg';

export type GiftCardTheme = 'sakura' | 'velvet' | 'champagne';

export interface GiftCardRecord {
  id: string;
  serviceId: string;
  serviceTitle: string;
  packageLabel: string;
  amountUsd: number;
  senderName: string;
  recipientName: string;
  recipientHandle?: string;
  message: string;
  theme: GiftCardTheme;
  paymentMethod: 'khqr' | 'aba' | 'wallet';
  paymentReference?: string;
  createdAtIso?: string;
}

export interface GiftCardThemeMeta {
  id: GiftCardTheme;
  labelKm: string;
  labelEn: string;
  imageUrl: string;
  isDark: boolean;
  accentHex: string;
  foilFrom: string;
  foilVia: string;
  foilTo: string;
  badgeClass: string;
}

export const PUBLIC_STORE_ORIGIN = 'https://sakuratopup.onrender.com';

export const GIFT_CARD_THEMES: GiftCardThemeMeta[] = [
  {
    id: 'sakura',
    labelKm: 'សូត្រផ្កាសាគូរ៉ា',
    labelEn: 'Sakura Silk',
    imageUrl: sakuraCardArt,
    isDark: false,
    accentHex: '#B81458',
    foilFrom: '#9E0F4B',
    foilVia: '#E11D6D',
    foilTo: '#C98A3A',
    badgeClass: 'bg-white/75 text-[#8A0F43] border-[#F0B6CE]/90 shadow-sm',
  },
  {
    id: 'velvet',
    labelKm: 'ផ្កាកុលាបរាត្រី',
    labelEn: 'Velvet Rose',
    imageUrl: velvetCardArt,
    isDark: true,
    accentHex: '#F9D69C',
    foilFrom: '#F7D794',
    foilVia: '#FFF1CC',
    foilTo: '#E8A87C',
    badgeClass: 'bg-[#1D0814]/70 text-[#FFE8F2] border-[#F5CA94]/50 shadow-sm',
  },
  {
    id: 'champagne',
    labelKm: 'មាសសំប៉ាញ',
    labelEn: 'Champagne Pearl',
    imageUrl: champagneCardArt,
    isDark: false,
    accentHex: '#8C5B14',
    foilFrom: '#6D430E',
    foilVia: '#C6923A',
    foilTo: '#8C5B14',
    badgeClass: 'bg-white/80 text-[#6F440D] border-[#DFC07A] shadow-sm',
  },
];

export function getGiftCardThemeMeta(theme: GiftCardTheme): GiftCardThemeMeta {
  return GIFT_CARD_THEMES.find((item) => item.id === theme) ?? GIFT_CARD_THEMES[0];
}

export function generateGiftCardId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `GFT-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/**
 * Always returns the real public storefront URL so recipients never see preview/dev hostnames.
 */
export function buildGiftCardShareUrl(giftId: string): string {
  const encoded = encodeURIComponent(giftId);
  if (typeof window === 'undefined') {
    return `${PUBLIC_STORE_ORIGIN}/?gift=${encoded}`;
  }
  const host = window.location.hostname.toLowerCase();
  const isPreviewOrLocal =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.run.app') ||
    host.includes('ais-dev-') ||
    host.includes('ais-pre-');
  const origin = isPreviewOrLocal ? PUBLIC_STORE_ORIGIN : window.location.origin;
  return `${origin}/?gift=${encoded}`;
}

export const GIFT_MESSAGE_PRESETS_KM: string[] = [
  'សូមឱ្យអូនសប្បាយរីករាយគ្រប់ថ្ងៃ 💖 នេះជាកាដូតូចមួយពីបង!',
  'អរគុណដែលតែងតែនៅក្បែរបងគ្រប់ពេល 🌸 ស្រឡាញ់អូនខ្លាំងណាស់!',
  'រីករាយថ្ងៃពិសេសរបស់អូន ✨ សង្ឃឹមថាអូននឹងចូលចិត្តកាដូនេះ!',
  'មានសង្សារពូកែ ត្រូវតែឱ្យកាដូពិសេស 🎁❤️',
];

export const GIFT_MESSAGE_PRESETS_EN: string[] = [
  'Hope this brightens your day 💖 A little gift just for you!',
  'Thank you for always being by my side 🌸 Love you so much!',
  'Happy special day ✨ Hope you love this surprise!',
  'You deserve the sweetest gifts today 🎁❤️',
];

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Renders a crisp 1280×720 HD PNG image of the luxury gift card for saving & sharing directly.
 */
export async function exportGiftCardPng(card: GiftCardRecord, isKm = true): Promise<string> {
  const meta = getGiftCardThemeMeta(card.theme);
  const dark = meta.isDark;
  const W = 1280;
  const H = 720;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unsupported');

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load gift card artwork'));
    el.src = meta.imageUrl;
  });

  // Rounded card clip
  drawRoundedRectPath(ctx, 0, 0, W, H, 44);
  ctx.clip();

  // Cover-fit artwork
  const scale = Math.max(W / img.width, H / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

  // Subtle center radial halo for effortless text contrast without washing out edges
  const halo = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 520);
  if (dark) {
    halo.addColorStop(0, 'rgba(30, 8, 22, 0.55)');
    halo.addColorStop(1, 'rgba(18, 5, 14, 0.18)');
  } else if (card.theme === 'champagne') {
    halo.addColorStop(0, 'rgba(255, 252, 244, 0.52)');
    halo.addColorStop(1, 'rgba(255, 248, 232, 0.08)');
  } else {
    halo.addColorStop(0, 'rgba(255, 246, 250, 0.50)');
    halo.addColorStop(1, 'rgba(255, 238, 246, 0.06)');
  }
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // Outer & inner metallic foil borders
  ctx.strokeStyle = dark ? 'rgba(247, 215, 148, 0.55)' : card.theme === 'champagne' ? 'rgba(198, 146, 58, 0.65)' : 'rgba(220, 140, 175, 0.65)';
  ctx.lineWidth = 4;
  drawRoundedRectPath(ctx, 24, 24, W - 48, H - 48, 30);
  ctx.stroke();

  const textMain = dark ? '#FFF8FB' : card.theme === 'champagne' ? '#3B260C' : '#431129';
  const textSub = dark ? '#F7D2E2' : card.theme === 'champagne' ? '#7D541E' : '#8A1F4E';

  // Brand top-left
  ctx.textAlign = 'left';
  ctx.fillStyle = textSub;
  ctx.font = '700 20px "Google Sans", "Noto Sans Khmer", system-ui, sans-serif';
  ctx.fillText(isKm ? 'ប័ណ្ណកាដូពិសេស · LUXURY GIFT CARD' : 'LUXURY GIFT CARD', 64, 86);
  ctx.fillStyle = textMain;
  ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Sakura TopUp', 64, 128);

  // Service pill top-right
  const svcText = card.serviceTitle.slice(0, 32);
  ctx.font = '700 24px "Google Sans", "Noto Sans Khmer", system-ui, sans-serif';
  const pillW = Math.min(480, ctx.measureText(svcText).width + 58);
  const pillX = W - 64 - pillW;
  ctx.fillStyle = dark ? 'rgba(24, 8, 18, 0.72)' : 'rgba(255, 255, 255, 0.80)';
  drawRoundedRectPath(ctx, pillX, 68, pillW, 56, 28);
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(247, 215, 148, 0.55)' : 'rgba(220, 140, 175, 0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = textMain;
  ctx.textAlign = 'center';
  ctx.fillText(svcText, pillX + pillW / 2, 105);

  // Metallic recipient label & headline value
  ctx.textAlign = 'center';
  ctx.fillStyle = textSub;
  ctx.font = '600 28px "Google Sans", "Noto Sans Khmer", system-ui, sans-serif';
  ctx.fillText(
    isKm ? `♥  ជូនចំពោះ ${card.recipientName}` : `♥  For ${card.recipientName}`,
    W / 2,
    270,
  );

  const foilGrad = ctx.createLinearGradient(W / 2 - 220, 300, W / 2 + 220, 440);
  foilGrad.addColorStop(0, meta.foilFrom);
  foilGrad.addColorStop(0.5, meta.foilVia);
  foilGrad.addColorStop(1, meta.foilTo);
  ctx.fillStyle = foilGrad;
  ctx.font = '900 124px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`$${card.amountUsd.toFixed(2)}`, W / 2, 412);

  ctx.fillStyle = textMain;
  ctx.font = '700 30px "Google Sans", "Noto Sans Khmer", system-ui, sans-serif';
  ctx.fillText(card.packageLabel.slice(0, 48), W / 2, 470);

  // Divider line
  ctx.strokeStyle = dark ? 'rgba(247, 215, 148, 0.30)' : 'rgba(180, 110, 140, 0.30)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 570);
  ctx.lineTo(W - 64, 570);
  ctx.stroke();

  // Footer From + Serial Code
  ctx.textAlign = 'left';
  ctx.fillStyle = textSub;
  ctx.font = '600 18px "Google Sans", "Noto Sans Khmer", system-ui, sans-serif';
  ctx.fillText(isKm ? 'ផ្ញើដោយក្តីស្រឡាញ់ពី' : 'WITH LOVE FROM', 64, 616);
  ctx.fillStyle = textMain;
  ctx.font = '800 32px "Google Sans", "Noto Sans Khmer", system-ui, sans-serif';
  ctx.fillText(card.senderName.slice(0, 30), 64, 660);

  ctx.textAlign = 'right';
  ctx.fillStyle = textSub;
  ctx.font = '600 18px "Google Sans", "Noto Sans Khmer", system-ui, sans-serif';
  ctx.fillText(isKm ? 'លេខកូដកាត' : 'CARD CODE', W - 64, 616);
  ctx.fillStyle = textMain;
  ctx.font = '700 28px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(card.id, W - 64, 660);

  return canvas.toDataURL('image/png');
}
