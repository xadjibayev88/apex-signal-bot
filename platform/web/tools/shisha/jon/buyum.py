# buyum.py [nom,…] (pip install scikit-image meshoptimizer) — jonli shisha buyumlar: tanga, qalqon, shamlar, strelka, olmos, dasta, vilka,
# token (logotip tushadigan tanga), signal, suhbat, halqa (avatar atrofida), kalit, qulf, gildirak, yulduz, chaqmoq.
# Har biri formula bilan beriladi (masofa maydoni yoki aylantirilgan chiziq), shuning uchun yuzasi mutlaqo silliq → <nom>.rig.npz (joyla.py joylaydi).
# Buyum fazosi: x o'ngga, z tepaga, −y tomoshabinga. Modelda esa y — rang o'qi (−1 yashil … 1 binafsha). `seat` — qism modeldan buyumga qanday qaytadi: burilish 3×3, markazi, rang o'qidagi o'rni.
import sys, os, numpy as np
from ctypes import POINTER as Ptr, c_float, c_size_t as size, c_ubyte, c_uint
from meshoptimizer.simplifier import lib, simplify_with_attributes
from skimage.measure import marching_cubes
from scipy.spatial import cKDTree
lib.meshopt_simplifyWithAttributes.argtypes = [Ptr(c_uint), Ptr(c_uint), size, Ptr(c_float), size, size, Ptr(c_float), size, Ptr(c_float), size, Ptr(c_ubyte), size, c_float, c_uint, Ptr(c_float)]; lib.meshopt_simplifyWithAttributes.restype = size  # kutubxona turlarini o'zi aytmagan
HERE = os.path.dirname(os.path.abspath(__file__)); H, S = np.hypot, np.sin

def ext(a, b, r):  # ikki masofaning kesishmasi, qirrasi r radius bilan yumaloq
    a, b = a + r, b + r; return np.minimum(np.maximum(a, b), 0) + H(np.maximum(a, 0), np.maximum(b, 0)) - r
def join(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)  # yumshoq birlashma
def poly(P):  # ko'pburchakkacha masofa (ichida manfiy)
    P = np.asarray(P, float); Q = np.roll(P, -1, 0)
    def d(x, z):
        x, z = np.asarray(x, float), np.asarray(z, float); best = np.full(np.broadcast(x, z).shape, 1e9); ins = np.zeros(best.shape, bool)
        for (ax, az), (bx, bz) in zip(P, Q):
            ex, ez = bx - ax, bz - az; t = np.clip(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez + 1e-12), 0, 1)
            best = np.minimum(best, H(x - ax - t * ex, z - az - t * ez)); hit = (az > z) != (bz > z)
            if ez: ins ^= hit & (x < ax + (z - az) / ez * ex)
        return np.where(ins, -best, best)
    return d
def curve(*pts, n=14): t = np.linspace(0, 1, n, endpoint=False)[:, None]; p = [np.array(q, float) for q in pts]; return (1 - t) ** 2 * p[0] + 2 * t * (1 - t) * p[1] + t * t * p[2] if len(p) == 3 else (1 - t) ** 3 * p[0] + 3 * t * (1 - t) ** 2 * p[1] + 3 * t * t * (1 - t) * p[2] + t ** 3 * p[3]
def soft(P, r):  # burchaklari yumaloq ko'pburchak
    P = np.array(P, float); out = []
    for i, b in enumerate(P):
        a, c = P[i - 1], P[(i + 1) % len(P)]; u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); out.append(curve(b + u / lu * min(r, lu / 2), b, b + v / lv * min(r, lv / 2), n=7)); out.append([b + v / lv * min(r, lv / 2)])
    return np.concatenate(out)
dome = lambda d, w: np.sqrt(np.clip(1 - (1 - np.clip(-d / w, 0, 1)) ** 2, 0, 1))  # chetdan ichkariga ko'tarilib boradigan gumbaz

def mesh(f, lo, hi, tri, vox=.0125, bend=.7):  # maydon → uchburchaklar. Soddalashda yuzaning egilishi ham hisobga olinadi (`bend`), aks holda shishadagi yorug'lik chegarasi arra tishidek chiqadi
    ax = [np.arange(a - .06, b + .06 + vox, vox) for a, b in zip(lo, hi)]; F = f(ax[0][:, None, None], ax[1][None, :, None], ax[2][None, None, :]).astype(np.float32)
    v, t, _, _ = marching_cubes(np.array(np.broadcast_to(F, [len(a) for a in ax])), 0.0, spacing=(vox,) * 3); v = v.astype(float) + [a[0] for a in ax]; e = 2e-3
    grad = lambda p: np.stack([(f(*(p + d).T) - f(*(p - d).T)) / (2 * e) for d in np.eye(3) * e], 1)
    for _ in range(3): g = grad(v); v -= (f(*v.T) / (g * g).sum(1).clip(1e-6))[:, None] * g  # nuqta aniq yuzaga tushadi
    n = grad(v); n /= np.linalg.norm(n, axis=1, keepdims=True); c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (c * n[t].mean(1)).sum() < 0: t = t[:, ::-1]
    P, N, I, out = v.astype(np.float32), n.astype(np.float32), t.astype(np.uint32).ravel(), np.zeros(t.size, np.uint32)
    k = simplify_with_attributes(out, np.ascontiguousarray(I), P, N, np.full(3, bend, np.float32), target_index_count=tri * 3, target_error=1.0); t = out[:k].reshape(-1, 3).astype(int)
    m, w = P[t].mean(1), N[t].mean(1); a = cKDTree(v).query(m)[1]; d = np.degrees(np.arccos(np.clip((w / np.linalg.norm(w, axis=1, keepdims=True) * n[a]).sum(1), -1, 1))); print('  uchburchak o\'rtasida normal xatosi: 90%', d[np.argsort(d)[int(len(d) * .9)]].round(1), 'eng ko\'p', d.max().round(1), 'gradus')
    u, i = np.unique(t, return_inverse=True); return v[u], n[u], i.reshape(-1, 3)

def seat(hue=0., turn=0., axis='z', scale=1.):  # `turn` — rang o'qi buyumning tepasidan necha gradus og'gan: x tomonga ('x') yoki tomoshabinga ('y')
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn)); up = np.array((s, 0, c) if axis == 'x' else (0, -s, c)); side = np.array((c, 0, -s) if axis == 'x' else (1, 0, 0)); Y = -up; Z = np.cross(side, Y)
    return np.stack([side, Y, Z], 1) * scale, hue
def save(name, parts):  # parts: (nuqta, normal, uchburchak, og'irlik n×suyak, seat, markazi, [burilishi]) — suyaklar ketma-ket raqamlanadi; `seat` rangi bitta son yoki har suyakka bittadan
    V, N, F, W, seats = [], [], [], [], []; at = bad = 0; total = sum(w.shape[1] for _, _, _, w, *_ in parts)
    for p, n, t, w, (M, hue), c, *rot in parts:
        g = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); bad += int(((g * n[t].mean(1)).sum(1) < 0).sum()); w = np.round(w * 64) / 64; w[:, 0] = 1 - w[:, 1:].sum(1); hue = np.broadcast_to(hue, w.shape[1]); r = p @ np.linalg.inv(M).T; r[:, 1] += w @ hue; V.append(r); q = n @ M; N.append(q / np.linalg.norm(q, axis=1, keepdims=True)); F.append(t + at); at += len(p); full = np.zeros((len(p), total), np.float32); full[:, len(seats):len(seats) + w.shape[1]] = w; W.append(full); seats += [np.r_[((rot[0] if rot else np.eye(3)) @ M).ravel(), c, h] for h in hue]
    V, N, F, W = map(np.concatenate, (V, N, F, W)); assert np.abs(V).max() <= 1.0005, (name, np.abs(V).max(0))
    print(name, 'nuqta', len(V), 'uchburchak', len(F), 'suyak', total, 'teskari', bad, flush=True)
    np.savez_compressed(f'{HERE}/{name}.rig.npz', v=V.astype(np.float32), n=N.astype(np.float32), f=F.astype(np.int32), w=W, seat=np.array(seats, np.float32))
one = lambda p: np.ones((len(p), 1), np.float32)
def facing(p, n, t): g = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); t = t.copy(); bad = (g * n[t].mean(1)).sum(1) < 0; t[bad] = t[bad][:, ::-1]; return p, n, t
def tube(P, r, m=12, closed=False, cap=4):  # x–z tekisligidagi chiziq bo'ylab yumaloq naycha, uchlari yarim shar
    P = np.asarray(P, float); T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); rows = [(c, t, r, 0.) for c, t in zip(P, T)]
    if not closed: a = np.pi / 2 * np.arange(1, cap + 1) / (cap + .15); rows = [(P[0] - T[0] * r * np.sin(q), T[0], r * np.cos(q), -np.sin(q)) for q in a[::-1]] + rows + [(P[-1] + T[-1] * r * np.sin(q), T[-1], r * np.cos(q), np.sin(q)) for q in a]
    b = 2 * np.pi * np.arange(m) / m; V, N = [], []
    for c, t, q, k in rows: s = np.array((-t[1], t[0])); d = np.stack([np.cos(b) * s[0], np.sin(b), np.cos(b) * s[1]], 1); V.append(np.array((c[0], 0, c[1])) + d * q); N.append(d * np.sqrt(1 - k * k) + np.array((t[0], 0, t[1])) * k)
    n = len(rows); I = [((i % n) * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, (i % n) * m + (j + 1) % m) for i in range(n if closed else n - 1) for j in range(m)]; F = [q for a, b_, c, d in I for q in ((a, b_, c), (a, c, d))]
    if not closed: F += [(0, j, j + 1) for j in range(1, m - 1)] + [((n - 1) * m, (n - 1) * m + j, (n - 1) * m + j + 1) for j in range(1, m - 1)]
    return facing(np.concatenate(V), np.concatenate(N), np.array(F))
def ball(r, level=3):  # yigirma yoqlidan bo'lib yasalgan shar
    g = (1 + 5 ** .5) / 2; v = np.array([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)], float); v /= np.linalg.norm(v[0])
    t = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
    for _ in range(level):
        q = np.concatenate([v[t[:, a]] + v[t[:, b]] for a, b in ((0, 1), (1, 2), (2, 0))]); q /= np.linalg.norm(q, axis=1, keepdims=True); k = len(t); m = len(v) + np.arange(3 * k).reshape(3, k); v = np.concatenate([v, q]); t = np.concatenate([np.stack(x, 1) for x in ((t[:, 0], m[0], m[2]), (t[:, 1], m[1], m[0]), (t[:, 2], m[2], m[1]), (m[0], m[1], m[2]))]); _, a, i = np.unique(np.round(v, 6), axis=0, return_index=True, return_inverse=True); v = v[a]; t = i.ravel()[t]
    return facing(v * r, v, t)
turned = lambda deg: (lambda c, s: np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]))(np.cos(np.radians(deg)), np.sin(np.radians(deg)))  # x–z tekisligida soat yo'nalishida
BACK = np.diag((-1., -1., 1.))  # orqasiga o'girilgan
arc = lambda R, a, n: np.stack([R * np.cos(np.radians(np.linspace(-a, a, n))), R * np.sin(np.radians(np.linspace(-a, a, n)))], 1)
slab = lambda x, z, a, b, r: (lambda u, v: H(np.maximum(u, 0), np.maximum(v, 0)) + np.minimum(np.maximum(u, v), 0) - r)(np.abs(x) - a + r, np.abs(z) - b + r)  # yumaloq to'rtburchakkacha masofa
def cone(x, y, z, A, B, ra, rb): u, w = np.subtract(B, A); t = np.clip(((x - A[0]) * u + (z - A[1]) * w) / (u * u + w * w), 0, 1); return np.sqrt((x - A[0] - t * u) ** 2 + y * y + (z - A[1] - t * w) ** 2) - ra - (rb - ra) * t

LOGO = np.concatenate([curve((212, 118), (217, 104), (232, 104)), curve((280, 104), (295, 104), (300, 118)), [(304, 128)], [(426, 394)], curve((426, 394), (434, 412), (414, 412)), curve((359, 412), (343, 412), (336, 398)), [(256, 226)], [(176, 398)], curve((176, 398), (169, 412), (153, 412)), curve((98, 412), (78, 412), (86, 394))])
def tanga():
    d = poly((LOGO - (256, 262)) * (.92 / 330, -.92 / 330)); R = .985
    def f(x, y, z):
        r, h = H(x, z), np.abs(y); face = ext(r - .93, h - .085 - .05 * np.clip(1 - (r / .8) ** 2, 0, 1), .05); ring = ext(np.abs(r - R + .095) - .095, h - .17, .085)
        return join(join(face, ring, .035), ext(d(x, z), h - .185, .04), .03)
    p, n, t = mesh(f, (-1, -.2, -1), (1, .2, 1), 9600); k = np.clip(1 - d(p[:, 0], p[:, 2]) / .035, 0, 1); save('tanga', [(p, n, t, np.stack([1 - k, k], 1).astype(np.float32), seat((0, .56)), (0, 0, 0))])
def qalqon():
    c = [curve((0, 1.02), (.30, .86), (.62, .77), (.90, .74), n=26), curve((.90, .74), (.98, -.10), (.66, -.72), (0, -1.04), n=40)]; right = np.concatenate(c); left = (right * (-1, 1))[::-1]; o = poly(soft(np.concatenate([right, [(0, -1.04)], left[:-1]])[::3], .05) * .955)
    k = poly(soft(np.array([(-.46, -.02), (-.13, -.36), (.52, .32), (.35, .49), (-.13, -.02), (-.29, .15)]) * 1.06 + (0, -.02), .06))
    def f(x, y, z):
        d = o(x, z); g = dome(d + .10, .5); front = .10 + .13 * g; back = .09 + .05 * g; h = np.where(y < 0, -y - front, y - back)
        body = join(ext(d, h, .07), ext(np.abs(d + .085) - .085, np.where(y < 0, -y - .19, y - .13), .075), .04); return join(body, ext(k(x, z), np.where(y < 0, -y - front - .085, y), .05), .03)
    p, n, t = mesh(f, (-.92, -.34, -1.02), (.92, .2, 1.02), 8600); tick = np.clip((-.02 - k(p[:, 0], p[:, 2])) / .03 + 1, 0, 1) * (p[:, 1] < -.12) * (n[:, 1] < .2); save('qalqon', [(p, n, t, np.stack([1 - tick, tick], 1).astype(np.float32), seat((0, -.55), scale=1.03), (0, 0, 0))])
def shamlar():
    parts = []
    for x0, z0, h, lo, hi, hue in ((-.80, -.36, .74, .26, .24, .60), (0, -.10, .98, .27, .27, -.15), (.80, .20, 1.16, .28, .28, -.58)):
        a, b, W0, r = h / 2, .066, .235, .15
        def f(x, y, z, a=a, lo=lo, hi=hi): return join(ext((np.abs(x) ** 4.2 + np.abs(y) ** 4.2 + 1e-9) ** (1 / 4.2) - W0, np.abs(z) - a, r), H(H(x, y), z - np.clip(z, -a - lo + b, a + hi - b)) - b, .06)
        p, n, t = mesh(f, (-.25, -.25, -a - lo), (.25, .25, a + hi), 2300); z = p[:, 2]; ramp = lambda u, v: np.clip((z - u) / (v - u), 0, 1); mid, up, dn = ramp(-a + r, a - r), ramp(a + .02, a + hi - b), 1 - ramp(-a - lo + b, -a - .02)
        parts.append((p, n, t, np.stack([dn, (1 - mid) * (1 - dn), mid * (1 - up), up], 1).astype(np.float32), seat(hue, 78, 'y'), (x0, 0, z0)))
    save('shamlar', parts)
def strelka():
    d0 = poly(soft(np.array([(-1.15, -.52), (-.42, .16), (-.02, -.2), (.60, .40), (.34, .66), (1.16, .82), (1.0, .02), (.78, .22), (-.02, -.58), (-.42, -.22), (-.90, -.78)]) * .84 + (0, -.02), .09)); d = lambda x, z: d0(x, z) - .035
    p, n, t = mesh(lambda x, y, z: (lambda e: ext(e, np.abs(y) - .10 - .10 * dome(e, .16), .085))(d(x, z)), (-1.02, -.24, -.72), (1.02, .24, .72), 6400); save('strelka', [(p, n, t, one(p), seat(0, 50, 'x', 1.18), (0, 0, 0))])
def dasta():
    f = lambda x, y, z: (lambda r: ext(r - .92, np.abs(z) - .125 - .02 * np.clip(1 - (r / .7) ** 2, 0, 1), .10))(H(x, y)); p, n, t = mesh(f, (-.94, -.94, -.16), (.94, .94, .16), 2000); a, b = np.radians((-68, 24)); lean = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]]) @ np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]) * .74
    save('dasta', [(p, n, t, one(p), seat(q), c) for q, c in ((.78, (-.10, 0, -.56)), (.30, (.03, 0, -.24)), (-.22, (-.09, 0, .08)), (-.74, (-.02, 0, .40)))] + [(p, n, t, one(p), seat(.1), (.80, -.62, -.12), lean)])
def vilka():
    B = lambda x, y, z, a, b, c, r: (lambda u, v, w: np.sqrt(np.maximum(u, 0) ** 2 + np.maximum(v, 0) ** 2 + np.maximum(w, 0) ** 2) + np.minimum(np.maximum(u, np.maximum(v, w)), 0) - r)(np.abs(x) - a + r, np.abs(y) - b + r, np.abs(z) - c + r)
    p, n, t = mesh(lambda x, y, z: join(join(B(x, y, z + .08, .46, .30, .42, .2), H(H(x, y), z - np.clip(z, -.93, -.5)) - .10, .08), B(np.abs(x) - .235, y, z - .52, .085, .085, .36, .07), .05), (-.5, -.34, -1.04), (.5, .34, .9), 6000); save('vilka', [(p, n, t, one(p), seat(scale=1.04), (0, 0, 0))])
def olmos():  # qirralari tekis, faqat chetlari yumaloqlangan sakkiz qirrali olmos
    a = 2 * np.pi * np.arange(8) / 8; r0, z0, r1, z1, zb = .54, .60, .98, .22, -.86; c = np.cos(np.pi / 8); planes = [((0, 0, 1), z0)]
    for k in range(8):
        A, B, T = (r1 * np.cos(a[k]), r1 * np.sin(a[k]), z1), (r1 * np.cos(a[k - 1]), r1 * np.sin(a[k - 1]), z1), (r0 * np.cos(a[k] - np.pi / 8), r0 * np.sin(a[k] - np.pi / 8), z0)
        for q in ((A, B, T), (A, B, (0, 0, zb)), (A, T, (r0 * np.cos(a[k] + np.pi / 8), r0 * np.sin(a[k] + np.pi / 8), z0))):
            q = np.array(q); n = np.cross(q[1] - q[0], q[2] - q[0]); n /= np.linalg.norm(n); n = n if n @ q[0] > 0 else -n; planes.append((n, n @ q[0]))
    def f(x, y, z, k=.007): v = np.stack(np.broadcast_arrays(*[(n[0] * x + n[1] * y + n[2] * z - d) / k for n, d in planes])); m = v.max(0); return k * (m + np.log(np.exp(v - m).sum(0)))
    p, n, t = mesh(f, (-1, -1, -.9), (1, 1, .64), 3600, .016); save('olmos', [(p, n, t, one(p), seat(), (0, 0, 0))])
def token():
    p, n, t = mesh(lambda x, y, z: (lambda r, h: join(ext(r - .93, h - .10 - .045 * np.clip(1 - (r / .8) ** 2, 0, 1), .05), ext(np.abs(r - .89) - .095, h - .17, .085), .035))(H(x, z), np.abs(y)), (-1, -.2, -1), (1, .2, 1), 3600); save('token', [(p, n, t, one(p), seat(), (0, 0, 0))])
def signal():  # nuqta va undan tarqaladigan to'lqinlar
    o = (0, 0, 0); a, b = tube(arc(.57, 50, 22), .088), tube(arc(.905, 45, 30), .092); dot = ball(.27); one_ = lambda q: one(q[0])
    save('signal', [(*dot, one_(dot), seat(-.55), o)] + [(*q, one_(q), seat(h), o, r) for q, h in ((a, -.05), (b, .22)) for r in (np.eye(3), BACK)])
def suhbat():
    f = lambda x, y, z: join((lambda d: ext(d, np.abs(y) - .13 - .13 * dome(d, .42), .11))(slab(x, z, .63, .46, .38)), cone(x, y, z, (-.26, -.26), (-.55, -.72), .17, .045), .12)
    p, n, t = mesh(f, (-.65, -.28, -.78), (.65, .28, .48), 2300); d = ball(.088, 2); c = np.array((-.15, -.12, -.02))
    save('suhbat', [(p, n, t, one(p), seat(.38, scale=1.32), (.41, .36, .44), BACK * .72), (p, n, t, one(p), seat(.05), c)] + [(*d, one(d[0]), seat(.88), c + (x, -.275, .015)) for x in (-.28, 0, .28)])
def halqa():
    ring = lambda R, r, n, m: tube(np.stack([R * np.cos(2 * np.pi * np.arange(n) / n), R * np.sin(2 * np.pi * np.arange(n) / n)], 1), r, m, True); o = (0, 0, 0); A, B, a, b = ring(.93, .043, 108, 10), ring(.80, .034, 96, 9), ball(.115), ball(.08, 2)
    save('halqa', [(*A, one(A[0]), seat(), o), (*B, one(B[0]), seat(), o), (*a, one(a[0]), seat(-.7), o), (*b, one(b[0]), seat(.7), o)])
def kalit():
    box = lambda x, y, z, cx, cz, a, b, c, r: (lambda d, e: ext(d, e, r))(slab(x - cx, z - cz, a, c, r), np.abs(y) - b)
    f = lambda x, y, z: join(join(join(H(H(x + .60, z) - .275, y * .9) - .118, cone(x, y, z, (-.30, 0), (.93, 0), .088, .088), .07), cone(x, y, z, (-.25, 0), (-.20, 0), .135, .135), .04), np.minimum(box(x, y, z, .83, -.15, .062, .07, .17, .04), box(x, y, z, .60, -.12, .062, .07, .14, .04)), .035)
    p, n, t = mesh(f, (-1, -.15, -.42), (1.03, .15, .42), 5200); p = p / 1.03; save('kalit', [(p, n, t, one(p), seat(0, -52, 'x'), (0, 0, 0), turned(43) * 1.2)])
def qulf():
    hole = lambda x, z: np.minimum(H(x, z + .33) - .125, slab(x, z + .50, .052, .17, .05)); up = lambda d: .17 + .10 * dome(d, .4)
    def f(x, y, z): d = slab(x, z + .42, .64, .46, .24); g = np.where(y < 0, -y - up(d), y - up(d)); return join(ext(d, g, .09), ext(hole(x, z), np.where(y < 0, -y - up(d) - .075, y), .045), .03)
    p, n, t = mesh(f, (-.66, -.36, -.9), (.66, .28, .06), 5200); k = np.clip((-.02 - hole(p[:, 0], p[:, 2])) / .03 + 1, 0, 1) * (p[:, 1] < -.2) * (n[:, 1] < .2)
    c = np.radians(np.linspace(180, 0, 24)); s = np.concatenate([np.stack([np.full(8, -.37), np.linspace(-.12, .38, 8, endpoint=False)], 1), np.stack([.37 * np.cos(c), .38 + .37 * np.sin(c)], 1), np.stack([np.full(8, .37), np.linspace(.38, -.12, 9)[1:]], 1)]); L = np.array((-.37, 0, .13)); q, m, u = tube(s - L[[0, 2]], .105)
    save('qulf', [(p + (0, 0, .42), n, t, np.stack([1 - k, k], 1).astype(np.float32), seat((.35, -.5)), (0, 0, -.42)), (q, m, u, one(q), seat(-.15), L)])
def gildirak():
    parts = []; M, k = .118, 52; D = M * 17 / 2; at = np.array(((-.30, -.33), (-.30 + D * np.cos(np.radians(k)), -.33 + D * np.sin(np.radians(k)))))
    for N, hue, c, tri in ((10, .12, at[0], 4300), (7, -.12, at[1], 3300)):
        R = N * M / 2
        def d(x, z):
            r, a = H(x, z), np.arctan2(z, x) * N; e = np.tanh(2.3 * np.cos(a)); q = R + .088 * e; s = .088 * (1 - e * e) * 2.3 * np.sin(a) * N / np.maximum(r, .1); return (r - q) / np.sqrt(1 + s * s)
        p, n, t = mesh(lambda x, y, z: (lambda r, h: join(ext(np.maximum(d(x, z), .16 - r), h - .13, .06), ext(np.abs(r - .235) - .06, h - .185, .055), .03))(H(x, z), np.abs(y)), (-R - .1, -.2, -R - .1), (R + .1, .2, R + .1), tri); parts.append((p, n, t, one(p), seat(hue), (c[0], 0, c[1])))
    save('gildirak', parts)
def yulduz():
    a = np.radians(90 + 36 * np.arange(10)); r = np.where(np.arange(10) % 2, .50, 1.0); o = poly(soft(np.stack([r * np.cos(a), r * np.sin(a) - .06], 1), .17) * .98); p, n, t = mesh(lambda x, y, z: (lambda d: ext(d, np.abs(y) - .10 - .20 * dome(d, .46), .09))(o(x, z)), (-.98, -.32, -.9), (.98, .32, .96), 4600); save('yulduz', [(p, n, t, one(p), seat(), (0, 0, 0))])
def chaqmoq():
    o = poly(soft(np.array([(.30, 1.0), (-.62, -.14), (-.10, -.14), (-.30, -1.0), (.62, .20), (.10, .20)]) * .96, .10)); p, n, t = mesh(lambda x, y, z: (lambda d: ext(d - .03, np.abs(y) - .11 - .12 * dome(d, .24), .085))(o(x, z)), (-.66, -.28, -1), (.66, .28, 1), 3600); save('chaqmoq', [(p, n, t, one(p), seat(), (0, 0, 0))])
ALL = dict(tanga=tanga, qalqon=qalqon, shamlar=shamlar, strelka=strelka, olmos=olmos, dasta=dasta, vilka=vilka, token=token, signal=signal, suhbat=suhbat, halqa=halqa, kalit=kalit, qulf=qulf, gildirak=gildirak, yulduz=yulduz, chaqmoq=chaqmoq)
for n in (sys.argv[1].split(',') if len(sys.argv) > 1 else ALL): ALL[n]()
