# raketa.py [uchburchak soni] (Blender python'i) — jonli raketa: tana, uch qanot, darcha, soplo → bitta silliq jism (0-suyak);
# dvigateldan chiqadigan pufakchalar alohida shar, har biri o'z suyagida → raketa.rig.npz. Model o'zimizniki.
# Koordinata buqanikidek: burni −y tomonda, darchasi −z ga qaragan. Harakati — src/engine/rocketLife.ts.
import bpy, math, sys, os, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
TRI = int(sys.argv[1]) if len(sys.argv) > 1 else 7000; PUFFS, R, SEG, RING = 8, .16, 20, 12; HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def add(P, F):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(p) for p in P], [], F); o = bpy.data.objects.new('m', me); sc.collection.objects.link(o); return o
def lathe(prof, n=72):
    P, F = [], []; m = len(prof)
    for r, z in prof:
        for k in range(n): a = 2 * math.pi * k / n; P.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(m - 1):
        for k in range(n): j = (k + 1) % n; F.append((i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k))
    F.append(tuple(range(n))[::-1]); F.append(tuple(range((m - 1) * n, m * n))); return add(P, F)
t = np.linspace(0, 1, 60); z = -.62 + 1.62 * t; r = .36 * np.sin(np.pi * (.22 + .78 * t)) ** .72 * (1 + .10 * np.sin(np.pi * t)); r[-1] = .006; lathe(list(zip(r, z)))
lathe([(.20, -.76), (.215, -.70), (.20, -.60)])
for k in range(3):
    a = 2 * math.pi * k / 3 + math.pi / 2 + math.pi; ca, sa = math.cos(a), math.sin(a); O = [(.24, -.08), (.44, -.24), (.60, -.52), (.62, -.86), (.50, -.74), (.36, -.62), (.22, -.58)]
    n = len(O); Q = [(x * ca - s * sa, x * sa + s * ca, zz) for s in (-.045, .045) for x, zz in O]
    add(Q, [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])
bpy.ops.mesh.primitive_torus_add(major_radius=.155, minor_radius=.042, location=(0, -.352, .30), rotation=(math.radians(84), 0, 0), major_segments=64, minor_segments=20)
bpy.ops.object.select_all(action='SELECT'); o = [x for x in sc.objects if x.type == 'MESH'][0]; bpy.context.view_layer.objects.active = o; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join()
m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0095; m = o.modifiers.new('s', 'LAPLACIANSMOOTH'); m.iterations = 4; m.lambda_factor = 1.0; m.use_volume_preserve = True
def baked(ob): return bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
def arr(me):
    me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); f = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', f); return v.reshape(-1, 3), f.reshape(-1, 3)
hi = baked(o); hv, ht = arr(hi); hn = np.empty(len(hv) * 3, np.float32); hi.vertices.foreach_get('normal', hn); hn = hn.reshape(-1, 3)
o.modifiers.clear(); o.data = hi; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, TRI / len(ht)); m.use_collapse_triangulate = True; lv, lt = arr(baked(o))
bv = BVHTree.FromPolygons([tuple(x) for x in hv], [tuple(int(k) for k in x) for x in ht]); ln = np.zeros_like(lv)
for i, p in enumerate(lv):
    q, _, fi, _ = bv.find_nearest(Vector(p)); abc = ht[fi]; w = 1 / (np.linalg.norm(hv[abc] - np.array(q), axis=1) + 1e-4); x = (hn[abc] * w[:, None]).sum(0); ln[i] = x / (np.linalg.norm(x) + 1e-9)
rest = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
V, N, F, B = [rest(lv - np.array((0, 0, .12)))], [rest(ln)], [lt], [np.zeros(len(lv), int)]; at = len(lv)
# Shar: har pufakcha rang gradiyentining o'z joyida turadi (y), shuning uchun oqim yashil-ko'k-binafsha bo'lib chiqadi
th = np.pi * np.arange(1, RING) / RING; ph = 2 * np.pi * np.arange(SEG) / SEG
S = np.concatenate([[(0, 0, 1)], np.stack([np.outer(np.sin(th), np.cos(ph)), np.outer(np.sin(th), np.sin(ph)), np.outer(np.cos(th), np.ones(SEG))], -1).reshape(-1, 3), [(0, 0, -1)]]); last = len(S) - 1; T = []
for k in range(SEG):
    j = (k + 1) % SEG; T.append((0, 1 + k, 1 + j)); T.append((last, last - SEG + j, last - SEG + k))
    for i in range(RING - 2): a, b, c, d = 1 + i * SEG + k, 1 + i * SEG + j, 1 + (i + 1) * SEG + j, 1 + (i + 1) * SEG + k; T += [(a, d, c), (a, c, b)]
for i in range(PUFFS): V.append(S * R + np.array((0, -.8 + 1.6 * i / (PUFFS - 1), 0))); N.append(S); F.append(np.array(T) + at); B.append(np.full(len(S), i + 1)); at += len(S)
V, N, F, B = map(np.concatenate, (V, N, F, B)); W = np.eye(PUFFS + 1, dtype=np.float32)[B]
g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); print('raketa yuqori', len(ht), 'past', len(lv), len(lt), 'jami', len(V), len(F), 'teskari', int(((g * N[F].mean(1)).sum(1) < 0).sum()), 'chegara', V.min(0).round(2), V.max(0).round(2))
np.savez(f'{HERE}/raketa.rig.npz', v=V.astype(np.float32), n=N.astype(np.float32), f=F.astype(np.int32), w=W)
