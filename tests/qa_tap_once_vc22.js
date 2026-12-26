/* 2026-12-26 — 빛든말씀 smd-v2.7.60 "플레이 버튼 첫 탭에 바로 재생" 회귀 테스트 (모의 브리지·모의 미디어)
   대표님 리포트(#91092): "플레이 버튼 누르니 세번째 먹혀. 처음에 바로 누르고 듣기가 안돼"
   원인: 첫 탭 → 낭독 MP3 를 불러오는 중(아직 소리 전) → 두 번째 탭이 ttsToggle 에서 '일시정지'로 켜지고
         → 세 번째 탭에서야 다시 재생(resume) → 소리가 남.
   검증:
     ① (vc21 네이티브 큐) 첫 탭 즉시 playQueue 1회 · '낭독 불러오는 중…' 표시 · 준비 중 두 번째·세 번째 탭은 pauseQueue 0회
     ② 준비 완료(queueState playing) → '불러오는 중' 해제, 재생 표시. 그 뒤 탭은 정상 일시정지(pauseQueue)/재개(resumeQueue)
     ③ 첫 탭 직후 서비스가 아직 명령을 처리하기 전의 늦은 스냅숏(active:false·paused)이 와도 재생 UI 를 되돌리지 않음(1.5초 유예)
     ④ (vc20 웹 <audio> 경로) 불러오는 동안의 두 번째 탭은 pause() 를 부르지 않음 · onplaying 뒤 탭은 정상 일시정지
     ⑤ 빠른 연속 탭(같은 순간 2번) → playQueue 1회만
   ※ 실제 휴대폰의 소리·잠금화면은 기기에서 확인해야 합니다. */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../assets/js/app.js'), 'utf8');
const block = src.slice(src.indexOf('  const TTS = {'), src.indexOf('  function openTtsSettings()'));

function makeEl(id) {
  const cls = new Set();
  return { id, style: {}, dataset: {}, attrs: {}, textContent: '', innerHTML: '',
    classList: { add: k => cls.add(k), remove: k => cls.delete(k), toggle: (k, on) => { if (on === undefined) { cls.has(k) ? cls.delete(k) : cls.add(k); } else if (on) cls.add(k); else cls.delete(k); }, contains: k => cls.has(k) },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return k === 'src' ? this.src : this.attrs[k]; },
    removeAttribute(k) { if (k === 'src') this.src = ''; delete this.attrs[k]; }, appendChild() {}, addEventListener() {} };
}

/* ── ① ② ③ ⑤ vc21 네이티브 큐 모의 ───────────────────────────── */
function nativeSandbox() {
  let now = 100000, log = [], playCalls = 0;
  const els = new Map();
  for (const id of ['ttsHost', 'ttsBar', 'ttsPlay', 'ttsNow']) els.set(id, makeEl(id));
  const narr = { active: false, state: 'idle', idx: -1, b: '', c: 0, posMs: 0, durMs: 0, count: 0, rate: 1, autoNext: true };
  const bridge = {
    playQueue(json) { playCalls++; log.push(['playQueue']); const p = JSON.parse(json); narr.active = true; narr.state = 'preparing'; narr.idx = 0; narr.b = p.items[0].b; narr.c = p.items[0].c; narr.count = p.items.length; },
    pauseQueue() { log.push(['pauseQueue']); narr.state = 'paused'; },
    resumeQueue() { log.push(['resumeQueue']); narr.state = 'playing'; },
    nextTrack() {}, prevTrack() {}, stopQueue() { log.push(['stopQueue']); narr.active = false; narr.state = 'stopped'; },
    seekQueue() {}, setQueueRate() {}, setQueueAutoNext() {}, setQueueBgm() {},
    queueState() { return JSON.stringify(narr); }
  };
  const BOOKS = [{ id: 'psa', name: '시편', chapters: 150 }, { id: 'pro', name: '잠언', chapters: 31 }];
  const BMAP = {}; BOOKS.forEach(b => BMAP[b.id] = b);
  const storage = { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); } };
  const ms = { metadata: null, playbackState: 'none', setActionHandler(k, f) { this[k] = f; }, setPositionState() {} };
  const doc = { hidden: false, visibilityState: 'visible', body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild(a) { if (a.id && !els.has(a.id)) els.set(a.id, a); } },
    getElementById: id => els.get(id) || null, createElement: makeEl, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const c = { window: { AndroidMediaService: bridge, addEventListener() {} }, document: doc, navigator: { mediaSession: ms }, location: { protocol: 'https:', reload() {} },
    sessionStorage: storage, localStorage: storage, MediaMetadata: function (o) { Object.assign(this, o); },
    S: { ttsAuto: true, lastRead: { b: 'psa', c: 23 }, trans: 'kr' }, BGM: { el: null, want: false, mutedBy: {} }, save() {}, bgmSyncBtn() {}, bgmPause() {}, bgmResume() {},
    parseRoute() { return { p: ['bible', 'psa', '23'], q: { toString: () => '' } }; }, BMAP, BOOKS, bookCache: {}, $: s => els.get(s.slice(1)) || null, $$: () => [],
    pad: n => String(n).padStart(2, '0'), esc: s => String(s), toast() {}, recordRead() {}, go() {}, bgmPause() {},
    Date: { now: () => now }, setInterval() { return 1; }, clearInterval() {}, setTimeout() { return 1; }, clearTimeout() {}, console: { log() {}, warn() {}, error() {} },
    loadBook() { return Promise.resolve({ chapters: [['시 23:1'], ['2장']] }); } };
  vm.createContext(c);
  vm.runInContext(block + '\nwindow.state=TTS; window.stateN=TTSN;', c);
  return { c, els, log, narr, run: s => vm.runInContext(s, c), advance: ms => { now += ms; }, playCalls: () => playCalls,
    t: c.window.state, tn: c.window.stateN };
}
function check(b, m) { assert(b, m); console.log('PASS ' + m); }

/* ── ① 네이티브 큐: 첫 탭 → 불러오는 중 → 두 번째·세 번째 탭은 일시정지가 아님 ── */
{
  const s = nativeSandbox();
  s.run("mountTts('psa',23,['시 23:1'],false)");
  s.run('ttsStart()');
  const nowEl = s.els.get('ttsNow'), bar = s.els.get('ttsBar');
  check(s.playCalls() === 1 && s.t.playing === true, '①-1 첫 탭: playQueue 1회 · 재생 의도(true)');
  check(s.tn.state === 'preparing' && s.t.starting === true, '①-2 첫 탭 직후 상태 = 준비 중(preparing·starting)');
  check(/불러오는 중/.test(nowEl.textContent), "①-3 첫 탭 직후 즉시 '낭독 불러오는 중…' 안내: " + JSON.stringify(nowEl.textContent));
  check(bar.classList.contains('tts-loading'), '①-4 플레이어 바에 tts-loading(맥동) 표시');
  s.run('ttsToggle()');   /* 두 번째 탭 — 아직 소리 나기 전 */
  s.run('ttsToggle()');   /* 세 번째 탭 */
  check(s.log.filter(x => x[0] === 'pauseQueue').length === 0, '①-5 준비 중 두 번째·세 번째 탭 → pauseQueue 0회 (탭이 켜지지 않음)');
  check(s.log.filter(x => x[0] === 'resumeQueue').length === 0 && s.playCalls() === 1, '①-6 새 재생/재개 호출 없음 — 첫 탭 하나로 계속 준비');
  check(s.t.playing === true && /불러오는 중/.test(nowEl.textContent), '①-7 화면은 계속 재생·불러오는 중 상태 유지');

  /* ── ② 준비 완료 → 자동으로 재생 상태 ── */
  s.narr.state = 'playing'; s.narr.durMs = 180000; s.narr.posMs = 250;
  s.advance(300); s.run('ttsNativePoll()');
  check(s.tn.state === 'playing' && s.t.starting === false, '②-1 서비스가 playing 알리면 준비 상태 해제');
  s.run('ttsSyncNow()');
  check(!/불러오는 중/.test(nowEl.textContent) && !bar.classList.contains('tts-loading'), '②-2 "불러오는 중" 안내·맥동 해제');
  check(s.t.playing === true, '②-3 소리 시작 후에도 재생 상태 유지(추가 탭 없이)');
  s.run('ttsToggle()');
  check(s.log.filter(x => x[0] === 'pauseQueue').length === 1 && s.t.playing === false, '②-4 재생이 시작된 뒤의 탭은 정상 일시정지(pauseQueue 1회)');
  s.run('ttsToggle()');
  check(s.log.filter(x => x[0] === 'resumeQueue').length === 1 && s.t.playing === true, '②-5 다시 누르면 resumeQueue 로 이어 듣기');

  /* ── ③ 늦은 스냅숏 유예 ── */
  s.advance(100); s.narr.state = 'paused';   /* resumeQueue 를 보낸 직후, 서비스가 아직 반영 전인 paused 스냅숏 */
  s.run('ttsNativePoll()');
  check(s.t.playing === true, '③-1 재개 직후 1.5초 안의 늦은 paused 스냅숏은 무시(UI 유지)');
  /* smd-v2.7.61 — 소리 나기 전(pending) 유예는 6초로 늘리고, 6초가 지나도 서비스가 반응하지 않으면 명령을 한 번 더 보냄 */
  const rq0 = s.log.filter(x => x[0] === 'resumeQueue').length;
  s.advance(2500); s.narr.state = 'paused'; s.run('ttsNativePoll()');
  check(s.t.playing === true, '③-1b 2.6초의 paused 스냅숏도 아직 무시(서비스 기동이 늦은 경우 — 첫 탭 유지)');
  s.advance(4000); s.narr.state = 'paused'; s.run('ttsNativePoll()');
  check(s.t.playing === true && s.log.filter(x => x[0] === 'resumeQueue').length === rq0 + 1, '③-2 6초가 지나도 반응이 없으면 resumeQueue 를 한 번 더 보냄(UI 는 재생 유지)');
  s.advance(6500); s.narr.state = 'paused'; s.run('ttsNativePoll()');
  check(s.t.playing === false, '③-2b 재시도까지 끝내 반응이 없으면 그때 paused 스냅숏을 정상 반영(알림 일시정지 미러링)');
  s.narr.state = 'playing'; s.run('ttsNativePoll()');
  check(s.t.playing === true, '③-3 네이티브 재개도 정상 반영');
  s.run('ttsStop(true)');
  s.narr.active = false; s.narr.state = 'stopped';
  s.run("mountTts('psa',24,['시 24:1'],false); ttsStart()");   /* 새 재생 — 서비스는 아직 이전 스냅숏(active:false) */
  s.narr.active = false; s.advance(200); s.run('ttsNativePoll()');
  check(s.t.playing === true && s.tn.active === true, '③-4 첫 탭 직후의 늦은 active:false 스냅숏도 재생 UI 를 되돌리지 않음');
  s.advance(3000); s.run('ttsNativePoll()');
  check(s.t.playing === true && s.playCalls() >= 1, '③-4b 3.2초가 지나도 active:false 여도 아직 기다림(첫 탭 유지)');
  s.narr.active = true; s.narr.state = 'preparing'; s.advance(300); s.run('ttsNativePoll()');
  s.narr.state = 'playing'; s.advance(300); s.run('ttsNativePoll()');
  check(s.tn.state === 'playing' && s.t.starting === false, '③-5 이어서 preparing → playing 으로 정상 진행');

  /* ── ⑤ 빠른 연속 탭(같은 순간) ── */
  s.run('ttsStop(true)'); s.narr.active = false; s.narr.state = 'stopped';
  const before = s.playCalls();
  s.run("mountTts('psa',25,['시 25:1'],false); ttsStart(); ttsToggle(); ttsToggle();");
  check(s.playCalls() === before + 1 && s.log.filter(x => x[0] === 'pauseQueue').length === 1, '⑤ 같은 순간 연속 탭 → playQueue 1회 · 뒤따른 탭은 일시정지로 새지 않음');
}

/* ── ④ vc20 웹 <audio> 경로: 불러오는 동안의 두 번째 탭은 pause() 금지 ── */
{
  let now = 100000, log = [];
  const els = new Map();
  for (const id of ['ttsHost', 'ttsBar', 'ttsPlay', 'ttsNow']) els.set(id, makeEl(id));
  function elem(tag) {
    const o = makeEl(tag);
    if (tag === 'audio') Object.assign(o, { paused: true, ended: false, currentTime: 0, duration: 0, readyState: 0, volume: 1, muted: false,
      pause() { log.push(['pause', this.id]); this.paused = true; },
      load() { log.push(['load', this.id]); this.ended = false; this.paused = true; this.readyState = 0; this.currentTime = 0; },
      play() { log.push(['play', this.id]); return Promise.resolve(); } });   /* 실제 브라우저처럼 'playing' 은 비동기로 온다 */
    return o;
  }
  for (const id of ['ttsHost', 'ttsBar', 'ttsPlay', 'ttsNow']) els.set(id, elem(id));
  const doc = { hidden: false, visibilityState: 'visible', body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild(a) { if (a.id && !els.has(a.id)) els.set(a.id, a); } },
    getElementById: id => els.get(id) || null, createElement: elem, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const bridge = {}; for (const k of ['start', 'update', 'pause', 'pauseExternal', 'resume', 'stop']) bridge[k] = (...a) => log.push(['native', k]);
  bridge.isRunning = () => true;
  const ms = { metadata: null, playbackState: 'none', setActionHandler(k, f) { this[k] = f; }, setPositionState() {} };
  const storage = { getItem() { return null; }, setItem() {} };
  const BOOKS = [{ id: 'psa', name: '시편', chapters: 150 }];
  const BMAP = { psa: BOOKS[0] };
  const c = { window: { AndroidMediaService: bridge, addEventListener() {} }, document: doc, navigator: { mediaSession: ms }, location: { protocol: 'https:', reload() {} },
    sessionStorage: storage, localStorage: storage, MediaMetadata: function (o) { Object.assign(this, o); },
    S: { ttsAuto: true, lastRead: { b: 'psa', c: 23 }, trans: 'kr' }, BGM: { el: null, want: false, mutedBy: {} }, save() {}, bgmSyncBtn() {}, bgmPause() {}, bgmResume() {},
    parseRoute() { return { p: ['bible', 'psa', '23'], q: { toString: () => '' } }; }, BMAP, BOOKS, bookCache: {}, $: s => els.get(s.slice(1)) || null, $$: () => [],
    pad: n => String(n).padStart(2, '0'), esc: s => String(s), toast() {}, recordRead() {}, go() {}, bgmPause() {},
    Date: { now: () => now }, setInterval() { return 1; }, clearInterval() {}, setTimeout() { return 1; }, clearTimeout() {}, console: { log() {}, warn() {}, error() {} },
    loadBook() { return Promise.resolve({ chapters: [['시 23:1']] }); } };
  vm.createContext(c);
  vm.runInContext(block + '\nwindow.state=TTS;', c);
  const run = s => vm.runInContext(s, c), t = c.window.state;
  const nowEl = els.get('ttsNow');
  run("mountTts('psa',23,['시 23:1'],false)");
  run('ttsStart()');
  const a = t.audio;
  check(t.playing === true && t.starting === true && /불러오는 중/.test(nowEl.textContent), '④-1 vc20 경로 첫 탭: 즉시 "낭독 불러오는 중…"');
  const pauses0 = log.filter(x => x[0] === 'pause' && x[1] === 'ttsAudio').length;
  run('ttsToggle()'); run('ttsToggle()');
  check(log.filter(x => x[0] === 'pause' && x[1] === 'ttsAudio').length === pauses0, '④-2 불러오는 동안의 추가 탭 → <audio>.pause() 0회');
  check(t.playing === true && t.starting === true, '④-3 재생 의도 유지 — 자동으로 소리 시작을 기다림');
  /* 실제 재생 시작 */
  a.paused = false; a.readyState = 4; a.duration = 180; a.currentTime = 0.2; a.onplaying();
  check(t.starting === false && t.playing === true, '④-4 onplaying(실제 소리 시작) → 불러오는 중 해제');
  /* smd-v2.7.61 — 배경 연주 복원: onplaying 이 guard.started 를 먼저 true 로 바꾸면 observe 의 changed 가 false 가 되어
     ttsBgmStart() 가 건너뛰어져 BGM 이 사라졌습니다. 실제 재생이 시작되면 배경 연주도 바로 켜져야 합니다. */
  check(!!els.get('ttsBgmAudio') && log.some(x => x[0] === 'play' && x[1] === 'ttsBgmAudio'), '④-4b onplaying 직후 배경 연주(TTS_BGM·ttsBgmAudio)가 시작됨');
  run('ttsToggle()');
  check(t.playing === false && log.filter(x => x[0] === 'pause' && x[1] === 'ttsAudio').length === pauses0 + 1, '④-5 소리가 난 뒤의 탭은 정상 일시정지');
}

console.log('ALL PASS (smd-v2.7.60 첫 탭 바로 재생 — 모의 브리지·모의 미디어)');
