# Kadrlarni ixcham varaqqa yig'adi: yiqilish (31 kadr, 132 px/birlik) va tik/rangli holatlar (198 px/birlik)
import json, os, sys, numpy as np
from PIL import Image
from yig import comp
O = '/home/user/apex-platform/platform/web/public/ui/pin/'; os.makedirs(O, exist_ok=True)
def pack(ims, W):
    x = y = rh = 0; R = []; order = sorted(range(len(ims)), key=lambda i: -ims[i][0].height)
    pos = {}
    for i in order:
        im = ims[i][0]
        if x + im.width + 2 > W: x = 0; y += rh + 2; rh = 0
        pos[i] = (x, y); x += im.width + 2; rh = max(rh, im.height)
    s = Image.new('RGBA', (W, y + rh)); 
    for i, (im, bx) in enumerate(ims): s.paste(im, pos[i]); R.append([*pos[i], im.width, im.height, *bx])
    return s, R
def crop(a):
    im = Image.fromarray(a); al = im.getchannel('A').point(lambda v: 255 if v > 5 else 0); b = al.getbbox(); b = (max(0, b[0] - 1), max(0, b[1] - 1), min(im.width, b[2] + 1), min(im.height, b[3] + 1)); return im.crop(b), b[:2]
def same(sets):  # ikki rejimda ham bir xil qirqim: koordinatalar bitta bo'lsin
    out = []
    for fr in zip(*sets):
        bs = []
        for a in fr: al = Image.fromarray(a).getchannel('A').point(lambda v: 255 if v > 5 else 0); bs.append(al.getbbox())
        b = (min(q[0] for q in bs), min(q[1] for q in bs), max(q[2] for q in bs), max(q[3] for q in bs)); out.append([(Image.fromarray(a).crop(b), b[:2]) for a in fr])
    return list(zip(*out))
D = ('kun', 'tun'); meta = {}; ANG = [*range(0, 41, 5), *[42.5 + 2.5 * i for i in range(16)], 85, 90]
fall = same([[comp(d, a, 1, 112, 'yo', 'out') for a in ANG] for d in D])
tik = same([[comp(d, 0, 0, 198, 'yo', 'out'), comp(d, 0, 1, 198, 'yo', 'out')] + [comp(d, a, 2, 198, k, 'out') for k in ('ok', 'bad') for a in (78, 90)] for d in D])
for i, d in enumerate(D):
    for n, st, W, q in (('yiqil', fall, 1100, 58), ('tosh', tik, 940, 70)):
        s, R = pack(list(st[i]), W); meta[n] = R; s.save(O + f'{n}-{d}.webp', quality=q, method=6, alpha_quality=80 if n == 'tosh' else 62); print(n, d, s.size, os.path.getsize(O + f'{n}-{d}.webp'))
json.dump(meta, open('meta.json', 'w')); print(json.dumps(meta['tosh']))
