"""말씀카드 배경 6번(순백) 검수 — 1~5번과 같은 코튼지 종이 질감이 올라갔는지,
   바탕이 노랗지 않은 순수 흰색인지 픽셀로 확인하고 캡처한다.

   · 질감: 여백 한 곳(텍스트 없는 자리) 패치의 표준편차 — 결이 있으면 1 이상
   · 색: 평균 밝기 245 이상, R/G/B 채널 차이(노란 기) 1 이하
"""
import http.server, socketserver, threading, functools, os, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")

socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
base = os.environ.get("CARD_BASE") or f"http://127.0.0.1:{httpd.server_address[1]}/"
if not base.endswith("/"):
    base += "/"

from playwright.sync_api import sync_playwright

SHOT = os.path.join(ROOT, "screenshots")
tag, start = os.environ.get("CARD_TAG", "bgwhite-tex"), os.environ.get("CARD_START", "psa:91:1-2")
b_, c_, v_ = start.split(":")

# 텍스트·낙관이 없는 여백 패치 두 곳에서 결(표준편차)과 색을 잰다
SAMPLE = """() => {
  const cv = document.getElementById('cardCanvas');
  const ctx = cv.getContext('2d');
  const patches = [[320,1140,440,100],[36,300,64,520]];
  const out = [];
  for (const [x,y,w,h] of patches) {
    const d = ctx.getImageData(x,y,w,h).data;
    let sr=0,sg=0,sb=0,n=0, sr2=0, mx=0, mn=255, yd=0;
    for (let i=0;i<d.length;i+=4){
      const r=d[i],g=d[i+1],b=d[i+2];
      sr+=r;sg+=g;sb+=b;n++;
      sr2+=r*r;
      if(r>mx)mx=r; if(r<mn)mn=r;
      const dy = Math.max(Math.abs(r-g), Math.abs(r-b), Math.abs(g-b));
      if(dy>yd) yd=dy;
    }
    const mr=sr/n;
    out.push({x,y,w,h,mean:[+(sr/n).toFixed(1),+(sg/n).toFixed(1),+(sb/n).toFixed(1)],
              std:+Math.sqrt(Math.max(0,sr2/n-mr*mr)).toFixed(2), min:mn, max:mx, chromaMax:yd});
  }
  return out;
}"""

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ko-KR")
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
    page.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    page.goto(f"{base}#/card?b={b_}&c={c_}&v={v_}", wait_until="networkidle")
    page.wait_for_function("() => window.__cardMetrics && window.__cardMetrics.key", timeout=25000)
    page.wait_for_timeout(1200)

    bgs = page.evaluate("() => window.SMD_CARD_BGS.map(g => ({name:g.name, css:g.css, white:!!g.white, plain:!!g.plain}))")
    assets = page.evaluate("() => typeof window.SMD_cardAssets === 'function'")

    rows = []
    for i, name in ((0, "한지크림"), (5, "순백")):
        page.click(f'[data-act="card-bg"][data-i="{i}"]')
        page.wait_for_timeout(900)
        row = {"bg": i, "name": name, "pixels": page.evaluate(SAMPLE)}
        page.locator("#cardCanvas").screenshot(path=os.path.join(SHOT, f"{tag}-card-{i}.png"))
        if i == 5:
            page.screenshot(path=os.path.join(SHOT, f"{tag}-screen.png"))
            page.locator(".bg-row").screenshot(path=os.path.join(SHOT, f"{tag}-swatches.png"))
        rows.append(row)

    # 100% 크롭(결 확인용) — 카드 좌측 여백 240×240
    crop = page.locator("#cardCanvas")
    rows.append({"note": "crops saved", "files": [f"{tag}-card-0.png", f"{tag}-card-5.png"]})

    # 저장(이미지 다운로드)도 같은 캔버스인지
    dl = None
    try:
        with page.expect_download(timeout=15000) as d:
            page.click('[data-act="card-save"]')
        dl = d.value.suggested_filename
    except Exception as e:
        dl = "no-download: " + str(e)[:120]

    br.close()

print(json.dumps({"bgs": bgs, "rows": rows, "download": dl, "errors": errs}, ensure_ascii=False, indent=1))
