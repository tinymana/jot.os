import { penn, type Minor } from './money';

export type Sector =
  | 'technology' | 'energy' | 'automotive' | 'entertainment'
  | 'finance' | 'consumer' | 'healthcare' | 'industrial';

export const SECTORS: Record<Sector, { label: string; idx: number }> = {
  technology: { label: 'Technology', idx: 0 },
  energy: { label: 'Energy', idx: 1 },
  automotive: { label: 'Automotive', idx: 2 },
  entertainment: { label: 'Entertainment', idx: 3 },
  finance: { label: 'Finance', idx: 4 },
  consumer: { label: 'Consumer Goods', idx: 5 },
  healthcare: { label: 'Healthcare', idx: 6 },
  industrial: { label: 'Industrial', idx: 7 },
};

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
}

/**
 * Vertical-slice universe: 12 original satirical companies.
 * Any resemblance to real tickers is coincidental — flagged for rights review.
 */
export const COMPANIES: CompanyDef[] = [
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
    id: 'co_vrmf', ticker: 'VRMF', name: 'Vroomfield Motors', sector: 'automotive',
    tagline: 'Zero to sixty in a reasonable amount of time.',
    profile: 'Builds the Republic\'s favourite sedans and the controversial Vroomfield Hovercoupe. Recalls are a proud company tradition.',
    ceo: 'Dash Vroomfield III', founded: 1952, sharesOutstanding: 300_000_000,
    refPrice: penn(118.0), volPerDay: 0.03, beta: 1.25, driftPerDay: 0.0004, dividendPerDay: 0.0003,
    liquidityDepth: penn(30_000_000), color: '#d94a4a', products: ['the Hovercoupe', 'the Family Tank SUV', 'the Electric Roadster'],
  },
  {
    id: 'co_gltr', ticker: 'GLTR', name: 'Glitterbox Pictures', sector: 'entertainment',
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
    liquidityDepth: penn(70_000_000), color: '#d4af37', products: ['the Platinum Penn Account', 'gold-backed bonds', 'its private wealth desk'],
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
    id: 'co_crum', ticker: 'CRUM', name: 'Crumbly Biscuit Co.', sector: 'consumer',
    tagline: 'A Jottonian tradition, now 4% smaller.',
    profile: 'Makes the iconic Crumbly Gold biscuit and the Republic\'s most aggressively marketed breakfast cereal. Steady, sugary, defensive.',
    ceo: 'Hattie Crumb', founded: 1902, sharesOutstanding: 350_000_000,
    refPrice: penn(39.6), volPerDay: 0.012, beta: 0.6, driftPerDay: 0.0003, dividendPerDay: 0.001,
    liquidityDepth: penn(35_000_000), color: '#c98a4b', products: ['Crumbly Gold biscuits', 'Choco-Bomb cereal', 'a limited-edition caviar cookie'],
  },
  {
    id: 'co_luxl', ticker: 'LUXL', name: 'Lux & Lather', sector: 'consumer',
    tagline: 'Smell like money.',
    profile: 'Luxury cosmetics and fragrance house. Its "Eau de Penn" perfume reportedly smells like a freshly minted banknote.',
    ceo: 'Celeste Lather', founded: 1967, sharesOutstanding: 120_000_000,
    refPrice: penn(156.8), volPerDay: 0.024, beta: 1.05, driftPerDay: 0.0005, dividendPerDay: 0.0002,
    liquidityDepth: penn(20_000_000), color: '#b77fd6', products: ['Eau de Penn', 'Gold Flake Face Cream', 'the Yacht Club fragrance line'],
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
];

export const COMPANY_BY_TICKER: Record<string, CompanyDef> = Object.fromEntries(
  COMPANIES.map((c) => [c.ticker, c]),
);
