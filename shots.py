from playwright.sync_api import sync_playwright
url='https://g898598-cyber.github.io/bitdeun-bible/#/news'
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,w,dsf in [('m390',390,2),('d1280',1280,1)]:
        pg=b.new_page(viewport={'width':w,'height':900}, device_scale_factor=dsf)
        pg.goto(url, wait_until='networkidle')
        pg.wait_for_selector('.news.has-thumb', timeout=20000)
        pg.wait_for_timeout(1200)
        pg.screenshot(path=f'_live_news_{name}.png')
        pg.screenshot(path=f'_live_news_{name}_full.png', full_page=True)
        # element shots
        els=pg.query_selector_all('.news.has-thumb')
        for i,e in enumerate(els,1):
            e.screenshot(path=f'_live_card{i}_{name}.png')
        pg.close()
    b.close()
print('done')
