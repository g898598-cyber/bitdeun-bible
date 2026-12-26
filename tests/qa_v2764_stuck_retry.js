/* 2026-12-26 — 빛든말씀 smd-v2.7.64 "vc22 markPending preparing 스냅숏 무응답 복구" 회귀 테스트 (모의 브리지)
   증상: 첫 탭 후 '낭독 불러오는 중…' 에서 멈춤 — vc22 markPending 이 스냅숏을 'preparing' 으로 채워 두어
         예전 ttsNativeRetryIfStuck 의 `st==='preparing' → return` 에 걸려 재시도가 영영 안 됐습니다.
   검증:
     ① playQueue 뒤 스냅숏이 'preparing' 인 채 6초 넘게 변하지 않으면 resumeQueue 재전송(1차)
     ② 그래도 'preparing' 이면 12초에 stopQueue → playQueue 로 큐를 처음부터 다시 보냄(2차)
     ③ 서비스가 playing 을 알려 오면 정상 재생 상태
     ④ 스냅숏이 계속 바뀌면(서비스 정상 진행) 재시도하지 않음
*/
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

function nativeSandbox() {
  let now = 100000, log = [], playCalls = 0;
  const els = new Map();
  for (const id of ['ttsHost', 'ttsBar', 'ttsPlay', 'ttsNow']) els.set(id, makeEl(id));
  const narr = { active: false, state: 'idle', idx: -1, b: '', c: 0, posMs: 0, durMs: 0, count: 0, rate: 1, autoNext: true };
  const bridge = {
    playQueue(json) { playCalls++; log.push(['playQueue']); const p = JSON.parse(json); narr.active = true; narr.state = 'preparing'; narr.idx = 0; narr.b = p.items[0].b; narr.c = p.items[0].c; narr.count = p.items.length; },
    pauseQueue() { log.push(['pauseQueue']); narr.state = 'paused'; },
    resumeQueue() { log.push(['resumeQueue']); /* 서비스 무응답: narr 는 그대로 preparing */ },
    nextTrack() {}, prevTrack() {},
    stopQueue() { log.push(['stopQueue']); narr.active = false; narr.state = 'stopped'; },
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

/* ── ①②③ vc22 markPending 'preparing' 무응답 → 재시도 → 복구 ── */
{
  const s = nativeSandbox();
  s.run("mountTts('psa',23,['시 23:1'],false)");
  s.run('ttsStart()');
  check(s.playCalls() === 1 && s.narr.state === 'preparing' && s.tn.state === 'preparing', '①-1 첫 탭: playQueue 1회 · 스냅숏 preparing');
  s.advance(500); s.run('ttsNativePoll()');
  check(s.log.filter(x => x[0] === 'resumeQueue').length === 0, '①-2 0.5초: 아직 재시도 안 함');
  s.advance(6000); s.run('ttsNativePoll()');
  check(s.log.filter(x => x[0] === 'resumeQueue').length === 1 && s.t.playing === true, '①-3 6.5초 frozen preparing → resumeQueue 1차 재전송 · UI 재생 유지');
  s.advance(6500); s.run('ttsNativePoll()');
  const last2 = s.log.slice(-2).map(x => x[0]);
  check(last2[0] === 'stopQueue' && last2[1] === 'playQueue' && s.playCalls() === 2, '②-1 13초에도 frozen preparing → stopQueue + playQueue 2차 복구 재전송: ' + last2.join(','));
  s.advance(6500); s.run('ttsNativePoll()');
  check(s.playCalls() === 2 && s.log.filter(x => x[0] === 'resumeQueue').length === 1, '②-2 재시도 상한(2회) 지나면 더 보내지 않음');
  s.narr.state = 'playing'; s.narr.durMs = 180000; s.narr.posMs = 200;
  s.advance(300); s.run('ttsNativePoll()');
  check(s.tn.state === 'playing' && s.t.starting === false && s.t.playing === true, '③ 서비스가 playing 을 알리면 정상 재생 상태로 전환');
}

/* ── ④ 스냅숏이 계속 바뀌면(서비스 정상 진행) 재시도하지 않음 ── */
{
  const s = nativeSandbox();
  s.run("mountTts('psa',23,['시 23:1'],false)");
  s.run('ttsStart()');
  for (let i = 0; i < 12; i++) {
    s.narr.posMs = 100 + i * 50;   /* preparing 스냅숏이라도 내용이 바뀌면 정상 진행으로 봄 */
    s.advance(700); s.run('ttsNativePoll()');
  }
  check(s.log.filter(x => x[0] === 'resumeQueue').length === 0 && s.playCalls() === 1, '④ 스냅숏이 바뀌는 동안은 재시도 0회');
}

/* ── ⑤ drama(장 전체 낭독 MP3) 는 본문 절 목록(verses)이 비어도 ▶ 로 시작돼야 함 ── */
{
  const s = nativeSandbox();
  s.run("mountTts('psa',23,['시 23:1'],false)");
  s.t.verses = [];   /* 다른 화면에서 다음 장을 이어 받았거나 새로고침 직후처럼 절 목록이 비었음 */
  s.run('ttsToggle()');
  check(s.playCalls() === 1 && s.t.playing === true, '⑤ drama · verses 가 비어도 ▶ 탭으로 재생 시작 (playQueue 1회)');
}

console.log('ALL PASS (smd-v2.7.64 — vc22 markPending preparing 무응답 복구)');