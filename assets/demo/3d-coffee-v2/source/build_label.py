#!/usr/bin/env python3
"""Build the bag label texture from label.json.
Usage: python3 build_label.py [label.json] [out.png]
Renders label.svg (template filled from JSON) to a 1024x1536 PNG with transparent
surround, using headless Chrome so web fonts (Fraunces, Inter; SIL OFL) render exactly.
For a client: replace logo.svg (single-colour SVG using currentColor, or any SVG),
edit label.json, run this, then re-render the bag (see ../README-client.md)."""
import json, sys, os, html, subprocess, tempfile, pathlib, re
here = pathlib.Path(__file__).resolve().parent
cfg = json.load(open(sys.argv[1] if len(sys.argv) > 1 else here/'label.json'))
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else here/'label.png').resolve()
e = lambda s: html.escape(str(s))
c = cfg['colors']
logo = open(here/cfg['logo']).read()
logo = re.sub(r'<\?xml.*?\?>', '', logo)
notes = ' \u00b7 '.join(cfg['notes'])
W, H = 1024, 1536
page = f"""<!doctype html><html><head><style>
@font-face{{font-family:F;src:url('{(here/'Fraunces.ttf').as_uri()}')}}
@font-face{{font-family:I;src:url('{(here/'Inter.ttf').as_uri()}')}}
html,body{{margin:0;background:transparent}}
.l{{position:absolute;left:152px;top:250px;width:720px;height:1080px;background:{c['paper']};color:{c['ink']};
 box-sizing:border-box;padding:70px 64px;text-align:center;border-radius:6px}}
.b{{position:absolute;inset:18px;border:3px solid {c['ink']};border-radius:4px}}
.b2{{position:absolute;inset:28px;border:1px solid {c['ink']};border-radius:2px}}
.logo{{width:96px;height:116px;margin:0 auto 18px;color:{c['ink']}}} .logo svg{{width:100%;height:100%}}
.brand{{font:700 76px/1 F;letter-spacing:.06em;font-variation-settings:'opsz' 144,'SOFT' 50}}
.tag{{font:600 22px/1.2 I;letter-spacing:.22em;text-transform:uppercase;margin-top:14px}}
.rule{{width:120px;height:3px;background:{c['accent']};margin:36px auto}}
.name{{font:italic 400 84px/1.05 F;font-variation-settings:'opsz' 144,'SOFT' 100;color:{c['accent']}}}
.roast{{font:700 26px/1 I;letter-spacing:.2em;text-transform:uppercase;margin-top:22px}}
.k{{font:600 18px/1 I;letter-spacing:.28em;text-transform:uppercase;opacity:.65;margin-top:36px}}
.v{{font:400 30px/1.3 F;margin-top:10px}}
.foot{{position:absolute;left:64px;right:64px;bottom:64px;display:flex;justify-content:space-between;font:600 22px/1.2 I;letter-spacing:.06em}}
.disc{{position:absolute;left:0;right:0;bottom:40px;font:500 15px/1 I;letter-spacing:.2em;text-transform:uppercase;opacity:.55}}
</style></head><body><div class="l"><div class="b"></div><div class="b2"></div>
<div class="logo">{logo}</div>
<div class="brand">{e(cfg['brand'])}</div><div class="tag">{e(cfg['tagline'])}</div>
<div class="rule"></div><div class="name">{e(cfg['name'])}</div><div class="roast">{e(cfg['roast'])}</div>
<div class="k">Origin</div><div class="v">{e(cfg['origin'])}</div>
<div class="k">Tasting notes</div><div class="v">{e(notes)}</div>
<div class="foot" style="bottom:84px"><span>{e(cfg['roasted'])}</span><span>{e(cfg['weight'])}</span></div>
<div class="disc">{e(cfg.get('disclaimer',''))}</div></div></body></html>"""
with tempfile.TemporaryDirectory() as td:
    p = pathlib.Path(td)/'label.html'; p.write_text(page)
    chrome = os.environ.get('CHROME', 'google-chrome')
    subprocess.run([chrome, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
        '--default-background-color=00000000', f'--window-size={W},{H}', f'--screenshot={out}', p.as_uri()],
        check=True, capture_output=True)
print('wrote', out)
