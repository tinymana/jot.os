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
  /** One-of-a-kind lot sold only at Jotheby's auctions (never in stores); `price` is the reserve. */
  auctionOnly?: boolean;
  /** Property only: rent paid each market day, in basis points of the price paid. Always < resale haircut over a round. */
  rentBpsPerDay?: number;
}

export type StoreId = 'jotazon' | 'motors' | 'marina' | 'jotbnb';
export const STORES: Record<StoreId, { name: string; categories: ItemCategory[] }> = {
  jotazon: { name: 'Jotazon', categories: ['clothing', 'jewelry', 'watches', 'electronics', 'furniture', 'art', 'absurd'] },
  motors: { name: 'Jot Motors', categories: ['vehicles'] },
  marina: { name: 'Marina', categories: ['yachts'] },
  jotbnb: { name: 'Jotbnb', categories: ['property'] },
};
/** Jotheby's rules (mirrored by the server). */
export const AUCTION = { openLots: 3, durationMs: 24 * 3_600_000, minIncrementBps: 500, antiSnipeMs: 5 * 60_000 } as const;
export const minNextBid = (current: number | null, reserve: number) => (current == null ? reserve : Math.ceil((current * (10_000 + AUCTION.minIncrementBps)) / 10_000));

/** Items a store sells (auction lots are excluded). */
export const storeItems = (store: StoreId) => CATALOG.filter((i) => !i.auctionOnly && storeOf(i.category) === store);
export const storeOf = (c: ItemCategory): StoreId => (Object.keys(STORES) as StoreId[]).find((k) => STORES[k].categories.includes(c)) ?? 'jotazon';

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
  item({ id: 'itm_yacht', name: 'Superyacht "Margin Call"', category: 'yachts', description: '68 metres, two helipads, one jacuzzi shaped like a Spenn sign.', price: penn(4_800_000), fame: 3_500, resaleBps: 7500, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'yacht' }),
  item({ id: 'itm_penthouse', name: 'Gold Coast Penthouse', category: 'property', description: 'Infinity pool, harbour view, and a doorman who calls you "Chairman".', price: penn(2_200_000), fame: 2_000, resaleBps: 9200, rarity: 'legendary', maxPerPlayer: 1, slot: 'home', art: 'penthouse', rentBpsPerDay: 15 }),
  item({ id: 'itm_island', name: 'Private Island (small)', category: 'property', description: 'Technically a sandbar at low tide. Comes with a flag.', price: penn(9_500_000), fame: 6_000, resaleBps: 9000, rarity: 'legendary', maxPerPlayer: 1, slot: 'home', art: 'island', rentBpsPerDay: 20 }),
  item({ id: 'itm_star', name: 'Star Naming Certificate', category: 'absurd', description: 'Name a star after yourself. The star has not been informed.', price: penn(1_500), fame: 10, resaleBps: 0, rarity: 'common', maxPerPlayer: 3, slot: null, art: 'star' }),
  item({ id: 'itm_moon', name: 'Deed to the Moon (Lot 7, North Crater)', category: 'absurd', description: 'Legally binding in exactly zero jurisdictions. Extremely impressive at parties.', price: penn(25_000_000), fame: 15_000, resaleBps: 6000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'moon' }),
  // ---- Phase 3 additions
  item({ id: 'itm_sneakers', name: 'Gold-Leaf Sneakers', category: 'clothing', description: 'Limited-edition high-tops that squeak in a major key.', price: penn(3_200), fame: 18, resaleBps: 3500, rarity: 'common', maxPerPlayer: 3, slot: null, art: 'sneakers' }),
  item({ id: 'itm_furcoat', name: 'Faux-Mink Opera Coat', category: 'clothing', description: 'Cruelty-free, compassion-free. Floor-length and gloriously impractical.', price: penn(64_000), fame: 140, resaleBps: 4000, rarity: 'uncommon', maxPerPlayer: 2, slot: 'outfit', art: 'coat' }),
  item({ id: 'itm_cufflinks', name: 'Spenn-Sign Cufflinks', category: 'jewelry', description: 'Tiny gold Spenn signs, for when your sleeves need to talk money.', price: penn(5_500), fame: 22, resaleBps: 7000, rarity: 'common', maxPerPlayer: 3, slot: null, art: 'cufflinks' }),
  item({ id: 'itm_tiara', name: 'Republic Tiara', category: 'jewelry', description: 'Modelled on the crown the Republic insists it never had.', price: penn(310_000), fame: 600, resaleBps: 8500, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'tiara' }),
  item({ id: 'itm_watch_smart', name: 'JotWatch Ultra', category: 'watches', description: 'Buzzes every time the Jot-12 moves. Which is always.', price: penn(1_200), fame: 6, resaleBps: 4000, rarity: 'common', maxPerPlayer: 2, slot: 'wrist', art: 'watch' }),
  item({ id: 'itm_jotphone_gold', name: 'Solid Gold JotOS Phone', category: 'electronics', description: 'Same apps, more carats. Do not drop. Do not lift.', price: penn(48_000), fame: 110, resaleBps: 6000, rarity: 'uncommon', maxPerPlayer: 1, slot: 'phone', art: 'case' }),
  item({ id: 'itm_vr', name: 'Holo-Desk Trading Rig', category: 'electronics', description: 'Twelve floating screens. You will still check your phone.', price: penn(15_000), fame: 35, resaleBps: 4500, rarity: 'common', maxPerPlayer: 1, slot: null, art: 'tv' }),
  item({ id: 'itm_bathtub', name: 'Gold-Plated Clawfoot Bathtub', category: 'furniture', description: 'Bathe like a central banker.', price: penn(78_000), fame: 150, resaleBps: 5500, rarity: 'uncommon', maxPerPlayer: 1, slot: null, art: 'bathtub' }),
  item({ id: 'itm_chandelier', name: 'Crystal Ticker Chandelier', category: 'furniture', description: 'Ten thousand crystals and a scrolling stock ticker. Tasteful? No.', price: penn(120_000), fame: 210, resaleBps: 6000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'chandelier' }),
  item({ id: 'itm_sculpture_cat', name: 'Abstract Marble Cat', category: 'art', description: 'Critics call it "a bold statement". Cats call it "a rival".', price: penn(45_000), fame: 90, resaleBps: 8000, rarity: 'uncommon', maxPerPlayer: 1, slot: null, art: 'cat' }),
  item({ id: 'itm_mural', name: 'Commissioned Self-Portrait Mural', category: 'art', description: 'You, heroically, on a horse, on a yacht. Twelve metres wide.', price: penn(260_000), fame: 380, resaleBps: 5000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'painting' }),
  item({ id: 'itm_jetski', name: 'Gilded Jet-Ski', category: 'vehicles', description: 'As seen fleeing several corporate headquarters.', price: penn(38_000), fame: 85, resaleBps: 6000, rarity: 'uncommon', maxPerPlayer: 2, slot: 'ride', art: 'jetski' }),
  item({ id: 'itm_classic', name: '1959 Vroomfield Roadster', category: 'vehicles', description: 'A restored classic. Smells like leather and old money.', price: penn(420_000), fame: 640, resaleBps: 9000, rarity: 'rare', maxPerPlayer: 1, slot: 'ride', art: 'car' }),
  item({ id: 'itm_helicopter', name: 'Executive Helicopter', category: 'vehicles', description: 'Commute over traffic, and over everyone else.', price: penn(1_600_000), fame: 1_600, resaleBps: 7500, rarity: 'legendary', maxPerPlayer: 1, slot: 'ride', art: 'helicopter' }),
  item({ id: 'itm_speedboat', name: 'Harbour Speedboat', category: 'yachts', description: 'The yacht\'s little sibling, for popping out for oysters.', price: penn(180_000), fame: 300, resaleBps: 7000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'yacht' }),
  item({ id: 'itm_submarine', name: 'Personal Submarine', category: 'yachts', description: 'For when even a superyacht feels too public.', price: penn(3_200_000), fame: 2_600, resaleBps: 7000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'submarine' }),
  item({ id: 'itm_condo', name: 'Harbour-View Condo', category: 'property', description: 'Floor-to-ceiling windows, so the whole city can see your bathtub.', price: penn(650_000), fame: 700, resaleBps: 9200, rarity: 'rare', maxPerPlayer: 1, slot: 'home', art: 'penthouse', rentBpsPerDay: 15 }),
  item({ id: 'itm_castle', name: 'Mountain Castle', category: 'property', description: 'Forty rooms, two moats, one very confused postal service.', price: penn(6_500_000), fame: 4_400, resaleBps: 8800, rarity: 'legendary', maxPerPlayer: 1, slot: 'home', art: 'castle', rentBpsPerDay: 25 }),
  item({ id: 'itm_gold_toilet', name: 'Solid Gold Toilet', category: 'absurd', description: 'The throne room, literally.', price: penn(95_000), fame: 200, resaleBps: 8500, rarity: 'uncommon', maxPerPlayer: 1, slot: null, art: 'toilet' }),
  item({ id: 'itm_rocket_ticket', name: 'Suborbital Rocket Ticket', category: 'absurd', description: 'Eleven minutes of weightlessness and a lifetime of telling people about it. Non-refundable.', price: penn(750_000), fame: 1_100, resaleBps: 0, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'rocket' }),
  // ---- Jot Motors
  item({ id: 'itm_citymouse', name: 'Vroomfield Citymouse', category: 'vehicles', description: 'A sensible little runabout, upholstered in sensible gold.', price: penn(28_000), fame: 40, resaleBps: 6500, rarity: 'common', maxPerPlayer: 3, slot: 'ride', art: 'car' }),
  item({ id: 'itm_limo', name: 'Chauffeurbot Stretch Limo', category: 'vehicles', description: 'Driven by a robot who calls everyone "sir", including the robot.', price: penn(180_000), fame: 260, resaleBps: 6800, rarity: 'uncommon', maxPerPlayer: 2, slot: 'ride', art: 'car' }),
  item({ id: 'itm_v12', name: 'Torque Royale V12', category: 'vehicles', description: 'Twelve cylinders, two seats, zero luggage space. Perfect.', price: penn(850_000), fame: 980, resaleBps: 7200, rarity: 'rare', maxPerPlayer: 2, slot: 'ride', art: 'car' }),
  item({ id: 'itm_parade', name: 'Armoured Parade Car', category: 'vehicles', description: 'For waving at crowds from behind ten centimetres of glass.', price: penn(1_100_000), fame: 1200, resaleBps: 7500, rarity: 'rare', maxPerPlayer: 1, slot: 'ride', art: 'car' }),
  item({ id: 'itm_hypercar', name: 'Hypercar "Bullion"', category: 'vehicles', description: 'Solid-gold panels. Top speed limited mostly by its own weight.', price: penn(2_400_000), fame: 2600, resaleBps: 7000, rarity: 'legendary', maxPerPlayer: 1, slot: 'ride', art: 'car' }),
  item({ id: 'itm_tourer', name: '1931 Lion Tourer', category: 'vehicles', description: 'One of three ever built. The other two are in museums, sulking.', price: penn(3_800_000), fame: 3600, resaleBps: 8800, rarity: 'legendary', maxPerPlayer: 1, slot: 'ride', art: 'car' }),
  // ---- Marina
  item({ id: 'itm_dinghy', name: 'Inflatable Gold Dinghy', category: 'yachts', description: 'Technically a yacht. Spiritually a pool toy.', price: penn(9_000), fame: 18, resaleBps: 4000, rarity: 'common', maxPerPlayer: 3, slot: null, art: 'yacht' }),
  item({ id: 'itm_catamaran', name: 'Racing Catamaran', category: 'yachts', description: 'Two hulls, one ego. Wins every regatta it enters, eventually.', price: penn(320_000), fame: 420, resaleBps: 7000, rarity: 'uncommon', maxPerPlayer: 2, slot: null, art: 'yacht' }),
  item({ id: 'itm_partybus', name: 'Amphibious Party Bus', category: 'yachts', description: 'Drives into the harbour without slowing down. Deliberately.', price: penn(560_000), fame: 640, resaleBps: 6500, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'yacht' }),
  item({ id: 'itm_nightclub', name: 'Floating Nightclub', category: 'yachts', description: 'Three decks, two DJs and a bouncer who also captains the ship.', price: penn(2_600_000), fame: 2400, resaleBps: 7200, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'yacht' }),
  item({ id: 'itm_gigayacht', name: 'Gigayacht "Quarterly Results"', category: 'yachts', description: 'So large it has its own weather and a small parliament.', price: penn(18_000_000), fame: 9000, resaleBps: 7500, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'yacht' }),
  // ---- Jotbnb (property pays daily rent)
  item({ id: 'itm_studio', name: 'Studio on Penn Street', category: 'property', description: 'Small, central and rented to a junior analyst who is never home.', price: penn(120_000), fame: 60, resaleBps: 8500, rarity: 'common', maxPerPlayer: 3, slot: 'home', art: 'penthouse', rentBpsPerDay: 30 }),
  item({ id: 'itm_townhouse', name: 'Harbour Townhouse', category: 'property', description: 'Four storeys, a roof terrace and neighbours who own boats.', price: penn(480_000), fame: 300, resaleBps: 8500, rarity: 'uncommon', maxPerPlayer: 2, slot: 'home', art: 'penthouse', rentBpsPerDay: 32 }),
  item({ id: 'itm_lighthouse', name: 'Lighthouse Retreat', category: 'property', description: 'Converted, heated, and still technically warning ships.', price: penn(850_000), fame: 520, resaleBps: 8500, rarity: 'rare', maxPerPlayer: 1, slot: 'home', art: 'castle', rentBpsPerDay: 30 }),
  item({ id: 'itm_mansion', name: 'Marble Mansion', category: 'property', description: 'Forty rooms, sixty columns, one butler per column.', price: penn(3_500_000), fame: 1800, resaleBps: 8400, rarity: 'rare', maxPerPlayer: 1, slot: 'home', art: 'castle', rentBpsPerDay: 34 }),
  item({ id: 'itm_airshiphotel', name: 'Airship Hotel', category: 'property', description: 'A boutique hotel moored above the skyline. Guests pay extra for "down".', price: penn(12_000_000), fame: 5200, resaleBps: 8200, rarity: 'legendary', maxPerPlayer: 1, slot: 'home', art: 'island', rentBpsPerDay: 40 }),
  // ---- Jotheby's auction lots (one of a kind; never sold in stores)
  item({ id: 'lot_monocle', name: "The Founder's Monocle", category: 'absurd', description: "Worn by the first President of Jottonia, who could see a bargain from forty paces.", price: penn(50_000), fame: 180, resaleBps: 5000, rarity: 'common', maxPerPlayer: 1, slot: null, art: 'star', auctionOnly: true }),
  item({ id: 'lot_banknote', name: 'First Spenn Banknote', category: 'art', description: "Serial number 000001, signed by three Treasury ministers and one confused intern.", price: penn(80_000), fame: 260, resaleBps: 5000, rarity: 'uncommon', maxPerPlayer: 1, slot: null, art: 'painting', auctionOnly: true }),
  item({ id: 'lot_lionhead', name: 'Golden Lion Doorknocker', category: 'absurd', description: "Removed from the old Capitol during renovations. Knocks with authority.", price: penn(120_000), fame: 380, resaleBps: 5000, rarity: 'uncommon', maxPerPlayer: 1, slot: null, art: 'bull', auctionOnly: true }),
  item({ id: 'lot_meteor', name: 'Meteorite Paperweight', category: 'absurd', description: "Fell on Penn Street in 1987 and immediately raised the property values.", price: penn(160_000), fame: 500, resaleBps: 5000, rarity: 'uncommon', maxPerPlayer: 1, slot: null, art: 'moon', auctionOnly: true }),
  item({ id: 'lot_quill', name: 'The Constitution Quill', category: 'art', description: "Used to sign the Investor's Charter. Still faintly smells of ambition.", price: penn(220_000), fame: 650, resaleBps: 5000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'painting', auctionOnly: true }),
  item({ id: 'lot_tiara', name: 'Duchess of Gilt Tiara', category: 'jewelry', description: "Four hundred diamonds and one tasteful sapphire, for contrast.", price: penn(300_000), fame: 820, resaleBps: 5000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'tiara', auctionOnly: true }),
  item({ id: 'lot_crownjewel', name: 'The Harbour Pearl', category: 'jewelry', description: "Recovered from a sunken treasure galleon by a very determined diver.", price: penn(400_000), fame: 1000, resaleBps: 5000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'chain', auctionOnly: true }),
  item({ id: 'lot_portrait', name: 'Portrait of the First Banker', category: 'art', description: "Oil on canvas. The eyes follow your portfolio around the room.", price: penn(500_000), fame: 1200, resaleBps: 5000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'painting', auctionOnly: true }),
  item({ id: 'lot_globe', name: 'Solid-Gold Desk Globe', category: 'furniture', description: "Accurate to 1900, when the world was mostly gold-coloured anyway.", price: penn(650_000), fame: 1500, resaleBps: 5000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'star', auctionOnly: true }),
  item({ id: 'lot_throne', name: "The Senate Speaker's Chair", category: 'furniture', description: "Upholstered in velvet, gavel holster included.", price: penn(800_000), fame: 1800, resaleBps: 5000, rarity: 'rare', maxPerPlayer: 1, slot: null, art: 'throne', auctionOnly: true }),
  item({ id: 'lot_clock', name: 'Exchange Opening Bell', category: 'absurd', description: "Rang every trading day for a century. Now rings when you check your net worth.", price: penn(1_000_000), fame: 2200, resaleBps: 5000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'chandelier', auctionOnly: true }),
  item({ id: 'lot_statue', name: 'Bronze Bull of Penn Street (maquette)', category: 'art', description: "The sculptor's first model of the famous bull, with a slightly smugger expression.", price: penn(1_300_000), fame: 2700, resaleBps: 5000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'bull', auctionOnly: true }),
  item({ id: 'lot_egg', name: 'Jewelled Gold Egg', category: 'jewelry', description: "Opens to reveal a smaller egg, which opens to reveal a share certificate.", price: penn(1_600_000), fame: 3200, resaleBps: 5000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'star', auctionOnly: true }),
  item({ id: 'lot_car', name: 'Presidential Parade Roadster', category: 'vehicles', description: "Carried four presidents and one very lucky parade float judge.", price: penn(2_000_000), fame: 3800, resaleBps: 5000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'car', auctionOnly: true }),
  item({ id: 'lot_map', name: 'Treasure Map of the Gold Coast', category: 'art', description: "Allegedly genuine. The X has been redrawn several times.", price: penn(2_500_000), fame: 4500, resaleBps: 5000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'painting', auctionOnly: true }),
  item({ id: 'lot_crown', name: 'Crown of the Republic', category: 'jewelry', description: "Never worn — Jottonia has never had a king — but very much wanted.", price: penn(3_500_000), fame: 6000, resaleBps: 5000, rarity: 'legendary', maxPerPlayer: 1, slot: null, art: 'tiara', auctionOnly: true }),
];

export const CATALOG_BY_ID: Record<string, CatalogItem> = Object.fromEntries(CATALOG.map((i) => [i.id, i]));
