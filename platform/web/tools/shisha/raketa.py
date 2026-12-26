# Raketa: tana (aylanma), uch qanot, darcha, soplo va uch tomchi olov → bitta silliq shisha jism
import bpy, math, numpy as np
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
lathe([(.20, -.76), (.215, -.70), (.20, -.60)])                                             # soplo
for k in range(3):                                                                          # qanotlar
    a = 2 * math.pi * k / 3 + math.pi / 2 + math.pi; ca, sa = math.cos(a), math.sin(a); O = [(.24, -.08), (.44, -.24), (.60, -.52), (.62, -.86), (.50, -.74), (.36, -.62), (.22, -.58)]
    n = len(O); Q = []; 
    for s in (-.045, .045):
        for x, zz in O: Q.append((x * ca - s * sa, x * sa + s * ca, zz))
    add(Q, [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])
bpy.ops.mesh.primitive_torus_add(major_radius=.155, minor_radius=.042, location=(0, -.352, .30), rotation=(math.radians(84), 0, 0), major_segments=64, minor_segments=20)
for rr, zz, q in ((.150, -.98, 1.25), (.105, -1.26, 1.2), (.062, -1.47, 1.1)): bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=rr, location=(0, 0, zz)); bpy.context.object.scale = (1, 1, q)
bpy.ops.object.select_all(action='SELECT'); o = [x for x in sc.objects if x.type == 'MESH'][0]; bpy.context.view_layer.objects.active = o; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join()
m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0095; m = o.modifiers.new('s', 'LAPLACIANSMOOTH'); m.iterations = 4; m.lambda_factor = 1.0; m.use_volume_preserve = True; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .5
me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); me.calc_loop_triangles(); F = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F); np.savez('out/raketa4.npz', v=V.reshape(-1, 3), f=F.reshape(-1, 3)); print('raketa4', len(V) // 3, len(F) // 3)
