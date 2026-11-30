#!/usr/bin/env python3
"""Claude Code va Codex prompt-kesh hisoboti (kunma-kun).

Claude Code: ~/.claude/projects/**/*.jsonl -> message.usage
  input_tokens, cache_creation_input_tokens, cache_read_input_tokens, output_tokens
Codex:       ~/.codex/sessions/**/*.jsonl -> usage.input_tokens, cached_input_tokens

Kesh foizi = cache_read / (input + cache_creation + cache_read).
Narx (USD / 1M token, Opus darajasi, o'zgartirish mumkin: --in --out):
  oddiy input = IN, kesh yozish (1 soat) = 2 x IN, kesh o'qish = 0.1 x IN, output = OUT.
"Keshsiz narx" — xuddi shu tokenlar keshsiz oddiy input sifatida to'langanda.

Ishlatish: python3 tools/cache_report.py [--days 14] [--in 5] [--out 25] [--write-ratio 2]
"""
from __future__ import annotations

import argparse
import glob
import json
import os
from collections import defaultdict


def claude_rows(root: str):
    seen = set()
    for path in glob.glob(os.path.join(root, "**", "*.jsonl"), recursive=True):
        with open(path, encoding="utf-8", errors="replace") as f:
            for line in f:
                try:
                    e = json.loads(line)
                except ValueError:
                    continue
                m = e.get("message") if isinstance(e, dict) else None
                u = m.get("usage") if isinstance(m, dict) else None
                if not u:
                    continue
                key = (m.get("id"), e.get("requestId"))   # bir javob bir necha qatorga bo'linadi
                if key != (None, None):
                    if key in seen:
                        continue
                    seen.add(key)
                yield (e.get("timestamp") or "")[:10], {
                    "input": u.get("input_tokens", 0) or 0,
                    "write": u.get("cache_creation_input_tokens", 0) or 0,
                    "read": u.get("cache_read_input_tokens", 0) or 0,
                    "output": u.get("output_tokens", 0) or 0,
                }


def codex_rows(root: str):
    for path in glob.glob(os.path.join(root, "**", "*.jsonl"), recursive=True):
        with open(path, encoding="utf-8", errors="replace") as f:
            for line in f:
                try:
                    e = json.loads(line)
                except ValueError:
                    continue
                blob = json.dumps(e)
                if "cached_input_tokens" not in blob:
                    continue
                stack = [e]
                while stack:
                    x = stack.pop()
                    if isinstance(x, dict):
                        if "cached_input_tokens" in x and "input_tokens" in x:
                            total = x.get("input_tokens", 0) or 0
                            cached = x.get("cached_input_tokens", 0) or 0
                            yield (e.get("timestamp") or "")[:10], {
                                "input": max(0, total - cached), "write": 0, "read": cached,
                                "output": x.get("output_tokens", 0) or 0}
                            break
                        stack.extend(x.values())
                    elif isinstance(x, list):
                        stack.extend(x)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=14)
    ap.add_argument("--in", dest="pin", type=float, default=5.0)
    ap.add_argument("--out", dest="pout", type=float, default=25.0)
    ap.add_argument("--write-ratio", type=float, default=2.0, help="kesh yozish narxi / oddiy input (5 daq = 1.25, 1 soat = 2)")
    a = ap.parse_args()
    home = os.path.expanduser("~")
    sources = {"Claude Code": claude_rows(os.path.join(home, ".claude", "projects")),
               "Codex": codex_rows(os.path.join(home, ".codex", "sessions"))}
    for name, rows in sources.items():
        days = defaultdict(lambda: defaultdict(int))
        for day, u in rows:
            for k, v in u.items():
                days[day or "?"][k] += v
        if not days:
            print(f"{name}: ma'lumot yo'q")
            continue
        print(f"\n== {name} ==")
        print(f"{'kun':10} {'input':>11} {'kesh_yoz':>11} {'kesh_oqi':>13} {'output':>9} {'kesh%':>6} {'narx$':>8} {'keshsiz$':>9}")
        tot = defaultdict(int)
        for day in sorted(days)[-a.days:]:
            d = days[day]
            for k, v in d.items():
                tot[k] += v
            print(row(day, d, a))
        print(row("JAMI", tot, a))


def row(label: str, d: dict, a) -> str:
    allin = d["input"] + d["write"] + d["read"]
    pct = d["read"] / allin * 100 if allin else 0.0
    real = (d["input"] * a.pin + d["write"] * a.pin * a.write_ratio + d["read"] * a.pin * 0.1 + d["output"] * a.pout) / 1e6
    nocache = (allin * a.pin + d["output"] * a.pout) / 1e6
    return f"{label:10} {d['input']:>11,} {d['write']:>11,} {d['read']:>13,} {d['output']:>9,} {pct:>5.1f}% {real:>8.2f} {nocache:>9.2f}"


if __name__ == "__main__":
    main()
