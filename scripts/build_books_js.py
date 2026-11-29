#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""권 목록을 JS로 내보내 첫 화면에서 fetch 없이 바로 쓸 수 있게 합니다."""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
idx = json.load(open(os.path.join(ROOT, "data", "index.json"), encoding="utf-8"))
books = [{k: b[k] for k in ("id", "short", "name", "order", "testament", "bsk", "usfm", "chapters")}
         for b in idx["books"]]
js = "/* 자동 생성: scripts/build_books_js.py — 개역한글 66권 목록 */\nwindow.SMD_BOOKS = "
js += json.dumps(books, ensure_ascii=False, separators=(",", ":")) + ";\n"
with open(os.path.join(ROOT, "assets", "js", "books.js"), "w", encoding="utf-8") as f:
    f.write(js)
print("books.js", len(books), "권")
