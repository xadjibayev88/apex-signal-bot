"""Signal rasmi (1080×1350 PNG): sham grafik, kirish / TP / SL zonalari va natija. Telegram kanali va bot uchun.

SVG matni shu yerda yig'iladi, rasmga resvg (Rust) aylantiradi. Har qanday xatoda None qaytadi: signal rasmsiz, matn bilan ketadi.
O'chirish: SIGNAL_CARDS=0."""
from __future__ import annotations

import logging
import os
import re
from datetime import datetime, timezone
from html import escape
from pathlib import Path

log = logging.getLogger("apex.sigcard")
HERE = Path(__file__).resolve().parent
W, H = 1080, 1350
X0, X1, Y0, Y1 = 76, 812, 268, 872                 # grafik maydoni
UP, DOWN, INK, MUTED = "#16D6B0", "#FF6B86", "#F4F5FC", "#98A1BA"
TXT = {
    "uz": {"entry": "Kirish", "stop": "Stop", "rr": "Xavf : foyda", "auto": "15M avto", "own": "Muallif signali", "exit": "Chiqish", "time": "Davomiyligi",
           "tp": "TP{0} olindi", "all": "Barcha targetlar olindi", "sl": "Stop urildi", "be": "TP{0} dan keyin zararsiz yopildi", "end": "Bozor narxida yopildi",
           "h": "{0} soat {1} daq", "m": "{0} daqiqa", "risk": "Moliyaviy maslahat emas. Futures savdosi xavfli."},
    "ru": {"entry": "Вход", "stop": "Стоп", "rr": "Риск : прибыль", "auto": "15M авто", "own": "Сигнал автора", "exit": "Выход", "time": "Длительность",
           "tp": "TP{0} взят", "all": "Все цели взяты", "sl": "Сработал стоп", "be": "После TP{0} закрыт без убытка", "end": "Закрыт по рынку",
           "h": "{0} ч {1} мин", "m": "{0} мин", "risk": "Не финансовый совет. Фьючерсы — высокий риск."},
    "en": {"entry": "Entry", "stop": "Stop", "rr": "Risk : reward", "auto": "15M auto", "own": "Author's signal", "exit": "Exit", "time": "Duration",
           "tp": "TP{0} hit", "all": "All targets hit", "sl": "Stopped out", "be": "Closed at break-even after TP{0}", "end": "Closed at market",
           "h": "{0} h {1} min", "m": "{0} min", "risk": "Not financial advice. Futures are high risk."},
}


def px(v: float) -> str:
    if v >= 1000:
        return f"{v:,.2f}".replace(",", " ")
    return f"{v:.6g}" if v >= 1 else f"{v:.4g}" if v >= 0.0001 else f"{v:.10f}".rstrip("0")


def _aware(d: datetime) -> datetime:
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _t(x, y, s, size, color=INK, weight=700, anchor="start", extra="") -> str:
    return f'<text x="{x:.1f}" y="{y:.1f}" font-family="Onest" font-size="{size}" font-weight="{weight}" fill="{color}" text-anchor="{anchor}" {extra}>{s}</text>'


def _icon(base: str, x: int, y: int, d: int) -> str:
    f = HERE / "static" / "coins" / (re.sub(r"^1000+(?=[a-z])", "", base.lower()) + ".svg")
    ring = f'<circle cx="{x + d / 2}" cy="{y + d / 2}" r="{d / 2 + 3}" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="3"/>'
    if re.fullmatch(r"[a-z0-9]+\.svg", f.name) and f.exists():
        raw = f.read_text(encoding="utf-8")
        m = re.search(r"<svg\b[^>]*?viewBox=\"([^\"]+)\"[^>]*>(.*)</svg>", raw, re.S)
        if m:
            return (f'<g clip-path="url(#ic)"><svg x="{x}" y="{y}" width="{d}" height="{d}" viewBox="{m.group(1)}" fill="none">{m.group(2)}</svg></g>' + ring)
    return f'<circle cx="{x + d / 2}" cy="{y + d / 2}" r="{d / 2}" fill="#1B2340"/>' + _t(x + d / 2, y + d * 0.62, escape(base[:3]), 34, anchor="middle", weight=800) + ring


def _spread(items: list[list], gap: float, lo: float, hi: float) -> None:
    """Narx yorliqlari ustma-ust tushmasin: [y, …] ro'yxati tartib bilan suriladi."""
    items.sort(key=lambda a: a[0])
    for _ in range(40):
        moved = False
        for a, b in zip(items, items[1:]):
            d = gap - (b[0] - a[0])
            if d > 0.5:
                a[0] -= d / 2
                b[0] += d / 2
                moved = True
        for it in items:
            it[0] = min(hi, max(lo, it[0]))
        if not moved:
            break


def window(rows: list, created_ms: int, closed_ms: int | None, step_ms: int) -> list:
    """Ochiq signal — oxirgi 58 sham; yopilgan — kirishdan 14 sham oldin … yopilishdan 4 sham keyin (ko'pi bilan 110)."""
    if closed_ms is None:
        return rows[-58:]
    a = [r for r in rows if created_ms - 14 * step_ms <= r[0] <= closed_ms + 4 * step_ms]
    return a[-110:] if len(a) >= 8 else rows[-58:]


def svg(sig, rows: list, lang: str = "uz", closed: bool = False, auto: bool = True) -> str:
    L = TXT.get(lang, TXT["en"])
    long = sig.side == "LONG"
    base = sig.symbol.removesuffix("USDT")
    side = UP if long else DOWN
    tps = [float(x) for x in sig.targets]
    entry, stop = float(sig.entry), float(sig.stop)
    step_ms = int(rows[1][0] - rows[0][0]) if len(rows) > 1 else 900_000
    c_ms = int(_aware(sig.created).timestamp() * 1000)
    e_ms = int(_aware(sig.closed).timestamp() * 1000) if closed and sig.closed else None
    k = [[int(r[0]), *(float(v) for v in r[1:6])] for r in window(rows, c_ms, e_ms, step_ms)]
    pad = 3 if closed else 13                                    # ochiq signalda o'ngda «kelajak» uchun joy
    vals = [entry, stop, *tps, *(r[2] for r in k), *(r[3] for r in k)]
    lo, hi = min(vals), max(vals)
    m = (hi - lo) * 0.05 or hi * 0.01
    lo, hi = lo - m, hi + m
    y = lambda v: Y0 + (hi - v) / (hi - lo) * (Y1 - Y0)          # noqa: E731
    dx = (X1 - X0) / (len(k) + pad)
    x = lambda t: X0 + ((t - k[0][0]) / step_ms + 0.5) * dx      # noqa: E731
    xs = min(max(x(c_ms // step_ms * step_ms), X0), X1 - dx * 4)
    xe = min(x(e_ms // step_ms * step_ms), X1) if e_ms else X1
    n = int(m2.group(1)) if (m2 := re.match(r"tp(\d+)", sig.status or "")) else 0
    out = [f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs><filter id="b" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="95"/></filter><filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter>
<clipPath id="ic"><circle cx="118" cy="122" r="54"/></clipPath><clipPath id="pl"><rect x="{X0 - 8}" y="{Y0 - 14}" width="{X1 - X0 + 8}" height="{Y1 - Y0 + 28}"/></clipPath>
<linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="{UP}" stop-opacity=".34"/><stop offset="1" stop-color="{UP}" stop-opacity=".10"/></linearGradient>
<linearGradient id="g2" x1="0" x2="1"><stop offset="0" stop-color="{DOWN}" stop-opacity=".34"/><stop offset="1" stop-color="{DOWN}" stop-opacity=".10"/></linearGradient>
<linearGradient id="br" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#35D9FF"/><stop offset=".55" stop-color="#4F6BFF"/><stop offset="1" stop-color="#7557F6"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="#070A14"/><g filter="url(#b)"><ellipse cx="180" cy="40" rx="330" ry="150" fill="#35D9FF" opacity=".34"/><ellipse cx="920" cy="70" rx="330" ry="190" fill="#7557F6" opacity=".55"/><ellipse cx="560" cy="1330" rx="520" ry="120" fill="{side}" opacity=".26"/></g>
<rect x="44" y="226" width="992" height="692" rx="38" fill="#0B1020" fill-opacity=".72" stroke="#fff" stroke-opacity=".09" stroke-width="2"/>''']
    out.append(_icon(base, 64, 68, 108))
    out.append(f'<text x="198" y="124" font-family="Onest" font-weight="800" font-size="{76 if len(base) < 7 else 56}" fill="{INK}">{escape(base)}<tspan font-size="34" font-weight="500" fill="{MUTED}" dx="8">/USDT</tspan></text>')
    out.append(_t(200, 168, f"#{sig.id} · {L['auto'] if auto else L['own']}", 29, MUTED, 500))
    if closed:
        r = float(sig.result_pct)
        col = UP if r > 0 else DOWN if r < 0 else MUTED
        out.append(_t(1024, 130, f"{'+' if r > 0 else '−' if r < 0 else ''}{abs(r):.1f}%", 82, col, 800, "end"))
        out.append(_t(1024, 172, f"{sig.side} {sig.leverage}x", 30, MUTED, 700, "end"))
    else:
        out.append(f'<rect x="772" y="84" width="252" height="76" rx="38" fill="{side}" fill-opacity=".16" stroke="{side}" stroke-opacity=".6" stroke-width="2"/>')
        out.append(_t(898, 135, f"{sig.side} {sig.leverage}x", 38, side, 800, "middle"))
    # to'r va zonalar
    out.append('<g clip-path="url(#pl)">')
    out += [f'<line x1="{X0}" x2="{X1}" y1="{Y0 + (Y1 - Y0) * i / 5:.1f}" y2="{Y0 + (Y1 - Y0) * i / 5:.1f}" stroke="#fff" stroke-opacity=".05" stroke-width="2"/>' for i in range(6)]
    a, b, c = y(entry), y(tps[-1]), y(stop)
    out.append(f'<rect x="{xs:.1f}" y="{min(a, b):.1f}" width="{xe - xs:.1f}" height="{abs(a - b):.1f}" fill="url(#g1)"/><rect x="{xs:.1f}" y="{min(a, c):.1f}" width="{xe - xs:.1f}" height="{abs(a - c):.1f}" fill="url(#g2)"/>')
    vm = max((r[5] for r in k if len(r) > 5), default=0) or 1
    for r in k:
        cx, col = x(r[0]), UP if r[4] >= r[1] else DOWN
        if len(r) > 5:
            vh = r[5] / vm * 74
            out.append(f'<rect x="{cx - dx * .31:.1f}" y="{Y1 + 14 - vh:.1f}" width="{dx * .62:.1f}" height="{vh:.1f}" fill="{col}" fill-opacity=".2"/>')
        top, bot = y(max(r[1], r[4])), y(min(r[1], r[4]))
        out.append(f'<rect x="{cx - 1.3:.1f}" y="{y(r[2]):.1f}" width="2.6" height="{max(1, y(r[3]) - y(r[2])):.1f}" fill="{col}"/><rect x="{cx - dx * .31:.1f}" y="{top:.1f}" width="{dx * .62:.1f}" height="{max(2.4, bot - top):.1f}" rx="1.6" fill="{col}"/>')
    dash = ' stroke-dasharray="10 9"'
    levels = [(entry, "#8E7BFF", "", 1), (stop, DOWN, "SL", 0), *((t, UP, f"TP{i + 1}", int(i < n)) for i, t in enumerate(tps))]
    out += [f'<line x1="{xs:.1f}" x2="{X1}" y1="{y(v):.1f}" y2="{y(v):.1f}" stroke="{col}" stroke-width="2.6"{"" if solid else dash}/>' for v, col, _, solid in levels]
    lx, ly = (xe, y(entry + (float(sig.result_pct) / 100 / max(1, sig.leverage)) * entry * (1 if long else -1))) if e_ms else (x(k[-1][0]), y(k[-1][4]))
    out.append(f'<circle cx="{lx:.1f}" cy="{ly:.1f}" r="20" fill="#fff" fill-opacity=".5" filter="url(#s)"/><circle cx="{lx:.1f}" cy="{ly:.1f}" r="8" fill="#fff"/></g>')
    tags = [[y(v), v, col, name] for v, col, name, _ in levels]
    _spread(tags, 50, Y0 + 8, Y1 - 4)
    for ty, v, col, name in tags:
        out.append(f'<rect x="{X1 + 10}" y="{ty - 21:.1f}" width="{1022 - X1 - 10}" height="42" rx="12" fill="{col}" fill-opacity=".16"/><rect x="{X1 + 10}" y="{ty - 21:.1f}" width="6" height="42" rx="3" fill="{col}"/>')
        out.append(f'<text x="1010" y="{ty + 9:.1f}" text-anchor="end" font-family="Onest" font-size="25" font-weight="700" fill="{INK}"><tspan fill="{col}">{name}</tspan><tspan dx="{8 if name else 0}">{px(v)}</tspan></text>')
    # pastki plitkalar
    pct = lambda v: f"{'+' if (v > entry) == long else '−'}{abs(v / entry - 1) * 100:.2f}%"   # noqa: E731
    if closed:
        mins = max(0, (e_ms or c_ms) - c_ms) // 60_000
        move = float(sig.result_pct) / 100 / max(1, sig.leverage) * (1 if long else -1)
        tiles = [(L["entry"], px(entry), INK), (L["exit"], px(entry * (1 + move)), INK), (L["time"], L["h"].format(mins // 60, mins % 60) if mins >= 60 else L["m"].format(mins), INK)]
        why = L["all"] if n and n == len(tps) else L["be"].format(n) if n else L["sl"] if sig.status == "stopped" else L["end"]
    else:
        rr = abs(tps[-1] - entry) / (abs(entry - stop) or 1)
        tiles = [(L["entry"], px(entry), INK), (L["stop"], pct(stop), DOWN), (L["rr"], f"1 : {rr:.1f}", INK)]
        why = ""
    for i, (name, val, col) in enumerate(tiles):
        tx = 44 + i * 336
        out.append(f'<rect x="{tx}" y="944" width="320" height="142" rx="30" fill="#fff" fill-opacity=".055" stroke="#fff" stroke-opacity=".08" stroke-width="2"/>' + _t(tx + 28, 994, escape(name), 27, MUTED, 500) + _t(tx + 28, 1054, escape(val), 42 if len(val) < 12 else 34, col, 800))
    if closed:
        out.append(f'<rect x="44" y="1108" width="992" height="92" rx="30" fill="{UP if n else DOWN if sig.status == "stopped" else MUTED}" fill-opacity=".14"/>' + _t(540, 1167, escape(why), 38, INK, 800, "middle"))
    else:
        cw = (992 - 16 * (len(tps) - 1)) / len(tps)
        for i, t in enumerate(tps):
            tx = 44 + i * (cw + 16)
            out.append(f'<rect x="{tx:.1f}" y="1108" width="{cw:.1f}" height="92" rx="30" fill="{UP}" fill-opacity=".12"/>' + f'<text x="{tx + cw / 2:.1f}" y="1166" text-anchor="middle" font-family="Onest" font-size="{33 if len(tps) < 4 else 27}" font-weight="800" fill="{UP}">TP{i + 1}<tspan dx="12" fill="{INK}" font-weight="700">{pct(t)}</tspan></text>')
    mark = re.search(r"<svg[^>]*>(.*)</svg>", (HERE / "static" / "brand" / "apex-mark.svg").read_text(encoding="utf-8"), re.S)
    out.append(f'<svg x="44" y="1236" width="72" height="72" viewBox="0 0 512 512">{mark.group(1) if mark else ""}</svg>')
    out.append(_t(128, 1270, "Apexory", 34, INK, 800) + _t(128, 1303, "@Apexory_bot", 24, MUTED, 500) + _t(1024, 1290, escape(L["risk"]), 24, MUTED, 500, "end") + "</svg>")
    return "".join(out)


def png(markup: str) -> bytes:
    import resvg_py
    return bytes(resvg_py.svg_to_bytes(svg_string=markup, skip_system_fonts=True, font_files=[str(f) for f in sorted((HERE / "fonts").glob("*.ttf"))], font_family="Onest"))


def make(sig, lang: str = "uz", closed: bool = False, auto: bool = True, klines=None) -> bytes | None:
    """Signal rasmi yoki None. Premium signal darajalari rasmga chiqarilmaydi."""
    if os.environ.get("SIGNAL_CARDS", "1") == "0" or (sig.premium and not closed) or not sig.targets or not sig.entry or not sig.stop:
        return None
    try:
        if klines is None:
            from . import engine
            klines = engine.public.klines
        rows = klines(sig.symbol, "15m", 300)
        return png(svg(sig, rows, lang, closed, auto)) if len(rows) >= 8 else None
    except Exception as e:  # noqa: BLE001 — rasm signalni to'xtatmaydi
        log.warning("signal rasmi chizilmadi (#%s): %s", getattr(sig, "id", "?"), type(e).__name__)
        return None
