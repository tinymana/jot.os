/** Medal art from src/assets/badges/*.webp (see docs/ART_LIST.md). Falls back to nothing when a badge has no art. */
const BADGES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../assets/badges/*.{png,webp,jpg,jpeg}', { eager: true, import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.split('/').pop()!.replace(/\.[a-z]+$/, ''), url]),
);

export const badgeUrl = (key: string): string | undefined => BADGES[key];

/** Trophy names → medal art. */
export function trophyKey(name: string): string {
  if (/champion/i.test(name)) return 'trophy-champion';
  if (/podium/i.test(name)) return 'trophy-podium';
  if (/famous/i.test(name)) return 'trophy-famous';
  if (/double/i.test(name)) return 'trophy-double';
  if (/promoted/i.test(name)) return 'trophy-promoted';
  if (/found/i.test(name)) return 'trophy-founder';
  return 'trophy-champion';
}

export function Medal({ k, size = 40, dim = false }: { k: string; size?: number; dim?: boolean }) {
  const url = BADGES[k];
  if (!url) return null;
  return <img src={url} alt="" aria-hidden="true" width={size} height={size} loading="lazy" style={{ width: size, height: size, flex: 'none', filter: dim ? 'grayscale(1) opacity(0.45)' : undefined }} />;
}
