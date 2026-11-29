"""개역개정 공식 링크 검사 — 앱의 66권 코드가 모두 올바른 책·장으로 연결되는지 확인."""
import json, os, re, sys, urllib.request, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = json.load(open(os.path.join(ROOT, "data", "index.json"), encoding="utf-8"))

bad = []
for b in IDX["books"]:
    url = f"https://www.bskorea.or.kr/bible/korbibReadpage.php?version=GAE&book={b['bsk']}&chap=1"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        s = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "replace")
        t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<script.*?</script>", "", s, flags=re.S))))
        m = re.search(r"\[([가-힣0-9]{2,8}) 1:1 \]", t)
        found = m.group(1) if m else None
        target = b["name"]
        if not found:
            bad.append((b["name"], b["bsk"], "본문 없음"))
        elif found.replace(" ", "").replace("1서", "일서").replace("2서", "이서").replace("3서", "삼서") != target.replace(" ", ""):
            # 개역 표기 차이 허용 (예: 사무엘상/사무엘상)
            if found not in target and target not in found:
                bad.append((b["name"], b["bsk"], f"다른 책: {found}"))
    except Exception as e:
        bad.append((b["name"], b["bsk"], f"오류 {e}"))

print("검사", len(IDX["books"]), "권 · 문제", len(bad), "건")
for x in bad:
    print("-", x)
sys.exit(1 if bad else 0)
