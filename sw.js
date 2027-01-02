/* 빛든말씀 서비스워커 — 화면·스크립트·스타일은 최신 우선(no-store), 무거운 자산은 캐시 우선 + 백그라운드 갱신 */
const VERSION = 'smd-v2.7.158';
const SHELL = VERSION + '-shell';
const DATA = VERSION + '-data';

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './assets/css/app.css?v=74',
  './assets/js/books.js?v=1',
  './assets/js/data.js?v=4',
  './assets/js/commentary-ot.js?v=1',
  './assets/js/commentary-nt.js?v=1',
  './assets/js/heroes.js?v=1',
  './assets/js/card.js?v=27',
  './assets/js/news.js?v=15'
  ,'./assets/js/extra.js?v=9',
  './assets/js/share.js?v=6',
  './assets/js/app.js?v=163',
  './assets/js/library-classic1.js?v=9',
  './assets/js/library-classic2.js?v=8',
  './assets/js/library-devotion.js?v=8',
  './assets/js/library-heroes1.js?v=7',
  './assets/js/library-heroes2.js?v=8',
  './assets/js/library-imported.js?v=7',
  './assets/js/library-creative.js?v=10',
  './assets/images/library/cover-title2/lib-kempis.webp',
  './assets/images/library/cover-title2/lib-muller.webp',
  './assets/images/library/cover-title2/lib-spurgeon.webp',
  './assets/images/library/cover-title2/lib-moody.webp',
  './assets/images/library/cover-title2/lib-torrey.webp',
  './assets/images/library/cover-title2/lib-ahn.webp',
  './assets/images/library/cover-title2/lib-taylor.webp',
  './assets/images/library/cover-title2/lib-carey.webp',
  './assets/images/library/cover-title2/es-yoon-dongju.webp',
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
  './assets/fonts/Gaegu-Regular.ttf',
  './assets/fonts/pretendard/pretendardvariable-dynamic-subset.css',
  './assets/fonts/notoserifkr/notoserifkr-dynamic-subset.css',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.0.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.1.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.2.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.3.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.4.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.5.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.6.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.7.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.8.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.9.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.10.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.11.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.12.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.13.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.14.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.15.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.16.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.17.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.18.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.19.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.20.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.21.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.22.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.23.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.24.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.25.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.26.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.27.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.28.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.29.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.30.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.31.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.32.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.33.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.34.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.35.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.36.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.37.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.38.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.39.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.40.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.41.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.42.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.43.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.44.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.45.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.46.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.47.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.48.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.49.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.50.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.51.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.52.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.53.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.54.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.55.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.56.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.57.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.58.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.59.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.60.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.61.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.62.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.63.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.64.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.65.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.66.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.67.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.68.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.69.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.70.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.71.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.72.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.73.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.74.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.75.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.76.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.77.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.78.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.79.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.80.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.81.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.82.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.83.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.84.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.85.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.86.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.87.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.88.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.89.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.90.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.91.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.92.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.93.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.94.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.95.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.96.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.97.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.98.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.99.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.100.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.101.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.102.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.103.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.104.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.105.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.106.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.107.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.108.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.109.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.110.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.111.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.112.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.113.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.114.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.115.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.116.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.117.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.118.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.119.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.120.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.121.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.122.woff2',
  './assets/fonts/notoserifkr/NotoSerifKR.subset.123.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.0.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.1.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.2.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.3.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.4.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.5.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.6.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.7.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.8.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.9.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.10.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.11.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.12.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.13.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.14.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.15.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.16.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.17.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.18.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.19.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.20.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.21.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.22.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.23.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.24.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.25.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.26.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.27.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.28.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.29.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.30.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.31.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.32.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.33.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.34.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.35.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.36.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.37.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.38.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.39.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.40.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.41.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.42.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.43.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.44.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.45.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.46.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.47.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.48.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.49.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.50.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.51.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.52.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.53.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.54.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.55.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.56.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.57.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.58.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.59.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.60.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.61.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.62.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.63.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.64.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.65.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.66.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.67.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.68.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.69.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.70.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.71.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.72.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.73.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.74.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.75.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.76.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.77.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.78.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.79.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.80.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.81.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.82.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.83.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.84.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.85.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.86.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.87.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.88.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.89.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.90.woff2',
  './assets/fonts/pretendard/PretendardVariable.subset.91.woff2',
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
  './assets/images/news/dom-01-rice-sharing.webp',
  './assets/images/news/dom-02-seongtan-light.webp',
  './assets/images/news/dom-03-seongtan-message.webp',
  './assets/images/news/dom-04-yusan-heritage.webp',
  './assets/images/news/dom-05-sahoe-presser.webp',
  './assets/images/news/dom-06-nanum-redkettle.webp',
  './assets/images/news/dom-07-seongtan-humility.webp',
  './assets/images/news/dom-08-malsseum-seminar.webp',
  './assets/images/news/dom-09-seongtan-stage.webp',
  './assets/images/news/dom-10-seongtan-love.webp',
  './assets/images/news/dom-11-nanum-smallchurch.webp',
  './assets/images/news/dom-12-seongtan-advent.webp',
  './assets/images/news/dom-13-gido-radio.webp',
  './assets/images/news/dom-14-tonggye-population.webp',
  './assets/images/news/dom-15-tonggye-youth.webp',
  './assets/images/news/dom-16-gyohoe-leaders.webp',
  './assets/images/news/dom-17-tennews.webp',
  './assets/images/news/dom-18-birthday-cafe.webp',
  './assets/images/news/mag-01-jan2027.webp',
  './assets/images/news/mag-02-dec2026.webp',
  './assets/images/news/mag-03-nov2026.webp',
  './assets/images/news/world-01-prayer.webp',
  './assets/images/news/world-02-mozambique.webp',
  './assets/images/news/world-03-china-regulation.webp',
  './assets/images/news/world-04-gido-beijing.webp',
  './assets/images/news/world-05-bethlehem-nativity.webp',
  './assets/images/news/world-06-iran-graveyard.webp',
  './assets/images/news/world-07-vom-boxes.webp',
  './assets/images/news/world-08-pew-africa.webp',
  './assets/images/news/world-09-ebola-congo.webp',
  './assets/images/news/world-10-europe-attacks.webp',
  './assets/images/news/world-11-turkey-missionaries.webp',
  './assets/images/news/world-12-jordan-law.webp',,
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
    /* 이전 버전 빛든말씀 캐시는 전부 삭제 (SHELL·DATA 말고, 같은 주소의 다른 앱 캐시는 건드리지 않음) */
    const keys = await caches.keys();
    const oldKeys = keys.filter(k => k.startsWith('smd-') && k !== SHELL && k !== DATA);
    await Promise.all(oldKeys.map(k => caches.delete(k)));
    await self.clients.claim();
    /* 이전 버전에서 올라온 경우: 이미 열려 있던 화면(옛 버전을 띄워 둔 창)도 새 버전으로 자동 전환.
       첫 설치(oldKeys 없음)에는 새로고침하지 않습니다.
       (navigate() 결과를 기다리면 활성화가 끝나지 않아 이동이 막히므로 호출만 하고 기다리지 않음) */
    if (oldKeys.length) {
      try {
        const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const c of wins) {
          try {
            /* 2026-12-27 · smd-v2.7.69 — 지금 소리를 듣고 있는 창(성경 낭독·도서관 오디오북)이면 곧바로 새로고침하지 않습니다.
               그 창은 듣기를 멈추면 페이지가 스스로 새 버전으로 옮겨 갑니다. (재생 도중 reload 로 소리가 끊기지 않게) */
            let busy = false;
            try {
              busy = await new Promise(res => {
                let done = false;
                const fin = v => { if (!done) { done = true; res(v); } };
                const mc = new MessageChannel();
                mc.port1.onmessage = e => fin(!!(e.data && e.data.playing));
                c.postMessage({ type: 'smd-sw-busy?' }, [mc.port2]);
                setTimeout(() => fin(false), 300);
              });
            } catch (e) { busy = false; }
            if (!busy) c.navigate(c.url).catch(() => {});
          } catch (e) { /* 개별 실패는 무시 */ }
        }
      } catch (e) { /* 화면 전환 실패는 무시 */ }
    }
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 배경음악 파일은 Range 요청을 쓰므로 캐시를 거치지 않고 그대로 보냅니다
  if (url.pathname.includes('/assets/audio/')) return;
  // Range 요청(오디오 탐색·R2 스트리밍)은 캐시를 거치지 않고 그대로 보냅니다
  if (req.headers.has('range')) return;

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

  // 화면 이동(navigate) · index.html · .js · .css: 네트워크 우선(cache: 'no-store' → HTTP 캐시도 무시),
  // 실패(오프라인)할 때만 캐시 폴백. 성공 응답은 새 캐시에 저장합니다.
  const isNavigate = req.mode === 'navigate';
  const isAppCode = isNavigate || /\.(?:js|css)$/i.test(url.pathname) || /\/index\.html$/i.test(url.pathname);
  if (isAppCode) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL);
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok) {
          try { await cache.put(isNavigate ? './index.html' : req, res.clone()); } catch (e) { /* 저장 실패는 무시 */ }
        }
        return res;
      } catch (e) {
        const hit = isNavigate
          ? (await cache.match('./index.html')) || (await cache.match('./')) || (await caches.match(req))
          : await cache.match(req);
        return hit || new Response('', { status: isNavigate ? 503 : 504 });
      }
    })());
    return;
  }

  // 그 밖의 동일 출처 자원(폰트 woff2·이미지·성경 JSON 등): 캐시 우선 + 백그라운드 갱신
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
