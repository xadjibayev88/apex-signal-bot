# tosh.py <kun|tun> <papka> <px/birlik> <namuna> <ish,...>   ish = burchak:munchoq(0|1|2)   0 — bo'sh, 1 — aurora munchoq, 2 — oq munchoq
# Shisha domino toshi: qator +X bo'ylab yiqiladi, kamera ortografik (Instagram namunasidagi burchak).
import bpy, sys, math, json, os, numpy as np
from mathutils import Vector, Matrix
A = sys.argv; day = A[1] == 'kun'; out = A[2]; PX = float(A[3]); spp = int(A[4]); jobs = [(float(a), int(b)) for a, b in (q.split(':') for q in A[5].split(','))]
W, H, D, S = 1.0, 1.69, .30, 1.43
P, Az = math.radians(18.2), math.radians(36.4)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; r = sc.render
r.engine = 'CYCLES'; c = sc.cycles; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 48; c.transmission_bounces = 44; c.glossy_bounces = 32; c.transparent_max_bounces = 12; c.caustics_refractive = False; c.caustics_reflective = False; c.sample_clamp_indirect = 8
r.use_persistent_data = True; sc.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'; r.image_settings.exr_codec = 'ZIP'; r.film_transparent = True; c.film_transparent_glass = True; c.film_transparent_roughness = .2
def lin(c): c = np.asarray(c, float) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
# kamera
f = Vector((math.cos(P) * math.cos(Az), math.cos(P) * math.sin(Az), -math.sin(P))); R = Vector((math.sin(Az), -math.cos(Az), 0)); U = R.cross(f)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
cam.rotation_euler = Matrix((R, U, -f)).transposed().to_euler()
def corners(th):
    s, k = math.sin(th), math.cos(th)
    for x in (-D, 0):
        for z in (0, H):
            for y in (-W / 2, W / 2): yield Vector((x * k + z * s, y, z * k - x * s))
pts = [(p.dot(R), p.dot(U)) for t in range(0, 91, 3) for p in corners(math.radians(t))]
pad = .05; x0, x1 = min(p[0] for p in pts) - pad, max(p[0] for p in pts) + pad; y0, y1 = min(p[1] for p in pts) - pad, max(p[1] for p in pts) + pad
fw, fh = round((x1 - x0) * PX), round((y1 - y0) * PX); r.resolution_x, r.resolution_y = fw, fh
cam.data.ortho_scale = max(fw, fh) / PX; cam.location = R * ((x0 + x1) / 2) + U * ((y0 + y1) / 2) - f * 12
json.dump(dict(w=x1 - x0, h=y1 - y0, ax=-x0, ay=y1, fw=fw, fh=fh, ex=[R.x, U.x], ey=[R.y, U.y], ez=[R.z, U.z]), open(f'{out}/olcham.json', 'w'))
# tosh shakli
def rr(w, h, rb, rt, n=10):
    v = []
    for cx, cz, q, a in ((w / 2 - rb, rb, rb, -90), (w / 2 - rt, h - rt, rt, 0), (-w / 2 + rt, h - rt, rt, 90), (-w / 2 + rb, rb, rb, 180)):
        for i in range(n + 1): t = math.radians(a + 90 * i / n); v.append((cx + q * math.cos(t), cz + q * math.sin(t)))
    return v
bev, seg = .055, 6
rings = []
for i in range(seg + 1):
    t = math.pi / 2 * i / seg; ins = bev * (1 - math.sin(t)); dx = D / 2 - bev + bev * math.cos(t)
    rings.append((ins, -dx))
prof = rings + [(q, -x) for q, x in reversed(rings)]
V, F = [], []; N = 44
for ins, x in prof: V += [(x - D / 2, y, z) for y, z in ((yy, zz + ins) for yy, zz in rr(W - 2 * ins, H - 2 * ins, max(.07 - ins, .012), .2 - ins))]
for a in range(len(prof) - 1):
    for i in range(N): j = (i + 1) % N; F.append((a * N + i, a * N + j, (a + 1) * N + j, (a + 1) * N + i))
cap = [tuple(reversed(range(N))), tuple(range((len(prof) - 1) * N, len(prof) * N))]
me = bpy.data.meshes.new('t'); me.from_pydata(V, [], F + cap); me.update()
import bmesh
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
me.polygons.foreach_set('use_smooth', [True] * len(F) + [False, False])
ob = bpy.data.objects.new('t', me); sc.collection.objects.link(ob)
def nodes(name): m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); return m, nt, nt.nodes.new('ShaderNodeOutputMaterial')
m, nt, o = nodes('g'); N_, L = nt.nodes, nt.links; add = N_.new('ShaderNodeBsdfGlass'); add.inputs['Color'].default_value = (1, 1, 1, 1); add.inputs['IOR'].default_value = 1.44; add.inputs['Roughness'].default_value = 0
L.new(add.outputs[0], o.inputs['Surface']); me.materials.append(m)
# munchoq
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=.155); bd = bpy.context.object; bd.data.polygons.foreach_set('use_smooth', [True] * len(bd.data.polygons)); bd.parent = ob; bd.location = (-D / 2, 0, H * .53)
bd.scale = (.62, 1, 1)
def bead(kind):
    mm, n2, o2 = nodes('b%d' % kind); e = n2.nodes.new('ShaderNodeEmission'); geo = n2.nodes.new('ShaderNodeNewGeometry'); vt = n2.nodes.new('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'; n2.links.new(geo.outputs['Normal'], vt.inputs[0]); sx = n2.nodes.new('ShaderNodeSeparateXYZ'); n2.links.new(vt.outputs[0], sx.inputs[0])
    ma = n2.nodes.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = .5; ma.inputs[2].default_value = .5; n2.links.new(sx.outputs[1], ma.inputs[0]); cr = n2.nodes.new('ShaderNodeValToRGB'); n2.links.new(ma.outputs[0], cr.inputs[0]); el = cr.color_ramp.elements
    cols = [(0, (150, 246, 255)), (.34, (64, 150, 255)), (.72, (104, 84, 246)), (1, (200, 190, 255))] if kind == 1 else [(0, (255, 255, 255)), (.4, (240, 250, 250)), (.75, (222, 240, 240)), (1, (255, 255, 255))]
    while len(el) < len(cols): el.new(.5)
    for i, (q, col) in enumerate(cols): el[i].position = q; el[i].color = (*lin(col), 1)
    n2.links.new(cr.outputs[0], e.inputs[0]); e.inputs[1].default_value = 1.05; n2.links.new(e.outputs[0], o2.inputs[0]); return mm
bm_ = {1: bead(1), 2: bead(2)}
# yorug'lik
def light(w, h, loc, col, s):
    pos = R * loc[0] + U * loc[1] - f * loc[2]; me2 = bpy.data.meshes.new('q'); me2.from_pydata([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [(0, 1, 2, 3)]); mm, n2, o2 = nodes('e'); e = n2.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*lin(col), 1); e.inputs[1].default_value = s; n2.links.new(e.outputs[0], o2.inputs[0]); me2.materials.append(mm); q = bpy.data.objects.new('q', me2); sc.collection.objects.link(q); q.location = pos; q.rotation_euler = (-pos).to_track_quat('Z', 'Y').to_euler(); q.visible_camera = False; q.visible_transmission = False
light(1.4, 6, (-4.6, 2.2, 2.2), (255, 255, 255), 7); light(.5, 6, (-5.2, -1.2, .6), (180, 240, 255), 9); light(1.2, 6, (4.6, .8, 1.6), (170, 180, 255), 8); light(6, .9, (.4, 5.0, 1.2), (255, 255, 255), 10); light(5, .9, (.8, -4.4, 1.4), (206, 160, 255), 5)
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wn, wl = wd.node_tree.nodes, wd.node_tree.links; g = wn.get('Background') or wn.new('ShaderNodeBackground')
tc = wn.new('ShaderNodeTexCoord'); sx = wn.new('ShaderNodeSeparateXYZ'); wl.new(tc.outputs['Generated'], sx.inputs[0]); mr = wn.new('ShaderNodeMath'); mr.operation = 'MULTIPLY_ADD'; mr.inputs[1].default_value = .5; mr.inputs[2].default_value = .5; wl.new(sx.outputs[2], mr.inputs[0]); cr = wn.new('ShaderNodeValToRGB'); wl.new(mr.outputs[0], cr.inputs[0]); el = cr.color_ramp.elements
RP = [(0, (150, 146, 246)), (.30, (168, 172, 250)), (.46, (206, 216, 255)), (.53, (252, 254, 255)), (.62, (150, 224, 250)), (.78, (176, 190, 255)), (1, (255, 255, 255))] if day else [(0, (10, 10, 44)), (.34, (34, 32, 120)), (.47, (92, 84, 220)), (.53, (180, 236, 255)), (.62, (44, 136, 214)), (.80, (40, 40, 130)), (1, (150, 160, 236))]
while len(el) < len(RP): el.new(.5)
for i, (q0, col) in enumerate(RP): el[i].position = q0; el[i].color = (*lin(col), 1)
wl.new(cr.outputs[0], g.inputs[0]); g.inputs[1].default_value = 1.0
# niqob (siluet) uchun tekis material
fm, fn, fo = nodes('n'); fe = fn.nodes.new('ShaderNodeEmission'); fe.inputs[0].default_value = (1, 1, 1, 1); fn.links.new(fe.outputs[0], fo.inputs[0])
def saqla(p):
    r.filepath = f'{out}/_{A[1]}.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(r.filepath); im.alpha_mode = 'PREMUL'; w_, h_ = im.size; a = np.empty(w_ * h_ * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); np.save(p, a.reshape(h_, w_, 4)[::-1].astype(np.float16))
for ang, bk in jobs:
    ob.rotation_euler = (0, math.radians(ang), 0); bd.hide_render = bk == 0
    if bk: bd.data.materials.clear(); bd.data.materials.append(bm_[bk])
    c.samples = spp; c.use_denoising = True; saqla(f'{out}/r-{A[1]}-{ang:g}-{bk}-{int(PX)}.npy')
    bd.hide_render = True; me.materials[0] = fm; c.samples = 24; c.use_denoising = False; mp = f'{out}/m-{ang:g}-{int(PX)}.npy'
    if not os.path.exists(mp): saqla(mp)
    me.materials[0] = m
print('tugadi', fw, fh)
