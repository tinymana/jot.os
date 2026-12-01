/**
 * Procedural listed-company universe (Phase 3 market expansion).
 *
 * Deterministic: every company is a pure function of its index and a fixed universe salt, so the
 * first N companies are identical everywhere (server, client, tests) and growing the universe
 * never changes companies that already exist. No runtime randomness.
 *
 * Names are generated from original word pools. Any resemblance to a real company or ticker is
 * coincidental — flagged for rights review with the rest of the provisional naming.
 */
import { hash32 } from './rng';
import { penn, type Minor } from './money';

export type Sector =
  | 'technology' | 'healthcare' | 'finance' | 'consumer' | 'staples' | 'communication'
  | 'industrial' | 'energy' | 'materials' | 'utilities' | 'realestate';

export type Tier = 'mega' | 'large' | 'mid' | 'small' | 'micro';

export interface SectorInfo {
  label: string;
  short: string;
  /** Stable index for the sector factor's random stream. Never reuse. */
  idx: number;
  vol: [number, number];
  beta: [number, number];
  /** Probability a company pays a dividend, and the per-market-day yield range. */
  divChance: number;
  divYield: [number, number];
  pe: [number, number];
  margin: [number, number];
  debt: [number, number];
  /** Probability a small/micro company is loss-making. */
  lossChance: number;
  color: string;
}

/** Eleven sectors modelled on how real exchanges classify listings. */
export const SECTORS: Record<Sector, SectorInfo> = {
  technology:    { label: 'Information Technology', short: 'Tech',        idx: 0,  vol: [0.022, 0.045], beta: [1.1, 1.6], divChance: 0.25, divYield: [0.0002, 0.0005], pe: [22, 60], margin: [0.10, 0.32], debt: [0.0, 0.6], lossChance: 0.35, color: '#5b8cff' },
  energy:        { label: 'Energy',                 short: 'Energy',      idx: 1,  vol: [0.020, 0.040], beta: [0.8, 1.3], divChance: 0.65, divYield: [0.0006, 0.0012], pe: [7, 16],  margin: [0.05, 0.18], debt: [0.3, 1.2], lossChance: 0.2,  color: '#f2994a' },
  communication: { label: 'Communication Services', short: 'Comms',       idx: 3,  vol: [0.020, 0.042], beta: [0.9, 1.4], divChance: 0.35, divYield: [0.0003, 0.0008], pe: [14, 40], margin: [0.08, 0.25], debt: [0.2, 1.4], lossChance: 0.3,  color: '#c86bfa' },
  finance:       { label: 'Financials',             short: 'Finance',     idx: 4,  vol: [0.014, 0.030], beta: [1.0, 1.4], divChance: 0.75, divYield: [0.0005, 0.0010], pe: [8, 15],  margin: [0.15, 0.35], debt: [0.8, 3.0], lossChance: 0.1,  color: '#e2b84b' },
  consumer:      { label: 'Consumer Discretionary', short: 'Discretionary', idx: 5, vol: [0.018, 0.040], beta: [1.0, 1.5], divChance: 0.35, divYield: [0.0003, 0.0008], pe: [14, 35], margin: [0.04, 0.16], debt: [0.3, 1.5], lossChance: 0.25, color: '#ff6f91' },
  healthcare:    { label: 'Health Care',            short: 'Health',      idx: 6,  vol: [0.016, 0.050], beta: [0.6, 1.1], divChance: 0.4,  divYield: [0.0003, 0.0008], pe: [15, 40], margin: [0.08, 0.28], debt: [0.1, 0.9], lossChance: 0.5,  color: '#4fd1c5' },
  industrial:    { label: 'Industrials',            short: 'Industrials', idx: 7,  vol: [0.014, 0.030], beta: [0.9, 1.3], divChance: 0.6,  divYield: [0.0004, 0.0009], pe: [13, 26], margin: [0.06, 0.16], debt: [0.3, 1.2], lossChance: 0.15, color: '#8fa3bf' },
  staples:       { label: 'Consumer Staples',       short: 'Staples',     idx: 8,  vol: [0.010, 0.022], beta: [0.5, 0.8], divChance: 0.8,  divYield: [0.0006, 0.0011], pe: [16, 28], margin: [0.05, 0.15], debt: [0.3, 1.1], lossChance: 0.05, color: '#9be564' },
  materials:     { label: 'Materials',              short: 'Materials',   idx: 9,  vol: [0.018, 0.038], beta: [0.8, 1.3], divChance: 0.55, divYield: [0.0004, 0.0010], pe: [9, 20],  margin: [0.06, 0.20], debt: [0.2, 1.0], lossChance: 0.2,  color: '#c9a227' },
  utilities:     { label: 'Utilities',              short: 'Utilities',   idx: 10, vol: [0.008, 0.016], beta: [0.3, 0.6], divChance: 0.95, divYield: [0.0008, 0.0014], pe: [13, 20], margin: [0.08, 0.16], debt: [1.0, 2.2], lossChance: 0.02, color: '#56ccf2' },
  realestate:    { label: 'Real Estate',            short: 'Real Estate', idx: 11, vol: [0.012, 0.026], beta: [0.7, 1.1], divChance: 0.9,  divYield: [0.0008, 0.0015], pe: [18, 40], margin: [0.15, 0.40], debt: [0.8, 2.0], lossChance: 0.08, color: '#d4a373' },
};

export const SECTOR_ORDER: Sector[] = ['technology', 'healthcare', 'finance', 'consumer', 'communication', 'industrial', 'staples', 'energy', 'materials', 'utilities', 'realestate'];

/** Older articles were filed under these sections before the 11-sector model. */
export const LEGACY_SECTION: Record<string, Sector> = { automotive: 'consumer', entertainment: 'communication' };

interface IndustryDef {
  sector: Sector;
  name: string;
  /** Word stems used to build names. */
  cores: string[];
  suffixes: string[];
  products: string[];
  blurbs: string[];
}

const IND = (sector: Sector, name: string, cores: string[], suffixes: string[], products: string[], blurbs: string[]): IndustryDef =>
  ({ sector, name, cores, suffixes, products, blurbs });

export const INDUSTRIES: IndustryDef[] = [
  // Information Technology
  IND('technology', 'Software', ['Code', 'Byte', 'Logic', 'Stack', 'Pixel', 'Quill', 'Script', 'Loop', 'Vector', 'Kernel'], ['Software', 'Labs', 'Systems', 'Technologies'],
    ['an enterprise suite', 'a subscription app', 'the autocorrect engine', 'a spreadsheet for yachts', 'a productivity tool', 'cloud payroll'],
    ['Sells software that every office in the Republic pays for and nobody can explain.', 'Its flagship app has more settings than users.']),
  IND('technology', 'Semiconductors', ['Silicon', 'Wafer', 'Gate', 'Volt', 'Chip', 'Photon', 'Lattice', 'Diode'], ['Semiconductor', 'Microsystems', 'Devices', 'Foundry'],
    ['a 2-nanometre chip', 'a gold-plated processor', 'memory modules', 'an AI accelerator', 'a new fab', 'quantum-ish wafers'],
    ['Etches chips so small that the press release needs a microscope.', 'Supplies the processors inside half the Republic\'s gadgets.']),
  IND('technology', 'Hardware & Devices', ['Gadget', 'Orbit', 'Gizmo', 'Prism', 'Glimmer', 'Halo', 'Beacon', 'Ember'], ['Devices', 'Electronics', 'Hardware', 'Industries'],
    ['a foldable phone', 'smart sunglasses', 'a gold smartwatch', 'wireless earbuds', 'a holographic tablet', 'a talking doorbell'],
    ['Makes gadgets in eleven shades of gold.', 'Its phones are famous for their battery life and infamous for their price.']),
  IND('technology', 'IT Services', ['Consult', 'Network', 'Matrix', 'Bridge', 'Relay', 'Nexus', 'Sync', 'Signal'], ['Consulting', 'Services', 'Solutions', 'Partners'],
    ['a government IT contract', 'a digital transformation', 'help-desk outsourcing', 'a data migration', 'a turnaround programme'],
    ['Will fix your computer for a retainer the size of a small island.', 'Runs the Republic\'s back offices, mostly with spreadsheets.']),
  IND('technology', 'Cybersecurity', ['Shield', 'Vault', 'Bastion', 'Cipher', 'Lock', 'Sentinel', 'Aegis', 'Rampart'], ['Security', 'Cyber', 'Defense Systems', 'Labs'],
    ['a firewall', 'a password vault', 'a threat-intel feed', 'a zero-trust suite', 'an encrypted yacht network'],
    ['Protects the Republic\'s secrets, including where the good brunch spots are.', 'Claims to have never been hacked. Twice.']),
  // Health Care
  IND('healthcare', 'Pharmaceuticals', ['Cura', 'Remedy', 'Vita', 'Tonic', 'Elixir', 'Salve', 'Panacea', 'Balm'], ['Pharma', 'Therapeutics', 'Laboratories', 'Medicines'],
    ['a blockbuster pill', 'a hangover cure', 'a generic', 'a late-stage trial', 'a sunscreen tablet', 'a new vaccine'],
    ['Makes pills for problems you didn\'t know you had.', 'Its cough syrup is a national treasure.']),
  IND('healthcare', 'Biotechnology', ['Gene', 'Helix', 'Cell', 'Bio', 'Protea', 'Myco', 'Neuro', 'Enzyme'], ['Bio', 'Biosciences', 'Genomics', 'Therapeutics'],
    ['a gene therapy', 'a phase II trial', 'a longevity serum', 'a lab-grown truffle', 'an antibody'],
    ['Burns cash on science and hopes for a breakthrough before the money runs out.', 'One positive trial away from glory — or one negative trial away from silence.']),
  IND('healthcare', 'Medical Devices', ['Pulse', 'Scope', 'Stent', 'Sonic', 'Optic', 'Cardio', 'Ortho', 'Lumen'], ['Medical', 'Instruments', 'Devices', 'Surgical'],
    ['a robotic surgeon', 'a heart monitor', 'a gold-plated hip', 'designer hearing aids', 'a scanner'],
    ['Builds machines that go "beep" with great authority.', 'Its surgical robot has a better bedside manner than most doctors.']),
  IND('healthcare', 'Health Care Providers', ['Care', 'Haven', 'Wellness', 'Clinic', 'Harbor', 'Mercy', 'Kindred', 'Sana'], ['Health', 'Care Group', 'Clinics', 'Hospitals'],
    ['a private hospital', 'spa clinics', 'a wellness retreat', 'concierge medicine', 'a dental chain'],
    ['Runs clinics where the waiting room has a champagne bar.', 'Treats the Republic\'s elite, and bills them accordingly.']),
  // Financials
  IND('finance', 'Banks', ['Sterling', 'Crown', 'Ducat', 'Florin', 'Ledger', 'Mint', 'Treasury', 'Coffer'], ['Bank', 'Bancorp', 'Savings', 'Financial'],
    ['a gold credit card', 'a mortgage book', 'private banking', 'a savings bond', 'a branch network'],
    ['Lends money to people who prove they don\'t need it.', 'Its vault is a tourist attraction; its fees are not.']),
  IND('finance', 'Insurance', ['Assure', 'Safeguard', 'Harbour', 'Anchor', 'Shelter', 'Keystone', 'Bulwark', 'Mainstay'], ['Insurance', 'Assurance', 'Mutual', 'Re'],
    ['yacht insurance', 'monocle cover', 'a reinsurance treaty', 'a life policy', 'storm cover'],
    ['Insures anything, including your feelings, for a premium.', 'Has paid out on three lost tiaras this year alone.']),
  IND('finance', 'Asset Management', ['Capital', 'Summit', 'Fortune', 'Legacy', 'Meridian', 'Apex', 'Pinnacle', 'Bounty'], ['Capital', 'Asset Management', 'Partners', 'Investments'],
    ['a hedge fund', 'a gold ETF', 'a private-equity deal', 'a pension mandate', 'a family office'],
    ['Manages other people\'s money with remarkable confidence.', 'Its funds beat the market about as often as they don\'t.']),
  IND('finance', 'Exchanges & Brokers', ['Bourse', 'Ticker', 'Bid', 'Floor', 'Quote', 'Trade', 'Clearing', 'Bell'], ['Exchange', 'Brokerage', 'Markets', 'Securities'],
    ['a trading platform', 'a clearing house', 'a new index', 'market data', 'a commission cut'],
    ['Takes a small cut of everything everyone trades.', 'Rings the opening bell louder than anyone.']),
  IND('finance', 'Fintech', ['Pay', 'Coin', 'Wallet', 'Swipe', 'Tap', 'Spenn', 'Ledgr', 'Flow'], ['Pay', 'Finance', 'Technologies', 'Fintech'],
    ['a payments app', 'buy-now-pay-later', 'a robo-advisor', 'a digital wallet', 'a gold-backed token (strictly fictional)'],
    ['Disrupting banking by doing banking, but in an app.', 'Its app sends confetti when you pay a parking fine.']),
  // Consumer Discretionary
  IND('consumer', 'Automobiles', ['Motor', 'Torque', 'Piston', 'Cruise', 'Velo', 'Drive', 'Coupe', 'Chrome'], ['Motors', 'Automotive', 'Motor Works', 'Cars'],
    ['a hypercar', 'an electric limousine', 'a convertible', 'a self-driving sedan', 'a gold-trimmed SUV'],
    ['Builds cars that are mostly bonnet.', 'Every model ships with a heated cup holder for your monocle.']),
  IND('consumer', 'Luxury Goods', ['Gilt', 'Velvet', 'Opal', 'Satin', 'Jewel', 'Regal', 'Bijou', 'Aurum'], ['Maison', 'Luxury', 'Couture', '& Fils'],
    ['a diamond handbag', 'a limited watch', 'a cashmere collection', 'gold sneakers', 'a perfume'],
    ['Sells things whose price is the point.', 'Its waiting list has a waiting list.']),
  IND('consumer', 'Hotels & Resorts', ['Palace', 'Lagoon', 'Riviera', 'Oasis', 'Villa', 'Grand', 'Azure', 'Cove'], ['Resorts', 'Hotels', 'Hospitality', 'Leisure'],
    ['a seven-star resort', 'a floating hotel', 'a casino-free spa', 'a ski chalet', 'a private island'],
    ['Runs hotels where the towels are folded into swans, then into larger swans.', 'Its rooftop pool can be seen from the airship.']),
  IND('consumer', 'Retail', ['Market', 'Emporium', 'Bazaar', 'Arcade', 'Outlet', 'Boutique', 'Galleria', 'Depot'], ['Stores', 'Retail', 'Brands', '& Co.'],
    ['a flagship store', 'a holiday sale', 'an online shop', 'a loyalty card', 'a department store'],
    ['Sells everything, sometimes on purpose.', 'Its holiday sales cause small traffic jams across the capital.']),
  IND('consumer', 'Restaurants', ['Bistro', 'Grill', 'Truffle', 'Saffron', 'Brasserie', 'Feast', 'Caviar', 'Pantry'], ['Restaurants', 'Dining', 'Kitchens', 'Group'],
    ['a tasting menu', 'gold-leaf burgers', 'a franchise', 'a delivery app', 'a celebrity chef'],
    ['Serves very small portions on very large plates.', 'Its signature dish is a lobster in a smaller lobster.']),
  IND('consumer', 'Leisure & Yachting', ['Marina', 'Regatta', 'Helm', 'Keel', 'Spinnaker', 'Tide', 'Mariner', 'Bow'], ['Yachts', 'Marine', 'Leisure', 'Boatworks'],
    ['a superyacht', 'a jet ski', 'a marina berth', 'a submarine', 'a regatta sponsorship'],
    ['Builds boats bigger than most apartment blocks.', 'Its order book is a who\'s who of the Republic\'s rich.']),
  // Consumer Staples
  IND('staples', 'Food & Beverage', ['Crumb', 'Harvest', 'Orchard', 'Butter', 'Honey', 'Grain', 'Pantry', 'Oat'], ['Foods', 'Brands', 'Co.', 'Kitchens'],
    ['a biscuit', 'a breakfast cereal', 'snack bars', 'frozen dumplings', 'a jam'],
    ['Makes the snacks in every Jottonian cupboard.', 'Its biscuits are dunked twelve million times a day.']),
  IND('staples', 'Beverages', ['Fizz', 'Brew', 'Spring', 'Bubble', 'Citrus', 'Tonic', 'Cascade', 'Nectar'], ['Beverages', 'Drinks', 'Bottling', 'Brewing'],
    ['a sparkling water', 'a cola', 'a kombucha', 'an energy drink', 'a premium coffee'],
    ['Bottles fizz for a thirsty Republic.', 'Its gold-label water is just water, but in gold.']),
  IND('staples', 'Household & Personal Care', ['Lather', 'Bloom', 'Petal', 'Gleam', 'Fresh', 'Silk', 'Pure', 'Breeze'], ['Home', 'Care', 'Products', 'Labs'],
    ['a shampoo', 'a dish soap', 'a moisturiser', 'a toothpaste', 'a scented candle'],
    ['Keeps the Republic clean, shiny and faintly scented.', 'Its toothpaste promises a smile worth a fortune.']),
  IND('staples', 'Grocery', ['Basket', 'Grocer', 'Larder', 'Farm', 'Market', 'Fresh', 'Cart', 'Field'], ['Grocers', 'Markets', 'Supermarkets', 'Foodstores'],
    ['a supermarket chain', 'a delivery service', 'own-label goods', 'a loyalty scheme', 'organic produce'],
    ['Sells bread and milk at prices that make headlines.', 'Every Jottonian has argued in its car park.']),
  // Communication Services
  IND('communication', 'Media & Entertainment', ['Glitter', 'Studio', 'Reel', 'Marquee', 'Spotlight', 'Encore', 'Premiere', 'Scene'], ['Pictures', 'Studios', 'Media', 'Entertainment'],
    ['a blockbuster', 'a streaming series', 'a reality show', 'a film franchise', 'a talk show'],
    ['Makes movies about rich people for rich people.', 'Its award shows run longer than its films.']),
  IND('communication', 'Telecom', ['Wave', 'Signal', 'Tower', 'Ring', 'Link', 'Fibre', 'Echo', 'Dial'], ['Telecom', 'Communications', 'Networks', 'Wireless'],
    ['a 6G network', 'a fibre rollout', 'a satellite constellation', 'a phone plan', 'an undersea cable'],
    ['Owns the masts that keep JotNet at five bars.', 'Its customer service hold music has a fan club.']),
  IND('communication', 'Interactive & Social', ['Chirp', 'Buzz', 'Follow', 'Feed', 'Snap', 'Story', 'Like', 'Echo'], ['Social', 'Interactive', 'Online', 'Digital'],
    ['a social app', 'an ad platform', 'a creator fund', 'a dating app', 'a short-video feed'],
    ['Turns your attention into revenue, very efficiently.', 'Its app is open on every phone in the Republic right now.']),
  IND('communication', 'Games', ['Quest', 'Arcade', 'Joystick', 'Pixel', 'Level', 'Dungeon', 'Combo', 'Spawn'], ['Games', 'Interactive', 'Studios', 'Entertainment'],
    ['a role-playing game', 'a mobile hit', 'an esports league', 'a console exclusive', 'a sequel'],
    ['Makes games the Republic plays instead of working.', 'Its last release crashed the national grid at launch.']),
  IND('communication', 'Publishing', ['Press', 'Gazette', 'Herald', 'Ink', 'Courier', 'Page', 'Quill', 'Chronicle'], ['Publishing', 'Media', 'Press', 'News'],
    ['a newspaper', 'a magazine', 'a podcast network', 'a paywall', 'a bestseller'],
    ['Prints news, gossip and the occasional fact.', 'Its society pages decide who is anybody.']),
  // Industrials
  IND('industrial', 'Aerospace & Airships', ['Aero', 'Zeppelin', 'Skyward', 'Jet', 'Altitude', 'Contrail', 'Glide', 'Stratos'], ['Aerospace', 'Airships', 'Aviation', 'Aero'],
    ['an airship', 'a private jet', 'a space tourism flight', 'jet engines', 'a drone fleet'],
    ['Builds the airships drifting over the skyline.', 'Its private jets come with optional chandeliers.']),
  IND('industrial', 'Construction & Engineering', ['Ironclad', 'Granite', 'Girder', 'Keystone', 'Column', 'Arch', 'Mortar', 'Beam'], ['Construction', 'Engineering', 'Builders', 'Group'],
    ['a skyscraper', 'a bridge', 'a marble plaza', 'a stadium', 'a tunnel'],
    ['Builds the towers that everyone else names after themselves.', 'Its cranes outnumber the Republic\'s trees.']),
  IND('industrial', 'Machinery', ['Gear', 'Cog', 'Turbine', 'Lathe', 'Forge', 'Crank', 'Rivet', 'Hydra'], ['Machinery', 'Industries', 'Works', 'Manufacturing'],
    ['industrial robots', 'a tractor', 'an excavator', 'a 3D printer', 'elevators'],
    ['Makes the machines that make the machines.', 'Its robots assemble yachts, and occasionally themselves.']),
  IND('industrial', 'Transport & Logistics', ['Freight', 'Cargo', 'Express', 'Courier', 'Haul', 'Rail', 'Convoy', 'Port'], ['Logistics', 'Freight', 'Transport', 'Shipping'],
    ['a container fleet', 'same-day delivery', 'a rail line', 'a cargo airship', 'a warehouse robot'],
    ['Moves the Republic\'s stuff from where it is to where it\'s wanted.', 'Delivers anything in a day, or your next delivery is late too.']),
  IND('industrial', 'Business Services', ['Concierge', 'Butler', 'Staff', 'Office', 'Ledger', 'Audit', 'Clerk', 'Desk'], ['Services', 'Group', 'Worldwide', 'Associates'],
    ['a staffing contract', 'an audit', 'a butler academy', 'office leases', 'a security detail'],
    ['Provides butlers, bodyguards and bookkeepers to the elite.', 'Its butlers are so discreet they don\'t appear in photos.']),
  // Energy
  IND('energy', 'Oil & Gas', ['Petro', 'Crude', 'Derrick', 'Gusher', 'Spill', 'Barrel', 'Wildcat', 'Basin'], ['Petroleum', 'Oil', 'Energy', 'Resources'],
    ['an offshore rig', 'a new oil field', 'a refinery', 'a gas find', 'a tanker fleet'],
    ['Pumps the oil that fuels the Republic\'s superyachts.', 'Its rigs are visible from the Penthouse Express.']),
  IND('energy', 'Renewables', ['Breeze', 'Solar', 'Sunray', 'Tidal', 'Gale', 'Aurora', 'Helios', 'Zephyr'], ['Renewables', 'Power', 'Energy', 'Green'],
    ['a wind farm', 'a solar park', 'a tidal turbine', 'a battery plant', 'a hydrogen hub'],
    ['Harnesses the Republic\'s endless sunshine and opinions.', 'Its wind farm spins faster during parliamentary debates.']),
  IND('energy', 'Energy Services', ['Drill', 'Pipeline', 'Valve', 'Rig', 'Bore', 'Pump', 'Flare', 'Wellhead'], ['Services', 'Drilling', 'Energy Services', 'Offshore'],
    ['a drilling contract', 'a pipeline', 'a service vessel', 'well maintenance', 'a seismic survey'],
    ['Rents out the drills and divers that the oil majors need.', 'Booms when oil booms; sulks when it doesn\'t.']),
  IND('energy', 'Nuclear & Fusion', ['Fusion', 'Isotope', 'Reactor', 'Atom', 'Plasma', 'Neutron', 'Core', 'Tokamak'], ['Power', 'Fusion', 'Energy', 'Atomics'],
    ['a fusion test', 'a reactor', 'a fuel contract', 'a small modular reactor', 'a plasma milestone'],
    ['Promises limitless clean power, any decade now.', 'Its reactor glows a tasteful shade of gold.']),
  // Materials
  IND('materials', 'Gold & Precious Metals', ['Gold', 'Nugget', 'Bullion', 'Lode', 'Ingot', 'Aurum', 'Prospect', 'Vein'], ['Mining', 'Gold', 'Resources', 'Minerals'],
    ['a gold mine', 'bullion', 'a silver seam', 'a platinum find', 'a lunar claim'],
    ['Digs gold out of the ground so it can be put back underground in vaults.', 'Rallies whenever gold makes headlines.']),
  IND('materials', 'Chemicals', ['Catalyst', 'Polymer', 'Alloy', 'Carbon', 'Ion', 'Compound', 'Resin', 'Element'], ['Chemicals', 'Chemical', 'Materials', 'Industries'],
    ['a polymer', 'a fertiliser', 'a coating', 'a new plastic', 'a specialty chemical'],
    ['Makes the invisible ingredients in everything you own.', 'Its labs smell faintly of money.']),
  IND('materials', 'Steel & Metals', ['Steel', 'Iron', 'Copper', 'Anvil', 'Smelt', 'Foundry', 'Ore', 'Bronze'], ['Steel', 'Metals', 'Mills', 'Works'],
    ['a steel mill', 'copper wire', 'an alloy', 'aluminium sheet', 'a smelter'],
    ['Melts rocks into girders for the skyline.', 'Its furnaces have not been switched off since 1902.']),
  IND('materials', 'Construction Materials', ['Marble', 'Quarry', 'Cement', 'Brick', 'Slate', 'Terrazzo', 'Gravel', 'Limestone'], ['Materials', 'Quarries', 'Aggregates', 'Group'],
    ['marble columns', 'cement', 'paving stones', 'gold-flecked tiles', 'a quarry'],
    ['Quarries the marble for every column in the capital.', 'If it\'s a column in Jottonia, it probably came from here.']),
  IND('materials', 'Packaging', ['Box', 'Carton', 'Wrap', 'Crate', 'Parcel', 'Tin', 'Bottle', 'Seal'], ['Packaging', 'Containers', 'Packaging Co.', 'Group'],
    ['gift boxes', 'recyclable cartons', 'gold foil', 'glass bottles', 'tins'],
    ['Makes the boxes your luxuries arrive in. The boxes cost extra.']),
  // Utilities
  IND('utilities', 'Electric Utilities', ['Volt', 'Grid', 'Current', 'Spark', 'Amp', 'Watt', 'Lumen', 'Dynamo'], ['Electric', 'Power & Light', 'Energy', 'Utilities'],
    ['a power plant', 'grid upgrades', 'a rate increase', 'smart meters', 'a transmission line'],
    ['Keeps the lights on and the chandeliers sparkling.', 'Its bills arrive as reliably as the sunrise.']),
  IND('utilities', 'Water Utilities', ['Aqua', 'Spring', 'Fountain', 'Reservoir', 'Brook', 'Well', 'Cascade', 'Tide'], ['Water', 'Waterworks', 'Utilities', 'Aqua'],
    ['a reservoir', 'a desalination plant', 'new pipes', 'fountain maintenance', 'a rate review'],
    ['Supplies the water for the Republic\'s many, many fountains.']),
  IND('utilities', 'Gas Utilities', ['Flame', 'Hearth', 'Burner', 'Pilot', 'Blaze', 'Glow', 'Kindle', 'Ember'], ['Gas', 'Gas & Light', 'Utilities', 'Energy'],
    ['a gas network', 'a storage cavern', 'boiler service', 'a supply contract'],
    ['Pipes gas to every kitchen with a celebrity chef.']),
  // Real Estate
  IND('realestate', 'Residential REITs', ['Manor', 'Estate', 'Terrace', 'Villa', 'Mansion', 'Chateau', 'Penthouse', 'Residence'], ['Residential', 'Homes', 'Properties', 'Living'],
    ['a penthouse tower', 'luxury flats', 'a gated estate', 'student housing', 'a villa portfolio'],
    ['Owns the apartments you can\'t afford, and collects the rent.', 'Its penthouses come with a smaller penthouse on top.']),
  IND('realestate', 'Office & Retail REITs', ['Plaza', 'Tower', 'Arcade', 'Atrium', 'Quarter', 'Square', 'Exchange', 'Galleria'], ['Properties', 'REIT', 'Realty', 'Property Trust'],
    ['an office tower', 'a shopping arcade', 'a marble plaza', 'a lease renewal', 'a mall'],
    ['Owns the towers along Penn Street and the shops at their feet.']),
  IND('realestate', 'Resort & Specialty Property', ['Island', 'Lagoon', 'Coast', 'Harbour', 'Bay', 'Cliff', 'Shore', 'Isle'], ['Properties', 'Holdings', 'Realty', 'Land'],
    ['a private island', 'a marina development', 'beachfront land', 'a data-centre campus', 'a vineyard estate'],
    ['Buys up coastline and sells it back to you by the metre.']),
];

const PREFIXES = ['Golden', 'Royal', 'Harbour', 'Capitol', 'Marble', 'Lion', 'Summit', 'Sterling', 'Gilded', 'Coastal', 'Sunny', 'Velvet',
  'Northstar', 'Laurel', 'Monarch', 'Regal', 'Bright', 'Silver', 'Crimson', 'Azure', 'Emerald', 'Ivory', 'Noble', 'Grand', 'Republic',
  'Jot', 'Penn', 'Old Town', 'Airship', 'Bayside', 'Highland', 'Starlight', 'Majestic', 'Platinum', 'Diamond', 'Pinnacle', 'Flamingo',
  'Moonlit', 'Seashell', 'Peacock', 'Gondola', 'Bubbly', 'Lighthouse', 'Pelican', 'Sunflower', 'Opal', 'Saffron', 'Cobalt', 'Topaz', 'Tangerine', 'Velour', 'Marmalade'];
const TAILS = ['ly', 'wise', 'ify', 'io', 'ora', 'ex', 'well', 'mark', 'field', 'worth', 'gate', 'stone', 'crest', 'haven', 'line', 'point', 'brook', 'vale'];
const SURNAMES = ['Featherby', 'Goldbottom', 'Mintworth', 'Oakhurst', 'Bellweather', 'Ashgrove', 'Brightwater', 'Fairbanks', 'Penhallow', 'Quickly',
  'Thistlewood', 'Highcastle', 'Merriweather', 'Dunmore', 'Larkspur', 'Whitlock', 'Cresswell', 'Fiddlesworth', 'Plumtree', 'Ravensworth',
  'Gildersleeve', 'Marchbanks', 'Pettigrew', 'Wexley', 'Hollowell', 'Sunderby', 'Crumpet', 'Vandergelt', 'Moneybright', 'Coinsworth', 'Puddleby', 'Gobbleton'];
const FIRSTS = ['Ada', 'Bartholomew', 'Clementine', 'Dorian', 'Esmeralda', 'Fitzgerald', 'Gwendolyn', 'Horatio', 'Isadora', 'Jasper', 'Kiki',
  'Leopold', 'Marigold', 'Nigel', 'Ottoline', 'Percival', 'Quentin', 'Rosalind', 'Sebastian', 'Tallulah', 'Ulysses', 'Violet', 'Winston',
  'Xanthe', 'Yolanda', 'Zebedee', 'Priya', 'Mateo', 'Amara', 'Kenji', 'Fatima', 'Lars', 'Noor', 'Tomasz', 'Ines', 'Kwame', 'Mei', 'Rafael'];
const DISTRICTS = ['Penn Street', 'the Harbour District', 'Capitol Hill', 'the Marble Quarter', 'the Gold Coast', 'Old Town', 'Airship Quay',
  'Lion Square', 'Sunset Heights', 'Port Jot', 'the Bullion Belt', 'New Jottonia'];

export interface Fundamentals {
  /** Annual earnings per share at listing (minor units; negative = loss-making). */
  eps: Minor;
  /** Annual revenue at listing (minor units). */
  revenue: Minor;
  netMargin: number;
  debtToEquity: number;
}

export interface GeneratedCompany {
  id: string; ticker: string; name: string; sector: Sector; industry: string; tier: Tier;
  tagline: string; profile: string; ceo: string; founded: number; sharesOutstanding: number;
  refPrice: Minor; volPerDay: number; beta: number; driftPerDay: number; dividendPerDay: number;
  liquidityDepth: Minor; color: string; products: string[];
  fundamentals: Fundamentals; eventRate: number; earningsEveryDays: number;
}

const SALT = 0x4a07_2026;
const u = (i: number, k: number) => hash32(SALT, i, k) / 4294967296;
const pickOf = <T,>(arr: T[], i: number, k: number): T => arr[hash32(SALT, i, k) % arr.length];
const range = (r: [number, number], i: number, k: number) => r[0] + (r[1] - r[0]) * u(i, k);
const logRange = (lo: number, hi: number, i: number, k: number) => Math.exp(Math.log(lo) + (Math.log(hi) - Math.log(lo)) * u(i, k));

export const TIERS: Record<Tier, { label: string; cap: [number, number]; price: [number, number]; depth: [number, number]; volMult: number; eventRate: number; earningsEveryDays: number }> = {
  mega:  { label: 'Mega cap',  cap: [150e9, 900e9], price: [120, 900], depth: [55e6, 90e6], volMult: 0.8, eventRate: 1.0,  earningsEveryDays: 7 },
  large: { label: 'Large cap', cap: [20e9, 150e9],  price: [40, 420],  depth: [20e6, 50e6], volMult: 0.9, eventRate: 0.6,  earningsEveryDays: 7 },
  mid:   { label: 'Mid cap',   cap: [3e9, 20e9],    price: [15, 160],  depth: [6e6, 20e6],  volMult: 1.1, eventRate: 0.3,  earningsEveryDays: 28 },
  small: { label: 'Small cap', cap: [4e8, 3e9],     price: [4, 60],    depth: [2e6, 6e6],   volMult: 1.3, eventRate: 0.15, earningsEveryDays: 28 },
  micro: { label: 'Micro cap', cap: [5e7, 4e8],     price: [1.5, 15],  depth: [6e5, 1.6e6], volMult: 1.6, eventRate: 0.08, earningsEveryDays: 28 },
};

function tierFor(i: number): Tier {
  if (i < 11) return 'large';
  if (i < 44) return u(i, 1) < 0.5 ? 'large' : 'mid';
  const x = u(i, 1);
  return x < 0.03 ? 'mega' : x < 0.15 ? 'large' : x < 0.45 ? 'mid' : x < 0.80 ? 'small' : 'micro';
}

/** Fundamentals consistent with price, sector and tier. Shared by hand-made and generated companies. */
export function fundamentalsFor(key: number, sector: Sector, tier: Tier, refPrice: Minor, shares: number): Fundamentals {
  const s = SECTORS[sector];
  const loss = (tier === 'small' || tier === 'micro' || tier === 'mid') && u(key, 40) < s.lossChance * (tier === 'mid' ? 0.4 : 1);
  const pe = range(s.pe, key, 41);
  const netMargin = loss ? -range([0.05, 0.4], key, 42) : range(s.margin, key, 42);
  const epsAbs = refPrice / pe;
  const eps = Math.round(loss ? -epsAbs * range([0.2, 0.8], key, 43) : epsAbs);
  const revenue = Math.round(Math.abs(eps * shares / netMargin));
  return { eps, revenue: Number.isSafeInteger(revenue) ? revenue : Math.round(Number.MAX_SAFE_INTEGER / 4), netMargin: Math.round(netMargin * 1000) / 1000, debtToEquity: Math.round(range(s.debt, key, 44) * 100) / 100 };
}

function makeName(i: number, ind: IndustryDef): string {
  const core = pickOf(ind.cores, i, 10);
  const suffix = pickOf(ind.suffixes, i, 11);
  const style = hash32(SALT, i, 12) % 6;
  switch (style) {
    case 0: return `${pickOf(PREFIXES, i, 13)} ${core} ${suffix}`;
    case 1: return `${core}${pickOf(TAILS, i, 14)} ${suffix}`;
    case 2: return `${pickOf(SURNAMES, i, 15)} ${suffix}`;
    case 3: return `${pickOf(SURNAMES, i, 15)} & ${pickOf(SURNAMES, i, 16)}`;
    case 4: return `${pickOf(PREFIXES, i, 13)} ${core}`;
    default: return `${core}${pickOf(TAILS, i, 14)}`;
  }
}

function tickerCandidates(name: string, i: number): string[] {
  const words = name.toUpperCase().replace(/[^A-Z ]/g, '').split(/\s+/).filter(Boolean);
  const letters = words.join('');
  const cons = letters[0] + letters.slice(1).replace(/[AEIOU]/g, '');
  const out = [
    cons.slice(0, 4),
    (words[0].slice(0, 2) + (words[1] ?? words[0]).slice(0, 2)),
    words.map((w) => w[0]).join('').padEnd(3, letters[1] ?? 'X').slice(0, 4),
    letters.slice(0, 4),
    cons.slice(0, 3),
  ];
  for (let k = 0; k < 6; k++) {
    out.push(cons.slice(0, 2) + String.fromCharCode(65 + (hash32(SALT, i, 30 + k) % 26)) + String.fromCharCode(65 + (hash32(SALT, i, 40 + k) % 26)));
  }
  return out.filter((t) => t.length >= 3);
}

/**
 * Generate `count` companies after the hand-made ones. `taken` holds tickers/names already in use.
 * Index i of the generated list is stable for any count ≥ i+1.
 */
export function generateUniverse(count: number, takenTickers: Set<string>, takenNames: Set<string>): GeneratedCompany[] {
  const out: GeneratedCompany[] = [];
  for (let i = 0; i < count; i++) {
    const sector = SECTOR_ORDER[i % SECTOR_ORDER.length];
    const inds = INDUSTRIES.filter((d) => d.sector === sector);
    const ind = pickOf(inds, i, 2);
    let name = makeName(i, ind);
    for (let salt = 1; takenNames.has(name.toLowerCase()); salt++) name = makeName(i + salt * 100_003, ind);
    takenNames.add(name.toLowerCase());
    const ticker = tickerCandidates(name, i).find((t) => !takenTickers.has(t))
      ?? (() => { let t = ''; for (let k = 0; !t || takenTickers.has(t); k++) t = Array.from({ length: 4 }, (_, j) => String.fromCharCode(65 + (hash32(SALT, i, 90 + k, j) % 26))).join(''); return t; })();
    takenTickers.add(ticker);

    const tier = tierFor(i);
    const tp = TIERS[tier];
    const s = SECTORS[sector];
    const priceP = Math.round(logRange(tp.price[0], tp.price[1], i, 20) * 100) / 100;
    const refPrice = penn(priceP);
    const cap = logRange(tp.cap[0], tp.cap[1], i, 21);
    const sharesOutstanding = Math.max(1_000_000, Math.round(cap / priceP / 1000) * 1000);
    const fundamentals = fundamentalsFor(hash32(SALT, i, 99), sector, tier, refPrice, sharesOutstanding);
    const pays = fundamentals.eps > 0 && u(i, 22) < s.divChance * (tier === 'micro' ? 0.3 : tier === 'small' ? 0.6 : 1);
    const ceo = `${pickOf(FIRSTS, i, 23)} ${pickOf(SURNAMES, i, 24)}`;
    const products = [0, 1, 2].map((k) => ind.products[(hash32(SALT, i, 25) + k) % ind.products.length]);
    const founded = Math.round(tier === 'micro' || tier === 'small' ? range([1995, 2025], i, 26) : range([1850, 2015], i, 26));
    const id = `co_${ticker.toLowerCase()}`;
    out.push({
      id, ticker, name, sector, industry: ind.name, tier,
      tagline: pickOf(TAGLINES, i, 27).replace('{industry}', ind.name.toLowerCase()),
      profile: `${name} is a ${tp.label.toLowerCase()} ${ind.name.toLowerCase()} company headquartered in ${pickOf(DISTRICTS, i, 28)}, founded in ${founded}. ${pickOf(ind.blurbs, i, 29)}`,
      ceo, founded, sharesOutstanding, refPrice,
      volPerDay: Math.round(range(s.vol, i, 31) * tp.volMult * 10000) / 10000,
      beta: Math.round(range(s.beta, i, 32) * 100) / 100,
      driftPerDay: Math.round((0.0001 + 0.0005 * u(i, 33)) * 100000) / 100000,
      dividendPerDay: pays ? Math.round(range(s.divYield, i, 34) * 100000) / 100000 : 0,
      liquidityDepth: penn(Math.round(logRange(tp.depth[0], tp.depth[1], i, 35) / 1000) * 1000),
      color: s.color, products,
      fundamentals,
      eventRate: tp.eventRate, earningsEveryDays: tp.earningsEveryDays,
    });
  }
  return out;
}

const TAGLINES = [
  'Leaders in {industry}, or at least loud about it.',
  'Quietly profitable. Loudly dressed.',
  'Family-run since forever. The family is very rich.',
  'The Republic\'s favourite name in {industry}.',
  'Disrupting {industry}, one press release at a time.',
  'Built on gold, marble and quarterly guidance.',
  'Proudly Jottonian. Occasionally profitable.',
  'Serious about {industry}. Not serious about anything else.',
  'Small company, big ambitions, bigger office.',
  'Trusted by citizens who read the small print.',
];

// ------------------------------------------------------------------ player-founded companies

export const FOUNDING = {
  /** Registration fee (destroyed). */
  fee: penn(50_000),
  /** Founder's opening stake, converted into shares at the IPO price. */
  stake: penn(200_000),
  ipoPrice: penn(10),
  /** Founder "announce a product" cost (destroyed) and cooldown in market days. */
  launchCost: penn(20_000),
  launchCooldownDays: 1,
  maxPerRound: 50,
  sharesOutstanding: 20_000_000,
} as const;

export type DividendPolicy = 'none' | 'low' | 'high';

export interface PlayerCompanyRow {
  ticker: string; name: string; sector: Sector; industry: string; tagline: string;
  founderId: string; founderName: string; dividend: DividendPolicy; foundedYear: number;
}

/** Deterministic company definition for a player-founded company (identical on server and client). */
export function playerCompanyDef(r: PlayerCompanyRow): GeneratedCompany & { player: true; founder: { id: string; name: string } } {
  const s = SECTORS[r.sector];
  const ind = INDUSTRIES.find((d) => d.sector === r.sector && d.name === r.industry) ?? INDUSTRIES.find((d) => d.sector === r.sector)!;
  const key = hash32(SALT, 77, ...Array.from(r.ticker).map((c) => c.charCodeAt(0)));
  const k = (n: number) => hash32(key, n) / 4294967296;
  const vol = s.vol[0] + (s.vol[1] - s.vol[0]) * k(1);
  return {
    id: `pc_${r.ticker.toLowerCase()}`, ticker: r.ticker, name: r.name, sector: r.sector, industry: ind.name, tier: 'small',
    tagline: r.tagline || `Founded by ${r.founderName}.`,
    profile: `${r.name} is a citizen-founded ${ind.name.toLowerCase()} company, incorporated this round by ${r.founderName}. ${ind.blurbs[0]}`,
    ceo: r.founderName, founded: r.foundedYear, sharesOutstanding: FOUNDING.sharesOutstanding, refPrice: FOUNDING.ipoPrice,
    volPerDay: Math.round(vol * 1.4 * 10000) / 10000, beta: Math.round((s.beta[0] + (s.beta[1] - s.beta[0]) * k(2)) * 100) / 100,
    driftPerDay: 0.0002, dividendPerDay: r.dividend === 'high' ? 0.001 : r.dividend === 'low' ? 0.0005 : 0,
    liquidityDepth: penn(3_000_000), color: s.color,
    products: [0, 1, 2].map((n) => ind.products[(key + n) % ind.products.length]),
    fundamentals: { eps: Math.round(FOUNDING.ipoPrice / 25), revenue: penn(40_000_000), netMargin: 0.08, debtToEquity: 0.2 },
    eventRate: 0.5, earningsEveryDays: 7, player: true, founder: { id: r.founderId, name: r.founderName },
  };
}

// ------------------------------------------------------------------ Jotter: citizen rumours

export const RUMOR_RULES = { cost: penn(25_000), perDay: 3, tickerCooldownTicks: 60 } as const;

/** Pre-written rumours only (no free text, so nothing to moderate). The first four push up, the rest down. */
export const RUMOR_TEMPLATES: { text: string; up: boolean }[] = [
  { text: 'a takeover approach', up: true },
  { text: 'a record order from the Treasury', up: true },
  { text: 'a celebrity investor buying in', up: true },
  { text: 'a secret breakthrough in {product}', up: true },
  { text: 'an accounting probe', up: false },
  { text: 'a recall of {product}', up: false },
  { text: 'the CEO quietly selling shares', up: false },
  { text: 'a lawsuit from a rival', up: false },
];

/** Smaller companies react more to gossip. */
export const RUMOR_TIER_MULT: Record<Tier, number> = { mega: 0.4, large: 0.6, mid: 1, small: 1.3, micro: 1.6 };
