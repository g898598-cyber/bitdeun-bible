/* 2026-12-25 — 대표님 확정 오디오 영구 지침 [#89969] 회귀 테스트 (모의 미디어·모의 네이티브 브리지)
   ① 화면 이동에도 재생 유지(찬송가·뉴스 메뉴)  ④ 권이 끝나면 다음 권 1장 자동 (창세기 50 → 출애굽기 1 … 요한계시록 22 끝)
   ② 오디오 포커스: LOSS → 일시정지 후 강제 재개 0회 · LOSS_TRANSIENT → GAIN 이면 재개 · 사용자 수동 정지 후 재개 0회 · CAN_DUCK 볼륨 낮춤
   ⑤ MediaSession 액션·알림 플레이바(이전/재생·일시정지/다음/정지) 핸들러
   ※ 실제 휴대폰의 소리·잠금화면은 이 테스트로 검증되지 않습니다. */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../assets/js/app.js'), 'utf8');
const block = src.slice(src.indexOf('  const TTS = {'), src.indexOf('  function openTtsSettings()'));
let log = [], els = new Map(), listeners = {}, route = '#/bible/gen/50', now = 100000, timers = new Map(), timerId = 10, toasts = [], bookLoads = [];
function elem(tag) {
  let o = { tagName: tag, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, attrs: {}, textContent: '', addEventListener() {}, setAttribute(k, v) { this.attrs[k] = v }, getAttribute(k) { return k === 'src' ? this.src : this.attrs[k] }, removeAttribute(k) { if (k === 'src') this.src = ''; if (k === 'crossorigin') this.crossOrigin = ''; delete this.attrs[k] }, appendChild() {} };
  if (tag === 'audio') {
    Object.assign(o, {
      paused: true, ended: false, currentTime: 0, duration: 120, readyState: 0, volume: 1, muted: false,
      pause() { log.push(['pause', this.id]); this.paused = true }, load() { log.push(['load', this.id, this.src]); this.ended = false; this.paused = true; this.readyState = 0; this.currentTime = 0 },
      play() { log.push(['play', this.id, this.src]); this.ended = false; if (this.id === 'ttsBgmAudio') this.paused = false; return Promise.resolve() }
    });
  }
  return o;
}
const host = elem('div'), bar = elem('div'), play = elem('button');
els.set('ttsHost', host); els.set('ttsBar', bar); els.set('ttsPlay', play);
const doc = { hidden: false, visibilityState: 'visible', body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild(a) { if (a.id) els.set(a.id, a) } }, getElementById: id => els.get(id) || null, createElement: elem, querySelector: () => null, addEventListener(k, f) { (listeners[k] ??= []).push(f) } };
const bridge = {}; for (const k of ['start', 'update', 'pause', 'pauseExternal', 'resume', 'stop']) bridge[k] = (...a) => log.push(['native', k, ...a]);
const ms = { metadata: null, playbackState: 'none', setActionHandler(k, f) { this[k] = f }, setPositionState() {} };
const storage = { getItem() { return null }, setItem() {} };
const BOOKS = [{ id: 'gen', name: '창세기', chapters: 50 }, { id: 'exo', name: '출애굽기', chapters: 40 }, { id: 'psa', name: '시편', chapters: 150 }, { id: 'pro', name: '잠언', chapters: 31 }, { id: 'rev', name: '요한계시록', chapters: 22 }];
const BMAP = {}; BOOKS.forEach(b => { BMAP[b.id] = b; });
const c = {
  window: { AndroidMediaService: bridge, addEventListener() {} }, document: doc, navigator: { mediaSession: ms }, location: { protocol: 'https:', reload() {} },
  sessionStorage: storage, localStorage: storage, MediaMetadata: function (o) { Object.assign(this, o) },
  S: { ttsAuto: true, lastRead: { b: 'gen', c: 50 }, trans: 'kr' }, BGM: { el: null, want: false, mutedBy: {} }, save() {}, bgmSyncBtn() {},
  parseRoute() { return { p: route.replace(/^#\//, '').split('/'), q: { toString: () => '' } }; }, Date: { now: () => now },
  BMAP, BOOKS, bookCache: {}, $: s => els.get(s.slice(1)) || null, $$: () => [], pad: n => String(n).padStart(2, '0'), esc: s => String(s),
  bgmPause() {}, bgmResume() {}, toast(m) { toasts.push(m) }, recordRead() {}, go(s) { route = s },
  bsbAudioUrl() { return '' }, setInterval() { return 1 }, clearInterval() {}, setTimeout(f, m) { const id = ++timerId; timers.set(id, { f, ms: m }); return id }, clearTimeout(id) { timers.delete(id) }, console,
  loadBook(id, tr) { bookLoads.push(id + '/' + tr); return Promise.resolve({ chapters: [['출 1:1 하나님이…', '출 1:2 …'], ['2장']] }); }
};
vm.createContext(c);
vm.runInContext(block + '\nwindow.state=TTS;', c);
/* the live render() is exercised with a lightweight, media-free UI stub (same as qa_bg_playback_state.js) */
Object.assign(c, { RD: { b: null }, renderToken: 0, lastRouteKey: null, view: { innerHTML: '' }, setTab() {}, pagePraise() {}, pagePrayer() {}, pageNews() {}, stopHomeBookRoll() {} });
c.window.scrollTo = () => {}; c.document.body.classList.toggle = () => {};
const renderBlock = src.slice(src.indexOf('  function render() {'), src.indexOf("  document.addEventListener('keydown'", src.indexOf('  function render() {')));
vm.runInContext(renderBlock, c);
let t = c.window.state;
const run = s => vm.runInContext(s, c);
function check(b, m) { assert(b, m); console.log('PASS ' + m); }
const tick = () => new Promise(r => setImmediate(r));
const cnt = (kind, name) => log.filter(x => x[0] === kind && (!name || x[1] === name)).length;

(async () => {
  /* ⑤ MediaSession 액션 핸들러 — 이전/재생/일시정지/다음/정지 */
  route = '#/bible/gen/50'; run("mountTts('gen',50,['창 50:1'],false)");
  check(typeof ms.play === 'function' && typeof ms.pause === 'function' && typeof ms.stop === 'function' && typeof ms.previoustrack === 'function' && typeof ms.nexttrack === 'function', 'MediaSession play/pause/stop/previoustrack/nexttrack handlers bound');
  check(ms.metadata && ms.metadata.title === '창세기 50장 · 빛든말씀', 'MediaSession metadata shows current book & chapter');

  /* ① 찬송가·뉴스 메뉴를 열기만 해도 재생 유지 */
  run('ttsStart()'); let a = t.audio; a.paused = false; a.readyState = 4; a.onplaying();
  check(t.playing && cnt('native', 'start') === 1, 'explicit play starts native foreground media session');
  route = '#/praise'; run('render()'); check(t.playing && t.b === 'gen' && t.c === 50, 'praise menu browsing keeps narration playing');
  route = '#/news'; run('render()'); check(t.playing && t.b === 'gen' && t.c === 50, 'news menu browsing keeps narration playing');

  /* ④ 창세기 50장 끝 → (MP3 낭독 없는) 출애굽기 1장으로 자동 이동 → 절 단위 음성 */
  route = '#/bible/gen/50'; run('render()'); // back to bible (still playing, same chapter)
  a.ended = true; a.paused = true; a.onended();
  check(t.playing && t.b === 'gen', 'end of chapter waits for next-book data (still playing)');
  await tick(); await tick();
  check(t.b === 'exo' && t.c === 1 && t.playing && t.drama === false, 'Genesis 50 end automatically moves to Exodus 1 (verse narration: no full-chapter MP3)');
  check(route === '#/bible/exo/1', 'reader follows to Exodus 1 when the reader is on the playing chapter');
  check(t.adopt && t.adopt.b === 'exo' && t.adopt.c === 1, 'next-book handoff marks adopt so the page keeps the same player');
  check(bookLoads.includes('exo/kr'), 'Exodus text loaded for continuous narration');
  check(ms.metadata && ms.metadata.title === '출애굽기 1장 · 빛든말씀', 'MediaSession title updated to Exodus 1');
  run("mountTts('exo',1,['출 1:1 하나님이…','출 1:2 …'],false)");
  check(t.playing && t.b === 'exo' && t.c === 1 && t.adopt === null, 'Exodus page render adopts the already-playing narration');

  /* ④ MP3 낭독이 있는 다음 권: 시편 150장 → 잠언 1장 (같은 <audio> 로 동기 전환) */
  run('ttsStop(false,true)'); route = '#/bible/psa/150'; run("mountTts('psa',150,['시 150:1'],false);ttsStart()");
  a.paused = false; a.readyState = 4; a.onplaying();
  a.ended = true; a.paused = true; a.onended();
  check(t.b === 'pro' && t.c === 1 && t.playing && t.drama === true, 'Psalms 150 end moves to Proverbs 1 (MP3 narration book)');
  check(t.audio === a && /proverbs\/pro_01\.mp3/.test(a.src), 'same audio element starts Proverbs 1 synchronously in ended handler');
  check(route === '#/bible/pro/1', 'reader route follows to Proverbs 1');

  /* ④ 끝권(요한계시록 22장) → 깔끔히 종료 안내 */
  toasts.length = 0; t.b = 'rev'; t.c = 22; t.drama = true; t.playing = true; t.token++;
  run('ttsDramaEnded()');
  check(!t.playing && toasts.some(m => /성경 끝까지 다 들었습니다/.test(m)), 'Revelation 22 end finishes cleanly with a completion message');

  /* ② AUDIOFOCUS_LOSS (유튜브 등 다른 미디어) → 일시정지 + 강제 재개 0회 */
  route = '#/bible/gen/1'; run("mountTts('gen',1,['창 1:1'],false);ttsStart()");
  a = t.audio; a.paused = false; a.readyState = 4; a.onplaying();
  const resume0 = cnt('native', 'resume'), play0 = cnt('play', 'ttsAudio'), pause0 = cnt('native', 'pause');
  c.window.__smdMediaAction('focusloss');
  check(!t.playing, 'AUDIOFOCUS_LOSS pauses narration');
  check(cnt('native', 'pauseExternal') === 1 && cnt('native', 'pause') === pause0, 'focus pause is reported as external pause (not a user pause)');
  check(!t.retryTimer && !t.guard, 'no retry/watchdog armed after focus loss');
  // a later stray 'gain' without transient marking (e.g. user had paused) must not force playback
  c.window.__smdMediaAction('pause');  // 사용자가 정지 버튼을 누른 것과 같은 상태
  c.window.__smdMediaAction('focusgain');
  check(!t.playing, 'after an explicit user stop, focusgain does not restart playback (0 forced resumes)');
  check(cnt('native', 'resume') === resume0 && cnt('play', 'ttsAudio') === play0, 'no resume()/play() calls were made while focus was gone');

  /* ② AUDIOFOCUS_LOSS_TRANSIENT (전화 통화) → 일시정지 → GAIN 이면 자동 재개 */
  run("mountTts('gen',2,['창 2:1'],false);ttsStart()"); a.paused = false; a.readyState = 4; a.onplaying();
  c.window.__smdMediaAction('focusloss');
  check(!t.playing && t.focusPaused === true, 'transient focus loss pauses and remembers focusPaused');
  const resBeforeGain = cnt('native', 'resume');
  c.window.__smdMediaAction('focusgain');
  check(t.playing === true && cnt('native', 'resume') === resBeforeGain + 1, 'focusgain (AUDIOFOCUS_GAIN) resumes the same narration');
  check(t.focusPaused === false, 'focusPaused cleared after resuming');

  /* ② 사용자 수동 정지 뒤에는 GAIN 이 와도 재개 0회 */
  run("mountTts('gen',3,['창 3:1'],false);ttsStart()"); a.paused = false; a.readyState = 4; a.onplaying();
  run('ttsToggle()');  // 사용자가 앱에서 직접 일시정지
  check(!t.playing && cnt('native', 'pause') >= 1, 'user pause calls native pause() (not external)');
  const res1 = cnt('native', 'resume'); c.window.__smdMediaAction('focusgain');
  check(!t.playing && cnt('native', 'resume') === res1, 'user manual pause → focusgain does not resume (0 forced resumes)');

  /* ② CAN_DUCK → 볼륨 낮춤 → GAIN 이면 원래 볼륨 */
  run("mountTts('gen',4,['창 4:1'],false);ttsStart()"); a.paused = false; a.readyState = 4; a.onplaying();
  run('ttsNarrationObserve()');  // BGM 준비(진행 확인)
  c.window.__smdMediaAction('duck');
  check(t.audio.volume < 0.5 && t.ducked === true, 'CAN_DUCK lowers narration volume (duck)');
  c.window.__smdMediaAction('unduck');
  check(t.audio.volume === 1 && t.ducked === false, 'unduck restores narration volume');

  /* ⑤ 알림 플레이바 버튼: 다음 장 / 이전 장 / 정지 */
  route = '#/bible/gen/4'; run('ttsNext()');
  check(route === '#/bible/gen/5' && t.autostart === true, 'notification nexttrack moves to next chapter (autostart handed to the reader)');
  t.autostart = false; route = '#/bible/gen/4';
  run('ttsPrev()');
  check(route === '#/bible/gen/3', 'notification previoustrack moves back to the previous chapter');
  t.autostart = false;
  c.window.__smdMediaAction('stop');
  check(!t.playing && cnt('native', 'stop') >= 1, 'notification stop stops narration and releases the media service');

  /* ⑤ 마지막 장에서 알림 [다음 장] → 다음 권 1장 (창세기 50장 → 출애굽기 1장) */
  run('ttsStop(false,true)'); route = '#/bible/gen/50'; run("mountTts('gen',50,['창 50:1'],false);ttsStart()");
  a.paused = false; a.readyState = 4; a.onplaying(); route = '#/praise';   /* 다른 메뉴를 보는 중에 알림 [다음 장] */
  c.window.__smdMediaAction('nexttrack'); await tick(); await tick();
  check(t.b === 'exo' && t.c === 1 && t.playing, 'nexttrack on the last chapter of Genesis 50 also rolls over to Exodus 1 (in background)');

  console.log('ALL PASS (mocked media & native bridge; real phone audio/lock-screen must be checked on device)');
})().catch(e => { console.error('FAIL', e && e.stack || e); process.exit(1); });
