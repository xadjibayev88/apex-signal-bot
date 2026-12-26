# Domino tovushlari (egasi 2026-12-27: «dominoga urilgandagi tovushlar eshitilmayapti»). Hech qayerdan olinmagan: qalin shisha toshning
# jiringlashi modal usulda hisoblanadi (zarba shovqini + so'nuvchi ohanglar). Telefon karnayi past ovozni bermaydi, kuch 1–5 kHz da.
# Ishlatish: python3 tools/shisha/domino_ovoz.py public/sfx/ui
import sys, wave
import numpy as np
SR = 22050
rng = np.random.default_rng(7)

def modes(ms, parts, click=(0.9, 1.6), body=None, lag=0.0):
    n = int(SR * ms / 1000); t = np.arange(n) / SR; y = np.zeros(n)
    for f, a, d in parts: y += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 1.2)) * np.exp(-t / (d / 1000))
    a, d = click; nz = rng.normal(size=n); nz = np.diff(nz, prepend=0)  # yuqori chastotali shiq
    y += a * nz * np.exp(-t / (d / 1000))
    if body: f, a, d = body; y += a * np.sin(2 * np.pi * f * t * (1 - 0.12 * t / t[-1])) * np.exp(-t / (d / 1000))
    y *= np.minimum(1, t / 0.0004)
    y *= np.minimum(1, (t[-1] - t) / 0.02)
    y = np.tanh(y / np.max(np.abs(y)) * 2.4)
    return y / np.max(np.abs(y)) * 0.92

def save(path, y):
    with wave.open(path, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes())

out = sys.argv[1]
# tosh toshga: qalin shisha
save(f'{out}/domino.wav', modes(170, [(1240, 1.0, 34), (2130, .72, 30), (3280, .5, 22), (4710, .34, 14), (6900, .2, 8)], body=(560, .8, 26)))
# xrom shar birinchi toshga: og'irroq, jarangi uzunroq
save(f'{out}/zarba.wav', modes(320, [(930, 1.0, 62), (1710, .7, 70), (2590, .55, 84), (4020, .3, 52), (6350, .18, 26)], click=(1.1, 2.2), body=(330, 1.1, 46)))
# oxirgi tosh yo'lakka yotadi
save(f'{out}/yotdi.wav', modes(260, [(700, 1.0, 44), (1180, .6, 40), (1930, .42, 30), (3100, .24, 18)], click=(1.0, 3.0), body=(260, 1.3, 58)))
