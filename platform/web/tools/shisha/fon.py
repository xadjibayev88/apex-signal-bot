# Suyuq shisha fon: aurora nuri ustida haqiqiy shisha tasmalar va tomchilar (Blender Cycles).
# v/bin/python fon.py <kun|tun> <eni> <namuna> <chiqish.png> [variant]   (variant 9 — kompyuter uchun keng, 16:9)
import bpy, sys, math, numpy as np
from mathutils import Vector
mode, W, spp, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
var = int(sys.argv[5]) if len(sys.argv) > 5 else 1
wide = var == 9; ratio = 9 / 16 if wide else 1948 / 900
H = round(W * ratio); day = mode == 'kun'
FW = 10.4 if wide else 4.5; FH = FW * ratio
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; r = sc.render
r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = W, H; r.resolution_percentage = 100
c = sc.cycles; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 16; c.transmission_bounces = 14; c.glossy_bounces = 6; c.caustics_refractive = False; c.caustics_reflective = False; c.sample_clamp_indirect = 6
sc.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'PNG'; r.filepath = out
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'PERSP'; cam.data.lens = 85; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36
dist = FH / 2 / math.tan(math.atan(36 / 2 / 85)); cam.location = (0, 0, dist)

def lin(c): c = np.asarray(c, float) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
# orqa parda: yumshoq aurora dog'lari
def backdrop():
    w, h = (390, 220) if wide else (180, 390); v, u = np.mgrid[0:h, 0:w]; u = u / w; v = 1 - v / h
    def blob(cx, cy, sx, sy): return np.exp(-(((u - cx) / sx) ** 2 + ((v - cy) / sy) ** 2))[..., None]
    if day:
        img = np.ones((h, w, 3)) * lin([243, 246, 255])
        for col, b in (((92, 226, 214), blob(.02, .93, .55, .20)), ((84, 200, 255), blob(.10, .58, .52, .20)), ((150, 128, 255), blob(1.0, .80, .52, .22)), ((108, 134, 255), blob(.95, .40, .50, .20)), ((206, 152, 255), blob(.30, .30, .45, .14)), ((86, 218, 226), blob(.10, .06, .60, .16)), ((140, 120, 255), blob(1.0, .05, .50, .15))):
            img = img * (1 - b * .74) + lin(col) * b * .74
    else:
        img = np.ones((h, w, 3)) * lin([12, 13, 40])
        for col, b in (((18, 150, 170), blob(.0, .94, .55, .18)), ((24, 92, 210), blob(.12, .58, .50, .18)), ((96, 58, 224), blob(1.0, .80, .52, .20)), ((44, 60, 206), blob(.98, .40, .48, .18)), ((116, 48, 190), blob(.25, .28, .42, .13)), ((14, 128, 150), blob(.05, .05, .55, .14)), ((70, 44, 190), blob(1.0, .04, .50, .14))):
            img = img * (1 - b * .9) + lin(col) * b * .9
    im = bpy.data.images.new('bk', w, h, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'
    px = np.ones((h, w, 4), np.float32); px[..., :3] = img[::-1] if False else img; im.pixels = np.flipud(px).ravel() if False else px[::-1].ravel(); return im
def emit(name, col, s):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; n.clear(); e = n.new('ShaderNodeEmission'); o = n.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(e.outputs[0], o.inputs[0]); e.inputs[1].default_value = s
    if isinstance(col, bpy.types.Image):
        t = n.new('ShaderNodeTexImage'); t.image = col; t.interpolation = 'Cubic'; t.extension = 'EXTEND'; m.node_tree.links.new(t.outputs[0], e.inputs[0])
    else: e.inputs[0].default_value = (*lin(col), 1)
    return m
def plane(name, w, h, loc, mat, rot=(0, 0, 0), cam_vis=True):
    me = bpy.data.meshes.new(name); me.from_pydata([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [(0, 1, 2, 3)]); uv = me.uv_layers.new()
    for l, co in zip(uv.data, ((0, 0), (1, 0), (1, 1), (0, 1))): l.uv = co
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot; me.materials.append(mat); sc.collection.objects.link(o); o.visible_camera = cam_vis; return o
bkp = plane('bk', 40, 60, (0, 0, -2.4), emit('bk', backdrop(), 1.0)); z_ = (dist + 2.4) / dist
for l, co in zip(bkp.data.uv_layers[0].data, ((-20, -30), (20, -30), (20, 30), (-20, 30))): l.uv = (co[0] / (FW * z_) + .5, co[1] / (FH * z_) + .5)
# aks etadigan chiroqlar (kameraga ko'rinmaydi)
def soft(w, h, loc, col, s):
    o = plane('L', w, h, loc, emit('L', col, s), cam_vis=False); d = Vector((0, 0, 0)) - Vector(loc); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); o.visible_diffuse = False; o.visible_transmission = False; return o
K = 1.0 if day else .72
if wide: soft(1.2, 14, (-11.0, 4.0, 6.0), (255, 255, 255), 17 * K); soft(.5, 14, (-13.6, 2.0, 3.0), (255, 255, 255), 15 * K); soft(1.1, 14, (12.5, -2.0, 4.6), (150, 240, 255), 11 * K); soft(15, .7, (2.5, -7.5, 4.6), (200, 176, 255), 9 * K); soft(12, .6, (4.5, 7.8, 5.4), (255, 255, 255), 14 * K)
else: soft(.9, 12, (-6.0, 5.0, 6.0), (255, 255, 255), 17 * K); soft(.35, 12, (-7.6, 3.0, 3.0), (255, 255, 255), 15 * K); soft(.8, 12, (7, -2.5, 4.6), (150, 240, 255), 11 * K); soft(8, .7, (1.5, -9.5, 4.6), (200, 176, 255), 9 * K); soft(6, .6, (3.0, 9.8, 5.4), (255, 255, 255), 14 * K)
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes.get('Background') or wd.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (*lin((206, 216, 255) if day else (34, 36, 104)), 1); bg.inputs[1].default_value = 1.0 if day else .55
def glass(tint, ior=1.36, film=0):
    m = bpy.data.materials.new('g'); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; n.clear(); o = n.new('ShaderNodeOutputMaterial'); add = None
    t = lin(tint) ** .5
    for i, (k, di) in enumerate((((1, 0, 0), -.022), ((0, 1, 0), 0), ((0, 0, 1), .026))):
        g = n.new('ShaderNodeBsdfGlass'); g.inputs['Color'].default_value = (k[0] * t[0], k[1] * t[1], k[2] * t[2], 1); g.inputs['IOR'].default_value = ior + di; g.inputs['Roughness'].default_value = 0
        if add is None: add = g
        else: a = n.new('ShaderNodeAddShader'); nt.links.new(add.outputs[0], a.inputs[0]); nt.links.new(g.outputs[0], a.inputs[1]); add = a
    nt.links.new(add.outputs[0], o.inputs[0]); return m
def mesh(name, P, mat, closed_u=False):
    nu, nv, _ = P.shape; V = P.reshape(-1, 3); F = []
    for i in range(nu if closed_u else nu - 1):
        a = i * nv; b = ((i + 1) % nu) * nv
        for j in range(nv): k = (j + 1) % nv; F.append((a + j, b + j, b + k, a + k))
    if not closed_u: F.append(tuple(range(nv))); F.append(tuple(range((nu - 1) * nv, nu * nv))[::-1])
    me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], F); me.materials.append(mat); me.polygons.foreach_set('use_smooth', [True] * len(F)); me.update()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def ribbon(pts, wid, thk, twist, mat, nu=420, nv=128, p=2.6):
    pts = np.array(pts, float); t = np.linspace(0, 1, len(pts)); T = np.linspace(0, 1, nu)
    def spl(y):  # tabiiy kubik splayn
        n = len(y); h = np.diff(t); A = np.eye(n); b = np.zeros(n)
        for i in range(1, n - 1): A[i, i - 1:i + 2] = (h[i - 1], 2 * (h[i - 1] + h[i]), h[i]); b[i] = 3 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1])
        m = np.linalg.solve(A, b); k = np.clip(np.searchsorted(t, T) - 1, 0, n - 2); d = T - t[k]
        return y[k] + ((y[k + 1] - y[k]) / h[k] - h[k] * (2 * m[k] + m[k + 1]) / 3) * d + m[k] * d ** 2 + (m[k + 1] - m[k]) / (3 * h[k]) * d ** 3
    C = np.stack([spl(pts[:, i]) for i in range(3)], 1); wd_ = spl(np.array(wid, float)) if np.ndim(wid) else np.full(nu, wid); tk = spl(np.array(thk, float)) if np.ndim(thk) else np.full(nu, thk); tw = spl(np.radians(twist))
    D = np.gradient(C, axis=0); D /= np.linalg.norm(D, axis=1)[:, None]; Z = np.array([0, 0, 1.0]); S = np.cross(Z, D); S /= np.linalg.norm(S, axis=1)[:, None]; N = np.cross(D, S)
    a = np.linspace(0, 2 * math.pi, nv, endpoint=False); ca, sa = np.cos(a), np.sin(a); ex = np.sign(ca) * np.abs(ca) ** (2 / p); ey = np.sign(sa) * np.abs(sa) ** (2 / p)
    P = C[:, None] + (S * np.cos(tw)[:, None] + N * np.sin(tw)[:, None])[:, None] * (ex[None, :, None] * wd_[:, None, None] / 2) + (N * np.cos(tw)[:, None] - S * np.sin(tw)[:, None])[:, None] * (ey[None, :, None] * tk[:, None, None] / 2)
    return mesh('rib', P, mat)
def drop(loc, rad, sq=(1, 1, .8), mat=None, wob=.05, seed=0):
    nu, nv = 96, 160; th = np.linspace(.0005, math.pi - .0005, nu)[:, None]; ph = np.linspace(0, 2 * math.pi, nv, endpoint=False)[None]
    d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th) * np.ones_like(ph)], -1); n = np.sin(d[..., 0] * 2.1 + seed) * np.cos(d[..., 1] * 1.8 - seed * 1.4) + .6 * np.sin(d[..., 2] * 2.3 + d[..., 1] * 1.4 + seed * 2)
    return mesh('drop', np.array(loc) + d * np.array(sq) * (rad * (1 + wob * n))[..., None], mat)
A = glass((226, 255, 252)); B = glass((236, 240, 255)); Cc = glass((244, 236, 255))
if var == 1:
    ribbon([(-3.6, 5.6, -.6), (-1.6, 3.9, .1), (.3, 3.5, .2), (1.9, 2.2, -.1), (3.9, 1.7, -.5)], [2.0, 1.9, 1.7, 1.9, 2.2], [.62, .60, .56, .60, .66], [10, 24, -14, -34, -10], A)
    ribbon([(3.8, -.2, -.9), (1.7, -.9, -.4), (.1, -.5, -.5), (-1.5, -1.5, -.4), (-3.6, -1.2, -.9)], [1.6, 1.7, 1.5, 1.7, 1.9], [.52, .56, .5, .56, .6], [-20, 12, 34, 8, -16], B)
    ribbon([(-3.8, -3.2, -.4), (-1.6, -4.1, .1), (.4, -3.6, .2), (2.2, -4.5, .1), (4.0, -4.2, -.4)], [2.1, 2.2, 2.0, 2.2, 2.4], [.64, .66, .6, .66, .7], [14, -18, -36, -8, 16], Cc)
    drop((-1.35, 1.25, .5), .40, mat=B, seed=1); drop((1.45, .55, .7), .24, mat=A, seed=3); drop((-.62, .42, .3), .13, mat=A, seed=5, wob=.02); drop((1.2, -2.35, .5), .33, mat=A, seed=2)
elif var == 3:  # yo'g'on suyuq arqonlar: dumaloq kesim
    ribbon([(-3.8, 5.9, -.9), (-1.9, 3.7, .0), (.2, 3.9, .3), (1.7, 2.3, .0), (3.9, 2.2, -.7)], [1.7, 1.9, 1.5, 1.9, 2.1], [1.0, 1.1, .95, 1.1, 1.2], [0, 26, -20, -40, -10], A, p=2.15)
    ribbon([(3.9, .5, -1.2), (2.0, -.6, -.5), (.2, -.2, -.5), (-1.3, -1.4, -.4), (-3.9, -.9, -1.2)], [1.4, 1.6, 1.25, 1.6, 1.7], [.9, 1.0, .85, 1.0, 1.0], [-20, 16, 40, 10, -16], B, p=2.15)
    ribbon([(-3.9, -2.6, -.7), (-1.9, -4.2, .0), (.2, -3.5, .3), (1.9, -4.7, .1), (4.1, -3.9, -.7)], [1.9, 2.1, 1.7, 2.1, 2.3], [1.1, 1.2, 1.05, 1.2, 1.3], [14, -20, -42, -8, 16], Cc, p=2.15)
    drop((-1.45, 1.55, .5), .42, mat=B, seed=1); drop((1.55, .95, .7), .25, mat=A, seed=3); drop((-.70, .72, .3), .13, mat=A, seed=5, wob=.02); drop((1.25, -2.25, .5), .34, mat=A, seed=2); drop((.55, -2.75, .2), .12, mat=A, seed=7, wob=.02)
elif var == 4:  # bukilgan qalin shisha varaqlar
    ribbon([(-4.6, 4.2, -1.0), (-1.8, 4.6, -.2), (.6, 3.4, .0), (2.6, 3.9, -.2), (4.8, 2.9, -1.0)], [3.6, 3.4, 2.9, 3.2, 3.8], [.55, .62, .5, .62, .6], [24, 40, 8, -34, -50], A, p=2.3)
    ribbon([(4.8, -.9, -1.5), (2.2, .1, -.9), (-.2, -1.0, -.8), (-2.4, -.4, -.9), (-4.8, -1.4, -1.5)], [3.0, 2.8, 2.5, 2.9, 3.2], [.5, .56, .48, .56, .6], [-44, -14, 30, 46, 14], B, p=2.3)
    ribbon([(-4.8, -4.4, -.8), (-2.0, -3.6, .0), (.4, -4.6, .1), (2.6, -4.0, .0), (4.8, -5.0, -.8)], [3.4, 3.2, 2.9, 3.3, 3.6], [.6, .66, .55, .66, .7], [36, 6, -32, -48, -12], Cc, p=2.3)
    drop((-1.3, 1.5, .5), .40, mat=B, seed=1); drop((1.45, 1.25, .7), .24, mat=A, seed=3); drop((1.2, -2.35, .5), .33, mat=A, seed=2)
elif var == 5:  # silliq yo'g'on tasmalar (yakuniy nomzod)
    ribbon([(-4.4, 4.7, -1.0), (-2.4, 4.75, -.2), (-.4, 4.0, .2), (1.4, 2.75, .1), (4.4, 1.9, -.9)], [1.9, 2.0, 1.75, 1.85, 2.2], [1.05, 1.15, 1.0, 1.1, 1.2], [6, 22, -8, -34, -14], A, p=2.12)
    ribbon([(4.4, -.35, -1.5), (2.3, -.55, -.7), (.3, -.95, -.6), (-1.7, -1.05, -.6), (-4.4, -.55, -1.5)], [1.5, 1.6, 1.35, 1.6, 1.8], [.9, 1.0, .85, .95, 1.05], [-18, 10, 34, 14, -14], B, p=2.12)
    ribbon([(-4.4, -3.5, -.8), (-2.3, -4.0, .0), (-.2, -4.15, .3), (1.8, -4.45, .1), (4.4, -3.9, -.8)], [1.9, 2.1, 1.8, 2.05, 2.3], [1.1, 1.2, 1.05, 1.15, 1.25], [12, -14, -36, -10, 14], Cc, p=2.12)
    drop((-1.5, 1.35, .5), .44, mat=B, seed=1); drop((1.62, .82, .7), .26, mat=A, seed=3); drop((-.72, .62, .3), .13, mat=A, seed=5, wob=.02); drop((1.3, -2.45, .5), .36, mat=A, seed=2); drop((-1.75, -2.35, .4), .17, mat=B, seed=7, wob=.03)
elif var in (6, 7, 8):  # diagonal oqim
    ribbon([(-4.6, 1.9, -1.0), (-2.2, 2.6, -.1), (-.1, 3.7, .2), (1.9, 4.6, .1), (4.6, 5.9, -.9)], [2.0, 2.1, 1.85, 2.0, 2.3], [1.1, 1.2, 1.05, 1.15, 1.25], [-10, 14, 36, 10, -12], A, p=2.12)
    ribbon([(-4.6, -2.9, -1.5), (-2.3, -1.9, -.7), (-.2, -.85, -.6), (1.8, .1, -.6), (4.6, 1.5, -1.5)], [1.5, 1.65, 1.4, 1.6, 1.8], [.9, 1.0, .85, .95, 1.05], [16, -12, -36, -12, 14], B, p=2.12)
    ribbon([(-4.6, -5.9, -.8), (-2.2, -4.9, .0), (-.1, -4.1, .3), (2.0, -3.1, .1), (4.6, -1.9, -.8)], [2.0, 2.15, 1.85, 2.1, 2.3], [1.1, 1.2, 1.05, 1.15, 1.25], [-12, 12, 34, 10, -14], Cc, p=2.12)
    if var == 8:
        for o_ in list(sc.objects):
            if o_.type == 'MESH' and o_.name[:3] in ('rib', 'bk'): o_.visible_camera = False
        r.film_transparent = True; r.image_settings.color_mode = 'RGBA'
    if var != 7: drop((-1.35, 1.0, .5), .42, mat=B, seed=1); drop((1.5, 1.9, .7), .27, mat=A, seed=3); drop((-.55, .45, .3), .13, mat=A, seed=5, wob=.02); drop((1.35, -1.75, .5), .36, mat=A, seed=2); drop((-1.7, -3.1, .4), .17, mat=B, seed=7, wob=.03)
elif var == 9:  # diagonal oqim, keng ekran
    ribbon([(-7.6, .7, -1.0), (-3.7, 1.5, -.1), (-.1, 2.35, .2), (3.5, 3.0, .1), (7.6, 4.3, -.9)], [2.0, 2.1, 1.85, 2.0, 2.3], [1.1, 1.2, 1.05, 1.15, 1.25], [-10, 14, 36, 10, -12], A, p=2.12, nu=700)
    ribbon([(-7.6, -2.3, -1.5), (-3.8, -1.35, -.7), (-.2, -.45, -.6), (3.3, .3, -.6), (7.6, 1.7, -1.5)], [1.5, 1.65, 1.4, 1.6, 1.8], [.9, 1.0, .85, .95, 1.05], [16, -12, -36, -12, 14], B, p=2.12, nu=700)
    ribbon([(-7.6, -4.7, -.8), (-3.6, -3.6, .0), (0, -2.75, .3), (3.7, -1.85, .1), (7.6, -.6, -.8)], [2.0, 2.15, 1.85, 2.1, 2.3], [1.1, 1.2, 1.05, 1.15, 1.25], [-12, 12, 34, 10, -14], Cc, p=2.12, nu=700)
elif var == 2:  # katta quyma tomchilar, chetlarda
    drop((2.0, 3.9, -.3), 1.75, (1, .82, .55), A, .16, 2); drop((-2.3, 1.3, -.6), 1.35, (.95, 1.15, .55), B, .15, 4); drop((2.2, -.9, -.6), 1.15, (.9, 1.2, .55), Cc, .15, 1); drop((-1.5, -4.0, -.3), 1.9, (1.1, .8, .55), B, .16, 6); drop((1.5, -3.2, .5), .42, mat=A, seed=3); drop((-.2, 1.9, .5), .34, mat=A, seed=5); drop((-1.9, 4.2, .2), .45, mat=B, seed=8); drop((.2, .3, .2), .16, mat=A, seed=9, wob=.02)
bpy.ops.render.render(write_still=True); print('tayyor', out)
