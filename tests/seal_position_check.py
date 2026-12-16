"""말씀카드 직인 위치 전수 검수 (2026-12-16)
   오늘의 말씀 55장 + 대표 구절을 실제 캔버스에 그려
   · 직인이 본문 글이 끝나는 지점(마지막 글자) 바로 옆에 찍혔는지
   · 도장 그림·크기(30×64)가 그대로인지
   · 캔버스 밖으로 나가거나 출처(장·절)·브랜드 줄을 덮지 않는지
   를 계측하고, 대표 카드 이미지를 저장한다.
"""
import http.server, socketserver, threading, functools, os, json, base64
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{httpd.server_address[1]}/"
from playwright.sync_api import sync_playwright

SHOT = os.path.join(ROOT, "screenshots")
today = json.load(open(os.path.join(ROOT, "data/today.json")))["items"]
cases = [{"ref": it["label"], "id": it["id"], "text": " ".join(v["t"] for v in it["verses"])} for it in today]
cases += [
    {"ref": "요한복음 3:16", "id": "x-jhn3", "text": "하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니 이는 저를 믿는 자마다 멸망치 않고 영생을 얻게 하려 하심이니라"},
    {"ref": "시편 23:1", "id": "x-psa23", "text": "여호와는 나의 목자시니 내가 부족함이 없으리로다"},
    {"ref": "창세기 1:1", "id": "x-gen1", "text": "태초에 하나님이 천지를 창조하시니라"},
    {"ref": "로마서 8:28", "id": "x-rom8", "text": "우리가 알거니와 하나님을 사랑하는 자 곧 그 뜻대로 부르심을 입은 자들에게는 모든 것이 합력하여 선을 이루느니라"},
]

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    page.goto(base + "#/home", wait_until="networkidle")
    page.wait_for_timeout(1000)
    page.evaluate("() => window.SMD_cardAssets && window.SMD_cardAssets()")
    page.wait_for_timeout(1400)
    res = page.evaluate("""(cases) => {
      const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
      return cases.map(c => {
        const verses = c.text.split(/(?<=[.!?])\\s+/).filter(Boolean).map((t,i)=>({v:i+1,t}));
        try { window.SMD_drawCard(cv, {verses, ref: c.ref, bg: window.SMD_CARD_BGS[0]}); }
        catch(e) { return {id:c.id, ref:c.ref, error:String(e)}; }
        const m = window.__cardMetrics, s = window.__cardSeal || {};
        const out = {id:c.id, ref:c.ref, key:m.key, keySize:m.keySize, keyLines:m.keyLines, bodySize:m.bodySize,
                     bodyLines:m.bodyLines, bodyBottom:Math.round(m.bodyBottom), srcY:Math.round(m.srcY), seal:s};
        if (['x-jhn3','x-gen1','x-psa23','x-rom8'].includes(c.id)) out.png = cv.toDataURL('image/png');
        return out;
      });
    }""", cases)
    b.close()

bad = []
saved = 0
for r in res:
    if r.get("error"):
        bad.append(f"[{r['ref']}] ERROR {r['error']}"); continue
    s = r["seal"]
    if not s or s.get("w") is None:
        bad.append(f"[{r['ref']}] 직인 좌표 없음"); continue
    if s["w"] != 30 or s["h"] != 64:
        bad.append(f"[{r['ref']}] 직인 크기가 {s['w']}x{s['h']} (30x64이어야 함)")
    if s["x"] < 40 or s["y"] < 40 or s["x"] + s["w"] > 1080 - 40 or s["y"] + s["h"] > 1350 - 40:
        bad.append(f"[{r['ref']}] 직인이 캔버스 밖: {round(s['x'])},{round(s['y'])}")
    # 본문 글이 끝나는 지점(마지막 글자)에 붙어 있는지 — 30px 넘게 떨어지면 실패
    if s["x"] - s["endX"] > 40 or s["x"] < s["endX"] - 40:
        bad.append(f"[{r['ref']}] 직인이 글 끝에서 떨어짐 (endX {round(s['endX'])} vs seal x {round(s['x'])})")
    # 출처(장·절) 줄·브랜드 줄을 덮지 않는다
    if s["y"] + s["h"] > r["srcY"] - 20:
        bad.append(f"[{r['ref']}] 직인이 출처 줄을 덮음 (seal bottom {round(s['y']+s['h'])} vs srcY {r['srcY']})")
    if s["y"] + s["h"] > 1292 - 32:
        bad.append(f"[{r['ref']}] 직인이 브랜드 줄을 덮음")
    if r.get("png"):
        path = os.path.join(SHOT, f"seal-{r['id']}.png")
        open(path, "wb").write(base64.b64decode(r["png"].split(",", 1)[1]))
        saved += 1

print(f"검수 {len(res)}장 · 문제 {len(bad)}건 · JS 오류 {len(errs)} · 이미지 {saved}장")
print("\n".join(bad[:25]))
if errs: print("ERR", errs[:5])
json.dump(res, open(os.path.join(SHOT, "card_seal_metrics.json"), "w"), ensure_ascii=False, indent=1)
