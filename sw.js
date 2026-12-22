/* 빛든말씀 서비스워커 — 셸은 캐시 우선, 성경 본문은 최신 우선(백그라운드 갱신) */
const VERSION = 'smd-v2.7.10';
const SHELL = VERSION + '-shell';
const DATA = VERSION + '-data';

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './assets/css/app.css?v=33',
  './assets/js/books.js?v=1',
  './assets/js/data.js?v=4',
  './assets/js/commentary-ot.js?v=1',
  './assets/js/commentary-nt.js?v=1',
  './assets/js/heroes.js?v=1',
  './assets/js/card.js?v=25',
  './assets/js/news.js?v=9'
  ,'./assets/js/extra.js?v=7',
  './assets/js/app.js?v=44',
  './assets/js/library-classic1.js?v=2',
  './assets/js/library-classic2.js?v=2',
  './assets/js/library-devotion.js?v=2',
  './assets/js/library-heroes1.js?v=2',
  './assets/js/library-heroes2.js?v=2',
  './assets/js/library-imported.js?v=2',
  './assets/images/books/vol3-cover.jpg',
  './assets/images/books/vol4-cover.jpg',
  './assets/images/books/vol5-cover.jpg',
  './assets/images/books/vol6-cover.jpg',
  './assets/images/books/vol7-cover.jpg',
  './assets/images/books/vol8-cover.jpg',
  './assets/images/books/vol9-cover.jpg',
  './assets/images/books/vol10-cover.jpg',
  './assets/images/books/vol11-cover.jpg',
  './assets/images/books/vol12-cover.jpg',
  './assets/images/books/xmas-kit-cover.jpg',
  './assets/fonts/EastSeaDokdo.woff2',
  './assets/fonts/NanumBrushScript.woff2',
  './assets/fonts/Jua.woff2',
  './assets/images/card/deco-spray.png',
  './assets/images/card/deco-sprig.png',
  './assets/images/card/deco-heart.png',
  './assets/images/card/deco-cross.png',
  './assets/images/card/paper.jpg',
  './assets/images/card/paper-white.jpg',
  './assets/images/card/seal-bitdeun.png',
  './assets/images/alps/alps-1.jpg',
  './assets/images/alps/alps-2.jpg',
  './assets/images/alps/alps-3.jpg',
  './assets/images/alps/alps-4.jpg',
  './assets/images/alps/alps-5.jpg',
  './assets/images/icon-192.png',
  './assets/images/icon-512.png',
  './assets/images/og-share.png',
  './assets/images/books/vol1-cover.jpg',
  './assets/images/books/vol2-cover.jpg',
  './assets/images/favicon-64.png',
  './assets/images/logo-mark.png',
  './assets/images/family/family-pray.jpg',
  './assets/images/family/senior-reading.jpg',
  './assets/images/family/mission-walk.jpg',
  './assets/images/stickers/faith-sheep.svg',
  './assets/images/stickers/grace-heart.svg',
  './assets/images/stickers/news-sprout.svg',
  './assets/images/stickers/mission-plane.svg',
  './assets/images/stickers/search-book.svg',
  './assets/images/stickers/card-flower.svg',
  './assets/images/stickers/home-heart.svg',
  './assets/images/stickers/quiz-medal.svg',
  './privacy.html',
  './data/index.json',
  './data/today.json',
  './data/moods.json'
];

const CORE_BOOKS = ['psa', 'jhn', 'rom', 'gen', 'pro', 'mat', 'php', 'isa'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await Promise.all(SHELL_FILES.map(async url => {
      try { await cache.add(new Request(url, { cache: 'reload' })); } catch (e) { /* 개별 실패는 무시 */ }
    }));
    const dcache = await caches.open(DATA);
    await Promise.all(CORE_BOOKS.map(async id => {
      try { await dcache.add(new Request(`./data/bible/${id}.json`, { cache: 'reload' })); } catch (e) {}
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('smd-') && !k.startsWith(VERSION)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 배경음악 파일은 Range 요청을 쓰므로 캐시를 거치지 않고 그대로 보냅니다
  if (url.pathname.includes('/assets/audio/')) return;

  // 성경 음성(TTS) 중계: 구글 음성은 다른 사이트 주소(Referer)가 붙으면 거절하므로,
  // 서비스워커가 Referer 없이 받아 그대로 오디오로 돌려줍니다.
  if (url.pathname.endsWith('/tts')) {
    const q = url.searchParams.get('q') || '';
    event.respondWith((async () => {
      const target = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ko&q=' + encodeURIComponent(q);
      try {
        const res = await fetch(target, { mode: 'no-cors', referrerPolicy: 'no-referrer', cache: 'no-store' });
        if (res && (res.ok || res.type === 'opaque')) return res;
      } catch (e) { /* 아래에서 실패 응답 */ }
      return new Response('', { status: 502 });
    })());
    return;
  }

  // 성경 본문: 캐시 먼저 보여 주고 조용히 갱신
  if (url.pathname.includes('/data/bible/')) {
    event.respondWith((async () => {
      const cache = await caches.open(DATA);
      const cached = await cache.match(req);
      const network = fetch(req).then(res => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => null);
      return cached || (await network) || new Response('', {status: 503});
    })());
    return;
  }

  // 화면 이동: 네트워크 우선, 실패하면 캐시된 index
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const cache = await caches.open(SHELL);
        cache.put('./index.html', res.clone());
        return res;
      } catch (e) {
        return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // 그 밖의 동일 출처 자원: 캐시 우선 + 갱신
  event.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) {
      fetch(req).then(res => { if (res && res.ok) caches.open(SHELL).then(c => c.put(req, res)); }).catch(() => {});
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) { const c = await caches.open(SHELL); c.put(req, res.clone()); }
      return res;
    } catch (e) {
      return new Response('', { status: 504 });
    }
  })());
});
