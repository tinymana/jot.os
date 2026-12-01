import { penn, type Minor } from './money';

import { fundamentalsFor, generateUniverse, type Fundamentals, type Sector, type Tier } from './universe';
import { strKey } from './rng';

export { SECTORS, SECTOR_ORDER, TIERS, INDUSTRIES, LEGACY_SECTION, FOUNDING, playerCompanyDef, RUMOR_RULES, RUMOR_TEMPLATES, RUMOR_TIER_MULT, type Sector, type Tier, type Fundamentals, type DividendPolicy, type PlayerCompanyRow } from './universe';

export interface CompanyDef {
  /** Stable id; never reuse. */
  id: string;
  ticker: string;
  name: string;
  sector: Sector;
  tagline: string;
  profile: string;
  ceo: string;
  founded: number;
  sharesOutstanding: number;
  /** Starting reference price. */
  refPrice: Minor;
  /** Idiosyncratic volatility per market day (log-return σ). */
  volPerDay: number;
  /** Sensitivity to the market factor. */
  beta: number;
  /** Annual-ish drift per market day (tiny). */
  driftPerDay: number;
  /** Dividend paid per market day as a fraction of price (0 = none). */
  dividendPerDay: number;
  /** Simulated liquidity-provider depth, minor units. Larger = less slippage. */
  liquidityDepth: Minor;
  /** Brand colour for the company badge (original). */
  color: string;
  /** Product nouns used by news templates. */
  products: string[];
  /** Industry within the sector (e.g. "Banks"). */
  industry: string;
  tier: Tier;
  /** Fundamentals at listing; EPS then moves with each earnings report. */
  fundamentals: Fundamentals;
  /** Multiplier on the unscheduled company-event rate (big companies make more news). */
  eventRate: number;
  /** Days between scheduled earnings reports. */
  earningsEveryDays: number;
  /** Player-founded company (online rounds only). */
  player?: boolean;
  founder?: { id: string; name: string };
}

type HandMade = Omit<CompanyDef, 'industry' | 'tier' | 'fundamentals' | 'eventRate' | 'earningsEveryDays'>;

/**
 * Vertical-slice universe: 12 original satirical companies.
 * Any resemblance to real tickers is coincidental — flagged for rights review.
 */
const HAND_MADE: HandMade[] = [
  {
    id: 'co_pxvt', ticker: 'PXVT', name: 'Pixelvault Systems', sector: 'technology',
    tagline: 'Storing your memories at slightly above room temperature.',
    profile: 'Jottonia\'s largest cloud-storage provider. Operates the famous underground data vault beneath Mount Jot, where every citizen\'s photos of brunch are kept forever.',
    ceo: 'Ada Pixley', founded: 1998, sharesOutstanding: 400_000_000,
    refPrice: penn(142.5), volPerDay: 0.028, beta: 1.3, driftPerDay: 0.0006, dividendPerDay: 0,
    liquidityDepth: penn(40_000_000), color: '#5b8cff', products: ['VaultPhone sync', 'PixelCloud Infinity', 'the Memory Bank 3000'],
  },
  {
    id: 'co_quil', ticker: 'QUIL', name: 'Quillsoft', sector: 'technology',
    tagline: 'Office software for people who never leave the office.',
    profile: 'Makes JotWord, JotSheet and the beloved meeting-scheduler nobody asked for. Famous for its rubber-duck mascot and a suspiciously profitable licensing department.',
    ceo: 'Barnaby Quill', founded: 1984, sharesOutstanding: 900_000_000,
    refPrice: penn(88.2), volPerDay: 0.018, beta: 1.0, driftPerDay: 0.0005, dividendPerDay: 0.0004,
    liquidityDepth: penn(60_000_000), color: '#7c5cff', products: ['JotWord 2007', 'the Meeting Maximizer', 'Spreadsheet Pro Max'],
  },
  {
    id: 'co_spil', ticker: 'SPIL', name: 'Sunspill Petroleum', sector: 'energy',
    tagline: 'Fuelling the Republic, occasionally the ocean.',
    profile: 'Offshore drilling giant with rigs across the Gilded Gulf. Pays generous dividends and generous settlements in roughly equal measure.',
    ceo: 'Rex Gallon', founded: 1921, sharesOutstanding: 700_000_000,
    refPrice: penn(64.75), volPerDay: 0.022, beta: 0.8, driftPerDay: 0.0002, dividendPerDay: 0.0012,
    liquidityDepth: penn(45_000_000), color: '#e0803a', products: ['the Gulf Deepwater rig', 'SunSpill Premium Unleaded', 'a new pipeline'],
  },
  {
    id: 'co_brzw', ticker: 'BRZW', name: 'Breezeworks Renewables', sector: 'energy',
    tagline: 'We put windmills where your view used to be.',
    profile: 'Builds wind and tidal farms along the Jottonian coast. A darling of growth investors whenever the weather cooperates.',
    ceo: 'Gale Moreno', founded: 2003, sharesOutstanding: 250_000_000,
    refPrice: penn(31.4), volPerDay: 0.034, beta: 1.2, driftPerDay: 0.0008, dividendPerDay: 0,
    liquidityDepth: penn(18_000_000), color: '#3fbf9f', products: ['the Tidal Turbine Mk II', 'offshore wind farm "Big Breezy"', 'rooftop micro-mills'],
  },
  {
    id: 'co_vrmf', ticker: 'VRMF', name: 'Vroomfield Motors', sector: 'consumer',
    tagline: 'Zero to sixty in a reasonable amount of time.',
    profile: 'Builds the Republic\'s favourite sedans and the controversial Vroomfield Hovercoupe. Recalls are a proud company tradition.',
    ceo: 'Dash Vroomfield III', founded: 1952, sharesOutstanding: 300_000_000,
    refPrice: penn(118.0), volPerDay: 0.03, beta: 1.25, driftPerDay: 0.0004, dividendPerDay: 0.0003,
    liquidityDepth: penn(30_000_000), color: '#d94a4a', products: ['the Hovercoupe', 'the Family Tank SUV', 'the Electric Roadster'],
  },
  {
    id: 'co_gltr', ticker: 'GLTR', name: 'Glitterbox Pictures', sector: 'communication',
    tagline: 'Sequels to sequels since 1931.',
    profile: 'Hollywood-on-the-Bay film studio behind the "Capital Punishment" heist franchise and an alarming number of talking-animal musicals.',
    ceo: 'Starla Reels', founded: 1931, sharesOutstanding: 180_000_000,
    refPrice: penn(54.3), volPerDay: 0.032, beta: 1.1, driftPerDay: 0.0004, dividendPerDay: 0,
    liquidityDepth: penn(15_000_000), color: '#e04fa0', products: ['"Capital Punishment 7"', 'the GlitterPlus streaming service', 'a talking-hamster musical'],
  },
  {
    id: 'co_gldf', ticker: 'GLDF', name: 'Goldleaf Trust & Holdings', sector: 'finance',
    tagline: 'In Gold We Trust. In Goldleaf, slightly less.',
    profile: 'Jottonia\'s oldest private bank, custodian of the National Gold Reserve\'s spare keys. Conservative, dividend-rich, mildly smug.',
    ceo: 'Aurelia Vance', founded: 1889, sharesOutstanding: 500_000_000,
    refPrice: penn(212.0), volPerDay: 0.014, beta: 0.9, driftPerDay: 0.0003, dividendPerDay: 0.0009,
    liquidityDepth: penn(70_000_000), color: '#d4af37', products: ['the Platinum Spenn Account', 'gold-backed bonds', 'its private wealth desk'],
  },
  {
    id: 'co_trin', ticker: 'TRIN', name: 'Third Republic Insurance', sector: 'finance',
    tagline: 'Covering everything except what happened.',
    profile: 'Insures yachts, mansions and the occasional moon deed. Profits rise in calm years and evaporate during hurricane season.',
    ceo: 'Morty Premium', founded: 1946, sharesOutstanding: 220_000_000,
    refPrice: penn(47.9), volPerDay: 0.02, beta: 0.85, driftPerDay: 0.0003, dividendPerDay: 0.0008,
    liquidityDepth: penn(22_000_000), color: '#4a90a8', products: ['yacht cover', 'the Mansion Shield policy', 'catastrophe bonds'],
  },
  {
    id: 'co_crum', ticker: 'CRUM', name: 'Crumbly Biscuit Co.', sector: 'staples',
    tagline: 'A Jottonian tradition, now 4% smaller.',
    profile: 'Makes the iconic Crumbly Gold biscuit and the Republic\'s most aggressively marketed breakfast cereal. Steady, sugary, defensive.',
    ceo: 'Hattie Crumb', founded: 1902, sharesOutstanding: 350_000_000,
    refPrice: penn(39.6), volPerDay: 0.012, beta: 0.6, driftPerDay: 0.0003, dividendPerDay: 0.001,
    liquidityDepth: penn(35_000_000), color: '#c98a4b', products: ['Crumbly Gold biscuits', 'Choco-Bomb cereal', 'a limited-edition caviar cookie'],
  },
  {
    id: 'co_luxl', ticker: 'LUXL', name: 'Lux & Lather', sector: 'staples',
    tagline: 'Smell like money.',
    profile: 'Luxury cosmetics and fragrance house. Its "Eau de Spenn" perfume reportedly smells like a freshly minted banknote.',
    ceo: 'Celeste Lather', founded: 1967, sharesOutstanding: 120_000_000,
    refPrice: penn(156.8), volPerDay: 0.024, beta: 1.05, driftPerDay: 0.0005, dividendPerDay: 0.0002,
    liquidityDepth: penn(20_000_000), color: '#b77fd6', products: ['Eau de Spenn', 'Gold Flake Face Cream', 'the Yacht Club fragrance line'],
  },
  {
    id: 'co_pnca', ticker: 'PNCA', name: 'Panacea Labs', sector: 'healthcare',
    tagline: 'Results may vary. Wildly.',
    profile: 'Biotech firm with a pipeline of experimental treatments for baldness, boredom and "excessive humility". Trial results move the stock violently.',
    ceo: 'Dr. Ivy Cure', founded: 2009, sharesOutstanding: 150_000_000,
    refPrice: penn(73.1), volPerDay: 0.04, beta: 0.9, driftPerDay: 0.0006, dividendPerDay: 0,
    liquidityDepth: penn(14_000_000), color: '#4fc3e0', products: ['Hairevive', 'the anti-boredom pill', 'a gene therapy trial'],
  },
  {
    id: 'co_crne', ticker: 'CRNE', name: 'Ironclad Cranes', sector: 'industrial',
    tagline: 'Building the skyline, one delay at a time.',
    profile: 'Heavy-equipment maker whose cranes built most of Jottonia City\'s skyline, including the infamous half-finished Tower of Penn.',
    ceo: 'Hank Girder', founded: 1938, sharesOutstanding: 260_000_000,
    refPrice: penn(95.4), volPerDay: 0.019, beta: 1.0, driftPerDay: 0.0004, dividendPerDay: 0.0005,
    liquidityDepth: penn(28_000_000), color: '#8a96a8', products: ['the SkyHook 900 crane', 'autonomous bulldozers', 'the Tower of Penn contract'],
  },
  // ---- Phase 3 listings (IPO'd into the live market; no fabricated pre-listing history)
  {
    id: 'co_hive', ticker: 'HIVE', name: 'Hivemind Robotics', sector: 'technology',
    tagline: 'A butler in every mansion. Two in the big ones.',
    profile: 'Builds household robots for the Republic\'s elite: champagne pourers, yacht polishers and a lawn-mowing drone that has never once mown a lawn.',
    ceo: 'Otto Matic', founded: 2014, sharesOutstanding: 210_000_000,
    refPrice: penn(66.4), volPerDay: 0.036, beta: 1.4, driftPerDay: 0.0004, dividendPerDay: 0,
    liquidityDepth: penn(16_000_000), color: '#6fd0ff', products: ['the ButlerBot 9', 'a yacht-polishing drone', 'the RoboValet'],
  },
  {
    id: 'co_fzzn', ticker: 'FZZN', name: 'Fizzion Power', sector: 'energy',
    tagline: 'Fusion energy, any decade now.',
    profile: 'An experimental fusion utility whose reactor is either a world-changing breakthrough or a very expensive kettle. Analysts are split.',
    ceo: 'Dr. Nova Spark', founded: 2011, sharesOutstanding: 160_000_000,
    refPrice: penn(23.8), volPerDay: 0.042, beta: 1.3, driftPerDay: 0.0003, dividendPerDay: 0,
    liquidityDepth: penn(12_000_000), color: '#ff7ad9', products: ['the Tokamak Teapot', 'a pilot reactor', 'its first power contract'],
  },
  {
    id: 'co_chfr', ticker: 'CHFR', name: 'Chauffeurbot Mobility', sector: 'consumer',
    tagline: 'Self-driving limousines. Self-tipping coming soon.',
    profile: 'Runs a fleet of autonomous stretch limos across Jottonia City. Riders praise the minibar; pedestrians praise the airbags.',
    ceo: 'Miles Ferrari-Nope', founded: 2016, sharesOutstanding: 190_000_000,
    refPrice: penn(41.2), volPerDay: 0.032, beta: 1.2, driftPerDay: 0.0003, dividendPerDay: 0,
    liquidityDepth: penn(15_000_000), color: '#2b2b2b', products: ['the RoboLimo', 'its airport shuttle', 'the Chauffeurbot app'],
  },
  {
    id: 'co_yach', ticker: 'YACH', name: 'Marina Yachtworks', sector: 'consumer',
    tagline: 'If you have to ask, buy two.',
    profile: 'Builds superyachts in the Gilded Gulf shipyards. Order books swell when the market booms and sink when it doesn\'t.',
    ceo: 'Captain Bligh Goldsworth', founded: 1958, sharesOutstanding: 90_000_000,
    refPrice: penn(188.0), volPerDay: 0.026, beta: 1.35, driftPerDay: 0.0003, dividendPerDay: 0.0004,
    liquidityDepth: penn(18_000_000), color: '#1d6fa5', products: ['the 90-metre "Bull Run"', 'its submarine tender', 'a floating golf course'],
  },
  {
    id: 'co_jplx', ticker: 'JPLX', name: 'Jottoplex Arenas', sector: 'communication',
    tagline: 'Every seat a skybox.',
    profile: 'Owns the Republic\'s stadiums and the Golden Gladiators esports league. Ticket prices are a closely guarded state secret.',
    ceo: 'Roxy Megaphone', founded: 1977, sharesOutstanding: 140_000_000,
    refPrice: penn(58.9), volPerDay: 0.025, beta: 1.0, driftPerDay: 0.0003, dividendPerDay: 0.0006,
    liquidityDepth: penn(17_000_000), color: '#f05a28', products: ['the Golden Gladiators finals', 'a new floating stadium', 'skybox memberships'],
  },
  {
    id: 'co_sprk', ticker: 'SPRK', name: 'Sparkle Records', sector: 'communication',
    tagline: 'Hits. Mostly.',
    profile: 'Music label behind the chart-topping boy band The Dividends and the national anthem remix nobody requested.',
    ceo: 'Jazz Hands', founded: 1969, sharesOutstanding: 110_000_000,
    refPrice: penn(27.5), volPerDay: 0.035, beta: 1.05, driftPerDay: 0.0003, dividendPerDay: 0,
    liquidityDepth: penn(11_000_000), color: '#ffd23f', products: ['The Dividends\' new album', 'a stadium tour', 'the anthem remix'],
  },
  {
    id: 'co_vrcp', ticker: 'VRCP', name: 'Velvet Rope Capital', sector: 'finance',
    tagline: 'Members only. Returns optional.',
    profile: 'Private-equity house that buys companies, renames them, and sells them back to the people it bought them from.',
    ceo: 'Sterling Ledger', founded: 1994, sharesOutstanding: 130_000_000,
    refPrice: penn(134.0), volPerDay: 0.022, beta: 1.15, driftPerDay: 0.0003, dividendPerDay: 0.0007,
    liquidityDepth: penn(24_000_000), color: '#7a1f3d', products: ['its flagship fund', 'a hostile takeover', 'the members-only lounge'],
  },
  {
    id: 'co_bubl', ticker: 'BUBL', name: 'Bubblesip Beverages', sector: 'staples',
    tagline: 'The fizz that built a Republic.',
    profile: 'Makes Goldfizz soda, Spenn Punch and a sparkling water so premium it comes with a certificate of authenticity.',
    ceo: 'Fanny Fizzwater', founded: 1911, sharesOutstanding: 420_000_000,
    refPrice: penn(33.7), volPerDay: 0.013, beta: 0.65, driftPerDay: 0.0002, dividendPerDay: 0.0011,
    liquidityDepth: penn(32_000_000), color: '#2fbf71', products: ['Goldfizz soda', 'Spenn Punch', 'certified premium water'],
  },
  {
    id: 'co_grin', ticker: 'GRIN', name: 'Smilecraft Dental', sector: 'healthcare',
    tagline: 'Gold teeth for a golden age.',
    profile: 'Jottonia\'s largest dental chain and leading supplier of diamond grills. Recession-proof, until people stop smiling.',
    ceo: 'Dr. Pearl White', founded: 1983, sharesOutstanding: 170_000_000,
    refPrice: penn(49.6), volPerDay: 0.016, beta: 0.7, driftPerDay: 0.0003, dividendPerDay: 0.0008,
    liquidityDepth: penn(19_000_000), color: '#e9e4d4', products: ['diamond grills', 'whitening clinics', 'the 24-karat crown'],
  },
  {
    id: 'co_agls', ticker: 'AGLS', name: 'Ageless Biotech', sector: 'healthcare',
    tagline: 'Live forever. Or at least until the next earnings call.',
    profile: 'Develops longevity treatments for billionaires who refuse to leave their money to anyone. Trial news moves the stock hard.',
    ceo: 'Dr. Methuselah Grant', founded: 2018, sharesOutstanding: 95_000_000,
    refPrice: penn(112.0), volPerDay: 0.045, beta: 0.95, driftPerDay: 0.0004, dividendPerDay: 0,
    liquidityDepth: penn(13_000_000), color: '#9be564', products: ['the Forever Serum', 'a longevity trial', 'cryo-suites'],
  },
  {
    id: 'co_grsh', ticker: 'GRSH', name: 'Goldrush Mining Corp', sector: 'materials',
    tagline: 'In Gold We Trust. In Goldrush, we dig.',
    profile: 'Mines the Republic\'s gold — and, according to rumour, the Moon. Tends to rally whenever gold makes headlines.',
    ceo: 'Nugget McGraw', founded: 1899, sharesOutstanding: 330_000_000,
    refPrice: penn(71.3), volPerDay: 0.027, beta: 0.9, driftPerDay: 0.0003, dividendPerDay: 0.0006,
    liquidityDepth: penn(26_000_000), color: '#c9a227', products: ['the Mother Lode mine', 'gold bullion', 'a lunar prospecting probe'],
  },
  {
    id: 'co_lift', ticker: 'LIFT', name: 'Skyhigh Elevators', sector: 'industrial',
    tagline: 'Going up. Usually.',
    profile: 'Installs the elevators in every Jottonian skyscraper, including the one that only stops at penthouse floors.',
    ceo: 'Otis Upward', founded: 1931, sharesOutstanding: 150_000_000,
    refPrice: penn(84.1), volPerDay: 0.017, beta: 0.95, driftPerDay: 0.0003, dividendPerDay: 0.0007,
    liquidityDepth: penn(21_000_000), color: '#5c6f91', products: ['the PenthouseExpress', 'glass sky-lifts', 'a maintenance contract'],
  },
];

const HAND_META: Record<string, [string, Tier]> = {
  PXVT: ['IT Services', 'mega'], QUIL: ['Software', 'large'], SPIL: ['Oil & Gas', 'mega'], BRZW: ['Renewables', 'large'],
  VRMF: ['Automobiles', 'large'], GLTR: ['Media & Entertainment', 'large'], GLDF: ['Banks', 'mega'], TRIN: ['Insurance', 'large'],
  CRUM: ['Food & Beverage', 'large'], LUXL: ['Household & Personal Care', 'large'], PNCA: ['Pharmaceuticals', 'large'], CRNE: ['Construction & Engineering', 'large'],
  HIVE: ['Machinery', 'mid'], FZZN: ['Nuclear & Fusion', 'mid'], CHFR: ['Automobiles', 'mid'], YACH: ['Leisure & Yachting', 'mid'],
  JPLX: ['Media & Entertainment', 'mid'], SPRK: ['Media & Entertainment', 'mid'], VRCP: ['Asset Management', 'mid'], BUBL: ['Beverages', 'mid'],
  GRIN: ['Health Care Providers', 'mid'], AGLS: ['Biotechnology', 'mid'], GRSH: ['Gold & Precious Metals', 'large'], LIFT: ['Machinery', 'mid'],
};

/** The 24 hand-written companies. The first 12 make up the Jot-12 index. */
export const COMPANIES: CompanyDef[] = HAND_MADE.map((c) => {
  const [industry, tier] = HAND_META[c.ticker];
  return {
    ...c, industry, tier,
    fundamentals: (() => {
      const f = fundamentalsFor(strKey(c.ticker), c.sector, tier, c.refPrice, c.sharesOutstanding);
      // Dividend payers are profitable.
      return c.dividendPerDay > 0 && f.eps < 0 ? { ...f, eps: -f.eps, netMargin: -f.netMargin } : f;
    })(),
    eventRate: 1, earningsEveryDays: 7,
  };
});

export const JOT12: string[] = COMPANIES.slice(0, 12).map((c) => c.ticker);

/** Maximum universe size. Listings are a prefix of this list (config.universeSize). */
export const MAX_UNIVERSE = 2_000;

/** The full listed-company universe: hand-made companies first, then generated ones (stable order). */
export const UNIVERSE: CompanyDef[] = [
  ...COMPANIES,
  ...generateUniverse(MAX_UNIVERSE - COMPANIES.length, new Set(COMPANIES.map((c) => c.ticker)), new Set(COMPANIES.map((c) => c.name.toLowerCase()))),
];

export const COMPANY_BY_TICKER: Record<string, CompanyDef> = Object.fromEntries(
  UNIVERSE.map((c) => [c.ticker, c]),
);

export const UNIVERSE_INDEX: Record<string, number> = Object.fromEntries(UNIVERSE.map((c, i) => [c.ticker, i]));

/** Player-founded companies currently known (registered from server data each run/poll). */
export const PLAYER_COMPANIES: CompanyDef[] = [];
/** Bumped whenever the player-company set changes (cache key for listedDefs). */
export const playerCompaniesVersion = { n: 0 };

/** Replace the set of player-founded company definitions. Deterministic: the same rows give the same defs everywhere. */
export function registerPlayerCompanies(defs: CompanyDef[]) {
  for (const d of PLAYER_COMPANIES) if (COMPANY_BY_TICKER[d.ticker] === d) delete COMPANY_BY_TICKER[d.ticker];
  PLAYER_COMPANIES.length = 0;
  playerCompaniesVersion.n++;
  for (const d of defs) {
    if (UNIVERSE_INDEX[d.ticker] !== undefined) continue; // never shadow a listed universe company
    PLAYER_COMPANIES.push(d);
    COMPANY_BY_TICKER[d.ticker] = d;
  }
}
