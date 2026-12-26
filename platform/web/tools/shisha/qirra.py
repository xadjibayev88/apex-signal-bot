# Tiniq shisha qirrasi (9 bo'lakli rasm): dumaloq faska, qizil-ko'k sinish, yorug' chiziq, pastda to'plangan nur.
# python3 -I qirra.py <kun|tun> <chiqish.webp>
import numpy as np, sys
from PIL import Image
mode, out = sys.argv[1], sys.argv[2]; day = mode == 'kun'
R, D, SS = 28.0, 3, 3; n = int((2 * R + 2) * D * SS); px = 1 / (D * SS)
yy, xx = np.mgrid[0:n, 0:n]; x = (xx + .5) * px - (R + 1); y = (R + 1) - (yy + .5) * px   # y tepaga
qx, qy = np.maximum(np.abs(x) - 1, 0), np.maximum(np.abs(y) - 1, 0); q = np.hypot(qx, qy) + 1e-6
ox, oy = np.sign(x) * qx / q, np.sign(y) * qy / q; d = R - q                                # d: chetdan ichkariga (px)
cov = np.clip(d * D * SS / SS + .5, 0, 1)
S = lambda a, b, t: (lambda k: k * k * (3 - 2 * k))(np.clip((t - a) / (b - a), 0, 1))
B, Hh, P = 12.0, 9.0, 2.7
t = np.clip(d / B, 0.0008, 1); sl = Hh / B * (1 - t) ** (P - 1) * np.maximum(1 - (1 - t) ** P, 1e-5) ** (1 / P - 1); nz = 1 / np.sqrt(1 + sl * sl); tilt = np.sqrt(1 - nz * nz)
L1 = np.array([-.56, .83]); l1 = np.clip(ox * L1[0] + oy * L1[1], 0, 1); l2 = np.clip(-(ox * L1[0] + oy * L1[1]), 0, 1); side = 1 - np.abs(ox * L1[0] + oy * L1[1])
C, Al = np.zeros((n, n, 3)), np.zeros((n, n))
def over(col, a):  # ustiga qo'yish (oldindan ko'paytirilgan)
    global C, Al
    a = np.clip(a, 0, 1); col = np.asarray(col, float) / 255; C = C * (1 - a)[..., None] + col * a[..., None]; Al = Al * (1 - a) + a
W, CY, VI, IN = (255, 255, 255), (150, 244, 255), (196, 170, 255), (58, 62, 176)
g = lambda c, w: np.exp(-((d - c) / w) ** 2)
if day:
    over(W, .10 + .10 * S(-R, R, y)); over(IN, .11 * S(9, 0, d) * (.35 + .65 * side) + .10 * g(5.2, 2.6) * l1)
    over((120, 214, 255), .30 * g(3.4, 2.6) * np.clip(.3 - ox, 0, 1)); over((176, 142, 255), .30 * g(3.6, 2.6) * np.clip(.3 + ox, 0, 1))
    over(W, .78 * S(13, 1, d) * l2 ** 1.5 * .9); over(W, .74 * g(4.6, 1.7) * l1 ** 2.2)
    over(IN, .30 * g(.35, .55) * (.45 + .55 * side)); over(W, g(1.25, .62) * (.42 + .58 * l1 ** .8 + .5 * l2 ** 1.6))
    over((110, 120, 255), .32 * g(2.6, .7) * (l2 ** 1.4 + .35 * side))
else:
    over(W, .035 + .055 * S(-R, R, y)); over((6, 6, 34), .24 * S(9, 0, d) * (.3 + .7 * side) + .16 * g(5.4, 2.6) * l1)
    over((92, 214, 255), .30 * g(3.6, 2.6) * np.clip(.25 - ox, 0, 1)); over((160, 124, 255), .32 * g(3.6, 2.6) * np.clip(.25 + ox, 0, 1))
    over((190, 232, 255), .46 * S(13, 1, d) * l2 ** 1.6); over(W, .52 * g(4.6, 1.6) * l1 ** 2.4)
    over((8, 8, 40), .34 * g(.3, .5) * (.4 + .6 * side)); over(W, g(1.2, .58) * (.30 + .66 * l1 ** .8 + .56 * l2 ** 1.6)); over((150, 226, 255), .30 * g(2.5, .7) * (l2 ** 1.4 + .3 * side))
C *= cov[..., None]; Al = Al * cov
m = n // SS; C = C.reshape(m, SS, m, SS, 3).mean((1, 3)); Al = Al.reshape(m, SS, m, SS).mean((1, 3))
rgb = np.where(Al[..., None] > 1e-4, C / np.maximum(Al, 1e-4)[..., None], 1); im = np.dstack([np.clip(rgb, 0, 1), np.clip(Al, 0, 1)])
Image.fromarray((im * 255 + .5).astype('uint8'), 'RGBA').save(out, quality=94, alpha_quality=100, method=6, exact=True); print(out, m)
