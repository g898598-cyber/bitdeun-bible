"""재방문(서비스워커 캐시) 상태에서도 순백 종이 질감이 그대로인지 확인.
   1) 첫 방문으로 SW 설치 → 2) 새로고침(셸 캐시 사용) → 3) 순백 카드 픽셀 재측정"""
import os, json
os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
_deps = "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_deps):
    os.environ["LD_LIBRARY_PATH"] = _deps + ":" + os.environ.get("LD_LIBRARY_PATH", "")
from playwright.sync_api import sync_playwright

BASE = os.environ.get("CARD_BASE", "https://g898598-cyber.github.io/bitdeun-bible/")
SAMPLE = """() => {
  const cv = document.getElementById('cardCanvas');
  const d = cv.getContext('2d').getImageData(320,1140,440,100).data;
  let s=0,n=0,s2=0;
  for (let i=0;i<d.length;i+=4){ s+=d[i]; s2+=d[i]*d[i]; n++; }
  const m=s/n; return {mean:+m.toFixed(1), std:+Math.sqrt(s2/n-m*m).toFixed(2)};
}"""

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + "#/card?b=psa&c=91&v=1-2", wait_until="networkidle")
    page.wait_for_function("() => window.__cardMetrics && window.__cardMetrics.key", timeout=30000)
    page.wait_for_timeout(2500)
    sw1 = page.evaluate("async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? (r.active && r.active.state) : 'none'; }")
    cache1 = page.evaluate("async () => (await caches.keys()).join(',')")
    page.click('[data-act="card-bg"][data-i="5"]')
    page.wait_for_timeout(900)
    first = page.evaluate(SAMPLE)
    page.reload(wait_until="networkidle")
    page.wait_for_function("() => window.__cardMetrics && window.__cardMetrics.key", timeout=30000)
    page.wait_for_timeout(1500)
    page.click('[data-act="card-bg"][data-i="5"]')
    page.wait_for_timeout(900)
    second = page.evaluate(SAMPLE)
    caches2 = page.evaluate("async () => (await caches.keys()).join(',')")
    hasImg = page.evaluate("async () => { const c = await caches.open((await caches.keys()).find(k=>k.endsWith('-shell'))); const r = await c.match('./assets/images/card/paper-white.jpg'); return !!r; }")
    print(json.dumps({"sw": sw1, "cache_first_visit": cache1, "first_visit": first, "second_visit": second,
                      "caches": caches2, "cached_paper_white": hasImg, "errors": errs}, ensure_ascii=False, indent=1))
    br.close()
