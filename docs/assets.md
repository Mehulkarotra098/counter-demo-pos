# Asset manifest

All images and logos are original and drawn for this demo. No third-party logos, photos or stock art are used. Food art is flat SVG drawn in code (`src/ui/components/art.tsx`), so nothing can fail to load.

| File | Size | Used for | Status in this audit |
|---|---|---|---|
| `public/icon.svg` | vector | browser tab (modern browsers), app header mark | Replaced: old mint icon → cobalt counter mark on ink |
| `public/favicon-16.png` | 16×16 | browser tab fallback | New |
| `public/favicon-32.png` | 32×32 | browser tab fallback | New |
| `public/apple-touch-icon.png` | 180×180 | iPad / iPhone home screen | Replaced |
| `public/icon-192.png`, `icon-512.png` | 192, 512 | installed app (PWA manifest) | Replaced |
| `public/icon-maskable-512.png` | 512×512, mark inside the 80% safe zone | Android adaptive icon | New |
| `public/brand/icon-maskable.svg` | vector | source for the maskable PNG | New |
| `public/brand/counter-wordmark.svg` | vector, text outlined | docs, print, light backgrounds | New |
| `public/brand/counter-wordmark-on-dark.svg` | vector, text outlined | ink rail and dark backgrounds | New |
| `public/brand/counter-mark-1bit.svg` | vector, pure black | thermal receipt footer (testid `receipt-mark`) | New |
| `public/showcase/` | — | old 3D showcase | Removed (empty, unused) |

**Logo rules.** Keep clear space equal to the height of the counter bar around the mark. Minimum size: 16 px for the mark, 96 px wide for the wordmark. The one-bit mark has no grey or gradient, so it prints cleanly on 58 mm and 80 mm thermal paper. PNGs are rendered from the SVGs with Chromium (Playwright), so they match the vectors.

**Colours.** Ink `#151F33` (manifest `theme_color`), warm white `#F7F6F2` (`background_color`), cobalt `#254AE4`.

**Fonts.** Instrument Sans and Noto Sans Devanagari 400/600 are bundled locally (`@fontsource`), so the app looks the same offline. Noto Sans Devanagari supplies the ₹ sign and Hindi aliases.

**Fallback verified.** The app has no remote images. Icons are listed in `vite.config.ts` and precached by the service worker; QA check Q13.5 confirms the new icons load and the old ones are gone.
