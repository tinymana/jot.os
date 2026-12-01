# Asset Manifest

Every asset, its origin and rights status. **Nothing here is cleared for commercial release yet.**

| Path | What | Origin | Status |
|---|---|---|---|
| `src/assets/lockscreen.webp` | Harbour-at-dusk lock screen (palms, champagne, skyline, yacht; lock icon and home bar painted in). Used as the lock screen and the title-screen background | Supplied by creative director, 2026-11-30 (941×1672) | Pending rights review |
| `src/os/LockScreen.tsx` (FallbackScene) | CSS/SVG rendition of the lock screen used until the art file arrives | Original | Placeholder |
| User wallpapers | Photos citizens choose for their own phone background | Citizen's own device; stored locally, never uploaded | n/a |
| `src/assets/splash-neon.webp` | Start screen "Neon" (default splash): laurel Penn app icon, JotOS wordmark, Invest/Bank/Lifestyle/Jottonia icons; includes "™" marks and the tagline "The Investor's Operating System" | Supplied by creative director, 2026-11-30 (941×1672) | Pending rights review; ™ marks are decorative, not registered |
| `src/assets/splash-orbit.webp` | Boot splash "Orbit" (JotOS wordmark over planet sunrise) | Supplied by creative director, 2026-11-30 (converted from PNG, 1086×1448) | Provenance unknown (likely AI-generated) — **pending rights review** |
| `src/assets/splash-emerald.webp` | Boot splash "Emerald" | Supplied by creative director, 2026-11-30 | Pending rights review |
| `public/art/jottonia-panorama.webp` | Jottonia key art (website hero) — includes fictional ticker strip and "Jottonia™" lettering | Supplied by creative director, 2026-11-30 (1672×941) | Pending rights review; ™ mark is decorative, not a registered mark |
| `public/art/concept-title.webp`, `docs/reference/title-concept.webp` | Title-screen concept (reference / gallery only) | Supplied by creative director, 2026-11-30 | Pending rights review; not used as UI (baked-in buttons) |
| `public/favicon.svg` | Spenn "Ꞩ" favicon | Original (this repo) | Original placeholder |
| `src/ui/Icons.tsx` | Line icons, laurel Spenn emblem (stroked S) | Original vector code (this repo) | Original placeholder |
| `src/os/Title.tsx` (Skyline) | CSS/SVG skyline & harbour | Original | Original placeholder |
| `src/ui/ItemArt.tsx` | Product tiles (category glyph on rarity tile) | Original | Placeholder — replace with approved item art |
| `src/ui/Avatar.tsx` | Emblem avatars | Original | Placeholder |
| CSS wallpapers (`wall-*`) | Gold Coast, Navy Vault, Mint, Midnight, Bullion | Original CSS gradients | Original |
| Fonts | Cinzel, Playfair Display, Inter; Noto Sans/Serif subset for the Ꞩ glyph only | Google Fonts (SIL Open Font License) | OK to use; loaded from fonts.googleapis.com (consider self-hosting for privacy) |
| Company names, tickers, CEOs, products | 24 hand-written companies + 1,976 generated from original word pools (`src/engine/universe.ts`) | Original writing / deterministic generator | Real-company-sounding prefixes removed; 3–4 letter tickers inevitably overlap real ones — check before public launch |
| Robin U mark (robin in mortarboard) and broker-parody UI | Original SVG/CSS in `src/apps/RobinU.tsx` (C-005) | Original | Parody of the commission-free broker app genre; name and look need rights review before public launch |
| Generated art (planned) | Items, logos, app icons, wallpapers, badges per `docs/ART_LIST.md`, made by the creative director with ChatGPT/Gemini | AI-generated (record tool + date per batch here) | Pending rights review; must be original (no real brands/likenesses) |
| Catalog items | 20 goods | Original writing | Original |

> Note: supplied art (Neon/Orbit/Emerald splashes, panorama, title concept) still shows the old laurel "P" mark painted in; replace when convenient.
