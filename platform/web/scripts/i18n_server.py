"""Ilovada ko'rinadigan server xabarlari (o'zbekcha) → JSON ro'yxat. i18n-extract.mjs chaqiradi."""
import ast
import json
from pathlib import Path

APP = Path(__file__).resolve().parents[2] / "app"
FILES = ["spa_api", "control", "journal", "wallet", "manual", "copyset", "guard", "applock", "portfolio", "engine", "auth", "binance", "reviews", "billing", "assistant", "virtual", "chat", "netguard", "monitor", "compliance"]
CALLS = {"_err", "err", "_pf_error", "TradeError", "WalletError", "ExchangeError", "GuardError", "ManualError", "HTTPException", "ValueError",
         "BillingError", "CopyError", "skip", "AuthError", "log_event", "add", "write", "note", "record", "explain"}
KEYS = {"message", "error", "note", "text", "detail", "warn"}


def text(n):
    if isinstance(n, ast.Constant) and isinstance(n.value, str):
        return n.value
    if isinstance(n, ast.JoinedStr):
        i, out = 0, ""
        for v in n.values:
            if isinstance(v, ast.Constant):
                out += v.value
            else:
                out, i = f"{out}{{{i}}}", i + 1
        return out
    return None


# Qismlardan yig'iladigan matnlar (kodda bitta satr emas).
EXTRA = ["signal bilan yopildi", "TP{0}, qolgani signal bilan yopildi", "real savdo serverda o'chirilgan", "real savdo serverda o'chirilgan ({0})", "likvidatsiya", "stop (zararsiz)", "{0} {1}x ochildi, kirish {2}, marja {3} USDT, stop {4}", "Virtual savdo: {0} {1}x ochildi, kirish {2}, marja {3} USDT, stop {4}",
         "{0} · foyda", "{0} · zarar", "{0} saqlandi", "Noma'lum qurilma", "Noma'lum qurilma · {0}", "signal muallifi yopdi",
         "to'liq yopildi", "to'liq yopildi, qolgan TP/SL buyurtmalarni Binance'da tekshiring", "qisman yopildi, {0} qoldi. Stop joyida",
         "XAVF: stop qo'yilmadi va pozitsiyani yopib bo'lmadi, Binance'da qo'lda yoping ({0})"]

found = dict.fromkeys(EXTRA, 1)


def grab(n):
    for x in ast.walk(n):
        t = text(x)
        if t and (" " in t.strip() or t[:1].isupper()):
            found[t] = 1


def visit(n, inside=False):
    if isinstance(n, ast.JoinedStr):
        return
    for c in ast.iter_child_nodes(n):
        visit(c)
    if isinstance(n, ast.Call):
        name = n.func.attr if isinstance(n.func, ast.Attribute) else getattr(n.func, "id", "")
        if name in CALLS:
            for a in [*n.args, *[k.value for k in n.keywords]]:
                if text(a) or isinstance(a, (ast.IfExp, ast.BoolOp)):
                    grab(a) if not text(a) else found.setdefault(text(a), 1)
    if isinstance(n, ast.Return) and RET and n.value is not None and text(n.value) and " " in text(n.value):
        found.setdefault(text(n.value), 1)
    if isinstance(n, ast.Dict):
        for k, v in zip(n.keys, n.values):
            if isinstance(k, ast.Constant) and (k.value in KEYS or isinstance(k.value, int)) and text(v):
                found.setdefault(text(v), 1)


for f in FILES:
    p = APP / f"{f}.py"
    RET = f in ("copyset", "guard", "journal", "chat", "compliance")      # sabab matnini qaytaradigan yordamchilar
    if p.exists():
        visit(ast.parse(p.read_text()))
for node in ast.parse((APP / "journal.py").read_text()).body:       # Binance xato kodlarining izohlari
    if isinstance(node, ast.Assign) and getattr(node.targets[0], "id", "") == "HELP":
        found.update(dict.fromkeys(ast.literal_eval(node.value).values(), 1))
for node in ast.parse((APP / "keycheck.py").read_text()).body:      # Binance ulashdagi rad etish sabablari: modul boshidagi matnlar
    if isinstance(node, ast.Assign) and text(node.value) and " " in text(node.value):
        found[text(node.value)] = 1
print(json.dumps(list(found), ensure_ascii=False))
