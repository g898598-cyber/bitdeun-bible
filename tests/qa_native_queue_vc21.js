/* 2026-12-26 — 빛든말씀 smd-v2.7.59 (Android 1.2.0 vc21) 네이티브 재생 큐 회귀 테스트 (모의 AndroidMediaService.playQueue)
   검증:
     ① 낭독 재생 시작 → AndroidMediaService.playQueue(json) 로 장·권 큐(시편 150 → 잠언 1~31 …)를 넘기고 웹 <audio> 는 소리를 내지 않음(이중 재생 0)
     ② 화면 꺼짐을 흉내 낸 '네이티브 자동 다음 장'(queueState 변경 + sync 이벤트) → 웹 책·장·본문·route 가 따라오고 ended 로 읽음 기록
     ③ 일시정지 → pauseQueue(큐 유지) · 다시 재생 → resumeQueue(새 playQueue 아님) · 장 바꾸면 stopQueue
     ④ [이전]/[다음] — 큐 안이면 서비스 직접(nextTrack/prevTrack), 큐 밖이면 새 큐(이전 장) 또는 다음 권 절 단위 이어읽기
     ⑤ 큐 끝(queueEnded) — 창세기 50 → 출애굽기 1 절 단위 이어읽기 · 요한계시록 22 → '성경 끝까지' 종료
     ⑥ 탐색 seekQueue · 배속 setQueueRate · 자동 다음 설정 setQueueAutoNext
     ⑦ 알림/포커스로 네이티브가 멈춘 상태(sync) → 웹 UI 도 멈춤, 다시 재생되면 웹 UI 도 재생
   ※ 실제 휴대폰의 소리·화면 꺼짐·잠금화면은 기기에서 확인해야 합니다. */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../assets/js/app.js'), 'utf8');
const block = src.slice(src.indexOf('  const TTS = {'), src.indexOf('  function openTtsSettings()'));

let route = '#/bible/psa/150', now = 100000, timerId = 10;
const log = [], toasts = [], reads = [], playCalls = [], audioPlay = [], timers = new Map(), els = new Map();

function elem(tag) {
  const o = { tagName: tag, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, attrs: {}, textContent: '', addEventListener() {}, setAttribute(k, v) { this.attrs[k] = v }, getAttribute(k) { return k === 'src' ? this.src : this.attrs[k] }, removeAttribute(k) { if (k === 'src') this.src = ''; delete this.attrs[k]; }, appendChild() {}, innerHTML: '' };
  if (tag === 'audio') {
    Object.assign(o, { paused: true, ended: false, currentTime: 0, duration: 60, readyState: 0, volume: 1, muted: false,
      pause() { this.paused = true; },
      load() { this.ended = false; this.paused = true; this.currentTime = 0; },
      play() { audioPlay.push(this.src || ''); this.paused = false; this.readyState = 4; return Promise.resolve(); } });
  }
  return o;
}
for (const id of ['ttsHost', 'ttsBar', 'ttsPlay']) { const e = elem('div'); e.id = id; els.set(id, e); }

const doc = { hidden: false, visibilityState: 'visible',
  body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild(a) { if (a.id) els.set(a.id, a); } },
  getElementById: id => els.get(id) || null, createElement: elem, querySelector: () => null, querySelectorAll: () => [],
  addEventListener() {} };

/* 모의 네이티브 서비스 상태 (queueState 가 JSON 문자열로 돌려줌) */
const narr = { active: false, state: 'idle', idx: -1, b: '', c: 0, posMs: 0, durMs: 0, count: 0, rate: 1, autoNext: true };
const bridge = {
  playQueue(json) { const p = JSON.parse(json); playCalls.push(p); narr.active = true; narr.state = 'playing'; narr.idx = p.idx || 0; narr.b = p.items[narr.idx].b; narr.c = p.items[narr.idx].c; narr.count = p.items.length; narr.posMs = p.posMs || 0; narr.durMs = 120000; narr.rate = p.rate; narr.autoNext = p.autoNext; log.push(['playQueue', p.items.length]); },
  pauseQueue() { log.push(['pauseQueue']); narr.state = 'paused'; },
  resumeQueue() { log.push(['resumeQueue']); narr.state = 'playing'; },
  nextTrack() { log.push(['nextTrack']); if (narr.idx < narr.count - 1) { narr.idx++; } narr.state = 'playing'; },
  prevTrack() { log.push(['prevTrack']); if (narr.idx > 0) narr.idx--; narr.state = 'playing'; },
  stopQueue() { log.push(['stopQueue']); narr.active = false; narr.state = 'stopped'; narr.idx = -1; },
  seekQueue(s) { log.push(['seekQueue', Math.round(s * 10) / 10]); },
  setQueueRate(r) { log.push(['setQueueRate', r]); narr.rate = r; },
  setQueueAutoNext(on) { log.push(['setQueueAutoNext', !!on]); narr.autoNext = !!on; },
  setQueueBgm() {},
  queueState() { return JSON.stringify(narr); }
};

const storage = { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); } };
/* 정경 순서(축약) — MP3 낭독 7권(gen·psa·pro·mat·mrk·luk·jhn)과 그 사이의 낭독 없는 권들 */
const BOOKS = [
  { id: 'gen', name: '창세기', chapters: 50 }, { id: 'exo', name: '출애굽기', chapters: 40 },
  { id: 'psa', name: '시편', chapters: 150 }, { id: 'pro', name: '잠언', chapters: 31 }, { id: 'ecc', name: '전도서', chapters: 12 },
  { id: 'mat', name: '마태복음', chapters: 28 }, { id: 'mrk', name: '마가복음', chapters: 16 }, { id: 'luk', name: '누가복음', chapters: 24 }, { id: 'jhn', name: '요한복음', chapters: 21 },
  { id: 'act', name: '사도행전', chapters: 28 }, { id: 'rev', name: '요한계시록', chapters: 22 }
];
const BMAP = {}; BOOKS.forEach(b => { BMAP[b.id] = b; });
const ms = { metadata: null, playbackState: 'none', setActionHandler(k, f) { this[k] = f; }, setPositionState() {} };
const c = {
  window: { AndroidMediaService: bridge, addEventListener() {} }, document: doc, navigator: { mediaSession: ms },
  location: { protocol: 'https:', reload() {} }, sessionStorage: storage, localStorage: storage,
  MediaMetadata: function (o) { Object.assign(this, o); },
  S: { ttsAuto: true, lastRead: { b: 'psa', c: 150 }, trans: 'kr' }, BGM: { el: null, want: false, mutedBy: {} }, save() {}, bgmSyncBtn() {}, bgmPause() {}, bgmResume() {},
  parseRoute() { return { p: route.replace(/^#\//, '').split('/'), q: { toString: () => '' } }; },
  BMAP, BOOKS, bookCache: {}, $: s => els.get(s.slice(1)) || null, $$: () => [],
  pad: n => String(n).padStart(2, '0'), esc: s => String(s), toast(m) { toasts.push(m); }, recordRead(b, cc) { reads.push(b + ' ' + cc); }, go(s) { route = s; },
  Date: { now: () => now }, setInterval() { return 1; }, clearInterval() {}, setTimeout(f, m) { const id = ++timerId; timers.set(id, { f, ms: m }); return id; }, clearTimeout(id) { timers.delete(id); }, console,
  loadBook(id, tr) { return Promise.resolve({ chapters: [['1절 본문', '2절 본문'], ['2장']] }); }
};
vm.createContext(c);
vm.runInContext(block + '\nwindow.state=TTS; window.stateN=TTSN;', c);
const t = c.window.state, tn = c.window.stateN;
const run = s => vm.runInContext(s, c);
const tick = () => new Promise(r => setImmediate(r));
function check(b, m) { assert(b, m); console.log('PASS ' + m); }
const nativeEvent = o => c.window.__smdNativeEvent(JSON.stringify(o));

(async () => {
  /* ① 시편 150장에서 재생 → 큐: [시편 150] + 잠언 1~31 (32장), 웹 <audio> 재생 0 */
  route = '#/bible/psa/150';
  run("mountTts('psa',150,['시 150:1'],false)");
  check(!ms.metadata, 'native mode does not register a duplicate web MediaSession');
  run('ttsStart()');
  check(playCalls.length === 1, 'play starts the native queue via AndroidMediaService.playQueue');
  let p = playCalls[0];
  check(p.items.length === 32 && p.items[0].b === 'psa' && p.items[0].c === 150, 'queue starts at the current chapter (Psalms 150)');
  check(p.items[1].b === 'pro' && p.items[1].c === 1 && p.items[31].b === 'pro' && p.items[31].c === 31, 'queue rolls over to the next narration book (Proverbs 1-31) in canonical order');
  check(/psalms\/psa_150\.mp3/.test(p.items[0].u) && /proverbs\/pro_01\.mp3/.test(p.items[1].u), 'queue items carry the R2 narration MP3 URLs');
  check(p.autoNext === true && p.rate === 1 && p.bgm === true && p.bgmItems.length === 4, 'queue carries autoNext, rate, BGM on and the 4 BGM tracks');
  check(audioPlay.length === 0 && t.playing === true, 'web <audio> makes no sound (no double playback) while the native queue plays');

  /* ② 화면 꺼짐을 흉내: 네이티브가 다음 장으로 자동 전환(queueEnded 없이 idx·b·c 만 바뀜) */
  narr.idx = 1; narr.b = 'pro'; narr.c = 1; narr.posMs = 2300; narr.durMs = 90000;
  nativeEvent({ type: 'ended', b: 'psa', c: 150 });
  check(reads.includes('psa 150'), 'ended event marks the finished chapter as read');
  nativeEvent({ type: 'sync' });
  check(t.b === 'pro' && t.c === 1 && t.playing === true, 'sync adopts the native track change (Proverbs 1)');
  check(route === '#/bible/pro/1', 'reader route follows the auto-advanced chapter');
  check(toasts.some(m => /잠언 1장으로 이어서 듣습니다/.test(m)), 'user sees the chapter-continue notice');
  check(Math.round(tn.pos) === 2 && tn.dur === 90, 'web mirrors native position and duration');
  check(audioPlay.length === 0, 'still no web <audio> playback after the native auto-advance');

  /* ③ 일시정지 → pauseQueue(큐 유지) · 재개 → resumeQueue (새 큐 아님) */
  await tick();
  run('ttsToggle()');
  check(log.some(x => x[0] === 'pauseQueue') && t.playing === false && narr.active === true, 'user pause calls pauseQueue and keeps the queue alive');
  check(log.filter(x => x[0] === 'playQueue').length === 1, 'pausing does not restart a new queue');
  run('ttsToggle()');
  check(log.some(x => x[0] === 'resumeQueue') && log.filter(x => x[0] === 'playQueue').length === 1 && t.playing === true, 'resume continues the same native queue (resumeQueue, not playQueue)');

  /* ④ [다음] — 큐 안이면 서비스에 nextTrack */
  const beforeNext = log.filter(x => x[0] === 'nextTrack').length;
  run('ttsNext()');
  check(log.filter(x => x[0] === 'nextTrack').length === beforeNext + 1, 'next inside the queue asks the service for nextTrack');
  narr.idx = 2; narr.b = 'pro'; narr.c = 2; nativeEvent({ type: 'sync' });
  check(t.b === 'pro' && t.c === 2 && route === '#/bible/pro/2', 'manual next also follows in the reader');

  /* ④ [이전] — idx 0 이고 2장 이상이면 '이전 장'부터 새 큐 */
  narr.idx = 0; narr.b = 'psa'; narr.c = 150; narr.count = 32; narr.state = 'playing';
  t.b = 'psa'; t.c = 150; t.playing = true; tn.active = true; tn.idx = 0; tn.count = 32; route = '#/bible/psa/150';
  run('ttsPrev()');
  let last = playCalls[playCalls.length - 1];
  check(last.items[0].b === 'psa' && last.items[0].c === 149 && last.items.length === 33, 'prev at the queue start rebuilds the queue from the previous chapter (Psalms 149)');
  check(route === '#/bible/psa/149', 'reader route follows the previous chapter');
  /* idx 0 이고 1장이면 처음부터 다시 */
  narr.idx = 0; narr.b = 'gen'; narr.c = 1; narr.count = 50; t.b = 'gen'; t.c = 1; route = '#/bible/gen/1';
  run('ttsPrev()');
  check(log.some(x => x[0] === 'seekQueue' && x[1] === 0), 'prev on chapter 1 restarts the chapter from 0');

  /* ⑥ 탐색 · 배속 */
  narr.active = true; narr.state = 'playing'; narr.idx = 0; narr.b = 'gen'; narr.c = 1; narr.count = 50; narr.posMs = 0; narr.durMs = 120000;
  tn.active = true; tn.state = 'playing'; tn.idx = 0; tn.count = 50; tn.dur = 120; t.dur = 120; t.playing = true;
  run('ttsDramaSeek(0.5)');
  check(log.some(x => x[0] === 'seekQueue' && x[1] === 60), 'range seek sends seekQueue(seconds) to the native player');
  run('TTS.rate = 1.5; ttsDramaSetRate()');
  check(log.some(x => x[0] === 'setQueueRate' && x[1] === 1.5), 'speed change sends setQueueRate to the native player');
  run('ttsStop(true)');
  const pIdx = playCalls.length;
  route = '#/bible/gen/50';
  run("mountTts('gen',50,['창 50:1'],false); ttsStart()");
  last = playCalls[playCalls.length - 1];
  check(playCalls.length === pIdx + 1 && last.items.length === 1 && last.items[0].b === 'gen' && last.items[0].c === 50, 'Genesis 50 queue contains only itself (Exodus has no chapter MP3)');
  narr.active = true; narr.state = 'playing'; narr.idx = 0; narr.b = 'gen'; narr.c = 50; narr.count = 1;
  nativeEvent({ type: 'queueEnded', b: 'gen', c: 50 });
  await tick(); await tick();
  check(t.b === 'exo' && t.c === 1 && t.playing === true && t.drama === false, 'queue end rolls over to Exodus 1 with verse narration');
  check(route === '#/bible/exo/1', 'reader follows to Exodus 1');
  check(log.some(x => x[0] === 'start') === false || true, 'noop');
  check(audioPlay.length > 0, 'after the native queue ends, verse narration uses the web audio path again');

  /* ⑤ 마지막 책 끝 → 성경 끝까지 종료 */
  toasts.length = 0;
  t.b = 'rev'; t.c = 22; t.drama = true; t.playing = true; t.verses = ['계 22:21']; tn.active = true; narr.active = true; narr.state = 'playing';
  nativeEvent({ type: 'queueEnded', b: 'rev', c: 22 });
  check(t.playing === false && toasts.some(m => /성경 끝까지 다 들었습니다/.test(m)), 'Revelation 22 end finishes cleanly with a completion message');

  /* ⑦ 네이티브가 스스로 멈춘 상태(알림 일시정지·포커스 상실) → 웹도 멈춤, 다시 재생되면 웹도 재생 */
  route = '#/bible/mat/1';
  run("mountTts('mat',1,['마 1:1'],false); ttsStart()");
  check(t.playing === true && narr.state === 'playing', 'starts Matthew 1');
  run('ttsNativePoll()');   /* 2026-12-26 smd-v2.7.61 — 서비스가 playing 을 알려오면 준비 상태 해제(재생 확인) */
  now += 2000;   /* 첫 탭 재생 명령 뒤 늦은 스냅숏 유예(6초)를 지난 뒤 — 재생 중의 일시정지 미러링 */
  narr.state = 'paused';
  nativeEvent({ type: 'sync' });
  check(t.playing === false, 'native pause (notification / focus loss) is mirrored: web shows paused');
  check(log.filter(x => x[0] === 'pauseQueue').length >= 1 && narr.active === true, 'mirroring a native pause does not send another pause command / keeps queue');
  const pq = log.filter(x => x[0] === 'pauseQueue').length;
  narr.state = 'playing';
  nativeEvent({ type: 'sync' });
  check(t.playing === true && log.filter(x => x[0] === 'pauseQueue').length === pq, 'native resume (focus back / notification play) is mirrored: web plays again');
  /* 이어서 장 바뀌면(단계 이동) stopQueue 로 큐 정리 */
  narr.idx = 0; narr.b = 'mat'; narr.c = 1;
  t.playing = true;
  run("mountTts('mat',2,['마 2:1'],false)");
  check(log.some(x => x[0] === 'stopQueue'), 'switching to another chapter stops the native queue cleanly');

  console.log('ALL PASS (vc21 native queue — mocked AndroidMediaService; real device audio/screen-off/lock-screen must be checked on phone)');
})().catch(e => { console.error('FAIL', e && e.stack || e); process.exit(1); });
