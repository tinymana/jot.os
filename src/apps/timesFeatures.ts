/**
 * Evergreen Jottonia Times features. These are editorial tributes, not market news: they never enter
 * state.news, never move prices and are the same for every citizen.
 */
export interface Feature { id: string; kicker: string; headline: string; dek: string; body: string[]; footnote: string; image?: string }

const ART: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../assets/feature/*.{png,webp,jpg,jpeg}', { eager: true, import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.split('/').pop()!.replace(/\.[a-z]+$/, ''), url]),
);

export const FEATURES: Feature[] = [
  {
    id: 'andersen',
    kicker: 'FROM THE ARCHIVES',
    headline: 'The Man Who Drew the Map',
    dek: 'Before there was a Penn Street, a Rich List or a single Spenn, there was Jahn Otto Andersen — and an idea.',
    body: [
      'Every Jottonian knows the bronze figure in Founders’ Square. Tourists photograph it, pigeons claim it, and day-traders eat their lunch on its steps. The plaque is short: “Jahn Otto Andersen — he built the Republic.”',
      'Long before JotOS put the Republic in your pocket, Andersen created the original Jottonia: an online country where citizens traded shares, chased fame, spent fortunes on gloriously useless things and argued about who was really the richest. Everything you do here grew from that game.',
      'The rivalry of the Rich List, the thrill of a well-timed trade and the joy of buying something absurd simply because you can — the Republic has always run on them, and it started with him.',
      'The monument faces the harbour, so that he can keep an eye on the market. Tradition says that citizens who touch the statue’s shoe before their first trade of the round will have a lucky month. The Bank of Jottonia declined to comment.',
      'Thank you, Jahn Otto, for the Republic we grew up trading in.',
    ],
    footnote: 'A tribute from Tiny Mana Studios. JotOS is an independent homage to the original Jottonia.',
    image: ART['andersen-monument'],
  },
];

export const FEATURE_BY_ID: Record<string, Feature> = Object.fromEntries(FEATURES.map((f) => [f.id, f]));
