import boostSocialPack from '../assets/images/boost_social_pack_1797697027887.jpg';
import gameBattleRoyale from '../assets/images/game_battle_royale_1797696018000.jpg';
import gameFantasyRpg from '../assets/images/game_fantasy_rpg_1797696017167.jpg';
import gameGiftCard from '../assets/images/game_gift_card_1797696019669.jpg';
import gameMobaHero from '../assets/images/game_moba_hero_1797696014782.jpg';
import giftCardChampagne from '../assets/images/gift_card_champagne_1797756986387.jpg';
import giftCardMidnight from '../assets/images/gift_card_midnight_1797756944763.jpg';
import giftCardSakura from '../assets/images/gift_card_sakura_1797756944817.jpg';
import heroPromoGems from '../assets/images/sakura_hero_apps_1798559326353.jpg';
import heroPromoSakura from '../assets/images/sakura_hero_gaming_1798559326864.jpg';
import proAppsPack from '../assets/images/pro_apps_pack_1797697029889.jpg';
import tgGiftFragmentCard from '../assets/images/tg_gift_fragment_card_1798900737865.jpg';

export const BUNDLED_IMAGES = {
  boostSocialPack,
  gameBattleRoyale,
  gameFantasyRpg,
  gameGiftCard,
  gameMobaHero,
  giftCardChampagne,
  giftCardMidnight,
  giftCardSakura,
  heroPromoGems,
  heroPromoSakura,
  proAppsPack,
  tgGiftFragmentCard,
} as const;

const LEGACY_ASSET_PATH_MAP: Record<string, string> = {
  '/src/assets/images/boost_social_pack_1797697027887.jpg': boostSocialPack,
  '/src/assets/images/game_battle_royale_1797696018000.jpg': gameBattleRoyale,
  '/src/assets/images/game_fantasy_rpg_1797696017167.jpg': gameFantasyRpg,
  '/src/assets/images/game_gift_card_1797696019669.jpg': gameGiftCard,
  '/src/assets/images/game_moba_hero_1797696014782.jpg': gameMobaHero,
  '/src/assets/images/gift_card_champagne_1797756986387.jpg': giftCardChampagne,
  '/src/assets/images/gift_card_midnight_1797756944763.jpg': giftCardMidnight,
  '/src/assets/images/gift_card_sakura_1797756944817.jpg': giftCardSakura,
  '/src/assets/images/hero_promo_gems_1797696015721.jpg': heroPromoGems,
  '/src/assets/images/hero_promo_sakura_1797696017566.jpg': heroPromoSakura,
  '/src/assets/images/pro_apps_pack_1797697029889.jpg': proAppsPack,
};

/**
 * Rewrites legacy raw `/src/assets/images/...` string paths (which 404 in Vite production builds)
 * to their ES-imported bundled URLs. Leaves valid https://, data:, and /assets/ paths intact.
 */
export function resolveAssetUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const mapped = LEGACY_ASSET_PATH_MAP[trimmed];
  if (mapped) return mapped;
  return trimmed;
}

/**
 * Replaces the two retired legacy base64 crowd photos saved under the default banner IDs
 * with the crisp new 3D studio hero banners, while keeping future custom admin uploads intact.
 */
export function resolveBannerImageUrl(bannerId: string, raw?: string): string {
  const trimmed = (raw ?? '').trim();
  const isLegacyCrowdDataUrl =
    (bannerId === 'promo-sakura-week' || bannerId === 'promo-gems-bonus') &&
    trimmed.startsWith('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEU') &&
    trimmed.length >= 78000 &&
    trimmed.length <= 82000;
  if (!trimmed || isLegacyCrowdDataUrl) {
    return bannerId === 'promo-gems-bonus' ? heroPromoGems : heroPromoSakura;
  }
  return resolveAssetUrl(trimmed) ?? trimmed;
}
