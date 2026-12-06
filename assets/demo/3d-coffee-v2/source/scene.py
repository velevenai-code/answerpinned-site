# Larch Hollow v2 hero: photoreal kraft stand-up pouch + roasted beans, Cycles, HDRI lit.
# Run: blender -b -P scene.py -- --label ../label/label.png --out /tmp/frames/f_ --res 1280x720 --frames 1-72 --samples 48
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Euler
argv = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def arg(k, d):
    return argv[argv.index(k)+1] if k in argv else d
HERE = os.path.dirname(os.path.abspath(__file__))
A = os.path.join(HERE, '..', 'assets')
LABEL = os.path.abspath(arg('--label', os.path.join(HERE, '..', 'label', 'label.png')))
OUT = arg('--out', '/tmp/frames/f_')
RW, RH = map(int, arg('--res', '1280x720').split('x'))
F0, F1 = map(int, arg('--frames', '1-72').split('-'))
SAMPLES = int(arg('--samples', '48'))
LENS = float(arg('--lens', '50'))
CAMDIST = float(arg('--dist', '1.0'))
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = SAMPLES
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.02
sc.cycles.use_denoising = True
sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.cycles.max_bounces = 6
sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
sc.render.resolution_x, sc.render.resolution_y = RW, RH
sc.render.resolution_percentage = 100
sc.render.film_transparent = False
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Punchy'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_depth = '8'
sc.frame_start, sc.frame_end = F0, F1
sc.render.filepath = OUT

def img(path, non_color=False):
    im = bpy.data.images.load(path, check_existing=True)
    if non_color: im.colorspace_settings.name = 'Non-Color'
    return im

# ---------- World (Poly Haven comfy_cafe, CC0) ----------
w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
nt = w.node_tree; nt.nodes.clear()
tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
mp.inputs['Rotation'].default_value = (0, 0, math.radians(float(arg('--hdrirot', '200'))))
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = img(os.path.join(A, 'comfy_cafe_2k.hdr'))
bg = nt.nodes.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value = 0.55
out = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], env.inputs['Vector'])
nt.links.new(env.outputs['Color'], bg.inputs['Color']); nt.links.new(bg.outputs['Background'], out.inputs['Surface'])

# ---------- helpers ----------
def pbr(name, diff, nor, rough, scale=1.0, tint=None, rough_mul=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; L = m.node_tree.links
    b = n['Principled BSDF']
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,)*3
    L.new(tc.outputs['UV'], mp.inputs['Vector'])
    d = n.new('ShaderNodeTexImage'); d.image = img(diff); L.new(mp.outputs['Vector'], d.inputs['Vector'])
    col = d.outputs['Color']
    if tint:
        mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
        L.new(col, mx.inputs['A']); mx.inputs['B'].default_value = tint; col = mx.outputs['Result']
    L.new(col, b.inputs['Base Color'])
    r = n.new('ShaderNodeTexImage'); r.image = img(rough, True); L.new(mp.outputs['Vector'], r.inputs['Vector'])
    mm = n.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = rough_mul
    L.new(r.outputs['Color'], mm.inputs[0]); L.new(mm.outputs[0], b.inputs['Roughness'])
    nm = n.new('ShaderNodeTexImage'); nm.image = img(nor, True); L.new(mp.outputs['Vector'], nm.inputs['Vector'])
    nmap = n.new('ShaderNodeNormalMap'); L.new(nm.outputs['Color'], nmap.inputs['Color']); L.new(nmap.outputs['Normal'], b.inputs['Normal'])
    return m, n, L, b, mp

# ---------- Table (Poly Haven wood_table_worn, CC0) ----------
bpy.ops.mesh.primitive_plane_add(size=3.0)
table = bpy.context.object; table.name = 'Table'
mt, *_ = pbr('Wood', os.path.join(A, 'wood_table_worn_diff.jpg'), os.path.join(A, 'wood_table_worn_nor.jpg'), os.path.join(A, 'wood_table_worn_rough.jpg'), scale=4.5, tint=(0.62, 0.42, 0.26, 1))
table.data.materials.append(mt)

# ---------- Pouch ----------
W, H, D = 0.14, 0.22, 0.078
nu, nv = 48, 64
bm = bmesh.new()
uvl = bm.loops.layers.uv.new('UV')
def depth(u, v):
    return (D/2) * (1 - v**1.7) ** 0.9 * max(0.0, 1 - u*u) ** 0.55
def P(u, v, side):
    x = u * W/2 * (1 + 0.035*(1-v) - 0.02*v*v)
    y = side * depth(u, v)
    return Vector((x, y, v*H))
grids = {}
for side in (-1, 1):
    g = [[bm.verts.new(P(-1+2*i/nu, j/nv, side)) for j in range(nv+1)] for i in range(nu+1)]
    grids[side] = g
    for i in range(nu):
        for j in range(nv):
            vs = [g[i][j], g[i+1][j], g[i+1][j+1], g[i][j+1]]
            if side == 1: vs = vs[::-1]
            f = bm.faces.new(vs)
            for lp in f.loops:
                # find indices back
                pass
bm.verts.ensure_lookup_table()
# UVs: front side (-y faces camera at rot 0) maps to label; back gets kraft (UV in lower-left corner region w/o label)
for side in (-1, 1):
    g = grids[side]
    idx = {g[i][j]: (i, j) for i in range(nu+1) for j in range(nv+1)}
    for f in bm.faces:
        if all(v in idx for v in f.verts):
            for lp in f.loops:
                i, j = idx[lp.vert]
                if side == -1: lp[uvl].uv = (i/nu, j/nv)
                else: lp[uvl].uv = (0.02 + 0.06*(i/nu), 0.02 + 0.06*(j/nv))  # tiny kraft-only corner of label texture
# bottom cap
c = bm.verts.new(Vector((0, 0, 0)))
ring = [grids[-1][i][0] for i in range(nu+1)] + [grids[1][i][0] for i in range(nu, -1, -1)]
for k in range(len(ring)-1):
    try:
        f = bm.faces.new((ring[k+1], ring[k], c))
        for lp in f.loops: lp[uvl].uv = (0.03, 0.03)
    except ValueError: pass
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
me = bpy.data.meshes.new('Pouch'); bm.to_mesh(me); bm.free()
pouch = bpy.data.objects.new('Pouch', me); sc.collection.objects.link(pouch)
for p in me.polygons: p.use_smooth = True
# wrinkles
sub = pouch.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 2
tex = bpy.data.textures.new('crinkle', 'CLOUDS'); tex.noise_scale = 0.045; tex.noise_depth = 4
dsp = pouch.modifiers.new('disp', 'DISPLACE'); dsp.texture = tex; dsp.strength = 0.0055; dsp.mid_level = 0.5
tex2 = bpy.data.textures.new('crease', 'VORONOI'); tex2.noise_scale = 0.05; tex2.distance_metric = 'DISTANCE'
dsp2 = pouch.modifiers.new('disp2', 'DISPLACE'); dsp2.texture = tex2; dsp2.strength = -0.0024
pouch.modifiers.new('sub2', 'SUBSURF').levels = 0

# kraft + label material (ambientCG Paper004, CC0)
PA = os.path.join(A, 'Paper004', 'Paper004_1K-JPG_')
m = bpy.data.materials.new('Kraft'); m.use_nodes = True; n = m.node_tree.nodes; L = m.node_tree.links
b = n['Principled BSDF']
tcn = n.new('ShaderNodeTexCoord')
uvm = n.new('ShaderNodeUVMap'); uvm.uv_map = 'UV'
mpk = n.new('ShaderNodeMapping'); mpk.inputs['Scale'].default_value = (3, 4.5, 1)
L.new(uvm.outputs['UV'], mpk.inputs['Vector'])
pc = n.new('ShaderNodeTexImage'); pc.image = img(PA+'Color.jpg'); L.new(mpk.outputs['Vector'], pc.inputs['Vector'])
pr = n.new('ShaderNodeTexImage'); pr.image = img(PA+'Roughness.jpg', True); L.new(mpk.outputs['Vector'], pr.inputs['Vector'])
pn = n.new('ShaderNodeTexImage'); pn.image = img(PA+'NormalGL.jpg', True); L.new(mpk.outputs['Vector'], pn.inputs['Vector'])
# kraft tint
bw = n.new('ShaderNodeRGBToBW'); L.new(pc.outputs['Color'], bw.inputs['Color'])
ramp = n.new('ShaderNodeValToRGB'); L.new(bw.outputs['Val'], ramp.inputs['Fac'])
ramp.color_ramp.elements[0].position = 0.35; ramp.color_ramp.elements[0].color = (0.30, 0.17, 0.08, 1)
ramp.color_ramp.elements[1].position = 1.0; ramp.color_ramp.elements[1].color = (0.62, 0.42, 0.24, 1)
# fiber speckle
nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 900; nz.inputs['Detail'].default_value = 2
L.new(tcn.outputs['Object'], nz.inputs['Vector'])
sp = n.new('ShaderNodeMix'); sp.data_type = 'RGBA'; sp.blend_type = 'OVERLAY'; sp.inputs['Factor'].default_value = 0.25
L.new(ramp.outputs['Color'], sp.inputs['A']); L.new(nz.outputs['Color'], sp.inputs['B'])
lab = n.new('ShaderNodeTexImage'); lab.image = img(LABEL); lab.extension = 'CLIP'
L.new(uvm.outputs['UV'], lab.inputs['Vector'])
mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'
L.new(lab.outputs['Alpha'], mix.inputs['Factor']); L.new(sp.outputs['Result'], mix.inputs['A']); L.new(lab.outputs['Color'], mix.inputs['B'])
# printed label: multiply paper fibre in slightly so it reads as printed on stock
lm = n.new('ShaderNodeMix'); lm.data_type = 'RGBA'; lm.blend_type = 'MULTIPLY'
L.new(mix.outputs['Result'], lm.inputs['A']); L.new(pc.outputs['Color'], lm.inputs['B'])
fm = n.new('ShaderNodeMath'); fm.operation = 'MULTIPLY'; fm.inputs[1].default_value = 0.35
L.new(lab.outputs['Alpha'], fm.inputs[0]); L.new(fm.outputs[0], lm.inputs['Factor'])
L.new(lm.outputs['Result'], b.inputs['Base Color'])
rr = n.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.62; rr.inputs['To Max'].default_value = 0.9
L.new(pr.outputs['Color'], rr.inputs['Value'])
rl = n.new('ShaderNodeMix'); rl.data_type = 'FLOAT'
L.new(lab.outputs['Alpha'], rl.inputs['Factor']); L.new(rr.outputs['Result'], rl.inputs['A']); rl.inputs['B'].default_value = 0.5
L.new(rl.outputs['Result'], b.inputs['Roughness'])
nmap = n.new('ShaderNodeNormalMap'); nmap.inputs['Strength'].default_value = 0.8
L.new(pn.outputs['Color'], nmap.inputs['Color'])
bmp = n.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = 0.08; bmp.inputs['Distance'].default_value = 0.002
nz2 = n.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = 60; nz2.inputs['Detail'].default_value = 8
L.new(tcn.outputs['Object'], nz2.inputs['Vector']); L.new(nz2.outputs['Fac'], bmp.inputs['Height'])
L.new(nmap.outputs['Normal'], bmp.inputs['Normal']); L.new(bmp.outputs['Normal'], b.inputs['Normal'])
b.inputs['Sheen Weight'].default_value = 0.15
pouch.data.materials.append(m)

# top crimp seal
bpy.ops.mesh.primitive_cube_add(size=1)
seal = bpy.context.object; seal.name = 'Seal'
seal.scale = (W*0.97, 0.0022, 0.02); seal.location = (0, 0, H + 0.0095)
bpy.ops.object.transform_apply(scale=True)
bv = seal.modifiers.new('bv', 'BEVEL'); bv.width = 0.0012; bv.segments = 3
ms = m.copy(); ms.name = 'KraftSeal'
nn = ms.node_tree.nodes; LL = ms.node_tree.links
wave = nn.new('ShaderNodeTexWave'); wave.wave_type = 'BANDS'; wave.bands_direction = 'Z'; wave.inputs['Scale'].default_value = 900
LL.new(nn['Texture Coordinate'].outputs['Object'], wave.inputs['Vector'])
nn['Bump'].inputs['Strength'].default_value = 0.35
LL.new(wave.outputs['Fac'], nn['Bump'].inputs['Height'])
seal.data.materials.append(ms)
# tin tie (bent metal strip) just under seal
bpy.ops.mesh.primitive_cube_add(size=1)
tie = bpy.context.object; tie.scale = (W*1.0, 0.0012, 0.0045); tie.location = (0, -0.0018, H + 0.004)
bpy.ops.object.transform_apply(scale=True)
tb = tie.modifiers.new('bv', 'BEVEL'); tb.width = 0.0007; tb.segments = 2
mtie = bpy.data.materials.new('Tie'); mtie.use_nodes = True
pb = mtie.node_tree.nodes['Principled BSDF']; pb.inputs['Base Color'].default_value = (0.5, 0.48, 0.45, 1); pb.inputs['Metallic'].default_value = 1.0; pb.inputs['Roughness'].default_value = 0.4
tie.data.materials.append(mtie)
# degassing valve
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.0095, depth=0.0016)
valve = bpy.context.object; valve.rotation_euler = (math.radians(90), 0, 0)
vz = H*0.885; valve.location = (W*0.27, -depth(0.54, 0.885) - 0.0016, vz)
vb = valve.modifiers.new('bv', 'BEVEL'); vb.width = 0.0006; vb.segments = 3
mv = bpy.data.materials.new('Valve'); mv.use_nodes = True
pv = mv.node_tree.nodes['Principled BSDF']; pv.inputs['Base Color'].default_value = (0.16, 0.12, 0.09, 1); pv.inputs['Roughness'].default_value = 0.35
valve.data.materials.append(mv)

bag = bpy.data.objects.new('Bag', None); sc.collection.objects.link(bag)
for o in (pouch, seal, tie, valve): o.parent = bag
# conform valve to front tilt
valve.rotation_euler = (math.radians(90 + 14), 0, math.radians(-8))

# ---------- Beans ----------
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=1.0)
for v in bm.verts:
    x, y, z = v.co
    if z < 0: z *= 0.42
    groove = math.exp(-(y/0.09)**2) * (1 - min(1, abs(x))**4)
    if z < 0: z += 0.38 * groove * abs(z) / 0.42 + 0.10 * groove
    v.co = Vector((x*0.0058, y*0.0044, z*0.0042))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bme = bpy.data.meshes.new('Bean'); bm.to_mesh(bme); bm.free()
for p in bme.polygons: p.use_smooth = True
bean_src = bpy.data.objects.new('BeanSrc', bme)
mb = bpy.data.materials.new('Bean'); mb.use_nodes = True; n = mb.node_tree.nodes; L = mb.node_tree.links
pb = n['Principled BSDF']
oi = n.new('ShaderNodeObjectInfo')
cr = n.new('ShaderNodeValToRGB'); L.new(oi.outputs['Random'], cr.inputs['Fac'])
cr.color_ramp.elements[0].color = (0.05, 0.018, 0.006, 1); cr.color_ramp.elements[1].color = (0.15, 0.058, 0.018, 1)
nzb = n.new('ShaderNodeTexNoise'); nzb.inputs['Scale'].default_value = 900
mxb = n.new('ShaderNodeMix'); mxb.data_type = 'RGBA'; mxb.blend_type = 'MULTIPLY'; mxb.inputs['Factor'].default_value = 0.35
L.new(cr.outputs['Color'], mxb.inputs['A']); L.new(nzb.outputs['Fac'], mxb.inputs['B']); mxb.inputs['Factor'].default_value = 0.25
# pale silverskin in the crease (object-space band along y~0 on underside)
tcb = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); L.new(tcb.outputs['Object'], sep.inputs['Vector'])
ab = n.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; L.new(sep.outputs['Y'], ab.inputs[0])
lt = n.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = 0.00028; L.new(ab.outputs[0], lt.inputs[0])
zl = n.new('ShaderNodeMath'); zl.operation = 'LESS_THAN'; zl.inputs[1].default_value = -0.0003; L.new(sep.outputs['Z'], zl.inputs[0])
mul = n.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; L.new(lt.outputs[0], mul.inputs[0]); L.new(zl.outputs[0], mul.inputs[1])
mx2 = n.new('ShaderNodeMix'); mx2.data_type = 'RGBA'; L.new(mul.outputs[0], mx2.inputs['Factor'])
L.new(mxb.outputs['Result'], mx2.inputs['A']); mx2.inputs['B'].default_value = (0.45, 0.30, 0.16, 1)
L.new(mx2.outputs['Result'], pb.inputs['Base Color'])
pb.inputs['Roughness'].default_value = 0.5
pb.inputs['Coat Weight'].default_value = 0.12; pb.inputs['Coat Roughness'].default_value = 0.25
bpz = n.new('ShaderNodeBump'); bpz.inputs['Strength'].default_value = 0.25; bpz.inputs['Distance'].default_value = 0.0003
L.new(nzb.outputs['Fac'], bpz.inputs['Height']); L.new(bpz.outputs['Normal'], pb.inputs['Normal'])
bme.materials.append(mb)
bsub = bean_src.modifiers.new('s', 'SUBSURF'); bsub.levels = 1; bsub.render_levels = 1

beans_col = bpy.data.collections.new('Beans'); sc.collection.children.link(beans_col)
placed = []
def ok(p, r=0.0085):
    return all((p - q).length > r for q in placed)
def add_bean(p, flip=None, tilt=0.25):
    o = bpy.data.objects.new('bean', bme); beans_col.objects.link(o)
    o.modifiers.new('s', 'SUBSURF').render_levels = 1
    up = random.random() < 0.35 if flip is None else flip
    o.rotation_euler = Euler((random.uniform(-tilt, tilt) + (math.pi if up else 0), random.uniform(-tilt, tilt), random.uniform(0, 2*math.pi)))
    o.location = p; placed.append(p.copy())
# spill pile in front-left of the bag, spreading toward camera
pile_c = Vector((-0.085, -0.075, 0))
for layer, (rad, n_try, z) in enumerate([(0.085, 900, 0.0021), (0.06, 700, 0.0068), (0.042, 500, 0.0115), (0.026, 300, 0.016), (0.012, 120, 0.0205)]):
    for _ in range(n_try):
        a = random.uniform(0, 2*math.pi); r = rad * math.sqrt(random.random())
        p = pile_c + Vector((math.cos(a)*r*1.25, math.sin(a)*r, z + random.uniform(0, 0.0012)))
        placed_layer = [q for q in placed if abs(q.z - p.z) < 0.003]
        if all((p - q).length > 0.0088 for q in placed_layer):
            add_bean(p, tilt=0.18 + 0.2*layer)
# loose strays
for _ in range(60):
    p = Vector((random.uniform(-0.28, 0.25), random.uniform(-0.25, 0.1), 0.0021))
    if (p.xy - Vector((0, 0))).length < 0.11: continue
    if ok(p, 0.02): add_bean(p)
print('beans', len(placed))

# ---------- Backdrop: AI-generated roastery photo on a curved card, seen only by camera ----------
BD = os.path.abspath(arg('--backdrop', os.path.join(HERE, '..', 'gen', 'roastery-wide.jpg')))
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=2.2, depth=2.6, end_fill_type='NOTHING', location=(0, 0, 0.75))
cyl = bpy.context.object; cyl.name = 'Backdrop'
# keep only the back half (+y side); map u by angle
bm = bmesh.new(); bm.from_mesh(cyl.data)
for f in list(bm.faces):
    if f.calc_center_median().y < -0.6: bm.faces.remove(f)
uvb = bm.loops.layers.uv.verify()
for f in bm.faces:
    for lp in f.loops:
        co = lp.vert.co; ang = math.atan2(co.x, co.y)
        lp[uvb].uv = (0.5 + ang/math.radians(150), (co.z + 1.3)/2.6*1.0)
bm.to_mesh(cyl.data); bm.free()
mbd = bpy.data.materials.new('Backdrop'); mbd.use_nodes = True; n = mbd.node_tree.nodes; L = mbd.node_tree.links; n.clear()
ti = n.new('ShaderNodeTexImage'); ti.image = img(BD); ti.extension = 'EXTEND'
mpb = n.new('ShaderNodeMapping'); mpb.inputs['Scale'].default_value = (1, 1.5, 1); mpb.inputs['Location'].default_value = (0, -0.18, 0)
tcb2 = n.new('ShaderNodeTexCoord'); L.new(tcb2.outputs['UV'], mpb.inputs['Vector']); L.new(mpb.outputs['Vector'], ti.inputs['Vector'])
em = n.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = float(arg('--bdstr', '0.85')); L.new(ti.outputs['Color'], em.inputs['Color'])
lp_ = n.new('ShaderNodeLightPath'); tr_ = n.new('ShaderNodeBsdfTransparent'); ms_ = n.new('ShaderNodeMixShader')
L.new(lp_.outputs['Is Camera Ray'], ms_.inputs['Fac']); L.new(tr_.outputs['BSDF'], ms_.inputs[1]); L.new(em.outputs['Emission'], ms_.inputs[2])
o_ = n.new('ShaderNodeOutputMaterial'); L.new(ms_.outputs['Shader'], o_.inputs['Surface'])
cyl.data.materials.append(mbd)
cyl.visible_shadow = False
for p in cyl.data.polygons: p.use_smooth = True

# ---------- Lights ----------
bpy.ops.object.light_add(type='AREA', location=(-0.9, 0.35, 0.75))
key = bpy.context.object; key.data.energy = 90; key.data.size = 1.2; key.data.color = (0.92, 0.95, 1.0)
key.rotation_euler = (Vector((0, 0, 0.1)) - key.location).to_track_quat('-Z', 'Y').to_euler()
bpy.ops.object.light_add(type='AREA', location=(0.7, 0.6, 0.45))
rim = bpy.context.object; rim.data.energy = 45; rim.data.size = 0.6; rim.data.color = (1.0, 0.78, 0.55)
rim.rotation_euler = (Vector((0, 0, 0.12)) - rim.location).to_track_quat('-Z', 'Y').to_euler()

# ---------- Camera + animation ----------
target = bpy.data.objects.new('Target', None); sc.collection.objects.link(target)
cam_d = bpy.data.cameras.new('Cam'); cam = bpy.data.objects.new('Cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
cam_d.lens = LENS; cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = 2.4; cam_d.dof.focus_object = target
cam_d.sensor_width = 36
tr = cam.constraints.new('TRACK_TO'); tr.target = target; tr.track_axis = 'TRACK_NEGATIVE_Z'; tr.up_axis = 'UP_Y'
def campos(az, el, dist):
    az, el = math.radians(az), math.radians(el)
    return Vector((math.sin(az)*math.cos(el)*dist, -math.cos(az)*math.cos(el)*dist, math.sin(el)*dist))
K = float(CAMDIST)
keys = [  # frame fraction, cam az, el, dist, target(x,y,z), bag yaw
    (0.0, 24, 7, 0.46*K, (-0.075, -0.07, 0.02), -38),
    (0.45, 12, 12, 0.6*K, (-0.035, -0.035, 0.08), -16),
    (1.0, -4, 15, 0.68*K, (0.0, -0.02, 0.122), 3),
]
for frac, az, el, dist, tgt, yaw in keys:
    f = round(F0 + frac*(F1 - F0)) if F1 > F0 else F0
    cam.location = campos(az, el, dist); cam.keyframe_insert('location', frame=f)
    target.location = tgt; target.keyframe_insert('location', frame=f)
    bag.rotation_euler = (0, 0, math.radians(yaw)); bag.keyframe_insert('rotation_euler', frame=f)
for ob in (cam, target, bag):
    if ob.animation_data:
        for fc in ob.animation_data.action.fcurves:
            for kp in fc.keyframe_points: kp.interpolation = 'BEZIER'; kp.easing = 'AUTO'
if '--still' in argv:
    sc.frame_set(int(arg('--still', '1'))); sc.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
else:
    bpy.ops.render.render(animation=True)
