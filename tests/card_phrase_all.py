"""말씀카드 전수 검수 — 오늘의 말씀 55개를 캔버스에 직접 그려
   큰 글씨(핵심 어구)가 문장 중간에서 끊기는지, 카드 틀을 넘치는지 계측한다.
   (끊김 판정은 assets/js/card.js 의 endTier 목록을 그대로 옮겨 쓴다)"""
import http.server, socketserver, threading, functools, os, json, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

END_SENTENCE = ['하시니라','하시리라','하시리이다','하시니이다','하나이다','이니이다','이니라','느니라','니라',
    '하리로다','하리라','되리라','으리로다','으리라','리로다','자로다','이로다','하노라','노라',
    '하였도다','하셨도다','하시도다','도다','로다','옵소서','하소서','소서','하리이다','이라','지라']
END_CLAUSE = ['아니하며','아니하고','아니하니','아니하매','아니하되','아니한즉','아니하리라','아니하시고','아니하시며','아니하시니',
    '하시고','하시며','하시니','하시매','하셨으니','하므로','으므로','하였으니','하였으나','하였으며','하였고','하였더니',
    '하여도','하여서','하여','이어도','하사','하시사','시며','시고','시니','시매','하되','시되','이르시되','이르되',
    '거든','하거든','하지만','지마는','으나','으되','든지','도록','므로','까지','부터','하며','으며','하고','되고','이고','하매','하나','거나','는데','니까','면서','다가']
END_PARTICLE = ['에서','에게','에게서','께서','으로','부터','까지','보다','처럼','마다','밖에','이랑','라고','라는','에는','에도','으로는','으로도','에서도','이라도','입니다',
    '을','를','은','는','이','가','의','에','도','만','와','과','로','께','게','랑','야']
CLAUSE_FINAL_SYL = '니며고매면되어여아어해서사오요까나'

def tier(word):
    core = re.sub(r'[.,;:!?·…"\'”’)\]]+$', '', word)
    if not core: return 0
    if core != word: return 2
    if any(core.endswith(e) for e in END_SENTENCE): return 2
    if any(core.endswith(e) for e in END_CLAUSE): return 1
    if any(core.endswith(e) for e in END_PARTICLE): return 0
    if core[-1] == '다': return 2
    if core[-1] in CLAUSE_FINAL_SYL: return 1
    return 0

socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{httpd.server_address[1]}/"

from playwright.sync_api import sync_playwright

today = json.load(open(os.path.join(ROOT, "data/today.json")))["items"]
cases = [{"ref": it["label"], "text": " ".join(v["t"] for v in it["verses"]), "id": it["id"]} for it in today]
cases.append({"ref": "시편 1:1-3", "id": "x-psa1",
  "text": "복 있는 사람은 악인의 꾀를 좇지 아니하며 죄인의 길에 서지 아니하며 오만한 자의 자리에 앉지 아니하고 오직 여호와의 율법을 즐거워하여 그 율법을 주야로 묵상하는 자로다 저는 시냇가에 심은 나무가 시절을 좇아 과실을 맺으며 그 잎사귀가 마르지 아니함 같으니 그 행사가 다 형통하리로다"})

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    page.goto(base + "#/home", wait_until="networkidle")
    page.wait_for_timeout(1200)
    page.evaluate("() => window.SMD_cardAssets && window.SMD_cardAssets()")
    page.wait_for_timeout(900)
    res = page.evaluate("""(cases) => {
      const cv = document.createElement('canvas');
      cv.width = 1080; cv.height = 1350;
      return cases.map(c => {
        const verses = c.text.split(/(?<=[.!?])\\s+/).filter(Boolean).map((t,i)=>({v:i+1,t}));
        try { window.SMD_drawCard(cv, {verses, ref: c.ref, bg: window.SMD_CARD_BGS[0]}); }
        catch(e) { return {id:c.id, ref:c.ref, error:String(e)}; }
        const m = window.__cardMetrics;
        const txt = verses.map(v=>v.t).join(' ');
        const rest = txt.slice(txt.indexOf(m.key) + m.key.length).replace(/^[\\s,·;:]+/, '');
        return {id:c.id, ref:c.ref, key:m.key, restHead:rest.slice(0,20), keySize:m.keySize, keyLines:m.keyLines,
                bodySize:m.bodySize, bodyLines:m.bodyLines, bodyBottom:Math.round(m.bodyBottom), srcY:Math.round(m.srcY),
                contentTop:Math.round(m.contentTop), total:txt.length};
      });
    }""", cases)
    b.close()

bad = []
for r in res:
    if r.get("error"):
        bad.append(f"[{r['ref']}] ERROR {r['error']}"); continue
    last = r["key"].split(" ")[-1]
    ok_end = tier(last) > 0
    overflow = r["bodyBottom"] > 1007 or r["srcY"] > 1141 or r["contentTop"] < 150
    tiny = r["keySize"] < 60 or r["bodySize"] < 30
    if not ok_end or overflow or tiny:
        bad.append(f"[{r['ref']}] key='{r['key']}' {r['keySize']}px/{r['keyLines']}줄 body {r['bodySize']}/{r['bodyLines']} bottom={r['bodyBottom']} top={r['contentTop']} end={ok_end} overflow={overflow} tiny={tiny}")
print(f"검수 {len(res)}장 · 문제 {len(bad)}건 · JS 오류 {len(errs)}")
print("\n".join(bad))
if errs: print("ERR", errs[:5])
json.dump(res, open(os.path.join(ROOT, "screenshots", "card_all_metrics.json"), "w"), ensure_ascii=False, indent=1)
