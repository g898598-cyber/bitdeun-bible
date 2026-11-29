#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""삼둥말씀 데이터 빌드 — 공개도메인 개역한글(1961) 본문을 앱용 JSON으로 나눕니다.
원본: thiagobodruk/bible ko_krv.json (MIT / 본문 Public Domain, 대한성서공회 표기)
"""
import json, os, re, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(HERE, "ko_krv.json")
OUT = os.path.join(ROOT, "data", "bible")

# id, 개역한글 약어, 짧은이름, full name, 대한성서공회 독서페이지 코드, YouVersion USFM, 장수
BOOKS = [
    ("gen", "창", "창세기", "창세기", "gen", "GEN", 50),
    ("exo", "출", "출애굽기", "출애굽기", "exo", "EXO", 40),
    ("lev", "레", "레위기", "레위기", "lev", "LEV", 27),
    ("num", "민", "민수기", "민수기", "num", "NUM", 36),
    ("deu", "신", "신명기", "신명기", "deu", "DEU", 34),
    ("jos", "수", "여호수아", "여호수아", "jos", "JOS", 24),
    ("jdg", "삿", "사사기", "사사기", "jdg", "JDG", 21),
    ("rut", "룻", "룻기", "룻기", "rut", "RUT", 4),
    ("1sa", "삼상", "사무엘상", "사무엘상", "1sa", "1SA", 31),
    ("2sa", "삼하", "사무엘하", "사무엘하", "2sa", "2SA", 24),
    ("1ki", "왕상", "열왕기상", "열왕기상", "1ki", "1KI", 22),
    ("2ki", "왕하", "열왕기하", "열왕기하", "2ki", "2KI", 25),
    ("1ch", "대상", "역대상", "역대상", "1ch", "1CH", 29),
    ("2ch", "대하", "역대하", "역대하", "2ch", "2CH", 36),
    ("ezr", "스", "에스라", "에스라", "ezr", "EZR", 10),
    ("neh", "느", "느헤미야", "느헤미야", "neh", "NEH", 13),
    ("est", "에", "에스더", "에스더", "est", "EST", 10),
    ("job", "욥", "욥기", "욥기", "job", "JOB", 42),
    ("psa", "시", "시편", "시편", "psa", "PSA", 150),
    ("pro", "잠", "잠언", "잠언", "pro", "PRO", 31),
    ("ecc", "전", "전도서", "전도서", "ecc", "ECC", 12),
    ("sng", "아", "아가", "아가", "sng", "SNG", 8),
    ("isa", "사", "이사야", "이사야", "isa", "ISA", 66),
    ("jer", "렘", "예레미야", "예레미야", "jer", "JER", 52),
    ("lam", "애", "예레미야애가", "예레미야애가", "lam", "LAM", 5),
    ("ezk", "겔", "에스겔", "에스겔", "ezk", "EZK", 48),
    ("dan", "단", "다니엘", "다니엘", "dan", "DAN", 12),
    ("hos", "호", "호세아", "호세아", "hos", "HOS", 14),
    ("jol", "욜", "요엘", "요엘", "jol", "JOL", 3),
    ("amo", "암", "아모스", "아모스", "amo", "AMO", 9),
    ("oba", "옵", "오바댜", "오바댜", "oba", "OBA", 1),
    ("jon", "욘", "요나", "요나", "jnh", "JON", 4),
    ("mic", "미", "미가", "미가", "mic", "MIC", 7),
    ("nam", "나", "나훔", "나훔", "nam", "NAM", 3),
    ("hab", "합", "하박국", "하박국", "hab", "HAB", 3),
    ("zep", "습", "스바냐", "스바냐", "zep", "ZEP", 3),
    ("hag", "학", "학개", "학개", "hag", "HAG", 2),
    ("zec", "슥", "스가랴", "스가랴", "zec", "ZEC", 14),
    ("mal", "말", "말라기", "말라기", "mal", "MAL", 4),
    ("mat", "마", "마태복음", "마태복음", "mat", "MAT", 28),
    ("mrk", "막", "마가복음", "마가복음", "mrk", "MRK", 16),
    ("luk", "눅", "누가복음", "누가복음", "luk", "LUK", 24),
    ("jhn", "요", "요한복음", "요한복음", "jhn", "JHN", 21),
    ("act", "행", "사도행전", "사도행전", "act", "ACT", 28),
    ("rom", "롬", "로마서", "로마서", "rom", "ROM", 16),
    ("1co", "고전", "고린도전서", "고린도전서", "1co", "1CO", 16),
    ("2co", "고후", "고린도후서", "고린도후서", "2co", "2CO", 13),
    ("gal", "갈", "갈라디아서", "갈라디아서", "gal", "GAL", 6),
    ("eph", "엡", "에베소서", "에베소서", "eph", "EPH", 6),
    ("php", "빌", "빌립보서", "빌립보서", "php", "PHP", 4),
    ("col", "골", "골로새서", "골로새서", "col", "COL", 4),
    ("1th", "살전", "데살로니가전서", "데살로니가전서", "1th", "1TH", 5),
    ("2th", "살후", "데살로니가후서", "데살로니가후서", "2th", "2TH", 3),
    ("1ti", "딤전", "디모데전서", "디모데전서", "1ti", "1TI", 6),
    ("2ti", "딤후", "디모데후서", "디모데후서", "2ti", "2TI", 4),
    ("tit", "딛", "디도서", "디도서", "tit", "TIT", 3),
    ("phm", "몬", "빌레몬서", "빌레몬서", "phm", "PHM", 1),
    ("heb", "히", "히브리서", "히브리서", "heb", "HEB", 13),
    ("jas", "약", "야고보서", "야고보서", "jas", "JAS", 5),
    ("1pe", "벧전", "베드로전서", "베드로전서", "1pe", "1PE", 5),
    ("2pe", "벧후", "베드로후서", "베드로후서", "2pe", "2PE", 3),
    ("1jn", "요일", "요한일서", "요한일서", "1jn", "1JN", 5),
    ("2jn", "요이", "요한2서", "요한2서", "2jn", "2JN", 1),
    ("3jn", "요삼", "요한3서", "요한3서", "3jn", "3JN", 1),
    ("jud", "유", "유다서", "유다서", "jud", "JUD", 1),
    ("rev", "계", "요한계시록", "요한계시록", "rev", "REV", 22),
]

# ko_krv.json의 권 이름을 위 표와 잇기 위한 별칭
ALIAS = {
    "사무엘상": "사무엘상", "사무엘하": "사무엘하", "열왕기상": "열왕기상", "열왕기하": "열왕기하",
    "역대상": "역대상", "역대하": "역대하", "아가": "아가", "예레미야애가": "예레미야애가",
    "데살로니가전서": "데살로니가전서", "데살로니가후서": "데살로니가후서",
    "디모데전서": "디모데전서", "디모데후서": "디모데후서", "빌레몬서": "빌레몬서",
    "베드로전서": "베드로전서", "베드로후서": "베드로후서", "요한일서": "요한일서",
    "요한2서": "요한2서", "요한3서": "요한3서", "요한계시록": "요한계시록",
}


def norm(s):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", s))


def main():
    raw = json.load(open(SRC, encoding="utf-8"))
    by_name = {norm(b["name"]): b for b in raw}
    os.makedirs(OUT, exist_ok=True)
    index = []
    total_v = 0
    for order, (bid, short, name, full, bsk, usfm, nch) in enumerate(BOOKS, 1):
        src = by_name.get(norm(full))
        if not src:
            raise SystemExit(f"본문을 찾지 못했습니다: {full}")
        chapters = []
        for c in src["chapters"]:
            verses = []
            for v in c:
                t = re.sub(r"\s+", " ", v).strip()
                verses.append(t)
            chapters.append(verses)
        total_v += sum(len(c) for c in chapters)
        if len(chapters) != nch:
            print(f"  ! 장수 차이 {name}: {len(chapters)} (표 {nch})")
        payload = {
            "id": bid, "short": short, "name": name,
            "chapters": chapters,
        }
        with open(os.path.join(OUT, f"{bid}.json"), "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        index.append({
            "id": bid, "short": short, "name": name, "order": order,
            "testament": "old" if order <= 39 else "new",
            "bsk": bsk, "usfm": usfm, "chapters": len(chapters),
            "verses": sum(len(c) for c in chapters),
        })
    with open(os.path.join(ROOT, "data", "index.json"), "w", encoding="utf-8") as f:
        json.dump({"version": "2026-11-29", "translation": "개역한글", "books": index}, f,
                  ensure_ascii=False, separators=(",", ":"))
    print(f"완료: 66권 {sum(b['chapters'] for b in index)}장 {total_v}절")
    size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f"data/bible 합계 {size/1024/1024:.2f} MB")


if __name__ == "__main__":
    main()
