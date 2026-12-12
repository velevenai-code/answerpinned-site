# Asset licenses: AnswerPinned site v2 (Dec 6 2026)

Applies to the shared site system (`assets/style.css`, `assets/site.js`, `assets/fonts/`, `assets/v2/`) used by every public page.

| Asset | Where used | Source | License |
| --- | --- | --- | --- |
| Hero film `assets/v2/hero/d/*.webp` (1152x648) and `hero/m/*.webp` (540x960), 48 frames each | Homepage scroll-scrubbed hero, and the push-in still in the Websites section | Rendered by AnswerPinned in Blender 4.2 (Cycles) from `scene.py` (kept in `/workspace/answerpinned/home-3d/`): procedural teal pin, gold rings and route, procedural city blocks and river. 24 rendered frames per set, interpolated to 48 with ffmpeg minterpolate | Owned by AnswerPinned |
| `assets/v2/pin-accent.webp` | Pin accent in inner-page headers | Same Blender scene, pin only, transparent background | Owned by AnswerPinned |
| `assets/v2/og.jpg` | Social preview image (og:image) | Crop of hero frame 1 | Owned by AnswerPinned |
| comfy_cafe HDRI (2k) | Reflections on the pin in the render only (not served) | Poly Haven, https://polyhaven.com/a/comfy_cafe | CC0 1.0 |
| Inter (variable, Basic Latin subset) `assets/fonts/inter-var.woff2` | Body text | Fontsource `@fontsource-variable/inter` (Inter by Rasmus Andersson) | SIL Open Font License 1.1 (`assets/fonts/FONT-LICENSES.txt`) |
| Playfair Display (variable, Basic Latin subset) `assets/fonts/playfair-var.woff2` | Headings | Fontsource `@fontsource-variable/playfair-display` (Claus Eggers Sorensen) | SIL Open Font License 1.1 (`assets/fonts/FONT-LICENSES.txt`) |
| Demo thumbnails on the homepage (`assets/demo/3d-coffee-v2/img/roastery-wide-640.webp`) | "See our work" card, linked from the demo itself | AI-generated demo imagery, see `assets/demo/3d-coffee-v2/LICENSES.md` | Labeled "Demo · fictional business" on the card |

No animation library is used on the public pages: the scroll film, reveals and menu are a few lines of our own code (`site.js`, inline script on the homepage) plus CSS scroll-driven animation. No paid assets, no third-party scripts, no analytics, no ads, no social links. Since the Dec 12, 2026 refresh, the site also uses self-hosted Pexels-licensed trades photography in `assets/photos/`; see `/LICENSES.md` for each photo's source and license.

The map is stylized and not a real place; the homepage labels the render "3D render by AnswerPinned · stylized map".
