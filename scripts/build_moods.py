#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""상황별 묵상 도우미 데이터 빌드 (참조 → 실제 개역한글 본문)."""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BIBLE = os.path.join(ROOT, "data", "bible")
idx = json.load(open(os.path.join(ROOT, "data", "index.json"), encoding="utf-8"))
BOOKS = {b["id"]: b for b in idx["books"]}


def verses(ref):
    m = re.match(r"^([a-z0-9]+?)(\d+):(.+)$", ref)
    book, ch, rng = m.group(1), int(m.group(2)), m.group(3)
    data = json.load(open(os.path.join(BIBLE, f"{book}.json"), encoding="utf-8"))
    vs = data["chapters"][ch - 1]
    a, b = (int(x) for x in rng.split("-")) if "-" in rng else (int(rng), int(rng))
    if a < 1 or b > len(vs):
        raise SystemExit(f"{ref}: 범위 오류 (최대 {len(vs)}절)")
    return {
        "ref": ref, "label": f"{BOOKS[book]['name']} {ch}:{rng}",
        "short": f"{BOOKS[book]['short']} {ch}:{rng}",
        "book": book, "chapter": ch, "range": rng,
        "verses": [{"v": i, "t": vs[i - 1]} for i in range(a, b + 1)],
    }


def main():
    src = json.load(open(os.path.join(HERE, "moods_src.json"), encoding="utf-8"))
    out = []
    for m in src["moods"]:
        out.append({**m, "versesRef": m["verses"], "verses": [verses(r) for r in m["verses"]]})
    with open(os.path.join(ROOT, "data", "moods.json"), "w", encoding="utf-8") as f:
        json.dump({"version": "2026-11-29", "moods": out}, f, ensure_ascii=False, separators=(",", ":"))
    print("상황별 묵상", len(out), "개 생성")


if __name__ == "__main__":
    main()
