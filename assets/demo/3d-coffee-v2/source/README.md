# Larch Hollow v2: how to rebrand the bag for a client

The hero film is a Blender (Cycles) render of a kraft stand-up pouch with a printed label, path-traced with HDRI light, then encoded as a 64-frame WebP sequence that the page scrubs on scroll.

## Swap the label (about 10 minutes of hands-on time)
1. Edit `label.json` (brand, tagline, name, roast, origin, notes, weight, roasted, disclaimer, colours).
2. Replace `logo.svg` with the client's logo (single-colour SVGs using `currentColor` take the ink colour; any SVG works).
3. Fonts: download Fraunces and Inter (SIL OFL) from github.com/google/fonts into this folder as `Fraunces.ttf` and `Inter.ttf`.
4. `python3 build_label.py` writes `label.png` (1024x1536, transparent around the label) using headless Chrome.

## Re-render the film (unattended, about 20-40 minutes on an 8-core CPU)
Put the CC0 assets in `../assets/` (Poly Haven `comfy_cafe_2k.hdr`, `wood_table_worn` 2k diff/nor_gl/rough, ambientCG `Paper004` 1K) and a backdrop photo at `../gen/roastery-wide.jpg`, then:

    blender -b -P scene.py -- --label label.png --res 1152x648 --frames 1-32 --samples 20 --out frames/d/f_
    blender -b -P scene.py -- --label label.png --res 540x960 --lens 58 --frames 1-32 --samples 20 --out frames/m/f_
    python3 build_v2.py <site>/assets/demo/<client>/

`build_v2.py` interpolates 32 rendered frames to 64 (ffmpeg minterpolate), reverses them so frame 1 is the label close-up, encodes WebP and writes `index.html` from `src/`.

## Better still: scan the client's real bag
Shoot the real bag with an iPhone (Polycam / Scaniverse / Luma photo mode, 60-120 photos on a turntable in soft light), export a textured mesh and drop it into `scene.py` in place of the procedural pouch.
