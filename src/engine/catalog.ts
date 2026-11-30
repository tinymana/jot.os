import { penn, type Minor } from './money';

export type ItemCategory =
  | 'clothing' | 'jewelry' | 'watches' | 'electronics' | 'furniture'
  | 'art' | 'vehicles' | 'yachts' | 'property' | 'absurd';

export type EquipSlot = 'outfit' | 'neck' | 'wrist' | 'phone' | 'ride' | 'home' | null;

export interface CatalogItem {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  price: Minor;
  /** Fame granted while owned. */
  fame: number;
  /** Resale value as basis points of purchase price (always < 10_000 to prevent arbitrage). */
  resaleBps: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary';
  /** Max copies a citizen may hold in one season. */
  maxPerPlayer: number;
  /** Season-scoped items reset at rollover (archived to history). */
  seasonScope: 'season';
  slot: EquipSlot;
  /** Key into the original placeholder art set in src/ui/ItemArt.tsx. */
  art: string;
}

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  clothing: 'Clothing', jewelry: 'Jewelry', watches: 'Watches', electronics: 'Electronics',
  furniture: 'Furniture', art: 'Art', vehicles: 'Vehicles', yachts: 'Yachts',
  property: 'Property', absurd: 'Absurd',
};

const item = (i: Omit<CatalogItem, 'seasonScope'>): CatalogItem => ({ ...i, seasonScope: 'season' });

/** Vertical-slice catalog: 20 original goods. Prices proposed, not locked. */
export const CATALOG: CatalogItem[] = [
  item({ id: 'itm_tee', name: 'Republic Souvenir Tee', category: 'clothing', description: '"I Visited Jottonia And All I Got Was This Tax-Deductible T-Shirt."', price: penn(45), fame: 1, resaleBps: 2000, rarity: 'common', maxPerPlayer: 5, slot: 'outfit', art: 'tee' }),
  item({ id: 'itm_tracksuit', name: 'Velour Power Tracksuit', category: 'clothing', description: 'Gold-piped velour for the trader who never leaves the couch.', price: penn(850), fame: 8, resaleBps: 3000, rarity: 'common', maxPerPlayer: 3, slot: 'outfit', art: 'tracksuit' }),
  item({ id: 'itm_suit', name: 'Bespoke Bullion Suit', category: 'clothing', description: 'Hand-tailored on Penn Avenue with real gold-thread pinstripes.', price: penn(18_000), fame: 60, resaleBps: 4000, rarity: 'uncommon', maxPerPlayer: 3, slot: 'outfit', art: 'suit' }),
  item({ id: 'itm_chain', name: '24-Karat Gold Chain', category: 'jewelry', description: 'Heavy enough to count as strength training. The quintessential Jottonian status symbol.', price: penn(12_500), fame: 50, resaleBps: 8500, rarity: 'common', maxPerPlayer: 5, slot: 'neck', art: 'chain' }),
  item({ id: 'itm_grill', name: 'Diamond Grill', category: 'jewelry', description: 'Your smile, now with a valuation.', price: penn(42_000), fame: 120, resaleBps: 6000, rarity: 'uncommon', maxPerPlayer: 2, slot: null, art: 'grill' }),
  item({ id: 'itm_watch_steel', name: 'Chronopenn Steel Diver', category: 'watches', description: 'Water-resistant to 300m. You will never go below 3m.', price: penn(9_800), fame: 30, resaleBps: 7500, rarity: 'common', maxPerPlayer: 3, slot: 'wrist', art: 'watch' }),
  item({ id: 'itm_watch_gold', name: 'Chronopenn Grand Complication', category: 'watches', description: 'Tells the time, the tide, the moon phase and your net worth.', price: penn(185_000), fame: 400, resaleBps: 8000, rarity: 'rare', maxPerPlayer: 2, slot: 'wrist', art: 'watch_gold' }),
  item({ id: 'itm_phone_case', name: 'Gold-Plated Phone Case', category: 'electronics', description: 'Makes your JotOS phone 40% heavier and 300% more impressive.', price: penn(2_400), fame: 15, resaleBps: 5000, rarity: 'common', maxPerPlayer: 3, slot: 'phone', art: 'case' }),
  item({ id: 'itm_tv', name: '110" Jotron Wall Display', category: 'electronics', description: 'Watch the ticker in a resolution higher than reality.', price: penn(24_000), fame: 45, resaleBps: 4500, rarity: 'common', maxPerPlayer: 2, slot: null, art: 'tv' }),
  item({ id: 'itm_throne', name: 'Velvet Executive Throne', category: 'furniture', description: 'An office chair with a coronation ceremony included.', price: penn(32_000), fame: 70, resaleBps: 5000, rarity: 'uncommon', maxPerPlayer: 2, slot: null, art: 'throne' }),
  item({ id: 'itm_aquarium', name: 'Shark Aquarium Desk', category: 'furniture', description: 'Your desk is now an aquarium. The shark is named Dividend.', price: penn(96_000), fame: 180, resaleBps: 5500, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'aquarium' }),
  item({ id: 'itm_painting', name: '"Bull Market at Dusk" (oil)', category: 'art', description: 'An original canvas by the reclusive Jottonian master Vincent van Goldbag.', price: penn(140_000), fame: 260, resaleBps: 9000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'painting' }),
  item({ id: 'itm_sculpture', name: 'Solid Gold Bull Statue', category: 'art', description: 'Life-sized. Load-bearing floor recommended.', price: penn(620_000), fame: 900, resaleBps: 9000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'bull' }),
  item({ id: 'itm_scooter', name: 'Gilded E-Scooter', category: 'vehicles', description: 'For the last mile between the helipad and the lobby.', price: penn(6_500), fame: 20, resaleBps: 5000, rarity: 'common', maxPerPlayer: 2, slot: 'ride', art: 'scooter' }),
  item({ id: 'itm_coupe', name: 'Vroomfield Hovercoupe GT', category: 'vehicles', description: 'Hovers four centimetres off the ground. Still stuck in traffic.', price: penn(240_000), fame: 420, resaleBps: 7000, rarity: 'rare', maxPerPlayer: 2, slot: 'ride', art: 'car' }),
  item({ id: 'itm_yacht', name: 'Superyacht "Margin Call"', category: 'yachts', description: '68 metres, two helipads, one jacuzzi shaped like a Penn sign.', price: penn(4_800_000), fame: 3_500, resaleBps: 7500, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'yacht' }),
  item({ id: 'itm_penthouse', name: 'Gold Coast Penthouse', category: 'property', description: 'Infinity pool, harbour view, and a doorman who calls you "Chairman".', price: penn(2_200_000), fame: 2_000, resaleBps: 9200, rarity: 'legendary', maxPerPlayer: 1, slot: 'home', art: 'penthouse' }),
  item({ id: 'itm_island', name: 'Private Island (small)', category: 'property', description: 'Technically a sandbar at low tide. Comes with a flag.', price: penn(9_500_000), fame: 6_000, resaleBps: 9000, rarity: 'legendary', maxPerPlayer: 1, slot: 'home', art: 'island' }),
  item({ id: 'itm_star', name: 'Star Naming Certificate', category: 'absurd', description: 'Name a star after yourself. The star has not been informed.', price: penn(1_500), fame: 10, resaleBps: 0, rarity: 'common', maxPerPlayer: 3, slot: null, art: 'star' }),
  item({ id: 'itm_moon', name: 'Deed to the Moon (Lot 7, North Crater)', category: 'absurd', description: 'Legally binding in exactly zero jurisdictions. Extremely impressive at parties.', price: penn(25_000_000), fame: 15_000, resaleBps: 6000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'moon' }),
];

export const CATALOG_BY_ID: Record<string, CatalogItem> = Object.fromEntries(CATALOG.map((i) => [i.id, i]));
