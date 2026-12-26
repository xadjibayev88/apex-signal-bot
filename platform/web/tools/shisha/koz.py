# koz.py <model.glb> <chiqish.png> <uslub> [o'lcham] [namuna] [burilish°] [qiyalik°] [kun|tun] [fon: 0|1]
# Bitta shakl, har xil material: shisha, metall, kristall, sadaf, jele, zarhal.
import bpy, sys, math, numpy as np
from mathutils import Vector, Matrix
A = sys.argv; src, out, st = A[1], A[2], A[3]; S = int(A[4]) if len(A) > 4 else 480; spp = int(A[5]) if len(A) > 5 else 96
yaw = float(A[6]) if len(A) > 6 else 0; pit = float(A[7]) if len(A) > 7 else 0; day = (A[8] if len(A) > 8 else 'kun') == 'kun'; bgon = (A[9] if len(A) > 9 else '1') == '1'
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; r = sc.render
r.engine = 'CYCLES'; r.resolution_x = r.resolution_y = S; c = sc.cycles; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 40; c.transmission_bounces = 36; c.glossy_bounces = 24; c.transparent_max_bounces = 16; c.caustics_refractive = False; c.caustics_reflective = False; c.sample_clamp_indirect = 8
sc.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = out; r.film_transparent = not bgon
def lin(c): c = np.asarray(c, float) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
D_ = np.load(src); V = D_['v'].astype(np.float32); F = D_['f']; V -= (V.max(0) + V.min(0)) / 2; V /= np.abs(V).max()
me0 = bpy.data.meshes.new('m'); me0.vertices.add(len(V)); me0.vertices.foreach_set('co', V.ravel()); me0.loops.add(len(F) * 3); me0.loops.foreach_set('vertex_index', F.ravel()); me0.polygons.add(len(F)); me0.polygons.foreach_set('loop_start', np.arange(len(F)) * 3); me0.update(calc_edges=True); me0.validate()
ob = bpy.data.objects.new('m', me0); sc.collection.objects.link(ob)
ob.rotation_mode = 'XYZ'; ob.rotation_euler = (math.radians(float(A[10]) if len(A) > 10 else 0), math.radians(float(A[11]) if len(A) > 11 else 0), math.radians(yaw))
def mod(kind, **k):
    m = ob.modifiers.new(kind, kind)
    for a, b in k.items(): setattr(m, a, b)
    return m
if st == 'kristall': mod('DECIMATE', ratio=min(1, 420 / len(ob.data.polygons)))
else:
    if st in ('shisha', 'jele'): mod('LAPLACIANSMOOTH', iterations=4, lambda_factor=1.0, lambda_border=.5, use_volume_preserve=True)
    mod('SUBSURF', levels=1, render_levels=1) if S > 400 else None
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me; me.polygons.foreach_set('use_smooth', [st != 'kristall'] * len(me.polygons)); me.materials.clear()
def nodes(name): m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); return m, nt, o
def ramp(nt, cols, vec='Normal', scale=.5):
    tc = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sx.inputs[0]); mth = nt.nodes.new('ShaderNodeMath'); mth.operation = 'MULTIPLY_ADD'; mth.inputs[1].default_value = scale; mth.inputs[2].default_value = .5; nt.links.new(sx.outputs[0], mth.inputs[0]); cr = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(mth.outputs[0], cr.inputs[0]); el = cr.color_ramp.elements
    while len(el) < len(cols): el.new(.5)
    for i, col in enumerate(cols): el[i].position = i / (len(cols) - 1); el[i].color = (*lin(col), 1)
    return cr
AUR = [(70, 226, 210), (84, 170, 255), (112, 104, 255), (190, 118, 255)]
m, nt, o = nodes(st); N, L = nt.nodes, nt.links
if st in ('shisha', 'kristall'):
    ior = float(A[12]) if len(A) > 12 else (1.30 if st == 'shisha' else 1.62); add = None
    for k, di in (((1, 0, 0), -.02), ((0, 1, 0), 0), ((0, 0, 1), .024)) if st == 'shisha' else (((1, 0, 0), -.045), ((0, 1, 0), 0), ((0, 0, 1), .05)):
        g = N.new('ShaderNodeBsdfGlass'); g.inputs['Color'].default_value = (*k, 1); g.inputs['IOR'].default_value = ior + di; g.inputs['Roughness'].default_value = 0
        if add is None: add = g
        else: a = N.new('ShaderNodeAddShader'); L.new(add.outputs[0], a.inputs[0]); L.new(g.outputs[0], a.inputs[1]); add = a
    if st == 'shisha':
        fr = N.new('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.62; gl = N.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .015; gl.inputs['Color'].default_value = (1, 1, 1, 1); mx_ = N.new('ShaderNodeMixShader'); L.new(fr.outputs[0], mx_.inputs[0]); L.new(add.outputs[0], mx_.inputs[1]); L.new(gl.outputs[0], mx_.inputs[2]); add = mx_
    L.new(add.outputs[0], o.inputs['Surface']); ab = N.new('ShaderNodeVolumeAbsorption'); L.new(ramp(nt, AUR).outputs[0], ab.inputs['Color']); ab.inputs['Density'].default_value = .55 if st == 'shisha' else .5; L.new(ab.outputs[0], o.inputs['Volume'])
else:
    p = N.new('ShaderNodeBsdfPrincipled'); L.new(p.outputs[0], o.inputs['Surface']); I = p.inputs
    if st == 'metall': I['Base Color'].default_value = (.93, .95, 1, 1); I['Metallic'].default_value = 1; I['Roughness'].default_value = .045
    if st == 'zarhal': I['Base Color'].default_value = (*lin((255, 205, 128)), 1); I['Metallic'].default_value = 1; I['Roughness'].default_value = .16
    if st == 'sadaf': I['Base Color'].default_value = (*lin((236, 236, 255)), 1); I['Roughness'].default_value = .22; I['Coat Weight'].default_value = 1; I['Coat Roughness'].default_value = .03; I['Thin Film Thickness'].default_value = 420; I['Thin Film IOR'].default_value = 1.9; I['Metallic'].default_value = .55
    if st == 'jele': L.new(ramp(nt, AUR).outputs[0], I['Base Color']); I['Transmission Weight'].default_value = .55; I['Roughness'].default_value = .38; I['IOR'].default_value = 1.35; I['Subsurface Weight'].default_value = .6; I['Subsurface Radius'].default_value = (.5, .5, .6); I['Subsurface Scale'].default_value = .3; I['Coat Weight'].default_value = .7; I['Coat Roughness'].default_value = .12
me.materials.append(m)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 85; ax = Vector((0, -math.cos(math.radians(pit)), math.sin(math.radians(pit)))); d = 6.6; cam.location = ax * d; cam.rotation_euler = (-ax).to_track_quat('-Z', 'Y').to_euler()
co = np.array([ob.matrix_world @ v.co for v in me.vertices][::7]); right = cam.matrix_world.to_3x3() if False else None
q = cam.rotation_euler.to_matrix(); X = np.array(q.col[0]); Y = np.array(q.col[1]); Z = np.array(q.col[2]); px, py, pz = co @ X, co @ Y, co @ Z; mx, my = (px.max() + px.min()) / 2, (py.max() + py.min()) / 2; half = max(px.max() - px.min(), py.max() - py.min()) / 2
cam.location = Vector(X * mx + Y * my) + ax * d; cam.data.lens = 36 * d * .5 / (half * 1.12) * .985
def quad(w, h, loc, col, s, vis=False, img=None):
    me2 = bpy.data.meshes.new('q'); me2.from_pydata([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [(0, 1, 2, 3)]); uv = me2.uv_layers.new()
    for l, k in zip(uv.data, ((0, 0), (1, 0), (1, 1), (0, 1))): l.uv = k
    mm, n2, o2 = nodes('e'); e = n2.nodes.new('ShaderNodeEmission'); n2.links.new(e.outputs[0], o2.inputs[0]); e.inputs[1].default_value = s
    if img: t = n2.nodes.new('ShaderNodeTexImage'); t.image = img; t.interpolation = 'Cubic'; t.extension = 'EXTEND'; n2.links.new(t.outputs[0], e.inputs[0])
    else: e.inputs[0].default_value = (*lin(col), 1)
    me2.materials.append(mm); q2 = bpy.data.objects.new('q', me2); sc.collection.objects.link(q2); return q2
def light(w, h, loc, col, s):
    P = X * loc[0] + Y * loc[1] + Z * loc[2]; q2 = quad(w, h, None, col, s); q2.location = Vector(P); q2.rotation_euler = (-Vector(P)).to_track_quat('Z', 'Y').to_euler(); q2.visible_camera = False; q2.visible_transmission = st in ('shisha', 'kristall')
light(1.6, 5, (-3.6, 2.6, 2.4), (255, 255, 255), 11); light(.5, 6, (-4.4, -.6, 1.2), (190, 240, 255), 10); light(1.1, 5, (4.0, .6, 1.4), (150, 170, 255), 9); light(4.4, .7, (.4, 4.3, 1.6), (255, 255, 255), 12); light(3.6, .8, (.8, -3.8, 1.8), (206, 150, 255), 6); light(2.2, 2.2, (2.4, 2.6, 4.2), (255, 255, 255), 3.4)
h, w = 128, 128; v, u = np.mgrid[0:h, 0:w]; u = u / w; v = v / h
def b(cx, cy, s): return np.exp(-(((u - cx) / s) ** 2 + ((v - cy) / s) ** 2))[..., None]
if day: im = np.ones((h, w, 3)) * lin((236, 240, 255)); L3 = (((120, 232, 222), b(.08, .85, .42)), ((120, 206, 255), b(.12, .25, .45)), ((172, 154, 255), b(.95, .72, .45)), ((206, 178, 255), b(.8, .08, .4)))
else: im = np.ones((h, w, 3)) * lin((14, 15, 46)); L3 = (((16, 120, 150), b(.08, .85, .42)), ((26, 78, 196), b(.12, .25, .45)), ((92, 60, 222), b(.95, .72, .45)), ((110, 50, 180), b(.8, .08, .4)))
for col, k in L3: im = im * (1 - k * .9) + lin(col) * k * .9
I2 = bpy.data.images.new('b', w, h, float_buffer=True); I2.colorspace_settings.name = 'Linear Rec.709'; px4 = np.ones((h, w, 4), np.float32); px4[..., :3] = im; I2.pixels = px4.ravel()
bk = quad(1, 1, None, None, 1.0, img=I2); fw = 2 * (d + 2.2) * 18 / cam.data.lens; bk.scale = (fw * 3, fw * 3, 1); bk.location = Vector(X * mx + Y * my - Z * 2.2); bk.rotation_euler = cam.rotation_euler; bk.visible_camera = bgon
for l, k in zip(bk.data.uv_layers[0].data, ((-1, -1), (2, -1), (2, 2), (-1, 2))): l.uv = k
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wn, wl = wd.node_tree.nodes, wd.node_tree.links; g = wn.get('Background') or wn.new('ShaderNodeBackground')
tc = wn.new('ShaderNodeTexCoord'); sx = wn.new('ShaderNodeSeparateXYZ'); wl.new(tc.outputs['Generated'], sx.inputs[0]); mr = wn.new('ShaderNodeMath'); mr.operation = 'MULTIPLY_ADD'; mr.inputs[1].default_value = .5; mr.inputs[2].default_value = .5; wl.new(sx.outputs[2], mr.inputs[0]); cr = wn.new('ShaderNodeValToRGB'); wl.new(mr.outputs[0], cr.inputs[0]); el = cr.color_ramp.elements
R = [(0, (96, 88, 220)), (.30, (120, 116, 240)), (.46, (178, 180, 252)), (.53, (240, 245, 255)), (.62, (130, 216, 250)), (.78, (140, 152, 250)), (1, (246, 250, 255))] if day and st == 'shisha' else [(0, (34, 26, 104)), (.30, (64, 58, 190)), (.46, (150, 150, 246)), (.53, (236, 242, 255)), (.62, (104, 206, 246)), (.78, (112, 126, 246)), (1, (240, 246, 255))] if day else [(0, (5, 5, 24)), (.34, (22, 20, 86)), (.47, (70, 62, 200)), (.53, (150, 226, 255)), (.62, (28, 110, 190)), (.80, (26, 24, 96)), (1, (120, 130, 220))]
while len(el) < len(R): el.new(.5)
for i, (q0, col) in enumerate(R): el[i].position = q0; el[i].color = (*lin(col), 1)
wl.new(cr.outputs[0], g.inputs[0]); g.inputs[1].default_value = 1.0 if day else 1.1
bpy.ops.render.render(write_still=True); print('tayyor', out)
