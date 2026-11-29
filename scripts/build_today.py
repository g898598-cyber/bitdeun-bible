#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""오늘의 말씀 데이터 빌드 — 참조에 실제 개역한글 본문을 붙이고 검증합니다."""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BIBLE = os.path.join(ROOT, "data", "bible")


def load_books():
    idx = json.load(open(os.path.join(ROOT, "data", "index.json"), encoding="utf-8"))
    return {b["id"]: b for b in idx["books"]}


def get_text(book, ch, rng):
    data = json.load(open(os.path.join(BIBLE, f"{book}.json"), encoding="utf-8"))
    verses = data["chapters"][ch - 1]
    if "-" in str(rng):
        a, b = [int(x) for x in str(rng).split("-")]
    else:
        a = b = int(rng)
    if a < 1 or b > len(verses):
        raise ValueError(f"{book} {ch}:{rng} 범위를 벗어남 (최대 {len(verses)}절)")
    items = [{"v": i, "t": verses[i - 1]} for i in range(a, b + 1)]
    return items


def main():
    src = json.load(open(os.path.join(HERE, "today_src.json"), encoding="utf-8"))
    books = load_books()
    out = []
    for i, it in enumerate(src["items"]):
        m = re.match(r"^([a-z0-9]+?)(\d+):(.+)$", it["ref"])
        if not m:
            raise SystemExit(f"참조 형식 오류: {it['ref']}")
        book, ch, rng = m.group(1), m.group(2), m.group(3)
        vs = get_text(book, int(ch), rng)
        b = books[book]
        out.append({
            "id": f"t{i+1:02d}",
            "ref": it["ref"],
            "label": f"{b['name']} {ch}:{rng}",
            "short": f"{b['short']} {ch}:{rng}",
            "book": book, "chapter": int(ch), "range": rng,
            "tag": it["tag"], "title": it["title"],
            "easy": it["easy"], "prayer": it["prayer"], "action": it["action"],
            "verses": vs,
        })
    with open(os.path.join(ROOT, "data", "today.json"), "w", encoding="utf-8") as f:
        json.dump({"version": "2026-11-29", "items": out}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"오늘의 말씀 {len(out)}편 생성")
    # 검증: 제목/쉬운풀이에 이상 문자
    bad = []
    for it in out:
        for k in ("title", "easy", "prayer", "action"):
            if re.search(r"[\u4e00-\u9fff\u3040-\u30ff]", it[k]):
                bad.append((it["ref"], k))
    if bad:
        print("! 한자/가나 혼입:", bad)
        sys.exit(1)


if __name__ == "__main__":
    main()
