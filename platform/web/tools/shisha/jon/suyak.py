# suyak.py buqa|ayiq [uchburchak soni] [model.npz] (Blender python'i) — modelni yengillashtiradi, suyak qo'yadi, og'irliklarni hisoblaydi → <nom>.rig.npz
# Suyaklar: har biri (bosh, oxir); og'irlik — Blender «bone heat». Koordinata: x yon, y orqaga, z tepaga; model −1…1 ga keltirilgan.
import bpy, sys, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
n = sys.argv[1]; TRI = int(sys.argv[2]) if len(sys.argv) > 2 else 8000
D = np.load(sys.argv[3] if len(sys.argv) > 3 else f'{n}.npz'); V = D['v'].astype(float); F = D['f']; V -= (V.max(0) + V.min(0)) / 2; V /= np.abs(V).max()
RIG = {
 'buqa': dict(
  tos=((-.06, .30, .12), (-.07, .02, .12)), kokrak=((-.07, .02, .12), (-.06, -.42, .12)),
  boyin=((-.05, -.44, .14), (.0, -.64, .10)), bosh=((.0, -.64, .10), (.06, -.88, -.06)),
  o0=((-.20, -.30, .06), (-.235, -.42, -.13)), o1=((-.235, -.42, -.13), (-.27, -.60, -.30)), o2=((-.27, -.60, -.30), (-.285, -.66, -.365)),
  p0=((.06, -.30, .06), (.085, -.40, -.12)), p1=((.085, -.40, -.12), (.11, -.57, -.30)), p2=((.11, -.57, -.30), (.11, -.63, -.365)),
  q0=((-.13, .28, .06), (-.125, .345, -.19)), q1=((-.125, .345, -.19), (-.155, .27, -.30)), q2=((-.155, .27, -.30), (-.16, .21, -.365)),
  r0=((.06, .32, .06), (.12, .455, -.205)), r1=((.12, .455, -.205), (.13, .43, -.30)), r2=((.13, .43, -.30), (.14, .37, -.365)),
  d0=((-.06, .38, .17), (-.06, .47, .222)), d1=((-.06, .47, .222), (-.065, .55, .270)), d2=((-.065, .55, .270), (-.08, .62, .335)), d3=((-.08, .62, .335), (-.10, .67, .415)), d4=((-.10, .67, .415), (-.12, .75, .50))),
 'ayiq': dict(
  tos=((0, .52, .10), (0, .10, .16)), kokrak=((0, .10, .16), (.02, -.34, .22)),
  boyin=((.03, -.34, .36), (.07, -.52, .60)), bosh=((.07, -.52, .62), (.08, -.95, .66)),
  o0=((-.20, -.36, .14), (-.22, -.72, .20)), o1=((-.22, -.72, .20), (-.22, -.88, .06)), o2=((-.22, -.88, .06), (-.22, -.93, -.05)),
  p0=((.18, -.26, .02), (.195, -.42, -.44)), p1=((.195, -.42, -.44), (.195, -.54, -.64)), p2=((.195, -.54, -.66), (.18, -.76, -.73)),
  q0=((-.18, .55, -.05), (-.185, .53, -.40)), q1=((-.185, .53, -.40), (-.185, .73, -.63)), q2=((-.185, .72, -.68), (-.21, .52, -.73)),
  r0=((.19, .55, -.05), (.20, .53, -.40)), r1=((.20, .53, -.40), (.22, .73, -.63)), r2=((.22, .72, -.68), (.21, .52, -.73)),
  d0=((0, .72, .02), (-.01, .84, -.10)), d1=((-.01, .84, -.10), (-.02, .95, -.20)))}[n]
if n == 'buqa':  # eski (uzilib, ilmoq bo'lib qolgan) dum o'rniga: yo'g'onlashib-ingichkalashadigan yangi dum va popuk
    cut = (V[:, 1] > .425) & (V[:, 2] > .13); keep = ~cut[F].any(1); F = F[keep]
    P = np.array([(-.06, .33, .14), (-.06, .40, .185), (-.06, .47, .222), (-.065, .55, .270), (-.08, .62, .335), (-.10, .67, .415), (-.112, .71, .465), (-.125, .765, .51), (-.135, .82, .54)]); R = np.array([.052, .047, .040, .034, .030, .029, .046, .054, .010])
    s = np.linspace(0, len(P) - 1, 90); i = np.clip(s.astype(int), 0, len(P) - 2); u = (s - i)[:, None]; g = lambda k: P[np.clip(k, 0, len(P) - 1)]; h = lambda k: R[np.clip(k, 0, len(P) - 1)][:, None]
    cr = lambda f: .5 * (2 * f(i) + (f(i + 1) - f(i - 1)) * u + (2 * f(i - 1) - 5 * f(i) + 4 * f(i + 1) - f(i + 2)) * u ** 2 + (3 * f(i) - f(i - 1) - 3 * f(i + 1) + f(i + 2)) * u ** 3)
    C, W = cr(g), np.maximum(cr(h), .004); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; A = np.cross(T, (1, 0, 0)); A /= np.linalg.norm(A, axis=1)[:, None]; B = np.cross(T, A); K = 20; a = np.arange(K) / K * 2 * np.pi
    tv = (C[:, None] + W[:, None] * (A[:, None] * np.cos(a)[None, :, None] + B[:, None] * np.sin(a)[None, :, None])).reshape(-1, 3); tf = [(r * K + k, r * K + (k + 1) % K, (r + 1) * K + (k + 1) % K, (r + 1) * K + k) for r in range(len(C) - 1) for k in range(K)] + [tuple(range(K))[::-1], tuple(range((len(C) - 1) * K, len(C) * K))]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def obj(v, f, name): me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in v], [], [tuple(int(k) for k in x) for x in f]); me.update(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
o = obj(V, F, 'm'); bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.delete_loose(); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.mesh.select_non_manifold(extend=False, use_wire=False, use_multi_face=False, use_non_contiguous=False, use_verts=False); bpy.ops.mesh.fill_holes(sides=0) if False else bpy.ops.mesh.edge_face_add() if n == 'buqa' else None; bpy.ops.object.mode_set(mode='OBJECT')
if n == 'buqa':
    y = obj(tv, tf, 't'); o.select_set(True); y.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0085; m = o.modifiers.new('l', 'LAPLACIANSMOOTH'); m.iterations = 7; m.lambda_factor = 1.; m.use_volume_preserve = True
def baked(ob): dg = bpy.context.evaluated_depsgraph_get(); return bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
hi = baked(o); hi.calc_loop_triangles(); hv = np.empty(len(hi.vertices) * 3, np.float32); hi.vertices.foreach_get('co', hv); hv = hv.reshape(-1, 3); hn = np.empty_like(hv).ravel(); hi.vertices.foreach_get('normal', hn); hn = hn.reshape(-1, 3); ht = np.empty(len(hi.loop_triangles) * 3, np.int32); hi.loop_triangles.foreach_get('vertices', ht); ht = ht.reshape(-1, 3)
o.modifiers.clear(); o.data = hi; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, TRI / len(ht)); m.use_collapse_triangulate = True; lo = baked(o); o.modifiers.clear(); o.data = lo; lo.calc_loop_triangles()
lv = np.empty(len(lo.vertices) * 3, np.float32); lo.vertices.foreach_get('co', lv); lv = lv.reshape(-1, 3); lt = np.empty(len(lo.loop_triangles) * 3, np.int32); lo.loop_triangles.foreach_get('vertices', lt); lt = lt.reshape(-1, 3)
bv = BVHTree.FromPolygons([tuple(x) for x in hv], [tuple(int(k) for k in x) for x in ht]); ln = np.zeros_like(lv)
for i, p in enumerate(lv):
    q, _, fi, _ = bv.find_nearest(Vector(p)); a, b, c = ht[fi]; w = 1 / (np.linalg.norm(hv[[a, b, c]] - np.array(q), axis=1) + 1e-4); x = (hn[[a, b, c]] * w[:, None]).sum(0); ln[i] = x / (np.linalg.norm(x) + 1e-9)
ar = bpy.data.armatures.new('a'); ao = bpy.data.objects.new('a', ar); sc.collection.objects.link(ao); bpy.ops.object.select_all(action='DESELECT'); ao.select_set(True); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for k, (a, b) in RIG.items(): e = ar.edit_bones.new(k); e.head, e.tail = a, b
bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
names = list(RIG); W = np.zeros((len(lv), len(names)), np.float32); gi = {g.index: names.index(g.name) for g in o.vertex_groups if g.name in names}
for v in lo.vertices:
    for g in v.groups: W[v.index, gi[g.group]] = g.weight
bad = W.sum(1) < 1e-4; print(n, 'yuqori', len(ht), 'past', len(lv), len(lt), 'suyak', len(names), 'og\'irliksiz', int(bad.sum()))
S = np.array([RIG[k][0] for k in names]); E = np.array([RIG[k][1] for k in names])
if bad.any():
    p = lv[bad][:, None]; ab = E - S; t = np.clip(((p - S) * ab).sum(-1) / (ab ** 2).sum(-1), 0, 1); d = np.linalg.norm(p - (S + t[..., None] * ab), axis=-1); W[bad, d.argmin(1)] = 1
W /= W.sum(1, keepdims=True); np.savez(f'{n}.rig.npz', v=lv, n=ln, f=lt, w=W, names=np.array(names), head=S, tail=E)
