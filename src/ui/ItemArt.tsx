import type { CatalogItem } from '../engine/catalog';
import { Icon } from './Icons';

/** Placeholder product art: category glyph on a rarity-tinted tile. Swap for approved art later. */
const GLYPH: Record<string, string> = {
  tee: 'bag', tracksuit: 'bag', suit: 'id', chain: 'chain', grill: 'diamond', watch: 'watch', watch_gold: 'watch',
  case: 'id', tv: 'news', throne: 'crown', aquarium: 'ship', painting: 'sun', bull: 'trophy', scooter: 'bolt',
  car: 'car', yacht: 'ship', penthouse: 'building', island: 'leaf', star: 'star', moon: 'moon',
  sneakers: 'bag', coat: 'id', cufflinks: 'diamond', tiara: 'crown', bathtub: 'home', chandelier: 'spark', cat: 'star',
  jetski: 'bolt', helicopter: 'rocket', submarine: 'anchor', castle: 'building', toilet: 'crown', rocket: 'rocket',
};
const RARITY: Record<CatalogItem['rarity'], [string, string]> = {
  common: ['#2b3657', '#1a2240'],
  uncommon: ['#1f5a4b', '#123a31'],
  rare: ['#4b2f78', '#2a1a48'],
  legendary: ['#8a6a1f', '#3d2c08'],
};

/** Real item art dropped into src/assets/items/<id>.(png|webp|jpg) replaces the placeholder automatically (see docs/ART_LIST.md). */
const ITEM_IMAGES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../assets/items/*.{png,webp,jpg,jpeg}', { eager: true, import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.split('/').pop()!.replace(/\.[a-z]+$/, ''), url]),
);

export function ItemArt({ item, size = 72 }: { item: CatalogItem; size?: number }) {
  const [a, b] = RARITY[item.rarity];
  const img = ITEM_IMAGES[item.id];
  if (img) {
    return <img src={img} alt="" aria-hidden="true" loading="lazy" decoding="async" width={size} height={size}
      style={{ width: size, height: size, borderRadius: size * 0.24, objectFit: 'cover', flex: 'none', background: `radial-gradient(circle at 30% 20%, ${a}, ${b})` }} />;
  }
  return (
    <span aria-hidden="true" style={{
      width: size, height: size, borderRadius: size * 0.24, display: 'inline-grid', placeItems: 'center', flex: 'none',
      background: `radial-gradient(circle at 30% 20%, ${a}, ${b})`, color: item.rarity === 'legendary' ? '#f7e3a6' : '#ecc976',
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)', border: '1px solid rgba(236,201,118,0.25)',
    }}>
      <Icon name={GLYPH[item.art] ?? 'star'} size={size * 0.5} weight={1.6} />
    </span>
  );
}
