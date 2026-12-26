# Hunyuan shakllarini tozalash: uzilgan qismni ulash, silliqlash, yengillashtirish → .ply
import bpy, sys, math, numpy as np
from mathutils import Vector
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
for f, target in ((sys.argv[1], 90000),):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath='out/%s.glb' % f); o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
    bpy.context.view_layer.objects.active = o; o.select_set(True); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world.identity(); me = o.data; n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
    if f == 'buqa':
        E = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); _, p = connected_components(coo_matrix((np.ones(len(E), np.int8), (E[:, 0], E[:, 1])), (n, n)), directed=False); k = np.argsort(-np.bincount(p)); B, T = V[p == k[0]], V[p == k[1]]
        dd, ii = cKDTree(B).query(T); j = dd.argmin(); a, b = B[ii[j]].astype(float), T[j].astype(float); print('uzilish', a.round(3), b.round(3), round(float(dd[j]), 3))
        cl = T[np.linalg.norm(T - b, axis=1) < .05]; e = cl.mean(0); d = (e - a) / np.linalg.norm(e - a); s = Vector(a - d * .04); t = Vector(e + d * .02); rad = .021
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=rad, depth=(t - s).length, location=(s + t) / 2, rotation=(t - s).to_track_quat('Z', 'Y').to_euler()); y = bpy.context.object; o.select_set(True); y.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
        m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0062
    m = o.modifiers.new('l', 'LAPLACIANSMOOTH'); m.iterations = 5; m.lambda_factor = 1.0; m.use_volume_preserve = True
    dg = bpy.context.evaluated_depsgraph_get(); cnt = len(o.evaluated_get(dg).data.polygons)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / max(1, cnt * (2 if f == 'buqa' else 1)))
    dg.update(); me2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); V2 = np.empty(len(me2.vertices) * 3, np.float32); me2.vertices.foreach_get('co', V2); V2 = V2.reshape(-1, 3); me2.calc_loop_triangles(); F2 = np.empty(len(me2.loop_triangles) * 3, np.int32); me2.loop_triangles.foreach_get('vertices', F2); F2 = F2.reshape(-1, 3); np.savez('out/%s.npz' % f, v=V2, f=F2); print(f, len(V2), len(F2), V2.min(0).round(2), V2.max(0).round(2))
