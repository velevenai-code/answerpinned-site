#!/usr/bin/env python3
"""Assemble /assets/demo/3d-coffee-v2/ from rendered frames + src templates."""
import subprocess, os, glob, base64, io, shutil, sys
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__))
OUT = [a for a in sys.argv[1:] if not a.startswith('--')][0] if [a for a in sys.argv[1:] if not a.startswith('--')] else '/workspace/ap-site-v2/assets/demo/3d-coffee-v2'
N = 64
Q = {'d': 80, 'm': 78}
dims = {}; lqip = {}
skip = '--skip-frames' in sys.argv
for s in ('d', 'm'):
    src = os.path.join(H, 'frames', s); tmp = os.path.join(H, 'frames', s + '_interp'); dst = os.path.join(OUT, 'seq', s)
    if not skip:
        shutil.rmtree(tmp, ignore_errors=True); os.makedirs(tmp); shutil.rmtree(dst, ignore_errors=True); os.makedirs(dst)
        # 32 rendered frames -> 64 with motion-compensated interpolation (slow, smooth camera move)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '16', '-i', os.path.join(src, 'f_%04d.png'),
                        '-vf', 'minterpolate=fps=32:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1', '-frames:v', str(N),
                        os.path.join(tmp, 'i_%03d.png')], check=True)
        fr = sorted(glob.glob(os.path.join(tmp, 'i_*.png')))
        while len(fr) < N: fr.append(fr[-1])
        fr = fr[:N][::-1]   # f001 = label close-up (render end); scrolling pulls back to the beans
        for k, p in enumerate(fr):
            Image.open(p).convert('RGB').save(os.path.join(dst, 'f%03d.webp' % (k + 1)), 'WEBP', quality=Q[s], method=6)
    im = Image.open(os.path.join(dst, 'f001.webp')); dims[s] = im.size
    t = im.copy(); t.thumbnail((24, 24)); b = io.BytesIO(); t.save(b, 'WEBP', quality=40); lqip[s] = base64.b64encode(b.getvalue()).decode()
css = open(os.path.join(H, 'src', 'head.css')).read().replace('__LQIP_D__', lqip['d']).replace('__LQIP_M__', lqip['m'])
js = open(os.path.join(H, 'src', 'app.js')).read().replace('__N__', str(N))
head = open(os.path.join(H, 'src', 'head.html')).read().replace('__CSS__', css)
body = open(os.path.join(H, 'src', 'body.html')).read().replace('__JS__', js)
html = (head + body).replace('__DW__', str(dims['d'][0])).replace('__DH__', str(dims['d'][1])).replace('__MW__', str(dims['m'][0])).replace('__MH__', str(dims['m'][1]))
open(os.path.join(OUT, 'index.html'), 'w').write(html)
tot = {s: sum(os.path.getsize(p) for p in glob.glob(os.path.join(OUT, 'seq', s, '*.webp'))) // 1024 for s in ('d', 'm')}
print('dims', dims, 'seq KB', tot, 'f001 KB', {s: os.path.getsize(os.path.join(OUT, 'seq', s, 'f001.webp')) // 1024 for s in ('d', 'm')}, 'html KB', len(html) // 1024)
