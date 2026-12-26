# yig.py: shisha tosh kadri = nur va qirralar (r-*) + yupqa parda (niqob ichida); rangli holatlar ham shu yerda bo'yaladi
import numpy as np
from PIL import Image
import cv2
def rd(p): a = cv2.imread(p, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535; return a[..., [2, 1, 0, 3]]
def hx(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
FILM = {  # yuqori-chap → past-o'ng rang, shaffoflik
  'kun': dict(yo=('#FFFFFF', '#C4D8FF', .22, .36), ok=('#5FE3B4', '#0E9E74', .80, .92), bad=('#FF8FA9', '#D62F5E', .80, .92)),
  'tun': dict(yo=('#DDF3FF', '#7F7BFF', .16, .28), ok=('#4FE0AE', '#0B8E69', .78, .90), bad=('#FF7F9E', '#C2264F', .78, .90))}
def film(mask, k, day):
    a, b, t0, t1 = FILM[day][k]; h, w = mask.shape; v, u = np.mgrid[0:h, 0:w]; q = np.clip((u / w * .35 + v / h * .65 - .12) / .76, 0, 1)[..., None]
    return hx(a) * (1 - q) + hx(b) * q, (t0 + (t1 - t0) * q[..., 0]) * mask
def enc(c): c = np.clip(c, 0, None); return np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-8), 1 / 2.4) - .055)
def comp(day, ang, bk, px, k='yo', d='.'):
    r = np.load(f'{d}/r-{day}-{ang:g}-{bk}-{px}.npy').astype(np.float32); m = np.load(f'{d}/m-{ang:g}-{px}.npy').astype(np.float32)[..., 3]; c, a = film(m, k, day)
    # shaffoflik namunalardan yig'ilgani uchun donador: tozalangan rangga qarab (guided filter) silliqlanadi, qirralar o'z holida
    A0 = np.clip(r[..., 3], 0, 1); pr = np.clip(r[..., :3], 0, 1); A0 = cv2.medianBlur(A0, 3); q = px / 132
    def gf(I, p, R, e): B = lambda x: cv2.blur(x, (R, R)); mI, mp = B(I), B(p); cov = B(I * p) - mI * mp; v_ = B(I * I) - mI * mI; k_ = cov / (v_ + e); return B(k_) * I + B(mp - k_ * mI)
    G = pr @ np.array([.3, .5, .2], np.float32); ra = gf(G, A0, 9, 2e-4); ed = np.clip(np.abs(cv2.GaussianBlur(A0, (0, 0), 1.0) - cv2.GaussianBlur(A0, (0, 0), 2.6)) * 10 - .5, 0, 1); ra = np.clip(ra * (1 - ed) + A0 * ed, 0, 1)[..., None]
    P = np.clip(r[..., :3], 0, 1.6); P = np.minimum(P, 1.0); pc = enc(P / np.maximum(np.maximum(ra, P.max(-1, keepdims=True)), 1e-4)); ra = np.maximum(ra, P.max(-1, keepdims=True))
    if k != 'yo': lum = pc.mean(-1, keepdims=True); pc = np.clip(pc * .30 + (c * .6 + .4) * lum * .95, 0, 1); ra = ra * (.35 + .65 * lum)
    oa = ra + a[..., None] * (1 - ra); oc = (pc * ra + c * a[..., None] * (1 - ra)) / np.maximum(oa, 1e-4)
    return (np.clip(np.concatenate([oc, oa], -1), 0, 1) * 255 + .5).astype(np.uint8)
if __name__ == '__main__':
    import sys
    F = Image.open('/home/user/apex-platform/platform/web/public/ui/fon-kun.webp').convert('RGB'); G = Image.open('/home/user/apex-platform/platform/web/public/ui/fon-tun.webp').convert('RGB')
    day = sys.argv[1]; bg = F if day == 'kun' else G; W = 275 * 5 + 20; s = bg.resize((W, int(W * bg.height / bg.width))).crop((0, 300, W, 300 + 280))
    for i, (ang, bk, k) in enumerate(((0, 0, 'yo'), (0, 1, 'yo'), (45, 1, 'yo'), (45, 1, 'ok'), (45, 1, 'bad'))):
        im = Image.fromarray(comp(day, ang, bk, 132, k, 'sin')); s.paste(im, (i * 275, 5), im)
    s.save(f'sin-{day}.png')
