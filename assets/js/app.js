/* 빛든말씀 앱 로직
   - 해시 라우터 + history 스택(뒤로가기 = 시트 → 이전 화면 순서)
   - 개역한글 66권 lazy load / 주석 / 형광펜·북마크·메모 / 통독 / 기도 / 은혜나눔 / 말씀카드
   - 모든 사용자 기록은 localStorage (smd.v1) */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const LS_KEY = 'smd.v1';
  const APP_URL = 'https://g898598-cyber.github.io/bitdeun-bible/';
  const BOOKS = window.SMD_BOOKS || [];
  const BMAP = {};
  BOOKS.forEach(b => { BMAP[b.id] = b; });
  const CMT = (() => {
    const src = Object.assign({}, window.SMD_COMMENTARY_OT || {}, window.SMD_COMMENTARY_NT || {});
    const out = {};
    Object.keys(src).forEach(k => {
      const m = /^([a-z0-9]+?)(\d+)$/.exec(k);
      out[m ? `${m[1]}.${m[2]}` : k] = src[k];
    });
    return out;
  })();
  const QUIZ = window.SMD_QUIZ || [];
  const HYMNS = window.SMD_HYMNS || [];
  const HEROES = window.SMD_HEROES || [];
  const BOARDS = window.SMD_COMMUNITY_BOARDS || [];
  const SEED = window.SMD_COMMUNITY_SEED || [];
  const REPLIES = window.SMD_COUNSEL_REPLIES || [];
  const FALLBACK = window.SMD_COUNSEL_FALLBACK || null;

  const FLAGS = ['', 'yellow', 'green', 'pink', 'blue', 'purple'];
  const HL_LABEL = { yellow: '노랑', green: '초록', pink: '분홍', blue: '파랑', purple: '보라' };

  /* ── 저장소 ───────────────────────────── */
  const DEFAULTS = {
    v: 1, fs: 2, trans: 'kr',
    /* 2026-12-17 · 별명은 처음 한 번만 묻습니다. 기본값을 비워 두어야
       새로 쓰는 분이 '빛든지기'(앱 주인 이름)로 저절로 올라가지 않습니다. */
    nick: '', nickSet: false, nickOwner: false,
    highlight: {}, bookmarks: [], notes: {}, read: {},
    prayers: [], gratitude: [],
    posts: [], votes: {}, comments: {},
    quizBest: 0, practice: {},
    plan: { type: 'year', start: '' },
    lastRead: { b: 'psa', c: 23 },
    heroOffset: 0, todayOffset: 0, todayOffsetDay: 0,
    ttsRate: 1, ttsAuto: true, ttsFollow: true
  };

  function loadState() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { raw = null; }
    const s = Object.assign({}, DEFAULTS, raw || {});
    s.highlight = s.highlight || {}; s.notes = s.notes || {}; s.read = s.read || {};
    s.prayers = s.prayers || []; s.gratitude = s.gratitude || [];
    s.posts = s.posts || []; s.votes = s.votes || {}; s.comments = s.comments || {};
    s.bookmarks = s.bookmarks || [];
    s.plan = Object.assign({ type: 'year', start: '' }, s.plan || {});
    s.lastRead = Object.assign({ b: 'psa', c: 23 }, s.lastRead || {});
    /* 2026-12-17 · 이 업데이트 전부터 쓰던 분(저장된 기록이 있는 기기)에게는
       별명 입력 창을 다시 띄우지 않습니다. 새 기기(localStorage가 빈 기기)에만 처음 한 번. */
    if (raw && !('nickSet' in raw)) s.nickSet = true;
    return s;
  }
  let S = loadState();
  let saveTimer = null;
  let storageOK = true;   // 이 브라우저가 기록을 남길 수 있는지(막혀 있으면 MY에 안내)
  function writeState() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(S)); storageOK = true; }
    catch (e) { storageOK = false; /* 용량 초과·저장 차단 등 */ }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(writeState, 80);
  }
  /* 2026-12-16 · 읽음처럼 '바로 남아야 하는' 기록은 기다리지 않고 즉시 씁니다.
     앱을 곧바로 닫아도 통계가 사라지지 않도록 합니다. */
  function saveNow() { clearTimeout(saveTimer); saveTimer = null; writeState(); }
  function flushSave() { if (saveTimer) saveNow(); }
  (function probeStorage() {
    try {
      const k = LS_KEY + '.probe';
      localStorage.setItem(k, '1');
      storageOK = localStorage.getItem(k) === '1';
      localStorage.removeItem(k);
    } catch (e) { storageOK = false; }
  })();

  /* ── 자주 쓰는 값 ─────────────────────── */
  const pad = n => String(n).padStart(2, '0');
  function todayKey(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function dayNumber(d = new Date()) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function won(n) { return n.toLocaleString('ko-KR'); }
  function dateKo(str) {
    if (!str) return '';
    const [y, m, d] = str.split('-').map(Number);
    return `${y}.${pad(m)}.${pad(d)}`;
  }
  function relDate(str) {
    if (!str) return '';
    const t = new Date(str + 'T00:00:00');
    const diff = Math.round((new Date(todayKey() + 'T00:00:00') - t) / 86400000);
    if (diff <= 0) return '오늘';
    if (diff === 1) return '어제';
    if (diff < 7) return `${diff}일 전`;
    return dateKo(str);
  }
  const DAYS = ['주일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

  /* ── 본문 로드 ────────────────────────── */
  const bookCache = {};
  /* 2026-12-23 · smd-v2.7.36 — 번역본별 본문(bsb/kjv/orig)은 data/bible/{tr}/{id}.json 에서 필요할 때만 불러옵니다.
     (기본 개역한글은 기존 경로 그대로) */
  async function loadBook(id, trans) {
    const tr = (trans === 'bsb' || trans === 'kjv' || trans === 'orig') ? trans : 'kr';
    const key = tr === 'kr' ? id : `${tr}/${id}`;
    if (bookCache[key]) return bookCache[key];
    const res = await fetch(tr === 'kr' ? `data/bible/${id}.json` : `data/bible/${tr}/${id}.json`);
    if (!res.ok) throw new Error('본문을 불러오지 못했습니다');
    const j = await res.json();
    bookCache[key] = j;
    return j;
  }

  /* ── 성경 번역본 목록 (2026-12-23 · smd-v2.7.36) ──
     개역한글(기본) · 개역개정(대한성서공회 공식 링크) · 현대영어(BSB) · KJV · 원어(WLC 히브리어 / BYZ 헬라어) */
  const TRANS_MODES = ['kr', 'niv', 'bsb', 'kjv', 'orig'];
  function isTransMode(m) { return m === 'bsb' || m === 'kjv' || m === 'orig'; }
  /* BSB 낭독(배리 헤이스, CC0) — GitHub 릴리스 MP3 스트리밍 주소. 4GB라 앱에 넣지 않고 스트리밍만 합니다. */
  let BSB_AUDIO_MAP = null, bsbMapPromise = null;
  function ensureBsbMap() {
    if (BSB_AUDIO_MAP) return Promise.resolve(BSB_AUDIO_MAP);
    if (!bsbMapPromise) {
      bsbMapPromise = fetch('data/bsb_audio_map.json')
        .then(r => r.ok ? r.json() : null)
        .then(j => { BSB_AUDIO_MAP = j; return j; })
        .catch(() => null);
    }
    return bsbMapPromise;
  }
  function bsbAudioUrl(b, c) {
    const m = BSB_AUDIO_MAP && BSB_AUDIO_MAP.books && BSB_AUDIO_MAP.books[b];
    c = +c;
    if (!m || !(c >= 1 && c <= m.chapters)) return '';
    const rel = m.release || (m.num <= 39 ? 'bsb-hays-ot-v1' : 'bsb-hays-nt-v1');
    return `https://github.com/cubancorona/bibletext-audio/releases/download/${rel}/BSB_${String(m.num).padStart(2, '0')}_${m.abbr3}_${String(c).padStart(3, '0')}_H.mp3`;
  }
  function refLabel(b, c, v) {
    const bk = BMAP[b];
    return `${bk ? bk.short : b} ${c}${v ? ':' + v : ''}`;
  }
  function bskLink(b, c) {
    const bk = BMAP[b];
    return `https://www.bskorea.or.kr/bible/korbibReadpage.php?version=GAE&book=${bk ? bk.bsk : 'gen'}&chap=${c}`;
  }
  function youLink(b, c) {
    const bk = BMAP[b];
    return `https://www.bible.com/ko/bible/88/${bk ? bk.usfm : 'GEN'}.${c}`;
  }
  const GP_LINK = 'https://gpbible.godpeople.com/';
  const CHANNEL = 'https://www.youtube.com/@%EB%B9%9B%EB%93%A0%EA%B0%95';
  /* 빛든 유튜브 채널 (모두 실제 채널 주소) */
  const CHANNELS = [
    { name: '빛든말씀', handle: '@빛든말씀', url: 'https://www.youtube.com/@%EB%B9%9B%EB%93%A0%EB%A7%90%EC%94%80', emoji: '📖', desc: '매일 말씀 한 줄·성경 이야기' },
    { name: '빛든강', handle: '@빛든강', url: CHANNEL, emoji: '🎶', desc: '찬양·CCM·오케스트라' },
    { name: '빛든기도', handle: '@빛든기도', url: 'https://www.youtube.com/@%EB%B9%9B%EB%93%A0%EA%B8%B0%EB%8F%84', emoji: '🙏', desc: '기도·묵상·수면 음악' },
    { name: '역대급간증', handle: '@역대급간증', url: 'https://www.youtube.com/@%EC%97%AD%EB%8C%80%EA%B8%89%EA%B0%84%EC%A6%9D', emoji: '✨', desc: '실제 간증 이야기' }
  ];
  function subUrl(c) { return c.url + '?sub_confirmation=1'; }
  function chCard(c, compact) {
    return `<div class="ch-card${compact ? ' compact' : ''}">
      <div class="ch-top"><span class="ch-em" aria-hidden="true">${c.emoji}</span><b>${esc(c.name)}</b></div>
      <small>${esc(c.desc)}</small>
      <div class="ch-btns">
        <a href="${subUrl(c)}" target="_blank" rel="noopener">구독</a>
        <a href="${c.url}/videos" target="_blank" rel="noopener">영상 ↗</a>
      </div>
    </div>`;
  }

  /* ── 정적 데이터(오늘의 말씀·묵상 도우미) ── */
  let TODAY = null, MOODS = null, staticPromise = null;
  function ensureStatic() {
    if (!staticPromise) {
      staticPromise = Promise.all([
        TODAY ? Promise.resolve(TODAY) : fetch('data/today.json').then(r => r.json()).then(j => (TODAY = j.items)),
        MOODS ? Promise.resolve(MOODS) : fetch('data/moods.json').then(r => r.json()).then(j => (MOODS = j.moods))
      ]).then(([t, m]) => { TODAY = t; MOODS = m; });
    }
    return staticPromise;
  }
  function todayItem() {
    if (!TODAY || !TODAY.length) return null;
    const dn = dayNumber();
    if (S.todayOffsetDay !== dn) { S.todayOffsetDay = dn; S.todayOffset = 0; }
    const i = ((dn % TODAY.length) + TODAY.length + (S.todayOffset || 0)) % TODAY.length;
    return TODAY[i];
  }
  function heroItem() {
    if (!HEROES.length) return null;
    const i = ((dayNumber() % HEROES.length) + HEROES.length + (S.heroOffset || 0)) % HEROES.length;
    return HEROES[i];
  }

  /* ── 통독 계획 ────────────────────────── */
  function allChapters() {
    const out = [];
    BOOKS.forEach(b => { for (let c = 1; c <= b.chapters; c++) out.push({ b: b.id, c }); });
    return out;
  }
  const PLAN_LIST = {
    year: { name: '1년 1독', desc: '매일 3-4장, 365일이면 성경 전체를 한 번 읽습니다.', days: 365, build: () => { const all = allChapters(); const out = []; for (let d = 0; d < 365; d++) out.push(all.slice(Math.floor(d * all.length / 365), Math.floor((d + 1) * all.length / 365))); return out; } },
    nt90: { name: '90일 신약', desc: '신약 260장을 90일 동안 읽습니다.', days: 90, build: () => { const all = allChapters().filter(x => BMAP[x.b].testament === 'new'); const out = []; for (let d = 0; d < 90; d++) out.push(all.slice(Math.floor(d * all.length / 90), Math.floor((d + 1) * all.length / 90))); return out; } },
    ps30: { name: '시편 30일', desc: '하루 5편씩, 한 달이면 시편 150편을 다 읽습니다.', days: 30, build: () => { const out = []; for (let d = 0; d < 30; d++) { const arr = []; for (let i = 1; i <= 5; i++) arr.push({ b: 'psa', c: d * 5 + i }); out.push(arr); } return out; } }
  };
  const planCache = {};
  function planDays(type) {
    if (!planCache[type]) planCache[type] = PLAN_LIST[type].build();
    return planCache[type];
  }
  function planStart() {
    if (!S.plan.start) { S.plan.start = todayKey(); save(); }
    return S.plan.start;
  }
  function planDayIndex() {
    const start = new Date(planStart() + 'T00:00:00');
    const now = new Date(todayKey() + 'T00:00:00');
    const diff = Math.floor((now - start) / 86400000);
    const total = planDays(S.plan.type).length;
    return Math.max(0, Math.min(total - 1, diff));
  }
  function planProgress() {
    const days = planDays(S.plan.type);
    const total = days.reduce((a, d) => a + d.length, 0);
    let done = 0;
    days.forEach(d => d.forEach(x => { if (S.read[x.b + '.' + x.c]) done++; }));
    /* 1년 1독은 1,189장이라 한 장을 읽으면 0.08%입니다. 0%로 보이지 않게 소수 한 자리까지 */
    return { done, total, pct: total ? Math.round(done / total * 1000) / 10 : 0 };
  }
  function markRead(b, c, on) {
    const k = b + '.' + c;
    if (on) S.read[k] = todayKey(); else delete S.read[k];
    saveNow();   // 통계에 바로 잡히도록 즉시 저장
    rankSyncSoon();   // 신앙 달력·통독 퍼센트·순위가 같은 S.read 를 함께 씁니다
  }
  function isRead(b, c) { return !!S.read[b + '.' + c]; }

  /* ── 신앙 달력: 날짜별 읽은 말씀 (2026-12-23 · smd-v2.7.39) ──────────
     S.read[b.c] 에는 그 장을 읽은 날짜(YYYY-MM-DD)가 이미 들어 있습니다.
     날짜별 기록을 따로 복제해 두면 서로 어긋날 수 있어, S.read 한 곳에서 그대로 모아 씁니다.
     → 장을 읽거나 읽음 해제하면 신앙 달력·통독 퍼센트·순위가 모두 저절로 함께 바뀝니다.
     (날짜가 아닌 옛 값은 날짜를 지어내지 않고 달력에서 조용히 건너뜁니다) */
  function readingsOn(date) {
    const out = [];
    Object.keys(S.read || {}).forEach(k => {
      if (S.read[k] !== date) return;
      const p = String(k).split('.');
      const b = p[0], c = parseInt(p[1], 10);
      if (BMAP[b] && c > 0) out.push({ b, c });
    });
    return out;
  }
  function readDaysInMonth(ym) {
    const set = new Set();
    Object.keys(S.read || {}).forEach(k => {
      const v = S.read[k];
      if (typeof v === 'string' && v.length === 10 && v.slice(0, 7) === ym) set.add(v);
    });
    return set.size;
  }
  /* 하루 읽은 장을 성경 약어와 이어지는 범위로: 잠1~3, 창5~9 */
  function readRangeLabel(list) {
    if (!list || !list.length) return '';
    const runs = [];
    list.forEach(x => {
      const last = runs[runs.length - 1];
      if (last && last.b === x.b && x.c === last.to + 1) last.to = x.c;
      else runs.push({ b: x.b, from: x.c, to: x.c });
    });
    return runs.map(r => {
      const sh = (BMAP[r.b] && BMAP[r.b].short) || r.b;
      return r.from === r.to ? `${sh}${r.from}` : `${sh}${r.from}~${r.to}`;
    }).join(', ');
  }

  /* ── 읽음 자동 기록 (2026-12-16) ─────────────
     성경 장을 실제로 읽으면 '통독 진도·통독 읽음·성경 읽은 장'이 저절로 잡힙니다.
     ① 12초 넘게 읽으면          ② 본문 끝까지 스크롤하면 (바로)
     ③ 8초 넘게 보고 다음 장으로    ④ 오디오 성경으로 한 장을 다 들으면
     ⑤ '읽음 완료' 버튼을 누르면
     어느 길로 잡혀도 장마다 한 번만 셉니다(S.read[b.c] = 읽은 날짜). */
  const READ_DWELL_MS = 12000;   // 이만큼 머물며 읽으면 읽은 장
  const READ_LEAVE_MS = 8000;    // 이만큼 읽고 다음 장으로 넘기면 읽은 장
  const RD = { b: null, c: null, since: 0, timer: null, text: false };

  function readPillHtml(b, c) {
    const on = isRead(b, c);
    return `<div class="read-state" id="readState">
      <button class="read-pill${on ? ' on' : ''}" type="button" data-act="read-mark" data-b="${b}" data-c="${c}" aria-pressed="${on}">
        <span class="rp-ic" aria-hidden="true">${on ? '✓' : '○'}</span>
        <span class="rp-t">${on ? '이 장 읽음 완료 · 통계에 잡혔어요' : '읽는 중… 끝까지 읽으면 통계에 저절로 잡혀요'}</span>
      </button>
    </div>`;
  }
  function paintReadPill(b, c) {
    const host = document.getElementById('readState');
    if (host && String(RD.b) === String(b) && String(RD.c) === String(c)) host.outerHTML = readPillHtml(b, c);
  }
  function recordRead(b, c, quiet) {
    if (!b || !c || isRead(b, c)) return false;
    S.read[b + '.' + c] = todayKey();
    saveNow();
    rankSyncSoon();
    paintReadPill(b, c);
    if (!quiet) toast(`${BMAP[b] ? BMAP[b].name : ''} ${c}장을 읽은 장으로 기록했어요 · 성경 ${Object.keys(S.read).length}장`, 2600);
    return true;
  }
  function clearReadTimer() { if (RD.timer) { clearTimeout(RD.timer); RD.timer = null; } }
  function startReadSession(b, c, hasText) {
    const key = b + '.' + c;
    if (RD.b && String(RD.b) === String(b) && String(RD.c) === String(c)) {
      /* 같은 장을 다시 그린 경우(형광펜·시트 닫기 등) — 읽던 시간을 이어 갑니다 */
      RD.text = RD.text || !!hasText;
      if (hasText && !isRead(b, c) && !RD.timer && !document.hidden) {
        const left = Math.max(1200, READ_DWELL_MS - (Date.now() - RD.since));
        RD.timer = setTimeout(() => { if (String(RD.b) === String(b) && String(RD.c) === String(c)) recordRead(b, c); }, left);
      }
      return;
    }
    leaveReadSession(key);   // 앞 장: 8초 넘게 봤다면 읽은 장으로
    RD.b = b; RD.c = c; RD.since = Date.now(); RD.text = !!hasText;
    clearReadTimer();
    if (!hasText || isRead(b, c) || document.hidden) return;
    RD.timer = setTimeout(() => { if (String(RD.b) === String(b) && String(RD.c) === String(c)) recordRead(b, c); }, READ_DWELL_MS);
  }
  function leaveReadSession(nextKey) {
    clearReadTimer();
    if (!RD.b || !RD.c) return;
    const key = RD.b + '.' + RD.c;
    const stayed = Date.now() - RD.since;
    if (nextKey !== key && RD.text && stayed >= READ_LEAVE_MS && !isRead(RD.b, RD.c)) recordRead(RD.b, RD.c);
    RD.b = null; RD.c = null; RD.since = 0; RD.text = false;
  }
  /* 본문 끝까지 내려 읽으면 바로 기록 */
  function onReadScroll() {
    if (!RD.b || !RD.c || !RD.text || isRead(RD.b, RD.c)) return;
    const body = document.getElementById('readerBody');
    if (!body || !body.getBoundingClientRect) return;
    const r = body.getBoundingClientRect();
    if (r.height < window.innerHeight * 1.15) return;   // 한 화면에 들어오는 장은 시간으로 셉니다
    if (window.scrollY < 40) return;                    // 실제로 내려 읽기 시작했을 때만
    if (r.bottom <= window.innerHeight + 60) recordRead(RD.b, RD.c);
  }
  window.addEventListener('scroll', onReadScroll, { passive: true });

  /* ── 라우터 ───────────────────────────── */
  const view = $('#view');
  let renderToken = 0;
  function parseRoute() {
    let h = location.hash.replace(/^#\/?/, '');
    if (!h) h = 'home';
    const [pathPart, query] = h.split('?');
    const p = pathPart.split('/').filter(Boolean);
    return { p, q: new URLSearchParams(query || '') };
  }
  function go(hash, opts = {}) {
    if (location.hash === hash && !opts.force) { render(); return; }
    history.pushState({ view: hash }, '', hash);
    render();
    if (!opts.keepScroll) window.scrollTo(0, 0);
  }
  function tabOf(p) {
    const k = p[0] || 'home';
    if (k === 'bible') return 'bible';
    if (k === 'plan') return 'plan';
    if (k === 'prayer') return 'prayer';
    if (k === 'praise') return 'praise';
    if (k === 'share') return 'share';
    if (k === 'news' || k === 'mission') return 'home';
    if (k === 'me' || k === 'card' || k === 'quiz') return 'me';
    return 'home';
  }
  function setTab(p) {
    const t = tabOf(p);
    $$('.tab').forEach(el => {
      if (el.dataset.tab === t) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
  }

  /* ── 시트(모달) 스택 ──────────────────── */
  const sheetLayer = $('#sheetLayer');
  const sheetEl = $('#sheet');
  let sheetStack = [];
  let sheetAfterClose = null;
  function renderSheet() {
    sheetEl.className = 'sheet';
    if (!sheetStack.length) { sheetLayer.hidden = true; sheetEl.innerHTML = ''; return; }
    const cur = sheetStack[sheetStack.length - 1];
    sheetLayer.hidden = false;
    sheetEl.innerHTML = cur.html;
    sheetEl.scrollTop = 0;
    sheetEl.setAttribute('tabindex', '-1');
    try { sheetEl.focus({ preventScroll: true }); } catch (e) {}
    if (cur.after) { const fn = cur.after; cur.after = null; fn(sheetEl); }
  }
  function openSheet(html, after) {
    sheetStack.push({ html, after });
    renderSheet();
    history.pushState({ sheet: sheetStack.length }, '', location.hash);
    document.body.style.overflow = 'hidden';
  }
  /* 2026-12-23 · X(닫기) 버튼을 누르면 시트를 즉시 닫고, 스택에 쌓인 history 칸만 조용히 되돌립니다.
     예전에는 history.back() 의 popstate 를 기다렸고, 음원 설정의 배속 칩을 누를 때마다 openSheet 로 시트가
     포개져서 X 를 눌러도 한 겹만 벗겨지며 이전 배속(1.0배) 화면이 되살아났습니다. */
  let sheetHistorySkip = 0;
  function closeSheet() {
    if (!sheetStack.length) return;
    const hasHist = !!(history.state && history.state.sheet);
    popSheet();
    if (!sheetStack.length && pendingGo && !hasHist) {
      const g = pendingGo; pendingGo = null; go(g);
      if (g.indexOf('#/card') === 0) requestAnimationFrame(() => window.scrollTo(0, 0));
      return;
    }
    if (hasHist) {
      sheetHistorySkip++;
      try { history.back(); } catch (e) { sheetHistorySkip = Math.max(0, sheetHistorySkip - 1); }
    }
  }
  function popSheet() {
    sheetStack.pop();
    if (!sheetStack.length) { document.body.style.overflow = ''; if (sheetAfterClose) { const f = sheetAfterClose; sheetAfterClose = null; f(); } bgmResume('video'); }
    renderSheet();
  }
  function replaceSheet(html, after) {
    if (!sheetStack.length) return openSheet(html, after);
    sheetStack[sheetStack.length - 1] = { html, after };
    const st = sheetEl.scrollTop;
    renderSheet();
    try { sheetEl.scrollTop = st; } catch (e) {}
  }
  /* 2026-12-03 · 안드로이드 시스템 뒤로가기 (MainActivity 의 OnBackPressedCallback 이 부른다)
     · 열린 시트가 있으면 시트 한 장 → 없으면 왔던 화면 한 칸.
     · 최상위 홈(#/home)에서만 'exit' 를 돌려주어 앱을 나간다(그때 네이티브가 "한 번 더" 안내). */
  window.SMDBack = function () {
    try {
      /* 2026-12-27 · smd-v2.7.70 — 첫 실행 별명 창(모달)이 떠 있으면 뒤로가기 = 닫기(나중에 하기와 같음) */
      const wb = welcomeBox();
      if (wb && !wb.hidden) {
        S.nickSet = true; saveNow(); closeWelcome();
        toast('나중에 홈 성경 읽기 순위에서 별명을 정할 수 있어요', 3200);
        return 'handled';
      }
      if (sheetStack.length) { history.back(); return 'handled'; }
      const h = (location.hash || '#/home').replace(/^#\/?/, '').split('?')[0];
      const top = (h || 'home').split('/')[0];
      if (top === '' || top === 'home') return 'exit';
      if (history.length > 1) { history.back(); return 'handled'; }
      /* 돌아갈 기록이 없을 때 해시를 직접 바꾸면 기록이 꼬인다 → 이 칸을 홈으로 바꿔 그린다 */
      try { history.replaceState({ view: '#/home' }, '', '#/home'); } catch (e) {}
      render();
      return 'handled';
    } catch (e) { return 'exit'; }
  };

  let pendingGo = null;
  window.addEventListener('popstate', () => {
    /* 2026-12-27 · smd-v2.7.70 — 공유 시트(BDShare)가 스스로 history.back() 으로 닫을 때는 화면을 건드리지 않는다
       (예전에는 아래에 열려 있던 게시글 시트까지 함께 popSheet 로 닫혔다) */
    if (window.__bdsPopping) { window.__bdsPopping = false; return; }
    if (sheetHistorySkip > 0) {
      sheetHistorySkip--;
      if (!sheetStack.length && pendingGo) {
        const g = pendingGo; pendingGo = null; go(g);
        if (g.indexOf('#/card') === 0) requestAnimationFrame(() => window.scrollTo(0, 0));
      }
      return;
    }
    if (sheetStack.length) {
      popSheet();
      if (!sheetStack.length && pendingGo) {
        const g = pendingGo; pendingGo = null; go(g);
        // 말씀카드로 넘어갈 때는 카드 윗부분부터 보이게 한다(시트 닫힌 뒤 스크롤 복원을 덮어씀)
        if (g.indexOf('#/card') === 0) requestAnimationFrame(() => window.scrollTo(0, 0));
      }
      return;
    }
    /* 새로고침 등으로 시트가 사라진 채 남은 빈 시트 기록이면 한 칸 더 건너뛴다 */
    if (history.state && history.state.sheet) { history.back(); return; }
    render();
  });
  document.addEventListener('click', e => {
    const closer = e.target.closest('[data-sheet-close]');
    if (closer) { e.preventDefault(); closeSheet(); return; }
    const el = e.target.closest('[data-act], [data-go]');
    if (!el) return;
    const act = el.dataset.act || (el.dataset.go ? 'go' : 'noop');
    if (act === 'noop') return;
    handleAction(act, el, e);
  });
  document.addEventListener('submit', e => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    handleForm(form.dataset.form, form);
  });

  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('over-sheet', sheetStack.length > 0);
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('show'), ms || 2100);
  }
  /* 클립보드 복사 — 안드로이드 WebView처럼 Clipboard API가 막힌 곳에서도 되도록 3단계로 시도하고,
     실제로 복사됐을 때만 true를 돌려줍니다(예전에는 execCommand 결과를 무시하고 늘 성공으로 알렸습니다). */
  function copyText(text) {
    if (window.SMDNative && typeof window.SMDNative.copyText === 'function') {
      try { if (window.SMDNative.copyText(text)) return Promise.resolve(true); } catch (e) { /* 아래로 */ }
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => legacyCopy(text));
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      const prev = document.activeElement;
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, ta.value.length); } catch (e) {}
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (prev && prev.focus) { try { prev.focus({ preventScroll: true }); } catch (e) {} }
      return ok;
    } catch (e) { return false; }
  }
  function download(name, text, type = 'application/json') {
    const blob = new Blob([text], { type: type + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }

  /* ── 공용 조각 ────────────────────────── */
  function verseHtml(v) {
    return v.verses.map(x => `<span class="vline"><span class="vnum">${x.v}</span>${esc(x.t)}</span>`).join('');
  }
  function todayVersesHtml(item) {
    return item.verses.map(x => `<span class="vline"><span class="vnum">${x.v}</span>${esc(x.t)}</span>`).join('');
  }
  function ringSvg(pct) {
    const r = 25, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
    return `<svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true">
      <circle cx="29" cy="29" r="${r}" fill="none" stroke="#EFE0C7" stroke-width="6"/>
      <circle cx="29" cy="29" r="${r}" fill="none" stroke="#B0781F" stroke-width="6" stroke-linecap="round"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>
    </svg>`;
  }
  const EMPTY = (ic, txt) => `<div class="empty"><span class="e-ic">${ic}</span>${txt}</div>`;

  /* ── 홈 ───────────────────────────────── */
  function hotVideos() { return window.SMD_HOT_VIDEOS || []; }

  function videoCard(v, sm) {
    return `<button class="vid-card${sm ? ' sm' : ''}" type="button" data-act="video-open" data-id="${v.id}" data-title="${esc(v.title)}">
      <span class="vid-thumb">
        <img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" loading="lazy" onerror="this.style.display='none'">
        <span class="vid-play" aria-hidden="true"><i class="vp-circle">▶</i></span>
        <span class="vid-badge ${esc(v.color || 'gold')}">${esc(v.tag || '영상')}</span>
      </span>
      <span class="vid-t">${esc(v.title)}</span>
      <span class="vid-ch">${esc(v.ch || '빛든 유튜브')} · 바로 재생</span>
    </button>`;
  }

  function homeNewsCard(n, i) {
    return `<button class="hn-card c${i % 3}" type="button" data-act="go" data-go="#/news">
      <span class="hn-top"><span class="hn-src">${esc(n.source)}</span>${n.hot ? '<span class="hn-hot">화제</span>' : ''}</span>
      <span class="hn-t">${esc(n.title)}</span>
      <span class="hn-date">${esc(n.date)}</span>
      <span class="hn-open">원문 보기 ›</span>
    </button>`;
  }

  function homeVideoCard(v) {
    return `<button class="hx-vcard" type="button" data-act="video-open" data-id="${v.id}" data-title="${esc(v.title)}">
      <span class="hx-vthumb">
        <img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" loading="lazy" onerror="this.style.display='none'">
        <span class="hx-vplay" aria-hidden="true"><i>▶</i></span>
        ${v.noBadge ? '' : `<span class="hx-vtag">${esc(v.tag || '영상')}</span>`}
      </span>
      <span class="hx-vt">${esc(v.title)}</span>
    </button>`;
  }

  /* ── 홈 출간 소식 배너 — 성경 이야기 1~12권 롤링 (2026-12-22) ──
     표지·권수·제목·짧은 소개가 6초 체류 후 0.6초(페이드아웃 0.3초 + 페이드인 0.3초)로
     1권→12권 순서로 천천히 바뀝니다. */
  const HOME_ROLL_DWELL_MS = 6000;   // 한 권이 머무는 시간 6초
  const HOME_ROLL_FADE_MS = 300;     // 페이드아웃 0.3초 → 교체 → 페이드인 0.3초 = 전환 총 0.6초
  const HOME_BOOK_DESC = {
    1: '별을 따라 찾아온 왕, 아기 예수님이 태어난 밤',
    2: '나사렛 동네에서 자란 소년 예수님의 이야기',
    3: '물이 포도주로 변한 가나의 첫 기적',
    4: '밤새 빈 그물에 가득 찬 물고기, 베드로의 부르심',
    5: '지붕을 뚫고 예수님께 나아간 친구들의 믿음',
    6: '바람과 바다를 잠잠하게 하신 예수님',
    7: '다섯 덩이와 두 물고기, 열두 광주리나 남은 기적',
    8: '한 마리 잃은 양을 찾아 나선 선한 목자',
    9: '높은 산 위에서 눈부시게 빛나신 예수님',
    10: '나귀 타고 예루살렘에 오신 겸손한 왕',
    11: '돌문이 열리고 다시 살아나신 예수님',
    12: '급하고 강한 바람과 불의 혀, 성령이 임하신 오순절'
  };
  function homeBooks() {
    return (window.SMD_PUBLISH_BOOKS || [])
      .filter(b => b.vol >= 1 && b.vol <= 12)
      .slice().sort((a, b) => a.vol - b.vol)
      .map(b => ({ vol: b.vol, title: b.title, cover: b.cover, desc: HOME_BOOK_DESC[b.vol] || '' }));
  }
  function homeBookBannerHtml() {
    const first = homeBooks()[0] || { vol: 1, title: '성경 이야기 1~12권 출간', cover: 'assets/images/books/vol1-cover.jpg', desc: '아이 눈높이 정통 성경 이야기 · 권별 QR 오디오북' };
    return `<a class="hx-banner" id="homeBookBanner" href="https://litt.ly/bitdeungang" target="_blank" rel="noopener noreferrer" aria-label="빛든강 성경 이야기 ${first.vol}권 ${esc(first.title)} 출간 소식 보기">
      <span class="hx-bcover"><img id="hxBookImg" src="${esc(first.cover)}" alt="성경 이야기 ${first.vol}권 표지" loading="lazy" decoding="async"></span>
      <span class="hx-btxt">
        <span class="hx-btop"><span class="hx-btag">출간 소식</span><span class="hx-bvol" id="hxBookVol">${first.vol}권</span></span>
        <span class="hx-bmain">
          <span class="hx-bh" id="hxBookTitle">${esc(first.title)}</span>
          <span class="hx-bbtn">만나보기 <i>›</i></span>
        </span>
        <span class="hx-bp" id="hxBookDesc">${esc(first.desc)}</span>
      </span>
    </a>`;
  }
  let homeRollTimer = null;
  let homeRollIdx = 0;
  let homeRollOut = null;
  function stopHomeBookRoll() {
    if (homeRollTimer) { clearInterval(homeRollTimer); homeRollTimer = null; }
    if (homeRollOut) { clearTimeout(homeRollOut); homeRollOut = null; }
  }
  function paintHomeBook(i) {
    const books = homeBooks();
    if (!books.length) return;
    const b = books[((i % books.length) + books.length) % books.length];
    const img = document.getElementById('hxBookImg');
    if (img) { img.src = b.cover; img.alt = `성경 이야기 ${b.vol}권 표지`; }
    const vol = document.getElementById('hxBookVol'); if (vol) vol.textContent = b.vol + '권';
    const t = document.getElementById('hxBookTitle'); if (t) t.textContent = b.title;
    const d = document.getElementById('hxBookDesc'); if (d) d.textContent = b.desc;
    const bn = document.getElementById('homeBookBanner');
    if (bn) bn.setAttribute('aria-label', `빛든강 성경 이야기 ${b.vol}권 ${b.title} 출간 소식 보기`);
  }
  function startHomeBookRoll() {
    stopHomeBookRoll();
    const books = homeBooks();
    if (books.length < 2) return;
    homeRollIdx = 0;
    /* 표지를 미리 받아 두어 바뀔 때 깜빡이지 않게 합니다 */
    books.forEach(b => { const im = new Image(); im.src = b.cover; });
    homeRollTimer = setInterval(() => {
      const bn = document.getElementById('homeBookBanner');
      if (!bn) { stopHomeBookRoll(); return; }
      if (document.hidden) return;
      homeRollIdx = (homeRollIdx + 1) % books.length;
      bn.classList.add('swap');
      homeRollOut = setTimeout(() => {
        homeRollOut = null;
        const cur = document.getElementById('homeBookBanner');
        if (!cur) return;
        paintHomeBook(homeRollIdx);
        cur.classList.remove('swap');
      }, HOME_ROLL_FADE_MS);
    }, HOME_ROLL_DWELL_MS);
  }

  function pageHome() {
    const item = todayItem(), plan = planProgress(), days = planDays(S.plan.type), di = planDayIndex(), chapters = days[di] || [];
    const done = chapters.filter(x => isRead(x.b, x.c)).length;
    const nd = newsData();
    const news3 = (nd.domestic || []).slice().sort((a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0)).slice(0, 3);
    /* 홈 6버튼(3×2) — 성경 검색·성경 퀴즈·믿음의 선배 버튼은 홈에서 뺐습니다 (믿음의 선배는 2026-12-21 선교이야기 개편으로 제거). */
    const ICON = {
      prayer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.4" y="5" width="17.2" height="16" rx="3"/><path d="M3.4 9.4h17.2M7.8 3v3.4M16.2 3v3.4"/><path d="M12 17.6s-2.5-1.5-2.5-3.1c0-.9.7-1.6 1.6-1.6.4 0 .7.1.9.4.2-.3.5-.4.9-.4.9 0 1.6.7 1.6 1.6 0 1.6-2.5 3.1-2.5 3.1Z" fill="currentColor" stroke="none"/></svg>',
      card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.2" width="18" height="13.6" rx="2.6"/><path d="M6.6 9.6h6M6.6 13.2h4"/><path d="M17.4 15.4c1.4-.9 1.4-2.4.6-3-.6-.4-1.2-.2-1.6.3-.4-.5-1-.7-1.6-.3-.8.6-.8 2.1.6 3l1 .7 1-.7Z" fill="currentColor" stroke="none"/></svg>',
      home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.6 10.6 12 3.6l8.4 7v8.6a1.6 1.6 0 0 1-1.6 1.6H5.2a1.6 1.6 0 0 1-1.6-1.6v-8.6Z"/><path d="M12 16.2s-2.6-1.6-2.6-3.3c0-1 .7-1.7 1.6-1.7.4 0 .8.2 1 .5.2-.3.6-.5 1-.5.9 0 1.6.7 1.6 1.7 0 1.7-2.6 3.3-2.6 3.3Z"/></svg>',
      share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.4 12.4c0 3.8-3.8 6.9-8.4 6.9-1 0-2-.1-2.9-.4L4 20.4l1.5-3.9a6.4 6.4 0 0 1-1.9-4.1c0-3.8 3.8-6.9 8.4-6.9s8.4 3.1 8.4 6.9Z"/><path d="M12 13.6s-2.2-1.3-2.2-2.7c0-.8.6-1.4 1.4-1.4.3 0 .6.1.8.4.2-.3.5-.4.8-.4.8 0 1.4.6 1.4 1.4 0 1.4-2.2 2.7-2.2 2.7Z" fill="currentColor" stroke="none"/></svg>',
      news: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.4h11.4a2 2 0 0 1 2 2v11.2H4V5.4Z"/><path d="M17.4 9h2.4a.8.8 0 0 1 .8.8v8.8h-3.2"/><path d="M6.8 9.2h6M6.8 12.4h6M6.8 15.4h3.6"/></svg>',
      mission: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 3.6 3.9 9.9c-.8.3-.8 1.4 0 1.7l6.1 2.2 2.2 6.1c.3.8 1.4.8 1.7 0l6.7-16.3Z"/><path d="m10 13.8 4.6-4.6"/></svg>',
      library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.4c2.6-.9 5.2-.8 8 .5 2.8-1.3 5.4-1.4 8-.5v12.4c-2.6-.9-5.2-.8-8 .5-2.8-1.3-5.4-1.4-8-.5V5.4Z"/><path d="M12 5.9v12.4"/><path d="M6.6 9.2c1.2-.3 2.4-.2 3.6.2M6.6 12.2c1.2-.3 2.4-.2 3.6.2M13.8 9.4c1.2-.4 2.4-.5 3.6-.2M13.8 12.4c1.2-.4 2.4-.5 3.6-.2"/></svg>'
    };
    /* 2026-12-23 시안 A(#83483): 중복되는 '교계·핫이슈' 버튼(아래 핫이슈 영상·교계소식에 이미 있음)을 빼고
       5버튼 한 줄 — 테두리 카드 틀 유지 · 아이콘 위·글자 아래 */
    const tiles = [
      { to: '#/prayer', label: '신앙 달력', ic: 'prayer', cls: 'q-prayer' },
      { to: '#/card', label: '말씀 카드', ic: 'card', cls: 'q-card' },
      { to: '#/library', label: '도서관', ic: 'library', cls: 'q-library' },
      { to: '#/share', label: '은혜나눔', ic: 'share', cls: 'q-share' },
      { to: '#/mission', label: '선교', ic: 'mission', cls: 'q-mission' }
    ];
    /* 2026-12-22 v4 A안(#81299): 버튼 맨 위로, 오늘의 말씀은 그 아래 넉넉하게 */
    view.innerHTML = `<div class="hx">

      <section class="hx-quick" aria-label="주요 메뉴">
        ${tiles.map(t => `<button class="hx-q ${t.cls}" type="button" data-act="go" data-go="${t.to}"><span class="hx-q-ic" aria-hidden="true">${ICON[t.ic]}</span><span class="hx-q-t">${t.label}</span></button>`).join('')}
      </section>

      ${item ? `<section class="hx-verse">
        <div class="hx-vhead">
          <div class="hx-vlabel"><b>오늘의 말씀</b><span>${esc(item.label)}</span></div>
        </div>
        <div class="verse-body hx-vbody" data-act="go" data-go="#/bible/${item.book}/${item.chapter}" role="button" tabindex="0" aria-label="${esc(item.label)} 성경 본문 열기">${todayVersesHtml(item)}</div>
        <div class="hx-vfoot">
          <span class="hx-vref">${esc(item.label)} · 개역한글</span>
          <span class="hx-vact">
            <button type="button" data-act="today-next">다음 말씀</button>
            <button type="button" data-act="card" data-b="${item.book}" data-c="${item.chapter}" data-v="${item.range}">말씀 카드 <i>›</i></button>
          </span>
        </div>
      </section>
      <div class="hx-hr"></div>` : ''}

      ${rankHomeHtml()}

      ${homeBookBannerHtml()}

      <section class="hx-sec">
        <div class="hx-sechead"><h2>핫이슈 영상</h2><button type="button" data-act="videos-all">전체 보기 ›</button></div>
        <div class="hx-vrow">${hotVideos().slice(0, 3).map(homeVideoCard).join('')}</div>
      </section>

      ${news3.length ? `<section class="hx-sec">
        <div class="hx-sechead"><h2>교계소식</h2><button type="button" data-act="go" data-go="#/news">전체 보기 ›</button></div>
        <ul class="hx-news">
          ${news3.map(n => `<li><button type="button" data-act="go" data-go="#/news"><em>${esc(n.source)} · ${esc(n.date)}</em><b>${esc(n.title)}</b></button></li>`).join('')}
        </ul>
      </section>` : ''}

      <section class="hx-sec">
        <div class="hx-sechead"><h2>나의 통독</h2><button type="button" data-act="go" data-go="#/plan">통독 열기 ›</button></div>
        <div class="hx-plan">
          <div class="hx-planrow"><b>${PLAN_LIST[S.plan.type].name}</b><span>${plan.pct}%</span></div>
          <div class="hx-bar"><i style="width:${plan.pct}%"></i></div>
          <p class="hx-note">오늘 ${done}/${chapters.length}장 · 전체 ${plan.done}/${plan.total}장</p>
        </div>
      </section>

      <section class="hx-sec">
        <div class="hx-sechead"><h2>마음에 필요한 말씀</h2></div>
        <div class="chips hx-chips">${(MOODS || []).map(m => `<button class="chip" type="button" data-act="mood" data-key="${m.key}">${esc(m.label)}</button>`).join('')}</div>
      </section>

      <p class="hx-foot">빛든말씀 · 오늘의 말씀과 기도<br>개역한글 · 대한성서공회 · 광고도 로그인도 없습니다</p>
    </div>`;
    startHomeBookRoll();
    rankEnsure(false);
    hydrateTodayMin2(item);
  }

  /* ── 오늘의 말씀은 늘 2절 이상 (2026-12-23 시안 A) ──────────
     today.json 에 1절만 있는 날(18편)은 그 책·장의 성경 본문(개역한글)에서 바로 다음 절을 이어 붙이고
     머리말·꼬리표를 '잠언 17:22-23' 처럼 범위로 바꿉니다. today.json·성경 JSON 은 건드리지 않습니다. */
  const TODAY_EXT = {};
  function todayMin2Ready(item) {
    if (!item || (item.verses && item.verses.length >= 2)) return Promise.resolve(item);
    if (TODAY_EXT[item.id]) return TODAY_EXT[item.id];
    TODAY_EXT[item.id] = loadBook(item.book).then(data => {
      const bk = BMAP[item.book];
      const ch = data && data.chapters && data.chapters[item.chapter - 1];
      const list = (item.verses || []).slice();
      if (!ch || !ch.length || !list.length) return item;
      let v = list[list.length - 1].v;
      while (list.length < 2 && v < ch.length) { v++; list.push({ v, t: ch[v - 1] }); }
      if (list.length < 2 && list[0].v > 1) { const pv = list[0].v - 1; list.unshift({ v: pv, t: ch[pv - 1] }); }
      if (list.length >= 2) {
        const from = list[0].v, to = list[list.length - 1].v;
        item.verses = list;
        item.range = from === to ? String(from) : `${from}-${to}`;
        item.label = `${bk ? bk.name : item.book} ${item.chapter}:${item.range}`;
        item.short = `${bk ? bk.short : item.book} ${item.chapter}:${item.range}`;
      }
      return item;
    }).catch(() => item);
    return TODAY_EXT[item.id];
  }
  function hydrateTodayMin2(item) {
    if (!item || (item.verses && item.verses.length >= 2)) return;
    const id = item.id;
    todayMin2Ready(item).then(it => {
      if (!it || it.verses.length < 2) return;
      const cur = todayItem();
      if (!cur || cur.id !== id) return;
      const body = document.querySelector('.hx-vbody');
      if (body) {
        body.innerHTML = todayVersesHtml(it);
        body.setAttribute('aria-label', `${it.label} 성경 본문 열기`);
      }
      const lab = document.querySelector('.hx-vlabel span');
      if (lab) lab.textContent = it.label;
      const ref = document.querySelector('.hx-vref');
      if (ref) ref.textContent = `${it.label} · 개역한글`;
      /* 홈 아래 '말씀 카드' 버튼도 2절 범위(22-23)로 함께 갱신 */
      const hbtn = document.querySelector('.hx-vfoot [data-act="card"]');
      if (hbtn) hbtn.setAttribute('data-v', it.range);
      const cbody = document.querySelector('.card.today .verse-body');
      if (cbody) cbody.innerHTML = todayVersesHtml(it);
      const cref = document.querySelector('.card.today .ref');
      if (cref) cref.textContent = `${it.label} · 개역한글`;
      const cbtn = document.querySelector('.card.today [data-act="card"]');
      if (cbtn) cbtn.setAttribute('data-v', it.range);
    });
  }

  function todayCard(item) {
    return `
      <article class="card today">
        <div class="today-top">
          <span class="today-label">오늘의 말씀</span>
          <span class="tag">${esc(item.tag)}</span>
        </div>
        <h2>${esc(item.title)}</h2>
        <div class="verse-body">${todayVersesHtml(item)}</div>
        <div class="ref">${esc(item.label)} · 개역한글</div>
        <div class="easy">${esc(item.easy)}</div>
        <details class="today-more">
          <summary>가족 기도 · 오늘의 실천 <span class="chev">▾</span></summary>
          <div class="prayer"><b>가족 기도</b>${esc(item.prayer)}</div>
          <div class="action"><b>오늘의 실천</b> · ${esc(item.action)}</div>
        </details>
        <div class="today-actions">
          <button class="btn btn-primary btn-sm" type="button" data-act="card" data-b="${item.book}" data-c="${item.chapter}" data-v="${item.range}">말씀카드</button>
          <button class="btn btn-sm" type="button" data-act="go" data-go="#/bible/${item.book}/${item.chapter}">성경에서 읽기</button>
          <button class="btn btn-sm" type="button" data-act="today-next">다음 말씀 ›</button>
        </div>
      </article>`;
  }

  function heroCard(h) {
    const idx = HEROES.indexOf(h);
    return `
      <section class="section">
        <div class="section-head">
          <h2>오늘의 믿음의 선배</h2>
          <button class="more" type="button" data-act="heroes-all">전체 어록 ›</button>
        </div>
        <article class="card" style="background:linear-gradient(165deg,#FFFDF8,#F9EEDC);border-color:#EEDCBC">
          <div style="display:flex;align-items:center;gap:7px;margin-bottom:8px;flex-wrap:wrap">
            <span class="tag">${esc(h.era)}</span>
            <span style="font-size:.72rem;color:var(--ink-3);font-weight:700">${esc(h.role)}</span>
            <span style="margin-left:auto;font-size:.68rem;color:var(--ink-3)">${idx + 1} / ${HEROES.length}</span>
          </div>
          <div style="font-family:var(--serif);font-size:1.02rem;line-height:1.85;color:#5A3E16">“${esc(h.quote)}”</div>
          <div style="font-size:.72rem;color:var(--ink-3);margin-top:6px">— ${esc(h.name)} · ${esc(h.source)}</div>
          <div style="border-top:1px dashed var(--line-2);margin:11px 0 9px"></div>
          <p style="margin:0 0 7px;font-size:.84rem;color:var(--ink-2);line-height:1.7"><b style="color:#7A5216">사역</b> · ${esc(h.ministry)}</p>
          <p style="margin:0;font-size:.84rem;color:#4C3B28;line-height:1.7"><b style="color:var(--sage)">오늘의 묵상</b> · ${esc(h.point)}</p>
          <div class="today-actions">
            <button class="btn btn-sm" type="button" data-act="hero-prev">‹ 이전 선배</button>
            <button class="btn btn-sm" type="button" data-act="hero-next">다음 선배 ›</button>
            <button class="btn btn-sm" type="button" data-act="heroes-all">전체 어록</button>
          </div>
        </article>
      </section>`;
  }

  /* ── 묵상 도우미 시트 ─────────────────── */
  function openMoodSheet(key, echo) {
    ensureStatic().then(() => {
      const m = (MOODS || []).find(x => x.key === key);
      if (!m) return;
      const echoHtml = echo ? `<div class="mood-echo">“${esc(echo)}”<br><span>그 마음에 이 말씀을 드립니다.</span></div>` : '';
      openSheet(`
        <div class="sheet-grab"></div>
        <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
        <h2>${m.emoji} ${esc(m.label)}</h2>
        <p class="sub">말씀 한 줄과 짧은 기도로 마음을 내려놓아 보세요.</p>
        ${echoHtml}
        <p style="font-size:.9rem;color:#4A3B2E;line-height:1.8;margin:0 0 14px">${esc(m.message)}</p>
        ${m.verses.map(v => `
          <div class="card card-tight" style="margin-bottom:9px">
            <div style="font-size:.72rem;font-weight:800;color:var(--gold-dark);margin-bottom:5px">${esc(v.label)}</div>
            <div class="verse-body" style="font-size:.97rem">${verseHtml(v)}</div>
            <div class="today-actions">
              <button class="btn btn-sm" type="button" data-act="go" data-go="#/bible/${v.book}/${v.chapter}" data-close="1">본문 보기</button>
              <button class="btn btn-sm" type="button" data-act="card" data-close="1" data-b="${v.book}" data-c="${v.chapter}" data-v="${v.range}">말씀카드</button>
            </div>
          </div>`).join('')}
        <div class="today" style="margin-top:4px">
          <div class="today-label">짧은 기도</div>
          <p style="margin:7px 0 0;font-size:.9rem;line-height:1.8;color:#4A3B2E">${esc(m.prayer)}</p>
        </div>
        <p style="font-size:.85rem;color:var(--ink-2);margin:12px 0 0"><b style="color:var(--gold-dark)">생각해 보기</b> · ${esc(m.question)}</p>
        <p style="font-size:.85rem;color:var(--ink-2);margin:6px 0 0"><b style="color:var(--sage)">작은 실천</b> · ${esc(m.action)}</p>
        <div class="today-actions">
          <button class="btn btn-sm btn-block" type="button" data-act="prayer-new" data-title="${esc(m.label)} 기도">기도 제목으로 담기</button>
        </div>
      `);
    });
  }

  /* ── 성경 읽기 ────────────────────────── */
  async function pageBible(route) {
    const b = route.p[1] && BMAP[route.p[1]] ? route.p[1] : S.lastRead.b;
    const book = BMAP[b] || BOOKS[18];
    let c = parseInt(route.p[2], 10);
    if (!c || c < 1 || c > book.chapters) c = Math.min(S.lastRead.c || 1, book.chapters);
    if (S.lastRead.b !== b || S.lastRead.c !== c) { S.lastRead = { b, c }; save(); }
    const token = ++renderToken;
    const mode = S.trans || 'kr';
    const trMode = isTransMode(mode) ? mode : 'kr';

    view.innerHTML = readerShell(book, c, mode) + `<div id="readerBody"></div>`;
    ttsSyncLayout();
    const body = $('#readerBody');
    body.innerHTML = `<div class="empty">본문을 불러오는 중입니다…</div>`;
    let data;
    try {
      if (mode === 'bsb') await ensureBsbMap();
      data = await loadBook(b, trMode);
    } catch (err) {
      body.innerHTML = `<div class="card"><b>본문을 불러오지 못했습니다.</b><p style="font-size:.85rem;color:var(--ink-2)">인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p></div>`;
      return;
    }
    if (token !== renderToken) return;
    const verses = data.chapters[c - 1] || [];
    const cm = CMT[b + '.' + c];
    let html = '';
    if (mode === 'kr') html = readerKr(b, c, verses, cm);
    else if (isTransMode(mode)) html = readerTrans(b, c, data, verses, mode);
    else if (mode === 'easy') html = readerEasy(b, c, cm);
    else if (mode === 'note') html = readerNote(b, c, cm);
    else html = readerNiv(b, c);
    const hasText = (mode === 'kr' || isTransMode(mode)) && verses.length > 0;
    body.innerHTML = html + (hasText ? readPillHtml(b, c) : '') + chapterNav(b, c, mode);
    if (mode === 'kr' && verses.length) mountTts(b, c, verses, false);
    else if (mode === 'bsb' && verses.length && bsbAudioUrl(b, c)) mountTts(b, c, verses, true);
    else unmountTts();
    /* 이 장을 읽기 시작 — 12초 머물기·끝까지 스크롤·다음 장 이동·오디오 완청으로 통계에 잡힙니다 */
    startReadSession(b, c, hasText);
    const target = Number(route.q.get("v")); if(target>0){const row=body.querySelector(`[data-v="${target}"]`);if(row){row.style.outline="2px solid var(--sage)";row.scrollIntoView({block:"center"});}}
  }

  function readerShell(book, c, mode) {
    return `
      <div class="reader-top">
        <div class="reader-bar"><button class="icon-btn search-btn" data-act="go" data-go="#/search" aria-label="말씀 검색"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.6" fill="#FFF6E4" stroke="#8A5A18" stroke-width="2.1"/><path d="M15.6 15.6 21 21" stroke="#8A5A18" stroke-width="2.6" stroke-linecap="round"/></svg></button>
          <button class="reader-title" type="button" data-act="pick-book">
            <span>${esc(book.name)} ${c}장</span><span class="chev">▾</span>
          </button>
          <button class="icon-btn" type="button" data-act="pick-chapter" aria-label="장 선택" title="장 선택">☰</button>
          <button class="icon-btn" type="button" data-act="toggle-bm-ch" aria-label="현재 장 북마크" title="현재 장 북마크">☆</button>
        </div>
        <div class="seg trans-seg reader-seven" role="tablist" aria-label="성경 번역본과 해설">
          <button role="tab" aria-label="개역한글" aria-selected="${mode === 'kr'}" type="button" data-act="trans" data-mode="kr"><span>개역</span><span>한글</span></button>
          <button role="tab" aria-label="개역개정" aria-selected="${mode === 'niv'}" type="button" data-act="trans" data-mode="niv"><span>개역</span><span>개정</span></button>
          <button role="tab" aria-label="현대영어" aria-selected="${mode === 'bsb'}" type="button" data-act="trans" data-mode="bsb"><span>현대</span><span>영어</span></button>
          <button role="tab" aria-label="KJV" aria-selected="${mode === 'kjv'}" type="button" data-act="trans" data-mode="kjv"><span>KJV</span></button>
          <button role="tab" aria-label="원어" aria-selected="${mode === 'orig'}" type="button" data-act="trans" data-mode="orig"><span>원어</span></button>
          <button role="tab" aria-label="쉬운 풀이" aria-selected="${mode === 'easy'}" type="button" data-act="trans" data-mode="easy"><span>쉬운</span><span>풀이</span></button>
          <button role="tab" aria-label="주석" aria-selected="${mode === 'note'}" type="button" data-act="trans" data-mode="note"><span>주석</span></button>
        </div>
      </div>`;
  }

  function readerKr(b, c, verses, cm) {
    const rows = verses.map((t, i) => {
      const v = i + 1;
      const k = `${b}.${c}.${v}`;
      const hl = S.highlight[k] ? ` hl-${S.highlight[k]}` : '';
      const bm = S.bookmarks.some(x => x.b === b && x.c === c && x.v === v);
      const note = S.notes[k];
      return `
        <div class="vrow${bm ? ' mark-bm' : ''}" data-act="verse" data-b="${b}" data-c="${c}" data-v="${v}" role="button" tabindex="0" aria-label="${v}절">
          <span class="vn">${v}</span>
          <span class="vt"><span class="${hl.trim()}">${esc(t)}</span></span>
        </div>
        ${note ? `<div class="vnote">✎ ${esc(note)}</div>` : ''}`;
    }).join('');
    return `
      ${cm ? `<div class="oneline"><small>이 장의 한 줄 · ${esc(cm.title)}</small>${esc(cm.oneLine)}</div>` : ''}
      <div class="verses">${rows}</div>
      <p class="reader-hint">절을 누르면 형광펜·북마크·메모를 할 수 있어요.</p>`;
  }

  function readerEasy(b, c, cm) {
    if (!cm) return noCommentary(b, c, '쉬운 풀이');
    return `
      <div class="doc">
        <div class="oneline"><small>이 장의 한 줄 · ${esc(cm.title)}</small>${esc(cm.oneLine)}</div>
        <h3>쉬운 말로 읽기</h3>
        <div class="easy-block">${cm.easy.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        <h3>절별로 짚어 보기</h3>
        <div class="maplist">
          ${(cm.map || []).map(m => `<button type="button" data-act="jump-verse" data-b="${b}" data-c="${c}" data-v="${parseInt(m.v, 10)}"><b>${esc(m.v)}절</b>${esc(m.t)}</button>`).join('')}
        </div>
      </div>
      <div class="notice" style="margin-top:14px">
        <b>쉬운 풀이</b>는 빛든말씀이 정리한 해설입니다. 성경 본문을 대신하지 않으며, 개역한글 본문과 함께 읽도록 만들었습니다.
      </div>`;
  }

  function readerNote(b, c, cm) {
    if (!cm) return noCommentary(b, c, '주석');
    return `
      <div class="doc">
        <div class="oneline"><small>이 장의 한 줄 · ${esc(cm.title)}</small>${esc(cm.oneLine)}</div>
        <h3>배경</h3>
        <p>${esc(cm.background)}</p>
        <h3>핵심 교훈</h3>
        <ul class="pointlist">${(cm.points || []).map(p => `<li>${esc(p)}</li>`).join('')}</ul>
        <h3>적용</h3>
        <ul class="pointlist">${(cm.apply || []).map(p => `<li>${esc(p)}</li>`).join('')}</ul>
        <h3>절별 주석</h3>
        <div class="notelist">
          ${(cm.notes || []).map(n => `<div class="note"><b>${esc(n.v)}절</b><span>${esc(n.t)}</span></div>`).join('')}
        </div>
      </div>
      <div class="notice" style="margin-top:14px">
        이 주석은 빛든말씀이 성경 본문을 읽도록 돕기 위해 직접 정리한 해설입니다. 교단의 공식 해석과 다를 수 있으니, 본문과 함께 스스로 분별하며 읽어 주세요.
      </div>`;
  }

  function noCommentary(b, c, what) {
    const list = Object.keys(CMT).map(k => {
      const [bb, cc] = k.split('.');
      return `<button class="chip" type="button" data-act="go" data-go="#/bible/${bb}/${cc}" data-close="1">${esc(BMAP[bb].short)} ${cc}장</button>`;
    }).join('');
    return `
      <div class="card">
        <b>이 장의 ${what}은 준비하고 있습니다</b>
        <p style="font-size:.86rem;color:var(--ink-2);line-height:1.75;margin:7px 0 12px">
          빛든말씀은 주요 장부터 정성껏 ${what}을 채워 가고 있습니다. 지금은 개역한글 본문과 개역개정 링크로 함께 읽어 보세요.
        </p>
        <div class="linklist">
          <a class="linkrow" href="${bskLink(b, c)}" target="_blank" rel="noopener">
            <span class="lic">📘</span><span><b>대한성서공회 개역개정 ${c}장</b><small>공식 성경플랫폼에서 바로 보기</small></span><span class="ext">↗</span>
          </a>
        </div>
        <div style="margin-top:13px">
          <div style="font-size:.78rem;font-weight:800;color:var(--ink-2);margin-bottom:7px">${what}이 있는 장 (${Object.keys(CMT).length}장)</div>
          <div class="chips">${list}</div>
        </div>
      </div>`;
  }

  /* 현대영어(BSB) · KJV · 원어(WLC 히브리어 / BYZ 헬라어) 본문 렌더링 (2026-12-23 · smd-v2.7.36) */
  function readerTrans(b, c, data, verses, mode) {
    const trans = data.translation || (mode === 'bsb' ? 'bsb' : mode === 'kjv' ? 'kjv' : 'wlc');
    const isHeb = trans === 'wlc';
    const isGrk = trans === 'byz';
    const rtl = isHeb || data.dir === 'rtl';
    const lang = isHeb ? 'he' : isGrk ? 'gr' : 'en';
    const title = (isHeb && data.titles && data.titles[String(c)]) ? data.titles[String(c)] : '';
    const rows = verses.map((t, i) => {
      const v = i + 1;
      if (!t) return `
        <div class="vrow trow vempty" data-v="${v}">
          <span class="vn">${v}</span>
          <span class="vt">(이 번역본에는 없는 절입니다)</span>
        </div>`;
      return `
        <div class="vrow trow${rtl ? ' rtl' : ''}" data-v="${v}">
          <span class="vn">${v}</span>
          <span class="vt${isGrk ? ' grc' : ''}" lang="${lang}"${rtl ? ' dir="rtl"' : ''}>${esc(t)}</span>
        </div>`;
    }).join('');
    const label = mode === 'bsb' ? '현대영어 · Berean Standard Bible (BSB)'
      : mode === 'kjv' ? 'KJV · King James Version 1769'
      : isHeb ? '원어 · 히브리어 (WLC)'
      : '원어 · 헬라어 (BYZ)';
    const foot = mode === 'bsb'
      ? 'Berean Standard Bible (BSB) · Public Domain (2023-04-30) · BereanBible.com · 낭독: Barry Hays (CC0)'
      : mode === 'kjv'
      ? 'King James Version (1769) · Public Domain (영국 외 지역)'
      : isHeb
      ? '원어(구약) Westminster Leningrad Codex · Public Domain · Open Scriptures Hebrew Bible 경유'
      : '원어(신약) Byzantine Majority Text (Robinson–Pierpont 2018) · Public Domain · byztxt 경유';
    return `
      ${title ? `<div class="vtitle" dir="rtl" lang="he">${esc(title)}</div>` : ''}
      <div class="verses${rtl ? ' rtl-verses' : ''}">${rows}</div>
      <p class="reader-hint reader-attr">${esc(BMAP[b] ? BMAP[b].name : '')} ${c}장 · ${esc(label)}<br>${esc(foot)}${isHeb || isGrk ? '<br>절 정렬: Copenhagen Alliance versification-specification (CC BY-SA 4.0) 기반 canon 좌표' : ''}${mode === 'bsb' ? '<br>듣기: 화면 아래 ▶ 버튼으로 BSB 낭독을 들을 수 있습니다' : ''}</p>`;
  }

  function readerNiv(b, c) {
    const book = BMAP[b];
    return `
      <div class="card">
        <b>개역개정으로 읽기</b>
        <p style="font-size:.86rem;color:var(--ink-2);line-height:1.75;margin:7px 0 13px">
          개역개정은 대한성서공회의 저작권 본문입니다. 빛든말씀은 전문을 복제하지 않고, 공식 사이트의
          <b>${esc(book.name)} ${c}장</b>으로 바로 연결합니다.
        </p>
        <div class="linklist">
          <a class="linkrow" href="${bskLink(b, c)}" target="_blank" rel="noopener">
            <span class="lic">📘</span><span><b>대한성서공회 · 개역개정 ${c}장</b><small>공식 성경플랫폼 (무료 열람)</small></span><span class="ext">↗</span>
          </a>
          <a class="linkrow" href="${youLink(b, c)}" target="_blank" rel="noopener">
            <span class="lic">🎧</span><span><b>YouVersion · ${esc(book.name)} ${c}장</b><small>개역한글 본문과 음성 · 개역개정은 YouVersion에 없습니다</small></span><span class="ext">↗</span>
          </a>
          <a class="linkrow" href="${GP_LINK}" target="_blank" rel="noopener">
            <span class="lic">📱</span><span><b>갓피플성경 앱</b><small>개역개정 역본을 앱에서 볼 수 있습니다</small></span><span class="ext">↗</span>
          </a>
        </div>
        <div class="notice" style="margin-top:13px">
          <b>왜 링크로 연결하나요?</b> 개역개정의 저작권은 대한성서공회에 있어 전문을 앱에 담을 수 없습니다.
          대신 공식 사이트로 정확히 연결해 언제든 같은 장을 이어 읽을 수 있게 했습니다.
        </div>
      </div>`;
  }

  function chapterNav(b, c, mode) {
    const book = BMAP[b];
    const prevC = c > 1 ? c - 1 : null;
    const nextC = c < book.chapters ? c + 1 : null;
    const prevBook = prevC ? null : (book.order > 1 ? BOOKS[book.order - 2] : null);
    const nextBook = nextC ? null : (book.order < BOOKS.length ? BOOKS[book.order] : null);
    const hint = (mode === 'bsb' || mode === 'kjv' || mode === 'orig')
      ? `성경 번역본 · 현대영어(BSB) · KJV · 원어는 모두 퍼블릭 도메인 본문입니다. 절 정렬은 canon 좌표(개역한글 절 번호)를 따릅니다.`
      : `${esc(book.name)} ${c}장 · 성경전서 개역한글판 © 대한성서공회 1961 · 형광펜과 메모는 이 기기에 저장됩니다`;
    return `
      <div class="chapter-nav">
        ${prevC ? `<button class="btn btn-sm" type="button" data-act="go" data-go="#/bible/${b}/${prevC}">‹ ${prevC}장</button>`
        : prevBook ? `<button class="btn btn-sm" type="button" data-act="go" data-go="#/bible/${prevBook.id}/${prevBook.chapters}">‹ ${esc(prevBook.short)} ${prevBook.chapters}장</button>` : '<span></span>'}
        ${nextC ? `<button class="btn btn-sm" type="button" data-act="go" data-go="#/bible/${b}/${nextC}">${nextC}장 ›</button>`
        : nextBook ? `<button class="btn btn-sm" type="button" data-act="go" data-go="#/bible/${nextBook.id}/1">${esc(nextBook.short)} 1장 ›</button>` : '<span></span>'}
      </div>
      <div class="reader-hint">${hint}</div>`;
  }

  /* 책/장 선택 */
  function openBookPicker() {
    const cur = S.lastRead;
    const curBook = BMAP[cur.b];
    const curT = curBook && curBook.testament === 'new' ? 'new' : 'old';
    const oldBooks = BOOKS.filter(b => b.testament === 'old');
    const newBooks = BOOKS.filter(b => b.testament === 'new');
    openSheet(`
      <div class="bp-head">
        <div class="sheet-grab"></div>
        <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
        <h2>성경 책 선택</h2>
        <p class="sub">구약 ${oldBooks.length}권 · 신약 ${newBooks.length}권</p>
        <form class="mood-ask" data-form="jump" style="margin:0 0 10px">
          <input name="q" placeholder="빠른 이동 (예: 요한복음 3, 시 23)" aria-label="빠른 이동">
          <button type="submit">이동</button>
        </form>
        <div class="bp-seg" role="group" aria-label="구약·신약 바로가기">
          <button type="button" data-t="old" aria-pressed="${curT === 'old'}">구약 <span class="n">${oldBooks.length}</span></button>
          <button type="button" data-t="new" aria-pressed="${curT === 'new'}">신약 <span class="n">${newBooks.length}</span></button>
        </div>
      </div>
      <div class="book-list bp-list">
        <div class="bp-sec" data-t="old">구약</div>
        ${oldBooks.map(bookRow(cur)).join('')}
        <div class="bp-sec" data-t="new">신약</div>
        ${newBooks.map(bookRow(cur)).join('')}
      </div>
    `, sheet => {
      sheet.classList.add('bp-open');
      const list = sheet.querySelector('.bp-list');
      const secNew = sheet.querySelector('.bp-sec[data-t="new"]');
      const segBtns = $$('.bp-seg button', sheet);
      let lockUntil = 0;
      const setSeg = t => segBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
      const syncSeg = () => {
        if (Date.now() < lockUntil) return;
        const lr = list.getBoundingClientRect();
        const nr = secNew.getBoundingClientRect();
        setSeg(nr.top <= lr.top + 10 ? 'new' : 'old');
      };
      const jump = (t, smooth) => {
        const sec = sheet.querySelector(`.bp-sec[data-t="${t}"]`);
        if (!sec) return;
        const lr = list.getBoundingClientRect();
        const top = t === 'old' ? 0 : Math.max(0, list.scrollTop + sec.getBoundingClientRect().top - lr.top - 4);
        lockUntil = Date.now() + (smooth ? 800 : 0);
        list.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
        setSeg(t);
      };
      segBtns.forEach(b => b.addEventListener('click', () => jump(b.dataset.t, true)));
      list.addEventListener('scroll', syncSeg, { passive: true });
      if (curT === 'new') jump('new', false);
      else setSeg(curT);
    });
  }
  function bookRow(cur) {
    return b => `
      <div class="book-row">
        <span class="bn">${esc(b.short)}</span>
        <button type="button" data-act="go" data-go="#/bible/${b.id}/${b.id === cur.b ? cur.c : 1}" data-close="1" ${b.id === cur.b ? 'style="color:#8C5B12"' : ''}>${esc(b.name)}</button>
        <span class="bch">${b.chapters}장</span>
      </div>`;
  }
  function openChapterPicker() {
    const { b, c } = S.lastRead;
    const book = BMAP[b];
    /* 2026-12-23 v2.7.41 — 지금 듣고(읽고) 있는 장을 장 선택 목록에서도 또렷하게: '듣는 중' 배지 + 금색 테두리 */
    const listening = !!(TTS.b === b && TTS.c === c && TTS.verses && TTS.verses.length && document.querySelector('.verses'));
    const curV = listening ? (TTS.drama ? (TTS.curVerse >= 0 ? TTS.curVerse + 1 : 0) : TTS.idx + 1) : 0;
    const cells = [];
    for (let i = 1; i <= book.chapters; i++) {
      const rd = isRead(b, i);
      const isCur = i === c;
      cells.push(`<button type="button" class="${isCur ? 'cur' : rd ? 'read' : ''}${isCur && listening ? ' listening' : ''}" data-act="go" data-go="#/bible/${b}/${i}" data-close="1"${isCur ? ' aria-current="true"' : ''}>${i}${isCur && listening ? '<span class="ch-live">▶</span>' : ''}</button>`);
    }
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>${esc(book.name)} · 장 선택</h2>
      <p class="sub">${listening ? `<b class="chp-live">▶ 지금 읽는 곳 · ${esc(book.name)} ${c}장${curV ? ` ${curV}절` : ''}</b><br>` : ''}읽은 장은 연한 색으로 표시됩니다</p>
      <div class="chapter-grid">${cells.join('')}</div>
    `, sheet => {
      const curEl = sheet.querySelector('.chapter-grid button.cur');
      if (curEl) setTimeout(() => { try { curEl.scrollIntoView({ block: 'center' }); } catch (e) {} }, 30);
    });
  }

  /* 절 시트 */
  async function openVerseSheet(b, c, v) {
    const data = await loadBook(b);
    const t = (data.chapters[c - 1] || [])[v - 1];
    if (!t) return;
    const k = `${b}.${c}.${v}`;
    const cur = S.highlight[k] || '';
    const bm = S.bookmarks.some(x => x.b === b && x.c === c && x.v === v);
    const note = S.notes[k] || '';
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>${refLabel(b, c, v)}</h2>
      <p class="sub">개역한글</p>
      <div class="vsel"><span class="vnum">${v}</span>${esc(t)}</div>
      <div class="act-grid">
        <button class="act ${bm ? 'on' : ''}" type="button" data-act="toggle-bm" data-b="${b}" data-c="${c}" data-v="${v}"><span class="ai">${bm ? '★' : '☆'}</span>북마크</button>
        <button class="act ${note ? 'on' : ''}" type="button" data-act="note-edit" data-b="${b}" data-c="${c}" data-v="${v}"><span class="ai">✎</span>메모</button>
        <button class="act" type="button" data-act="copy-verse" data-b="${b}" data-c="${c}" data-v="${v}"><span class="ai">⧉</span>복사</button>
        <button class="act" type="button" data-act="card" data-close="1" data-b="${b}" data-c="${c}" data-v="${v}"><span class="ai">🖼</span>말씀카드</button>
      </div>
      <div style="font-size:.76rem;font-weight:800;color:var(--ink-2);margin-bottom:7px">형광펜</div>
      <div class="hl-row">
        ${FLAGS.map(f => `<button class="hl-dot ${f ? '' : 'none'} ${cur === f ? 'sel' : ''}" type="button" data-act="set-hl" data-b="${b}" data-c="${c}" data-v="${v}" data-color="${f}" aria-label="${f ? HL_LABEL[f] : '지우기'}"></button>`).join('')}
      </div>
      <button class="btn btn-block btn-sm" type="button" data-act="prayer-new" data-title="${refLabel(b, c, v)} 말씀 기도" data-body="${esc(t)}">이 말씀으로 기도 제목 만들기</button>
      ${note ? `<div class="vnote" style="margin:12px 0 0 0">✎ ${esc(note)}</div>` : ''}
    `);
  }

  function openNoteEditor(b, c, v) {
    const k = `${b}.${c}.${v}`;
    const cur = S.notes[k] || '';
    replaceSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>${refLabel(b, c, v)} 메모</h2>
      <p class="sub">나만 보는 묵상 메모입니다 · 이 기기에 저장</p>
      <form data-form="note" data-b="${b}" data-c="${c}" data-v="${v}">
        <div class="field">
          <textarea name="text" placeholder="오늘 이 말씀이 내게 말하는 것…" style="min-height:120px">${esc(cur)}</textarea>
        </div>
        <div class="today-actions">
          <button class="btn btn-primary" type="submit">저장</button>
          ${cur ? `<button class="btn" type="button" data-act="note-del" data-b="${b}" data-c="${c}" data-v="${v}">삭제</button>` : ''}
        </div>
      </form>
    `);
  }

  /* ── 통독·기도 ────────────────────────── */
  function pagePlan(route) {
    const t = route.q.get('t') || 'read';
    view.innerHTML = `
      <div class="page-head">
        <h1>통독</h1>
        <p>말씀을 읽고, 기도로 이어 가는 하루</p>
      </div>
      <div class="plantabs" role="tablist">
        <button role="tab" aria-selected="${t === 'read'}" type="button" data-act="go" data-go="#/plan">통독</button>
        <button role="tab" aria-selected="${t === 'prayer'}" type="button" data-act="go" data-go="#/plan?t=prayer">기도 제목</button>
        <button role="tab" aria-selected="${t === 'gratitude'}" type="button" data-act="go" data-go="#/plan?t=gratitude">감사 일기</button>
      </div>
      ${t === 'prayer' ? planPrayer() : t === 'gratitude' ? planGratitude() : planRead()}
    `;
  }

  /* 통독 화면 전용: 66권 누적 읽음 기록(S.read)은 그대로 유지합니다. */
  function planReadingOrder() {
    return S.plan.order === 'nt-first' ? 'nt-first' : 'ot-first';
  }
  function planReadingBooks(order) {
    const old = BOOKS.filter(book => book.testament !== 'new');
    const nt = BOOKS.filter(book => book.testament === 'new');
    return order === 'nt-first' ? nt.concat(old) : old.concat(nt);
  }
  function planReadingSummary(order, testamentFilter) {
    const books = planReadingBooks(order);
    let total = 0, done = 0, next = null;
    const rows = books.map(book => {
      let read = 0, unread = null;
      for (let c = 1; c <= book.chapters; c++) {
        total++;
        if (isRead(book.id, c)) { read++; done++; }
        else {
          if (unread === null) unread = c;
          if (next === null) next = { b: book.id, c };
        }
      }
      return { b: book.id, name: book.name, total: book.chapters, read, unread,
        pct: Math.round(read / book.chapters * 1000) / 10 };
    });
    const rank = new Map(BOOKS.map((book, i) => [book.id, i]));
    /* 2026-12-29 · smd-v2.7.105 — '읽던 성경 3권': 100% 완독한 책은 빼고, 읽는 중(0% < 진도 < 100%)인 책만
       최근에 읽은 순 → 진도 높은 순으로 최대 3권. (읽던 책이 3권 미만이면 있는 만큼만) */
    const lastReadOn = {};
    Object.keys(S.read || {}).forEach(k => {
      const bk = String(k).split('.')[0];
      const day = String(S.read[k] || '');
      if (!lastReadOn[bk] || day > lastReadOn[bk]) lastReadOn[bk] = day;
    });
    /* 2027-01-01 — '구약부터'/'신약부터' 클릭 시 읽던 성경 3권도 그 언약(미완독)만으로 거릅니다. 첫 진입(필터 없음)은 전체 통합 순위. */
    const top = rows.filter(row => row.read > 0 && row.read < row.total)
      .filter(row => !testamentFilter || (testamentFilter === 'old' ? BMAP[row.b].testament !== 'new' : BMAP[row.b].testament === 'new'))
      .sort((a, b) => String(lastReadOn[b.b] || '').localeCompare(String(lastReadOn[a.b] || ''))
        || b.read / b.total - a.read / a.total || rank.get(a.b) - rank.get(b.b)).slice(0, 3);
    return { total, done, pct: total ? Math.round(done / total * 1000) / 10 : 0, next, top };
  }
  function planRead() {
    const order = planReadingOrder();
    const topFilter = (S.plan.topFilter === 'old' || S.plan.topFilter === 'new') ? S.plan.topFilter : null;
    const summary = planReadingSummary(order, topFilter);
    const route = summary.next;
    const nextName = route ? `${esc(BMAP[route.b].name)} ${route.c}${route.b === 'psa' ? '편' : '장'}` : '성경 1독 완료!';
    const sequence = order === 'nt-first' ? '마태복음 → 요한계시록 → 창세기 → 말라기' : '창세기 → 말라기 → 마태복음 → 요한계시록';
    return `
      <div class="card plan-card plan-reading-card">
        <div class="pr-head"><h2>성경 1독</h2><strong>누적 ${summary.done.toLocaleString('ko-KR')} / ${summary.total.toLocaleString('ko-KR')}장 · ${summary.pct}%</strong></div>
        <p class="sub">원하는 순서로 성경 전체를 읽어 보세요.</p>
        <div class="pr-order" aria-label="성경 읽는 순서">
          <button class="chip ${order === 'ot-first' ? 'on' : ''}" type="button" data-act="plan-order" data-order="ot-first" aria-pressed="${order === 'ot-first'}">구약부터</button>
          <button class="chip ${order === 'nt-first' ? 'on' : ''}" type="button" data-act="plan-order" data-order="nt-first" aria-pressed="${order === 'nt-first'}">신약부터</button>
          <button class="chip pr-chart" type="button" data-act="go" data-go="#/plan/chart" aria-label="통독표 열기">${CHART_GRID_SVG}<span>통독표</span></button>
        </div>
        <p class="pr-sequence">${sequence}</p>
        <div class="pr-next">
          <div><small>${route ? '다음 읽을 장' : '66권을 모두 읽었어요'}</small><b>${nextName}</b></div>
          ${route ? `<button class="btn pr-continue" type="button" data-act="go" data-go="#/bible/${route.b}/${route.c}">이어 읽기 ›</button>` : ''}
        </div>
      </div>
      <div class="card plan-card pr-rank">
        <h2>읽던 성경 3권</h2>
        <p class="sub">${summary.top.length === 3 ? (topFilter === 'old' ? '구약에서 완독하지 않은 책 중 이어 읽기 좋은 3권입니다.' : topFilter === 'new' ? '신약에서 완독하지 않은 책 중 이어 읽기 좋은 3권입니다.' : '완독하지 않은 책 중 이어 읽기 좋은 3권입니다.') : (topFilter === 'old' ? '구약에서 완독하지 않은 책 중 이어 읽을 책입니다.' : topFilter === 'new' ? '신약에서 완독하지 않은 책 중 이어 읽을 책입니다.' : '완독하지 않은 책 중 이어 읽을 책입니다.')}</p>
        ${summary.top.length ? summary.top.map((row, i) => `
          <div class="pr-row">
            <div class="pr-row-info">
              <div class="pr-row-head"><b>${i + 1}. ${esc(row.name)}</b><strong>${row.pct}%</strong></div>
              <div class="progress pr-mid" role="progressbar" aria-label="${esc(row.name)} 읽은 진도" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${row.pct}"><i style="width:${row.pct}%"></i></div>
              <div class="pr-row-meta"><span>${row.read} / ${row.total}장</span><span>다음 ${row.unread}${row.b === 'psa' ? '편' : '장'}</span></div>
            </div>
            <button class="btn pr-book-link" type="button" data-act="go" data-go="#/bible/${row.b}/${row.unread || 1}">이어 읽기 ›</button>
          </div>`).join('') : `<p class="pr-empty">${topFilter === 'old' ? '구약에서 아직 읽고 있는 책이 없어요. 구약을 읽기 시작하면 이어 읽을 책이 여기에 표시됩니다.' : topFilter === 'new' ? '신약에서 아직 읽고 있는 책이 없어요. 신약을 읽기 시작하면 이어 읽을 책이 여기에 표시됩니다.' : '아직 읽고 있는 책이 없어요. 성경을 읽기 시작하면 이어 읽을 책이 여기에 표시됩니다.'}</p>`}
      </div>
      <p class="pr-note">읽은 기록은 날짜와 상관없이 저장됩니다. 별도 체크가 필요 없습니다.</p>
      <button class="btn btn-block pr-prayer" type="button" data-act="go" data-go="#/prayer">오늘 기도하기</button>`;
  }

  /* ── 통독표 v2 (2026-12-29 · smd-v2.7.105) ─────────────────────────
     66권 통독 현황을 구약 39권(4×10) / 신약 27권(3×9) 한 화면에(390×844, 스크롤 0).
     상단 헤더는 ← · 구약 | 신약 · 공유 뿐 — 범례·요약·미리보기 문구는 넣지 않습니다(대표님 지시).
     칸을 누르면 그 책으로 이어서(다음 읽을 장, 완독·미독은 1장) 열립니다. */
  const CHART_GRID_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/></svg>';
  const CHART_BACK_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.2 7.7 12l6.8 6.8"/></svg>';
  const CHART_SHARE_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.35 10.7l7.3-4.4M8.35 13.3l7.3 4.4"/></svg>';
  let chartTab = 'ot';   /* 통독표에서 마지막으로 보던 쪽 — 통독표 → 성경 → 뒤로 와도 그대로 */
  function chartBookStats() {
    return BOOKS.map(book => {
      let read = 0, unread = null;
      for (let c = 1; c <= book.chapters; c++) {
        if (isRead(book.id, c)) read++;
        else if (unread === null) unread = c;
      }
      const full = book.chapters > 0 && read >= book.chapters;
      return { b: book.id, name: book.name, testament: book.testament, total: book.chapters, read, unread, full,
        cls: full ? 'done' : read > 0 ? 'mid' : 'un',
        pct: full ? 100 : Math.round(read / book.chapters * 100) };
    });
  }
  function chartCellHtml(x) {
    const len = x.name.length;
    const nmCls = 'nm' + (len >= 7 ? ' len7' : len === 6 ? ' len6' : len === 5 ? ' len5' : '');
    const label = x.cls === 'done' ? '완독' : x.pct + '%';
    const fill = x.cls === 'mid' ? `<i class="tp-fill" style="height:${x.pct}%"></i>` : '';
    return `<button type="button" class="tp-bk ${x.cls}" data-act="go" data-go="#/bible/${x.b}/${x.unread || 1}" data-name="${esc(x.name)}" data-pct="${x.pct}" aria-label="${esc(x.name)} ${label} · ${x.read}/${x.total}장 열기">${fill}<span class="${nmCls}">${esc(x.name)}</span><span class="pc">${label}</span></button>`;
  }
  function pagePlanChart() {
    const tab = chartTab === 'nt' ? 'nt' : 'ot';
    const list = chartBookStats().filter(x => x.testament === (tab === 'nt' ? 'new' : 'old'));
    view.innerHTML = `
      <div class="tp-wrap">
        <header class="tp-top">
          <button class="tp-back" type="button" data-act="chart-back" aria-label="뒤로 가기">${CHART_BACK_SVG}</button>
          <div class="tp-tabs" role="tablist" aria-label="구약·신약 전환">
            <button class="tp-tab" type="button" role="tab" data-act="chart-tab" data-tab="ot" aria-selected="${tab === 'ot'}">구약</button>
            <button class="tp-tab" type="button" role="tab" data-act="chart-tab" data-tab="nt" aria-selected="${tab === 'nt'}">신약</button>
          </div>
          <button class="tp-share" type="button" data-act="chart-share" aria-label="통독표 공유하기">${CHART_SHARE_SVG}<span>공유</span></button>
        </header>
        <div class="tp-main">
          <div class="tp-grid${tab === 'nt' ? ' nt' : ''}" aria-label="${tab === 'nt' ? '신약' : '구약'} 통독표">${list.map(chartCellHtml).join('')}</div>
        </div>
      </div>`;
  }

  /* 통독표 공유 — 앱의 기존 공유 시트(BDShare)에 통독표 그림(캔버스) + 앱 주소 1개를 실어 보냅니다 */
  function chartRoundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
  function chartShareCanvas(tab) {
    const list = chartBookStats().filter(x => x.testament === (tab === 'nt' ? 'new' : 'old'));
    const cols = tab === 'nt' ? 3 : 4;
    const rows = Math.ceil(list.length / cols);
    const W = 720, PAD = 26, GAP = 12, HEAD = 78, FOOT = 44;
    const cw = (W - PAD * 2 - GAP * (cols - 1)) / cols;
    const ch = tab === 'nt' ? 74 : 62;
    const gridH = rows * ch + (rows - 1) * GAP;
    const H = Math.round(PAD + HEAD + gridH + FOOT + 10);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    ctx.fillStyle = '#FAF9F6'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#2B231C'; ctx.font = `800 27px ${FONT}`;
    ctx.fillText('빛든말씀 통독표', PAD, PAD + 30);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8C5B12'; ctx.font = `800 18px ${FONT}`;
    ctx.fillText(tab === 'nt' ? '신약 27권' : '구약 39권', W - PAD, PAD + 29);
    const y0 = PAD + HEAD;
    const nmBase = tab === 'nt' ? 30 : 25, pctFont = tab === 'nt' ? 15 : 13, pillH = tab === 'nt' ? 24 : 20;
    list.forEach((x, i) => {
      const cx = PAD + (i % cols) * (cw + GAP);
      const cy = y0 + Math.floor(i / cols) * (ch + GAP);
      const done = x.cls === 'done', mid = x.cls === 'mid';
      chartRoundRect(ctx, cx, cy, cw, ch, 14);
      if (done) {
        const g = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
        g.addColorStop(0, '#D9AE61'); g.addColorStop(1, '#B0781F');
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = '#9A691B';
      } else {
        ctx.fillStyle = '#FFFDF8'; ctx.fill();
        if (mid) {
          ctx.save(); chartRoundRect(ctx, cx + 1, cy + 1, cw - 2, ch - 2, 13); ctx.clip();
          const fh = (ch - 2) * x.pct / 100;
          const fg = ctx.createLinearGradient(0, cy + ch - fh, 0, cy + ch);
          fg.addColorStop(0, '#D3E5C2'); fg.addColorStop(1, '#BFD7AA');
          ctx.fillStyle = fg; ctx.fillRect(cx, cy + ch - 1 - fh, cw, fh);
          ctx.fillStyle = '#86AC76'; ctx.fillRect(cx, cy + ch - 1 - fh - 2, cw, 2);
          ctx.restore();
        }
        ctx.strokeStyle = mid ? '#C3D6B2' : '#EFE1CC';
      }
      ctx.lineWidth = 1.5; ctx.stroke();
      /* 책 이름 — 칸 너비에 맞게 크기를 줄여 잘림 0 */
      let nmSize = nmBase;
      ctx.font = `800 ${nmSize}px ${FONT}`;
      while (ctx.measureText(x.name).width > cw - 14 && nmSize > 12) { nmSize -= 1; ctx.font = `800 ${nmSize}px ${FONT}`; }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(x.name).width;
      const nmH = Math.round(nmSize * 1.15);
      const pH = done || mid ? pillH : Math.round(pctFont * 1.25);
      const top = cy + (ch - (nmH + 4 + pH)) / 2;
      const nmY = top + nmH / 2;
      if (mid) {
        chartRoundRect(ctx, cx + cw / 2 - tw / 2 - 6, nmY - nmH / 2, tw + 12, nmH, 7);
        ctx.fillStyle = '#FFFDF8'; ctx.fill();
      }
      ctx.fillStyle = done ? '#FFFFFF' : '#2B231C';
      ctx.fillText(x.name, cx + cw / 2, nmY + 0.5);
      const py = top + nmH + 4 + pH / 2;
      const label = done ? '완독' : x.pct + '%';
      ctx.font = `${done || mid ? 900 : 800} ${pctFont}px ${FONT}`;
      const lw = ctx.measureText(label).width;
      if (done) {
        chartRoundRect(ctx, cx + cw / 2 - lw / 2 - 8, py - pH / 2, lw + 16, pH, pH / 2);
        ctx.fillStyle = 'rgba(255,246,222,.26)'; ctx.fill();
        ctx.fillStyle = '#FFF6DE';
      } else if (mid) {
        chartRoundRect(ctx, cx + cw / 2 - lw / 2 - 8, py - pH / 2, lw + 16, pH, pH / 2);
        ctx.fillStyle = '#FFFDF8'; ctx.fill();
        ctx.strokeStyle = '#A9C398'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#2B5030';
      } else {
        ctx.fillStyle = '#B5A795';
      }
      ctx.fillText(label, cx + cw / 2, py + 0.5);
    });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#8B8175'; ctx.font = `700 15px ${FONT}`;
    ctx.fillText('빛든말씀 · 말씀과 기도의 집', W / 2, y0 + gridH + FOOT / 2 + 2);
    return cv;
  }
  function chartShareFile(tab) {
    const name = `빛든말씀-통독표-${todayKey()}.png`;
    const ready = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(() => {}) : Promise.resolve();
    return ready.then(() => new Promise(resolve => {
      try {
        const cv = chartShareCanvas(tab);
        if (cv.toBlob) cv.toBlob(b => resolve(b || null), 'image/png');
        else { const du = cv.toDataURL('image/png'); resolve(du ? du : null); }
      } catch (e) { resolve(null); }
    })).then(blob => {
      if (!blob) return null;
      if (typeof blob === 'string') {
        const bin = atob(blob.split(',')[1] || '');
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        blob = new Blob([arr], { type: 'image/png' });
      }
      try { return new File([blob], name, { type: 'image/png' }); }
      catch (e) { try { blob.name = name; } catch (e2) {} return blob; }
    });
  }
  function openChartShare() {
    const tab = chartTab === 'nt' ? 'nt' : 'ot';
    const sum = planReadingSummary(planReadingOrder());
    const num = n => n.toLocaleString('ko-KR');
    const imgName = `빛든말씀-통독표-${todayKey()}.png`;
    const text = `빛든말씀 통독표 · 누적 ${num(sum.done)} / ${num(sum.total)}장 (${sum.pct}%)\n${APP_URL}`;
    let fileP = null;
    const getChartFile = () => { if (!fileP) fileP = chartShareFile(tab); return fileP; };
    if (!window.BDShare) { copyText(text).then(ok => toast(ok ? '통독표 문구와 주소를 복사했어요' : '복사하지 못했어요', 2800)); return; }
    window.BDShare.open({
      title: '통독표 공유하기',
      sub: `누적 ${num(sum.done)} / ${num(sum.total)}장 · ${sum.pct}% — 보내는 방법을 골라 주세요`,
      accent: '#8C5B12',
      link: APP_URL,
      card: {
        title: '빛든말씀 통독표',
        description: `성경 66권 통독 현황 · 누적 ${num(sum.done)} / ${num(sum.total)}장 (${sum.pct}%)`,
        link: APP_URL,
        buttonTitle: '통독표 보기',
        imageUrl: `${APP_URL}assets/images/og-share.png?v=20261222`
      },
      getFile: getChartFile,
      saveName: imgName,
      onSave: (file) => {
        if (!(window.SMDNative && typeof window.SMDNative.saveImage === 'function')) return false;
        try {
          const fr = new FileReader();
          fr.onload = () => {
            try {
              const ok = window.SMDNative.saveImage(String(fr.result || '').split(',')[1] || '', imgName);
              toast(ok ? '통독표를 사진첩에 저장했습니다' : '저장하지 못했습니다');
            } catch (e) { toast('저장하지 못했습니다'); }
          };
          fr.readAsDataURL(file);
          return true;
        } catch (e) { return false; }
      },
      photoLabel: '사진으로 보내기',
      photoSub: '휴대폰 공유창(카톡·문자·인스타)에 통독표 사진으로 보내요',
      photoTitle: '빛든말씀 통독표',
      photoText: text,
      toast: toast
    });
  }

  /* ── 기도 · 신앙 달력 (2026-12-23 기도 달력 → 신앙 달력) ── */
  let calYM = null;
  const RBOOK_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 5.4c2.6-.9 5.2-.8 8 .5 2.8-1.3 5.4-1.4 8-.5v12.4c-2.6-.9-5.2-.8-8 .5-2.8-1.3-5.4-1.4-8-.5V5.4Z"/><path d="M11.5 5.9v12.4"/></svg>';
  function calMonth() {
    if (!calYM) { const t = new Date(); calYM = { y: t.getFullYear(), m: t.getMonth() }; }
    return calYM;
  }
  const PRAYER_CATS = ['가족', '건강', '일·사역', '감사', '기타'];
  const PRAYER_CAT_CLS = { '가족': 'fam', '건강': 'health', '일·사역': 'work', '감사': 'thank', '기타': 'etc' };
  function prayerDate(p) { return p.date || String(p.created || '').slice(0, 10) || todayKey(); }
  function prayersOn(date) {
    return S.prayers.filter(p => prayerDate(p) === date)
      .sort((a, b) => (a.answered ? 1 : 0) - (b.answered ? 1 : 0) || String(a.created || '').localeCompare(String(b.created || '')));
  }
  function prayerCalHtml() {
    const { y, m } = calMonth();
    const startDow = new Date(y, m, 1).getDay();
    const lastDay = new Date(y, m + 1, 0).getDate();
    const prevLast = new Date(y, m, 0).getDate();
    const cells = [];
    for (let i = startDow - 1; i >= 0; i--) cells.push({ d: prevLast - i, out: true });
    for (let d = 1; d <= lastDay; d++) cells.push({ d, out: false, date: `${y}-${pad(m + 1)}-${pad(d)}` });
    while (cells.length % 7 !== 0) cells.push({ d: cells.filter(c => c.out && !c.date).length + 1, out: true });
    const tk = todayKey();
    const dow = ['일', '월', '화', '수', '목', '금', '토'];
    const monthTotal = S.prayers.filter(p => String(prayerDate(p)).slice(0, 7) === `${y}-${pad(m + 1)}`).length;
    const ym = `${y}-${pad(m + 1)}`;
    const readDays = readDaysInMonth(ym);
    const now = new Date();
    const isThisMonth = now.getFullYear() === y && now.getMonth() === m;
    const plan = planProgress();
    const todayRead = Object.keys(S.read || {}).filter(k => S.read[k] === tk).length;
    return `<div class="pcal">
      <div class="pcal-head">
        <button type="button" class="pcal-nav" data-act="cal-prev" aria-label="이전 달">‹</button>
        <b class="pcal-title">${y}년 ${m + 1}월</b>
        <button type="button" class="pcal-nav" data-act="cal-next" aria-label="다음 달">›</button>
        <button type="button" class="pcal-today" data-act="cal-today">오늘</button>
      </div>
      <div class="rcal-banner" role="status">
        <span class="rcal-bn-t"><em aria-hidden="true">📖</em> <b>${isThisMonth ? '이번 달' : (m + 1) + '월'} ${readDays}일 읽었어요</b></span>
        <span class="rcal-bn-sub">통독 ${plan.pct}% · 오늘 ${todayRead}장</span>
      </div>
      <div class="pcal-dow">${dow.map((w, i) => `<span class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</span>`).join('')}</div>
      <div class="pcal-grid">
        ${cells.map(c => {
          const rd = c.date ? readingsOn(c.date) : [];
          const aria = c.date ? `${m + 1}월 ${c.d}일${rd.length ? `, 성경 ${rd.length}장 읽음` : ''}` : '';
          return `<button type="button" class="pcal-cell${c.out ? ' out' : ''}${c.date === tk ? ' today' : ''}${rd.length ? ' has-read' : ''}" ${c.date ? `data-act="cal-day" data-date="${c.date}" aria-label="${aria}"` : 'disabled tabindex="-1"'}>
          <span class="pcal-d">${c.d}</span>
          ${rd.length ? `<span class="rcal-mark" title="읽은 말씀 ${rd.length}장" aria-hidden="true">${RBOOK_SVG}<i>${rd.length}</i></span>` : ''}
          ${c.date ? cellChips(c.date) : ''}
        </button>`;
        }).join('')}
      </div>
      <div class="pcal-legend">
        ${PRAYER_CATS.map(c => `<span><i class="pdot ${PRAYER_CAT_CLS[c]}"></i>${c}</span>`).join('')}
        <span class="rcal-lg"><i class="pdot read"></i>읽은 말씀</span>
        <span class="pcal-count">이 달 기도 ${monthTotal}개</span>
      </div>
    </div>`;
  }
  function cellChips(date) {
    const list = prayersOn(date);
    if (!list.length) return '';
    const show = list.slice(0, 2);
    return show.map(p => `<span class="pchip ${PRAYER_CAT_CLS[p.cat] || 'etc'}${p.answered ? ' done' : ''}">${esc(p.title)}</span>`).join('')
      + (list.length > 2 ? `<span class="pchip more">+${list.length - 2}</span>` : '');
  }

  /* 신앙 달력 공유 (2026-12-29 · smd-v2.7.115) — 앱의 기존 공유 시트(BDShare)에
     지금 보고 있는 달력 카드 전체(월 헤더 · 읽기 배너 · 요일 · 날짜 칸/기록 칩 · 범례)를
     그림 1장(캔버스) + 앱 주소 1개로 실어 보냅니다. 통독표 공유와 같은 규칙입니다. */
  function calShareModel() {
    const { y, m } = calMonth();
    const ym = `${y}-${pad(m + 1)}`;
    const startDow = new Date(y, m, 1).getDay();
    const lastDay = new Date(y, m + 1, 0).getDate();
    const prevLast = new Date(y, m, 0).getDate();
    const cells = [];
    for (let i = startDow - 1; i >= 0; i--) cells.push({ d: prevLast - i, out: true });
    for (let d = 1; d <= lastDay; d++) cells.push({ d, out: false, date: `${ym}-${pad(d)}` });
    let tail = 1;
    while (cells.length % 7 !== 0) cells.push({ d: tail++, out: true });
    const now = new Date();
    const tk = todayKey();
    return {
      y, m, ym, cells, tk, plan: planProgress(),
      isThisMonth: now.getFullYear() === y && now.getMonth() === m,
      monthTotal: S.prayers.filter(p => String(prayerDate(p)).slice(0, 7) === ym).length,
      readDays: readDaysInMonth(ym),
      todayCount: prayersOn(tk).length,
      todayRead: Object.keys(S.read || {}).filter(k => S.read[k] === tk).length
    };
  }
  function calFitText(ctx, text, maxW) {
    const s = String(text == null ? '' : text);
    if (ctx.measureText(s).width <= maxW) return s;
    let t = s;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }
  function calBookGlyph(ctx, cx, cy, s, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.2, s * 0.15); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const w = s * 0.52, h = s * 0.4, dip = s * 0.13;
    ctx.beginPath();
    ctx.moveTo(cx, cy - h + dip);
    ctx.quadraticCurveTo(cx - w * 0.5, cy - h, cx - w, cy - h + 1);
    ctx.lineTo(cx - w, cy + h - 1);
    ctx.quadraticCurveTo(cx - w * 0.5, cy + h - 2, cx, cy + h + dip);
    ctx.quadraticCurveTo(cx + w * 0.5, cy + h - 2, cx + w, cy + h - 1);
    ctx.lineTo(cx + w, cy - h + 1);
    ctx.quadraticCurveTo(cx + w * 0.5, cy - h, cx, cy - h + dip);
    ctx.moveTo(cx, cy - h + dip); ctx.lineTo(cx, cy + h + dip);
    ctx.stroke();
    ctx.restore();
  }
  function calShareCanvas() {
    const M = calShareModel();
    const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    const W = 720, PAD = 24, GAP = 6, COLS = 7;
    const rows = Math.ceil(M.cells.length / 7);
    const HEAD = 46, MONTHROW = 50, BANNER = 46, DOWROW = 30, CELL_H = 116, LEGEND = 38, FOOT = 32;
    const cw = (W - PAD * 2 - GAP * (COLS - 1)) / COLS;
    const gridH = rows * CELL_H + (rows - 1) * GAP;
    const gridTop = PAD + HEAD + MONTHROW + BANNER + DOWROW;
    const legendTop = gridTop + gridH + 10;
    const footTop = legendTop + LEGEND;
    const H = Math.round(footTop + FOOT + PAD - 8);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#FAF9F6'; ctx.fillRect(0, 0, W, H);

    /* 1. 맨 위: 빛든말씀 신앙 달력 + 오늘 배지 */
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#2B231C'; ctx.font = `800 25px ${FONT}`;
    ctx.fillText('빛든말씀 신앙 달력', PAD, PAD + 26);
    const badgeT = `${dateKo(M.tk).slice(5)} · 오늘 ${M.todayCount}개`;
    ctx.font = `800 15px ${FONT}`;
    const bw = ctx.measureText(badgeT).width + 26;
    const bh = 30, bx = W - PAD - bw, by = PAD + 2;
    chartRoundRect(ctx, bx, by, bw, bh, 15);
    ctx.fillStyle = '#F7E9CC'; ctx.fill();
    ctx.strokeStyle = '#E3CDA1'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#6D4A08'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(badgeT, bx + bw / 2, by + bh / 2 + 0.5);

    /* 2. 월 헤더 ‹ 2026년 12월 › */
    const my = PAD + HEAD;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2B231C'; ctx.font = `800 27px ${FONT}`;
    const mt = `${M.y}년 ${M.m + 1}월`;
    ctx.fillText(mt, W / 2, my + MONTHROW / 2);
    const mtw = ctx.measureText(mt).width;
    const navS = 38, navY = my + (MONTHROW - navS) / 2;
    [['‹', W / 2 - mtw / 2 - 18 - navS], ['›', W / 2 + mtw / 2 + 18]].forEach(([ch, nx]) => {
      chartRoundRect(ctx, nx, navY, navS, navS, 11);
      ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.strokeStyle = '#E6D4BA'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#3A342C'; ctx.font = `800 24px ${FONT}`;
      ctx.fillText(ch, nx + navS / 2, navY + navS / 2 - 2);
    });

    /* 3. 읽기 배너 */
    const bTop = my + MONTHROW, bH = BANNER;
    const bg = ctx.createLinearGradient(PAD, bTop, W - PAD, bTop + bH);
    bg.addColorStop(0, '#EEF7EC'); bg.addColorStop(1, '#FFFCF2');
    chartRoundRect(ctx, PAD, bTop, W - PAD * 2, bH, 12);
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = '#C9DFC1'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    calBookGlyph(ctx, PAD + 20, bTop + bH / 2, 18, '#1F5A3A');
    ctx.fillStyle = '#1F5A3A'; ctx.font = `900 17px ${FONT}`;
    ctx.fillText(`${M.isThisMonth ? '이번 달' : (M.m + 1) + '월'} ${M.readDays}일 읽었어요`, PAD + 36, bTop + bH / 2 + 0.5);
    ctx.textAlign = 'right'; ctx.fillStyle = '#6B7A66'; ctx.font = `800 14px ${FONT}`;
    ctx.fillText(`통독 ${M.plan.pct}% · 오늘 ${M.todayRead}장`, W - PAD - 14, bTop + bH / 2 + 0.5);

    /* 4. 요일 */
    const dTop = bTop + BANNER;
    const dow = ['일', '월', '화', '수', '목', '금', '토'];
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    dow.forEach((w, i) => {
      ctx.fillStyle = i === 0 ? '#B52229' : i === 6 ? '#2E6B86' : '#6B5748';
      ctx.font = `800 15px ${FONT}`;
      ctx.fillText(w, PAD + i * (cw + GAP) + cw / 2, dTop + DOWROW / 2);
    });

    /* 5. 날짜 칸 — 날짜 숫자 · 읽은 말씀 표시 · 기도 칩(최대 2 + 더) */
    const CHIP = { fam: ['#FFE2CE', '#8A3A12'], health: ['#E5EFCB', '#33552F'], work: ['#DDEEFF', '#22566E'], thank: ['#FFF3D6', '#6D4A08'], etc: ['#EEE6F8', '#4C3A6B'] };
    M.cells.forEach((c, i) => {
      const col = i % 7;
      const cx = PAD + col * (cw + GAP), cy = gridTop + Math.floor(i / 7) * (CELL_H + GAP);
      const rd = c.date ? readingsOn(c.date) : [];
      const list = c.date ? prayersOn(c.date) : [];
      const isToday = c.date === M.tk;
      const hasRead = rd.length > 0;
      chartRoundRect(ctx, cx, cy, cw, CELL_H, 10);
      ctx.fillStyle = c.out ? '#F7F6F2' : isToday ? (hasRead ? '#FFFFFF' : '#FFFCF2') : hasRead ? '#F5FBF2' : '#FDFCFA';
      ctx.fill();
      ctx.strokeStyle = isToday ? '#B07C15' : c.out ? '#F3F1EC' : hasRead ? '#CDE2CE' : '#F0ECE3';
      ctx.lineWidth = isToday ? 2.6 : 1.4; ctx.stroke();
      ctx.save();
      chartRoundRect(ctx, cx, cy, cw, CELL_H, 10); ctx.clip();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 23px ${FONT}`;
      ctx.fillStyle = c.out ? '#BDB6AA' : col === 0 ? '#B52229' : col === 6 ? '#2E6B86' : hasRead ? '#1F5A3A' : isToday ? '#8A5E0C' : '#2A2620';
      ctx.fillText(String(c.d), cx + cw / 2, cy + 16);
      if (!c.out) {
        let yy = cy + 29;
        if (hasRead) {
          const cnt = String(rd.length);
          ctx.font = `900 13px ${FONT}`;
          const tw = ctx.measureText(cnt).width;
          const pw = 22 + tw + 8, ph = 19, px = cx + (cw - pw) / 2;
          chartRoundRect(ctx, px, yy, pw, ph, 9.5);
          ctx.fillStyle = '#E4F3E7'; ctx.fill();
          ctx.strokeStyle = '#B4D6BD'; ctx.lineWidth = 1.2; ctx.stroke();
          calBookGlyph(ctx, px + 11.5, yy + ph / 2, 12, '#226841');
          ctx.fillStyle = '#226841'; ctx.textAlign = 'left';
          ctx.fillText(cnt, px + 19, yy + ph / 2 + 0.5);
          ctx.textAlign = 'center';
          yy += ph + 3;
        }
        if (list.length) {
          const chH = 20, chX = cx + 4, chW = cw - 8;
          list.slice(0, 2).forEach(p => {
            const pair = CHIP[PRAYER_CAT_CLS[p.cat] || 'etc'] || CHIP.etc;
            chartRoundRect(ctx, chX, yy, chW, chH, 5);
            ctx.save();
            if (p.answered) ctx.globalAlpha = 0.7;
            ctx.fillStyle = pair[0]; ctx.fill();
            ctx.fillStyle = pair[1]; ctx.font = `800 13px ${FONT}`;
            const t = calFitText(ctx, p.title, chW - 8);
            ctx.fillText(t, chX + chW / 2, yy + chH / 2 + 0.5);
            if (p.answered) {
              const half = ctx.measureText(t).width / 2 + 1;
              ctx.strokeStyle = pair[1]; ctx.lineWidth = 1.3;
              ctx.beginPath(); ctx.moveTo(chX + chW / 2 - half, yy + chH / 2 + 0.5); ctx.lineTo(chX + chW / 2 + half, yy + chH / 2 + 0.5); ctx.stroke();
            }
            ctx.restore();
            yy += chH + 2;
          });
          if (list.length > 2) {
            chartRoundRect(ctx, chX, yy, chW, chH, 5);
            ctx.fillStyle = '#F1EDE4'; ctx.fill();
            ctx.fillStyle = '#5B574E'; ctx.font = `800 13px ${FONT}`;
            ctx.textAlign = 'center';
            ctx.fillText(`+${list.length - 2}`, chX + chW / 2, yy + chH / 2 + 0.5);
          }
        }
      }
      ctx.restore();
    });

    /* 6. 범례 + 이 달 기도 N개 */
    const lgY = legendTop + LEGEND / 2;
    let lx = PAD + 4;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    [['#F5B78E', '가족', false], ['#B7CF82', '건강', false], ['#9CC6E6', '일·사역', false], ['#E9C567', '감사', false], ['#C3AEDC', '기타', false], ['#4E9A6B', '읽은 말씀', true]].forEach(([color, label, rd]) => {
      ctx.fillStyle = color;
      if (rd) { chartRoundRect(ctx, lx, lgY - 6, 12, 12, 2.5); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(lx + 6, lgY, 6, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = rd ? '#1F5A3A' : '#6B5748';
      ctx.font = `${rd ? 800 : 700} 14px ${FONT}`;
      ctx.fillText(label, lx + 17, lgY + 0.5);
      lx += 17 + ctx.measureText(label).width + 14;
    });
    ctx.textAlign = 'right'; ctx.fillStyle = '#8C5B12'; ctx.font = `800 15px ${FONT}`;
    ctx.fillText(`이 달 기도 ${M.monthTotal}개`, W - PAD - 4, lgY + 0.5);

    /* 7. 꼬리말 */
    ctx.textAlign = 'center'; ctx.fillStyle = '#8B8175'; ctx.font = `700 14px ${FONT}`;
    ctx.fillText('빛든말씀 · 말씀과 기도의 집', W / 2, footTop + FOOT / 2);
    return cv;
  }
  function calShareFile() {
    const M = calShareModel();
    const name = `빛든말씀-신앙달력-${M.ym}.png`;
    const ready = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(() => {}) : Promise.resolve();
    return ready.then(() => new Promise(resolve => {
      try {
        const cv = calShareCanvas();
        if (cv.toBlob) cv.toBlob(b => resolve(b || null), 'image/png');
        else { const du = cv.toDataURL('image/png'); resolve(du || null); }
      } catch (e) { resolve(null); }
    })).then(blob => {
      if (!blob) return null;
      if (typeof blob === 'string') {
        const bin = atob(blob.split(',')[1] || '');
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        blob = new Blob([arr], { type: 'image/png' });
      }
      try { return new File([blob], name, { type: 'image/png' }); }
      catch (e) { try { blob.name = name; } catch (e2) {} return blob; }
    });
  }
  function openCalShare() {
    const M = calShareModel();
    const imgName = `빛든말씀-신앙달력-${M.ym}.png`;
    const text = `빛든말씀 신앙 달력 · ${M.y}년 ${M.m + 1}월 · 이 달 기도 ${M.monthTotal}개 · ${M.readDays}일 읽었어요\n${APP_URL}`;
    let fileP = null;
    const getCalFile = () => { if (!fileP) fileP = calShareFile(); return fileP; };
    if (!window.BDShare) { copyText(text).then(ok => toast(ok ? '신앙 달력 문구와 주소를 복사했어요' : '복사하지 못했어요', 2800)); return; }
    window.BDShare.open({
      title: '신앙 달력 공유하기',
      sub: `${M.y}년 ${M.m + 1}월 · 이 달 기도 ${M.monthTotal}개 · ${M.readDays}일 읽었어요 — 보내는 방법을 골라 주세요`,
      accent: '#8C5B12',
      link: APP_URL,
      card: {
        title: '빛든말씀 신앙 달력',
        description: `${M.y}년 ${M.m + 1}월 신앙 달력 · 기도 ${M.monthTotal}개 · ${M.readDays}일 읽었어요`,
        link: APP_URL,
        buttonTitle: '신앙 달력 보기',
        imageUrl: `${APP_URL}assets/images/og-share.png?v=20261222`
      },
      getFile: getCalFile,
      saveName: imgName,
      onSave: (file) => {
        if (!(window.SMDNative && typeof window.SMDNative.saveImage === 'function')) return false;
        try {
          const fr = new FileReader();
          fr.onload = () => {
            try {
              const ok = window.SMDNative.saveImage(String(fr.result || '').split(',')[1] || '', imgName);
              toast(ok ? '신앙 달력을 사진첩에 저장했습니다' : '저장하지 못했습니다');
            } catch (e) { toast('저장하지 못했습니다'); }
          };
          fr.readAsDataURL(file);
          return true;
        } catch (e) { return false; }
      },
      photoLabel: '사진으로 보내기',
      photoSub: '휴대폰 공유창(카톡·문자·인스타)에 신앙 달력 사진으로 보내요',
      photoTitle: '빛든말씀 신앙 달력',
      photoText: text,
      toast: toast
    });
  }

  function pagePrayer() {
    const items = S.prayers.slice().sort((a, b) => (a.answered ? 1 : 0) - (b.answered ? 1 : 0) || (b.created || '').localeCompare(a.created || ''));
    const open = items.filter(p => !p.answered);
    const done = items.filter(p => p.answered);
    const todayList = prayersOn(todayKey());
    view.innerHTML = `
      <div class="pg-top">
        <img src="assets/images/family/family-pray.jpg" alt="함께 기도하는 가족" class="pg-img">
        <h1 class="pg-title">신앙 달력</h1>
        <span class="pg-badge">${dateKo(todayKey()).slice(5)} · 오늘 ${todayList.length}개</span>
        <button class="pg-share" type="button" data-act="cal-share" aria-label="신앙 달력 공유하기">${CHART_SHARE_SVG}<span>공유</span></button>
      </div>

      <div class="card pray-card pg-card">
        <form class="prayer-form pg-form" data-form="prayer">
          <input id="pTitle" name="title" placeholder="기도제목 — 예) 아이들의 새 학기를 위해" aria-label="기도제목" maxlength="80" required>
          <textarea id="pBody" name="body" rows="1" placeholder="내용 (선택) — 구체적으로 적어 두면 좋아요" aria-label="내용 (선택)"></textarea>
          <div class="pray-row">
            <input id="pDate" name="date" type="date" value="${todayKey()}" aria-label="날짜">
            <select id="pCat" name="cat" aria-label="분류">${PRAYER_CATS.map(c => `<option>${c}</option>`).join('')}</select>
          </div>
          <button class="btn btn-primary btn-block" type="submit">🙏 기도제목 저장</button>
        </form>
      </div>

      <div class="pg-cal">${prayerCalHtml()}</div>

      <div class="section">
        <div class="section-head"><h2>기도 중 (${open.length})</h2></div>
        ${open.length ? open.map(prayerItem).join('') : EMPTY('🕊', '아직 기도제목이 없습니다.<br>오늘 마음에 있는 것을 적어 보세요.')}
      </div>
      ${done.length ? `
      <div class="section">
        <div class="section-head"><h2>응답된 기도 (${done.length})</h2></div>
        ${done.map(prayerItem).join('')}
      </div>` : ''}
      <p class="reader-hint">기도제목과 응답 기록은 이 기기에 저장됩니다. 내 묵상 → 백업에서 파일로 보관할 수 있어요.</p>
      ${prayerWidgetNote()}`;
  }

  function prayerWidgetNote() {
    return `<div class="pray-note">
      홈화면에 <b>오늘의 말씀 위젯</b>을 놓아 두면 앱을 열지 않아도 말씀이 보입니다.
      <button class="btn btn-sm" type="button" data-act="widget-help">위젯 넣는 방법 보기</button>
    </div>`;
  }

  function prayerItem(p) {
    return `
      <div class="pitem ${p.answered ? 'answered' : ''}">
        <div class="pt">
          <b>${esc(p.title)}</b>
          ${p.answered ? '<span class="badge-ans">응답됨</span>' : `<span class="tag">${esc(p.cat || '기도')}</span>`}
        </div>
        <div class="pdate">${dateKo(prayerDate(p))}${p.answered ? ` · 응답 ${dateKo(p.answeredAt)}` : ''}</div>
        ${p.body ? `<p>${esc(p.body)}</p>` : ''}
        <div class="pfoot">
          <button class="btn btn-sm" type="button" data-act="prayer-answer" data-id="${p.id}">${p.answered ? '기도 중으로 되돌리기' : '응답됨으로 표시'}</button>
          <button class="btn btn-sm" type="button" data-act="prayer-edit" data-id="${p.id}">수정</button>
          <button class="btn btn-sm" type="button" data-act="prayer-del" data-id="${p.id}">삭제</button>
        </div>
      </div>`;
  }

  function openDaySheet(date) {
    const list = prayersOn(date);
    const reads = readingsOn(date);
    const range = readRangeLabel(reads);
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>${dateKo(date)} · 신앙 달력</h2>
      <div class="day-read${reads.length ? '' : ' empty'}">
        <div class="day-read-head"><b>📖 이 날 읽은 말씀</b><span>${reads.length ? reads.length + '장' : '기록 없음'}</span></div>
        ${reads.length ? `<p class="day-read-range">${esc(range)}</p>
          <div class="day-read-chips">${reads.map(x => `<span class="day-read-chip">${esc((BMAP[x.b] && BMAP[x.b].short) || x.b)} ${x.c}장</span>`).join('')}</div>`
        : `<p class="day-read-empty">이 날은 기록된 성경 읽기가 없어요. 성경을 읽으면 여기에 저절로 쌓입니다.</p>`}
      </div>
      <h3 class="day-sub">이 날의 기도제목</h3>
      <p class="sub">${list.length ? list.length + '개의 기도제목' : '아직 적은 기도제목이 없습니다'}</p>
      ${list.length ? list.map(p => `
        <div class="ds-item ${p.answered ? 'answered' : ''}">
          <div class="ds-top">
            <b>${esc(p.title)}</b>
            <span class="pchip ${PRAYER_CAT_CLS[p.cat] || 'etc'}">${esc(p.cat || '기도')}</span>
          </div>
          ${p.body ? `<p>${esc(p.body)}</p>` : ''}
          ${p.answered ? `<div class="ds-ans">응답됨 · ${dateKo(p.answeredAt)}</div>` : ''}
          <div class="pfoot">
            <button class="btn btn-sm" type="button" data-act="prayer-answer" data-id="${p.id}">${p.answered ? '기도 중으로' : '✓ 응답 완료'}</button>
            <button class="btn btn-sm" type="button" data-act="prayer-edit" data-id="${p.id}">수정</button>
            <button class="btn btn-sm" type="button" data-act="prayer-del" data-id="${p.id}">삭제</button>
          </div>
        </div>`).join('') : `<div class="empty"><span class="e-ic">🙏</span>이 날의 기도제목을 적어 보세요.</div>`}
      <button class="btn btn-primary btn-block" type="button" data-act="prayer-add-day" data-date="${date}">이 날 기도제목 더하기</button>
    `);
  }

  function openPrayerEditSheet(id, date) {
    const p = id ? S.prayers.find(x => String(x.id) === String(id)) : null;
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>${p ? '기도제목 고치기' : '기도제목 담기'}</h2>
      <p class="sub">이 기기에 저장되고, 신앙 달력에 날짜별로 보입니다.</p>
      <form data-form="prayer" data-close="1" ${p ? `data-edit="${p.id}"` : ''}>
        <div class="field"><label>제목</label><input name="title" maxlength="80" required value="${esc(p ? p.title : '')}"></div>
        <div class="field"><label>내용</label><textarea name="body">${esc(p ? (p.body || '') : '')}</textarea></div>
        <div class="pray-row">
          <div class="field"><label>날짜</label><input name="date" type="date" value="${p ? prayerDate(p) : (date || todayKey())}"></div>
          <div class="field"><label>분류</label><select name="cat">${PRAYER_CATS.map(c => `<option ${p && p.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        </div>
        <button class="btn btn-primary btn-block" type="submit">저장</button>
      </form>
    `);
  }

  function planGratitude() {
    const items = S.gratitude.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const streak = gratitudeStreak();
    return `
      <div class="card">
        <form class="prayer-form" data-form="gratitude">
          <div class="field">
            <label for="gDate">날짜</label>
            <input id="gDate" name="date" type="date" value="${todayKey()}" required>
          </div>
          <div class="field">
            <label for="gText">오늘 감사한 일</label>
            <textarea id="gText" name="text" placeholder="작은 것 하나면 충분합니다. 예) 아이가 웃으며 학교에 갔다." required></textarea>
          </div>
          <button class="btn btn-primary" type="submit">감사 일기 저장</button>
        </form>
      </div>
      <div class="section">
        <div class="section-head"><h2>감사 기록 ${items.length ? `(${items.length})` : ''}</h2>${streak ? `<span style="font-size:.75rem;color:var(--ink-3);font-weight:700">연속 ${streak}일</span>` : ''}</div>
        <div class="card">
          ${items.length ? items.map(g => `
            <div class="gitem">
              <div class="gd"><b>${(g.date || '').slice(8, 10)}</b>${(g.date || '').slice(5, 7)}월</div>
              <p>${esc(g.text)}</p>
              <button class="btn btn-sm" type="button" data-act="gratitude-del" data-id="${g.id}" style="flex:0 0 auto;align-self:flex-start">✕</button>
            </div>`).join('') : EMPTY('🌻', '감사 일기를 쓰면 마음의 눈이 밝아집니다.')}
        </div>
      </div>`;
  }
  function gratitudeStreak() {
    const set = new Set(S.gratitude.map(g => g.date));
    let n = 0;
    const d = new Date(todayKey() + 'T00:00:00');
    for (;;) {
      const k = todayKey(d);
      if (set.has(k)) { n++; d.setDate(d.getDate() - 1); } else break;
    }
    return n;
  }

  /* ── 찬양 ─────────────────────────────── */
  let praiseTag = '전체';
  function pagePraise() {
    const tags = window.SMD_HYMN_TAGS || ['전체'];
    const list = praiseTag === '전체' ? HYMNS : HYMNS.filter(h => h.tag === praiseTag);
    view.innerHTML = `
      <div class="page-head">
        <h1>찬양</h1>
        <div class="card" id="hanoonHymnCard">
          <h2>새찬송가 바로 열기</h2>
          <p>번호를 입력하면 하눈찬송에서 악보·가사·반주를 바로 열어 드립니다.</p>
          <form data-form="hanoon" novalidate style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
            <div class="field">
              <label for="hanoonNum">새찬송가 번호 (1~645)</label>
              <input id="hanoonNum" name="hymn" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="예: 305" autocomplete="off" enterkeyhint="go" aria-describedby="hanoonErr">
            </div>
            <button class="btn btn-primary btn-block" type="submit">악보·가사·반주 바로 보기</button>
            <p id="hanoonErr" class="hanoon-err" role="alert" hidden style="margin:0;font-size:.78rem;font-weight:700;color:#B23A2E;line-height:1.4">1~645 사이의 번호를 입력해 주세요.</p>
          </form>
          <div style="margin-top:13px;padding-top:10px;border-top:1px solid #EFE0C7">
            <p style="margin:0 0 7px;font-size:.76rem;font-weight:700;color:var(--ink-3)">한국찬송가공회 공식 링크 · 공회찬송</p>
            <div style="display:flex;flex-direction:column;gap:6px">
              <a class="btn btn-sm" style="width:100%;min-width:0;font-size:.75rem;min-height:32px" href="https://pkists.net/hymns/" target="_blank" rel="noopener noreferrer">공회찬송 바로 듣기 ↗</a>
              <a class="btn btn-sm" style="width:100%;min-width:0;font-size:.75rem;min-height:32px" href="https://hymnkorea.org/101" target="_blank" rel="noopener noreferrer">악보 보기 (공식 자료실) ↗</a>
              <a class="btn btn-sm" style="width:100%;min-width:0;font-size:.75rem;min-height:32px" href="https://play.google.com/store/apps/details?hl=ko&amp;id=com.hymnkorea.archive" target="_blank" rel="noopener noreferrer">공식 찬송가 앱 ↗</a>
            </div>
            <p style="margin-top:8px;font-size:.75rem;line-height:1.5;color:var(--ink-3)">하눈찬송 번호 열기가 기본이며, 한국찬송가공회 공식 악보·앱 연결은 아래 보조 링크로 그대로 유지됩니다.</p>
          </div>
        </div>
        <p>@빛든강 찬양 · 빛든 유튜브 채널 바로 듣기</p>
      </div>
      <div class="channel-hero">
        <span class="ch-logo" aria-hidden="true">🎶</span>
        <span style="min-width:0;flex:1">
          <h2>빛든강 (LightRiver)</h2>
          <p>찬양·CCM·오케스트라 연주 · 성탄과 수면 기도곡</p>
        </span>
        <a class="ch-cta" href="${CHANNEL}" target="_blank" rel="noopener">채널 열기 ↗</a>
      </div>
      <div class="chips" style="margin-top:13px">
        ${tags.map(t => `<button class="chip ${t === praiseTag ? 'on' : ''}" type="button" data-act="praise-tag" data-tag="${t}">${t}</button>`).join('')}
      </div>
      <div class="hymn-grid">
        ${list.map(h => `
          <a class="hymn" href="https://www.youtube.com/watch?v=${h.id}" target="_blank" rel="noopener" data-act="praise-play" data-id="${h.id}" data-title="${esc(h.title)}">
            <span class="thumb">
              <img src="https://i.ytimg.com/vi/${h.id}/hqdefault.jpg" alt="" loading="lazy" onerror="this.style.display='none'">
              <span class="play"><i>▶</i></span>
            </span>
            <span class="h-t">
              <b>${esc(h.title)}</b>
              <small>${esc(h.sub)}</small>
              <span class="tag">${esc(h.tag)}</span>
            </span>
          </a>`).join('')}
      </div>
      <div class="notice" style="margin-top:14px">
        유튜브 앱이나 웹으로 열립니다. 이동통신 데이터를 사용할 수 있으니 Wi-Fi에서 들으시길 권합니다.
        찬양을 들으며 기도 제목을 함께 올려 보세요.
      </div>
      <section class="section">
        <div class="section-head"><h2>빛든 유튜브 채널</h2><span class="more" style="cursor:default">구독하고 새 영상 받기</span></div>
        <div class="ch-grid">${CHANNELS.map(c => chCard(c)).join('')}</div>
      </section>
      <div class="today-actions">
        <button class="btn btn-sm" type="button" data-act="go" data-go="#/prayer">기도 제목으로 이어가기</button>
      </div>`;
  }

  /* ── 은혜나눔 ─────────────────────────── */
  let shareBoard = '';
  function communityPosts() {
    const all = SEED.concat(S.posts);
    return all.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || String(b.id).localeCompare(String(a.id)));
  }
  /* ── 교계 소식 ─────────────────────────── */
  function newsData() {
    const d = window.SMD_NEWS || {};
    return {
      updated: d.updated || '',
      domestic: Array.isArray(d.domestic) ? d.domestic : [],
      world: Array.isArray(d.world) ? d.world : [],
      magazine: (d.magazine && Array.isArray(d.magazine.items)) ? d.magazine : null
    };
  }
  /* 교계 소식 카드 왼쪽 60×60 대표 타일 — 외부 기사 사진 0건(저작권 100% 안전).
     주제별 그라데이션 + 선형 아이콘 + 짧은 라벨. news.js 각 기사의 cat 값으로 정하고,
     cat 이 없으면 제목·요약 낱말로 자동 추정합니다 (주간 자동 갱신 대비). */
  const NEWS_CATS = {
    nanum: { label: '나눔', icon: '<path d="M12 20.4c-1.9-1.4-7.4-5-7.4-9.5A4.2 4.2 0 0 1 12 8.2a4.2 4.2 0 0 1 7.4 2.7c0 4.5-5.5 8.1-7.4 9.5Z"/>' },
    seongtan: { label: '성탄', icon: '<path d="M11.4 2.9c.8 4.6 3.2 7 7.8 7.8-4.6.8-7 3.2-7.8 7.8-.8-4.6-3.2-7-7.8-7.8 4.6-.8 7-3.2 7.8-7.8Z"/><path d="M18.4 15.6v4M16.4 17.6h4"/>' },
    gido: { label: '기도', icon: '<path d="M9.2 10.4h5.6v8.8H9.2z"/><path d="M12 3c1.8 2 2.6 3.4 2.6 4.7a2.6 2.6 0 0 1-5.2 0C9.4 6.4 10.2 5 12 3Z"/><path d="M7.4 19.2h9.2"/>' },
    bakhae: { label: '박해', icon: '<path d="M12 3.4c3.1 3.6 4.9 6.2 4.9 9.1a4.9 4.9 0 0 1-9.8 0c0-2.9 1.8-5.5 4.9-9.1Z"/><path d="M12 12.4c1.3 1.4 2 2.5 2 3.5a2 2 0 0 1-4 0c0-1 .7-2.1 2-3.5Z"/>' },
    yusan: { label: '유산', icon: '<path d="M5.2 6.4c2.3-.9 4.6-.9 6.8 0 2.2-.9 4.5-.9 6.8 0v12c-2.3-.9-4.6-.9-6.8 0-2.2-.9-4.5-.9-6.8 0v-12Z"/><path d="M12 6.4v12"/><path d="M14.9 9.4v3.2M13.3 11h3.2"/>' },
    malsseum: { label: '말씀', icon: '<path d="M12 6.4c-1.8-1.2-4-1.6-6.4-1.2v11.6c2.4-.4 4.6 0 6.4 1.2 1.8-1.2 4-1.6 6.4-1.2V5.2c-2.4-.4-4.6 0-6.4 1.2Z"/><path d="M12 6.4v11.6"/><path d="M8 9.4c.9.1 1.7.3 2.4.6M8 12.2c.9.1 1.7.3 2.4.6"/>' },
    gyohoe: { label: '교회', icon: '<path d="M12 3.4v6.8"/><path d="M10.4 5.3h3.2"/><path d="M7.2 20.2v-6.6L12 10.2l4.8 3.4v6.6Z"/><path d="M10.4 20.2v-3.2h3.2v3.2"/><path d="M5 20.2h14"/>' },
    sahoe: { label: '사회', icon: '<path d="M12 4.4v14.8M7.6 19.2h8.8M4.4 8h15.2"/><path d="M7.4 8l-2.6 5.2a2.8 2.8 0 0 0 5.2 0L7.4 8ZM16.6 8l-2.6 5.2a2.8 2.8 0 0 0 5.2 0L16.6 8Z"/>' },
    tonggye: { label: '통계', icon: '<path d="M4.6 19.4h14.8"/><path d="M8 19.4v-5.2M12 19.4V9.6M16 19.4v-7.6"/>' },
    seongyo: { label: '선교', icon: '<path d="M20.4 4 3.8 10.8l6.4 2.4 2.3 6.4L20.4 4Z"/><path d="M10.2 13.2 20.4 4"/>' },
    haeoe: { label: '해외', icon: '<circle cx="12" cy="12" r="8.3"/><path d="M3.7 12h16.6"/><path d="M12 3.7c2.5 2.3 3.7 5 3.7 8.3s-1.2 6-3.7 8.3c-2.5-2.3-3.7-5-3.7-8.3s1.2-6 3.7-8.3Z"/>' }
  };
  function newsCatOf(n, tab) {
    const k = String((n && n.cat) || '').toLowerCase();
    if (NEWS_CATS[k]) return k;
    const t = String((n && n.title) || '') + ' ' + String((n && n.summary) || '');
    if (/박해|참수|구금|징역|추방|총격|공격|테러|탄압|단속|차별/.test(t)) return 'bakhae';
    if (/성탄|크리스마스|예수 탄생|베들레헴/.test(t)) return 'seongtan';
    if (/기도|중보/.test(t)) return 'gido';
    if (/유산|역사|문화재|보존/.test(t)) return 'yusan';
    if (/나눔|기부|후원|전달|선물|섬김|봉사|자선|구호/.test(t)) return 'nanum';
    if (/인구|통계|조사|감소|증가율|%/.test(t)) return 'tonggye';
    if (/계시록|세미나|신학|말씀|강해|설교/.test(t)) return 'malsseum';
    if (/선교|전도|복음/.test(t)) return 'seongyo';
    if (/교단|연합|총회|교회협의회|감리회|장로회|침례회/.test(t)) return 'gyohoe';
    if (/인권|난민|탈북|법|정부|사회/.test(t)) return 'sahoe';
    return tab === 'world' ? 'haeoe' : 'gyohoe';
  }
  function newsTile(n, tab) {
    const k = newsCatOf(n, tab);
    const c = NEWS_CATS[k];
    return `<span class="n-tile t-${k}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${c.icon}</svg><em>${esc(c.label)}</em></span>`;
  }
  function newsCard(n, tab) {
    const media = n.thumb
      ? `<img class="n-thumb" src="${esc(n.thumb)}" alt="${esc(n.thumbAlt || n.title)}" width="60" height="60" loading="lazy" decoding="async" />`
      : newsTile(n, tab);
    return `
      <a class="news" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">
        <div class="n-head">
          ${media}
          <div class="n-text">
            <div class="n-top">
              <span class="n-src">${esc(n.source)}</span>
              ${n.badge ? `<span class="n-hot">${esc(n.badge)}</span>` : (n.hot ? '<span class="n-hot">화제</span>' : '')}
              <span class="n-date">${esc(n.date)}</span>
            </div>
            <h3>${esc(n.title)}</h3>
          </div>
        </div>
        <p>${esc(n.summary)}</p>
        <span class="n-open">${esc(n.cta || '원문 기사 보기 ›')}</span>
      </a>`;
  }
  function newsMini(n, flag) {
    return `<a class="m-row" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">
      <span class="m-flag">${esc(flag)}</span><span class="m-t">${esc(n.title)}</span>
    </a>`;
  }
  /* 『순교자의 소리』(The Voice of Martyrs) — 한국순교자의 소리(VOM Korea) 월간 소식지 최신호.
     해외 소식 화면 위쪽에만 표시하며, 공식 소식지 PDF로 연결합니다 (2026-12-22 대표님 지시).
     왼쪽 60×76 표지: m.thumb(직접 생성한 100% 오리지널 리얼리스틱 사진, 120×152 WebP)가 있으면
     그 사진을 채우고, 없으면 실제 표지를 복제하지 않은 미니 표지(딥네이비·골드·버건디 + VOM + 연월)로 대신합니다. */
  const MAG_TONES = ['navy', 'gold', 'burgundy'];
  function newsMagCover(m, i) {
    if (m.thumb) {
      return `<img class="n-mag-cover n-mag-photo" src="${esc(m.thumb)}" alt="${esc(m.thumbAlt || (m.issue + ' 표지'))}" width="60" height="76" loading="lazy" decoding="async" />`;
    }
    return `<span class="n-mag-cover mc-${MAG_TONES[i % MAG_TONES.length]}" aria-hidden="true">
            <b class="mc-k">VOM</b>
            <span class="mc-mid"><svg class="mc-star" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2c.8 4.5 3.1 6.8 7.6 7.6-4.5.8-6.8 3.1-7.6 7.6-.8-4.5-3.1-6.8-7.6-7.6 4.5-.8 6.8-3.1 7.6-7.6Z"/></svg><i class="mc-ln"></i></span>
            <em class="mc-date">${esc(m.date || '')}</em>
          </span>`;
  }
  function newsMagHtml(mag) {
    if (!mag || !mag.items.length) return '';
    return `<section class="n-mag" aria-label="『${esc(mag.name || '순교자의 소리')}』 최신호">
      <div class="n-mag-head">
        <span class="n-mag-kicker">월간 소식지</span>
        <h2>『${esc(mag.name || '순교자의 소리')}』 <span>${esc(mag.en || 'The Voice of Martyrs')}</span></h2>
        <p>${esc(mag.intro || '')}</p>
      </div>
      <div class="n-mag-list">
        ${mag.items.map((m, i) => `<a class="n-mag-card" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">
          ${newsMagCover(m, i)}
          <span class="n-mag-info">
            <span class="n-mag-top">
              <span class="n-mag-issue">${esc(m.issue)}</span>
              ${m.badge ? `<span class="n-mag-badge">${esc(m.badge)}</span>` : ''}
              <span class="n-mag-date">${esc([m.date, m.pages].filter(Boolean).join(' · '))}</span>
            </span>
            <b class="n-mag-t">「${esc(m.title)}」</b>
            <span class="n-mag-p">${esc(m.summary)}</span>
            <span class="n-mag-open">공식 소식지 보기 ›</span>
          </span>
        </a>`).join('')}
      </div>
      ${mag.archiveUrl ? `<a class="n-mag-all" href="${esc(mag.archiveUrl)}" target="_blank" rel="noopener noreferrer">${esc(mag.archiveLabel || '역대 소식지 전체 보기 ›')}</a>` : ''}
    </section>`;
  }
  function pageNews(route) {
    const tab = route.p[1] === 'world' ? 'world' : 'domestic';
    const d = newsData();
    const list = tab === 'world' ? d.world : d.domestic;
    view.innerHTML = `
      <div class="page-head">
        <h1>교계 소식</h1>
        <p>우리나라와 세계 교회의 지금 소식 · 기사를 누르면 원문이 열립니다</p>
      </div>
      <div class="seg news-seg" role="tablist" aria-label="교계 소식 구분">
        <button role="tab" aria-selected="${tab === 'domestic'}" type="button" data-act="go" data-go="#/news">국내 교계 소식</button>
        <button role="tab" aria-selected="${tab === 'world'}" type="button" data-act="go" data-go="#/news/world">해외 소식</button>
      </div>
      ${tab === 'world' ? newsMagHtml(d.magazine) : ''}
      <p class="news-note">최근 보도된 ${tab === 'world' ? '해외 소식' : '국내 교계 소식'} ${list.length}건 · 기준일 ${esc(d.updated)} · 제목과 요약만 싣고 원문으로 안내합니다</p>
      ${list.length ? list.map(n => newsCard(n, tab)).join('') : EMPTY('📰', '소식을 준비하고 있습니다.')}
    `;
  }

  function boardOf(key) { return BOARDS.find(b => b.key === key) || BOARDS[0]; }
  function votesOf(id) { return S.votes[id] || {}; }
  function amensOf(p) { return (p.amens || 0) + (votesOf(p.id).amen ? 1 : 0); }
  function prayersOf(p) { return (p.prayers || 0) + (votesOf(p.id).prayer ? 1 : 0); }
  function commentsOf(p) { return (p.comments || []).concat(S.comments[p.id] || []); }

  function pageShare(route) {
    const boardKey = route.p[1] || shareBoard || '';
    shareBoard = boardKey;
    const tab = boardKey || 'all';
    const list = communityPosts().filter(p => !boardKey || p.board === boardKey);
    view.innerHTML = `
      <div class="page-head">
        <h1>은혜나눔</h1>
        <p>신앙상담 · 간증 · 합심기도 · 우리 교회 자랑</p>
      </div>
      <div class="share-hero">
        <img src="assets/images/family/family-pray.jpg" alt="함께 기도하는 가족">
        <div><b>말씀으로 서로를 세우는 자리</b><span>혼자 감당하지 않아도 됩니다</span></div>
      </div>
      <button class="news-banner" type="button" data-act="go" data-go="#/news">
        <span class="nb-ic" aria-hidden="true">📰</span>
        <span class="nb-t"><b>교계 소식</b><small>국내·세계 교회 화제 이슈를 한눈에</small></span>
        <span class="nb-go" aria-hidden="true">›</span>
      </button>
      <div class="board-grid">
        ${BOARDS.map(b => `
          <button class="board ${tab === b.key ? 'on' : ''}" type="button" data-act="go" data-go="#/share/${b.key}">
            <span class="b-ic">${b.emoji}</span>
            <b>${esc(b.label)}</b>
            <small>${esc(b.desc)}</small>
          </button>`).join('')}
      </div>
      <div class="board-tabs" role="tablist">
        <button role="tab" aria-selected="${tab === 'all'}" type="button" data-act="go" data-go="#/share">전체</button>
        ${BOARDS.map(b => `<button role="tab" aria-selected="${tab === b.key}" type="button" data-act="go" data-go="#/share/${b.key}">${b.emoji} ${esc(b.short || b.label)}</button>`).join('')}
      </div>
      <div class="test-banner">💡 예시 글은 <b>예시</b> 표시가 있습니다. 글·아멘·댓글은 로그인 없이 내 기기에 저장됩니다.</div>
      <div class="today-actions" style="margin:0 0 12px">
        <button class="btn btn-primary btn-sm" type="button" data-act="post-new" data-board="${boardKey || 'counsel'}">✎ 글쓰기</button>
        <button class="btn btn-sm" type="button" data-act="share-export">내 글 내보내기</button>
      </div>
      ${list.length ? list.map(p => postCard(p)).join('') : EMPTY('💬', '이 게시판의 첫 글을 남겨 보세요.')}
      <div class="notice" style="margin-top:12px">
        <b>알려 드립니다</b> · 지금은 이 기기(브라우저)에만 저장되는 구조입니다. 다른 사람과 실시간으로 나누려면
        Firebase·Supabase 같은 무료 백엔드 연결이 필요합니다. 필요하시면 다음 단계로 붙여 드릴 수 있어요.
      </div>`;
  }

  function postCard(p, mini = false) {
    const b = boardOf(p.board);
    const mine = !p.sample;
    return `
      <article class="post" data-act="open-post" data-id="${esc(p.id)}" role="button" tabindex="0">
        <div class="p-top">
          <span class="tag" style="background:#F3E9D8;color:#7A5B2E">${b.emoji} ${esc(b.label)}</span>
          <span class="who">${esc(p.author)}</span>
          <span class="when">${relDate(p.date)}</span>
          ${p.sample ? '<span class="sample-b">예시</span>' : '<span class="sample-b" style="background:#E4EFD6;color:#4F6B3F">내 글</span>'}
        </div>
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.body)}</p>
        <div class="p-foot">
          <span>🙏 기도 ${prayersOf(p)}</span>
          <span>💛 아멘 ${amensOf(p)}</span>
          <span>💬 ${commentsOf(p).length}</span>
        </div>
      </article>`;
  }

  function openPost(id, replace) {
    const p = communityPosts().find(x => String(x.id) === String(id));
    if (!p) return;
    const html = postSheetHtml(p);
    if (replace && sheetStack.length) replaceSheet(html);
    else openSheet(html);
  }

  function postSheetHtml(p) {
    const b = boardOf(p.board);
    const v = votesOf(p.id);
    const cs = commentsOf(p);
    return `
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <div class="post-detail">
        <span class="tag" style="background:#F3E9D8;color:#7A5B2E">${b.emoji} ${esc(b.label)}</span>
        ${p.sample ? '<span class="sample-b" style="margin-left:5px">예시 글</span>' : ''}
        <h2>${esc(p.title)}</h2>
        <div class="meta">${esc(p.author)} · ${dateKo(p.date)}</div>
        <div class="body">${esc(p.body)}</div>
        <div class="vote-row">
          <button class="btn btn-sm ${v.prayer ? 'on' : ''}" type="button" data-act="vote" data-id="${esc(p.id)}" data-kind="prayer">🙏 함께 기도해요 ${prayersOf(p)}</button>
          <button class="btn btn-sm ${v.amen ? 'on' : ''}" type="button" data-act="vote" data-id="${esc(p.id)}" data-kind="amen">💛 아멘 ${amensOf(p)}</button>
        </div>
        ${p.board === 'counsel' ? counselBlock(p) : ''}
        <div class="section-head" style="margin:16px 0 6px"><h2 style="font-size:.9rem">댓글 ${cs.length}</h2></div>
        ${cs.length ? cs.map(c => `<div class="comment"><div class="cwho">${esc(c.author)} <span style="font-weight:600;color:var(--ink-3)">${relDate(c.date)}</span></div><div class="cbody">${esc(c.body)}</div></div>`).join('') : `<p style="font-size:.82rem;color:var(--ink-3);margin:0 0 8px">첫 댓글을 남겨 주세요.</p>`}
        <form data-form="comment" data-id="${esc(p.id)}" style="margin-top:10px">
          <div class="field">
            <textarea name="body" placeholder="따뜻한 한마디를 남겨 주세요." style="min-height:64px" required></textarea>
          </div>
          <div class="today-actions">
            <button class="btn btn-primary btn-sm" type="submit">댓글 남기기</button>
            <button class="btn btn-sm" type="button" data-act="share-post" data-id="${esc(p.id)}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.35 10.7l7.3-4.4M8.35 13.3l7.3 4.4"/></svg>공유하기</button>
          </div>
        </form>
        ${p.sample ? `<div class="notice" style="margin-top:12px">이 글은 앱을 처음 열었을 때 쓸쓸하지 않도록 준비한 <b>예시 글</b>입니다. 실제 사용자가 쓴 글이 아닙니다.</div>`
        : `<div class="notice" style="margin-top:12px">내가 쓴 글입니다. 이 기기에 저장되어 있으며, 백업으로 내보낼 수 있습니다.
            <div style="margin-top:9px"><button class="btn btn-sm" type="button" data-act="post-del" data-id="${esc(p.id)}">이 글 삭제</button></div></div>`}
      </div>
    `;
  }

  function counselBlock(p) {
    const reply = p.aiReply || matchCounsel(p.title + ' ' + p.body);
    if (!reply) return '';
    return `
      <div class="ai-reply">
        <div class="aih">🕊 말씀 위로 답글 · ${esc(reply.title)}</div>
        <p>${esc(reply.text)}</p>
        <div class="refs">${reply.refs.map(r => {
          const m = /^([a-z0-9]+?)(\d+):(.+)$/.exec(r);
          const bb = m ? m[1] : '', cc = m ? m[2] : 1;
          return `<button class="chip" type="button" data-act="go" data-go="#/bible/${bb}/${cc}" data-close="1">${refLabelFromRef(r)}</button>`;
        }).join('')}</div>
      </div>`;
  }

  function refLabelFromRef(ref) {
    const m = /^([a-z0-9]+?)(\d+):(.+)$/.exec(ref);
    if (!m) return ref;
    return refLabel(m[1], m[2], m[3]);
  }
  function matchCounsel(text) {
    if (!REPLIES.length) return FALLBACK;
    let best = null, bestScore = 0;
    REPLIES.forEach(r => {
      let score = 0;
      r.key.forEach(k => { if (text.includes(k)) score += k.length; });
      if (score > bestScore) { bestScore = score; best = r; }
    });
    return best || FALLBACK;
  }
  function randomReply() {
    if (!REPLIES.length) return FALLBACK;
    return REPLIES[Math.floor(Math.random() * REPLIES.length)];
  }

  function openPostEditor(boardKey) {
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>은혜나눔 글쓰기</h2>
      <p class="sub">로그인 없이 쓸 수 있고, 내 기기에 저장됩니다.</p>
      <form data-form="post">
        <div class="field">
          <label for="npBoard">게시판</label>
          <select id="npBoard" name="board">
            ${BOARDS.map(b => `<option value="${b.key}" ${b.key === boardKey ? 'selected' : ''}>${b.emoji} ${esc(b.label)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="npAuthor">이름(닉네임)</label>
          <input id="npAuthor" name="author" placeholder="예) 감사맘" maxlength="20" value="나">
        </div>
        <div class="field">
          <label for="npTitle">제목</label>
          <input id="npTitle" name="title" placeholder="나누고 싶은 이야기의 제목" maxlength="80" required>
        </div>
        <div class="field">
          <label for="npBody">내용</label>
          <textarea id="npBody" name="body" placeholder="편하게 적어 주세요. 신앙상담은 등록하면 말씀 위로 답글이 함께 붙습니다." style="min-height:130px" required></textarea>
        </div>
        <button class="btn btn-primary btn-block" type="submit">등록하기</button>
      </form>
      <div class="notice" style="margin-top:12px">개인정보(연락처·주소 등)는 적지 않으시길 권합니다. 이 글은 이 기기에만 저장됩니다.</div>
    `);
  }

  /* ── 내 묵상 ──────────────────────────── */
  function pageMe(route) {
    const sub = route.p[1] || '';
    if (sub) return pageMeSub(sub);
    const hlCount = Object.keys(S.highlight).filter(k => S.highlight[k]).length;
    const noteCount = Object.keys(S.notes).length;
    const readCount = Object.keys(S.read).length;
    view.innerHTML = `
      <div class="me-hero">
        <h1>내 묵상</h1>
        <p>말씀 앞에 남긴 나의 기록들</p>
        <div class="stat-grid">
          <div class="stat"><b>${S.bookmarks.length}</b><span>북마크</span></div>
          <div class="stat"><b>${hlCount}</b><span>형광펜</span></div>
          <div class="stat"><b>${noteCount}</b><span>메모</span></div>
          <div class="stat"><b>${readCount}</b><span>읽은 장</span></div>
        </div>
      </div>
      <div class="card" style="margin-top:12px">
        <div style="display:flex;align-items:center;gap:10px">
          <div style="flex:1;min-width:0">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <b style="font-size:.92rem">글씨 크기</b>
              <button class="btn btn-sm" data-act="senior" style="min-height:34px;padding:0 10px;font-size:.78rem;line-height:1">큰 글씨 모드</button>
            </div>
            <p style="margin:4px 0 0;font-size:.77rem;color:var(--ink-2)">어르신도 편하게 읽도록</p>
          </div>
          <button class="icon-btn" type="button" data-act="font-down" aria-label="글씨 작게">A−</button>
          <span style="font-size:.8rem;font-weight:800;color:var(--gold-dark);min-width:38px;text-align:center">${['작게', '보통', '크게', '아주 크게'][S.fs - 1] || '보통'}</span>
          <button class="icon-btn" type="button" data-act="font-up" aria-label="글씨 크게">A+</button>
        </div>
      </div>
      <div class="section">
        <div class="section-head"><h2>나의 기록</h2></div>
        <div class="menu">
          <button type="button" data-act="go" data-go="#/me/bookmarks"><span class="mi">★</span>북마크 <span class="chev">${S.bookmarks.length} ›</span></button>
          <button type="button" data-act="go" data-go="#/me/highlights"><span class="mi">🖍</span>형광펜 <span class="chev">${hlCount} ›</span></button>
          <button type="button" data-act="go" data-go="#/me/notes"><span class="mi">✎</span>묵상 메모 <span class="chev">${noteCount} ›</span></button>
          <button type="button" data-act="go" data-go="#/prayer"><span class="mi">🙏</span>기도 제목 <span class="chev">${S.prayers.length} ›</span></button>
          <button type="button" data-act="go" data-go="#/plan?t=gratitude"><span class="mi">🌻</span>감사 일기 <span class="chev">${S.gratitude.length} ›</span></button>
        </div>
      </div>
      <div class="section">
        <div class="section-head"><h2>유튜브 채널</h2></div>
        <div class="menu">
          ${CHANNELS.map(c => `<a href="${subUrl(c)}" target="_blank" rel="noopener"><span class="mi">${c.emoji}</span>${esc(c.name)} <span class="chev">구독 ↗</span></a>`).join('')}
        </div>
      </div>
      <div class="section">
        <div class="section-head"><h2>더 하기</h2></div>
        <div class="menu">
          <button type="button" data-act="go" data-go="#/quiz"><span class="mi">🏅</span>성경 퀴즈 <span class="chev">${S.quizBest ? '최고 ' + S.quizBest + '/10' : '시작'} ›</span></button>
          <button type="button" data-act="go" data-go="#/card"><span class="mi">🖼</span>말씀카드 만들기 <span class="chev">›</span></button>
          <button type="button" data-act="go" data-go="#/me/backup"><span class="mi">💾</span>백업·복원 <span class="chev">›</span></button>
          <button type="button" data-act="widget-help"><span class="mi">📱</span>홈화면 말씀 위젯 <span class="chev">›</span></button>
          <button type="button" data-act="go" data-go="#/me/about"><span class="mi">ℹ</span>앱 정보·본문 출처 <span class="chev">›</span></button>
          <a class="menu" href="privacy.html" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:10px;padding:13px 14px;font-size:.89rem;font-weight:700;color:#4A3927;text-decoration:none">
            <span class="mi">🔒</span>개인정보 처리방침 <span class="chev" style="margin-left:auto;color:var(--ink-3);font-weight:400">↗</span>
          </a>
        </div>
      </div>
      <p class="reader-hint">빛든말씀 v1.1.0 · 무료 · 광고 없음<br>모든 기록은 이 기기 브라우저에만 저장됩니다.</p>`;
  }

  function pageMeSub(sub) {
    let inner = '', title = '';
    if (sub === 'bookmarks') {
      title = '북마크';
      const list = S.bookmarks.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0));
      inner = list.length ? `<div class="card">${list.map(x => `
        <div class="bm-item" data-act="go" data-go="#/bible/${x.b}/${x.c}" role="button" tabindex="0">
          <span class="bmr">${refLabel(x.b, x.c, x.v)}</span>
          <span class="bmt">${esc(x.text || '')}</span>
        </div>`).join('')}</div>` : `<div class="card">${EMPTY('★', '마음에 남은 절을 북마크해 보세요.<br>성경에서 절을 누르면 저장할 수 있습니다.')}</div>`;
    } else if (sub === 'notes') {
      title = '묵상 메모';
      const entries = Object.keys(S.notes).map(k => ({ k, v: S.notes[k] })).filter(x => x.v).sort((a, b) => b.k.localeCompare(a.k));
      inner = entries.length ? `<div class="card">${entries.map(x => {
        const [b, c, v] = x.k.split('.');
        return `<div class="memo-item" data-act="go" data-go="#/bible/${b}/${c}" role="button" tabindex="0">
          <div class="mref">${refLabel(b, c, v)}</div><p>${esc(x.v)}</p></div>`;
      }).join('')}</div>` : `<div class="card">${EMPTY('✎', '묵상 메모가 없습니다.<br>절을 눌러 메모를 남겨 보세요.')}</div>`;
    } else if (sub === 'highlights') {
      title = '형광펜';
      const entries = Object.keys(S.highlight).filter(k => S.highlight[k]);
      inner = entries.length ? `
        <div class="card">
          <div class="chips" style="margin-bottom:6px">
            ${['yellow', 'green', 'pink', 'blue', 'purple'].map(c => `<span class="tag" style="background:var(--hl-${c},#F6EBD9)">${HL_LABEL[c]} ${entries.filter(k => S.highlight[k] === c).length}</span>`).join('')}
          </div>
        </div>
        <div class="card" style="margin-top:10px">${entries.map(k => {
          const [b, c, v] = k.split('.');
          return `<div class="bm-item" data-act="go" data-go="#/bible/${b}/${c}" role="button" tabindex="0">
            <span class="bmr">${refLabel(b, c, v)}</span><span class="bmt">${HL_LABEL[S.highlight[k]] || ''} 형광펜</span></div>`;
        }).join('')}</div>` : `<div class="card">${EMPTY('🖍', '형광펜으로 표시한 절이 없습니다.')}</div>`;
    } else if (sub === 'backup') {
      title = '백업·복원';
      inner = `
        <div class="card">
          <b style="font-size:.92rem">내 기록 백업</b>
          <p class="stat-line" style="margin:6px 0 12px">북마크·형광펜·메모·기도·감사·은혜나눔·퀴즈 기록을 파일 하나(JSON)로 저장합니다. 새 기기에서 복원할 수 있어요.</p>
          <button class="btn btn-primary btn-block" type="button" data-act="backup-download">파일로 내보내기</button>
          <div style="height:10px"></div>
          <label class="btn btn-block" style="cursor:pointer">
            파일에서 복원
            <input type="file" accept="application/json,.json" id="restoreFile" hidden>
          </label>
          <div style="height:10px"></div>
          <button class="btn btn-block" type="button" data-act="backup-text">텍스트로 복사</button>
        </div>
        <div class="notice" style="margin-top:12px">복원은 현재 기록에 덮어씁니다. 먼저 내보내기로 백업해 두세요.</div>
        <div class="section">
          <div class="section-head"><h2>기록 지우기</h2></div>
          <div class="menu"><button class="danger" type="button" data-act="reset-all"><span class="mi">⚠</span>모든 기록 삭제 <span class="chev">›</span></button></div>
        </div>`;
    } else {
      title = '앱 정보';
      inner = `
        <div class="card">
          <b style="font-size:.95rem">빛든말씀 v1.0.8</b>
          <p class="stat-line" style="margin:6px 0 0">성경에 근간을 둔 무료 기독교 웹앱입니다. 광고 없이, 로그인 없이 쓸 수 있습니다.</p>
        </div>
        <div class="card">
          <b style="font-size:.9rem">본문과 저작권</b>
          <ul class="pointlist" style="margin-top:8px">
            <li>성경 본문: <b>성경전서 개역한글판 © 대한성서공회 1961</b> — 대한성서공회가 저작재산권 보호기간(50년) 만료로 저작권료 없이 사용할 수 있다고 안내하는 본문입니다. 저작인격권(성명표시권·동일성유지권)을 지켜 역본 이름과 출처를 그대로 밝히고, 본문을 고치지 않았습니다. (문의: 대한성서공회 www.bskorea.or.kr)</li>
            <li><b>개역개정</b>은 대한성서공회의 저작권 본문이므로 전문을 담지 않고, 공식 성경플랫폼·갓피플성경으로 연결합니다.</li>
            <li><b>현대영어 · Berean Standard Bible (BSB)</b> — Public Domain (2023-04-30 퍼블릭 도메인 헌정). The Holy Bible, Berean Standard Bible, BSB is produced in cooperation with Bible Hub, Discovery Bible, unfoldingWord, Bible Aquifer, OpenBible.com, and the Berean Bible Translation Committee. BereanBible.com</li>
            <li><b>KJV · King James Version (1769)</b> — Public Domain (영국 외 지역; 영국 내 Crown copyright)</li>
            <li><b>원어(구약) · Westminster Leningrad Codex</b> — Public Domain · Open Scriptures Hebrew Bible 경유</li>
            <li><b>원어(신약) · Byzantine Majority Text (Robinson–Pierpont 2018)</b> — Public Domain (Unlicense) · byztxt 경유</li>
            <li><b>BSB 낭독</b> — Barry Hays · Public Domain (CC0) · openbible.com · cubancorona/bibletext-audio 릴리스에서 스트리밍(파일은 앱에 담지 않음)</li>
            <li>절 정렬: Copenhagen Alliance versification-specification (CC BY-SA 4.0) 기반 canon 좌표</li>
            <li>쉬운 풀이와 주석, 오늘의 말씀 해설은 빛든말씀이 직접 정리한 글이며 교단의 공식 해석이 아닙니다.</li>
            <li>믿음의 선배 어록은 성경 본문과 남긴 저작·기록에서 확인되는 문장만 실었고, 출처를 함께 밝혔습니다.</li>
          </ul>
        </div>
        <div class="card">
          <b style="font-size:.9rem">글꼴 라이선스</b>
          <ul class="pointlist" style="margin-top:8px">
            <li><b>동해독도체</b>(East Sea Dokdo) — SIL Open Font License 1.1. 출처: Google Fonts. (말씀카드의 큰 붓글씨)</li>
            <li><b>나눔손글씨 붓</b>(Nanum Brush Script) — SIL Open Font License 1.1. 출처: Google Fonts. (카드 본문·출처)</li>
            <li><b>주아</b>(Jua) — SIL Open Font License 1.1. 출처: Google Fonts. (붉은 낙관 도장 글자)</li>
            <li>폰트 파일 자체를 따로 판매하지 않으며, 앱과 함께 담아 오프라인에서도 같은 글씨로 그려집니다.</li>
          </ul>
        </div>
        <div class="card">
          <b style="font-size:.9rem">은혜나눔 안내</b>
          <p class="stat-line" style="margin:6px 0 0">현재 글과 댓글은 이 기기 브라우저(localStorage)에만 저장됩니다. 다른 사람과 실시간으로 나누려면 Firebase·Supabase 같은 무료 백엔드 연결이 필요합니다.</p>
        </div>
        <div class="card">
          <b style="font-size:.9rem">문의·개선</b>
          <p class="stat-line" style="margin:6px 0 0">불편한 점이나 원하시는 기능은 알려 주세요. 다음 업데이트에 반영하겠습니다.</p>
        </div>`;
    }
    view.innerHTML = `
      <div class="page-head" style="display:flex;align-items:center;gap:8px">
        <button class="icon-btn" type="button" data-act="back" aria-label="뒤로">‹</button>
        <div><h1 style="margin:0">${title}</h1></div>
      </div>
      ${inner}`;
  }

  /* ── 선교이야기 (2026-12-21 개편) ──────────
     전도 · 선교 · 자료모음 세 갈래만 둡니다. 도서관(간증·위인)과 겹치는 인물 이야기는 뺐습니다.
     탭 아래에는 우리나라 선교 영상 1개 + 전 세계 선교 영상 1개를 가로 2열로 보여 줍니다. */
  const MISSION_TABS = [
    { key: 'ev', label: '전도' },
    { key: 'send', label: '선교' },
    { key: 'data', label: '자료모음' }
  ];
  function missionVideos() { return window.SMD_MISSION_VIDEOS || []; }

  function missionEvHtml() {
    const tips = [
      { n: 1, t: '기도로 시작하세요', d: '전도는 내 말솜씨가 아니라 하나님의 일입니다. 먼저 “오늘 만날 한 사람을 준비해 주세요”라고 기도하세요.' },
      { n: 2, t: '한 사람에게 마음을 두세요', d: '많은 사람이 아니라 내 곁의 한 사람(가족·이웃·친구)을 떠올려 보세요. 이름을 불러 주는 관심이 복음의 첫걸음입니다.' },
      { n: 3, t: '듣고 함께 아파하세요', d: '바로 말씀을 꺼내기보다 그 사람의 이야기를 먼저 들어 주세요. 기쁨과 걱정을 함께 나누면 마음의 문이 열립니다.' },
      { n: 4, t: '내가 받은 은혜를 담백하게', d: '“저는 이 말씀이 힘들 때 힘이 됐어요”처럼 내 이야기로 한 줄만 나누세요. 설득보다 간증이 오래 남습니다.' },
      { n: 5, t: '성경 한 구절을 함께 읽으세요', d: '요한복음 3:16, 로마서 6:23, 마태복음 11:28처럼 짧고 분명한 구절을 함께 읽어 보세요.' },
      { n: 6, t: '억지로 결론 내지 마세요', d: '“생각해 보시고, 다음에 또 이야기해요”라고 마무리해도 좋습니다. 열매를 맺게 하시는 분은 하나님입니다.' }
    ];
    return `
      <section class="card ms-sec">
        <h2>전도, 이렇게 시작해 보세요</h2>
        <p class="ms-lead">복음은 성경 그대로를, 사랑은 내 삶 그대로를 나누는 일입니다.</p>
        <ol class="ms-tips">
          ${tips.map(x => `<li><i>${x.n}</i><div><b>${esc(x.t)}</b><p>${esc(x.d)}</p></div></li>`).join('')}
        </ol>
      </section>
      <section class="card ms-sec ms-prayer-card">
        <h2>오늘의 전도 기도</h2>
        <p>“주님, 오늘 내 곁에 있는 한 사람의 이야기를 듣게 하시고, 주님이 주신 은혜를 담백하게 나누게 하소서. 열매는 주님께 맡깁니다.”</p>
        <button class="btn btn-sm" type="button" data-act="prayer-new" data-title="전도하는 한 사람을 위하여" data-body="주님, 오늘 내 곁의 한 사람을 위해 기도합니다. 듣는 마음과 나누는 용기, 열매를 맺게 하시는 주님의 손길을 구합니다.">기도제목으로 담기</button>
      </section>`;
  }

  function missionSendHtml() {
    const regions = [
      { name: '중동 · 북아프리카', emoji: '🕌', status: '복음을 전하기 어렵고, 믿음을 지키기 위해 큰 위험이 따르는 곳입니다.', prayer: '비밀리에 모이는 성도들의 안전과, 평화의 복음이 이슬처럼 스며들도록' },
      { name: '인도 · 남아시아', emoji: '🪔', status: '인구가 많고 복음이 아직 미치지 못한 종족과 마을이 많습니다.', prayer: '복음이 마을과 가정에 들어가고, 현지 지도자가 세워지도록' },
      { name: '동남아 · 태평양', emoji: '🌏', status: '다양한 언어와 문화, 섬마다 다른 삶의 자리 가운데 교회가 자라고 있습니다.', prayer: '성경 번역과 다음 세대 교육, 어려운 지형 가운데 교회가 세워지도록' },
      { name: '아프리카', emoji: '🌍', status: '복음에 대한 갈망과 함께 가난·질병·갈등의 무게가 큰 대륙입니다.', prayer: '평화와 치유의 복음이 전해지고, 현지 교회가 이웃을 섬기도록' },
      { name: '유럽 · 북미', emoji: '⛪', status: '교회가 오래된 땅이지만 다시 복음을 구하는 마음이 식어 가고 있습니다.', prayer: '세속 가운데서도 말씀의 생기가 회복되고, 이민자 곁에 복음이 닿도록' },
      { name: '한반도 · 북한', emoji: '🕊', status: '복음의 문이 천천히 열리고 있지만 아직 많은 사람이 복음을 듣지 못했습니다.', prayer: '남북이 평화롭게 열리고, 굶주림과 두려움 가운데 사랑이 전해지도록' }
    ];
    return `
      <section class="card ms-sec">
        <h2>지구촌 선교 기도 · 현황</h2>
        <p class="ms-lead">땅 끝까지 이르러 내 증인이 되리라 — 사도행전 1:8</p>
        <div class="ms-regions">
          ${regions.map(r => `<div class="ms-region"><b><span aria-hidden="true">${r.emoji}</span> ${esc(r.name)}</b><p>${esc(r.status)}</p><em>기도 · ${esc(r.prayer)}</em></div>`).join('')}
        </div>
      </section>
      <section class="card ms-sec ms-prayer-card">
        <h2>선교 기도제목 담기</h2>
        <p>하나님의 마음은 어느 한 민족에게만 머물지 않습니다. 오늘 우리가 기도로 동역할 수 있는 자리입니다.</p>
        <button class="btn btn-sm" type="button" data-act="prayer-new" data-title="땅 끝까지 이르는 선교를 위하여" data-body="주님, 아직 복음을 듣지 못한 민족과 선교지 가운데 계신 선교사들에게 주님의 위로와 능력이 임하게 하소서. 우리 교회가 기도와 섬김으로 동역하게 하소서.">기도제목으로 담기</button>
      </section>`;
  }

  function missionDataHtml() {
    const verses = [
      { ref: '요한복음 3:16', t: '하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니' },
      { ref: '로마서 6:23', t: '죄의 삯은 사망이요 하나님의 은사는 그리스도 예수 우리 주 안에 있는 영생이니라' },
      { ref: '로마서 10:9', t: '네 입으로 예수를 주로 시인하며 또 하나님께서 그를 죽은 자 가운데서 살리신 것을 네 마음에 믿으면 구원을 받으리라' },
      { ref: '마태복음 11:28', t: '수고하고 무거운 짐 진 자들아 다 내게로 오라 내가 너희를 쉬게 하리라' },
      { ref: '사도행전 1:8', t: '오직 성령이 너희에게 임하시면 너희가 권능을 받고 땅 끝까지 이르러 내 증인이 되리라' }
    ];
    return `
      <section class="card ms-sec">
        <h2>전도용 말씀 구절</h2>
        <p class="ms-lead">짧고 분명한 구절 다섯입니다. 손으로 써서 건네거나 말씀카드로 만들어 보세요.</p>
        <ul class="ms-verse-list">
          ${verses.map(v => `<li><b>${esc(v.ref)}</b><span>${esc(v.t)}</span></li>`).join('')}
        </ul>
        <div class="ms-links">
          <button class="btn btn-sm" type="button" data-act="go" data-go="#/card">말씀카드로 만들기</button>
          <button class="btn btn-sm" type="button" data-act="go" data-go="#/share">은혜나눔에 나누기</button>
        </div>
      </section>
      <section class="card ms-sec">
        <h2>선교 기도문</h2>
        <p class="ms-prayer-text">“하나님, 이 땅과 열방을 사랑하시는 마음을 우리에게도 주소서. 복음을 듣지 못한 민족을 기억하게 하시고, 보내는 사람과 보내진 사람이 함께 기도하게 하소서. 우리의 이웃과 아이들에게도 담대하고 온유하게 예수님을 전하게 하소서. 예수님의 이름으로 기도합니다. 아멘.”</p>
      </section>
      <section class="card ms-sec">
        <h2>함께 보면 좋은 자료</h2>
        <div class="ms-links ms-links-col">
          <a class="ms-linkrow" href="https://www.bskorea.or.kr" target="_blank" rel="noopener noreferrer"><span class="lic">📘</span><span class="ms-lk-t"><b>대한성서공회</b><small>성경 읽기 · 개역개정 공식 성경플랫폼</small></span><span class="ext">↗</span></a>
          <a class="ms-linkrow" href="https://litt.ly/bitdeungang" target="_blank" rel="noopener noreferrer"><span class="lic">📚</span><span class="ms-lk-t"><b>빛든강 성경 이야기 1~12권</b><small>아이와 함께 읽는 성경 그림책 · QR 오디오북</small></span><span class="ext">↗</span></a>
          <button class="ms-linkrow" type="button" data-act="go" data-go="#/library"><span class="lic">🏛</span><span class="ms-lk-t"><b>도서관 · 신앙 고전</b><small>천로역정 · 고백록 · 위인전 등 27권</small></span><span class="ext">›</span></button>
        </div>
      </section>`;
  }

  function pageMission(route) {
    const tabKey = (route && route.p[1] && MISSION_TABS.some(t => t.key === route.p[1])) ? route.p[1] : 'ev';
    const vids = missionVideos();
    view.innerHTML = `
      <div class="page-head">
        <h1>선교이야기</h1>
        <p>전도와 선교의 자리에서 오늘 우리가 할 수 있는 일</p>
      </div>
      <div class="seg news-seg ms-seg" role="tablist" aria-label="선교이야기 갈래">
        ${MISSION_TABS.map(t => `<button role="tab" type="button" aria-selected="${t.key === tabKey}" data-act="go" data-go="#/mission${t.key === 'ev' ? '' : '/' + t.key}">${t.label}</button>`).join('')}
      </div>
      ${vids.length ? `<section class="ms-vids" aria-label="우리나라와 전 세계 선교 영상">
        <div class="ms-vids-head"><b>선교 영상</b><span>누르면 앱에서 바로 재생됩니다</span></div>
        <div class="ms-vgrid">
          ${vids.map(v => `<button class="ms-vcard" type="button" data-act="video-open" data-id="${esc(v.id)}" data-title="${esc(v.title)}">
            <span class="ms-vthumb">
              <img src="https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="this.style.display='none'">
              <span class="ms-vplay" aria-hidden="true"><i>▶</i></span>
              <span class="ms-vtag ${v.kind === 'world' ? 'world' : 'kr'}">${v.kind === 'world' ? '전 세계 선교' : '우리나라 선교'}</span>
            </span>
            <span class="ms-vtt">${esc(v.title)}</span>
            <span class="ms-vch">${esc(v.ch || '유튜브')}</span>
          </button>`).join('')}
        </div>
      </section>` : ''}
      ${tabKey === 'ev' ? missionEvHtml() : tabKey === 'send' ? missionSendHtml() : missionDataHtml()}
      <p class="reader-hint">전도·선교 안내는 성경 말씀과 공개된 자료를 바탕으로 빛든말씀이 정리한 것입니다. 교회·교단의 공식 자료가 아닙니다.</p>`;
  }

  /* ── 영상 (앱 안에서 바로 재생) ─────────── */
  let ttsVideoApi = null;
  function ttsObserveEmbeddedVideo(sheet) {
    if (!TTS.playing) return;
    const frame = sheet.querySelector('.vid-frame iframe');
    if (!frame) return;
    const ready = () => {
      if (!frame.isConnected || !window.YT || !window.YT.Player) return;
      try { new window.YT.Player(frame, { events: { onStateChange: e => {
        if (e.data === 1 && TTS.playing && frame.isConnected) {
          let muted = false;
          try { muted = e.target.isMuted() || e.target.getVolume() === 0; } catch (_) {}
          if (!muted) ttsStop(false, true);
        }
      } } }); } catch (_) {}
    };
    if (window.YT && window.YT.Player) { ready(); return; }
    if (!ttsVideoApi) {
      ttsVideoApi = new Promise(resolve => {
        const before = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => { if (typeof before === 'function') { try { before(); } catch (_) {} } resolve(); };
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api'; script.async = true;
        script.onerror = () => { ttsVideoApi = null; resolve(); };
        document.head.appendChild(script);
      });
    }
    ttsVideoApi.then(ready);
  }
  function openVideoSheet(id, title) {
    const v = hotVideos().find(x => x.id === id) || missionVideos().find(x => x.id === id) || { id, title: title || '영상', ch: '빛든 유튜브' };
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>${esc(v.title)}</h2>
      <p class="sub">${esc(v.ch || '빛든 유튜브')} · 앱 안에서 바로 재생</p>
      <div class="vid-frame">
        <iframe src="https://www.youtube-nocookie.com/embed/${v.id}?rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="${esc(v.title)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerpolicy="strict-origin-when-cross-origin" allowfullscreen loading="lazy"></iframe>
      </div>
      <div class="today-actions">
        <a class="btn" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener noreferrer">유튜브에서 보기 ↗</a>
        <button class="btn" type="button" data-sheet-close>닫기</button>
      </div>
      <p class="reader-hint">영상은 유튜브에서 제공됩니다. 재생하려면 인터넷 연결이 필요하고 데이터 요금이 나올 수 있어요.</p>
    `, ttsObserveEmbeddedVideo);
  }
  function openVideosAll() {
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>핫이슈 영상</h2>
      <p class="sub">빛든 유튜브 채널의 영상을 앱에서 바로 봅니다</p>
      <div class="vid-list">${hotVideos().map(v => `<button class="vid-row" type="button" data-act="video-open" data-id="${v.id}" data-title="${esc(v.title)}">
        <img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy" onerror="this.style.display='none'">
        <span><b>${esc(v.title)}</b><small>${esc(v.ch)} · ${esc(v.tag || '')}</small></span>
      </button>`).join('')}</div>
    `);
  }

  /* ── 홈화면 말씀 위젯 안내 ─────────────── */
  function openWidgetHelp() {
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>홈화면 말씀 위젯</h2>
      <p class="sub">앱을 열지 않아도 오늘의 말씀이 바탕화면에 보입니다</p>
      <ol class="wsteps">
        <li><b>바탕화면 빈 곳을 손가락으로 길게 누릅니다.</b><span>화면이 살짝 흔들리면 잘 된 것입니다.</span></li>
        <li><b>아래쪽 <em>위젯</em>을 누릅니다.</b></li>
        <li><b>목록에서 <em>빛든말씀</em>을 찾아 누릅니다.</b><span>‘오늘의 말씀’ 위젯이 보입니다.</span></li>
        <li><b>원하는 자리에 끌어다 놓습니다.</b><span>크기는 손가락으로 늘리거나 줄일 수 있습니다.</span></li>
      </ol>
      <div class="notice">잠금화면에 말씀을 띄우려면 안드로이드 12 이상에서 <b>설정 → 잠금화면 → 위젯</b>에 ‘빛든말씀’이 보이는지 확인해 주세요. 보이지 않으면 홈화면 위젯을 먼저 하나 넣어 보시면 좋습니다.</div>
      <p class="reader-hint">위젯은 하루에 한 번 오늘의 말씀으로 새로 고쳐집니다.</p>
    `);
  }

  /* ── 퀴즈 ─────────────────────────────── */
  let quizState = null;
  function pageQuiz() {
    if (!quizState) {
      view.innerHTML = `
        <div class="page-head">
          <div style="display:flex;align-items:center;gap:8px">
            <button class="icon-btn" type="button" data-act="back" aria-label="뒤로">‹</button>
            <h1 style="margin:0">성경 퀴즈</h1>
          </div>
          <p>10문제로 오늘의 말씀을 되새겨 보세요</p>
        </div>
        <div class="card" style="text-align:center;padding:26px 18px">
          <div style="font-size:2.2rem">🏅</div>
          <b style="display:block;margin-top:8px;font-size:1.02rem">준비되셨나요?</b>
          <p style="font-size:.85rem;color:var(--ink-2);margin:6px 0 16px">문제는 매번 새로 섞여 나옵니다.${S.quizBest ? `<br>내 최고 기록 <b>${S.quizBest}/10</b>` : ''}</p>
          <button class="btn btn-primary btn-block" type="button" data-act="quiz-start">퀴즈 시작</button>
        </div>
        <div class="notice" style="margin-top:12px">틀려도 괜찮아요. 해설을 읽으며 다시 알아 가면 됩니다.</div>`;
      return;
    }
    const st = quizState;
    if (st.done) {
      const pct = Math.round(st.score / st.items.length * 100);
      view.innerHTML = `
        <div class="page-head" style="display:flex;align-items:center;gap:8px">
          <button class="icon-btn" type="button" data-act="back" aria-label="뒤로">‹</button>
          <div><h1 style="margin:0">퀴즈 결과</h1><p style="margin:2px 0 0">${st.items.length}문제 중 ${st.score}문제 정답</p></div>
        </div>
        <div class="card quiz-score">
          <div class="big">${st.score} / ${st.items.length}</div>
          <p>${pct >= 80 ? '참 잘하셨어요! 말씀이 마음에 쌓이고 있습니다.' : pct >= 50 ? '좋아요. 틀린 문제를 다시 읽어 보면 더 오래 남습니다.' : '괜찮아요. 해설을 읽으며 천천히 알아 가면 됩니다.'}</p>
          <div style="margin-top:14px">
            <button class="btn btn-primary btn-block" type="button" data-act="quiz-start">다시 풀기</button>
            <div style="height:8px"></div>
            <button class="btn btn-block" type="button" data-act="go" data-go="#/me">내 묵상으로</button>
          </div>
        </div>
        <div style="margin-top:14px">
          ${st.items.map((q, i) => `<div class="card card-tight" style="margin-bottom:8px">
            <div style="font-size:.8rem;font-weight:800;color:${st.picked[i] === q.a ? 'var(--sage)' : '#B0686B'}">${i + 1}. ${st.picked[i] === q.a ? '정답' : '오답'}</div>
            <div style="font-size:.88rem;margin-top:3px">${esc(q.q)}</div>
            <div style="font-size:.79rem;color:var(--ink-2);margin-top:4px">정답 · ${esc(q.o[q.a])}</div>
            <div class="quiz-exp" style="margin-top:7px">${esc(q.e)}</div>
          </div>`).join('')}
        </div>`;
      return;
    }
    const q = st.items[st.idx];
    view.innerHTML = `
      <div class="page-head">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <button class="icon-btn" type="button" data-act="quiz-quit" aria-label="퀴즈 그만두기">‹</button>
          <h1 style="margin:0;flex:1">문제 ${st.idx + 1} / ${st.items.length}</h1>
          <span style="font-size:.8rem;font-weight:800;color:var(--gold-dark)">정답 ${st.score}</span>
        </div>
        <div class="progress" style="margin-top:9px"><i style="width:${Math.round(st.idx / st.items.length * 100)}%"></i></div>
      </div>
      <div class="card">
        <div class="quiz-q">${esc(q.q)}</div>
        ${q.o.map((o, i) => {
          let cls = '';
          if (st.picked[st.idx] != null) {
            if (i === q.a) cls = 'right';
            else if (i === st.picked[st.idx]) cls = 'wrong';
          }
          return `<button class="opt ${cls}" type="button" data-act="quiz-answer" data-i="${i}" ${st.picked[st.idx] != null ? 'disabled' : ''}>
            <span class="no">${i + 1}</span><span>${esc(o)}</span></button>`;
        }).join('')}
        ${st.picked[st.idx] != null ? `
          <div class="quiz-exp">${esc(q.e)}</div>
          <button class="btn btn-primary btn-block" type="button" data-act="quiz-next">${st.idx + 1 < st.items.length ? '다음 문제' : '결과 보기'}</button>` : ''}
      </div>`;
  }

  /* ── 말씀카드 ─────────────────────────── */
  /* 빛든강 블로그의 말씀카드 모음 글 주소 (발행 후 갱신) */
  const MORE_CARDS_URL = window.SMD_MORE_CARDS_URL || 'https://pstk11.blogspot.com/2026/12/6-23-8.html';
  let cardState = null;
  function pageCard(route) {
    ensureStatic().then(() => {
      const qb = route.q.get('b'), qc = route.q.get('c'), qv = route.q.get('v');
      if (!cardState || qb || qc || qv) {
        const b = qb || (cardState && cardState.b) || (todayItem() ? todayItem().book : 'psa');
        const c = parseInt(qc, 10) || (cardState && cardState.c) || (todayItem() ? todayItem().chapter : 23);
        const v = qv || (cardState && cardState.v) || (todayItem() ? todayItem().range : '1');
        cardState = { b, c, v, bg: cardState ? cardState.bg : 0 };
        loadCardVerses(b, c, v).then(() => drawCard());
      } else {
        drawCard();
      }
      renderCardPage();
    });
  }
  let cardVerses = [];
  async function loadCardVerses(b, c, rng) {
    const data = await loadBook(b);
    const vs = data.chapters[c - 1] || [];
    const [a, bb] = String(rng).includes('-') ? String(rng).split('-').map(Number) : [parseInt(rng, 10), parseInt(rng, 10)];
    cardVerses = [];
    for (let i = a; i <= bb; i++) if (vs[i - 1]) cardVerses.push({ v: i, t: vs[i - 1] });
  }
  function renderCardPage() {
    if (!cardState) return;
    const bgs = window.SMD_CARD_BGS || [];
    view.innerHTML = `
      <div class="page-head">
        <div style="display:flex;align-items:center;gap:8px">
          <button class="icon-btn" type="button" data-act="back" aria-label="뒤로">‹</button>
          <h1 style="margin:0">말씀카드</h1>
        </div>
        <p>${cardRefLabel()} · 개역한글</p>
      </div>
      <div class="card-preview-wrap"><canvas id="cardCanvas" width="1080" height="1350" aria-label="말씀카드 미리보기"></canvas></div>
      <div style="font-size:.76rem;font-weight:800;color:var(--ink-2);margin:2px 0 6px">배경</div>
      <div class="bg-row">
        ${bgs.map((g, i) => `<button class="bg-opt ${i === cardState.bg ? 'sel' : ''} ${(g.white || g.plain) ? 'bg-white' : ''}" type="button" data-act="card-bg" data-i="${i}" style="background:${g.css}" aria-label="${g.name}"></button>`).join('')}
      </div>
      <div class="today-actions" style="margin-top:10px">
        <button class="btn btn-sm" type="button" data-act="card-random">다른 말씀</button>
        <button class="btn btn-sm" type="button" data-act="card-share"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.35 10.7l7.3-4.4M8.35 13.3l7.3 4.4"/></svg>공유하기</button>
      </div>
      <div class="today-actions">
        <button class="btn btn-primary btn-block" type="button" data-act="card-save">이미지로 저장</button>
        <a class="btn btn-block btn-more-cards" href="${MORE_CARDS_URL}" target="_blank" rel="noopener"><span class="mc-ic" aria-hidden="true">🗂</span>더 많은 카드 다운받기</a>
      </div>
      <div class="notice" style="margin-top:12px">붓글씨·수채화 카드로 만들어 드립니다. 휴대폰 사진첩에 저장하거나 카카오톡으로 바로 나눌 수 있습니다. 이미지에 개인정보는 담기지 않습니다.</div>`;
    drawCard();
  }
  window.__smdCardRedraw = () => { try { drawCard(); } catch (e) {} };
  /* 2026-12-23 · 말씀카드 공유 준비 — 카드가 그려질 때마다 PNG File을 미리 만들어 둔다.
     [공유하기]를 누르는 순간 toBlob/toDataURL을 await하면 사용자 제스처가 만료돼 모바일 브라우저가
     navigator.share를 거부(NotAllowedError)하므로, 탭 즉시(지연 0) 미리 만든 파일로 공유한다. */
  let cachedCardFile = null, cachedCardKey = '', cardFileSeq = 0;
  function cardCacheKey() {
    return cardState ? `${cardState.b}|${cardState.c}|${cardState.v}|${cardState.bg}` : '';
  }
  function prepareCardFile(cv) {
    if (!cv || !cardState) return;
    const key = cardCacheKey(), seq = ++cardFileSeq;
    cachedCardKey = key; cachedCardFile = null;
    const finish = blob => {
      if (seq !== cardFileSeq || !blob) return;
      try { cachedCardFile = new File([blob], `빛든말씀-${todayKey()}.png`, { type: 'image/png' }); }
      catch (e) { cachedCardFile = null; }
    };
    // 화면 페인트가 끝난 다음에 — 배경을 연달아 눌러도 마지막 카드 하나만 만든다
    setTimeout(() => {
      if (seq !== cardFileSeq) return;
      try {
        if (cv.toBlob) cv.toBlob(b => { if (b) finish(b); }, 'image/png');
        else finish(dataUrlToFile(cv.toDataURL('image/png'), `빛든말씀-${todayKey()}.png`));
      } catch (e) { /* 캐시 실패 — 공유할 때 그 자리에서 만든다 */ }
    }, 30);
  }
  function currentCardFile() {
    const key = cardCacheKey();
    if (cachedCardFile && cachedCardKey === key) return cachedCardFile;
    const cv = $('#cardCanvas');
    if (!cv) return null;
    try {
      const f = dataUrlToFile(cv.toDataURL('image/png'), `빛든말씀-${todayKey()}.png`);
      cachedCardFile = f; cachedCardKey = key;
      return f;
    } catch (e) { return null; }
  }
  function drawCard() {
    const cv = $('#cardCanvas');
    if (!cv || !cardVerses.length) return;
    const paint = () => {
      window.SMD_drawCard(cv, {
        verses: cardVerses,
        ref: `${BMAP[cardState.b].name} ${cardState.c}:${cardState.v}`,
        bg: (window.SMD_CARD_BGS || [])[cardState.bg]
      });
      prepareCardFile(cv);
    };
    // 폰트·그림이 준비된 뒤에 그린다(안드로이드 WebView에서 폰트 대체 방지)
    if (window.SMD_cardAssets) window.SMD_cardAssets().then(paint).catch(paint);
    else paint();
  }

  /* ── 오디오 성경 (음성 읽기) ───────────── */
  const TTS = {
    b: null, c: null, verses: [], idx: 0, playing: false,
    rate: 1, autoNext: true, follow: true,
    baseSec: 0, verseStart: 0, ticker: null, watchdog: null, token: 0, autostart: false, warned: false,
    engine: 'auto', audio: null, chunkList: [], chunkI: 0, proxyTried: false, warnShown: false, audioFail: '',
    drama: false, bsb: false, dur: 0, pendingSeek: 0, pendingRatio: 0, lastPosSave: 0, dramaWarnShown: false,
    curVerse: -1, verseW: null, verseTotalW: 0,
    /* 2026-12-24 · smd-v2.7.51 백그라운드·화면 꺼짐 이어듣기 — 다음 장 인계(adopt)·미리 받기(pre)·일시 오류 재시도 */
    adopt: null, pre: null, retryN: 0, retryTimer: null, guard: null,
    ducked: false,    /* 2026-12-25 — AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK 으로 잠깐 볼륨을 낮춘 상태 */
    pauseExternal: false,  /* 2026-12-25 — 포커스 상실 등 기기가 멈춘 경우(사용자 정지가 아님) 표시 */
    focusPaused: false,    /* 2026-12-25 — 일시적 포커스 상실로 멈춤 → focusgain(GAIN) 때만 자동 재개. 사용자 정지·재생 시작에서 해제 */
    _focusStop: false,
    /* 2026-12-26 · smd-v2.7.60 — 첫 탭 뒤 낭독 파일을 불러오는 중(아직 소리가 나기 전) 표시.
       이 동안 다시 누른 탭은 '일시정지'가 아니라 계속 불러오기로 봅니다. */
    starting: false, startAt: 0
  };
  /* 장 전체를 한 파일로 읽어 주는 "낭독 오디오" 책:
     - 잠언 1~31장·시편 1~150장 (2026-12-26 교체): Charon 낭독 + 자작 BGM ‘Moonlit Chapel Bells’ 내장(파일 안에 함께 믹싱, BGM -40 LUFS)
       44.1kHz 스테레오 128kbps · 음성 I≈-17 LUFS (assets/audio/{proverbs,psalms}/…mp3) — TTS_BGM 은 겹치지 않음
     - 창세기 1~50장·마태복음 1~28장·마가복음 1~16장·누가복음 1~24장·요한복음 1~21장:
       현수(무료 TTS, rate -16%) 순수 낭독 — BGM은 별도 TTS_BGM 4곡 플레이어가 재생
       (assets/audio/{genesis,matthew,mark,luke,john}/…mp3)
       44.1kHz 모노 96kbps · 1-A 청명 내추럴 EQ(highpass 80·lowpass 11k·300Hz -1.5·3.2kHz +1.5·comp)·I=-18.5 LUFS */
  /* 2026-12-23 · 오디오 전체(낭독 289장·잠언 31장·BGM 5곡)를 Cloudflare R2(bitdeun-audio)로 이전했습니다.
     앱은 핫링크 차단 Worker 프록시(https://bitdeun-audio-proxy.g898598.workers.dev/<같은 키>)로만 재생합니다.
     Worker 는 https://g898598-cyber.github.io Origin/Referer 와 <audio> 미디어 요청만 허용(직접 다운로드 403).
     index.html 의 <meta name="referrer" content="no-referrer"> 는 구글 TTS 를 위해 그대로 두고,
     이 오디오 <audio> 들에만 referrerpolicy="origin" 을 주어 Worker 에 Referer 를 보냅니다. */
  const AUDIO_CDN = 'https://bitdeun-audio-proxy.g898598.workers.dev/';
  const DRAMA_BOOKS = {
    pro: { dir: 'assets/audio/proverbs/', prefix: 'pro_', max: 31, posKey: 'smd.proPos.v1', label: '잠언', modeLabel: '잠언 낭독 오디오' },
    psa: { dir: 'assets/audio/psalms/', prefix: 'psa_', max: 150, posKey: 'smd.psaPos.v1', label: '시편', modeLabel: '시편 낭독 오디오' },
    /* 2026-12-29 · 창세기 1~50장: 뮤즈 개역한글 낭독(홀수 장 Charon·짝수 장 Aoede) 원음으로 교체 — 캐시 버스팅 v=5 */
    gen: { dir: 'assets/audio/genesis/', prefix: 'gen_', max: 50, posKey: 'smd.genPos.v1', label: '창세기', modeLabel: '창세기 낭독 오디오', v: 5 },
    /* 2026-12-31 · 마태복음 1~28장: 뮤즈 개역한글 낭독(홀수 장 Charon·짝수 장 Aoede) 원음으로 교체 — R2 assets/audio/matthew/mat_NNN.mp3?v=4 (현수 원음 대체) */
    /* 2027-01-01 · 마 28:19 "침례를"→"세례를" 핀셋 수정(같은 뮤즈 Aoede 목소리 jhn_004의 "세례를" 구간 스플라이스) — 마태복음 전체 캐시 버스팅 v=3→4 */
    mat: { dir: 'assets/audio/matthew/', prefix: 'mat_', max: 28, posKey: 'smd.matPos.v1', label: '마태복음', modeLabel: '마태복음 낭독 오디오', v: 4 },
    /* 2026-12-31 · 마가복음 1~16장: 뮤즈 개역한글 낭독(홀수 장 Charon·짝수 장 Aoede) 원음으로 교체 — R2 assets/audio/mark/mrk_NNN.mp3?v=3 (현수 원음 대체) */
    /* 2027-01-02 · 막 16:16 "침녀를"→"세례를" 핀셋 수정(마가 10:38·39 Aoede "세례를" 구간 스플라이스) — 마가복음 전체 캐시 버스팅 v=3→4 */
    mrk: { dir: 'assets/audio/mark/', prefix: 'mrk_', max: 16, posKey: 'smd.mrkPos.v1', label: '마가복음', modeLabel: '마가복음 낭독 오디오', v: 4 },
    /* 2026-12-31 · 누가복음 1~24장: 뮤즈 개역한글 낭독(홀수 장 Charon·짝수 장 Aoede) 원음으로 교체 — R2 assets/audio/luke/luk_NNN.mp3?v=3 (현수 원음 대체) */
    /* 2027-01-02 · 눅 3:3·7·12·16(2곳)·21(2곳) "침례/침녀"→"세례(를)" 핀셋 수정 + 눅 3:16 누락 구절("세례를 주실 것이요") 복원 — 누가복음 전체 캐시 버스팅 v=3→4 */
    luk: { dir: 'assets/audio/luke/', prefix: 'luk_', max: 24, posKey: 'smd.lukPos.v1', label: '누가복음', modeLabel: '누가복음 낭독 오디오', v: 4 },
    /* 2027-01-01 · 요한복음 1~21장: 뮤즈 개역한글 낭독(홀수 장 Charon·짝수 장 Aoede) 원음으로 교체 — R2 assets/audio/john/jhn_NNN.mp3?v=3 (현수 원음 대체) */
    jhn: { dir: 'assets/audio/john/', prefix: 'jhn_', max: 21, posKey: 'smd.jhnPos.v1', label: '요한복음', modeLabel: '요한복음 낭독 오디오', v: 3 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    exo: { dir: 'assets/audio/exodus/', prefix: 'exo_', max: 40, posKey: 'smd.exoPos.v1', label: '출애굽기', modeLabel: '출애굽기 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    lev: { dir: 'assets/audio/leviticus/', prefix: 'lev_', max: 27, posKey: 'smd.levPos.v1', label: '레위기', modeLabel: '레위기 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    num: { dir: 'assets/audio/numbers/', prefix: 'num_', max: 36, posKey: 'smd.numPos.v1', label: '민수기', modeLabel: '민수기 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    deu: { dir: 'assets/audio/deuteronomy/', prefix: 'deu_', max: 34, posKey: 'smd.deuPos.v1', label: '신명기', modeLabel: '신명기 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    jos: { dir: 'assets/audio/joshua/', prefix: 'jos_', max: 24, posKey: 'smd.josPos.v1', label: '여호수아', modeLabel: '여호수아 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    jdg: { dir: 'assets/audio/judges/', prefix: 'jdg_', max: 21, posKey: 'smd.jdgPos.v1', label: '사사기', modeLabel: '사사기 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    rut: { dir: 'assets/audio/ruth/', prefix: 'rut_', max: 4, posKey: 'smd.rutPos.v1', label: '룻기', modeLabel: '룻기 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '1sa': { dir: 'assets/audio/1samuel/', prefix: '1sa_', max: 31, posKey: 'smd.1saPos.v1', label: '사무엘상', modeLabel: '사무엘상 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '2sa': { dir: 'assets/audio/2samuel/', prefix: '2sa_', max: 24, posKey: 'smd.2saPos.v1', label: '사무엘하', modeLabel: '사무엘하 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '1ki': { dir: 'assets/audio/1kings/', prefix: '1ki_', max: 22, posKey: 'smd.1kiPos.v1', label: '열왕기상', modeLabel: '열왕기상 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '2ki': { dir: 'assets/audio/2kings/', prefix: '2ki_', max: 25, posKey: 'smd.2kiPos.v1', label: '열왕기하', modeLabel: '열왕기하 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '1ch': { dir: 'assets/audio/1chronicles/', prefix: '1ch_', max: 29, posKey: 'smd.1chPos.v1', label: '역대상', modeLabel: '역대상 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '2ch': { dir: 'assets/audio/2chronicles/', prefix: '2ch_', max: 36, posKey: 'smd.2chPos.v1', label: '역대하', modeLabel: '역대하 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    ezr: { dir: 'assets/audio/ezra/', prefix: 'ezr_', max: 10, posKey: 'smd.ezrPos.v1', label: '에스라', modeLabel: '에스라 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    neh: { dir: 'assets/audio/nehemiah/', prefix: 'neh_', max: 13, posKey: 'smd.nehPos.v1', label: '느헤미야', modeLabel: '느헤미야 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    est: { dir: 'assets/audio/esther/', prefix: 'est_', max: 10, posKey: 'smd.estPos.v1', label: '에스더', modeLabel: '에스더 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    job: { dir: 'assets/audio/job/', prefix: 'job_', max: 42, posKey: 'smd.jobPos.v1', label: '욥기', modeLabel: '욥기 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    ecc: { dir: 'assets/audio/ecclesiastes/', prefix: 'ecc_', max: 12, posKey: 'smd.eccPos.v1', label: '전도서', modeLabel: '전도서 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    sng: { dir: 'assets/audio/songofsolomon/', prefix: 'sng_', max: 8, posKey: 'smd.sngPos.v1', label: '아가', modeLabel: '아가 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    isa: { dir: 'assets/audio/isaiah/', prefix: 'isa_', max: 66, posKey: 'smd.isaPos.v1', label: '이사야', modeLabel: '이사야 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    jer: { dir: 'assets/audio/jeremiah/', prefix: 'jer_', max: 52, posKey: 'smd.jerPos.v1', label: '예레미야', modeLabel: '예레미야 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    lam: { dir: 'assets/audio/lamentations/', prefix: 'lam_', max: 5, posKey: 'smd.lamPos.v1', label: '예레미야애가', modeLabel: '예레미야애가 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    ezk: { dir: 'assets/audio/ezekiel/', prefix: 'ezk_', max: 48, posKey: 'smd.ezkPos.v1', label: '에스겔', modeLabel: '에스겔 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    dan: { dir: 'assets/audio/daniel/', prefix: 'dan_', max: 12, posKey: 'smd.danPos.v1', label: '다니엘', modeLabel: '다니엘 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    hos: { dir: 'assets/audio/hosea/', prefix: 'hos_', max: 14, posKey: 'smd.hosPos.v1', label: '호세아', modeLabel: '호세아 낭독 오디오', v: 1 },
    jol: { dir: 'assets/audio/joel/', prefix: 'jol_', max: 3, posKey: 'smd.jolPos.v1', label: '요엘', modeLabel: '요엘 낭독 오디오', v: 1 },
    amo: { dir: 'assets/audio/amos/', prefix: 'amo_', max: 9, posKey: 'smd.amoPos.v1', label: '아모스', modeLabel: '아모스 낭독 오디오', v: 1 },
    oba: { dir: 'assets/audio/obadiah/', prefix: 'oba_', max: 1, posKey: 'smd.obaPos.v1', label: '오바댜', modeLabel: '오바댜 낭독 오디오', v: 1 },
    jon: { dir: 'assets/audio/jonah/', prefix: 'jon_', max: 4, posKey: 'smd.jonPos.v1', label: '요나', modeLabel: '요나 낭독 오디오', v: 1 },
    /* 2026-12-28 · 구약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    mic: { dir: 'assets/audio/micah/', prefix: 'mic_', max: 7, posKey: 'smd.micPos.v1', label: '미가', modeLabel: '미가 낭독 오디오', v: 1 },
    nam: { dir: 'assets/audio/nahum/', prefix: 'nam_', max: 3, posKey: 'smd.namPos.v1', label: '나훔', modeLabel: '나훔 낭독 오디오', v: 1 },
    hab: { dir: 'assets/audio/habakkuk/', prefix: 'hab_', max: 3, posKey: 'smd.habPos.v1', label: '하박국', modeLabel: '하박국 낭독 오디오', v: 1 },
    zep: { dir: 'assets/audio/zephaniah/', prefix: 'zep_', max: 3, posKey: 'smd.zepPos.v1', label: '스바냐', modeLabel: '스바냐 낭독 오디오', v: 1 },
    hag: { dir: 'assets/audio/haggai/', prefix: 'hag_', max: 2, posKey: 'smd.hagPos.v1', label: '학개', modeLabel: '학개 낭독 오디오', v: 1 },
    zec: { dir: 'assets/audio/zechariah/', prefix: 'zec_', max: 14, posKey: 'smd.zecPos.v1', label: '스가랴', modeLabel: '스가랴 낭독 오디오', v: 1 },
    mal: { dir: 'assets/audio/malachi/', prefix: 'mal_', max: 4, posKey: 'smd.malPos.v1', label: '말라기', modeLabel: '말라기 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    phm: { dir: 'assets/audio/philemon/', prefix: 'phm_', max: 1, posKey: 'smd.phmPos.v1', label: '빌레몬서', modeLabel: '빌레몬서 낭독 오디오', v: 1 },
    /* 2027-01-02 · 사도행전 1~28장: 뮤즈 개역한글 낭독(홀수 장 Charon·짝수 장 Aoede) 원음으로 교체 — R2 assets/audio/acts/act_NNN.mp3?v=2 (현수 원음 대체) */
    act: { dir: 'assets/audio/acts/', prefix: 'act_', max: 28, posKey: 'smd.actPos.v1', label: '사도행전', modeLabel: '사도행전 낭독 오디오', v: 2 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    rom: { dir: 'assets/audio/romans/', prefix: 'rom_', max: 16, posKey: 'smd.romPos.v1', label: '로마서', modeLabel: '로마서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '1co': { dir: 'assets/audio/1corinthians/', prefix: '1co_', max: 16, posKey: 'smd.1coPos.v1', label: '고린도전서', modeLabel: '고린도전서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '2co': { dir: 'assets/audio/2corinthians/', prefix: '2co_', max: 13, posKey: 'smd.2coPos.v1', label: '고린도후서', modeLabel: '고린도후서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    gal: { dir: 'assets/audio/galatians/', prefix: 'gal_', max: 6, posKey: 'smd.galPos.v1', label: '갈라디아서', modeLabel: '갈라디아서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    eph: { dir: 'assets/audio/ephesians/', prefix: 'eph_', max: 6, posKey: 'smd.ephPos.v1', label: '에베소서', modeLabel: '에베소서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    php: { dir: 'assets/audio/philippians/', prefix: 'php_', max: 4, posKey: 'smd.phpPos.v1', label: '빌립보서', modeLabel: '빌립보서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    col: { dir: 'assets/audio/colossians/', prefix: 'col_', max: 4, posKey: 'smd.colPos.v1', label: '골로새서', modeLabel: '골로새서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '1th': { dir: 'assets/audio/1thessalonians/', prefix: '1th_', max: 5, posKey: 'smd.1thPos.v1', label: '데살로니가전서', modeLabel: '데살로니가전서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '2jn': { dir: 'assets/audio/2john/', prefix: '2jn_', max: 1, posKey: 'smd.2jnPos.v1', label: '요한2서', modeLabel: '요한2서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '3jn': { dir: 'assets/audio/3john/', prefix: '3jn_', max: 1, posKey: 'smd.3jnPos.v1', label: '요한3서', modeLabel: '요한3서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '1pe': { dir: 'assets/audio/1peter/', prefix: '1pe_', max: 5, posKey: 'smd.1pePos.v1', label: '베드로전서', modeLabel: '베드로전서 낭독 오디오', v: 1 },
    jud: { dir: 'assets/audio/jude/', prefix: 'jud_', max: 1, posKey: 'smd.judPos.v1', label: '유다서', modeLabel: '유다서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    jas: { dir: 'assets/audio/james/', prefix: 'jas_', max: 5, posKey: 'smd.jasPos.v1', label: '야고보서', modeLabel: '야고보서 낭독 오디오', v: 1 },
    /* 2026-12-30 · 신약 현수 원음(+0%) — R2 assets/audio/<책>/<접두어>_NNN.mp3?v=1 */
    '2th': { dir: 'assets/audio/2thessalonians/', prefix: '2th_', max: 3, posKey: 'smd.2thPos.v1', label: '데살로니가후서', modeLabel: '데살로니가후서 낭독 오디오', v: 1 },
    '1ti': { dir: 'assets/audio/1timothy/', prefix: '1ti_', max: 6, posKey: 'smd.1tiPos.v1', label: '디모데전서', modeLabel: '디모데전서 낭독 오디오', v: 1 },
    '2ti': { dir: 'assets/audio/2timothy/', prefix: '2ti_', max: 4, posKey: 'smd.2tiPos.v1', label: '디모데후서', modeLabel: '디모데후서 낭독 오디오', v: 1 },
    tit: { dir: 'assets/audio/titus/', prefix: 'tit_', max: 3, posKey: 'smd.titPos.v1', label: '디도서', modeLabel: '디도서 낭독 오디오', v: 1 },
    heb: { dir: 'assets/audio/hebrews/', prefix: 'heb_', max: 13, posKey: 'smd.hebPos.v1', label: '히브리서', modeLabel: '히브리서 낭독 오디오', v: 1 },
    '2pe': { dir: 'assets/audio/2peter/', prefix: '2pe_', max: 3, posKey: 'smd.2pePos.v1', label: '베드로후서', modeLabel: '베드로후서 낭독 오디오', v: 1 },
    '1jn': { dir: 'assets/audio/1john/', prefix: '1jn_', max: 5, posKey: 'smd.1jnPos.v1', label: '요한일서', modeLabel: '요한일서 낭독 오디오', v: 1 },
    rev: { dir: 'assets/audio/revelation/', prefix: 'rev_', max: 22, posKey: 'smd.revPos.v1', label: '요한계시록', modeLabel: '요한계시록 낭독 오디오', v: 1 }
  };
  function dramaBook(b) { return DRAMA_BOOKS[b] || null; }
  function dramaLabel(b) { const d = dramaBook(b); return d ? d.label : (BMAP[b] ? BMAP[b].name : ''); }
  function dramaAudioUrl(b, c) {
    const d = dramaBook(b);
    c = +c;
    if (!d || !(c >= 1 && c <= d.max)) return '';
    /* 2026-12-26 · 잠언 31장·시편 150장은 Charon 낭독+BGM 내장본으로 교체 → 캐시 버스팅 (잠언 v=3 · 시편 v=5, 나머지 책은 v=4) */
    if (b === 'pro') return AUDIO_CDN + d.dir + d.prefix + pad(c) + '.mp3?v=3';
    if (b === 'psa') return AUDIO_CDN + d.dir + d.prefix + String(c).padStart(3, '0') + '.mp3?v=5';
    return AUDIO_CDN + d.dir + d.prefix + String(c).padStart(3, '0') + '.mp3?v=' + (d.v || 4);
  }
  function dramaPosKey(b) { if (TTS.bsb) return 'smd.bsbPos.v1.' + b; const d = dramaBook(b); return d ? d.posKey : 'smd.proPos.v1'; }
  function dramaPosLoad(b) {
    try { const m = JSON.parse(localStorage.getItem(dramaPosKey(b)) || '{}'); return (m && typeof m === 'object') ? m : {}; }
    catch (e) { return {}; }
  }
  function dramaPosSave(b, c, sec) {
    if (!c) return;
    const m = dramaPosLoad(b);
    if (sec > 3) m[c] = Math.round(sec * 10) / 10; else delete m[c];
    try { localStorage.setItem(dramaPosKey(b), JSON.stringify(m)); } catch (e) {}
  }
  function dramaPosClear(b, c) {
    const m = dramaPosLoad(b);
    if (c && (c in m)) { delete m[c]; try { localStorage.setItem(dramaPosKey(b), JSON.stringify(m)); } catch (e) {} }
  }
  TTS.rate = S.ttsRate || 1;
  TTS.autoNext = S.ttsAuto !== false;
  TTS.follow = S.ttsFollow !== false;
  function ttsEstimate(text) {
    const n = String(text || '').replace(/\s+/g, ' ').trim().length;
    return Math.max(1.8, n * 0.185) / Math.max(0.5, TTS.rate);
  }
  function ttsDurationAll() { return TTS.verses.reduce((a, v) => a + ttsEstimate(v), 0); }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${pad(m)}:${pad(s)}`;
  }
  function ttsElapsed() {
    if (TTS.drama) return ttsCurTime();
    if (!TTS.playing) return TTS.baseSec;
    const est = ttsEstimate(TTS.verses[TTS.idx] || '');
    const a = TTS.audio;
    if (TTS.engine !== 'ticker' && TTS.chunkI === 0 && a && !a.paused && a.readyState >= 1 && a.currentTime > 0) {
      return TTS.baseSec + Math.min(est, a.currentTime);
    }
    return TTS.baseSec + Math.min(est, (Date.now() - TTS.verseStart) / 1000);
  }
  function ttsHost() { return $('#ttsHost'); }
  function ttsEnsureHost() {
    let host = ttsHost();
    if (!host) { host = document.createElement('div'); host.id = 'ttsHost'; document.body.appendChild(host); }
    return host;
  }
  function ttsReaderMatches(b = TTS.b, c = TTS.c) {
    const p = parseRoute().p;
    return p[0] === 'bible' && (p[1] || S.lastRead.b) === b &&
      (Number(p[2]) || Number(S.lastRead.c)) === Number(c) &&
      (S.trans || 'kr') === (TTS.bsb ? 'bsb' : 'kr');
  }
  function ttsSyncLayout() {
    const host = ttsHost(), bar = $('#ttsBar');
    const floating = !!(TTS.playing && !ttsReaderMatches());
    if (bar) bar.classList.toggle('tts-floating', floating);
    document.body.classList.toggle('with-tts', !!bar && (TTS.playing || ttsReaderMatches()));
    document.body.classList.toggle('with-tts-floating', !!bar && floating);
    if (host) host.hidden = !(TTS.playing || ttsReaderMatches());
  }
  function ttsSyncNow() {
    const n = $('#ttsNow'); if (!n) return;
    /* 2026-12-26 · smd-v2.7.60 — 첫 탭 직후 소리가 나기 전까지는 바로 '불러오는 중'을 보여 줍니다(탭이 씹힌 것처럼 보이지 않게) */
    const loading = !!(TTS.playing && TTS.starting);
    const bar0 = $('#ttsBar'); if (bar0) bar0.classList.toggle('tts-loading', loading);
    if (loading) { n.textContent = '낭독 불러오는 중…'; return; }
    if (TTS.guard && TTS.guard.waiting && TTS.playing) { n.textContent = '낭독 연결 중…'; return; }
    if (ttsNativeMode() && TTSN.state === 'preparing' && TTS.playing) { n.textContent = '낭독 연결 중…'; return; }
    if (TTS.drama) n.textContent = ttsDramaNowText();
    else n.textContent = !ttsReaderMatches() ? `${BMAP[TTS.b]?.name || ''} ${TTS.c}장 ${TTS.idx + 1}절` : `${TTS.idx + 1} / ${TTS.verses.length}절`;
  }
  function ttsDramaNowText() {
    const v = TTS.curVerse >= 0 ? ` ${TTS.curVerse + 1}절` : '';
    return `${BMAP[TTS.b] ? BMAP[TTS.b].name : ''} ${TTS.c || ''}장${v}`;
  }
  function ttsBarHtml() {
    const isDrama = !!TTS.drama;
    const now0 = isDrama ? esc(ttsDramaNowText()) : (TTS.verses.length ? '1절부터' : '');
    return `<div class="tts-bar" id="ttsBar" role="group" aria-label="음성으로 성경 듣기">
      <div class="tts-prog">
        <span class="tts-time" id="ttsElapsed">00:00</span>
        <input class="tts-range" id="ttsRange" type="range" min="0" max="1000" step="1" value="0" aria-label="재생 위치">
        <span class="tts-time" id="ttsTotal">00:00</span>
      </div>
      <div class="tts-ctrls">
        <button class="tts-btn" type="button" data-act="tts-prev" aria-label="${isDrama ? '이전 장' : '이전 절'}">⏮</button>
        <button class="tts-btn play" type="button" data-act="tts-toggle" id="ttsPlay" aria-label="재생">▶</button>
        <button class="tts-btn" type="button" data-act="tts-next" aria-label="${isDrama ? '다음 장' : '다음 절'}">⏭</button>
        <span class="tts-now" id="ttsNow">${now0}</span>
        <button class="tts-set" type="button" data-act="tts-settings">음원 설정</button>
        <button class="tts-btn tts-x" type="button" data-act="tts-close" aria-label="듣기 끄기">✕</button>
      </div>
      <!-- <audio id="ttsAudio"> 는 화면을 다시 그려도 사라지지 않도록 body 에 하나만 두고 계속 재사용합니다 (ttsAudioEl) -->
    </div>`;
  }
  function mountTts(b, c, verses, bsb) {
    const autostart = TTS.autostart;
    /* 2026-12-24 · smd-v2.7.51 — 다음 장 자동 넘김은 ended 안에서 같은 <audio id="ttsAudio">로
       이미 재생을 시작해 둡니다(백그라운드·화면 꺼짐에서도 끊김 없이). 그 경우 여기서는
       오디오를 건드리지 않고 화면(본문·플레이어 바)만 새 장에 맞춰 갈아 끼웁니다. */
    const adopt = TTS.adopt;
    const adopted = !!(adopt && adopt.b === b && adopt.c === c && !!TTS.bsb === !!bsb);
    const samePlaying = !adopted && TTS.playing && TTS.b === b && TTS.c === c && !!TTS.bsb === !!bsb;
    // Merely browsing another chapter/translation must not replace an active audio session.
    if (TTS.playing && !adopted && !samePlaying && !autostart) {
      ttsSyncLayout(); ttsSyncNow(); return;
    }
    if (adopted || samePlaying) {
      // Do not infer playback intent from a temporary paused/buffering media element.
      // An async render must not reset the already-started chapter, verse, retry or seek.
      TTS.adopt = null;
      TTS.verses = verses;
      TTS.verseW = null; TTS.verseTotalW = 0;
      TTS.autostart = false;
    } else {
      TTS.adopt = null;
      ttsStop(true);
      TTS.b = b; TTS.c = c; TTS.verses = verses; TTS.idx = 0; TTS.baseSec = 0; TTS.playing = false; TTS.starting = false;
      TTS.bsb = !!bsb;    /* 현대영어(BSB) 낭독 — 같은 재생 바를 쓰고 음원만 GitHub 스트리밍 */
      TTS.drama = TTS.bsb ? !!bsbAudioUrl(b, c) : !!dramaAudioUrl(b, c);
      TTS.dur = 0; TTS.pendingSeek = 0; TTS.pendingRatio = 0; TTS.lastPosSave = 0; TTS.dramaWarnShown = false;
      TTS.curVerse = -1; TTS.verseW = null; TTS.verseTotalW = 0;
      TTS.autostart = autostart;
    }
    const host = ttsEnsureHost();
    host.hidden = false;
    host.innerHTML = ttsBarHtml();
    document.body.classList.add('with-tts');
    const bar = $('#ttsBar');
    if (bar) bar.classList.toggle('playing', (adopted || samePlaying) && TTS.playing);
    ttsUpdateUi();
    if (adopted || samePlaying) {
      /* 같은 오디오를 그대로 이어 듣습니다 — 배속·배경 연주·타이머만 새 화면에 다시 붙입니다 */
      ttsApplyRate(TTS.audio);
      ttsPreloadNextDrama();
      if (TTS.playing && TTS.drama && !TTS.bsb) ttsBgmStart();
      if (TTS.playing) ttsTick(true);
    } else if (TTS.drama) {
      if (ttsNativeMode()) ttsNativePrepare(); else ttsDramaInit();
    }
    ttsMediaSessionSync((adopted || samePlaying) && TTS.playing ? 'playing' : 'paused');
    const range = $('#ttsRange');
    if (range) {
      const seek = () => {
        const p = +range.value / 1000;
        if (TTS.drama) { ttsDramaSeek(p); return; }
        let acc = 0, i = 0;
        const total = ttsDurationAll();
        for (; i < TTS.verses.length; i++) {
          const d = ttsEstimate(TTS.verses[i]);
          if (acc + d >= p * total) break;
          acc += d;
        }
        TTS.idx = Math.min(TTS.verses.length - 1, i);
        TTS.baseSec = acc;
        ttsHighlight(TTS.idx);
        if (TTS.playing) ttsSpeak();
        else ttsUpdateUi();
      };
      range.addEventListener('input', seek);
    }
    if (TTS.autostart) { TTS.autostart = false; ttsToggle(); }
    else if (!adopted && !samePlaying) ttsBgmStop();
    ttsSyncLayout(); ttsSyncNow();
    if (TTS.playing && TTS.drama && ttsReaderMatches()) ttsDramaSyncHighlight(true);
  }
  function unmountTts() {
    if (TTS.playing) { ttsSyncLayout(); ttsSyncNow(); return; }
    ttsStop(true);
    ttsBgmStop();
    TTS.adopt = null;
    ttsRetryClear();
    const host = ttsHost();
    if (host) host.innerHTML = '';
    document.body.classList.remove('with-tts');
    document.body.classList.remove('with-tts-floating');
    TTS.b = null; TTS.verses = []; TTS.drama = false; TTS.bsb = false; TTS.dur = 0;
    TTS.curVerse = -1; TTS.verseW = null; TTS.verseTotalW = 0;
    ttsChromeSync();
    ttsMediaSessionClear();
  }
  function ttsStartingNow() { return !!(TTS.playing && TTS.starting); }
  function ttsToggle() {
    /* 2026-12-26 · smd-v2.7.64 — 낭독 오디오(drama) 재생은 본문 절 목록(TTS.verses)이 비어 있어도 시작돼야 합니다.
       (다른 화면에서 네이티브가 다음 장을 이어 받았거나 새로고침 직후 verses 가 비었을 때 ▶ 를 눌러도 아무 일도 없었습니다) */
    if (!TTS.verses.length && !TTS.drama) return;
    if (TTS.playing) {
      /* 2026-12-26 · smd-v2.7.60 — 첫 탭 뒤 낭독 파일을 불러오는 동안(아직 소리가 나기 전)에 다시 누른 탭은
         일시정지가 아니라 '계속 불러오기'로 봅니다. 예전에는 1번째 탭이 불러오기 시작 → 2번째 탭이 pause 로 켜지고
         → 3번째 탭에야 소리가 나서 "플레이 버튼 세 번째에 먹힌다"로 보였습니다. */
      if (ttsStartingNow() && (Date.now() - TTS.startAt) < 12000) { ttsSyncNow(); return; }
      ttsStop(false, true);
    } else ttsStart();
  }
  function ttsStart() {
    bgmPause('tts');
    TTS.playing = true;
    TTS.starting = !!TTS.drama;   /* 소리가 실제로 시작되면(tick/observe) 해제 */
    TTS.startAt = TTS.starting ? Date.now() : 0;
    TTS.pauseExternal = false;
    TTS.focusPaused = false;
    TTS._focusStop = false;
    TTS.warnShown = false;
    TTS.retryN = 0;
    ttsChromeSync();
    const warn = document.getElementById('ttsWarn'); if (warn) warn.hidden = true;
    TTS.verseStart = Date.now();
    const bar = $('#ttsBar');
    if (bar) bar.classList.add('playing');
    const play = $('#ttsPlay');
    if (play) { play.textContent = '❚❚'; play.setAttribute('aria-label', '일시정지'); }
    ttsSyncLayout(); ttsSyncNow();
    ttsTick(true);
    ttsMediaSessionSync('playing');
    if (TTS.drama) { ttsDramaPlay(); return; }
    ttsSpeak();
  }
  function ttsStop(silent, interrupted = false) {
    /* 2026-12-25 · [#89969] ② — 일시적 포커스 상실로 멈춘 경우가 아니면 focusPaused 해제(사용자 정지 뒤에는 재개 금지) */
    if (!TTS._focusStop) TTS.focusPaused = false;
    TTS._focusStop = false;
    if (TTS.drama) ttsDramaSavePos();
    /* 2026-12-26 · vc21 네이티브 큐 — 일시정지는 큐를 유지한 채 잠시 멈고(이어듣기), 완전 정지는 큐를 비우고 내립니다 */
    if (ttsNativeMode() && TTSN.active) {
      try {
        if (silent) { TTSN.active = false; TTSN.state = 'stopped'; window.AndroidMediaService.stopQueue(); }
        else { TTSN.state = 'paused'; window.AndroidMediaService.pauseQueue(); }
      } catch (e) {}
    }
    TTS.playing = false;
    TTS.starting = false;
    TTS.token++;
    TTS.chunkList = []; TTS.chunkI = 0;
    if (TTS.watchdog) { clearTimeout(TTS.watchdog); TTS.watchdog = null; }
    if (TTS.ticker) { clearInterval(TTS.ticker); TTS.ticker = null; }
    ttsRetryClear();
    TTS.adopt = null;
    ttsSilence();
    if (silent) ttsHardStopEl();
    const bar = $('#ttsBar');
    if (bar) bar.classList.remove('playing');
    const play = $('#ttsPlay');
    if (play) { play.textContent = '▶'; play.setAttribute('aria-label', '재생'); }
    if (!silent) TTS.baseSec = ttsElapsed();
    ttsUpdateUi();
    if (!silent) { ttsMediaSessionSync('paused'); ttsBgmStop(); }
    if (interrupted) { if (BGM.el) BGM.el.pause(); BGM.want = false; S.bgm = false; save(); delete BGM.mutedBy.tts; bgmSyncBtn(); } else bgmResume('tts');
    ttsSyncLayout(); ttsSyncNow();
    if (!silent && parseRoute().p[0] === 'bible' && !ttsReaderMatches()) render();
  }
  /* 2027-01-01 — 완전 종료(✕·정지) 때 오디오를 비워 상단 미디어 카드가 다시 살아나지 않게 합니다 */
  function ttsHardStopEl() {
    try {
      const a = TTS.audio; if (!a) return;
      try { a.onended = null; a.onerror = null; } catch (e) {}
      try { a.pause(); } catch (e) {}
      try { a.currentTime = 0; } catch (e) {}
      try { a.removeAttribute('src'); a.load(); } catch (e) {}
    } catch (e) {}
  }
  function ttsSilence() {
    try { if (window.AndroidTTS && window.AndroidTTS.stop) window.AndroidTTS.stop(); } catch (e) {}
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    const a = TTS.audio;
    if (a) { try { if (!TTS.drama) { a.onended = null; a.onerror = null; } if (!a.ended && !a.paused) a.pause(); } catch (e) {} }
  }
  /* ── 낭독 오디오 (잠언 드라마바이블 · 시편·창세기·마태복음·마가복음·누가복음·요한복음 현수 낭독) ──
     잠언 1~31장(일레븐랩스)과 시편 1~150편·창세기 1~50장·마태복음 1~28장·마가복음 1~16장·누가복음 1~24장·요한복음 1~21장(현수 무료 TTS + 잔잔 연주 BGM)은 절 단위 구글 TTS 대신
     장 전체를 읽은 MP3 한 파일로 재생합니다.
     진행바·시간·배속·일시정지·이어듣기·다음 장 자동 재생을 그대로 지원합니다. */
  /* ── 낭독 배경음악 — 뮤직티 묵상·수면 4곡을 전곡 1→2→3→4→1로 끊김 없이 순환 ──
     2026-12-23 대표님 확정: "모든 곡이 한 소절만 부르면 안 되고 전 곡을 다 불러야 되고,
     배속을 늘려도 곡은 절대 배속으로 늘어나면 안 되고, 원래 음 그대로 길이 그대로 들려야 된다."
     · 낭독(<audio id="ttsAudio">)만 배속(0.8/1.0/1.2/1.5)을 따르고, 이 플레이어는 playbackRate=1.0 고정.
     · 장이 바뀌어도 이 <audio> 를 새로 만들지 않아 곡이 끊거나 처음으로 되돌아가지 않습니다.
     · 낭독을 일시정지하면 함께 멈추고, 다시 재생하면 듣던 곡·위치에서 이어집니다.
     · 기존에 MP3에 박혀 있던 19.5초 성탄의 밤 루프는 제거했습니다(순수 낭독본). */
  const TTS_BGM = {
    el: null, idx: 0, vol: 0.04, errN: 0,
    tracks: [
      AUDIO_CDN + 'assets/audio/bgm-moonlit-chapel-bells.mp3',     /* 204.8s */
      AUDIO_CDN + 'assets/audio/bgm-quiet-stable-lullaby.mp3',     /* 169.2s */
      AUDIO_CDN + 'assets/audio/bgm-midnight-snowfall-waltz.mp3',  /* 156.8s */
      AUDIO_CDN + 'assets/audio/bgm-silver-lanterns.mp3'           /* 183.2s */
    ]
  };
  function ttsBgmSetRate1(a) {
    /* 곡은 언제나 원래 속도·원래 음 — 배속 1.0 영구 고정 */
    try { a.defaultPlaybackRate = 1; } catch (e) {}
    try { a.playbackRate = 1; } catch (e) {}
  }
  function ttsBgmEl() {
    if (TTS_BGM.el) return TTS_BGM.el;
    const a = document.createElement('audio');
    a.id = 'ttsBgmAudio';
    a.preload = 'auto';
    a.setAttribute('playsinline', '');
    a.referrerPolicy = 'origin';   /* R2 Worker 프록시에 Referer(origin) 전송 */
    a.crossOrigin = 'anonymous';   /* Chromium 은 <audio> 의 referrerpolicy 를 무시해서, Origin 헤더를 실어 Worker 허용 출처 규칙으로 통과 */
    a.src = TTS_BGM.tracks[TTS_BGM.idx];
    a.volume = TTS_BGM.vol;
    ttsBgmSetRate1(a);
    a.addEventListener('ended', () => { TTS_BGM.errN = 0; ttsBgmNext(); });
    a.addEventListener('error', () => {
      /* 혹시 이 브라우저가 CORS 미디어를 막으면 한 번은 crossorigin 없이(Worker <audio> 미디어 예외) 재시도 */
      if (a.crossOrigin && !a.dataset.corsFallback) {
        a.dataset.corsFallback = '1'; try { a.removeAttribute('crossorigin'); } catch (e) {}
        a.src = TTS_BGM.tracks[TTS_BGM.idx];
        if (ttsNarrationReady()) { try { const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
        return;
      }
      /* 곡을 불러오지 못하면(오프라인 등) 다음 곡으로 잠시 넘겨 보고, 계속 실패하면 조용히 멈춥니다 */
      if (TTS_BGM.errN++ >= TTS_BGM.tracks.length) return;
      TTS_BGM.idx = (TTS_BGM.idx + 1) % TTS_BGM.tracks.length;
      a.src = TTS_BGM.tracks[TTS_BGM.idx];
      ttsBgmSetRate1(a);
      if (ttsNarrationReady()) { try { const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
    });
    document.body.appendChild(a);
    TTS_BGM.el = a;
    return a;
  }
  function ttsBgmNext() {
    const a = ttsBgmEl();
    TTS_BGM.idx = (TTS_BGM.idx + 1) % TTS_BGM.tracks.length;
    try { a.pause(); } catch (e) {}
    a.src = TTS_BGM.tracks[TTS_BGM.idx];
    ttsBgmSetRate1(a);
    a.volume = TTS_BGM.vol;
    try { a.load(); } catch (e) {}
    if (ttsNarrationReady()) { try { const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
  }
  /* 2026-12-26 · smd-v2.7.68 — 잠언·시편은 Charon 낭독 파일 안에 배경음(Moonlit Chapel Bells -40 LUFS)이 함께 들어 있어
     별도 TTS_BGM(4곡) 플레이어를 겹치지 않습니다. (창세기·4복음서·BSB·도서관은 기존 그대로) */
  function ttsBgmBaked() { return TTS.b === 'pro' || TTS.b === 'psa'; }
  function ttsBgmStart() {
    if (!ttsNarrationReady()) return;
    if (ttsBgmBaked()) return;
    const a = ttsBgmEl();
    a.volume = TTS_BGM.vol;
    ttsBgmSetRate1(a);   /* 낭독 배속을 바꿔도 곡은 1.0 고정 */
    if (a.paused) { try { const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
  }
  function ttsBgmStop() {
    const a = TTS_BGM.el;
    if (a && !a.paused) { try { a.pause(); } catch (e) {} }
  }
  function ttsDramaErrEl(show) {
    const host = ttsHost();
    if (!host) return;
    let w = document.getElementById('ttsDramaWarn');
    if (show && !w) {
      w = document.createElement('div');
      w.id = 'ttsDramaWarn';
      w.className = 'tts-warn';
      const bar = document.getElementById('ttsBar');
      (bar || host).appendChild(w);   /* 플레이어 바 안에 붙여 화면에 바로 보이게 */
    }
    if (w) {
      w.innerHTML = `인터넷 연결이 끊겼거나 오디오를 불러오지 못해 <b>${esc(dramaLabel(TTS.b))} 낭독</b>을 재생할 수 없습니다. 연결을 확인한 뒤 <b>재생(▶)</b>을 다시 눌러 주세요.`;
      w.hidden = !show;
    }
  }
  /* 배속 반영 — defaultPlaybackRate 까지 같이 맞춰야 새 장을 불러올 때(a.load())와
     일시정지 후 재개·다음 장 자동 재생에서도 선택한 배속이 그대로 유지됩니다. */
  function ttsApplyRate(a) {
    const rate = Math.min(2, Math.max(0.5, TTS.rate || 1));
    if (!a) return rate;
    try { a.defaultPlaybackRate = rate; } catch (e) {}
    try { a.playbackRate = rate; } catch (e) {}
    try { a.preservesPitch = true; a.mozPreservesPitch = true; a.webkitPreservesPitch = true; } catch (e) {}
    return rate;
  }
  /* 2026-12-24 · smd-v2.7.51 — 백그라운드·화면 꺼짐에서도 다음 장으로 끊김 없이 이어 듣기
     · 낭독(드라마바이블·현수 낭독)은 <audio id="ttsAudio"> 하나만 두고 화면이 바뀌어도 재사용합니다.
     · 장이 끝나면 ended 안에서 곧바로(동기적으로) 같은 <audio> 의 src 만 다음 장으로 바꿔 play() 합니다.
       (새 <audio> 를 만들거나 다음 장 화면을 기다렸다가 재생하면, 백그라운드에서 오디오 포커스를
        잃거나 자동재생이 막혀 '그냥 꺼지는' 일이 생깁니다.)
     · 다음 장 파일은 미리 받아 두고(preload), 잠금화면·알림·블루투스 조작은 Media Session 으로 연결합니다.
     · 일시적인 네트워크 끊김은 몇 번 조용히 다시 이어 봅니다. */
  function ttsDramaNextTarget(b, c, bsb) {
    const bk = BMAP[b];
    if (!bk) return null;
    const nc = c + 1;
    if (!(nc >= 1 && nc <= bk.chapters)) return null;
    const url = bsb ? bsbAudioUrl(b, nc) : dramaAudioUrl(b, nc);
    return url ? { b, c: nc, url } : null;
  }
  /* 2026-12-25 · 대표님 확정 오디오 영구 지침 [#89969] ④ —
     이 권의 마지막 장이 끝나면 정경 순서(BOOKS)의 다음 권 1장으로 자동으로 넘어갑니다
     (창세기 50장 → 출애굽기 1장 → … → 요한계시록 22장, 끝권을 다 들었을 때만 안내하고 끝냄).
     다음 권에 장 전체 MP3 낭독이 없으면 절 단위 음성으로 이어 읽습니다. */
  function ttsNextBookTarget(b) {
    const i = BOOKS.findIndex(x => x.id === b);
    if (i < 0 || i >= BOOKS.length - 1) return null;
    const nb = BOOKS[i + 1].id;
    return BMAP[nb] ? { b: nb, c: 1 } : null;
  }
  /* 2026-12-25 · [#89969] ② AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK — 짧은 안내·알림 때는 잠깐 볼륨만 낮춥니다 */
  function ttsDuck(on) {
    TTS.ducked = !!on;
    if (ttsNativeMode()) return;   /* vc21 네이티브 큐는 서비스가 MediaPlayer 볼륨으로 직접 낮춥니다 */
    const a = TTS.audio || document.getElementById('ttsAudio');
    if (a) { try { a.volume = on ? 0.25 : 1; } catch (e) {} }
    TTS_BGM.vol = on ? 0.012 : 0.04;
    if (TTS_BGM.el) { try { TTS_BGM.el.volume = TTS_BGM.vol; } catch (e) {} }
  }
  function ttsPreloadNextDrama() {
    if (ttsNativeMode()) return;   /* vc21 네이티브 큐는 서비스가 MediaPlayer 로 다음 장을 미리 받아 둡니다 */
    if (!TTS.drama || TTS.bsb || !TTS.b || !TTS.c) return;
    const nx = ttsDramaNextTarget(TTS.b, TTS.c, false);
    if (!nx) return;
    try {
      if (!TTS.pre) {
        const p = document.createElement('audio');
        p.preload = 'auto';
        p.setAttribute('playsinline', '');
        p.dataset.role = 'tts-preload-next';
        p.style.display = 'none';
        p.addEventListener('error', () => {});   /* 미리 받기 실패는 조용히 넘어갑니다(본 재생에서 다시 시도) */
        document.body.appendChild(p);
        TTS.pre = p;
      }
      const p = TTS.pre;
      if (p.dataset.url === nx.url) return;
      p.dataset.url = nx.url;
      try {
        if (p.dataset.corsFallback) p.removeAttribute('crossorigin'); else p.crossOrigin = 'anonymous';
        p.referrerPolicy = 'origin';
      } catch (e) {}
      p.src = nx.url;
      try { p.load(); } catch (e) {}   /* play() 는 하지 않습니다 — 소리 없이 미리 받아만 둡니다 */
    } catch (e) {}
  }
  function ttsRetryClear() {
    TTS.guard = null;
    if (TTS.retryTimer) { clearTimeout(TTS.retryTimer); TTS.retryTimer = null; }
    TTS.retryN = 0;
  }
  function ttsNarrationArm(a) {
    TTS.guard = { token: TTS.token, pos: a.currentTime || 0, last: Date.now(), started: false, waiting: false, recovering: false, heardAt: 0 };
  }
  function ttsNarrationReady() {
    const g = TTS.guard;
    return !!(TTS.playing && TTS.drama && g && g.started && !g.waiting && !g.recovering);
  }
  function ttsNarrationObserve() {
    const a = TTS.audio, g = TTS.guard;
    if (!TTS.playing || !TTS.drama || !a || !g || g.token !== TTS.token || a.ended) return;
    const now = Date.now(), pos = isFinite(a.currentTime) ? a.currentTime : 0;
    if (a.seeking) { g.pos = pos; g.last = now; return; }
    if (a.error && !g.recovering && !TTS.retryTimer) { g.recovering = true; ttsDramaFail('error'); return; }
    // A real pause after playing may be audio-focus loss (phone call, another player).
    // Never fight an external pause by restarting automatically.
    if (g.started && a.paused && !g.recovering && !TTS.retryTimer) { TTS.pauseExternal = true; TTS._focusStop = true; TTS.focusPaused = true; ttsStop(false, true); return; }
    if (!a.paused && !a.muted && a.volume !== 0 && pos > g.pos + 0.035) {
      if (!g.heardAt) g.heardAt = now;
      g.pos = pos; g.last = now;
      const changed = !g.started || g.waiting || g.recovering;
      g.started = true; g.waiting = false; g.recovering = false;
      TTS.starting = false;   /* 실제 소리가 나기 시작 — '불러오는 중' 해제 */
      if (TTS.retryTimer) { clearTimeout(TTS.retryTimer); TTS.retryTimer = null; }
      if (now - g.heardAt > 1000) TTS.retryN = 0;
      if (changed) {
        ttsDramaErrEl(false); ttsMediaSessionSync('playing');
        if (!TTS.bsb) ttsBgmStart();
        ttsSyncNow();
      }
      return;
    }
    if (g.recovering || TTS.retryTimer) return;
    if (now - g.last >= 3000 && !g.waiting) {
      g.waiting = true; g.heardAt = 0; ttsBgmStop(); ttsSyncNow();
    }
    if (now - g.last >= 8000) {
      g.recovering = true; ttsDramaSavePos(); ttsDramaFail('stall');
    }
  }
  function ttsDramaBind(a) {
    a.onloadedmetadata = () => {
      if (!TTS.drama || TTS.audio !== a) return;
      ttsApplyRate(a);
      TTS.dur = isFinite(a.duration) ? a.duration : 0;
      let t = TTS.pendingSeek;
      if (TTS.pendingRatio > 0 && TTS.dur > 0) t = TTS.pendingRatio * TTS.dur;
      if (t > 0 && TTS.dur > 0 && t < TTS.dur - 2) { try { a.currentTime = t; } catch (e) {} }
      if (TTS.guard && TTS.guard.token === TTS.token) { TTS.guard.pos = a.currentTime || 0; TTS.guard.last = Date.now(); }
      TTS.pendingSeek = 0; TTS.pendingRatio = 0;
      ttsMediaPositionState();
      ttsUpdateUi();
    };
    a.onended = () => { if (TTS.drama && TTS.audio === a) ttsDramaEnded(); };
    a.ontimeupdate = () => { if (TTS.audio === a) ttsNarrationObserve(); };
    a.onpause = () => { if (TTS.audio === a) ttsNarrationObserve(); };
    a.onerror = () => { if (TTS.drama && TTS.audio === a) ttsDramaFail(); };
    a.onplaying = () => {
      if (!TTS.drama || TTS.audio !== a || !TTS.playing) return;
      /* 2026-12-26 · smd-v2.7.60 — 실제 재생이 시작된 순간: '불러오는 중' 해제 + 가드 started 표시 */
      TTS.starting = false;
      if (TTS.guard && TTS.guard.token === TTS.token) {
        TTS.guard.started = true; TTS.guard.waiting = false;
        TTS.guard.pos = a.currentTime || 0; TTS.guard.last = Date.now();
      }
      ttsApplyRate(a);
      ttsDramaErrEl(false);
      ttsMediaSessionSync('playing');
      /* 2026-12-26 · smd-v2.7.61 — 배경 연주 복원: 여기서 guard.started 를 먼저 true 로 바꾸면
         ttsNarrationObserve 의 changed(=첫 진행) 가 false 가 되어 그 안의 ttsBgmStart() 가 영영 불리지 않았습니다.
         실제 소리가 시작된 이 순간에 배경 연주(TTS_BGM)를 바로 켭니다(BSB 낭독·네이티브 큐는 제외). */
      if (!TTS.bsb && !ttsNativeMode()) ttsBgmStart();
      ttsPreloadNextDrama();
    };
  }
  function ttsDramaInit() {
    const a = ttsAudioEl();
    const url = TTS.bsb ? bsbAudioUrl(TTS.b, TTS.c) : dramaAudioUrl(TTS.b, TTS.c);
    if (!url) return;
    const saved = +dramaPosLoad(TTS.b)[TTS.c] || 0;
    TTS.dur = 0;
    TTS.pendingSeek = saved > 3 ? saved : 0;
    TTS.pendingRatio = 0;
    ttsDramaErrEl(false);
    /* 낭독 오디오는 R2 Worker 프록시(허용 Origin/Referer) → referrerpolicy=origin + crossorigin=anonymous 로 Origin 헤더를 실어 보내고,
       현대영어 BSB(외부 GitHub 릴리스)·구글 TTS 는 예전처럼 Referer 없이(no-referrer·crossorigin 없음) 둡니다. */
    try {
      if (TTS.bsb) { a.removeAttribute('crossorigin'); a.referrerPolicy = 'no-referrer'; }
      else {
        if (a.dataset && !a.dataset.corsFallback) a.crossOrigin = 'anonymous'; else a.removeAttribute('crossorigin');
        a.referrerPolicy = 'origin';
      }
    } catch (e) {}
    try { a.onended = null; a.onerror = null; a.onloadedmetadata = null; a.onplaying = null; a.ontimeupdate = null; a.onpause = null; } catch (e) {}
    try { a.pause(); } catch (e) {}
    try { a.removeAttribute('src'); a.src = url; a.preload = 'auto'; a.defaultPlaybackRate = Math.min(2, Math.max(0.5, TTS.rate || 1)); a.load(); } catch (e) {}
    ttsApplyRate(a);
    ttsDramaBind(a);
    ttsMediaSessionSync(TTS.playing ? 'playing' : 'paused');
  }
  function ttsDramaPlay() {
    /* 2026-12-26 · vc21 — Android 앱에서는 네이티브 MediaPlayer 큐가 직접 재생 (화면 꺼짐 무관) */
    if (ttsNativeMode()) { ttsNativePlay(); return; }
    const a = ttsAudioEl();
    if (!a.getAttribute('src') || a.error) ttsDramaInit();
    const token = ++TTS.token;
    try {
      if (a.ended || (isFinite(a.duration) && a.duration > 0 && a.currentTime >= a.duration - 0.15)) a.currentTime = 0;
    } catch (e) {}
    ttsApplyRate(a);
    ttsNarrationArm(a);
    let pr = null;
    try { pr = a.play(); } catch (e) { if (token === TTS.token && TTS.playing) ttsDramaFail(); return; }
    /* BSB 낭독은 배리 헤이스 순수 낭독이라 TTS_BGM(잔잔한 연주 4곡)을 겹치지 않게 둡니다. */
    ttsMediaSessionSync('playing');
    if (pr && pr.catch) pr.catch(e => {
      if (token !== TTS.token || !TTS.playing) return;
      if (e && e.name === 'NotAllowedError') { ttsDramaPauseUi(); toast('재생(▶)을 한 번 눌러 이어서 들을 수 있습니다', 3200); return; }
      ttsDramaFail();
    });
    TTS.lastPosSave = Date.now();
  }
  function ttsDramaPauseUi() {
    TTS.playing = false;
    TTS.starting = false;
    TTS.token++;
    if (TTS.ticker) { clearInterval(TTS.ticker); TTS.ticker = null; }
    ttsRetryClear();
    const bar = $('#ttsBar'); if (bar) bar.classList.remove('playing');
    ttsUpdateUi();
    ttsMediaSessionSync('paused');
    ttsBgmStop();
    ttsSilence(); ttsSyncLayout(); ttsSyncNow();
    if (BGM.el) BGM.el.pause(); BGM.want = false; S.bgm = false; save(); delete BGM.mutedBy.tts; bgmSyncBtn();
  }
  function ttsDramaSavePos() {
    if (!TTS.drama || !TTS.c) return;
    const a = TTS.audio;
    const cur = ttsNativeMode() ? (TTSN.pos || 0) : (a && isFinite(a.currentTime) ? a.currentTime : 0);
    if (!cur || cur <= 0) return;
    const d = ttsNativeMode() ? (TTSN.dur || TTS.dur || 0) : (TTS.dur || (isFinite(a.duration) ? a.duration : 0));
    if (!d || cur < d - 2) dramaPosSave(TTS.b, TTS.c, cur);
    else dramaPosClear(TTS.b, TTS.c);
  }
  function ttsDramaFail(reason) {
    if (TTS.retryTimer) return;
    const af = TTS.audio;
    if (TTS.playing) { ttsDramaSavePos(); ttsBgmStop(); if (TTS.guard) { TTS.guard.waiting = true; TTS.guard.recovering = true; } ttsSyncNow(); }
    if (reason !== 'stall' && TTS.drama && !TTS.bsb && af && af.crossOrigin && !(af.dataset && af.dataset.corsFallback)) {
      /* 이 브라우저가 CORS 미디어를 막으면 한 번은 crossorigin 없이(Worker <audio> 미디어 예외) 재시도 */
      try { af.dataset.corsFallback = '1'; } catch (e) {}
      ttsDramaInit();
      if (TTS.playing) ttsDramaPlay();
      return;
    }
    /* 2026-12-24 · 일시적인 네트워크 흔들림이면 바로 꺼지지 않고 몇 번 조용히 다시 이어 봅니다 */
    if (TTS.playing && TTS.drama && TTS.retryN < 3) {
      TTS.retryN++;
      const delay = [600, 1800, 4200][TTS.retryN - 1] || 4200;
      if (TTS.retryTimer) clearTimeout(TTS.retryTimer);
      const retryToken = TTS.token;
      TTS.retryTimer = setTimeout(() => {
        if (!TTS.playing || !TTS.drama || TTS.token !== retryToken) return;
        TTS.retryTimer = null;
        ttsDramaInit();
        if (TTS.playing) ttsDramaPlay();
      }, delay);
      return;
    }
    const wasPlaying = TTS.playing;
    TTS.playing = false;
    TTS.starting = false;
    TTS.token++;
    ttsSilence();
    if (TTS.ticker) { clearInterval(TTS.ticker); TTS.ticker = null; }
    ttsRetryClear();
    const bar = $('#ttsBar'); if (bar) bar.classList.remove('playing');
    ttsUpdateUi();
    ttsMediaSessionSync('paused');
    ttsDramaErrEl(true);
    ttsSyncLayout(); ttsSyncNow();
    ttsBgmStop();
    if (!TTS.dramaWarnShown) {
      TTS.dramaWarnShown = true;
      toast('오프라인 상태이거나 오디오를 불러오지 못했습니다 · 연결을 확인해 주세요', 4200);
    }
    if (wasPlaying) { delete BGM.mutedBy.tts; if (BGM.el) BGM.el.pause(); BGM.want = false; S.bgm = false; save(); bgmSyncBtn(); }
  }
  /* 같은 <audio> 로 다음 장을 '동기적으로' 시작 — ended 핸들러 안에서 부릅니다 */
  function ttsDramaStartNext(b, c, url) {
    const a = ttsAudioEl();
    TTS.b = b; TTS.c = c;
    TTS.dur = 0; TTS.pendingSeek = 0; TTS.pendingRatio = 0; TTS.lastPosSave = Date.now();
    TTS.curVerse = -1; TTS.verseW = null; TTS.verseTotalW = 0;
    TTS.dramaWarnShown = false; TTS.drama = true; TTS.playing = true; TTS.starting = false; TTS.retryN = 0;
    TTS.token++;
    const token = TTS.token;
    try {
      if (TTS.bsb) { a.removeAttribute('crossorigin'); a.referrerPolicy = 'no-referrer'; }
      else {
        if (a.dataset && !a.dataset.corsFallback) a.crossOrigin = 'anonymous'; else a.removeAttribute('crossorigin');
        a.referrerPolicy = 'origin';
      }
    } catch (e) {}
    try { a.onended = null; a.onerror = null; a.onpause = null; a.ontimeupdate = null; a.onplaying = null; } catch (e) {}
    try { a.defaultPlaybackRate = Math.min(2, Math.max(0.5, TTS.rate || 1)); } catch (e) {}
    try { a.src = url; a.preload = 'auto'; } catch (e) {}
    ttsApplyRate(a);
    try { a.load(); } catch (e) {}
    ttsDramaBind(a);
    ttsDramaErrEl(false);
    ttsNarrationArm(a);
    let pr = null;
    try { pr = a.play(); } catch (e) { if (token === TTS.token && TTS.playing) ttsDramaFail(); return; }
    if (pr && pr.catch) pr.catch(e => {
      if (token !== TTS.token || !TTS.playing) return;
      if (e && e.name === 'NotAllowedError') { ttsDramaPauseUi(); toast('재생(▶)을 한 번 눌러 이어서 들을 수 있습니다', 3200); return; }
      ttsDramaFail();
    });
    /* 배경 연주(TTS_BGM)는 그대로 두고, 잠금화면·알림 정보만 새 장으로 갱신합니다 */
    ttsMediaSessionSync('playing');
    ttsTick(true);
  }
  function ttsDramaEnded() {
    if (!TTS.playing) return;
    dramaPosClear(TTS.b, TTS.c);
    if (TTS.b && TTS.c) recordRead(TTS.b, TTS.c);
    const bk = BMAP[TTS.b];
    const nx = TTS.autoNext ? ttsDramaNextTarget(TTS.b, TTS.c, TTS.bsb) : null;
    if (nx) {
      /* ★ 화면이 꺼져 있거나 다른 앱을 쓰는 중이어도 끊기지 않게 —
         ended 이벤트 안에서 곧바로 같은 <audio> 로 다음 장을 시작하고, 화면(라우트)은 뒤따라 갑니다.
         mountTts 는 TTS.adopt 를 보고 이 오디오를 그대로 이어받습니다. */
      const follow = ttsReaderMatches();
      TTS.adopt = follow ? { b: nx.b, c: nx.c, drama: true } : null;
      const nextVerses = ttsVerseCached(nx.b, nx.c);
      if (nextVerses) TTS.verses = nextVerses;
      ttsDramaStartNext(nx.b, nx.c, nx.url);
      TTS.autostart = false;
      if (follow) go(`#/bible/${nx.b}/${nx.c}`);
      else { ttsSyncLayout(); ttsSyncNow(); }
      toast(`${bk.name} ${nx.c}장으로 이어서 듣습니다`);
      return;
    }
    /* ★ 2026-12-25 · [#89969] ④ — 권의 끝: 자동으로 다음 권 1장으로 (끝권 요한계시록 22장이면 여기서 끝냄) */
    const nbook = TTS.autoNext ? ttsNextBookTarget(TTS.b) : null;
    if (nbook) {
      const follow = ttsReaderMatches();
      const nbk = BMAP[nbook.b];
      const endMsg = `${bk.name} ${TTS.c}장까지 다 들었습니다`;
      const nurl = TTS.bsb ? bsbAudioUrl(nbook.b, 1) : dramaAudioUrl(nbook.b, 1);
      if (nurl) {
        /* 다음 권에 장 전체 MP3 낭독이 있으면 같은 <audio> 로 ended 안에서 바로 시작 */
        TTS.adopt = follow ? { b: nbook.b, c: 1, drama: true } : null;
        const nv = ttsVerseCached(nbook.b, 1);
        if (nv) TTS.verses = nv;
        ttsDramaStartNext(nbook.b, 1, nurl);
        TTS.autostart = false;
        if (follow) go(`#/bible/${nbook.b}/1`); else { ttsSyncLayout(); ttsSyncNow(); }
        toast(`${endMsg} · ${nbk.name} 1장으로 이어서 듣습니다`);
        return;
      }
      /* 다음 권은 장 전체 MP3가 없는 책 → 본문을 불러온 뒤 절 단위 음성으로 이어 읽기 */
      ttsDramaContinueNextBook(nbook.b, 1, follow);
      toast(`${endMsg} · ${nbk.name} 1장으로 이어서 듣습니다`);
      return;
    }
    TTS.playing = false;
    TTS.token++;
    if (TTS.ticker) { clearInterval(TTS.ticker); TTS.ticker = null; }
    ttsRetryClear();
    const bar = $('#ttsBar'); if (bar) bar.classList.remove('playing');
    ttsUpdateUi();
    ttsMediaSessionSync('paused');
    ttsMediaSessionClear();   /* 2027-01-01 — 재생 완료 뒤 상단 미디어 카드 내림(재생 버튼으로 다시 들을 수 있음) */
    bgmResume('tts');
    /* 다음 장으로 이어 들을 때는 배경음악을 멈추지 않아 곡이 끊기거나 되감기지 않습니다. */
    ttsBgmStop();
    ttsSyncLayout(); ttsSyncNow();
    if (TTS.autoNext) toast(`${bk ? bk.name : ''} ${TTS.c || ''}장까지 — 성경 끝까지 다 들었습니다`);
    else toast('이 장을 다 들었습니다');
  }
  function ttsDramaSeek(p) {
    if (ttsNativeMode() && TTSN.active) {
      const total = TTSN.dur || TTS.dur || 0;
      if (total > 0) {
        const t = Math.max(0, Math.min(total - 0.2, p * total));
        TTSN.pos = t;
        try { window.AndroidMediaService.seekQueue(t); } catch (e) {}
      }
      ttsUpdateUi();
      return;
    }
    const a = ttsAudioEl();
    const total = TTS.dur || (isFinite(a.duration) ? a.duration : 0);
    if (total > 0) {
      try { a.currentTime = Math.max(0, Math.min(total - 0.2, p * total)); } catch (e) {}
      ttsMediaPositionState();
      ttsUpdateUi();
    } else {
      TTS.pendingRatio = p;
    }
  }
  function ttsDramaSetRate() {
    if (ttsNativeMode()) {
      if (TTSN.active) { try { window.AndroidMediaService.setQueueRate(Math.min(2, Math.max(0.5, TTS.rate || 1))); } catch (e) {} }
      ttsUpdateUi();
      return;
    }
    ttsApplyRate(TTS.audio);
    ttsMediaPositionState();
    ttsUpdateUi();
  }
  function ttsDramaStep(dir) {
    const bk = BMAP[TTS.b];
    if (!bk) return;
    if (ttsNativeMode() && TTSN.active) { ttsNativeStep(dir); return; }
    const nc = TTS.c + dir;
    if (nc < 1) {
      const a = TTS.audio;
      if (a) { try { a.currentTime = 0; } catch (e) {} }
      ttsUpdateUi();
      toast(`${bk.name} 1장 처음부터 다시 듣습니다`);
      return;
    }
    if (nc > bk.chapters) {
      /* 2026-12-25 · [#89969] ④ — 이 권의 마지막 장에서 [다음 장]을 누르면 다음 권 1장으로 */
      const nb = ttsNextBookTarget(TTS.b);
      if (!nb) { toast(`${bk.name} 마지막 장입니다 · 성경 끝까지 다 들었습니다`); return; }
      if (TTS.playing && !ttsReaderMatches()) { ttsDramaContinueNextBook(nb.b, 1, false); return; }
      if (TTS.playing) TTS.autostart = true;
      go(`#/bible/${nb.b}/1`);
      return;
    }
    if (TTS.playing && !ttsReaderMatches()) {
      const url = TTS.bsb ? bsbAudioUrl(TTS.b,nc) : dramaAudioUrl(TTS.b,nc);
      if (url) { ttsDramaSavePos(); const verses = ttsVerseCached(TTS.b,nc); if (verses) TTS.verses = verses; ttsDramaStartNext(TTS.b,nc,url); ttsSyncLayout(); ttsSyncNow(); return; }
      ttsContinueOffscreen(TTS.b,nc); return;
    }
    if (TTS.playing) TTS.autostart = true;
    go(`#/bible/${TTS.b}/${nc}`);
  }
  /* ── 2026-12-26 · smd-v2.7.59 (Android 1.2.0 vc21) — 네이티브 낭독 재생 큐 ──
     화면이 꺼져도 다음 장·다음 권으로 끊김 없이 넘어가도록, 안드로이드 앱(vc21+)에서는
     낭독 MP3(창세기·시편·잠언·4복음서)를 WebView <audio> 대신 MediaPlaybackService 의
     MediaPlayer 가 직접 재생합니다. 웹은 큐(장 목록·URL·시작 위치·배속)를 넘기고, queueState() 를 읽어
     화면(플레이바·절 하이라이트·본문)을 맞춥니다. 구버전 앱(vc20 이하)·일반 브라우저에는
     playQueue 가 없으므로 예전 <audio> 경로를 그대로 씁니다. */
  const TTSN = { active: false, idx: 0, pos: 0, dur: 0, count: 0, state: 'idle', items: [], startedAt: 0, cmdAt: 0, retryN: 0, snapKey: '', snapAt: 0 };
  /* 2026-12-26 · smd-v2.7.61 — 첫 탭 재생 명령(playQueue/resumeQueue)을 보낸 뒤 서비스가 그 명령을 처리하기 전에는
     이전 스냅숏(active:false·paused)이 계속 읽힐 수 있습니다(vc21: 서비스 기동이 늦으면 1.5초를 넘김).
     소리가 나기 전까지는 이전 스냅숏으로 재생 UI 를 되돌리지 않고, 6초가 지나도 서비스가 반응하지 않으면
     명령이 전달되지 않은 것으로 보고 한 번 더 보냅니다. */
  const TTSN_CMD_GRACE = 6000;
  const TTSN_CMD_RETRY_MAX = 2;
  function nativeNarrOk() {
    const n = (typeof window !== 'undefined') ? window.AndroidMediaService : null;
    return !!(n && typeof n.playQueue === 'function');
  }
  function ttsNativeMode() { return !!(TTS.drama && !TTS.bsb && nativeNarrOk()); }
  function ttsNativeState() {
    try {
      const n = window.AndroidMediaService;
      if (!n || typeof n.queueState !== 'function') return null;
      const s = n.queueState();
      return typeof s === 'string' ? JSON.parse(s) : (s || null);
    } catch (e) { return null; }
  }
  /* 지금 장부터 '낭독 MP3 가 이어지는' 장·권 목록 — 같은 책 다음 장들, 이어서 정경 순서상 MP3 낭독이 있는 다음 권
     (시편 150 → 잠언 1, 마태 28 → 마가 16 → 누가 24 → 요한 21). MP3 낭독이 없는 권을 만나면 멈춥니다. */
  function ttsNativeQueue(b, c) {
    const items = [];
    let started = false;
    const list = (typeof BOOKS !== 'undefined' && BOOKS) ? BOOKS : Object.keys(BMAP || {}).map(id => BMAP[id]);
    for (let i = 0; i < list.length; i++) {
      const bk = list[i];
      if (!started) { if (bk.id !== b) continue; started = true; }
      const d = DRAMA_BOOKS[bk.id];
      if (!d) break;
      const from = (bk.id === b) ? Math.max(1, +c || 1) : 1;
      for (let ch = from; ch <= d.max; ch++) {
        const url = dramaAudioUrl(bk.id, ch);
        if (!url) break;
        items.push({ b: bk.id, c: ch, t: `${d.label} ${ch}장 · 빛든말씀`, s: `${d.label} 낭독`, u: url });
      }
    }
    return items;
  }
  /* 네이티브 모드에서 낭독 화면을 준비(재생 전) — 저장된 이어듣기 위치만 잡아 둡니다 */
  function ttsNativePrepare() {
    TTSN.active = false; TTSN.idx = 0; TTSN.pos = 0; TTSN.dur = 0; TTSN.count = 0; TTSN.state = 'idle'; TTSN.items = [];
    TTS.dur = 0;
    const saved = (TTS.b && TTS.c) ? (+dramaPosLoad(TTS.b)[TTS.c] || 0) : 0;
    TTS.pendingSeek = saved > 3 ? saved : 0;
    TTS.pendingRatio = 0;
    TTS.dramaWarnShown = false;
    ttsDramaErrEl(false);
    ttsMediaSessionSync(TTS.playing ? 'playing' : 'paused');
  }
  function ttsNativeStart(b, c, posSec) {
    const n = (typeof window !== 'undefined') ? window.AndroidMediaService : null;
    if (!n || typeof n.playQueue !== 'function') return false;
    const bb = b || TTS.b, cc = c || TTS.c;
    const items = ttsNativeQueue(bb, cc);
    if (!items.length) return false;
    TTSN.active = true; TTSN.items = items; TTSN.idx = 0; TTSN.count = items.length;
    /* 2026-12-26 · smd-v2.7.60 — 첫 탭 즉시 '준비 중' 상태로 두고(소리가 나기 전), 서비스 스냅숏이 "준비 중"으로 따라오게 합니다 */
    TTSN.state = 'preparing'; TTSN.pos = Math.max(0, posSec || 0); TTSN.dur = 0;
    TTSN.startedAt = Date.now(); TTSN.cmdAt = TTSN.startedAt; TTSN.retryN = 0;
    /* 네이티브 큐가 소리를 내므로 예전 포그라운드 브리지 상태는 초기화 */
    smdNativeOn = false; smdNativePaused = false;
    TTS.guard = null;
    const payload = {
      items: items, idx: 0,
      posMs: Math.max(0, Math.round((posSec || 0) * 1000)),
      rate: Math.min(2, Math.max(0.5, TTS.rate || 1)),
      autoNext: TTS.autoNext !== false,
      bgm: true,
      bgmVol: TTS.ducked ? 0.012 : 0.04,
      bgmItems: TTS_BGM.tracks
    };
    try { n.playQueue(JSON.stringify(payload)); } catch (e) { TTSN.active = false; return false; }
    return true;
  }
  function ttsNativePlay() {
    const n = window.AndroidMediaService;
    if (!n) return;
    TTS.guard = null;
    if (TTSN.active && (TTSN.state === 'paused' || TTSN.state === 'playing' || TTSN.state === 'preparing')) {
      TTSN.state = 'preparing';
      TTSN.cmdAt = Date.now(); TTSN.retryN = 0;
      try { n.resumeQueue(); } catch (e) {}
      return;
    }
    const pos = TTS.pendingSeek || 0;
    TTS.pendingSeek = 0; TTS.pendingRatio = 0;
    if (!ttsNativeStart(TTS.b, TTS.c, pos)) ttsDramaFail();
  }
  function ttsNativeUiPlaying(on) {
    if (on) {
      TTS.playing = true;
      TTS.starting = false;
      TTS.pauseExternal = false; TTS.focusPaused = false; TTS._focusStop = false;
      const bar = $('#ttsBar'); if (bar) bar.classList.add('playing');
      const play = $('#ttsPlay'); if (play) { play.textContent = '❚❚'; play.setAttribute('aria-label', '일시정지'); }
      ttsSyncLayout(); ttsSyncNow(); ttsChromeSync();
      ttsTick(true);
    } else {
      TTS.playing = false;
      TTS.starting = false;
      if (TTS.ticker) { clearInterval(TTS.ticker); TTS.ticker = null; }
      try { if (TTS.drama) ttsDramaSavePos(); } catch (e) {}
      const bar = $('#ttsBar'); if (bar) bar.classList.remove('playing');
      const play = $('#ttsPlay'); if (play) { play.textContent = '▶'; play.setAttribute('aria-label', '재생'); }
      ttsUpdateUi(); ttsSyncLayout(); ttsSyncNow();
    }
  }
  /* 네이티브에서 장이 바뀜(자동 다음 장·알림 다음/이전) — 웹의 책·장·본문을 따라 옮깁니다 */
  function ttsNativeAdoptTrack(s) {
    const ob = TTS.b, oc = TTS.c;
    const wasFollowing = ttsReaderMatches(ob, oc);
    TTS.b = s.b; TTS.c = s.c; TTS.idx = 0; TTS.baseSec = 0;
    TTS.curVerse = -1; TTS.verseW = null; TTS.verseTotalW = 0;
    TTS.dur = (s.durMs > 0 ? s.durMs / 1000 : 0);
    TTS.verses = ttsVerseCached(s.b, s.c) || [];
    TTSN.idx = s.idx;
    const bk = BMAP[s.b] || {};
    if (!TTS.verses.length) {
      loadBook(s.b, TTS.bsb ? 'bsb' : 'kr').then(d => {
        if (TTS.b !== s.b || TTS.c !== s.c) return;
        TTS.verses = (d.chapters[(s.c || 1) - 1] || []);
        TTS.verseW = null; TTS.verseTotalW = 0;
        ttsDramaSyncHighlight(true); ttsSyncNow();
      }).catch(() => {});
    }
    if (wasFollowing) go(`#/bible/${s.b}/${s.c}`);
    else { ttsSyncLayout(); ttsSyncNow(); }
    ttsDramaSyncHighlight(true);
    ttsChromeSync();
    toast(`${bk.name || ''} ${s.c}장으로 이어서 듣습니다`);
  }
  /* 네이티브 상태 스냅숏을 읽어 웹 화면 상태를 맞춥니다 (화면이 꺼졌다 켜진 뒤에도 여기서 따라잡음) */
  function ttsNativeReconcile(pre) {
    if (!nativeNarrOk()) return;
    const s = pre || ttsNativeState();
    if (!s) return;
    /* 2026-12-26 · smd-v2.7.60/61 — playQueue/resumeQueue 를 보낸 직후에는 서비스가 그 명령을 처리하기 전의
       이전 스냅숏(active:false·paused)이 잠깐 읽힐 수 있습니다. 소리가 나기 전(pending) 동안은 유예(TTSN_CMD_GRACE)까지
       재생 UI 를 멈춤으로 되돌리지 않습니다. 예전 1.5초 유예는 서비스 기동이 조금만 늦어도 첫 탭이 ▶ 로 되돌아가
       '다시 눌러야 재생'으로 보였습니다. */
    const sinceCmd = Date.now() - (TTSN.cmdAt || 0);
    const pending = !!(TTS.playing && TTSN.active && (TTSN.state === 'preparing' || TTS.starting));
    const waiting = pending && sinceCmd < TTSN_CMD_GRACE;
    const stale = sinceCmd < 1500;
    if (!s.active) {
      if (waiting || (stale && TTSN.active)) return;
      if (TTSN.active) {
        TTSN.active = false;
        TTSN.state = 'stopped';
        TTS.starting = false;
        if (TTS.playing) ttsNativeUiPlaying(false);
      }
      return;
    }
    TTSN.active = true;
    if (s.count) TTSN.count = s.count;
    if (typeof s.durMs === 'number' && s.durMs > 0) { TTSN.dur = s.durMs / 1000; TTS.dur = TTSN.dur; }
    if (typeof s.posMs === 'number' && s.posMs >= 0) TTSN.pos = s.posMs / 1000;
    const st = s.state || TTSN.state;
    if ((waiting || stale) && st !== 'playing' && st !== 'preparing') return;   /* 방금 보낸 재생 명령이 아직 반영되지 않은 늦은 스냅숏 */
    TTSN.state = st;
    if (TTSN.state === 'playing') TTS.starting = false;
    if (s.b && s.c && (TTS.b !== s.b || TTS.c !== s.c)) ttsNativeAdoptTrack(s);
    else if (typeof s.idx === 'number' && s.idx >= 0) TTSN.idx = s.idx;
    if (TTSN.state === 'playing' && !TTS.playing) ttsNativeUiPlaying(true);
    else if (TTSN.state !== 'playing' && TTSN.state !== 'preparing' && TTS.playing) ttsNativeUiPlaying(false);
  }
  /* 명령 뒤 TTSN_CMD_GRACE 가 지나도 서비스가 반응하지 않으면(명령이 전달되지 않았을 수 있음) 자동으로 한 번 더 보냅니다 */
  function ttsNativeRetryIfStuck(s) {
    if (!TTS.playing || !TTSN.active) return;
    const pending = !!(TTSN.state === 'preparing' || TTS.starting);
    if (!pending) return;
    const now = Date.now();
    if ((now - (TTSN.cmdAt || 0)) < TTSN_CMD_GRACE) return;
    const st = (s && s.state) || 'idle';
    if (st === 'playing') return;
    /* 2026-12-26 · smd-v2.7.64 — vc22 markPending 은 playQueue 가 도착하는 즉시 스냅숏을 'preparing' 으로 채웁니다.
       그래서 서비스가 명령을 실제로 처리하지 못해도 스냅숏이 'preparing' 인 채로 멈춰 있을 수 있는데,
       예전 조건(st==='preparing' → return)에 걸려 영영 재시도하지 않았습니다.
       명령 뒤 TTSN_CMD_GRACE 동안 스냅숏 내용이 한 번도 바뀌지 않으면 '서비스 무응답'으로 보고 다시 보냅니다. */
    const frozen = (now - Math.max(TTSN.cmdAt || 0, TTSN.snapAt || 0)) >= TTSN_CMD_GRACE;
    if (st === 'preparing' && !frozen) return;   /* 서비스가 계속 진행 중 → 기다림 */
    const tries = TTSN.retryN || 0;
    /* 스냅숏이 'preparing' 인 채로 멈춰 있으면(vc22 markPending 무응답) 한 번 더(2회) 보냄 */
    const maxTries = (st === 'preparing' && frozen) ? 2 : 1;
    if (tries >= maxTries) return;
    try {
      if (st === 'preparing' && frozen && s && s.active && tries >= 1) {
        /* 두 번째도 그대로 'preparing' 무응답 → 큐를 비우고 처음부터 다시 보냄 */
        TTSN.cmdAt = now; TTSN.retryN = tries + 1;
        window.AndroidMediaService.stopQueue();
        if (TTS.b && TTS.c && ttsNativeStart(TTS.b, TTS.c, TTSN.pos || 0)) { TTSN.retryN = tries + 1; TTSN.cmdAt = Date.now(); }
      } else if (s && s.active) {
        TTSN.cmdAt = now; TTSN.retryN = tries + 1;
        window.AndroidMediaService.resumeQueue();
      } else if (TTS.b && TTS.c) {
        const pos = TTSN.pos || 0;
        if (ttsNativeStart(TTS.b, TTS.c, pos)) { TTSN.retryN = tries + 1; TTSN.cmdAt = Date.now(); }
      }
    } catch (e) {}
  }
  /* ttsTick(260ms) 안에서 호출 — 네이티브 큐 상태를 읽어 위치·트랙을 맞춥니다 */
  function ttsNativePoll() {
    const s = ttsNativeState();
    if (!s) return;
    const key = JSON.stringify(s);
    if (key !== TTSN.snapKey) { TTSN.snapKey = key; TTSN.snapAt = Date.now(); }   /* v2.7.64 — 스냅숏 변화 시각(무응답 감지) */
    ttsNativeRetryIfStuck(s);
    if (!s.active) { ttsNativeReconcile(s); return; }
    if ((typeof s.idx === 'number' && s.idx !== TTSN.idx) || (s.b && (TTS.b !== s.b || TTS.c !== s.c)) || (s.state && s.state !== TTSN.state)) {
      ttsNativeReconcile(s);
      return;
    }
    if (typeof s.posMs === 'number' && s.posMs >= 0) TTSN.pos = s.posMs / 1000;
    if (typeof s.durMs === 'number' && s.durMs > 0) { TTSN.dur = s.durMs / 1000; TTS.dur = TTSN.dur; }
    if (typeof s.idx === 'number' && s.idx >= 0) TTSN.idx = s.idx;
    if (s.count) TTSN.count = s.count;
  }
  /* 네이티브 큐의 마지막 장이 끝났을 때 — 같은 책 다음 장은 큐에 이미 있으므로 '다음 권 1장'만 처리합니다 */
  function ttsNativeQueueEnded() {
    const wasFollowing = ttsReaderMatches(TTS.b, TTS.c);
    TTSN.active = false; TTSN.state = 'ended'; TTSN.pos = 0; TTS.starting = false;
    if (!TTS.playing) return;
    const bk = BMAP[TTS.b];
    const nbook = TTS.autoNext ? ttsNextBookTarget(TTS.b) : null;
    if (nbook) {
      const nbk = BMAP[nbook.b];
      const endMsg = `${bk ? bk.name : ''} ${TTS.c}장까지 다 들었습니다`;
      const nurl = dramaAudioUrl(nbook.b, 1);
      if (nurl) {
        /* 다음 권에도 낭독 MP3 가 있으면(보통은 큐에 이미 포함) 그 권 1장부터 새 큐로 */
        TTS.b = nbook.b; TTS.c = 1; TTS.adopt = null;
        if (ttsNativeStart(nbook.b, 1, 0)) {
          TTS.autostart = false;
          ttsNativeUiPlaying(true);
          if (wasFollowing) go(`#/bible/${nbook.b}/1`); else { ttsSyncLayout(); ttsSyncNow(); }
          toast(`${endMsg} · ${nbk.name} 1장으로 이어서 듣습니다`);
          return;
        }
      }
      /* 다음 권은 장 전체 MP3 보관본이 없는 책 → 본문을 불러온 뒤 절 단위 음성으로 이어 읽기 */
      ttsDramaContinueNextBook(nbook.b, 1, wasFollowing);
      toast(`${endMsg} · ${nbk.name} 1장으로 이어서 듣습니다`);
      return;
    }
    TTS.playing = false;
    TTS.token++;
    if (TTS.ticker) { clearInterval(TTS.ticker); TTS.ticker = null; }
    ttsRetryClear();
    const bar = $('#ttsBar'); if (bar) bar.classList.remove('playing');
    ttsUpdateUi();
    ttsMediaSessionSync('paused');
    ttsMediaSessionClear();   /* 2027-01-01 — 재생 완료 뒤에는 상단 미디어 카드를 내립니다 */
    ttsBgmStop();
    ttsSyncLayout(); ttsSyncNow();
    if (TTS.autoNext) toast(`${bk ? bk.name : ''} ${TTS.c || ''}장까지 — 성경 끝까지 다 들었습니다`);
    else toast('이 장을 다 읽었습니다');
  }
  /* 알림 [다음]/[이전] 등 네이티브에서 장이 바뀌거나 끝났을 때 — 서비스가 window.__smdNativeEvent 로 알려 줍니다 */
  window.__smdNativeEvent = function (raw) {
    let e; try { e = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (err) { return; }
    if (!e || typeof e !== 'object') return;
    /* 2026-12-29 · smd-v2.7.110 — 도서관 오디오북(MP3)이 네이티브 재생 큐를 쓰고 있으면 그 이벤트를 먼저 처리 */
    try { if (typeof libAudioNativeOnEvent === 'function' && libAudioNativeOnEvent(e)) return; } catch (err) {}
    try {
      if (e.type === 'ended') {
        if (e.b && e.c) { dramaPosClear(e.b, e.c); recordRead(e.b, e.c); }
      } else if (e.type === 'sync') {
        ttsNativeReconcile();
      } else if (e.type === 'queueEnded') {
        ttsNativeQueueEnded();
      } else if (e.type === 'error') {
        if (ttsNativeMode() && TTS.playing) {
          TTSN.active = false; TTSN.state = 'error';
          TTS.playing = false;
          if (TTS.ticker) { clearInterval(TTS.ticker); TTS.ticker = null; }
          const bar = $('#ttsBar'); if (bar) bar.classList.remove('playing');
          ttsUpdateUi();
          ttsDramaErrEl(true);
          ttsSyncLayout(); ttsSyncNow();
          toast('오디오를 불러오지 못했습니다 · 연결을 확인해 주세요', 4200);
        }
      }
    } catch (err) {}
  };
  /* 현재 재생 위치(초) · 전체 길이(초) — 네이티브 큐 모드와 웹 <audio> 모드를 함께 다룹니다 */
  function ttsCurTime() {
    if (ttsNativeMode()) return TTSN.pos || 0;
    const a = TTS.audio;
    return (a && isFinite(a.currentTime)) ? a.currentTime : 0;
  }
  function ttsCurDur() {
    if (ttsNativeMode()) return TTSN.dur || TTS.dur || 0;
    const a = TTS.audio;
    return TTS.dur || (a && isFinite(a.duration) ? a.duration : 0);
  }
  /* 네이티브 모드에서 [이전 장]/[다음 장] — 큐 안에서는 서비스가 직접, 큐 밖이면 기존 다음 권/이전 장 로직 */
  function ttsNativeStep(dir) {
    const n = window.AndroidMediaService;
    const bk = BMAP[TTS.b];
    if (!n || !bk) return;
    if (dir > 0) {
      if (TTSN.idx < TTSN.count - 1) { try { n.nextTrack(); } catch (e) {} return; }
      const nb = ttsNextBookTarget(TTS.b);
      if (!nb) { toast(`${bk.name} 마지막 장입니다 · 성경 끝까지 다 들었습니다`); return; }
      const follow = ttsReaderMatches();
      TTSN.active = false;
      try { n.stopQueue(); } catch (e) {}
      ttsDramaContinueNextBook(nb.b, 1, follow);
      return;
    }
    if (TTSN.idx > 0) { try { n.prevTrack(); } catch (e) {} return; }
    if (TTS.c > 1) {
      const nb = TTS.b, nc = TTS.c - 1;
      const follow = ttsReaderMatches();
      TTS.b = nb; TTS.c = nc; TTS.idx = 0; TTS.baseSec = 0; TTS.curVerse = -1; TTS.verseW = null; TTS.verseTotalW = 0;
      TTS.verses = ttsVerseCached(nb, nc) || [];
      if (!ttsNativeStart(nb, nc, 0)) return;
      TTS.autostart = false;
      if (follow) go(`#/bible/${nb}/${nc}`);
      else { ttsSyncLayout(); ttsSyncNow(); }
      toast(`${bk.name} ${nc}장으로 이어서 듣습니다`);
      return;
    }
    try { n.seekQueue(0); } catch (e) {}
    toast(`${bk.name} 1장 처음부터 다시 듣습니다`);
  }
  /* ── 실제 소리 ──
     카카오톡 인앱·모바일 웹뷰에서는 speechSynthesis가 무음인 경우가 많다.
     그래서 <audio>로 진짜 음성(구글 한국어 TTS 오디오)을 먼저 재생하고,
     막히면 안드로이드 TTS → 웹 음성 → 따라읽기 순서로 내려간다. */
  /* 2026-12-24 · smd-v2.7.51 — 재생 <audio> 는 앱 전체에 하나만 두고 body 에 붙여, 화면(장)이 바뀌어도
     절대 새로 만들거나 지우지 않습니다. 한 번 사용자 손으로 재생을 시작하면 그 요소로는
     백그라운드·화면 꺼짐 상태에서도 다음 장을 이어서 재생할 수 있습니다. */
  function ttsAudioEl() {
    let a = document.getElementById('ttsAudio');
    if (!a) {
      a = document.createElement('audio');
      a.id = 'ttsAudio';
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      a.setAttribute('referrerpolicy', 'origin');
      a.style.display = 'none';
      document.body.appendChild(a);
    }
    TTS.audio = a;
    return a;
  }
  /* ── Media Session API (2026-12-24 · smd-v2.7.51) ──
     잠금화면·알림·블루투스·이어폰 버튼으로 성경 낭독을 조작하고,
     Android 가 '지금 재생 중인 미디어'로 인식하여 화면이 꺼져도 이어 듣기 좋게 합니다. */
  function ttsMediaOk() { return (typeof navigator !== 'undefined') && ('mediaSession' in navigator); }
  /* 2027-01-01 — 삼성 상단 미디어 카드가 ✕/정지/재생완료 뒤에도 남지 않도록 세션을 완전히 비웁니다(상태 none·메타 null·핸들러 해제·위치 초기화). */
  function smdMediaResetAll() {
    if (!ttsMediaOk()) return;
    try { navigator.mediaSession.playbackState = 'none'; } catch (e) {}
    try { navigator.mediaSession.metadata = null; } catch (e) {}
    try { navigator.mediaSession.setPositionState(); } catch (e) {}
    ['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack'].forEach(act => {
      try { navigator.mediaSession.setActionHandler(act, null); } catch (e) {}
    });
  }
  function ttsMediaTitle(b, c) {
    const bk = BMAP[b];
    return `${bk ? bk.name : ''} ${c}장 · 빛든말씀`;
  }
  let ttsMediaBound = false;
  function ttsMediaSeekTo(t) {
    if (!TTS.drama) return;
    const a = TTS.audio;
    if (!a) return;
    const total = TTS.dur || (isFinite(a.duration) ? a.duration : 0);
    if (!(total > 0) || !isFinite(t)) return;
    try { a.currentTime = Math.max(0, Math.min(total - 0.2, t)); } catch (e) {}
    ttsMediaPositionState();
    ttsUpdateUi();
  }
  function ttsMediaSeekBy(delta) {
    if (!TTS.drama) return;
    const a = TTS.audio;
    if (!a || !isFinite(a.currentTime)) return;
    ttsMediaSeekTo(a.currentTime + delta);
  }
  function ttsMediaBind() {
    /* 2026-12-27 · smd-v2.7.69 — 도서관 오디오북이 같은 mediaSession 핸들러를 쓰므로, 성경 재생 때 다시 이어 붙입니다 */
    if (!ttsMediaOk()) return;
    ttsMediaBound = true;
    const set = (act, fn) => { try { navigator.mediaSession.setActionHandler(act, fn); } catch (e) {} };
    set('play', () => { if (!TTS.playing && (TTS.drama || TTS.verses.length)) ttsStart(); });
    set('pause', () => { if (TTS.playing) ttsStop(false, true); });
    set('stop', () => { if (TTS.playing) ttsStop(true); smdNativeSync('none'); try { ttsBgmStop(); } catch (e) {} ttsMediaSessionClear(true); });
    set('previoustrack', () => { if (TTS.drama || TTS.verses.length) ttsPrev(); });
    set('nexttrack', () => { if (TTS.drama || TTS.verses.length) ttsNext(); });
    set('seekbackward', e => ttsMediaSeekBy(-((e && e.seekOffset) || 10)));
    set('seekforward', e => ttsMediaSeekBy((e && e.seekOffset) || 10));
    set('seekto', e => { if (e && typeof e.seekTime === 'number') ttsMediaSeekTo(e.seekTime); });
  }
  function ttsMediaPositionState() {
    if (!ttsMediaOk() || !TTS.drama) return;
    try {
      const a = TTS.audio;
      const dur = TTS.dur || (a && isFinite(a.duration) ? a.duration : 0);
      const pos = (a && isFinite(a.currentTime)) ? a.currentTime : 0;
      if (dur > 1) navigator.mediaSession.setPositionState({ duration: dur, position: Math.min(Math.max(0, pos), dur), playbackRate: Math.min(2, Math.max(0.5, TTS.rate || 1)) });
    } catch (e) {}
  }
  /* 2026-12-24 · smd-v2.7.52 — Android 포그라운드 미디어 서비스(window.AndroidMediaService) 연결.
     앱 안에서만 있는 브리지라 그냥 호출하면 브라우저에서는 ReferenceError 가 나므로
     window.AndroidMediaService 를 확인한 뒤에만 부릅니다 (웹에서는 아무 일도 없음). */
  let smdNativeOn = false, smdNativePaused = false;
  function smdNativeSync(state) {
    const n = (typeof window !== 'undefined') ? window.AndroidMediaService : null;
    if (!n) return;
    if (ttsNativeMode()) return;   /* vc21: 네이티브 재생 큐 서비스가 알림·세션·포커스를 직접 관리 */
    /* 2026-12-27 · smd-v2.7.71 — 앱(vc21+, playQueue 있음)에서 절 단위(웹 <audio>) 낭독은 웹 플레이어가 소리를 냅니다.
       여기서 예전처럼 AndroidMediaService.start() 로 같은 앱의 미디어 서비스에 AUDIOFOCUS_GAIN 을 또 요청하면
       Android 가 같은 앱 WebView(Chromium) 오디오에 AUDIOFOCUS_LOSS 를 보내 방금 시작한 소리가 곧바로 멈춥니다
       (상단 카드는 뜨는데 누르면 바로 정지). 네이티브 서비스는 낭독 큐(playQueue) 전용으로만 씁니다. */
    if (nativeNarrOk()) {
      if (state === 'none') { try { if (smdNativeOn) n.stop(); } catch (e) {} }
      smdNativeOn = false; smdNativePaused = false;
      return;
    }
    if (state === 'none') {
      try { if (smdNativeOn) n.stop(); } catch (e) {}
      smdNativeOn = false; smdNativePaused = false; return;
    }
    if (!TTS.b || !TTS.c) return;
    try {
      const title = ttsMediaTitle(TTS.b, TTS.c);
      const bk = BMAP[TTS.b];
      const sub = (bk ? bk.name : '') + (TTS.drama ? (TTS.bsb ? ' 현대영어 낭독' : ' 낭독') : ' 음성 읽기');
      if (state === 'playing') {
        if (!smdNativeOn) { n.start(title, sub); smdNativeOn = true; }
        else if (smdNativePaused) { n.resume(); }
        else { n.update(title, sub); }
        smdNativePaused = false;
      } else if (state === 'paused') {
        if (smdNativeOn && !smdNativePaused) {
          /* 2026-12-25 · [#89969] ② — 포커스 상실 등 기기가 멈춘 경우는 pauseExternal() → Android 가
             '사용자가 직접 멈춘 것'으로 보지 않아, 전화가 끊긴 뒤(GAIN)에만 이어서 재생합니다 */
          if (TTS.pauseExternal && typeof n.pauseExternal === 'function') { try { n.pauseExternal(); } catch (e) {} }
          else { n.pause(); }
          smdNativePaused = true;
        }
        TTS.pauseExternal = false;
      } else if (state === 'none') {
        if (smdNativeOn) { n.stop(); }
        smdNativeOn = false; smdNativePaused = false;
      }
    } catch (e) {}
  }
  /* 알림·잠금화면 버튼을 누르면 Android 서비스가 이 함수를 불러 줍니다 */
  window.__smdMediaAction = function (act) {
    try {
      if (act === 'play') {
        if (TTS.playing) return;
        if (TTS.drama || TTS.verses.length) { ttsStart(); return; }
        /* 2026-12-26 · smd-v2.7.64 — 웹뷰가 새로고침돼 재생 상태가 비어 있을 때 상단 미디어 카드의 ▶ 로 다시 재생 */
        const s = ttsNativeState();
        if (s && s.active && s.b && s.c && BMAP[s.b]) {
          TTS.b = s.b; TTS.c = s.c; TTS.bsb = false;
          TTS.drama = !!dramaAudioUrl(s.b, s.c);
          TTS.verses = ttsVerseCached(s.b, s.c) || [];
          ttsNativeReconcile(s);
          if (!TTS.playing) ttsStart();
          return;
        }
        /* 스냅숏에도 단서가 없으면 마지막으로 보던 성경(창세기 33장 등)을 다시 열어 재생을 준비합니다 */
        if (S.lastRead && S.lastRead.b && BMAP[S.lastRead.b]) { TTS.autostart = true; go('#/bible/' + S.lastRead.b + '/' + (S.lastRead.c || 1)); }
      }
      else if (act === 'focusgain') {
        /* [#89969] ② — 전화 통화 등 일시적 포커스 상실 뒤 GAIN 으로 돌아왔을 때만 Android 가 보냅니다.
           사용자가 직접 멈춘 경우(focusPaused=false)·AUDIOFOCUS_LOSS 뒤에는 재생하지 않습니다 */
        if (!TTS.playing && TTS.focusPaused && (TTS.drama || TTS.verses.length)) ttsStart();
      }
      else if (act === 'pause' || act === 'stop' || act === 'focusloss') {
        if (act === 'focusloss') { TTS.pauseExternal = true; TTS._focusStop = true; TTS.focusPaused = true; }   /* Android 가 보낸 포커스 상실 — 사용자 정지가 아님 */
        else { TTS.focusPaused = false; }   /* 알림창·잠금화면에서 사용자가 직접 멈춤 */
        if (TTS.playing) ttsStop(false, true);
        if (act === 'stop') smdNativeSync('none');
      }
      else if (act === 'duck') ttsDuck(true);
      else if (act === 'unduck') ttsDuck(false);
      else if (act === 'nexttrack') { if (TTS.drama || TTS.verses.length) ttsNext(); }
      else if (act === 'previoustrack') { if (TTS.drama || TTS.verses.length) ttsPrev(); }
    } catch (e) {}
  };
  function ttsMediaSessionSync(state) {
    if (state) smdNativeSync(state);
    if (!TTS.playing && typeof LIB_AUDIO !== 'undefined' && LIB_AUDIO.b) return;   /* 2026-12-27 · smd-v2.7.69 — 도서관 오디오북 세션이 떠 있으면 그 카드를 그대로 둡니다 */
    if (ttsNativeMode()) return;   /* vc21: 잠금화면·알림은 네이티브 MediaSession·MediaStyle 이 담당 (웹 중복 등록 방지) */
    if (!ttsMediaOk()) return;
    try {
      ttsMediaBind();
      if (TTS.b && TTS.c) {
        const bk = BMAP[TTS.b];
        const title = ttsMediaTitle(TTS.b, TTS.c);
        const cur = navigator.mediaSession.metadata;
        if (!cur || cur.title !== title) {
          if (typeof MediaMetadata === 'function') {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: title,
              artist: '빛든말씀',
              album: bk ? bk.name + (TTS.drama ? (TTS.bsb ? ' · 현대영어 낭독' : ' 낭독') : ' · 음성 읽기') : '빛든말씀',
              artwork: [{ src: 'assets/images/icon-512.png', sizes: '512x512', type: 'image/png' }]
            });
          }
        }
      }
      if (state) navigator.mediaSession.playbackState = state;
      ttsMediaPositionState();
    } catch (e) {}
  }
  function ttsMediaSessionClear(force) {
    smdNativeSync('none');
    if (!ttsMediaOk()) return;
    if (!force && typeof LIB_AUDIO !== 'undefined' && LIB_AUDIO.b) return;   /* 2026-12-27 · smd-v2.7.69 — 도서관 오디오북 카드가 떠 있으면 지우지 않습니다 */
    smdMediaResetAll();
  }
  function ttsVoiceUrl(text) {
    return 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ko&q=' + encodeURIComponent(String(text).replace(/\s+/g, ' ').trim());
  }
  /* 구글 TTS는 한 번에 약 180자까지 → 긴 절은 문장 단위로 나눠 이어 읽는다 */
  function ttsChunks(text) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (!s) return [''];
    if (s.length <= 180) return [s];
    const out = [];
    let cur = '';
    s.split(' ').forEach(w => {
      const next = cur ? cur + ' ' + w : w;
      if (next.length > 172 && cur) { out.push(cur); cur = w; }
      else cur = next;
    });
    if (cur) out.push(cur);
    return out;
  }
  function ttsShowWarn() {
    if (TTS.warnShown) return;
    TTS.warnShown = true;
    const host = ttsHost();
    if (!host) return;
    let w = document.getElementById('ttsWarn');
    if (!w) { w = document.createElement('div'); w.id = 'ttsWarn'; w.className = 'tts-warn'; host.appendChild(w); }
    w.innerHTML = '이 브라우저가 음성 재생을 막아 <b>따라읽기</b>로 넘어갑니다. 소리를 들으려면 <b>카카오톡 대신 Chrome</b>에서 빛든말씀을 열어 주세요. (휴대폰 미디어 음량도 확인)';
    w.hidden = false;
    if (!TTS.warned) { TTS.warned = true; toast('소리가 막혀 따라읽기로 넘어갑니다 · Chrome에서 열면 소리가 납니다', 4200); }
  }
  function ttsSpeak() {
    if (TTS.drama) return;
    const text = TTS.verses[TTS.idx];
    if (text == null) return;
    ttsHighlight(TTS.idx);
    ttsChromeSync();
    const token = ++TTS.token;
    const dur = ttsEstimate(text);
    ttsSilence();
    TTS.verseStart = Date.now();
    TTS.chunkList = ttsChunks(text);
    TTS.chunkI = 0;
    TTS.proxyTried = false;
    if (TTS.engine === 'speech') { ttsSpeakNative(String(text), token, dur); return; }
    if (TTS.engine === 'ticker') { ttsWatchdog(dur); return; }
    ttsPlayChunk(token, dur);
  }
  function ttsPlayChunk(token, dur) {
    if (token !== TTS.token || !TTS.playing) return;
    const chunk = TTS.chunkList[TTS.chunkI] || '';
    if (!chunk) { ttsNextVerse(); return; }
    const a = ttsAudioEl();
    /* 구글 TTS 는 다른 사이트 Referer/Origin 이 붙으면 거절하므로 이 경로에서는 둘 다 보내지 않습니다 */
    try { a.referrerPolicy = 'no-referrer'; a.removeAttribute('crossorigin'); } catch (e) {}
    /* 첫 시도는 구글 음성, 실패하면 서비스워커를 거쳐 Referer 없이 한 번 더 */
    const url = TTS.proxyTried ? ('tts?q=' + encodeURIComponent(chunk)) : ttsVoiceUrl(chunk);
    try { a.onended = null; a.onerror = null; if (!a.ended && !a.paused) a.pause(); } catch (e) {}
    a.src = url;
    ttsApplyRate(a);
    a.onended = () => {
      if (token !== TTS.token || !TTS.playing) return;
      if (TTS.chunkI < TTS.chunkList.length - 1) {
        TTS.chunkI++;
        TTS.verseStart = Date.now();
        ttsPlayChunk(token, dur);
      } else {
        ttsNextVerse();
      }
    };
    const fail = (why) => {
      if (token !== TTS.token || !TTS.playing) return;
      if (!TTS.proxyTried) { TTS.proxyTried = true; ttsPlayChunk(token, dur); return; }
      TTS.audioFail = String(why || 'audio');
      TTS.engine = 'speech';
      ttsSpeakNative(TTS.verses[TTS.idx] || '', token, dur);
    };
    a.onerror = () => fail('audio');
    let pr = null;
    try { pr = a.play(); } catch (e) { fail(e); return; }
    if (pr && pr.catch) pr.catch(e => fail(e));
    ttsWatchdog(dur + 2);
  }
  function ttsSpeakNative(text, token, dur) {
    let spoken = false;
    if (window.AndroidTTS && window.AndroidTTS.speak) {
      try { window.AndroidTTS.speak(String(text), TTS.rate); spoken = true; } catch (e) { spoken = false; }
    }
    if (!spoken && window.speechSynthesis) {
      try {
        const u = new SpeechSynthesisUtterance(String(text));
        u.lang = 'ko-KR';
        u.rate = TTS.rate;
        const vs = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        const ko = vs.find(v => /ko/i.test(v.lang));
        if (ko) u.voice = ko;
        let started = false;
        u.onstart = () => { started = true; };
        u.onend = () => { if (token === TTS.token) ttsNextVerse(); };
        u.onerror = () => { if (token === TTS.token) { TTS.engine = 'ticker'; ttsShowWarn(); ttsWatchdog(dur); } };
        window.speechSynthesis.speak(u);
        spoken = true;
        setTimeout(() => {
          if (!started && token === TTS.token && TTS.playing && TTS.engine !== 'ticker') {
            TTS.engine = 'ticker';
            ttsShowWarn();
            ttsWatchdog(dur);
          }
        }, 1800);
      } catch (e) { spoken = false; }
    }
    if (!spoken) { TTS.engine = 'ticker'; ttsShowWarn(); ttsWatchdog(dur); return; }
    ttsWatchdog(dur);
  }
  /* 음성 엔진이 끝을 알려 주지 않는 경우(웹뷰·무음 모드)에도 다음 절로 넘어가게 */
  function ttsWatchdog(dur) {
    if (TTS.watchdog) clearTimeout(TTS.watchdog);
    const token = TTS.token;
    TTS.watchdog = setTimeout(() => { if (token === TTS.token && TTS.playing) ttsNextVerse(); }, dur * 1000 + 2600);
  }
  function ttsNextVerse() {
    if (!TTS.playing || TTS.drama) return;
    if (TTS.watchdog) { clearTimeout(TTS.watchdog); TTS.watchdog = null; }
    TTS.baseSec += ttsEstimate(TTS.verses[TTS.idx] || '');
    if (TTS.idx < TTS.verses.length - 1) { TTS.idx++; ttsSpeak(); ttsUpdateUi(); return; }
    // 마지막 절 → 이 장은 오디오로 다 들었으니 읽은 장으로 기록
    if (TTS.b && TTS.c) recordRead(TTS.b, TTS.c);
    // 마지막 절 → 다음 장
    if (TTS.autoNext) {
      const bk = BMAP[TTS.b];
      const nb = TTS.b, nc = TTS.c + 1;
      if (bk && nc <= bk.chapters) {
        /* 2026-12-24 · 다음 장 본문이 이미 메모리에 있으면(같은 책을 불러 둠) 화면을 기다리지 않고
           같은 <audio> 로 첫 절을 곧바로 시작합니다 — 백그라운드에서도 끊기지 않게. */
        const follow = ttsReaderMatches();
        if (ttsVerseStartNextSync(nb, nc)) {
          if (follow) go(`#/bible/${nb}/${nc}`);
          else { TTS.adopt = null; ttsSyncLayout(); ttsSyncNow(); }
          toast(`${nc}장으로 이어서 읽습니다`);
          return;
        }
        if (!follow) { ttsContinueOffscreen(nb,nc); return; }
        TTS.playing = false; TTS.token++;
        TTS.autostart = true; go(`#/bible/${nb}/${nc}`); toast(`${nc}장으로 이어서 읽습니다`);
        return;
      }
      const follow = ttsReaderMatches();
      const i = BOOKS.findIndex(x => x.id === nb);
      if (!follow && i >= 0 && i < BOOKS.length - 1) { ttsContinueOffscreen(BOOKS[i+1].id,1); return; }
      TTS.playing = false; TTS.token++;
      if (i >= 0 && i < BOOKS.length - 1) { TTS.autostart = true; go(`#/bible/${BOOKS[i + 1].id}/1`); toast(`${BOOKS[i + 1].name} 1장으로 이어서 읽습니다`); }
      else { ttsStop(); toast('성경 마지막 장까지 읽었습니다'); }
      return;
    }
    ttsStop();
    toast('이 장을 다 읽었습니다');
  }
  async function ttsContinueOffscreen(b,c) {
    const token = ++TTS.token;
    const tr = TTS.bsb ? 'bsb' : 'kr';
    try {
      const data = await loadBook(b,tr);
      if (!TTS.playing || TTS.token !== token) return;
      const verses = data.chapters[c-1] || [];
      if (!verses.length) throw new Error('empty chapter');
      TTS.verses = verses;
      const url = TTS.bsb ? bsbAudioUrl(b,c) : dramaAudioUrl(b,c);
      if (url) { ttsDramaStartNext(b,c,url); }
      else { TTS.drama = false; TTS.b = b; TTS.c = c; TTS.idx = 0; TTS.baseSec = 0; ttsSpeak(); ttsMediaSessionSync('playing'); }
      TTS.adopt = null; ttsSyncLayout(); ttsSyncNow();
    } catch (e) { if (TTS.playing && TTS.token === token) { ttsStop(); toast('다음 장을 불러오지 못했습니다. 다시 재생해 주세요.'); } }
  }
  /* 다음 권 1장으로 자동 이동 (2026-12-25 · [#89969] ④) — 장 전체 MP3 낭독이 있으면 같은 <audio> 로,
     없으면 본문을 불러와 절 단위 음성으로 이어 읽습니다. 화면(라우트)은 뒤따라 갑니다. */
  async function ttsDramaContinueNextBook(nb, nc, follow) {
    const token = ++TTS.token;
    const tr = TTS.bsb ? 'bsb' : 'kr';
    try {
      const data = await loadBook(nb, tr);
      if (!TTS.playing || TTS.token !== token) return;
      const verses = data.chapters[nc - 1] || [];
      if (!verses.length) throw new Error('empty chapter');
      TTS.verses = verses;
      const url = TTS.bsb ? bsbAudioUrl(nb, nc) : dramaAudioUrl(nb, nc);
      if (url) {
        TTS.adopt = follow ? { b: nb, c: nc, drama: true } : null;
        ttsDramaStartNext(nb, nc, url);
        TTS.autostart = false;
        if (follow) go(`#/bible/${nb}/${nc}`); else { ttsSyncLayout(); ttsSyncNow(); }
        return;
      }
      /* 다음 권은 장 전체 MP3가 없는 책 → 절 단위 음성으로 이어 읽기 */
      TTS.drama = false; TTS.b = nb; TTS.c = nc; TTS.idx = 0; TTS.baseSec = 0; TTS.verseStart = Date.now();
      TTS.dur = 0; TTS.pendingSeek = 0; TTS.pendingRatio = 0; TTS.curVerse = -1; TTS.verseW = null; TTS.verseTotalW = 0;
      TTS.playing = true; TTS.retryN = 0;
      TTS.adopt = follow ? { b: nb, c: nc, drama: false } : null;
      ttsSpeak();
      ttsMediaSessionSync('playing');
      if (follow) go(`#/bible/${nb}/${nc}`); else { TTS.adopt = null; ttsSyncLayout(); ttsSyncNow(); }
    } catch (e) {
      if (TTS.playing && TTS.token === token) { ttsStop(); toast('다음 권을 불러오지 못했습니다. 다시 재생해 주세요.'); }
    }
  }
  /* 절 단위 음성(구글 TTS) 낭독 — 캐시된 다음 장 본문으로 같은 <audio> 를 끊김 없이 이어 듣기 (2026-12-24 · smd-v2.7.51) */
  function ttsVerseCached(b, c) {
    const tr = TTS.bsb ? 'bsb' : 'kr';
    const key = tr === 'bsb' ? `bsb/${b}` : b;
    const j = bookCache[key];
    const arr = j && j.chapters && j.chapters[c - 1];
    return (arr && arr.length) ? arr : null;
  }
  function ttsVerseStartNextSync(b, c) {
    if (TTS.drama) return false;
    const verses = ttsVerseCached(b, c);
    if (!verses) return false;
    TTS.b = b; TTS.c = c; TTS.verses = verses; TTS.idx = 0; TTS.baseSec = 0; TTS.verseStart = Date.now();
    TTS.curVerse = -1; TTS.verseW = null; TTS.verseTotalW = 0;
    TTS.playing = true; TTS.drama = false;
    TTS.adopt = { b, c, drama: false };
    ttsSpeak();   /* 같은 <audio> 로 첫 절(청크)을 곧바로 재생 — ended 핸들러 안에서 동기 호출 */
    ttsMediaSessionSync('playing');
    return true;
  }
  function ttsPrev() {
    if (TTS.drama) { ttsDramaStep(-1); return; }
    if (!TTS.verses.length) return;
    if (TTS.playing && (Date.now() - TTS.verseStart) > 1800) { ttsSpeak(); return; }
    TTS.idx = Math.max(0, TTS.idx - 1);
    TTS.baseSec = TTS.verses.slice(0, TTS.idx).reduce((a, v) => a + ttsEstimate(v), 0);
    ttsHighlight(TTS.idx);
    if (TTS.playing) ttsSpeak(); else ttsUpdateUi();
  }
  function ttsNext() {
    if (TTS.drama) { ttsDramaStep(1); return; }
    if (!TTS.verses.length) return;
    TTS.baseSec = TTS.verses.slice(0, TTS.idx + 1).reduce((a, v) => a + ttsEstimate(v), 0);
    if (TTS.idx < TTS.verses.length - 1) TTS.idx++;
    ttsHighlight(TTS.idx);
    if (TTS.playing) ttsSpeak(); else ttsUpdateUi();
  }
  function ttsHighlight(i, opts) {
    if (!ttsReaderMatches()) return;
    const rows = $$('.vrow');
    rows.forEach(r => r.classList.remove('tts-cur'));
    const allow = TTS.follow !== false || !!(opts && opts.always);
    if (!allow) return;
    const row = $(`.vrow[data-v="${i + 1}"]`);
    if (!row) return;
    row.classList.add('tts-cur');
    const scroll = !opts || opts.scroll !== false;
    if (!scroll || TTS.follow === false) return;
    try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { row.scrollIntoView(); }
  }
  /* ── 낭독 오디오(장 전체 1개 MP3) 현재 절 추정 — 2026-12-23 smd-v2.7.41 ──
     개역한글 낭독(잠언·시편·창세기·복음서)과 현대영어 BSB 낭독은 장 전체가 한 파일이라 절별 시간 정보가 없습니다.
     절 글자 수로 재생 시간을 비례 배분해 지금 읽는 절을 찾고, 그 행을 또렷이 색칠해 따라갑니다. */
  function ttsDramaVerseIdx(ratio) {
    const vs = TTS.verses || [];
    if (!vs.length) return 0;
    if (!TTS.verseW) {
      let acc = 0;
      TTS.verseW = vs.map(t => {
        const s = String(t || '').replace(/\s+/g, ' ').trim();
        const w = s ? (s.length + 14) : 0;   /* 절 사이 쉼을 글자 14자로 환산 */
        acc += w; return acc;
      });
      TTS.verseTotalW = acc || 1;
    }
    const target = Math.max(0, Math.min(1, ratio || 0)) * TTS.verseTotalW;
    for (let i = 0; i < TTS.verseW.length; i++) if (target < TTS.verseW[i]) return i;
    return vs.length - 1;
  }
  function ttsDramaSyncHighlight(force) {
    if (!TTS.drama) return;
    const total = ttsCurDur();
    if (!total) return;
    const el = ttsCurTime();
    /* 재생을 누르기 전(0초 부터)에는 절을 칠하지 않음 — 그냥 본문을 읽을 때 화면이 흔들리지 않게 */
    if (!TTS.playing && TTS.curVerse < 0 && el < 1.5) return;
    const i = ttsDramaVerseIdx(el / total);
    if (i === TTS.curVerse && !force) return;
    TTS.curVerse = i;
    ttsHighlight(i, { always: true });
    ttsChromeSync();
  }
  /* 지금 읽는(듣는) 곳 — 읽기 화면 맨 위 장 제목에 '▶ 4절' 배지와 색을 입혀 어느 장을 듣는지 또렷이 보이게 */
  function ttsChromeSync() {
    const rt = document.querySelector('.reader-title');
    if (!rt) return;
    const has = !!(ttsReaderMatches() && TTS.b && TTS.c && TTS.verses && TTS.verses.length && document.querySelector('.verses'));
    let em = rt.querySelector('.rt-live');
    /* 재생 중이거나 이어듣기 위치가 잡혔을 때만 배지 표시 — 그냥 본문을 볼 때는 깨끗하게 */
    const active = TTS.playing || (TTS.drama ? TTS.curVerse >= 0 : (TTS.idx > 0 || TTS.baseSec > 0));
    if (!has || !active) { if (em) em.remove(); rt.classList.remove('is-listening'); return; }
    if (!em) {
      em = document.createElement('em');
      em.className = 'rt-live';
      const chev = rt.querySelector('.chev');
      rt.insertBefore(em, chev || null);
    }
    rt.classList.add('is-listening');
    const v = TTS.drama ? (TTS.curVerse >= 0 ? TTS.curVerse + 1 : 0) : (TTS.verses.length ? TTS.idx + 1 : 0);
    em.textContent = (TTS.playing ? '▶ ' : '❚❚ ') + (v ? `${v}절` : '');
  }
  function ttsTick(start) {
    if (TTS.ticker) clearInterval(TTS.ticker);
    const run = () => {
      if (!TTS.playing) return;
      if (TTS.drama) {
        // ended is handled by the media element, not the UI timer (which may be throttled in background).
        if (ttsNativeMode()) ttsNativePoll(); else ttsNarrationObserve();
        if (!TTS.playing) return;
        const total = ttsCurDur();
        const el = ttsCurTime();
        ttsDramaSyncHighlight();   /* 지금 읽는 절 표시 (2026-12-23 v2.7.41) */
        const e1 = $('#ttsElapsed'), r1 = $('#ttsRange'), t1 = $('#ttsTotal');
        if (e1) e1.textContent = fmtTime(el);
        if (t1) t1.textContent = fmtTime(total);
        if (r1 && document.activeElement !== r1) r1.value = String(Math.round(el / Math.max(1, total) * 1000));
        const n1 = $('#ttsNow');
        if (n1) ttsSyncNow();
        const now = Date.now();
        if (now - TTS.lastPosSave > 1500 && total > 0) {
          TTS.lastPosSave = now;
          if (el < total - 2) dramaPosSave(TTS.b, TTS.c, el);
        }
        return;
      }
      const total = ttsDurationAll();
      const el = Math.min(total, ttsElapsed());
      const e1 = $('#ttsElapsed'), r1 = $('#ttsRange'), t1 = $('#ttsTotal');
      if (e1) e1.textContent = fmtTime(el);
      if (t1) t1.textContent = fmtTime(total);
      if (r1 && document.activeElement !== r1) r1.value = String(Math.round(el / Math.max(1, total) * 1000));
      const n1 = $('#ttsNow');
      if (n1) ttsSyncNow();
    };
    run();
    TTS.ticker = setInterval(run, 260);
  }
  function ttsUpdateUi() {
    if (TTS.drama) {
      const total = ttsCurDur();
      const cur = ttsCurTime();
      ttsDramaSyncHighlight();
      const e1 = $('#ttsElapsed'), r1 = $('#ttsRange'), t1 = $('#ttsTotal'), n1 = $('#ttsNow');
      if (e1) e1.textContent = fmtTime(cur);
      if (t1) t1.textContent = fmtTime(total);
      if (r1 && document.activeElement !== r1) r1.value = String(Math.round(cur / Math.max(1, total) * 1000));
      if (n1) ttsSyncNow();
      const play = $('#ttsPlay');
      if (play) { play.textContent = TTS.playing ? '❚❚' : '▶'; play.setAttribute('aria-label', TTS.playing ? '일시정지' : '재생'); }
      ttsChromeSync();
      return;
    }
    const total = ttsDurationAll();
    const e1 = $('#ttsElapsed'), r1 = $('#ttsRange'), t1 = $('#ttsTotal'), n1 = $('#ttsNow');
    if (e1) e1.textContent = fmtTime(Math.min(total, TTS.baseSec));
    if (t1) t1.textContent = fmtTime(total);
    if (r1) r1.value = String(Math.round(Math.min(total, TTS.baseSec) / Math.max(1, total) * 1000));
    if (n1) ttsSyncNow();
    const play = $('#ttsPlay');
    if (play) { play.textContent = TTS.playing ? '❚❚' : '▶'; play.setAttribute('aria-label', TTS.playing ? '일시정지' : '재생'); }
    ttsChromeSync();
  }
  function openTtsSettings() {
    const speeds = [0.8, 1.0, 1.2, 1.5];
    const nativeOk = !!(window.AndroidTTS && window.AndroidTTS.speak);
    const isDrama = !!TTS.drama;
    /* 2026-12-23 · 배속·이어읽기 칩을 누를 때는 이 시트를 새로 쌓지 않고 그 자리에서 갈아 끼웁니다.
       (openSheet 로 새로 쌓으면 history 칸이 하나 더 생겨 X 를 눌렀을 때 이전 배속 화면이 되살아났습니다) */
    const html = `
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>음원 설정</h2>
      <p class="sub">${esc(BMAP[TTS.b] ? BMAP[TTS.b].name : '')} ${TTS.c || ''}장 · ${isDrama ? esc(TTS.bsb ? 'BSB 낭독 오디오' : ((dramaBook(TTS.b) || {}).modeLabel || '드라마바이블 오디오')) : TTS.verses.length + '절'}</p>
      <div class="set-block">
        <b>읽는 빠르기</b>
        <div class="set-row">
          ${speeds.map(s => `<button class="set-chip ${Math.abs(TTS.rate - s) < 0.01 ? 'on' : ''}" type="button" data-act="tts-rate" data-rate="${s}">${s.toFixed(1)}배</button>`).join('')}
        </div>
        <p class="set-note">${TTS.bsb ? '배속은 낭독 목소리에만 적용됩니다.' : '배속은 낭독 목소리에만 적용되고, 배경 연주 4곡은 배속과 상관없이 원래 속도 그대로 흐릅니다.'}</p>
      </div>
      <div class="set-block">
        <b>이어 읽기</b>
        <div class="set-row">
          <button class="set-chip ${TTS.autoNext ? 'on' : ''}" type="button" data-act="tts-auto">${TTS.autoNext ? '✓ ' : ''}다음 장 자동 재생</button>
          ${isDrama ? '' : `<button class="set-chip ${TTS.follow ? 'on' : ''}" type="button" data-act="tts-follow">${TTS.follow ? '✓ ' : ''}읽는 절 따라가기</button>`}
        </div>
      </div>
      <div class="set-block">
        <b>읽어 주는 방식</b>
        <p class="set-note">${isDrama ? (TTS.bsb ? '현대영어 성경(Berean Standard Bible, BSB)은 배리 헤이스(Barry Hays)의 낭독(Public Domain / CC0)으로 들려 드립니다. 듣던 곳까지 기억해 두었다가 이어서 들려 드립니다. 인터넷 연결이 필요합니다.' : TTS.b === 'psa' ? '시편은 차분하고 잔잔한 남성 낭독에 은은한 연주가 어우러진 <b>시편 낭독 오디오</b>로 들려 드립니다. 잠잘 때 듣기 좋도록 느긋하고 낮게 맞추었습니다. 듣던 곳까지 기억해 두었다가 다음에 이어서 들려 드립니다. 인터넷 연결이 필요합니다.' : TTS.b === 'gen' ? '창세기는 차분하고 잔잔한 남성 낭독에 은은한 연주가 어우러진 <b>창세기 낭독 오디오</b>로 들려 드립니다. 잠잘 때 듣기 좋도록 느긋하고 낮게 맞추었습니다. 듣던 곳까지 기억해 두었다가 다음에 이어서 들려 드립니다. 인터넷 연결이 필요합니다.' : TTS.b === 'mat' ? '마태복음은 차분하고 잔잔한 남성 낭독에 은은한 연주가 어우러진 <b>마태복음 낭독 오디오</b>로 들려 드립니다. 잠잘 때 듣기 좋도록 느긋하고 낮게 맞추었습니다. 듣던 곳까지 기억해 두었다가 다음에 이어서 들려 드립니다. 인터넷 연결이 필요합니다.' : TTS.b === 'mrk' ? '마가복음은 차분하고 잔잔한 남성 낭독에 은은한 연주가 어우러진 <b>마가복음 낭독 오디오</b>로 들려 드립니다. 잠잘 때 듣기 좋도록 느긋하고 낮게 맞추었습니다. 듣던 곳까지 기억해 두었다가 다음에 이어서 들려 드립니다. 인터넷 연결이 필요합니다.' : TTS.b === 'luk' ? '누가복음은 차분하고 잔잔한 남성 낭독에 은은한 연주가 어우러진 <b>누가복음 낭독 오디오</b>로 들려 드립니다. 잠잘 때 듣기 좋도록 느긋하고 낮게 맞추었습니다. 듣던 곳까지 기억해 두었다가 다음에 이어서 들려 드립니다. 인터넷 연결이 필요합니다.' : TTS.b === 'jhn' ? '요한복음은 차분하고 잔잔한 남성 낭독에 은은한 연주가 어우러진 <b>요한복음 낭독 오디오</b>로 들려 드립니다. 잠잘 때 듣기 좋도록 느긋하고 낮게 맞추었습니다. 듣던 곳까지 기억해 두었다가 다음에 이어서 들려 드립니다. 인터넷 연결이 필요합니다.' : '잠언은 차분하고 잔잔한 남성 낭독에 은은한 연주가 어우러진 <b>잠언 낭독 오디오</b>로 들려 드립니다. 잠잘 때 듣기 좋도록 느긋하고 낮게 맞추었습니다. 듣던 곳까지 기억해 두었다가 다음에 이어서 들려 드립니다. 인터넷 연결이 필요합니다.') : (nativeOk ? '이 기기의 음성 엔진(안드로이드 TTS)과 한국어 음성 오디오로 읽어 줍니다.' : '한국어 음성 오디오로 읽어 줍니다. 카카오톡 안에서는 소리가 막힐 수 있으니, 그때는 Chrome에서 빛든말씀을 열어 주세요.') + ' 소리가 나지 않으면 아래 <b>소리 확인</b>을 눌러 보세요. 음성은 구글의 한국어 음성을 이용하며, 성경 본문 글자만 전송됩니다.'}</p>
      </div>
      <div class="today-actions">
        <button class="btn btn-primary" type="button" data-act="tts-toggle">${TTS.playing ? '일시정지' : '지금 듣기'}</button>
        ${isDrama ? '' : '<button class="btn" type="button" data-act="tts-test">소리 확인</button>'}
      </div>
      <div class="today-actions">
        <button class="btn btn-block" type="button" data-sheet-close>닫기</button>
      </div>
    `;
    if (sheetStack.length) replaceSheet(html); else openSheet(html);
  }
  function ttsTest() {
    const a = ttsAudioEl();
    const text = '빛든말씀 음성 안내입니다. 말씀을 소리로 들려 드립니다.';
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      toast(ok ? '소리가 잘 나옵니다 👍' : '소리가 막혔습니다 · Chrome에서 열어 주세요', 4200);
      if (!ok) ttsShowWarn();
    };
    try { a.referrerPolicy = 'no-referrer'; a.removeAttribute('crossorigin'); } catch (e) {}   /* 구글 TTS 는 Referer/Origin 이 붙으면 거절 */
    try { a.onended = null; a.onerror = null; a.pause(); } catch (e) {}
    a.src = ttsVoiceUrl(text);
    a.playbackRate = 1;
    a.onplaying = () => setTimeout(() => finish(!a.paused && a.currentTime > 0), 700);
    a.onerror = () => finish(false);
    try { const pr = a.play(); if (pr && pr.catch) pr.catch(() => finish(false)); } catch (e) { finish(false); }
    setTimeout(() => finish(a.currentTime > 0 && !a.paused), 3800);
  }

  /* ── MY · 기본 설정과 나의 통계 ─────────── */
  function myStatHtml() {
    const plan = planProgress();
    const prayers = S.prayers || [];
    const answered = prayers.filter(p => p.answered).length;
    const hl = Object.keys(S.highlight).filter(k => S.highlight[k]).length;
    const notes = Object.keys(S.notes).length;
    const readCount = Object.keys(S.read).length;
    const todayRead = Object.keys(S.read).filter(k => S.read[k] === todayKey()).length;
    const praise = S.praisePlays || 0;
    return `<div class="stat-grid my-stats">
      <div class="stat"><b>${plan.pct}%</b><span>통독 진도</span></div>
      <div class="stat"><b>${plan.done}장</b><span>통독 읽음</span></div>
      <div class="stat"><b>${prayers.length}</b><span>기도 제목</span></div>
      <div class="stat"><b>${answered}</b><span>응답된 기도</span></div>
      <div class="stat"><b>${praise}</b><span>찬양 감상</span></div>
      <div class="stat"><b>${readCount}</b><span>성경 읽은 장</span></div>
      <div class="stat"><b>${S.bookmarks.length}</b><span>북마크</span></div>
      <div class="stat"><b>${hl + notes}</b><span>형광펜·메모</span></div>
    </div>
    <p class="set-note">${storageOK
      ? `오늘 ${todayRead}장 읽었어요 · 성경 장을 열어 읽으면 통독 진도와 읽은 장이 저절로 올라갑니다 (전체 ${plan.total}장 기준).`
      : '⚠ 이 브라우저가 기록 저장을 막고 있어 통계가 남지 않습니다. Chrome에서 빛든말씀을 열어 주세요.'}</p>`;
  }
  function mySheetHtml() {
    const fsName = ['작게', '보통', '크게', '아주 크게'][S.fs - 1] || '보통';
    const vol = Math.round(bgmVolume() * 100);
    const on = bgmWanted();
    const last = S.lastPraise;
    return `<div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>MY · 나의 빛든말씀</h2>
      <p class="sub">기본 설정과 나의 기록을 한곳에서 봅니다</p>

      <div class="set-block">
        <b>글씨 크기 · 지금 ${fsName}</b>
        <div class="set-row">
          ${['작게', '보통', '크게', '아주 크게'].map((n, i) => `<button class="set-chip ${S.fs === i + 1 ? 'on' : ''}" type="button" data-act="my-font" data-n="${i + 1}">${n}</button>`).join('')}
        </div>
        <p class="set-note">기본은 보통입니다. 어르신은 ‘크게·아주 크게’로 보시면 됩니다.</p>
      </div>

      <div class="set-block">
        <b>배경음악</b>
        <div class="set-row">
          <button class="set-chip ${on ? 'on' : ''}" type="button" data-act="bgm-toggle">${on ? '♪ 켜짐' : '♪ 꺼짐'}</button>
        </div>
        <div class="my-vol">
          <span>음량</span>
          <input id="bgmVol" type="range" min="0" max="100" step="1" value="${vol}" aria-label="배경음악 음량">
          <b id="bgmVolVal">${vol}%</b>
        </div>
        <p class="set-note">위쪽 ♪ 버튼을 누르면 음악감상 목록이 열립니다. 빛든강 「잠들기 전 이 기도」와 뮤직티 묵상·수면 연주곡 4곡 중에 골라 들을 수 있고, 성경 음성이나 영상을 틀면 저절로 멈춥니다.</p>
      </div>

      <div class="set-block">
        <b>나의 통계</b>
        ${myStatHtml()}
        <p class="set-note">${last ? `최근 들은 찬양 · ${esc(last.title)} (${relDate(last.date)})` : '찬양 탭에서 빛든강 찬양을 들어 보세요.'}</p>
      </div>

      <div class="set-block">
        <b>바로 가기</b>
        <div class="menu my-menu">
          <button type="button" data-act="go" data-go="#/me" data-close="1"><span class="mi">💗</span>내 묵상 <span class="chev">›</span></button>
          <button type="button" data-act="go" data-go="#/practice" data-close="1"><span class="mi">✍</span>필사·암송 <span class="chev">›</span></button>
          <button type="button" data-act="go" data-go="#/me/backup" data-close="1"><span class="mi">💾</span>기록 백업 <span class="chev">›</span></button>
          <button type="button" data-act="go" data-go="#/me/about" data-close="1"><span class="mi">ℹ</span>앱 정보·본문 출처 <span class="chev">›</span></button>
        </div>
      </div>`;
  }
  function openMy(replace) {
    if (replace && sheetStack.length) replaceSheet(mySheetHtml());
    else openSheet(mySheetHtml());
  }

  /* ── 🏆 성경 읽기 순위 (2026-12-17) ──────────
     등수는 여러 사람의 '읽은 장 수'를 모아 매기므로 공용 저장소(Supabase)에 모읍니다.
     · 보내는 것: 이 기기에서 만든 무작위 ID, 내가 정한 닉네임, 읽은 장 수 — 세 가지뿐
     · 받는 것: 읽은 장이 많은 순서 (1·2·3등 닉네임만 앱에 공개)
     홈(책소개 배너 바로 위)을 열면 나의 순위와 1·2·3등이 바로 보이고, 닉네임 변경은 순위 카드를 눌러 엽니다. */
  const RANK = {
    url: 'https://trzmrnfgyhqzpvvoqkii.supabase.co',
    key: 'sb_publishable_NufLj2sQnZShA0_uh-YX7g_Ea2mw6iM',
    rows: null, at: 0, busy: false, err: '', nickTaken: false
  };
  const RANK_TTL = 60000;          // 1분 안에 다시 열면 서버를 또 부르지 않습니다
  const RANK_TOP = 3;              // 앱에 이름을 공개하는 등수
  const RANK_MIN_PCT = 5;          // 참가자가 이보다 적으면 '상위 N%'는 뜻이 없어 감춥니다
  function rankReady() { return !!(RANK.url && RANK.key); }
  function rankDeviceId() {
    if (!S.did) { S.did = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); saveNow(); }
    return S.did;
  }
  function myNick() { return cleanNick(S.nick) || '익명'; }

  /* ── 별명 정하기 (2026-12-17) ─────────────────
     · 처음 앱을 열었을 때(저장된 별명이 없는 기기) 한 번만 묻고, '나중에 하기'로 건너뛸 수 있습니다.
     · '빛든지기'는 앱을 만든 사람의 이름이라 다른 분은 정할 수 없습니다.
       (순위 저장소 reading_rank에 이미 그 이름이 있으면 '이미 사용 중인 이름입니다'로 막고,
        비어 있으면 먼저 정한 한 기기만 가집니다.) */
  const OWNER_NICK = '빛든지기';
  const RESERVED_NICKS = ['빛든지기', '빛든지기님', '빛든말씀', '빛든강', '운영자', '관리자'];
  const NICK_TAKEN_MSG = '이미 사용 중인 이름입니다. 다른 별명을 적어 주세요.';
  function nickKey(v) { return String(v || '').replace(/[\s\u200b\u00a0]+/g, ''); }
  function isOwnerNick(v) { return nickKey(v) === OWNER_NICK; }
  function isReservedNick(v) { return RESERVED_NICKS.indexOf(nickKey(v)) >= 0; }
  function cleanNick(v) { return String(v || '').replace(/[\u200b\u00a0]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 12); }
  async function rankNickTaken(nick, exceptId) {
    const q = `${RANK.url}/rest/v1/reading_rank?select=id,nick&nick=eq.${encodeURIComponent(nick)}`;
    const res = await fetch(q, { headers: rankHeaders() });
    if (!res.ok) throw new Error('nick check failed');
    const rows = await res.json();
    return (Array.isArray(rows) ? rows : []).some(r => String(r.id || '') !== String(exceptId || ''));
  }
  /* 별명 저장 — 처음 화면과 홈 순위 카드의 [닉네임 바꾸기]가 함께 씁니다. */
  async function saveNick(raw, opts) {
    const o = opts || {};
    const next = cleanNick(raw);
    if (!next) {
      if (o.required) return { ok: false, msg: '별명을 적어 주세요.' };
      S.nick = ''; S.nickSet = true; S.nickOwner = false; saveNow();
      return { ok: true, nick: '익명' };
    }
    if (isReservedNick(next)) {
      if (!isOwnerNick(next)) return { ok: false, msg: NICK_TAKEN_MSG };
      if (!S.nickOwner) {
        /* 새 기기의 첫 화면에서는 '빛든지기'를 받지 않습니다(앱 주인 기기 이름). */
        if (o.fromOnboarding) return { ok: false, msg: NICK_TAKEN_MSG };
        let taken = true;
        try { taken = await rankNickTaken(OWNER_NICK, rankDeviceId()); }
        catch (e) { return { ok: false, msg: '이름을 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.' }; }
        if (taken) return { ok: false, msg: NICK_TAKEN_MSG };
        S.nickOwner = true;
      }
    }
    S.nick = next; S.nickSet = true; saveNow();
    return { ok: true, nick: next };
  }
  /* 순위에 올릴 이름 — 예약어는 아직 주인이 없을 때만 이 기기가 먼저 가집니다. */
  async function rankNickForServer() {
    const n = myNick();
    if (!isReservedNick(n)) return n;
    if (S.nickOwner && isOwnerNick(n)) return OWNER_NICK;
    let taken = null;
    try { taken = await rankNickTaken(n, rankDeviceId()); } catch (e) { taken = null; }
    if (taken === false && isOwnerNick(n)) { S.nickOwner = true; saveNow(); return OWNER_NICK; }
    if (taken === false) return '익명';
    if (taken === true) {
      S.nick = ''; S.nickSet = true; S.nickOwner = false; saveNow();
      RANK.nickTaken = true;
      refreshRankViews();
    }
    return '익명';
  }
  function myReadTotal() { return Object.keys(S.read || {}).length; }
  function rankHeaders() {
    return { apikey: RANK.key, Authorization: 'Bearer ' + RANK.key, 'Content-Type': 'application/json' };
  }
  async function rankSubmit() {
    const nick = await rankNickForServer();
    const res = await fetch(`${RANK.url}/rest/v1/rpc/rank_upsert`, {
      method: 'POST',
      headers: rankHeaders(),
      body: JSON.stringify({ p_id: rankDeviceId(), p_nick: nick, p_chapters: myReadTotal() })
    });
    if (!res.ok) throw new Error('rank submit failed');
    return true;
  }
  async function rankFetchTop() {
    /* 2026-12-21 · 상위 N%를 정확히 내려고 전체 줄을 받습니다(인원 수는 화면에 쓰지 않음) */
    const res = await fetch(`${RANK.url}/rest/v1/reading_rank?select=id,nick,chapters&order=chapters.desc,updated_at.asc&limit=500`, { headers: rankHeaders() });
    if (!res.ok) throw new Error('rank fetch failed');
    const rows = await res.json();
    RANK.rows = Array.isArray(rows) ? rows.map(r => ({ id: String(r.id || ''), nick: String(r.nick || ''), chapters: +r.chapters || 0 })) : [];
    RANK.at = Date.now();
    RANK.err = '';
    return RANK.rows;
  }
  async function rankForgetRow() {
    const res = await fetch(`${RANK.url}/rest/v1/rpc/rank_forget`, {
      method: 'POST',
      headers: rankHeaders(),
      body: JSON.stringify({ p_id: rankDeviceId() })
    });
    if (!res.ok) throw new Error('rank forget failed');
    RANK.rows = null; RANK.at = 0;
    return true;
  }
  function rankEnsure(force) {
    if (!rankReady() || RANK.busy) return;
    if (!force && RANK.rows && Date.now() - RANK.at < RANK_TTL) return;
    RANK.busy = true;
    rankSubmit().then(() => rankFetchTop()).catch(() => { RANK.err = '순위를 불러오지 못했습니다'; }).then(() => {
      RANK.busy = false;
      refreshRankViews();
      if (RANK.nickTaken) {
        RANK.nickTaken = false;
        toast('이미 다른 분이 쓰는 이름이라 순위에 올릴 별명을 다시 정해 주세요', 3200);
      }
    });
  }
  /* 장을 읽거나 읽음 해제하면 잠시 뒤 순위에도 새 읽은 장 수를 올립니다 (통독 퍼센트·신앙 달력과 같은 S.read 기준) */
  let rankSyncTimer = null;
  function rankSyncSoon() {
    if (!rankReady()) return;
    clearTimeout(rankSyncTimer);
    const tick = () => {
      rankSyncTimer = null;
      if (!rankReady()) return;
      if (RANK.busy) { rankSyncTimer = setTimeout(tick, 1200); return; }
      rankEnsure(true);
    };
    rankSyncTimer = setTimeout(tick, 900);
  }
  function refreshRankViews() {
    const box = document.getElementById('homeRankBox');
    if (box) box.outerHTML = rankHomeHtml();
    const det = document.getElementById('rankDetail');
    if (!det) return;
    /* 순위를 불러오는 사이에 닉네임을 고쳐 쓰고 있으면 화면을 갈아 끼우지 않습니다(입력이 지워지지 않게) */
    const inp = det.querySelector('form[data-form="rank-nick"] input[name="nick"]');
    const dirty = !!(inp && (document.activeElement === inp || inp.value.trim() !== cleanNick(S.nick)));
    if (dirty || det.querySelector('.rank-nick-err:not([hidden])')) return;
    replaceSheet(rankSheetHtml());
  }
  function rankMine() {
    const rows = RANK.rows || [];
    const idx = rows.findIndex(r => r.id && r.id === rankDeviceId());
    const mine = myReadTotal();
    const chs = idx >= 0 ? rows[idx].chapters : mine;
    const rank = idx >= 0 ? idx + 1 : 0;
    /* 상위 N% — 참가자가 적으면 뜻이 없어서 감춥니다(전체 인원 수는 화면에 쓰지 않습니다) */
    const pct = rows.length >= RANK_MIN_PCT && rank ? Math.max(1, Math.round(rank / rows.length * 100)) : 0;
    return { rank, chs, pct };
  }
  /* 2026-12-21 · 나의 순위 가로 막대 — 순위가 높을수록(상위 %가 작을수록) 더 차고,
     0장이면 빈 막대에 0%, 참가자가 적어 상위 %를 못 내면 빈 막대에 —% */
  function rankMeter(me, loading) {
    if (loading) return { fill: 0, label: '…', txt: RANK.err ? '순위를 불러오지 못했어요' : '순위를 불러오는 중' };
    if (!me.chs) return { fill: 0, label: '0%', txt: '아직 읽은 장이 없어 0%' };
    if (me.pct) return { fill: Math.max(6, 100 - me.pct), label: '상위 ' + me.pct + '%', txt: '상위 ' + me.pct + '%' };
    return { fill: 0, label: '—%', txt: '참가자가 적어 아직 백분율을 낼 수 없어요' };
  }
  function rankTop3Html() {
    const rows = (RANK.rows || []).slice(0, RANK_TOP);
    return rows.map((r, i) => `<div class="rt3">
      <span class="rt3-m" aria-hidden="true">${rankSealSvg(i + 1, 's')}</span>
      <span class="rt3-n">${esc(r.nick || '익명')}</span>
      <span class="rt3-c">${won(r.chapters)}장</span>
    </div>`).join('');
  }
  /* ── 홈 성경 읽기 순위 (2026-12-21) ──
     순백 미니멀 카드 — 1·2·3등은 왼쪽 상장 딱지(금박·은박·동박 톱니 인장 + 리본), 오른쪽에 닉네임·장 수 */
  const RANK_SEAL_STAR = 'M16.00 2.00 L17.61 3.82 L19.66 2.53 L20.69 4.72 L23.03 4.06 L23.40 6.46 L25.82 6.49 L25.51 8.89 L27.83 9.60 L26.84 11.82 L28.87 13.15 L27.30 15.00 L28.87 16.85 L26.84 18.18 L27.83 20.40 L25.51 21.11 L25.82 23.51 L23.40 23.54 L23.03 25.94 L20.69 25.28 L19.66 27.47 L17.61 26.18 L16.00 28.00 L14.39 26.18 L12.34 27.47 L11.31 25.28 L8.97 25.94 L8.60 23.54 L6.18 23.51 L6.49 21.11 L4.17 20.40 L5.16 18.18 L3.13 16.85 L4.70 15.00 L3.13 13.15 L5.16 11.82 L4.17 9.60 L6.49 8.89 L6.18 6.49 L8.60 6.46 L8.97 4.06 L11.31 4.72 L12.34 2.53 L14.39 3.82Z';
  function rankSealSvg(n, sfx) {
    const k = n === 1 ? 'g' : (n === 2 ? 's' : 'b');
    const id = `bs${k}${n}${sfx || ''}`;
    const foil = {
      g: ['0|#FAF0C4', '0.28|#EBCB66', '0.55|#C6952F', '0.78|#F4DF9A', '1|#A97B22'],
      s: ['0|#FBFDFF', '0.28|#DCE2EB', '0.55|#A6B0BE', '0.78|#EDF1F6', '1|#8F99A8'],
      b: ['0|#FCEDDD', '0.28|#E0AE86', '0.55|#B2764A', '0.78|#EDC9A9', '1|#9C6238']
    }[k].map(s => { const p = s.split('|'); return `<stop offset="${p[0]}" stop-color="${p[1]}"/>`; }).join('');
    return `<svg viewBox="0 0 32 34" aria-hidden="true" focusable="false"><defs>` +
      `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${foil}</linearGradient>` +
      `<linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B3312F"/><stop offset="1" stop-color="#7A1A1D"/></linearGradient>` +
      `<radialGradient id="${id}c" cx=".38" cy=".32" r=".78"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></radialGradient></defs>` +
      `<path d="M13.6 21 7.2 32.6l3.4-1.4 1.8 2.2 2.6-10Z" fill="url(#${id}r)"/>` +
      `<path d="M18.4 21l6.4 11.6-3.4-1.4-1.8 2.2-2.6-10Z" fill="url(#${id}r)"/>` +
      `<path d="${RANK_SEAL_STAR}" fill="url(#${id})" stroke="#000" stroke-opacity=".12" stroke-width=".4"/>` +
      `<circle cx="16" cy="15" r="10.4" fill="url(#${id})"/>` +
      `<circle cx="16" cy="15" r="10.4" fill="url(#${id}c)"/>` +
      `<circle cx="16" cy="15" r="9.6" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.35" stroke-dasharray="1.05 .82"/>` +
      `<circle cx="16" cy="15" r="8" fill="none" stroke="#000" stroke-opacity=".16" stroke-width=".45"/>` +
      `<text x="16" y="18.05" text-anchor="middle" font-size="8" font-weight="900" font-family="'Pretendard','Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif" fill="#fff" style="letter-spacing:-.03em">${n}등</text></svg>`;
  }
  function rankHomeHtml() {
    const rows = RANK.rows;
    const loading = rows === null;
    const me = rankMine();
    const top = (rows || []).slice(0, RANK_TOP);
    const cards = [0, 1, 2].map(i => {
      const r = top[i];
      const cls = `hx-rt r${i + 1}${(!r && loading) ? ' loading' : ''}${(!r && !loading) ? ' empty' : ''}`;
      if (!r) {
        return `<button class="${cls}" type="button" data-act="rank" aria-label="${i + 1}등 · ${loading ? '불러오는 중' : '아직 비어 있어요'}">
          <span class="hx-rt-medal" aria-hidden="true">${rankSealSvg(i + 1, 'h')}</span>
          <span class="hx-rt-txt">
            <span class="hx-rt-nick">${loading ? '…' : '빈 자리'}</span>
            <span class="hx-rt-ch">${loading ? '&nbsp;' : '도전!'}</span>
          </span>
        </button>`;
      }
      const nick = esc(r.nick || '익명');
      return `<button class="${cls}" type="button" data-act="rank" aria-label="${i + 1}등 ${nick} ${won(r.chapters)}장 · 성경 읽기 순위 보기">
        <span class="hx-rt-medal" aria-hidden="true">${rankSealSvg(i + 1, 'h')}</span>
        <span class="hx-rt-txt">
          <span class="hx-rt-nick">${nick}</span>
          <span class="hx-rt-ch">${won(r.chapters)}장</span>
        </span>
      </button>`;
    }).join('');
    const mt = rankMeter(me, loading);
    const rankTxt = me.rank ? me.rank + '위' : (loading ? '…' : '—');
    const aria = loading
      ? '나의 순위 · 순위를 불러오는 중 · 내 순위 안내와 닉네임 바꾸기'
      : `나의 순위 · ${me.rank ? me.rank + '위' : '순위 없음'} · ${myNick()} · ${won(me.chs)}장 · ${mt.txt} · 내 순위 안내와 닉네임 바꾸기`;
    return `<section class="hx-rank" id="homeRankBox" aria-label="성경 읽기 순위">
      <div class="hx-rank-cap"><b>🏆 성경 읽기 순위</b><span>${(RANK.err && loading) ? '불러오지 못했어요' : '읽은 장 수 누적'}</span></div>
      <div class="hx-rank-grid">
        <button class="hx-rm" type="button" data-act="rank" aria-label="${esc(aria)}">
          <span class="hx-rm-k">나의 순위</span>
          <span class="hx-rm-rank">${rankTxt}</span>
          <span class="hx-rm-nick">${esc(myNick())}</span>
          <span class="hx-rm-meter" aria-hidden="true">
            <span class="hx-rm-track"><i style="width:${mt.fill}%"></i></span>
            <b class="hx-rm-pct">${mt.label}</b>
          </span>
          <span class="hx-rm-ch">${loading ? (RANK.err ? '불러오기 실패' : '불러오는 중…') : won(me.chs) + '장'}</span>
        </button>
        <div class="hx-rt-row">${cards}</div>
      </div>
    </section>`;
  }
  function rankBlockHtml() {
    const me = rankMine();
    const others = (RANK.rows || []).filter(r => r.id !== rankDeviceId());
    const mineCard = `<button class="rank-mine${others.length ? '' : ' wide'}" type="button" data-act="rank" aria-label="내 순위 · 닉네임 바꾸기">
        <span class="rm-rank">${me.rank ? me.rank + '위' : '—'}</span>
        <span class="rm-nick">${esc(myNick())}</span>
        <span class="rm-ch">${won(me.chs)}장</span>
        ${me.pct ? `<span class="rm-pct">상위 ${me.pct}%</span>` : ''}
      </button>`;
    return `<div class="set-block" id="myRankBox">
      <b>🏆 성경 읽기 순위</b>
      ${others.length
        ? `<div class="rank-wrap">${mineCard}<div class="rank-top3">${rankTop3Html()}</div></div>`
        : `<div class="rank-wrap one">${mineCard}</div>`}
      <p class="set-note">${RANK.rows === null
        ? '순위를 불러오는 중…'
        : (others.length
          ? '성경을 많이 읽은 순서입니다. 1·2·3등 닉네임은 앱에 공개되고, 내 등수는 이 기기에서 읽은 장 수로 매겨집니다.'
          : '성경을 많이 읽은 순서입니다. 다른 분이 함께하면 1·2·3등이 여기에 함께 보여요.')} <button class="linklike" type="button" data-act="rank">닉네임 바꾸기</button></p>
      ${cleanNick(S.nick) ? '' : `<p class="rank-ask">순위에 오를 별명이 아직 없어 <b>익명</b>으로 보입니다. <button class="linklike" type="button" data-act="rank">별명 정하기</button></p>`}
    </div>`;
  }
  function rankSheetHtml() {
    const me = rankMine();
    const loading = RANK.rows === null;
    const mt = rankMeter(me, loading);
    const rows = (RANK.rows || []);
    const cap = loading
      ? (RANK.err ? '' : '순위를 불러오는 중…')
      : (!me.chs ? '아직 읽은 장이 없어요 · 성경을 읽으면 막대가 채워져요'
        : (me.pct ? '막대가 길수록 순위가 높아요' : '참가자가 5명 이상 모이면 상위 %가 보여요'));
    return `<div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <div id="rankDetail">
        <h2>🏆 성경 읽기 순위</h2>
        <p class="sub">성경을 많이 읽은 순서 · 읽은 장 수 누적</p>
        <div class="rank-me">
          <span class="rm-rank">${me.rank ? me.rank + '위' : (loading ? '…' : '—')}</span>
          <span class="rm-t">
            <b>${esc(myNick())} · ${won(me.chs)}장</b>
            <span class="rm-meter" aria-hidden="true"><span class="rm-track"><i style="width:${mt.fill}%"></i></span><em class="rm-pct">${mt.label}</em></span>
            <span class="rm-cap">${cap}</span>
          </span>
        </div>
        <div class="rank-top3" style="margin-top:8px">
          ${rows.length ? rankTop3Html() : `<div class="rt3 empty">${RANK.rows ? '아직 1·2·3등이 없어요' : '순위를 불러오는 중…'}</div>`}
        </div>
        <div class="set-block">
          <b>내 닉네임</b>
          <form data-form="rank-nick" class="rank-nick-form">
            <input name="nick" type="text" maxlength="12" value="${esc(cleanNick(S.nick))}" placeholder="예: 하늘바라기" aria-label="순위에 보일 내 닉네임">
            <button class="btn btn-primary btn-sm" type="submit">저장</button>
          </form>
          <p class="rank-nick-err set-note" hidden></p>
          <p class="set-note">1·2·3등은 이 닉네임으로 앱 안에 공개됩니다. 실명·전화번호·아이 이름은 쓰지 마세요.<br>'빛든지기'는 앱을 만든 사람의 이름이라 다른 분은 쓸 수 없습니다.</p>
        </div>
        <div class="today-actions">
          <button class="btn" type="button" data-act="rank-forget">순위에서 내 기록 지우기</button>
        </div>
        <p class="set-note">${RANK.err ? esc(RANK.err) + ' · 잠시 뒤 다시 열어 주세요.' : '순위에는 기기에서 만든 무작위 ID·닉네임·읽은 장 수만 저장됩니다(이름·전화번호 없음).'}</p>
      </div>`;
  }
  function openRank(replace) {
    const html = rankSheetHtml();
    if (replace && sheetStack.length) replaceSheet(html); else openSheet(html);
    rankEnsure(true);
  }

  /* ── 첫 실행 · 별명 등록 창 ───────────────
     저장된 별명이 없는 기기에서 앱을 처음 열었을 때 한 번만 뜨고, [나중에 하기]로 건너뛰 수 있습니다. */
  function welcomeBox() { return document.getElementById('welcome'); }
  function openWelcome() {
    const box = welcomeBox();
    if (!box) return;
    box.hidden = false;
    document.body.style.overflow = 'hidden';
    const inp = document.getElementById('welcomeNick');
    if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeWelcome() {
    const box = welcomeBox();
    if (!box) return;
    box.hidden = true;
    document.body.style.overflow = '';
    try { sessionStorage.setItem('smd.welcome.done', '1'); } catch (e) {}
  }
  function welcomeError(msg) {
    const p = document.getElementById('welcomeErr');
    if (!p) return;
    p.textContent = msg || '';
    p.hidden = !msg;
  }

  /* ── 배경음악 · ♪ 음악감상 (빛든강 찬양 + 뮤직티 묵상·수면 연주곡 4곡, 기본 음량 0.22) ──
     2026-12-22 대표님 승인 — 뮤직티(전상숙 제작) 발매곡 4곡을 기존 「잠들기 전 이 기도」와 함께 목록에 추가.
     새 4곡은 모두 -18 LUFS 정규화 · 44.1kHz 스테레오 96kbps MP3.
     2026-12-09 · 앱에 들어와도 음악은 켜지 않는다.
     위쪽 ♪ [음악감상] 버튼을 눌렀을 때만 재생·정지합니다(예전에는 앱을 열면 자동 재생). */
  const BGM_TRACKS = [
    { f: AUDIO_CDN + 'assets/audio/bgm-bitdeungang.mp3', t: '잠들기 전 이 기도', a: '빛든강 찬양' },
    { f: AUDIO_CDN + 'assets/audio/bgm-moonlit-chapel-bells.mp3', t: 'Moonlit Chapel Bells', a: '뮤직티 · 묵상·수면' },
    { f: AUDIO_CDN + 'assets/audio/bgm-quiet-stable-lullaby.mp3', t: 'Quiet Stable Lullaby', a: '뮤직티 · 묵상·수면' },
    { f: AUDIO_CDN + 'assets/audio/bgm-midnight-snowfall-waltz.mp3', t: 'Midnight Snowfall Waltz', a: '뮤직티 · 묵상·수면' },
    { f: AUDIO_CDN + 'assets/audio/bgm-silver-lanterns.mp3', t: 'Silver Lanterns', a: '뮤직티 · 묵상·수면' }
  ];
  const BGM = {
    el: null, mutedBy: {}, want: false,
    idx: (typeof S.bgmIdx === 'number' && S.bgmIdx >= 0 && S.bgmIdx < BGM_TRACKS.length) ? (S.bgmIdx | 0) : 0
  };
  function bgmWanted() { return BGM.want === true; }
  function bgmVolume() { return Math.max(0, Math.min(1, typeof S.bgmVol === 'number' ? S.bgmVol : 0.22)); }
  function bgmBlocked() { return Object.keys(BGM.mutedBy).length > 0; }
  function bgmTrack() { return BGM_TRACKS[BGM.idx] || BGM_TRACKS[0]; }
  function bgmSyncBtn() {
    const b = document.getElementById('bgmBtn');
    const on = bgmWanted();
    if (b) {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? ('음악감상 · ' + bgmTrack().t) : '음악감상 열기';
    }
    document.querySelectorAll('[data-bgm-row]').forEach(r => {
      const cur = Number(r.dataset.bgmRow) === BGM.idx;
      r.classList.toggle('cur', cur);
      r.classList.toggle('on', cur && on);
      r.setAttribute('aria-pressed', cur && on ? 'true' : 'false');
    });
    const tg = document.getElementById('bgmSheetToggle');
    if (tg) tg.textContent = on ? '❚❚ 일시정지' : '▶ 재생';
  }
  function bgmEl() {
    if (BGM.el) return BGM.el;
    const a = document.createElement('audio');
    a.id = 'bgmAudio';
    a.loop = false;
    a.preload = 'none';
    a.setAttribute('playsinline', '');
    a.referrerPolicy = 'origin';   /* R2 Worker 프록시에 Referer(origin) 전송 */
    a.crossOrigin = 'anonymous';   /* Origin 헤더로 Worker 허용 출처 규칙 통과 */
    a.src = bgmTrack().f;
    a.volume = bgmVolume();
    a.addEventListener('play', bgmSyncBtn);
    a.addEventListener('pause', bgmSyncBtn);
    a.addEventListener('error', () => {
      /* 혹시 이 브라우저가 CORS 미디어를 막으면 한 번은 crossorigin 없이 재시도 */
      if (a.crossOrigin && !a.dataset.corsFallback) {
        a.dataset.corsFallback = '1'; try { a.removeAttribute('crossorigin'); } catch (e) {}
        a.src = bgmTrack().f;
        if (bgmWanted() && !bgmBlocked()) { try { const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
        bgmSyncBtn();
      }
    });
    /* 곡이 끝나면 다음 곡으로 이어 듣기 — 이미 ♪ 버튼으로 재생을 시작한 뒤에만 일어납니다 */
    a.addEventListener('ended', () => { if (bgmWanted() && !bgmBlocked()) bgmLoad(BGM.idx + 1, true); else bgmSyncBtn(); });
    document.body.appendChild(a);
    BGM.el = a;
    return a;
  }
  function bgmLoad(i, autoplay) {
    BGM.idx = ((i % BGM_TRACKS.length) + BGM_TRACKS.length) % BGM_TRACKS.length;
    S.bgmIdx = BGM.idx; save();
    const a = bgmEl();
    a.src = bgmTrack().f;
    try { a.load(); } catch (e) {}
    if (autoplay) bgmPlay();
    bgmSyncBtn();
  }
  function bgmPlay() {
    if (!bgmWanted() || bgmBlocked()) { bgmSyncBtn(); return; }
    const a = bgmEl();
    if (!a.src || a.src.indexOf(bgmTrack().f) < 0) { a.src = bgmTrack().f; try { a.load(); } catch (e) {} }
    a.volume = bgmVolume();
    const pr = a.play();
    if (pr && pr.catch) pr.catch(() => bgmSyncBtn());
    bgmSyncBtn();
  }
  function bgmPause(who) { BGM.mutedBy[who || 'user'] = true; if (BGM.el) BGM.el.pause(); bgmSyncBtn(); }
  function bgmResume(who) { delete BGM.mutedBy[who || 'user']; if (!bgmBlocked()) bgmPlay(); bgmSyncBtn(); }
  function bgmSetEnabled(on) {
    BGM.want = !!on;
    S.bgm = !!on; save();
    if (on) { if (TTS.playing) { ttsStop(false, true); BGM.want = true; S.bgm = true; save(); } bgmPlay(); }
    else if (BGM.el) BGM.el.pause();
    bgmSyncBtn();
  }
  /* ♪ 음악감상 목록에서 곡을 고를 때 — 누른 순간에만 재생됩니다 */
  function bgmPick(i) {
    if (TTS.playing) ttsStop(false, true);
    const idx = Math.max(0, Math.min(BGM_TRACKS.length - 1, i | 0));
    BGM.want = true; S.bgm = true; save();
    if (idx !== BGM.idx) bgmLoad(idx);
    bgmPlay();
    return bgmTrack();
  }
  function bgmNext() {
    if (TTS.playing) ttsStop(false, true);
    BGM.want = true; S.bgm = true; save();
    bgmLoad(BGM.idx + 1);
    bgmPlay();
    return bgmTrack();
  }
  function musicSheetHtml() {
    const vol = Math.round(bgmVolume() * 100);
    const on = bgmWanted();
    return `<div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>♪ 음악감상</h2>
      <p class="sub">빛든강 찬양 1곡 + 뮤직티 묵상·수면 연주곡 4곡 — 마음이 잔잔해지는 곡 모음</p>
      <div class="bgm-list">
        ${BGM_TRACKS.map((t, i) => `<button class="bgm-row${i === BGM.idx ? ' cur' : ''}${i === BGM.idx && on ? ' on' : ''}" type="button" data-act="bgm-pick" data-i="${i}" data-bgm-row="${i}" aria-pressed="${i === BGM.idx && on ? 'true' : 'false'}">
          <span class="bgm-no">${i + 1}</span>
          <span class="bgm-t"><b>${esc(t.t)}</b><small>${esc(t.a)}</small></span>
          <span class="bgm-eq" aria-hidden="true"><i></i><i></i><i></i></span>
        </button>`).join('')}
      </div>
      <div class="bgm-ctrl">
        <button class="btn btn-ghost" type="button" data-act="bgm-next">다음 곡 ⏭</button>
        <button class="btn btn-primary" type="button" data-act="bgm-sheet-toggle" id="bgmSheetToggle">${on ? '❚❚ 일시정지' : '▶ 재생'}</button>
      </div>
      <div class="my-vol">
        <span>음량</span>
        <input id="bgmVol" type="range" min="0" max="100" step="1" value="${vol}" aria-label="배경음악 음량">
        <b id="bgmVolVal">${vol}%</b>
      </div>
      <p class="set-note">♪ 버튼을 눌렀을 때만 재생됩니다. 곡 이름을 누르면 그 곡으로 바뀌고, 곡이 끝나면 다음 곡으로 이어집니다. 성경 음성이나 영상을 틀면 잠시 멈춥니다.</p>`;
  }
  function openMusicSheet(play) {
    if (play) { if (TTS.playing) ttsStop(false, true); BGM.want = true; S.bgm = true; save(); bgmPlay(); }
    const html = musicSheetHtml();
    if (sheetStack.length) replaceSheet(html); else openSheet(html);
    bgmSyncBtn();
  }
  document.addEventListener('input', e => {
    if (!e.target || e.target.id !== 'bgmVol') return;
    const v = Math.max(0, Math.min(100, +e.target.value || 0));
    S.bgmVol = v / 100; save();
    if (BGM.el) BGM.el.volume = bgmVolume();
    const lab = $('#bgmVolVal'); if (lab) lab.textContent = v + '%';
    if (v > 0 && bgmWanted() && !bgmBlocked() && BGM.el && BGM.el.paused) bgmPlay();
  });
  document.addEventListener('visibilitychange', () => {
    if (!BGM.el) return;
    if (document.hidden) BGM.el.pause();
    else if (bgmWanted() && !bgmBlocked()) bgmPlay();
  });
  /* 앱으로 돌아왔을 때 플레이어 표시(절 강조·진행바)를 지금 재생 위치에 맞춰 새로 그립니다 — 소리는 건드리지 않습니다 */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    /* 2026-12-26 · smd-v2.7.64 — 화면이 꺼졌거나 다른 화면에 있는 동안 상단 미디어 카드에서 누른 ▶/⏸ 결과를
       앱으로 돌아오는 이 순간 네이티브 스냅숏에서 먼저 읽어 화면(플레이바)을 맞춥니다. */
    if (nativeNarrOk()) { try { ttsNativeReconcile(); } catch (e) {} }
    if (!TTS.playing || !TTS.drama) return;
    ttsUpdateUi();
    ttsTick(true);
  });

  /* ── 액션 ─────────────────────────────── */
  function handleAction(act, el, ev) {
    const d = el.dataset;
    switch (act) {
      /* 2026-12-21 대표님 지시 — 뒤로가기(`<`·폰 백버튼)는 항상 '왔던 길'(직전 화면)로 복귀.
         앱 안에 돌아갈 기록이 있으면 history.back(), 바로 열었을 때만 부모 화면으로. */
      case 'back': {
        if (history.length > 1) { history.back(); break; }
        const h = location.hash || '';
        go(h.indexOf('#/me/') === 0 ? '#/me' : '#/home');
        break;
      }
      case 'quiz-quit': {
        /* 퀴즈 그만두기 — 퀴즈 상태를 지우고 직전 화면(왔던 길)으로. 바로 열었으면 퀴즈 첫 화면으로. */
        quizState = null;
        if (history.length > 1) history.back(); else go('#/quiz');
        break;
      }
      case 'go': {
        /* 2026-12-29 · smd-v2.7.108 — 읽기 화면에서 차례·목차로 장을 고르면 그 책 오디오도 같은 장으로 맞춥니다 */
        if (d.audiojump != null) {
          const rr = parseRoute();
          const bb = rr.p[1] ? libById(rr.p[1]) : null;
          const aa = LIB_AUDIO;
          if (bb && aa.b && aa.b.id === bb.id && (aa.file || aa.segs.length)) {
            const k = Math.max(0, Math.min(bb.pages.length - 1, +d.audiojump || 0));
            if (libAudioChapter() !== k) libAudioJumpToPage(k, false);
          }
        }
        if (d.close) {
          if (sheetStack.length) { pendingGo = d.go; closeSheet(); }
          else go(d.go);
        } else go(d.go);
        break;
      }
      case 'my': openMy(); break;
      case 'welcome-skip': {
        S.nickSet = true; saveNow(); closeWelcome();
        toast('나중에 홈 성경 읽기 순위에서 별명을 정할 수 있어요', 3200);
        break;
      }
      case 'rank': openRank(); break;
      case 'rank-forget': {
        if (confirm('순위에서 내 기록(닉네임·읽은 장 수)을 지웁니다. 이 기기의 읽은 기록은 그대로 남습니다. 계속할까요?')) {
          rankForgetRow().then(() => { toast('순위에서 내 기록을 지웠습니다'); openRank(true); }).catch(() => toast('지우지 못했습니다 · 잠시 뒤 다시 해 주세요'));
        }
        break;
      }
      case 'my-font': setFont(+d.n); openMy(true); break;
      case 'bgm-toggle': bgmSetEnabled(!bgmWanted()); if (sheetStack.length) openMy(true); break;
      case 'bgm-open': openMusicSheet(true); break;
      case 'bgm-pick': {
        const t = bgmPick(+d.i || 0);
        toast('♪ ' + t.t + ' · ' + (BGM.idx + 1) + '/' + BGM_TRACKS.length);
        break;
      }
      case 'bgm-next': {
        const t = bgmNext();
        toast('♪ ' + t.t + ' · ' + (BGM.idx + 1) + '/' + BGM_TRACKS.length);
        break;
      }
      case 'bgm-sheet-toggle': bgmSetEnabled(!bgmWanted()); break;
      case 'senior': setFont(S.fs === 4 ? 2 : 4); break;
      case 'font-up': setFont(S.fs + 1); break;
      case 'font-down': setFont(S.fs - 1); break;
      case 'today-next': S.todayOffset = (S.todayOffset || 0) + 1; save(); render(); break;
      case 'hero-next': S.heroOffset = (S.heroOffset || 0) + 1; save(); render(); break;
      case 'hero-prev': S.heroOffset = (S.heroOffset || 0) - 1; save(); render(); break;
      case 'heroes-all': go('#/mission/heroes'); break;
      case 'mood': openMoodSheet(d.key); break;
      case 'trans': S.trans = d.mode; save(); render(); break;
      case 'pick-book': openBookPicker(); break;
      case 'pick-chapter': openChapterPicker(); break;
      case 'verse': openVerseSheet(d.b, d.c, +d.v); break;
      case 'set-hl': {
        const k = `${d.b}.${d.c}.${d.v}`;
        if (d.color) S.highlight[k] = d.color; else delete S.highlight[k];
        save(); closeSheet(); render(); toast(d.color ? `${HL_LABEL[d.color]} 형광펜 표시` : '형광펜 지움');
        break;
      }
      case 'toggle-bm': {
        const i = S.bookmarks.findIndex(x => x.b === d.b && x.c === +d.c && x.v === +d.v);
        if (i >= 0) { S.bookmarks.splice(i, 1); toast('북마크 해제'); }
        else {
          loadBook(d.b).then(data => {
            const t = (data.chapters[+d.c - 1] || [])[+d.v - 1] || '';
            S.bookmarks.push({ b: d.b, c: +d.c, v: +d.v, text: t, ts: Date.now() });
            save(); closeSheet(); render(); toast('북마크에 저장했습니다');
          });
          return;
        }
        save(); closeSheet(); render(); break;
      }
      case 'toggle-bm-ch': {
        const { b, c } = S.lastRead;
        const existing = S.bookmarks.findIndex(x => x.b === b && x.c === +c && x.v === 0);
        if (existing >= 0) { S.bookmarks.splice(existing, 1); toast('장 북마크 해제'); }
        else { S.bookmarks.push({ b, c: +c, v: 0, text: `${BMAP[b].name} ${c}장`, ts: Date.now() }); toast('이 장을 북마크했습니다'); }
        save(); break;
      }
      case 'note-edit': openNoteEditor(d.b, d.c, +d.v); break;
      case 'note-del': {
        delete S.notes[`${d.b}.${d.c}.${d.v}`];
        save(); closeSheet(); render(); toast('메모를 삭제했습니다'); break;
      }
      case 'copy-verse': {
        loadBook(d.b).then(data => {
          const t = (data.chapters[+d.c - 1] || [])[+d.v - 1] || '';
          copyText(`${t} (${refLabel(d.b, d.c, d.v)} 개역한글)`).then(ok => toast(ok ? '말씀을 복사했습니다' : '복사가 되지 않았습니다'));
        });
        break;
      }
      case 'jump-verse': {
        S.trans = 'kr'; save(); go(`#/bible/${d.b}/${d.c}`);
        setTimeout(() => {
          const row = $(`.vrow[data-v="${d.v}"]`);
          if (row) { row.scrollIntoView({ block: 'center' }); row.style.background = '#F9EEDC'; setTimeout(() => row.style.background = '', 1600); }
        }, 420);
        break;
      }
      case 'plan-order': {
        if (d.order !== 'ot-first' && d.order !== 'nt-first') break;
        S.plan.order = d.order; S.plan.topFilter = d.order === 'nt-first' ? 'new' : 'old'; saveNow(); render();
        break;
      }
      /* 2026-12-29 · smd-v2.7.105 — 통독표 화면: 구약|신약 전환 · 뒤로 · 공유 */
      case 'chart-tab': {
        if (d.tab !== 'ot' && d.tab !== 'nt') break;
        if (chartTab === d.tab) break;
        chartTab = d.tab;
        pagePlanChart();
        break;
      }
      case 'chart-back': {
        if (history.length > 1) { history.back(); break; }
        go('#/plan');
        break;
      }
      case 'chart-share': openChartShare(); break;
      case 'plan-type': S.plan.type = d.type; S.plan.start = todayKey(); save(); render(); toast('통독 계획을 바꾸었습니다'); break;
      case 'plan-start': S.plan.start = todayKey(); save(); render(); toast('오늘부터 다시 시작합니다'); break;
      case 'read-toggle': {
        const on = !isRead(d.b, +d.c);
        markRead(d.b, +d.c, on);
        el.classList.toggle('done', on);
        if (on) toast(`${BMAP[d.b].name} ${d.c}장 완료`);
        else toast('완료를 해제했습니다');
        break;
      }
      case 'read-mark': {
        /* 성경 화면의 '읽음 완료' 표시 — 자동 기록과 같은 곳(S.read)에 적립니다 */
        const bb = d.b, cc = +d.c;
        if (isRead(bb, cc)) { markRead(bb, cc, false); paintReadPill(bb, cc); toast('읽음 표시를 해제했습니다'); }
        else { markRead(bb, cc, true); paintReadPill(bb, cc); toast(`${BMAP[bb] ? BMAP[bb].name : ''} ${cc}장 읽음 완료 · 성경 ${Object.keys(S.read).length}장`, 2400); }
        break;
      }
      case 'tts-toggle': { if (sheetStack.length) { closeSheet(); setTimeout(ttsToggle, 60); } else ttsToggle(); break; }
      case 'tts-prev': ttsPrev(); break;
      case 'tts-next': ttsNext(); break;
      case 'tts-settings': openTtsSettings(); break;
      case 'tts-close': { try { if (TTS.playing) ttsStop(true); unmountTts(); } catch (e) { try { console.error('tts-close', e && e.message || e); } catch (e2) {} } ttsMediaSessionClear(true); break; }
      case 'tts-test': ttsTest(); break;
      case 'tts-rate': { TTS.rate = +d.rate; S.ttsRate = TTS.rate; save(); if (TTS.drama) ttsDramaSetRate(); else { ttsUpdateUi(); if (TTS.playing) ttsSpeak(); } openTtsSettings(); toast(d.rate + '배속'); break; }
      case 'tts-auto': TTS.autoNext = !TTS.autoNext; S.ttsAuto = TTS.autoNext; save(); if (ttsNativeMode() && TTSN.active) { try { window.AndroidMediaService.setQueueAutoNext(TTS.autoNext); } catch (e) {} } openTtsSettings(); break;
      case 'tts-follow': TTS.follow = !TTS.follow; S.ttsFollow = TTS.follow; save(); openTtsSettings(); if (TTS.follow) ttsHighlight(TTS.idx); break;
      case 'cal-prev': { const c = calMonth(); c.m -= 1; if (c.m < 0) { c.m = 11; c.y -= 1; } render(); break; }
      case 'cal-next': { const c = calMonth(); c.m += 1; if (c.m > 11) { c.m = 0; c.y += 1; } render(); break; }
      case 'cal-today': { const t = new Date(); calYM = { y: t.getFullYear(), m: t.getMonth() }; render(); toast('이번 달로 왔습니다'); break; }
      case 'cal-share': openCalShare(); break;
      case 'cal-day': openDaySheet(d.date); break;
      case 'prayer-add-day': openPrayerEditSheet(null, d.date); break;
      case 'prayer-edit': openPrayerEditSheet(d.id); break;
      case 'prayer-from-mission': openPrayerEditSheet(null); setTimeout(() => {
        const f = document.querySelector('#sheet form[data-form="prayer"] input[name="title"]');
        if (f) { f.value = d.title || ''; }
      }, 40); break;
      case 'praise-play': {
        /* 찬양 탭에서 찬양을 골라 들을 때도 '찬양 감상'에 잡히게 (유튜브로 이동은 그대로) */
        S.praisePlays = (S.praisePlays || 0) + 1;
        S.lastPraise = { title: d.title || '찬양', id: d.id, date: todayKey() };
        saveNow();
        break;
      }
      case 'video-open': {
        S.praisePlays = (S.praisePlays || 0) + 1;
        S.lastPraise = { title: d.title || '찬양 영상', id: d.id, date: todayKey() };
        save();
        bgmPause('video');
        openVideoSheet(d.id, d.title);
        break;
      }
      case 'videos-all': openVideosAll(); break;
      case 'widget-help': openWidgetHelp(); break;
      case 'prayer-new': {
        const title = d.title || '';
        const body = d.body || '';
        openPrayerSheet(title, body);
        break;
      }
      case 'prayer-answer': {
        const p = S.prayers.find(x => String(x.id) === String(d.id));
        if (!p) break;
        if (p.answered) { p.answered = false; delete p.answeredAt; }
        else { p.answered = true; p.answeredAt = todayKey(); }
        save();
        if (sheetStack.length) closeSheet();
        render(); toast(p.answered ? '응답을 기록했습니다 🙏' : '기도 중으로 되돌렸습니다');
        break;
      }
      case 'prayer-del': {
        S.prayers = S.prayers.filter(x => String(x.id) !== String(d.id));
        save();
        if (sheetStack.length) closeSheet();
        render(); toast('기도 제목을 삭제했습니다'); break;
      }
      case 'gratitude-del': {
        S.gratitude = S.gratitude.filter(x => String(x.id) !== String(d.id));
        save(); render(); toast('삭제했습니다'); break;
      }
      case 'praise-tag': praiseTag = d.tag; pagePraise(); break;
      case 'open-post': openPost(d.id); break;
      case 'post-new': openPostEditor(d.board); break;
      case 'vote': {
        const v = S.votes[d.id] || (S.votes[d.id] = {});
        v[d.kind] = !v[d.kind];
        save(); openPost(d.id, true); toast(v[d.kind] ? (d.kind === 'prayer' ? '함께 기도합니다 🙏' : '아멘!') : '취소했습니다');
        break;
      }
      case 'post-del': {
        if (!confirm('이 글을 삭제할까요? 되돌릴 수 없습니다.')) break;
        S.posts = S.posts.filter(x => String(x.id) !== String(d.id));
        delete S.comments[d.id]; delete S.votes[d.id];
        save(); closeSheet(); render(); toast('글을 삭제했습니다');
        break;
      }
      case 'share-post': {
        const p = communityPosts().find(x => String(x.id) === String(d.id));
        if (p) shareText(`${p.title}\n\n${p.body}\n\n— 빛든말씀 은혜나눔\n${APP_URL}#/share/${p.board}`, {
          title: p.title,
          link: `${APP_URL}#/share/${p.board}`,
          okMsg: '은혜나눔 내용이 복사되었어요! 붙여넣기로 공유해 보세요.'
        });
        break;
      }
      case 'share-copy-again': {
        const ta = $('#sheet .share-copy-box');
        const txt = ta ? ta.value : '';
        if (ta) { try { ta.focus(); ta.select(); } catch (e) {} }
        copyText(txt).then(ok => toast(ok ? '복사되었어요! 붙여넣기로 공유해 보세요.' : '복사가 되지 않았어요 · 내용을 길게 눌러 직접 복사해 주세요.', 2800));
        break;
      }
      case 'share-export': {
        const mine = S.posts;
        if (!mine.length) { toast('내가 쓴 글이 없습니다'); break; }
        const text = mine.map(p => `[${boardOf(p.board).label}] ${p.title}\n${p.date}\n${p.body}\n`).join('\n---\n');
        download(`빛든말씀-은혜나눔-${todayKey()}.txt`, text, 'text/plain');
        toast('내 글을 파일로 내보냈습니다');
        break;
      }
      case 'quiz-start': {
        const items = shuffle(QUIZ.slice()).slice(0, 10);
        quizState = { items, idx: 0, score: 0, picked: [], done: false };
        pageQuiz(); break;
      }
      case 'quiz-answer': {
        if (quizState.picked[quizState.idx] != null) break;
        const i = +d.i;
        quizState.picked[quizState.idx] = i;
        if (i === quizState.items[quizState.idx].a) quizState.score++;
        pageQuiz(); break;
      }
      case 'quiz-next': {
        if (quizState.idx + 1 < quizState.items.length) quizState.idx++;
        else {
          quizState.done = true;
          if (quizState.score > (S.quizBest || 0)) { S.quizBest = quizState.score; save(); }
        }
        pageQuiz(); break;
      }
      case 'lib-font': {
        libFont = Math.min(23, Math.max(11, libFont + (+d.d || 0)));
        try { localStorage.setItem('smd.lib.font', String(libFont)); } catch (e) {}
        render();
        break;
      }
      case 'lib-page': {
        /* 2026-12-29 · smd-v2.7.108 — 읽기 화면에서 쪽(장)을 직접 넘기면 그 책 오디오도 같은 장으로 맞춥니다 */
        const np = +d.p || 1;
        const rr = parseRoute();
        const bb = (rr.p[2] === 'read' && rr.p[1]) ? libById(rr.p[1]) : null;
        const aa = LIB_AUDIO;
        if (bb && aa.b && aa.b.id === bb.id && (aa.file || aa.segs.length)) {
          const k = Math.max(0, Math.min(bb.pages.length - 1, np - 1));
          if (libAudioChapter() !== k) libAudioJumpToPage(k, false);
        }
        libSetPage(np);
        break;
      }
      case 'lib-book-share': libOpenBookShare(d.id, Number(d.p), d.kids === '1'); break;
      case 'lib-toc': { const rr = parseRoute(); if (rr.p[1]) openLibTocSheet(rr.p[1]); break; }
      case 'lib-audio': {
        const rr = parseRoute();
        const b = rr.p[1] ? libById(rr.p[1]) : null;
        if (!b) { toast('책을 연 뒤에 눌러 주세요', 2200); break; }
        let p0 = 0;
        if (rr.p[2] === 'read') { const pg = parseInt(rr.q.get('p'), 10); if (pg >= 1) p0 = Math.min(b.pages.length - 1, pg - 1); }
        else if (LIB_AUDIO.b && LIB_AUDIO.b.id === b.id && (LIB_AUDIO.file || LIB_AUDIO.segs.length)) {
          /* 같은 책을 듣던 중이면 이어 듣는 장을 화면에 띄웁니다(기본 1장) */
          const ci = libAudioChapter(); if (ci >= 0) p0 = ci;
        }
        /* 2026-12-27 · smd-v2.7.69 — 1탭이면 곧바로 삽화(읽기) 페이지로 들어가 그 자리에서 바로 읽어 줍니다(도서관 전 권 공통).
           화면 전환(go→render)과 play() 를 같은 탭 안에서 동기로 마쳐야 자동재생 차단에 걸리지 않습니다. */
        /* 2026-12-29 · smd-v2.7.108 — MP3 오디오북(b.audio)도 같은 읽기 화면으로 즉시 들어가 재생합니다 */
        if (rr.p[2] !== 'read') go(`#/library/${b.id}/read?p=${p0 + 1}`);
        libAudioStart(b, p0);
        break;
      }
      case 'lib-read-audio': {
        /* 2026-12-29 · smd-v2.7.108 — 읽기 화면(지금 보고 있는 장)에서 오디오북을 켜고 끕니다 */
        const s = libReadState(); if (!s) break;
        const b = s.b, idx = s.idx, a = LIB_AUDIO;
        if (libAudioSameBook(b)) {
          if (libAudioChapter() === idx) libAudioToggle();
          else libAudioJumpToPage(idx, true);
        } else {
          libAudioStart(b, idx);
        }
        break;
      }
      case 'la-toggle': libAudioToggle(); break;
      case 'la-page': libAudioPage(+d.d || 1); break;
      case 'la-stop': libAudioStop(); break;
      case 'card-bg': cardState.bg = +d.i; renderCardPage(); break;
      case 'card-random': {
        const list = TODAY || [];
        if (!list.length) break;
        const it = list[Math.floor(Math.random() * list.length)];
        cardState = { b: it.book, c: it.chapter, v: it.range, bg: cardState.bg };
        ensureStatic().then(() => loadCardVerses(it.book, it.chapter, it.range)).then(() => renderCardPage());
        break;
      }
      case 'card-save': saveCard(); break;
      case 'card': {
        // 홈·본문의 '카드 공유' → 말씀카드 화면으로(구절 정보를 그대로 넘긴다)
        const qs = new URLSearchParams();
        if (d.b) qs.set('b', d.b);
        if (d.c) qs.set('c', d.c);
        if (d.v) qs.set('v', d.v);
        const target = '#/card' + (qs.toString() ? '?' + qs.toString() : '');
        // 시트(모달) 안에서 누른 경우: 시트를 먼저 닫고 이동해야 말씀카드 화면이 보인다
        if (d.close && sheetStack.length) { pendingGo = target; closeSheet(); }
        else go(target);
        break;
      }
      case 'card-share': shareCard(); break;
      case 'card-share-sns': shareCardToSns(); break;
      case 'card-copy-text': {
        copyText(cardClipboardText()).then(ok => {
          if (!ok) { toast('복사하지 못했어요 · 아래 문자 앱이나 [이미지 파일 저장]을 이용해 주세요.', 2800); return; }
          if (sheetStack.length) closeSheet();
          toast('말씀 문구와 링크가 복사되었어요! 카카오톡·SNS에 붙여넣어 보내세요.', 2800);
        });
        break;
      }
      case 'card-copy-image': {
        const cv = $('#cardCanvas');
        let dataUrl = '';
        try { dataUrl = cv ? cv.toDataURL('image/png') : ''; } catch (e) { dataUrl = ''; }
        copyImageToClipboard(dataUrl).then(ok => {
          if (!ok) { toast('이 브라우저에서는 이미지 복사가 막혀 있어요 · [이미지 파일 저장]을 눌러 주세요.', 2800); return; }
          if (sheetStack.length) closeSheet();
          toast('말씀카드 이미지를 복사했어요! 카카오톡·SNS에 붙여넣어 보내 보세요.', 2800);
        });
        break;
      }
      case 'card-download': {
        const cv = $('#cardCanvas');
        downloadCard(cv ? cv.toDataURL('image/png') : '', d.name);
        break;
      }
      case 'card-copy': {
        copyText(cardShareText()).then(ok => toast(ok ? '말씀을 복사했습니다' : '복사가 되지 않았습니다'));
        break;
      }
      case 'backup-download': {
        download(`빛든말씀-백업-${todayKey()}.json`, JSON.stringify(S, null, 1));
        toast('백업 파일을 저장했습니다'); break;
      }
      case 'backup-text': {
        copyText(JSON.stringify(S)).then(ok => toast(ok ? '기록을 복사했습니다' : '복사가 되지 않았습니다'));
        break;
      }
      case 'reset-all': {
        if (confirm('북마크·형광펜·메모·기도·감사·은혜나눔·퀴즈 기록을 모두 지웁니다. 계속할까요?')) {
          rankForgetRow().catch(() => {});   /* 순위에 올린 내 기록도 함께 지웁니다 */
          const keep = { fs: S.fs, nick: S.nick, nickSet: true, nickOwner: S.nickOwner };
          S = Object.assign({}, DEFAULTS, { plan: { type: 'year', start: todayKey() }, lastRead: { b: 'psa', c: 23 } }, keep);
          localStorage.removeItem(LS_KEY); save();
          go('#/me'); toast('모든 기록을 지웠습니다');
        }
        break;
      }
      case 'sheet-close': closeSheet(); break;
      default: break;
    }
  }

  function setFont(n) {
    S.fs = Math.max(1, Math.min(4, n));
    document.documentElement.dataset.fs = S.fs;
    save(); toast(`글씨 ${['작게', '보통', '크게', '아주 크게'][S.fs - 1]}`);
    if (location.hash.startsWith('#/me')) render();
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  /* 공유 — OS 공유 시트(navigator.share)가 되면 바로 띄우고, 안 되면(미지원·WebView·데스크톱·실패)
     클립보드로 복사한 뒤 “복사되었어요” 안내를 띄웁니다. 사용자가 공유 시트를 닫은 경우(AbortError)는 실패가 아닙니다. */
  function shareText(text, opts = {}) {
    const title = opts.title || '빛든말씀';
    const okMsg = opts.okMsg || '내용이 복사되었어요! 붙여넣기로 공유해 보세요.';
    /* 2026-12-24 · 은혜나눔 글 공유도 말씀카드와 같은 공용 공유 시트(BDShare)로 — 카톡 피드 카드([빛든말씀 열기] 버튼) */
    if (window.BDShare) {
      const link = opts.link || APP_URL;
      window.BDShare.open({
        title: '공유하기',
        sub: title,
        accent: '#8C5B12',
        link: link,
        card: {
          title: title,
          description: text.replace(/\s+/g, ' ').slice(0, 120),
          link: link,
          buttonTitle: opts.buttonTitle || '빛든말씀 열기',
          imageUrl: `${APP_URL}assets/images/og-share.png?v=20261222`
        },
        photoLabel: '문구·링크 보내기',
        photoSub: '휴대폰 공유창(카톡·문자·SNS)으로 보내요',
        photoTitle: title,
        photoText: text,
        toast: toast
      });
      return;
    }
    const fallback = () => copyText(text).then(ok => {
      if (ok) toast(okMsg, 2800);
      else openShareCopySheet(text, okMsg);   // 클립보드까지 막힌 WebView의 마지막 안내
    });
    if (window.SMDNative && typeof window.SMDNative.shareText === 'function') {
      try { if (window.SMDNative.shareText(text)) return; } catch (e) { /* 아래로 */ }
    }
    if (navigator.share) {
      try {
        const r = navigator.share({ title, text });
        if (r && r.catch) r.catch(err => {
          if (err && err.name === 'AbortError') return;
          fallback();
        });
        return;
      } catch (e) { /* 아래 복사로 */ }
    }
    fallback();
  }

  /* 클립보드 복사가 막힌 기기에서만: 내용이 선택된 상자를 띄워 직접 복사할 수 있게 안내 */
  function openShareCopySheet(text, msg) {
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>공유할 내용</h2>
      <p class="sub">${esc('이 기기에서는 자동 복사가 막혀 있어요. 아래 내용을 길게 눌러 복사해 주세요.')}</p>
      <textarea class="share-copy-box" readonly rows="6">${esc(text)}</textarea>
      <button class="btn btn-primary btn-block" type="button" data-act="share-copy-again">복사 다시 시도</button>`);
  }

  /* 말씀카드 이미지 저장 — 카드 화면 [이미지로 저장]과 공유하기 바텀시트 [이미지 파일 저장]이 같이 쓴다 */
  function saveCard() {
    const cv = $('#cardCanvas');
    if (!cv) return;
    let dataUrl = '';
    try { dataUrl = cv.toDataURL('image/png'); } catch (e) { dataUrl = ''; }
    const name = `빛든말씀-${todayKey()}.png`;
    if (window.SMDNative && typeof window.SMDNative.saveImage === 'function') {
      try {
        const ok = window.SMDNative.saveImage(dataUrl.split(',')[1] || '', name);
        toast(ok ? '카드를 사진첩에 저장했습니다' : '저장하지 못했습니다');
        return;
      } catch (e) { /* 아래 브라우저 저장으로 */ }
    }
    downloadCard(dataUrl, name);
  }

  /* 2026-12-24 · 말씀카드 [공유하기] — 3대 앱 공용 공유 시트(BDShare, assets/js/share.js)
     · 카카오톡으로 보내기: 말씀카드 사진 + 문구 + [말씀카드 만들기] 버튼이 있는 카톡 피드 카드
       → 버튼을 누르면 이 말씀카드 화면이 앱으로 바로 열린다.
     · 사진으로 보내기: OS 공유창(안드로이드 앱은 SMDNative.shareImage)
     · 링크 복사 · 이미지 저장 · 이미지 클립보드 복사 · 문자 앱으로 보내기 */
  function shareCard() { openCardShareSheet(); }

  function openCardShareSheet() {
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    const smsHref = 'sms:' + (isIOS ? '&' : '?') + 'body=' + encodeURIComponent(cardClipboardText());
    const verseText = (cardVerses || []).map(v => v.t).join(' ');
    const imgName = `빛든말씀-${todayKey()}.png`;
    window.BDShare.open({
      title: '말씀카드 공유하기',
      sub: `${cardRefLabel()} · 개역한글 — 보내는 방법을 골라 주세요`,
      accent: '#8C5B12',
      link: cardShareLink(),
      card: {
        title: `빛든말씀 말씀카드 · ${cardRefLabel()}`,
        description: verseText.slice(0, 120),
        link: cardShareLink(),
        buttonTitle: '말씀카드 만들기',
        imageUrl: `${APP_URL}assets/images/og-share.png?v=20261222`
      },
      getFile: () => Promise.resolve(currentCardFile()),
      saveName: imgName,
      onSave: (file) => {
        if (!(window.SMDNative && typeof window.SMDNative.saveImage === 'function')) return false;
        try {
          const fr = new FileReader();
          fr.onload = () => {
            try {
              const ok = window.SMDNative.saveImage(String(fr.result || '').split(',')[1] || '', imgName);
              toast(ok ? '카드를 사진첩에 저장했습니다' : '저장하지 못했습니다');
            } catch (e) { toast('저장하지 못했습니다'); }
          };
          fr.readAsDataURL(file);
          return true;
        } catch (e) { return false; }
      },
      onPhoto: () => {
        if (window.SMDNative && typeof window.SMDNative.shareImage === 'function') {
          try {
            const cv = $('#cardCanvas');
            const dataUrl = cv ? cv.toDataURL('image/png') : '';
            /* 2026-12-27 · 사진과 함께 가는 문구에도 앱 주소(카드 링크)를 넣는다 */
            if (dataUrl && window.SMDNative.shareImage(dataUrl.split(',')[1] || '', cardClipboardText())) return true;
          } catch (e) { /* 아래 브라우저 공유로 */ }
        }
        return false;
      },
      photoTitle: `빛든말씀 말씀카드 · ${cardRefLabel()}`,
      photoText: cardClipboardText(),
      extras: [
        { emoji: '📋', label: '이미지 클립보드 복사', sub: '카톡 대화창에 사진으로 붙여넣어 보내세요', onClick: () => {
          const cv = $('#cardCanvas');
          let dataUrl = '';
          try { dataUrl = cv ? cv.toDataURL('image/png') : ''; } catch (e) { dataUrl = ''; }
          copyImageToClipboard(dataUrl).then(ok => toast(ok ? '말씀카드 이미지를 복사했어요! 카카오톡·SNS에 붙여넣어 보내 보세요.' : '이 브라우저에서는 이미지 복사가 막혀 있어요 · [이미지 저장]을 눌러 주세요.', 2800));
        } },
        { emoji: '📱', label: '문자 앱으로 보내기', sub: '문자 내용을 미리 채워 드려요', onClick: () => { location.href = smsHref; } }
      ],
      toast: toast
    });
  }

  /* 시트 [카카오톡 / 문자 / SNS 공유] — 문구+링크를 복사하고 안내를 띄운다 (시트는 열어 둔다) */
  function shareCardToSns() {
    copyText(cardClipboardText()).then(ok => {
      if (ok) toast('말씀과 링크를 복사했어요! 카카오톡·문자·SNS에 붙여넣어 보내 보세요.', 3000);
      else toast('자동 복사가 막혀 있어요 · 아래 문자 앱이나 [이미지 파일 저장]을 이용해 주세요.', 3000);
    });
  }

  function cardShareLink() {
    if (!cardState) return APP_URL;
    return `${APP_URL}#/card?b=${encodeURIComponent(cardState.b)}&c=${encodeURIComponent(cardState.c)}&v=${encodeURIComponent(cardState.v)}`;
  }

  function copyImageToClipboard(dataUrl) {
    return new Promise(resolve => {
      try {
        if (!dataUrl || !navigator.clipboard || !window.ClipboardItem || !window.isSecureContext) return resolve(false);
        const bin = atob(dataUrl.split(',')[1] || '');
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const blob = new Blob([arr], { type: 'image/png' });
        navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(() => resolve(true)).catch(() => resolve(false));
      } catch (e) { resolve(false); }
    });
  }

  function cardRefLabel() {
    if (!cardState) return '';
    const bk = BMAP[cardState.b];
    return `${bk ? bk.name : cardState.b} ${cardState.c}:${cardState.v}`;
  }

  function cardShareText() {
    if (!cardState) return '빛든말씀 말씀카드';
    return `${cardRefLabel()} 개역한글 · 빛든말씀`;
  }

  /* 클립보드에 담는 글: 말씀 본문 + 출처 + 카드 링크 */
  function cardClipboardText() {
    if (!cardState) return '빛든말씀 말씀카드';
    const verses = (cardVerses || []).map(v => v.t).join(' ');
    const link = `${APP_URL}#/card?b=${encodeURIComponent(cardState.b)}&c=${encodeURIComponent(cardState.c)}&v=${encodeURIComponent(cardState.v)}`;
    return `${cardRefLabel()} (개역한글)\n${verses}\n\n— 빛든말씀 말씀카드\n${link}`;
  }

  function dataUrlToFile(dataUrl, name) {
    const bin = atob((dataUrl.split(',')[1] || ''));
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new File([arr], name, { type: 'image/png' });
  }

  function downloadCard(dataUrl, name) {
    if (!dataUrl) { toast('이미지를 만들지 못했습니다'); return; }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = name || `빛든말씀-말씀카드-${todayKey()}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    toast('카드를 저장했습니다 (사진첩에서 확인)');
  }

  function openPrayerSheet(title, body) {
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>기도 제목 담기</h2>
      <p class="sub">이 기기에 저장되고, 통독·기도에서 응답을 기록할 수 있습니다.</p>
      <form data-form="prayer" data-close="1">
        <div class="field"><label>제목</label><input name="title" maxlength="80" required value="${esc(title)}"></div>
        <div class="field"><label>내용</label><textarea name="body">${esc(body)}</textarea></div>
        <div class="pray-row">
          <div class="field"><label>날짜</label><input name="date" type="date" value="${todayKey()}"></div>
          <div class="field"><label>분류</label><select name="cat"><option>가족</option><option>건강</option><option>일·사역</option><option>감사</option><option>기타</option></select></div>
        </div>
        <button class="btn btn-primary btn-block" type="submit">저장</button>
      </form>
    `);
  }

  function openHeroesAll() {
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>믿음의 선배들</h2>
      <p class="sub">${HEROES.length}명 · 매일 한 사람씩 만나요</p>
      <img class="sns-banner" src="assets/images/family/senior-reading.jpg" alt="온 가족이 함께 말씀을 읽는 모습">
      <div class="book-list">
        ${HEROES.map((h, i) => `
          <div style="padding:11px 2px;border-bottom:1px solid #F6EBD9">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <b style="font-size:.9rem">${esc(h.name)}</b>
              <span class="tag" style="height:19px;font-size:.63rem">${esc(h.era)}</span>
            </div>
            <div style="font-family:var(--serif);font-size:.87rem;color:#5A3E16;line-height:1.7;margin-top:4px">“${esc(h.quote)}”</div>
            <div style="font-size:.72rem;color:var(--ink-3);margin-top:3px">${esc(h.source)}</div>
          </div>`).join('')}
      </div>
    `);
  }

  /* ── 폼 ───────────────────────────────── */
  function handleForm(kind, form) {
    const fd = new FormData(form);
    if(kind === 'fullsearch'){ runSearch(String(fd.get('q')||'').trim()); return; }
    if (kind === 'hanoon') {
      const raw = String(fd.get('hymn') || '').trim();
      const num = /^\d+$/.test(raw) ? parseInt(raw, 10) : 0;
      const errEl = form.querySelector('.hanoon-err');
      const inp = form.querySelector('input[name="hymn"]');
      if (!/^\d+$/.test(raw) || num < 1 || num > 645) {
        if (errEl) { errEl.hidden = false; errEl.textContent = '1~645 사이의 번호를 입력해 주세요.'; }
        if (inp) { inp.focus(); inp.select(); }
        return;
      }
      if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
      const url = `https://hymn.hanoon.app/ko/hymn/new/${num}/`;
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      document.body.appendChild(a); a.click(); a.remove();
      toast(`하눈찬송 ${num}번을 새 창에서 엽니다`, 2400);
      return;
    }
    if (kind === 'welcome-nick') {
      const inp = form.querySelector('input[name="nick"]');
      const btn = form.querySelector('button[type="submit"]');
      welcomeError('');
      if (btn) btn.disabled = true;
      saveNick(inp ? inp.value : '', { required: true, fromOnboarding: true }).then(r => {
        if (btn) btn.disabled = false;
        if (!r.ok) { welcomeError(r.msg); if (inp) { inp.focus(); inp.select(); } return; }
        closeWelcome();
        toast(`‘${r.nick}’님, 반갑습니다 · 홈 순위에서 언제든 바꿀 수 있어요`, 3200);
        rankEnsure(true);
      }).catch(() => {
        if (btn) btn.disabled = false;
        welcomeError('별명을 저장하지 못했습니다. 다시 눌러 주세요.');
      });
      return;
    }
    if (kind === 'rank-nick') {
      const inp = form.querySelector('input[name="nick"]');
      const errEl = form.parentElement ? form.parentElement.querySelector('.rank-nick-err') : null;
      if (errEl) { errEl.textContent = ''; errEl.hidden = true; }
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      saveNick(inp ? inp.value : '', {}).then(r => {
        if (btn) btn.disabled = false;
        if (!r.ok) {
          if (errEl) { errEl.textContent = r.msg; errEl.hidden = false; } else toast(r.msg, 3000);
          if (inp) { inp.focus(); inp.select(); }
          return;
        }
        toast(r.nick === '익명' ? '별명을 지웠습니다 · 순위에는 익명으로 오릅니다' : `순위에 ‘${r.nick}’ 이름으로 오릅니다`);
        if (sheetStack.length) openRank(true); else refreshRankViews();
        rankEnsure(true);
      }).catch(() => {
        if (btn) btn.disabled = false;
        if (errEl) { errEl.textContent = '별명을 저장하지 못했습니다. 다시 눌러 주세요.'; errEl.hidden = false; }
      });
      return;
    }
    if(kind === 'practice'){ S.practice = S.practice || {}; S.practice[todayKey()] = {copy:String(fd.get('copy')||''),memory:String(fd.get('memory')||'')}; save(); toast('오늘의 필사·암송을 저장했습니다'); return; }
    if (kind === 'note') {
      const k = `${form.dataset.b}.${form.dataset.c}.${form.dataset.v}`;
      const text = String(fd.get('text') || '').trim();
      if (text) S.notes[k] = text; else delete S.notes[k];
      save(); closeSheet(); render(); toast(text ? '메모를 저장했습니다' : '메모를 지웠습니다');
      return;
    }
    if (kind === 'prayer') {
      const title = String(fd.get('title') || '').trim();
      if (!title) { toast('기도 제목을 적어 주세요'); return; }
      const date = String(fd.get('date') || todayKey()).slice(0, 10);
      const editId = form.dataset.edit;
      if (editId) {
        const p = S.prayers.find(x => String(x.id) === String(editId));
        if (p) {
          p.title = title;
          p.body = String(fd.get('body') || '').trim();
          p.cat = String(fd.get('cat') || '기도');
          p.date = date;
        }
      } else {
        S.prayers.push({
          id: 'p' + Date.now(), title,
          body: String(fd.get('body') || '').trim(),
          cat: String(fd.get('cat') || '기도'),
          date,
          created: new Date(date + 'T09:00:00').toISOString(), answered: false
        });
        calYM = { y: +date.slice(0, 4), m: +date.slice(5, 7) - 1 };
      }
      save();
      if (form.dataset.close) { closeSheet(); }
      render();
      toast(editId ? '기도제목을 고쳤습니다 🙏' : '기도 제목을 저장했습니다 🙏');
      return;
    }
    if (kind === 'gratitude') {
      const text = String(fd.get('text') || '').trim();
      const date = String(fd.get('date') || todayKey());
      if (!text) { toast('감사한 일을 적어 주세요'); return; }
      S.gratitude.push({ id: 'g' + Date.now(), date, text });
      save(); render(); toast('감사 일기를 저장했습니다 🌻');
      return;
    }
    if (kind === 'jump') {
      const raw = String(fd.get('q') || '').replace(/\s+/g, ' ').trim();
      if (!raw) return;
      const m = /^([가-힣0-9]+)\s*(\d+)?/.exec(raw);
      if (!m) { toast('예) 요한복음 3 이렇게 적어 주세요'); return; }
      const word = m[1];
      const ch = m[2] ? parseInt(m[2], 10) : 1;
      const hit = BOOKS.slice().sort((a, b) => b.name.length - a.name.length)
        .find(b => b.name === word || (b.short && b.short === word) || b.name.startsWith(word) || word.startsWith(b.name));
      if (!hit) { toast('책 이름을 찾지 못했습니다'); return; }
      const c = Math.min(Math.max(1, ch), hit.chapters);
      if (sheetStack.length) { pendingGo = `#/bible/${hit.id}/${c}`; closeSheet(); }
      else go(`#/bible/${hit.id}/${c}`);
      return;
    }
    if (kind === 'mood-ask') {
      const text = String(fd.get('text') || '').trim();
      if (!text) { toast('마음을 한 줄 적어 주세요'); return; }
      form.reset();
      const map = [
        [['불안', '두렵', '무섭', '걱정', '초조', '떨'], 'anxious'],
        [['감사', '기쁘', '기뻐', '좋은 일', '행복'], 'thankful'],
        [['지치', '피곤', '힘들', '지겹', '쉬고'], 'tired'],
        [['가족', '아이', '자녀', '남편', '아내', '부모', '엄마', '아빠', '며느리'], 'family'],
        [['슬프', '눈물', '울', '그립', '외롭', '상실'], 'grief'],
        [['결정', '고민', '진로', '선택', '어떡', '어떻게'], 'decision'],
        [['죄', '후회', '미안', '잘못', '용서'], 'guilt'],
        [['아침', '새벽', '시작', '새해', '출발'], 'morning']
      ];
      let key = '';
      const familyWords = ['아이', '자녀', '남편', '아내', '부모', '엄마', '아빠', '가족', '며느리', '사위', '손자', '손녀', '형제', '자매'];
      if (familyWords.some(w => text.includes(w))) key = 'family';
      if (!key) for (const [words, k] of map) { if (words.some(w => text.includes(w))) { key = k; break; } }
      openMoodSheet(key || 'anxious', text);
      return;
    }
    if (kind === 'post') {
      const title = String(fd.get('title') || '').trim();
      const body = String(fd.get('body') || '').trim();
      const board = String(fd.get('board') || 'counsel');
      const author = String(fd.get('author') || '나').trim() || '나';
      if (!title || !body) { toast('제목과 내용을 적어 주세요'); return; }
      const post = {
        id: 'u' + Date.now(), board, author, title, body,
        date: todayKey(), amens: 0, prayers: 0, comments: [], sample: false
      };
      if (board === 'counsel') post.aiReply = matchCounsel(title + ' ' + body);
      S.posts.unshift(post);
      save();
      closeSheet();
      setTimeout(() => openPost(post.id), 60);
      toast(board === 'counsel' ? '등록했습니다 · 말씀 위로 답글이 함께 붙었어요' : '등록했습니다');
      if (location.hash.startsWith('#/share')) render();
      return;
    }
    if (kind === 'comment') {
      const body = String(fd.get('body') || '').trim();
      const id = form.dataset.id;
      if (!body) { toast('댓글을 적어 주세요'); return; }
      if (!S.comments[id]) S.comments[id] = [];
      S.comments[id].push({ author: '나', body, date: todayKey() });
      save(); openPost(id, true); toast('댓글을 남겼습니다');
      return;
    }
  }

  /* ── 파일 복원 ────────────────────────── */
  document.addEventListener('change', e => {
    if (e.target && e.target.id === 'restoreFile') {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result));
          if (!data || typeof data !== 'object') throw new Error('형식 오류');
          if (!confirm('현재 기록에 백업 파일을 덮어씁니다. 계속할까요?')) return;
          S = Object.assign({}, DEFAULTS, data);
          if (!('nickSet' in data)) S.nickSet = true;   /* 예전 백업을 복원해도 별명을 다시 묻지 않음 */
          document.documentElement.dataset.fs = S.fs || 2;
          save(); render(); toast('백업을 복원했습니다');
        } catch (err) {
          toast('백업 파일을 읽지 못했습니다');
        }
      };
      reader.readAsText(f);
    }
  });

  /* ── 시작 ─────────────────────────────── */
  function applyFont() {
    document.documentElement.dataset.fs = S.fs || 2;
  }
  let lastRouteKey = null;

  function pageSearch(){
    view.innerHTML=`<div class="page-head"><h1>성경 검색</h1><p>단어 또는 장절을 입력하세요.</p></div><form class="card" data-form="fullsearch"><div class="field"><label>말씀 검색</label><input name="q" id="searchQ" required placeholder="사랑 또는 요한복음 3:16" autocomplete="off" enterkeyhint="search"></div><button class="btn btn-primary btn-block">검색</button></form><div id="searchResults" aria-live="polite"></div>`;
    const q=$('#searchQ');
    if(q){ try{ q.focus({preventScroll:true}); }catch(e){} }
  }
  async function runSearch(q){
    const host=$('#searchResults'); if(!host||!q)return;
    const m=/^(.+?)\s*(\d+)(?::(\d+))?$/.exec(q);
    if(m){const name=m[1].trim();const b=BOOKS.find(x=>x.name===name||x.short===name);if(b&&+m[2]>=1&&+m[2]<=b.chapters){S.trans='kr';save();go('#/bible/'+b.id+'/'+m[2]+(m[3]?'?v='+m[3]:''));return;}}
    host.textContent='성경 전체를 검색하고 있습니다…';let hits=[],failed=0;
    for(const b of BOOKS){if(!host.isConnected)return;try{const d=await loadBook(b.id);for(let c=0;c<d.chapters.length;c++){for(let v=0;v<d.chapters[c].length;v++){const t=d.chapters[c][v];if(t.includes(q)&&hits.length<100)hits.push({b:b.id,c:c+1,v:v+1,t});}}}catch(e){failed++;}if(hits.length>=100)break;}
    host.innerHTML='<p>검색 결과 '+hits.length+(hits.length===100?'개 이상':'개')+(failed?' · 일부 본문 연결 실패':'')+'</p>'+hits.map(x=>`<button class="card" style="display:block;width:100%;text-align:left" data-act="go" data-go="#/bible/${x.b}/${x.c}?v=${x.v}"><b>${esc(refLabel(x.b,x.c,x.v))}</b><p>${esc(x.t)}</p></button>`).join('');
  }
  function pagePractice(){
    const p=(S.practice||{})[todayKey()]||{};view.innerHTML='<p>오늘의 말씀을 불러오는 중…</p>';
    ensureStatic().then(()=>{if(parseRoute().p[0]!=='practice')return;const item=todayItem();view.innerHTML=`<div class="page-head"><h1>오늘의 필사·암송</h1><p>${todayKey()}</p></div>${item?todayCard(item):''}<form class="card" data-form="practice"><div class="field"><label>말씀 필사</label><textarea name="copy" rows="5">${esc(p.copy||'')}</textarea></div><div class="field"><label>말씀을 보지 않고 암송해 보세요</label><textarea name="memory" rows="4">${esc(p.memory||'')}</textarea></div><button class="btn btn-primary">오늘 기록 저장</button></form><p>기록한 날: ${Object.keys(S.practice||{}).length}일</p><button class="btn" onclick="window.print()">인쇄</button>`;});
  }
  /* ── 도서관 — 정통 기독교 고전 · 간증 · 성경해석 · 기독교 위인전 ───────── */
  const LIB_CATS = [
    { id: 'all', label: '전체', emoji: '📚' },
    { id: 'people', label: '인물', emoji: '🎖' },
    { id: 'bible', label: '성경(주석)', emoji: '📖' },
    { id: 'faith', label: '신앙', emoji: '🕯' },
    { id: 'biblestory', label: '성경이야기', emoji: '📖' },
    { id: 'creative', label: '창작 시리즈', emoji: '✍️' },
    { id: 'kids', label: '어린이도서', emoji: '🧸' }
  ];
  /* 2026-12-31 · smd-v2.7.143 — 창작 시리즈 갈래 추가(창작05 『물고기 배 속의 투덜이, 요나』 첫 반영)
     2026-12-21 갈래 개편 — 인물 · 성경(주석) · 신앙 · 창작 시리즈 · 어린이도서
     기존 데이터의 cat(고전·간증·성경해석·위인)을 새 갈래로 옮깁니다. */
  const LIB_CAT_MAP = { biography: 'people', bible: 'bible', classic: 'faith', testimony: 'faith' };
  const LIBRARY = (window.SMD_LIBRARY || []).concat(window.SMD_LIBRARY_IMPORTED || [])
    .map(b => Object.assign({}, b, { cat: LIB_CAT_MAP[b.cat] || b.cat }));
  let libFont = 15;
  try { libFont = Math.min(23, Math.max(11, +localStorage.getItem('smd.lib.font') || 15)); } catch (e) {}
  /* 2026-12-22 #81566 — 도서관 삽화 자리를 책·쪽 순번대로 좌→우→상→하 순환 배치
     (천로역정 1쪽은 승인된 좌측 112px 그대로) */
  const LIB_FIG_POS = (() => {
    /* 2027-01-01 대표님 지시 — 모든 책·모든 장 삽화를 「천로역정」처럼 제목 아래 좌상단 비네트로 통일(좌→우→상→하 순번 배치 폐기) */
    const order = ['left'];
    const map = {};
    let n = 0;
    LIBRARY.forEach(bk => (bk.pages || []).forEach((pg, k) => {
      if (pg.img) { map[bk.id + ':' + k] = order[n % order.length]; n++; }
    }));
    return map;
  })();
  function libById(id) { return LIBRARY.find(b => b.id === id); }
  function libCatOf(cat) { return LIB_CATS.find(c => c.id === cat) || LIB_CATS[0]; }
  function libThemeOf(b) {
    if (b.theme && typeof b.theme === 'object') return { sum: b.theme.sum || '', points: b.theme.points || [] };
    return { sum: b.theme || '', points: b.points || [] };
  }
  /* ── 도서관 신규 13권 클래식 표지 — 1안 하프바인딩 양피지 + 금박 사각 액자 (2026-12-21 확정 #78287) ──
     이미지 생성 0크레딧 · CSS+SVG. 권별로 가죽 책등 색과 고전 상징을 다르게 배정합니다. */
  const LIB_COVER_STYLE = {
    'lib-pilgrim':     { spine: '#5C2026', symbol: 'lantern' },     // 천로역정 — 순례자의 등불 (와인 버건디)
    'lib-kempis':      { spine: '#22324E', symbol: 'cross' },       // 그리스도를 본받아 — 십자가 (로얄 네이비)
    'lib-confessions': { spine: '#4A301C', symbol: 'book_quill' },  // 고백록 — 깃펜과 책 (앤틱 브라운)
    'lib-muller':      { spine: '#264432', symbol: 'candle' },      // 응답받은 5만 번의 기도 — 기도의 촛불 (포레스트 그린)
    'lib-spurgeon':    { spine: '#4E2A55', symbol: 'gem' },         // 말씀과 기도의 보석 — 보석 (플럼)
    'lib-moody':       { spine: '#2C4A5A', symbol: 'door' },        // 마음의 문을 여는 묵상 — 문 (슬레이트 틸)
    'lib-torrey':      { spine: '#333E6B', symbol: 'dove' },        // 성령님이 이루시는 일 — 비둘기 (로얄 블루)
    'lib-juki':        { spine: '#3E2B1E', symbol: 'crown' },       // 일사각오 — 면류관 (다크 세피아)
    'lib-sonyangwon':  { spine: '#6A1F2B', symbol: 'heart' },       // 사랑의 원자탄 — 사랑 (딥 버건디)
    'lib-ahn':         { spine: '#6B3A24', symbol: 'torch' },       // 안창호 — 횃불 (체스트넛)
    'lib-taylor':      { spine: '#44502B', symbol: 'compass' },     // 허드슨 테일러 — 나침반 (올리브)
    'lib-carey':       { spine: '#5E4A2E', symbol: 'seed' },        // 윌리엄 캐리 — 씨앗 (세피아 브라운)
    'lib-luther':      { spine: '#2B2F37', symbol: 'bible' }        // 마르틴 루터 — 오직 성경 (차콜)
  };
  const LIB_COVER_SVG = {
    lantern: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M24 5v5"/><path d="M18.5 10h11"/><path d="M17 14h14l2.6 5.6H14.4L17 14Z"/><path d="M15.4 34.4h17.2l2.6-14.8H12.8l2.6 14.8Z"/><path d="M19.6 34.4V40h8.8v-5.6"/><path d="M24 20.4c2.5 1.8 3.7 3.5 3.7 5.4A3.7 3.7 0 0 1 24 29.5a3.7 3.7 0 0 1-3.7-3.7c0-1.9 1.2-3.6 3.7-5.4Z" fill="currentColor" stroke="none"/></svg>',
    cross: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M24 6v36"/><path d="M12.5 17.5h23"/><path d="M15 38.5c5.4 1.6 12.6 1.6 18 0" stroke-width="1.3" stroke-opacity=".55"/></svg>',
    book_quill: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17.5c5-2 10-2 15 1 5-3 10-3 15-1v19c-5-2-10-2-15 1-5-3-10-3-15-1v-19Z"/><path d="M24 18.5v19"/><path d="M12.5 22.5c2.6-.8 5.3-.7 8 .2M12.5 27c2.6-.8 5.3-.7 8 .2M27.5 22.7c2.7-.9 5.4-1 8-.2M27.5 27.2c2.7-.9 5.4-1 8-.2"/><path d="M32.5 6.5c2.2 2.6 2.6 6-.2 9.2-2.8 3.2-7.2 5.4-9.6 6.2.4-2.8 1.8-7.4 4.6-10.4 2-2.2 4-3.4 5.2-5Z" fill="currentColor" stroke="none"/></svg>',
    candle: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 22h9v15.5a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V22Z" fill="currentColor" fill-opacity=".12"/><path d="M24 20.5c-3-2.4-3.4-5.6-1.8-8.6.8-1.5 1.8-3.2 1.8-5.4 2.4 1.6 4.6 4 4.6 7.4 0 2.7-1.4 5-4.6 6.6Z" fill="currentColor" fill-opacity=".22"/><path d="M15.5 42.5h17"/><path d="M24 22.5v15" stroke-opacity=".45"/></svg>',
    gem: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 11h20l7.5 9.5L24 42 6.5 20.5 14 11Z" fill="currentColor" fill-opacity=".1"/><path d="M6.5 20.5h35"/><path d="M14 11l-2.8 9.5L24 42l12.8-21.5L34 11"/><path d="M24 11v9.5"/></svg>',
    door: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="12.5" y="5.5" width="23" height="37" rx="1.5"/><rect x="17" y="10.5" width="14" height="11" rx="1" stroke-opacity=".6"/><rect x="17" y="26" width="14" height="11" rx="1" stroke-opacity=".6"/><circle cx="31.5" cy="24" r="1.5" fill="currentColor" stroke="none"/><path d="M7.5 42.5h33"/></svg>',
    dove: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 26.5c6.2.4 11.6-1.2 16-4.8 4-3.3 7.2-7.2 9.6-11.8 1.6 4.6.8 9-2.4 12.8 2.6.4 5.2 0 7.7-1-1.1 3.3-3.3 5.6-6.6 6.9-4.2 5.5-9.8 8-16.8 7-4.4-.7-7-3.3-7.5-9.1Z" fill="currentColor" fill-opacity=".13"/><circle cx="28.4" cy="16.2" r=".9" fill="currentColor" stroke="none"/><path d="M35 9.9 39 6.8"/><path d="M13.6 26.6c1.2 3 3 5.4 5.4 7.2"/></svg>',
    crown: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 32.5 6.5 15.5l7.6 6.4L24 8.8l9.9 13.1 7.6-6.4-3 17H9.5Z" fill="currentColor" fill-opacity=".16"/><path d="M12 37.2h24"/><circle cx="24" cy="8.8" r="1.8" fill="currentColor" stroke="none"/><circle cx="6.5" cy="15.5" r="1.5" fill="currentColor" stroke="none"/><circle cx="41.5" cy="15.5" r="1.5" fill="currentColor" stroke="none"/></svg>',
    heart: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M24 42S8 32.4 8 20.6C8 14.6 12.6 10.2 18.2 10.2c2.4 0 4.5 1 5.8 2.7 1.3-1.7 3.4-2.7 5.8-2.7C35.4 10.2 40 14.6 40 20.6 40 32.4 24 42 24 42Z" fill="currentColor" fill-opacity=".14"/><path d="M24 16.5c1.6-2.8 1.4-5.4.4-8"/></svg>',
    torch: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 42 19 21h10l-2.5 21Z" fill="currentColor" fill-opacity=".12"/><path d="M24 21.5c-4.2-3.2-5-7.6-2.8-11.4C22.6 7.6 24 4.6 24 2.5c3 2 6.4 5.6 6.4 10 0 3.8-2 7.2-6.4 9Z" fill="currentColor" fill-opacity=".22"/><path d="M16.5 21h15"/><path d="M21 25h6" stroke-opacity=".5"/></svg>',
    compass: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="12" stroke-opacity=".45"/><path d="M30.8 17.2 26.4 26.4 17.2 30.8l4.4-9.2 9.2-4.4Z" fill="currentColor" fill-opacity=".2"/><circle cx="24" cy="24" r="1.5" fill="currentColor" stroke="none"/><path d="M24 3.5v3.4M24 41.1v3.4M3.5 24h3.4M41.1 24h3.4"/></svg>',
    seed: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M24 43V23"/><path d="M24 27.5c0-7 4.4-11.8 11.8-12.6.6 7.6-4 12.6-11.8 12.6Z" fill="currentColor" fill-opacity=".14"/><path d="M24 33c0-6.4-4-11-11.2-11.8-.6 6.8 3.8 11.8 11.2 11.8Z" fill="currentColor" fill-opacity=".14"/><path d="M11 43h26"/></svg>',
    bible: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14.5c5.4-2.2 11-2 16 1.5 5-3.5 10.6-3.7 16-1.5V36c-5.4-2.2-11-2-16 1.5C19 34 13.4 33.8 8 36V14.5Z"/><path d="M24 16v21.5"/><path d="M12.6 19.5c3-.9 6.1-.8 9 .4M12.6 24.4c3-.9 6.1-.8 9 .4M12.6 29.3c3-.9 6.1-.8 9 .4M26.4 19.9c2.9-1.2 6-1.3 9-.4M26.4 24.8c2.9-1.2 6-1.3 9-.4M26.4 29.7c2.9-1.2 6-1.3 9-.4"/><path d="M24 4l1.6 4L30 9.6l-4.4 1.6L24 15.2l-1.6-4L18 9.6l4.4-1.6L24 4Z" fill="currentColor" stroke="none"/></svg>'
  };
  /* ── 도서관 21권 그림책 표지 (2026-12-26 금박 아치 양장 표지) ──
     표지 이미지(800×1200) 안에 금박 제목·저자가 이미 조판되어 있어, 앱이 이미지 위에
     제목·부제·시리즈 문구를 다시 얹지 않습니다(libCoverHtml 는 이미지만 그림). */
  const LIB_COVER_TEXT = {
    'lib-pilgrim':     { sub: '존 번연', foot: '빛든말씀 고전' },
    'lib-kempis':      { sub: '토마스 아 케피스', foot: '빛든말씀 고전' },
    'lib-confessions': { sub: '아우구스티누스', foot: '빛든말씀 고전' },
    'lib-muller':      { sub: '조지 뮬러', foot: '빛든말씀 고전' },
    'lib-spurgeon':    { sub: '찰스 스펄전', foot: '빛든말씀 고전' },
    'lib-moody':       { sub: 'D.L. 무디', foot: '빛든말씀 고전' },
    'lib-torrey':      { sub: 'R.A. 토레이', foot: '빛든말씀 고전' },
    'lib-juki':        { sub: '주기철 목사', foot: '빛든말씀 인물이야기' },
    'lib-sonyangwon':  { sub: '손양원 목사', foot: '빛든말씀 인물이야기' },
    'lib-ahn':         { sub: '도산 안창호', foot: '빛든말씀 인물이야기' },
    'lib-taylor':      { sub: '허드슨 테일러', foot: '빛든말씀 인물이야기' },
    'lib-carey':       { sub: '윌리엄 캐리', foot: '빛든말씀 인물이야기' },
    'lib-luther':      { sub: '마르틴 루터', foot: '빛든말씀 인물이야기' },
    'hr-lincoln':      { sub: '', foot: '빛든말씀 인물이야기' },
    'hr-yu-gwansun':   { sub: '', foot: '빛든말씀 인물이야기' },
    'hr-nightengale':  { sub: '', foot: '빛든말씀 인물이야기' },
    'hr-helen-keller': { sub: '', foot: '빛든말씀 인물이야기' },
    'hr-mlk':          { sub: '', foot: '빛든말씀 인물이야기' },
    'es-yoon-dongju':  { sub: '윤동주', foot: '빛든말씀 인물이야기' },
    'sc-newton':       { sub: '', foot: '빛든말씀 과학이야기' },
    'sc-pasteur':      { sub: '', foot: '빛든말씀 과학이야기' }
  };
  function libTitleWeight(t) {
    let n = 0;
    for (const ch of String(t || '')) n += ch === ' ' ? 0.42 : 1;
    return n;
  }
  /* 2026-12-27 핀셋 수정: 같은 금박 양장 표지 21권 중 두 줄 제목 9권만.
     원래 표지와 삽화·저자·장식은 보존하고 제목을 교체한 작은 영역만 표시합니다. */
  const LIB_COVER_TITLE2 = {"lib-kempis":"51.3441%","lib-muller":"47.8495%","lib-spurgeon":"58.6022%","lib-moody":"49.4624%","lib-torrey":"51.0753%","lib-ahn":"50.5376%","lib-taylor":"53.2258%","lib-carey":"51.6129%","es-yoon-dongju":"49.4624%"};
  function libCoverHtml(b) {
    if (b.cover) {
      const titleCut = LIB_COVER_TITLE2[b.id];
      const titleSrc = `assets/images/library/cover-title2/${esc(b.id)}.webp`;
      const title2 = titleCut
        ? `<span class="pbc-title2" style="--title-cut:${titleCut}" aria-hidden="true"><img class="pbc-title2-first" src="${titleSrc}" alt="" loading="lazy" decoding="async"><img class="pbc-title2-second" src="${titleSrc}" alt="" loading="lazy" decoding="async"></span>` : '';
      return `<span class="pbc">
        <img class="pbc-img" src="${esc(b.cover)}" alt="${esc(b.title)} 표지" loading="lazy" decoding="async">
        ${title2}
      </span>`;
    }
    const c = libCatOf(b.cat);
    const st = LIB_COVER_STYLE[b.id] || { spine: '#4A301C', symbol: 'cross' };
    const rawTitle = String(b.title || '');
    const lenCls = rawTitle.length > 12 ? ' xlong' : (rawTitle.length > 9 ? ' long' : '');
    return `<span class="hcb" style="--spine:${st.spine}">
      <span class="hcb-spine" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span class="hcb-paper">
        <span class="hcb-frame f1" aria-hidden="true"></span><span class="hcb-frame f2" aria-hidden="true"></span>
        <span class="hcb-top">빛든말씀 · ${esc(c.label)}</span>
        <span class="hcb-mid">
          <span class="hcb-sym" aria-hidden="true">${LIB_COVER_SVG[st.symbol] || LIB_COVER_SVG.cross}</span>
          <b class="hcb-title${lenCls}">${esc(rawTitle)}</b>
          ${b.subtitle ? `<em class="hcb-sub">${esc(b.subtitle)}</em>` : ''}
          <span class="hcb-rule" aria-hidden="true">❖</span>
          <small class="hcb-author">${esc(b.author)}</small>
        </span>
        <span class="hcb-foot" aria-hidden="true">LIBRARY OF FAITH</span>
      </span>
    </span>`;
  }
  /* ── 어린이도서 맛보기 (2026-12-22) ─────────────────────────────
     도서관 어린이도서 책을 누르면 리틀리로 바로 나가지 않고, 먼저 이 화면에서
     따뜻한 맛보기 줄거리 · 핵심 메시지 · 등장인물을 읽습니다.
     맨 아래 버튼 하나만 '전체 그림책 · 오디오북 만나보기'로 소개 페이지(리틀리)에 이어집니다.
     판매 압박 문구(특가·지금 사세요 등)는 넣지 않습니다. */
  const KIDS_PREVIEW = {
    1: {
      ref: '누가복음 2장 1~20절',
      syn: '로마 황제의 명령으로 사람들이 하나둘 고향으로 돌아가 이름을 적던 날, 요셉과 마리아도 머나먼 베들레헴 길에 올랐어요. 그 밤 베들레헴의 여관에는 빈방이 하나도 없었지만, 아기 예수님은 짚이 깔린 구유에 누워 태어나셨어요. 들판에서 양을 지키던 목자들에게 천사가 나타나 온 백성에게 미칠 큰 기쁨의 좋은 소식을 전했고, 하늘에는 수많은 천사의 노래가 울려 퍼졌지요. 목자들은 한걸음에 달려가 구유의 아기를 만났고, 먼 동방에서 별을 따라온 박사들도 황금과 유향과 몰약을 들고 엎드려 경배했어요. 왕의 궁전이 아니라 낮고 가난한 곳으로 우리에게 오신 아기 예수님의 첫 밤을 함께 들여다보아요.',
      msg: '하나님이 우리 곁으로 오신 밤 — 짚이 깔린 구유에 누우신 아기 예수님이 우리의 왕이에요.',
      chars: '마리아 · 요셉 · 목자들 · 천사들 · 동방 박사들'
    },
    2: {
      ref: '누가복음 1~2장 · 마태복음 3~4장',
      syn: '천사에게 놀라운 소식을 들은 마리아는 산골 마을에 사는 엘리사벳 이모를 찾아갔고, 얼마 뒤 엘리사벳의 집에는 기다리던 아기 세례 요한이 태어났어요. 베들레헴에서 태어나신 예수님 가족은 갈릴리의 작은 동네 나사렛에 둥지를 틀었고, 예수님은 목수 아버지 요셉 곁에서 몸도 마음도 튼튼하게 자라셨어요. 열두 살이 되던 유월절, 부모님은 예루살렘 성전에서 어른들을 깜짝 놀라게 하신 예수님을 찾아 헤매고 말았지요. 어른이 된 요한은 광야에서 회개의 세례를 베풀었고, 예수님은 요단 강에서 세례를 받으신 뒤 광야에서 마귀의 세 가지 시험을 하나님의 말씀으로 물리치셨어요. 나사렛의 작은 집에서 시작해 요단 강과 광야까지, 예수님의 첫 발걸음을 함께 따라가 보아요.',
      msg: '작은 동네 나사렛에서 자라신 예수님 — 하나님의 아들이 사람의 발걸음을 걸으셨어요.',
      chars: '마리아 · 엘리사벳 · 세례 요한 · 요셉 · 소년 예수님'
    },
    3: {
      ref: '요한복음 2장 1~11절',
      syn: '갈릴리의 작은 마을 가나에 기쁜 결혼 잔치가 열렸고, 예수님과 어머니 마리아, 제자들도 초대를 받았어요. 잔치가 한창 무르익을 때 갑자기 포도주가 떨어지고 말았지요. 마리아는 예수님께 이 난처한 일을 알렸고, 하인들에게는 “예수님이 무슨 말씀을 하시든지 그대로 하세요!” 하고 일렀어요. 예수님은 돌항아리 여섯에 물을 가득 채우게 하셨고, 연회장의 어른이 잔을 맛보니 맹물이 향긋하고 달콤한 최고급 포도주로 변해 있었어요. 이 날 예수님은 처음으로 놀라운 표적을 보여 주시며 제자들의 믿음을 꽃피우셨어요.',
      msg: '물을 포도주로 바꾸신 가나의 첫 표적 — 예수님은 우리의 부족함까지 채워 주세요.',
      chars: '예수님 · 마리아 · 제자들 · 하인들 · 신랑과 신부'
    },
    4: {
      ref: '누가복음 5장 1~11절',
      syn: '어느 날 아침 갈릴리 호숫가에 사람들이 몰려들자, 예수님은 어부 시몬의 배에 올라 물 위에서 말씀을 가르치셨어요. 말씀을 마치신 예수님은 밤새 애썼지만 아무것도 잡지 못한 시몬에게 “깊은 데로 가서 그물을 내려 고기를 잡아 보아라” 하고 말씀하셨어요. 시몬은 “선생님이 말씀하시니 그물을 내리겠습니다” 하고 깊은 곳에 그물을 던졌고, 그물이 찢어질 듯 은빛 물고기가 가득 차서 두 배가 가라앉을 지경이 되었지요. 정신이 번쩍 든 시몬은 예수님 앞에 엎드려 “저는 죄인입니다” 하고 고백했고, 예수님은 그를 사람을 낚는 어부로 삼으셨어요. 어부들은 모든 것을 뒤로한 채 예수님을 따라나섰답니다.',
      msg: '밤새 빈 그물에 물고기를 가득 채우신 예수님 — 말씀을 믿고 다시 그물을 내릴 때 기적이 시작돼요.',
      chars: '예수님 · 시몬 베드로 · 야고보와 요한 · 갈릴리 어부들'
    },
    5: {
      ref: '마가복음 2장 1~12절',
      syn: '가버나움의 한 집에 예수님이 계신다는 소문에 사람들이 문 앞까지 가득 몰려들었어요. 그때 네 친구가 몸을 움직이지 못하는 중풍병 친구를 들것에 눕혀 메고 왔지만, 사람들 틈에 들어갈 자리가 없었지요. 그래도 포기하지 않은 친구들은 지붕 위로 올라가 흙과 짚을 걷어 내고 구멍을 뚫어, 줄을 꼭 잡고 들것을 조심조심 내렸어요. 예수님은 그들의 믿음을 보시고 “소자야, 네 죄 사함을 받았느니라” 하신 뒤 “일어나 네 상을 가지고 집으로 가라” 하고 말씀하셨어요. 그러자 누워만 있던 친구가 벌떡 일어나 당당히 걸어 나갔고, 사람들은 “우리는 이런 일을 보지 못하였다” 하며 놀라움으로 가득 찼답니다.',
      msg: '예수님께로 가는 길이 막히면 지붕이라도 뚫고! — 간절한 믿음을 기뻐하시는 예수님.',
      chars: '중풍병 친구 · 그를 메고 간 네 친구 · 예수님 · 서기관들'
    },
    6: {
      ref: '마가복음 4장 35~41절',
      syn: '하루 종일 예수님의 말씀을 들은 저녁, 제자들은 예수님과 함께 배를 타고 갈릴리 호수 저편으로 노를 저었어요. 밤이 깊어질 무렵 갑자기 사나운 바람이 몰아치고 파도가 뱃전을 넘어 배 안으로 물이 차오르기 시작했어요. 그런데 그 와중에도 예수님은 고물에서 베개를 베고 평안히 잠들어 계셨지요. 제자들이 다급히 예수님을 깨우자, 예수님은 일어나 바람을 꾸짖으시며 “잠잠하라, 고요하라” 말씀하셨어요. 사납던 바람이 뚝 그치고 호수가 거울처럼 잔잔해지자, 제자들은 “이 어떠한 사람이기에 바람과 바다도 순종하는가” 하고 놀라 숨을 죽였답니다.',
      msg: '바람과 바다를 잠잠하게 하신 예수님 — 폭풍 속에서도 우리 배에 함께 계신 분이에요.',
      chars: '예수님 · 제자들 · 갈릴리 호수의 바람과 바다'
    },
    7: {
      ref: '요한복음 6장 1~13절',
      syn: '쉬지 않고 몰려오는 사람들 때문에 제자들과 예수님은 밥 먹을 틈도 없이 바다 건너 산으로 가셨지만, 무리는 배보다 먼저 그곳에 달려왔어요. 해가 뉘엿뉘엿 기울자 예수님은 빌립에게 “이 사람들을 어디서 떡을 사서 먹게 하겠느냐” 물으셨고, 안드레가 보리떡 다섯 개와 물고기 두 마리를 가진 한 아이를 예수님께 데려왔어요. 예수님은 모두를 풀밭에 백 명씩, 오십 명씩 앉게 하시고 떡과 물고기를 하늘을 우러러 축사한 뒤 나누어 주셨어요. 떡은 나누어도 나누어도 줄지 않아 남자만 오천 명이 배부르게 먹고도 열두 광주리가 남았지요. 사람들은 “이는 참으로 세상에 오실 그 선지자라” 하며 놀라 함성을 질렀답니다.',
      msg: '작은 한 아이의 도시락에서 오천 명이 배부르고 열두 광주리가 남았어요 — 나누는 손에 기적이 있어요.',
      chars: '예수님 · 안드레 · 빌립 · 한 어린이 · 제자들과 오천 명의 무리'
    },
    8: {
      ref: '누가복음 15장 · 10장 25~37절',
      syn: '세리와 죄인들이 예수님께 가까이 나아오자 바리새인과 서기관들이 수군거렸어요. 그러자 예수님은 한 마리 잃은 양을 찾아 나서는 목자, 잃어버린 은전 한 닢을 등불 켜고 찾아내는 여자, 집을 떠났다가 아버지께 돌아온 둘째 아들의 이야기를 차례로 들려주셨어요. 잃어버린 하나를 찾으면 하늘도 함께 기뻐한다는 것을 보여 주신 거예요. 그다음 “내 이웃이 누구입니까” 하고 묻는 율법사에게는 강도 만난 사람을 지나치지 않고 돌본 선한 사마리아인의 이야기를 들려주셨지요. 예수님의 이야기 속에는 한 사람도 빠뜨리지 않고 사랑하시는 하나님의 마음이 담겨 있어요.',
      msg: '한 마리 잃은 양도 찾아 나서는 목자 — 하나도 빠뜨리지 않고 품으시는 아버지의 사랑.',
      chars: '선한 목자 예수님 · 잃은 양 · 은전을 찾은 여인 · 돌아온 둘째 아들 · 선한 사마리아인'
    },
    9: {
      ref: '마태복음 16장 13~17절 · 17장 1~8절',
      syn: '갈릴리에서 북쪽으로 한참을 걸어 가이사랴 빌립보에 이른 예수님은 제자들에게 “너희는 나를 누구라 하느냐” 물으셨어요. 제자들이 서로 눈치를 보는 가운데 시몬 베드로가 한 걸음 나서서 “주는 그리스도시요 살아계신 하나님의 아들이시니이다” 하고 힘차게 고백했지요. 예수님은 그 고백이 하늘 아버지께서 알게 하신 것이라며 베드로를 아주 기뻐하셨어요. 그로부터 엿새 뒤, 예수님은 베드로와 야고보와 요한을 데리고 높은 산에 올라가셨고, 그곳에서 얼굴이 해처럼 빛나고 옷이 빛처럼 희어진 모습을 보여 주셨어요. 빛난 구름 속에서 “이는 내 사랑하는 아들이요 내 기뻐하는 자니 너희는 저의 말을 들으라” 하는 소리가 울려 퍼졌답니다.',
      msg: '베드로의 고백과 높은 산 위의 빛 — 예수님이 살아 계신 하나님의 아들이심을 알려 줘요.',
      chars: '예수님 · 베드로 · 야고보와 요한 · 모세와 엘리야'
    },
    10: {
      ref: '마태복음 21장 1~11절',
      syn: '예수님이 제자들과 함께 예루살렘 가까이에 이르러 감람산 곁 벳바게에 도착하셨어요. 예수님은 두 제자를 앞 마을로 보내며 매여 있는 나귀와 그 곁의 새끼 나귀를 풀어 데려오라고 하셨고, 사람이 무슨 말을 하거든 ‘주님께서 필요로 하십니다’라고 하라고 일러 주셨어요. 오래전 선지자가 “보아라, 너의 왕이 네게 오신다” 하고 약속한 그대로, 겸손한 왕이 어린 나귀를 타고 오셨지요. 제자들이 나귀 위에 겉옷을 얹자 예수님은 어린 나귀에 올라타셨고, 무리는 겉옷과 나뭇가지를 길에 펴며 “다윗의 자손께 호산나!” 하고 외쳤어요. 온 예루살렘이 술렁이며 그 겸손한 왕을 맞이했답니다.',
      msg: '어린 나귀를 타고 오신 겸손한 왕 — 우리 마음의 왕으로 예수님을 모셔요.',
      chars: '예수님 · 두 제자 · 어린 나귀 · 예루살렘의 무리'
    },
    11: {
      ref: '마태복음 27장 57~66절 · 28장 1~10절',
      syn: '해가 저물어 가던 날, 아리마대 사람 요셉이 빌라도에게 찾아가 예수님의 몸을 거두어 정성껏 세마포로 쌌어요. 그리고 바위를 쪼아 만든 깨끗한 자기 무덤에 모시고, 큰 돌을 굴려 문을 막았지요. 이튿날 대제사장과 바리새인들은 “사흘 후에 다시 살아나리라” 하신 말씀이 걱정되어 파수꾼을 세워 무덤을 지켰어요. 안식 후 첫날 동이 트기 전, 막달라 마리아와 다른 마리아가 무덤으로 걸어가던 중 큰 지진이 나고 천사가 돌을 굴려 냈어요. 무덤 안은 텅 비어 있었고, “그가 여기 계시지 않고 말씀하시던 대로 살아나셨느니라” 하는 천사의 말 뒤에 여자들은 살아나신 예수님을 직접 만나 “평안하뇨” 하는 인사를 들었지요.',
      msg: '무덤의 돌이 굴려지고 예수님이 다시 살아나셨어요 — 죽음보다 강한 생명의 승리.',
      chars: '막달라 마리아 · 다른 마리아 · 아리마대 요셉 · 천사 · 부활하신 예수님'
    },
    12: {
      ref: '사도행전 1장 1~14절 · 2장 1~41절',
      syn: '다시 살아나신 예수님은 사십 일 동안 제자들과 함께 계시며 하나님 나라를 가르치셨고, 감람산에서 제자들을 축복하시며 하늘로 올라가셨어요. 제자들은 예루살렘 다락방에 모여 마리아와 함께 간절히 기도하며 약속하신 성령을 기다렸어요. 드디어 오순절 날, 급하고 강한 바람 소리와 함께 불의 혀같이 갈라지는 것이 한 사람 한 사람의 머리 위에 내려앉았지요. 각 나라에서 온 사람들이 제자들이 자기 나라 말로 하나님의 큰일을 말하는 것을 듣고 놀라 떠들었어요. 베드로가 “너희가 십자가에 못 박은 이 예수를 하나님이 다시 살리셨어요” 하고 외치자, 그날 무려 삼천 명이나 되는 사람들이 세례를 받고 첫 교회가 시작되었답니다.',
      msg: '바람과 불꽃처럼 성령님이 임하신 오순절 — 예수님이 약속하신 성령의 능력으로 교회가 시작됐어요.',
      chars: '제자들 · 마리아와 여인들 · 베드로 · 각 나라에서 모여든 사람들'
    }
  };
  /* 어린이도서 — 출간된 빛든강 성경 이야기(현재 1~12권). 자료가 늘면 이 갈래에 그대로 쌓입니다. */
  function kidsBooks() {
    return (window.SMD_PUBLISH_BOOKS || []).slice().sort((a, b) => a.vol - b.vol)
      .map(b => ({ vol: b.vol, title: b.title, cover: b.cover, url: b.url || 'https://litt.ly/bitdeungang', status: b.status || '', desc: HOME_BOOK_DESC[b.vol] || b.status || '' }));
  }
  function kidsShelfHtml() {
    const books = kidsBooks();
    if (!books.length) return EMPTY('🧸', '어린이도서를 준비하고 있습니다.');
    return `<section class="kids-shelf" aria-label="어린이도서 · 빛든강 성경 이야기">
      <div class="kids-head"><span class="pub-badge">🧸 어린이도서 · 빛든강 출판</span><h2>성경 이야기 1~${books.length}권</h2><p>아이 눈높이 정통 성경 이야기 · 권별 QR 오디오북</p></div>
      <div class="kids-grid">
        ${books.map(b => `<button class="kid-card" type="button" data-act="go" data-go="#/library/kids/${b.vol}" aria-label="${b.vol}권 ${esc(b.title)} 맛보기 이야기 보기">
          <span class="kid-cv"><img src="${esc(b.cover)}" alt="성경 이야기 ${b.vol}권 표지" loading="lazy" decoding="async"></span>
          <span class="kid-txt">
            <em>${b.vol}권</em>
            <b>${esc(b.title)}</b>
            <small>${esc(b.desc)}</small>
            <span class="kid-go">맛보기 이야기 ›</span>
          </span>
        </button>`).join('')}
      </div>
      <p class="pub-note">책을 누르면 맛보기 줄거리가 열립니다 · 맛보기 화면 맨 아래 버튼에서 소개 페이지로 이어집니다</p>
    </section>`;
  }
  function pageLibrary(route) {
    const r = parseRoute();
    const id = r.p[1], sub = r.p[2];
    if (id === 'kids') {
      if (sub) return pageLibraryKids(r, parseInt(sub, 10));
      go('#/library?cat=kids'); return;
    }
    if (id && sub === 'read') return pageLibraryRead(r, id);
    if (id) return pageLibraryDetail(r, id);
    /* 2027-01-01 — 창작 시리즈 → 「📖 성경이야기」 갈래로 옮김. 책이 없어진 '창작 시리즈' 탭은 숨깁니다. */
    const catsShown = LIB_CATS.filter(c => c.id !== 'creative' || LIBRARY.some(b => b.cat === 'creative'));
    let cat = r.q.get('cat') || 'all';
    if (!catsShown.some(c => c.id === cat)) cat = 'all';
    const kids = kidsBooks();
    const list = cat === 'all' ? LIBRARY : (cat === 'kids' ? [] : LIBRARY.filter(b => b.cat === cat));
    const total = LIBRARY.length + kids.length;
    const count = cat === 'all' ? total : (cat === 'kids' ? kids.length : list.length);
    const note = cat === 'kids'
      ? `${count}권 — 아이 눈높이 성경 이야기 · 책을 누르면 맛보기 줄거리가 열립니다`
      : `${count}권${cat === 'all' ? ' · 모두 ' + total + '권' : ''} — 책을 누르면 소개와 장 목차가 열립니다`;
    view.innerHTML = `
      <div class="page-head lib-head">
        <h1>📚 도서관</h1>
        <p>인물 · 성경이야기 · 성경(주석) · 신앙 · 어린이도서 — 한 장씩 차분히 읽는 신앙의 책장</p>
      </div>
      <div class="lib-cats" role="tablist" aria-label="도서 갈래">
        ${catsShown.map(c => `<button class="chip lib-chip ${cat === c.id ? 'on' : ''}" type="button" role="tab" aria-selected="${cat === c.id}" data-act="go" data-go="#/library${c.id === 'all' ? '' : '?cat=' + c.id}">${c.emoji} ${esc(c.label)}</button>`).join('')}
      </div>
      <div class="lib-catnote">${note}</div>
      ${list.length ? `<div class="lib-grid">
        ${list.map(b => {
          const c = libCatOf(b.cat);
          return `<button class="lib-card" type="button" data-act="go" data-go="#/library/${esc(b.id)}">
            <span class="lib-cv">${libCoverHtml(b)}</span>
            <span class="lib-card-cat">${c.emoji} ${esc(c.label)}</span>
            <b class="lib-card-t">${esc(b.title)}</b>
            <small class="lib-card-a">${esc(b.author)}</small>
          </button>`;
        }).join('')}
      </div>` : ''}
      ${(cat === 'kids' || (cat === 'all' && kids.length)) ? `<div class="lib-kids-sec${cat === 'all' ? ' under' : ''}">${kidsShelfHtml()}</div>` : ''}
      <div class="notice lib-note" style="margin-top:14px">고전·간증·성경해석은 저작권 보호 기간이 지난 퍼블릭 도메인 작품을 바탕으로 빛든말씀이 새로 엮은 글이며, 위인전은 역사적 사실을 바탕으로 새로 쓴 이야기입니다. 삼둥올백 도서관에서 가져온 위인 이야기와 삽화에는 기독교 신앙 내용을 더해 각색했습니다. 성경이야기는 성경 이야기를 바탕으로 빛든말씀이 새로 쓴 자체 창작 동화입니다.</div>`;
  }

  /* 어린이도서 맛보기 화면 — 책을 누르면 앱 안에서 먼저 줄거리를 읽고,
     맨 아래 버튼 하나로 전체 그림책·오디오북 소개 페이지(리틀리)에 이어집니다. */
  /* 도서 상세에만 적용: 선택한 소개·배경·목차만 표시. 기존 본문·읽기·재생 동작 보존. */
  function libDetailTabBar(labels) {
    return `<div class="lib-detail-tabbar" role="tablist" aria-label="도서 정보">${labels.map((label,i) => `<button type="button" role="tab" id="lib-detail-tab-${i}" aria-controls="lib-detail-panel-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-lib-detail-tab="${i}">${esc(label)}</button>`).join('')}</div>`;
  }
  function bindLibDetailTabs() {
    const root = view.querySelector('.lib-detail-compact');
    if (!root) return;
    const tabs = Array.from(root.querySelectorAll('[data-lib-detail-tab]'));
    const panels = Array.from(root.querySelectorAll('[data-lib-detail-panel]'));
    function select(i, focus) {
      if (!tabs[i]) return;
      tabs.forEach((t,j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; });
      panels.forEach(p => { p.hidden = Number(p.dataset.libDetailPanel) !== i; });
      if (focus) tabs[i].focus();
    }
    tabs.forEach((t,i) => {
      t.addEventListener('click', () => select(i, false));
      t.addEventListener('keydown', e => {
        const j = e.key === 'ArrowRight' ? (i+1)%tabs.length : e.key === 'ArrowLeft' ? (i+tabs.length-1)%tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length-1 : -1;
        if (j >= 0) { e.preventDefault(); select(j, true); }
      });
    });
  }

  /* 도서관 공유 — 읽고 있던 책·장만, 3대 앱 공용 공유 시트. 본문/오디오 상태는 변경하지 않음. */
  function libShareButton(id, page, kids = false) {
    const label = kids ? '이 책 공유하기' : page ? '이 장 공유하기' : '이 책 공유하기';
    return `<button class="lib-book-share" type="button" data-act="lib-book-share" data-id="${esc(id)}" data-p="${page || 0}" data-kids="${kids ? '1' : '0'}" aria-label="${label}">${CHART_SHARE_SVG}<span>공유</span></button>`;
  }
  function libOpenBookShare(id, page, isKids) {
    const b = isKids ? kidsBooks().find(x => x.vol === Number(id)) : libById(id);
    if (!b) return;
    const n = !isKids && page ? Math.min(b.pages.length, Math.max(1, Number(page) || 1)) : 0;
    const pg = n ? b.pages[n - 1] : null;
    /* 정보를 공유하는 것이므로 책 전체 본문이나 개인 기록은 전송하지 않습니다. */
    const link = APP_URL + (isKids ? `#/library/kids/${b.vol}` :
      `#/library/${encodeURIComponent(b.id)}${n ? '/read?p=' + n : ''}`);
    const title = `『${b.title}』`;
    const detail = pg ? `${n}장 · ${pg.h}` : '빛든말씀 도서관';
    const description = pg ? `${detail} · 함께 읽고 들어 보세요.` : '빛든말씀에서 함께 읽어 보세요.';
    const text = `${title}\n${description}\n${link}`;
    const buttonTitle = pg ? '이 장 읽기' : '이 책 보기';
    const fallback = 'assets/images/og-share.png?v=20261222';
    const cover = b.cover || fallback;
    let imageUrl;
    try { imageUrl = new URL(cover, APP_URL).href; } catch (e) { imageUrl = new URL(fallback, APP_URL).href; }
    if (!window.BDShare) { shareText(text, { title, link, buttonTitle }); return; }
    let png = null, filePromise = null;
    function picture(src) {
      return new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => {
          try {
            const scale = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight));
            const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(im.naturalWidth * scale));
            cv.height = Math.max(1, Math.round(im.naturalHeight * scale));
            const ctx = cv.getContext('2d');
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
            ctx.drawImage(im, 0, 0, cv.width, cv.height);
            png = cv.toDataURL('image/png');
            cv.toBlob(blob => blob ? resolve(new File([blob], `빛든말씀-${b.title.replace(/[\\/:*?"<>|]/g, '-')}.png`, { type: 'image/png' })) : reject(new Error('cover')), 'image/png');
          } catch (e) { reject(e); }
        };
        im.onerror = reject;
        im.src = src;
      });
    }
    const getFile = () => filePromise || (filePromise = picture(cover).catch(() => picture(fallback)));
    window.BDShare.open({
      title: '도서 공유하기', sub: `${title} · ${detail}`,
      accent: '#FEE500', link,
      card: { title, description, link, buttonTitle, imageUrl },
      getFile,
      photoLabel: '사진으로 보내기',
      photoSub: '표지 사진과 책·장 링크를 보내요',
      photoTitle: title, photoText: text,
      onPhoto: () => {
        const native = window.SMDNative;
        if (!native || typeof native.shareImage !== 'function') return false;
        const send = () => {
          try { if (png && native.shareImage(png.split(',')[1] || '', text)) return; } catch (e) {}
          try { if (typeof native.shareText === 'function' && native.shareText(text)) return; } catch (e) {}
          copyText(text).then(ok => toast(ok ? '링크를 복사했어요' : '공유를 열지 못했어요'));
        };
        if (png) send(); else getFile().then(send, send);
        return true;
      },
      onSave: file => {
        const native = window.SMDNative;
        if (!native || typeof native.saveImage !== 'function') return false;
        try {
          const reader = new FileReader();
          reader.onload = () => {
            try { toast(native.saveImage(String(reader.result || '').split(',')[1] || '', file.name) ? '사진첩에 저장했어요' : '저장하지 못했어요'); }
            catch (e) { toast('저장하지 못했어요'); }
          };
          reader.readAsDataURL(file); return true;
        } catch (e) { return false; }
      },
      toast
    });
    /* 책을 듣는 중 공유 시트가 열린 사이 다음 장으로 넘어가도 닫을 때 이전 장으로 되돌아가지 않도록
       이미 렌더된 현재 장의 URL만 복원합니다. 재생, 정지·시크 기능은 호출하지 않습니다. */
    if (pg) window.addEventListener('popstate', () => {
      const r = parseRoute();
      if (r.p[0] !== 'library' || r.p[1] !== b.id || r.p[2] !== 'read') return;
      const displayed = view.querySelector('.lib-reader-top .lib-book-share');
      if (!displayed || displayed.dataset.id !== b.id) return;
      const p = Number(displayed.dataset.p);
      if (p >= 1 && p <= b.pages.length && p !== Number(r.q.get('p') || 1)) {
        const h = `#/library/${b.id}/read?p=${p}`;
        try { history.replaceState({ view: h }, '', h); } catch (e) {}
      }
    }, { once: true });
  }

  function pageLibraryKids(r, vol) {
    const b = kidsBooks().find(x => x.vol === vol);
    if (!b) { go('#/library?cat=kids'); return; }
    const pv = KIDS_PREVIEW[vol] || { ref: '', syn: '', msg: '', chars: '' };
    view.innerHTML = `
      <div class="lib-rtop lib-dtopbar">
        <button class="icon-btn" type="button" data-act="back" aria-label="뒤로">‹</button>
        <span class="lib-dcrumb">도서관 · 🧸 어린이도서</span>
      </div>
      <div class="lib-detail kid-pv lib-detail-compact">
        <div class="kid-pv-hero">
          <span class="kid-pv-cv"><img src="${esc(b.cover)}" alt="성경 이야기 ${b.vol}권 ${esc(b.title)} 표지"></span>
          <div class="kid-pv-info">
            <span class="kid-pv-vol">빛든강 성경 이야기 ${b.vol}권</span>
            <div class="lib-kid-title-share"><h1>${esc(b.title)}</h1>${libShareButton(b.vol, 0, true)}</div>
            ${pv.ref ? `<p class="kid-pv-ref">📖 ${esc(pv.ref)}</p>` : ''}
            ${b.desc ? `<p class="kid-pv-lead">${esc(b.desc)}</p>` : ''}
            <div class="lib-kid-action"><a class="btn btn-primary kid-pv-btn" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">그림책 · 오디오북 <i>›</i></a></div>
          </div>
        </div>
        ${libDetailTabBar(['이 책에 대하여','한 줄 메시지','등장인물'])}
        <div class="lib-detail-panel" id="lib-detail-panel-0" role="tabpanel" aria-labelledby="lib-detail-tab-0" data-lib-detail-panel="0">
        <section class="card lib-sec kid-pv-syn">
          <p>${esc(pv.syn)}</p>
        </section>
          <p class="kid-pv-note">버튼을 누르면 빛든강 소개 페이지가 새 창으로 열립니다</p>
        </div>
        <div class="lib-detail-panel" id="lib-detail-panel-1" role="tabpanel" aria-labelledby="lib-detail-tab-1" data-lib-detail-panel="1" hidden>
        <section class="card lib-sec kid-pv-msg">
          <p>${esc(pv.msg)}</p>
        </section>
        </div>
        <div class="lib-detail-panel" id="lib-detail-panel-2" role="tabpanel" aria-labelledby="lib-detail-tab-2" data-lib-detail-panel="2" hidden>
        <section class="card lib-sec kid-pv-chars">
          <p>${esc(pv.chars)}</p>
        </section>
        </div>
      </div>`;
    bindLibDetailTabs();
  }

  function pageLibraryDetail(r, id) {
    const b = libById(id);
    if (!b) { go('#/library'); return; }
    const c = libCatOf(b.cat);
    const th = libThemeOf(b);
    view.innerHTML = `
      <div class="lib-rtop lib-dtopbar">
        <button class="icon-btn" type="button" data-act="back" aria-label="뒤로">‹</button>
        <span class="lib-dcrumb">도서관 · ${c.emoji} ${esc(c.label)}</span>
      </div>
      <div class="lib-detail lib-detail-compact">
        <div class="lib-dwrap">
          <span class="lib-dcv">${libCoverHtml(b)}</span>
          <div class="lib-dinfo">
            <h1>${esc(b.title)}</h1>
            ${b.subtitle ? `<p class="lib-dsub">${esc(b.subtitle)}</p>` : ''}
            <p class="lib-dau">${esc(b.author)}</p>
            <p class="lib-dera">${esc(b.era)}</p>
            <div class="lib-dacts">
              <button class="btn btn-primary" type="button" data-act="go" data-go="#/library/${esc(b.id)}/read">▶ 읽기</button>
              <button class="btn" type="button" data-act="lib-audio">🎧 오디오북</button>
            </div>
          </div>
        </div>
        ${libDetailTabBar(['이 책에 대하여','시대적 배경','목차'])}
        <div class="lib-detail-panel" id="lib-detail-panel-0" role="tabpanel" aria-labelledby="lib-detail-tab-0" data-lib-detail-panel="0">
        <section class="card lib-sec">
          <p>${esc(th.sum)}</p>
          ${th.points.length ? `<ul class="lib-pts">${th.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
          ${b.quote ? `<blockquote class="lib-quote"><p>“${esc(b.quote.text)}”</p><cite>— ${esc(b.quote.src)}</cite></blockquote>` : ''}
        </section>
        ${b.faithNote ? `<section class="card lib-sec lib-faith"><h2>✝ 믿음의 발자취</h2><p>${esc(b.faithNote)}</p></section>` : ''}
        ${(b.chars && b.chars.length) ? `<section class="card lib-sec"><h2>주요 인물 <small>${b.chars.length}명</small></h2><ul class="lib-chars">${b.chars.map(x => `<li><b>${esc(x.n)}</b><span>${esc(x.d)}</span></li>`).join('')}</ul></section>` : ''}
        ${(b.words && b.words.length) ? `<section class="card lib-sec"><h2>알아 두면 좋은 말</h2><ul class="lib-words">${b.words.map(w => `<li><b>${esc(w.w)}</b> ${esc(w.m)}</li>`).join('')}</ul></section>` : ''}
        ${b.art ? `<figure class="lib-art"><img src="${esc(b.art)}" alt="${esc(b.title)} 삽화" loading="lazy" decoding="async"></figure>` : ''}
        </div>
        <div class="lib-detail-panel" id="lib-detail-panel-1" role="tabpanel" aria-labelledby="lib-detail-tab-1" data-lib-detail-panel="1" hidden>
        <section class="card lib-sec"><p>${esc(b.eraNote || b.era || '별도 시대적 배경 설명이 없습니다.')}</p></section>
        <section class="card lib-sec lib-src">
          <h2>저작권 · 출처</h2>
          <p><b>원작</b> ${esc(b.orig || '')}</p>
          <p><b>저작권</b> ${esc(b.pd || '')}</p>
          <p><b>수록</b> ${esc(b.src || '')}</p>
        </section>
        </div>
        <div class="lib-detail-panel" id="lib-detail-panel-2" role="tabpanel" aria-labelledby="lib-detail-tab-2" data-lib-detail-panel="2" hidden>
        <section class="card lib-sec">
          <ol class="lib-toc">
            ${b.pages.map((pg, i) => `<li><button type="button" data-act="go" data-go="#/library/${esc(b.id)}/read?p=${i + 1}" data-audiojump="${i}"><i>${i + 1}</i><span>${esc(pg.h)}</span></button></li>`).join('')}
          </ol>
        </section>
        </div>
      </div>`;
    bindLibDetailTabs();
  }

  function pageLibraryRead(r, id) {
    const b = libById(id);
    if (!b) { go('#/library'); return; }
    const total = b.pages.length;
    let i = parseInt(r.q.get('p'), 10);
    if (isNaN(i) || i < 1) i = 1;
    i = Math.min(i, total);
    const idx = i - 1, pg = b.pages[idx], pct = Math.round((i / total) * 100), c = libCatOf(b.cat);
    const figPos = pg.img ? (LIB_FIG_POS[b.id + ':' + idx] || 'left') : '';
    const fig = pg.img ? `<figure class="lib-fig lib-fig--${figPos}"><img src="${esc(pg.img.src)}" alt="${esc(pg.img.alt || pg.h)}" loading="lazy" decoding="async"></figure>` : '';
    /* 2026-12-29 · smd-v2.7.108 — 읽기 화면(쪽)마다 오디오북 듣기 버튼: 지금 보고 있는 이 장부터 재생, 재생 중이면 일시정지 */
    const raOn = libAudioSameBook(b) && LIB_AUDIO.playing && libAudioChapter() === idx;
    view.innerHTML = `
      <div class="lib-rtop lib-reader-top">
        <button class="icon-btn" type="button" data-act="back" aria-label="뒤로">‹</button>
        <div class="lib-rtitle" title="${esc(b.title)}"><b>${esc(b.title)}</b><small>${esc(pg.h)}</small></div>
        ${libShareButton(b.id, i)}
        <div class="lib-rfont">
          <button type="button" class="lib-toc-btn" data-act="lib-toc" aria-label="차례 열기">차례</button>
          <button type="button" data-act="lib-font" data-d="-1" aria-label="글씨 작게">A−</button>
          <button type="button" data-act="lib-font" data-d="1" aria-label="글씨 크게">A＋</button>
        </div>
      </div>
      <div class="lib-prog" role="progressbar" aria-valuemin="1" aria-valuemax="${total}" aria-valuenow="${i}" aria-label="읽기 진행률"><i style="width:${pct}%"></i><span>${pct}%</span></div>
      <article class="card lib-page" style="font-size:${libFont}px">
        ${i === 1 ? '' : `<div class="lib-pmeta">${c.emoji} ${esc(c.label)} · ${esc(b.title)}</div>`}
        <h2>${esc(pg.h)}</h2>
        ${figPos === 'bottom' ? '' : fig}
        <div class="lib-ptext">${(pg.p || []).map(x => `<p>${esc(x)}</p>`).join('')}</div>
        ${figPos === 'bottom' ? fig : ''}
        <div class="lib-pnum" aria-hidden="true"><span>${i}</span></div>
        ${idx === total - 1 ? `<div class="lib-end"><b>— 끝 —</b><p>『${esc(b.title)}』를 끝까지 읽었습니다. 수고하셨습니다.</p></div>` : ''}
      </article>
      <div class="lib-rtools lib-rtools-listen">
        <button class="lib-listen-btn${raOn ? ' on' : ''}" id="libReadAudio" type="button" data-act="lib-read-audio" aria-pressed="${raOn ? 'true' : 'false'}" aria-label="${raOn ? '오디오북 일시정지' : i + '장 오디오북 듣기'}">
          <span class="lib-listen-main" id="libReadAudioMain">${raOn ? '❚❚ 일시정지' : '🎧 오디오북 듣기'}</span>
          <small class="lib-listen-sub" id="libReadAudioSub">${raOn ? `${i}장 재생 중` : `이 ${i}장부터 재생`}</small>
        </button>
      </div>
      <div class="lib-rtools lib-rtools-nav">
        <button class="btn btn-sm lib-navarrow" type="button" data-act="lib-page" data-p="${i - 1}" ${i <= 1 ? 'disabled' : ''} aria-label="이전 장">◀ 이전 장</button>
        <button class="btn btn-sm btn-primary lib-navarrow lib-navarrow-next" type="button" data-act="lib-page" data-p="${i + 1}" ${i >= total ? 'disabled' : ''} aria-label="다음 장">다음 장 ▶</button>
      </div>
      <div class="lib-rtools lib-rtools2">
        <button class="btn btn-sm" type="button" data-act="go" data-go="#/library/${esc(b.id)}">${idx === total - 1 ? '책 정보로' : '책 정보 · 목차'}</button>
      </div>
      <p class="lib-note">책을 다시 열면 1쪽부터 시작해요. A−/A+로 글씨 크기를 조절하고, ‹ 로 책 정보에 돌아갑니다.</p>`;
  }

  /* ── 도서관 오디오북 (2026-12-26 · smd-v2.7.65) ─────────────────────
     명찰 【 노래 】 [🎧 오디오북 듣기] 버튼 하나로 책 한 권을 글자 그대로 읽어 줍니다.
     · 앱 전체(body)에 <audio id="libAudio"> 하나만 두고, 다른 탭·다른 방으로 옮겨도 계속 재생합니다.
     · 첫 탭 안에서(사용자 제스처 안에서 동기적으로) 곧바로 play() — 1탭 즉시 재생.
     · 낭독처럼 구글 한국어 음성 조각(≤170자)을 이어 붙여 재생하고, 실패하면 서비스워커 프록시로 한 번 더 시도합니다. */
  /* 2026-12-29 · smd-v2.7.107 — b.audio(단일 MP3 오디오북)가 있으면 글자 TTS 대신 그 파일을 재생합니다.
     지금은 『천로역정』(lib-pilgrim) 한 권만 해당하며 chapters 로 장 이동(⏮⏭)을 합니다. */
  /* 2026-12-29 · smd-v2.7.110 — 앱(vc21+)에서는 MP3 오디오북도 네이티브 재생 큐(playQueue)로 재생 → 삼성 상단 미디어 카드.
     native/natIdx/natPos/natDur/natCount/natState/natTimer/natCmdAt/natExpect/natExpectAt/natEnded 는 그 네이티브 큐 연동용 상태입니다. */
  const LIB_AUDIO = { b: null, page: 0, segs: [], si: 0, playing: false, el: null, proxyTried: false, failN: 0, file: false, chIdx: 0, resumeSeg: false, startCh: null, pendingSeek: null,
    native: false, natIdx: -1, natPos: 0, natDur: 0, natCount: 0, natState: '', natTimer: null, natCmdAt: 0, natExpect: -1, natExpectAt: 0, natEnded: false };
  function libAudioEl() {
    let a = document.getElementById('libAudio');
    if (!a) {
      a = document.createElement('audio');
      a.id = 'libAudio';
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      a.style.display = 'none';
      /* 2026-12-27 · smd-v2.7.69 — 알림창·잠금화면 미디어 카드(삼성 상단 미디어 플레이어) 진행바 */
      /* 2026-12-29 · smd-v2.7.108 — 읽기 화면에서 고른 장(시작 지점)부터 재생되도록 메타데이터 때 위치를 잡습니다 */
      a.addEventListener('loadedmetadata', () => {
        if (!LIB_AUDIO.b || LIB_AUDIO.native) return;
        let applied = false;
        if (LIB_AUDIO.pendingSeek != null) {
          const ps = LIB_AUDIO.pendingSeek; LIB_AUDIO.pendingSeek = null;
          try { if (Math.abs(a.currentTime - ps) > 0.05) a.currentTime = ps; } catch (e) {}
          applied = true;
        }
        libAudioMediaPos();
        if (LIB_AUDIO.file && !applied) libAudioFileTick();
      });
      a.addEventListener('timeupdate', () => { if (LIB_AUDIO.playing && !LIB_AUDIO.native) { libAudioMediaPos(); if (LIB_AUDIO.file) libAudioFileTick(); } });
      a.addEventListener('seeked', () => { if (LIB_AUDIO.b && LIB_AUDIO.file && !LIB_AUDIO.native) { libAudioMediaPos(); libAudioFileTick(); } });
      document.body.appendChild(a);
    }
    LIB_AUDIO.el = a;
    return a;
  }
  /* ── 2026-12-29 · smd-v2.7.108 — 도서관 오디오북 ↔ 읽기 화면 자동 연동 ──
     · 오디오 장이 바뀌면(MP3 타임스탬프·TTS 장 완료·⏮⏭·시크) 그 책 읽기 화면을 보고 있을 때만 같은 장으로 넘깁니다.
     · 다른 탭에 있을 때는 화면을 끌고 오지 않고, 다시 읽기 화면에 들어오면 현재 재생 장으로 맞춥니다. */
  function libReadState() {
    const r = parseRoute();
    if (r.p[0] !== 'library' || r.p[2] !== 'read' || !r.p[1]) return null;
    const b = libById(r.p[1]); if (!b) return null;
    let i = parseInt(r.q.get('p'), 10); if (isNaN(i) || i < 1) i = 1;
    i = Math.min(i, b.pages.length);
    return { id: b.id, idx: i - 1, b };
  }
  function libAudioChapter() {
    const a = LIB_AUDIO;
    if (!a.b) return -1;
    if (a.native) return a.chIdx;   /* v2.7.110 — 네이티브 큐 재생 중에는 큐의 장 번호 */
    if (a.file) return libAudioFileChapter();
    const seg = a.segs[a.si];
    return seg ? seg.p : a.page;
  }
  function libAudioSameBook(b) {
    const a = LIB_AUDIO;
    return !!(b && a.b && a.b.id === b.id && (a.file || a.segs.length));
  }
  function libAudioSegIndex(segs, pageIdx) {
    let i = segs.findIndex(x => x.p >= pageIdx);
    if (i < 0) i = Math.max(0, segs.length - 1);
    return i;
  }
  function libAudioFollowReader(ci) {
    const a = LIB_AUDIO; if (!a.b || ci == null || ci < 0) return;
    const s = libReadState();
    if (!s || s.id !== a.b.id || s.idx === ci) return;
    libSetPage(ci + 1);   /* replaceState + render + 맨 위로 */
  }
  function libAudioReaderBtnSync() {
    const btn = document.getElementById('libReadAudio'); if (!btn) return;
    const s = libReadState(); if (!s) return;
    const a = LIB_AUDIO;
    const on = libAudioSameBook(s.b) && a.playing && libAudioChapter() === s.idx;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? '오디오북 일시정지' : (s.idx + 1) + '장 오디오북 듣기');
    const m = document.getElementById('libReadAudioMain');
    if (m) m.textContent = on ? '❚❚ 일시정지' : '🎧 오디오북 듣기';
    const sub = document.getElementById('libReadAudioSub');
    if (sub) sub.textContent = on ? `${s.idx + 1}장 재생 중` : `이 ${s.idx + 1}장부터 재생`;
  }
  function libAudioJumpToPage(idx, resume) {
    const a = LIB_AUDIO; if (!a.b) return false;
    const n = Math.max(0, Math.min(a.b.pages.length - 1, idx | 0));
    if (a.native) {
      /* v2.7.110 — 네이티브 큐: 그 장 아이템으로 큐를 다시 시작(재생 중이면 이어서 재생, 멈춤이면 멈춘 채로) */
      const wantPlay = !!(resume || a.playing);
      if (n !== a.chIdx || !libAudioNativeIsOurs()) libAudioNativeGoto(n, wantPlay);
      else if (resume && !a.playing) libAudioToggle();
      else { libAudioBarSync(); libAudioReaderBtnSync(); }
      return true;
    }
    if (a.file) {
      const ch = (a.b.audio && a.b.audio.chapters) || [];
      const el = libAudioEl();
      try { el.currentTime = ch[n] || 0; } catch (e) {}
      a.chIdx = n; a.page = n;
      libAudioBarSync();
      libAudioMediaSync(a.playing ? 'playing' : 'paused');
      if (resume && !a.playing) libAudioToggle();
      return true;
    }
    a.page = n;
    a.segs = libAudioSegs(a.b, 0);
    if (!a.segs.length) return false;
    a.si = libAudioSegIndex(a.segs, n);
    a.page = a.segs[a.si].p;
    if (a.playing) libAudioSegPlay();
    else { a.resumeSeg = true; libAudioBarSync(); libAudioMediaSync('paused'); }
    if (resume && !a.playing) libAudioToggle();
    return true;
  }
  /* ── 도서관 오디오북 Media Session (2026-12-27 · smd-v2.7.69) ────────────
     성경 낭독과 같은 방식으로 navigator.mediaSession 에 제목·글(표지)·진행바·이전/다음·일시정지를 등록합니다.
     → 잠금화면·알림창의 미디어 카드에서도 도서관 오디오북을 보이고 조작할 수 있습니다. */
  let libMediaBound = false;
  function libAudioMediaBind() {
    if (!ttsMediaOk()) return;
    /* 성경 재생이 같은 핸들러를 가져갔을 수 있으므로 부를 때마다 도서관 핸들러로 다시 붙입니다 */
    libMediaBound = true;
    const set = (act, fn) => { try { navigator.mediaSession.setActionHandler(act, fn); } catch (e) {} };
    set('play', () => { if (LIB_AUDIO.b && !LIB_AUDIO.playing) libAudioToggle(); });
    set('pause', () => { if (LIB_AUDIO.b && LIB_AUDIO.playing) libAudioToggle(); });
    set('stop', () => { if (LIB_AUDIO.b) libAudioStop(); });
    set('previoustrack', () => { if (LIB_AUDIO.b) libAudioPage(-1); });
    set('nexttrack', () => { if (LIB_AUDIO.b) libAudioPage(1); });
    set('seekbackward', e => libAudioMediaSeekBy(-((e && e.seekOffset) || 10)));
    set('seekforward', e => libAudioMediaSeekBy((e && e.seekOffset) || 10));
    set('seekto', e => { if (e && typeof e.seekTime === 'number') libAudioMediaSeek(e.seekTime); });
  }
  function libAudioMediaPos() {
    if (!ttsMediaOk() || !LIB_AUDIO.b || LIB_AUDIO.native) return;
    try {
      const el = LIB_AUDIO.el || document.getElementById('libAudio');
      const dur = el && isFinite(el.duration) ? el.duration : 0;
      const pos = el && isFinite(el.currentTime) ? el.currentTime : 0;
      if (dur > 0.2) navigator.mediaSession.setPositionState({ duration: dur, position: Math.min(Math.max(0, pos), dur), playbackRate: 1 });
    } catch (e) {}
  }
  function libAudioMediaSeek(t) {
    const el = LIB_AUDIO.el || document.getElementById('libAudio');
    if (!el || !isFinite(t)) return;
    const dur = isFinite(el.duration) ? el.duration : 0;
    if (!(dur > 0)) return;
    try { el.currentTime = Math.max(0, Math.min(dur - 0.2, t)); } catch (e) {}
    libAudioMediaPos();
    if (LIB_AUDIO.file) libAudioFileTick();   /* 시크로 장이 바뀌면 바·화면도 함께 */
  }
  function libAudioMediaSeekBy(delta) {
    const el = LIB_AUDIO.el || document.getElementById('libAudio');
    if (!el || !isFinite(el.currentTime)) return;
    libAudioMediaSeek(el.currentTime + delta);
  }
  function libAudioMediaSync(state) {
    if (!ttsMediaOk() || !LIB_AUDIO.b || LIB_AUDIO.native) return;   /* v2.7.110 — 네이티브 큐 재생 중에는 서비스의 MediaSession 이 카드를 맡습니다 */
    try {
      libAudioMediaBind();
      const b = LIB_AUDIO.b;
      const ci = LIB_AUDIO.file ? libAudioFileChapter() : (LIB_AUDIO.segs[LIB_AUDIO.si] || { p: LIB_AUDIO.page }).p;
      const h = (b.pages[ci] && b.pages[ci].h) || '';
      const title = `${b.title} · ${h}`;
      const cur = navigator.mediaSession.metadata;
      if (!cur || cur.title !== title) {
        if (typeof MediaMetadata === 'function') {
          const art = [];
          if (b.cover) art.push({ src: b.cover, sizes: '800x1200', type: 'image/jpeg' });
          art.push({ src: 'assets/images/icon-512.png', sizes: '512x512', type: 'image/png' });
          navigator.mediaSession.metadata = new MediaMetadata({ title: title, artist: '빛든말씀', album: `도서관 · ${b.title}`, artwork: art });
        }
      }
      if (state) navigator.mediaSession.playbackState = state;
      libAudioMediaPos();
    } catch (e) {}
  }
  function libAudioMediaClear() {
    if (!ttsMediaOk()) return;
    smdMediaResetAll();
  }
  function libAudioSegs(b, fromPage) {
    const out = [];
    for (let i = fromPage; i < b.pages.length; i++) {
      const pg = b.pages[i];
      [pg.h].concat(pg.p || []).forEach(t => {
        const s = String(t || '').replace(/\s+/g, ' ').trim();
        if (!s) return;
        ttsChunks(s).forEach(ch => out.push({ p: i, text: ch }));
      });
    }
    return out;
  }
  /* 2026-12-29 · smd-v2.7.107 — MP3 오디오북(파일 모드): 지금 재생 위치가 몇 장인지 chapters 로 계산합니다 */
  function libAudioFileChapter() {
    const a = LIB_AUDIO; if (!a.b || !a.b.audio) return 0;
    if (a.native) return a.chIdx;
    const el = a.el || document.getElementById('libAudio');
    /* 대기 중인 탐색은 화면만 목표 장으로 유지; 오디오는 장 경계에서 다시 탐색하지 않습니다. */
    if (a.pendingSeek != null || (el && el.seeking)) return a.chIdx;
    const t = el && isFinite(el.currentTime) ? el.currentTime : 0;
    const ch = a.b.audio.chapters || [];
    let i = 0;
    for (let k = 0; k < ch.length; k++) if (t >= ch[k]) i = k;
    return Math.min(Math.max(0, i), Math.max(0, a.b.pages.length - 1));
  }
  function libAudioNowLabel() {
    const a = LIB_AUDIO; if (!a.b) return '';
    const idx = a.native ? a.chIdx : (a.file ? libAudioFileChapter() : (a.segs[a.si] || { p: a.page }).p);
    const h = (a.b.pages[idx] && a.b.pages[idx].h) || '';
    return `${h} · ${idx + 1}/${a.b.pages.length}장`;
  }
  function libAudioFileTick() {
    const a = LIB_AUDIO; if (!a.file || !a.b || a.native) return;
    if (a.pendingSeek != null || (a.el && a.el.seeking)) return;
    const ci = libAudioFileChapter();
    if (ci !== a.chIdx) {
      a.chIdx = ci;
      libAudioBarSync();
      libAudioMediaSync(a.playing ? 'playing' : 'paused');
      libAudioFollowReader(ci);   /* 그 책 읽기 화면을 보고 있을 때만 그 장으로 자동 넘김 */
    }
  }
  function libAudioBarHtml() {
    const a = LIB_AUDIO; if (!a.b) return '';
    return `<div class="la-bar" id="laBar" role="group" aria-label="도서관 오디오북">
      <div class="la-info"><b id="laTitle">${esc(a.b.title)}</b><small id="laNow">${esc(libAudioNowLabel())}</small></div>
      <div class="la-ctrls">
        <button type="button" class="la-btn" data-act="la-page" data-d="-1" aria-label="이전 장">⏮</button>
        <button type="button" class="la-btn la-play" id="laPlay" data-act="la-toggle" aria-label="일시정지">${a.playing ? '❚❚' : '▶'}</button>
        <button type="button" class="la-btn" data-act="la-page" data-d="1" aria-label="다음 장">⏭</button>
        <button type="button" class="la-btn la-x" data-act="la-stop" aria-label="오디오북 끄기">✕</button>
      </div>
    </div>`;
  }
  function libAudioBarSync() {
    const a = LIB_AUDIO;
    let bar = document.getElementById('laBar');
    if (!a.b) { if (bar) bar.remove(); document.body.classList.remove('with-la'); return; }
    if (!bar) { const w = document.createElement('div'); w.innerHTML = libAudioBarHtml(); document.body.appendChild(w.firstElementChild); bar = document.getElementById('laBar'); }
    const ttl = document.getElementById('laTitle'); if (ttl) ttl.textContent = a.b.title;   /* 다른 책으로 바꿔 들을 때 바 제목도 새 책으로 */
    const now = document.getElementById('laNow'); if (now) now.textContent = libAudioNowLabel();
    const btn = document.getElementById('laPlay');
    if (btn) { btn.textContent = a.playing ? '❚❚' : '▶'; btn.setAttribute('aria-label', a.playing ? '일시정지' : '이어 듣기'); }
    document.body.classList.add('with-la');
    libAudioReaderBtnSync();
  }
  function libAudioSegPlay() {
    const a = LIB_AUDIO;
    const seg = a.segs[a.si];
    if (!seg) { libAudioStop(); return; }
    a.resumeSeg = false;
    const el = libAudioEl();
    /* 2026-12-27 · smd-v2.7.69 — 이 시도가 아직 최신인지 표시. 다음 조각·프록시 폴백으로 src 를 바꿀 때
       앞선 play() 가 AbortError 로 거절돼도 "멈춤"으로 착각해 재생을 끄지 않게 합니다. */
    const tk = a.segTk = (a.segTk || 0) + 1;
    a.proxyTried = false;
    el.referrerPolicy = 'no-referrer';
    try { el.removeAttribute('crossorigin'); } catch (e) {}
    try { el.onended = null; el.onerror = null; } catch (e) {}
    el.src = ttsVoiceUrl(seg.text);
    try { el.playbackRate = 1; } catch (e) {}
    el.onended = () => {
      /* 이전 조각의 지연 종료 이벤트는 새 조각에 적용하지 않는다. */
      if (tk !== LIB_AUDIO.segTk || !LIB_AUDIO.playing || !el.ended) return;
      a.failN = 0;
      const prevP = seg.p;
      LIB_AUDIO.si++;
      const nx = LIB_AUDIO.segs[LIB_AUDIO.si];
      if (nx) LIB_AUDIO.page = nx.p;
      libAudioBarSync();
      if (nx && nx.p !== prevP) libAudioFollowReader(nx.p);   /* TTS 장 완료 → 다음 장 화면으로 자동 넘김 */
      libAudioSegPlay();
    };
    el.onerror = () => {
      if (tk !== LIB_AUDIO.segTk || !LIB_AUDIO.playing) return;
      if (!a.proxyTried) {
        a.proxyTried = true;
        el.src = 'tts?q=' + encodeURIComponent(seg.text);
        try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
        return;
      }
      a.failN = (a.failN || 0) + 1;
      if (a.failN <= 2) { setTimeout(() => {
        if (tk === LIB_AUDIO.segTk && LIB_AUDIO.playing && !LIB_AUDIO.file && LIB_AUDIO.segs[LIB_AUDIO.si] === seg && el.error) libAudioSegPlay();
      }, 700 * a.failN); return; }
      a.playing = false; libAudioBarSync(); toast('오디오북을 불러오지 못했어요 · 연결을 확인해 주세요', 3200);
    };
    let pr = null;
    try { pr = el.play(); } catch (e) { a.playing = false; libAudioBarSync(); toast('재생을 시작하지 못했어요', 2600); return; }
    if (pr && pr.catch) pr.catch((e) => {
      if (tk !== LIB_AUDIO.segTk || !LIB_AUDIO.playing) return;
      if (e && e.name === 'AbortError') return;   /* 다음 조각·폴백으로 src 가 바뀌며 생긴 정상 거절 — 재생은 계속됩니다 */
      a.playing = false; libAudioBarSync(); toast('재생(▶)을 한 번 눌러 이어서 들을 수 있습니다', 3000);
    });
    libAudioBarSync();
    libAudioMediaSync('playing');
  }
  /* 2026-12-29 · smd-v2.7.107 — MP3 오디오북(파일 모드) 재생: R2 Worker 프록시의 단일 MP3를 <audio> 하나로 재생합니다 */
  function libAudioFilePlay() {
    const a = LIB_AUDIO; if (!a.b || !a.b.audio) return;
    const el = libAudioEl();
    const tk = a.segTk = (a.segTk || 0) + 1;
    /* 2026-12-29 · smd-v2.7.108 — 읽기 화면에서 고른 장(startCh)이 있으면 그 장 시작 지점으로 바로 이어 듣습니다 */
    const st = Math.max(0, Math.min(a.b.pages.length - 1, (a.startCh != null ? a.startCh : (a.page || 0))));
    a.chIdx = st; a.startCh = null; a.resumeSeg = false;
    el.referrerPolicy = 'origin';   /* R2 Worker 프록시에 Referer(origin) 전송 */
    try { el.crossOrigin = 'anonymous'; } catch (e) {}   /* Chromium 은 <audio> referrerpolicy 를 무시해 Origin 헤더로 통과 */
    try { delete el.dataset.corsFallback; } catch (e) {}
    try { el.onended = null; el.onerror = null; } catch (e) {}
    el.src = AUDIO_CDN + a.b.audio.src + '?v=' + (a.b.audio.v || 1);
    const t0 = st > 0 ? (((a.b.audio.chapters || [])[st]) || 0) : 0;
    a.pendingSeek = st > 0 ? t0 : null;
    if (st > 0) { try { el.currentTime = t0; } catch (e) {} }
    try { el.playbackRate = 1; } catch (e) {}
    el.onended = () => {
      if (tk !== a.segTk || !a.file || !a.b) return;
      a.playing = false;
      libAudioBarSync();
      /* 2027-01-01 — 전 장 재생이 끝나면 카드도 내립니다(재생 버튼으로 다시 들을 수 있게 바는 그대로) */
      libAudioMediaClear();
    };
    el.onerror = () => {
      if (tk !== a.segTk || !a.playing) return;
      /* CORS 미디어를 막는 브라우저면 crossorigin 없이 한 번 더 시도(Worker <audio> 미디어 예외) */
      if (el.crossOrigin && !el.dataset.corsFallback) {
        el.dataset.corsFallback = '1';
        try { el.removeAttribute('crossorigin'); } catch (e) {}
        el.src = AUDIO_CDN + a.b.audio.src + '?v=' + (a.b.audio.v || 1);
        if (st > 0) { a.pendingSeek = t0; try { el.currentTime = t0; } catch (e) {} }
        try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
        return;
      }
      a.playing = false; libAudioBarSync();
      toast('오디오북을 불러오지 못했어요 · 연결을 확인해 주세요', 3200);
    };
    let pr = null;
    try { pr = el.play(); } catch (e) { a.playing = false; libAudioBarSync(); toast('재생을 시작하지 못했어요', 2600); return; }
    if (pr && pr.catch) pr.catch((e) => {
      if (tk !== a.segTk || !a.playing) return;
      if (e && e.name === 'AbortError') return;
      a.playing = false; libAudioBarSync(); toast('재생(▶)을 한 번 눌러 이어서 들을 수 있습니다', 3000);
    });
    libAudioBarSync();
    libAudioMediaSync('playing');
  }
  function libAudioStart(b, page) {
    const a = LIB_AUDIO;
    const pg = Math.max(0, Math.min(b.pages.length - 1, (typeof page === 'number' && page >= 0) ? page : 0));
    /* 2026-12-29 · smd-v2.7.108 — 같은 책을 듣던 세션이 있으면 그대로 이어 듣고(장이 다르면 그 장으로 옮겨) 재생합니다 */
    if (a.b && a.b.id === b.id && (a.file || a.segs.length)) {
      if (a.playing) { libAudioBarSync(); return; }
      const ci = libAudioChapter();
      if (ci !== pg) libAudioJumpToPage(pg, false);
      else if (!a.native) { const el = libAudioEl(); if (a.file && el && el.ended) libAudioJumpToPage(pg, false); }
      libAudioToggle();
      return;
    }
    if (TTS.playing) { try { ttsStop(false, true); } catch (e) {} }
    /* 2026-12-29 · smd-v2.7.107 — b.audio 가 있으면 단일 MP3 오디오북으로 재생(『천로역정』) */
    if (b.audio) {
      /* 2026-12-29 · smd-v2.7.110 — 앱(vc21+)에서는 도서관 MP3 도 네이티브 재생 큐(playQueue)로 재생해
         다른 앱·화면 꺼짐에서도 삼성 상단 미디어 카드가 남게 합니다. 웹/구버전 앱은 아래 <audio> 경로 그대로. */
      if (nativeNarrOk() && libAudioNativeStart(b, pg)) return;
      a.file = true; a.b = b; a.page = pg; a.si = 0; a.playing = true; a.failN = 0; a.segs = []; a.resumeSeg = false;
      a.startCh = pg; a.pendingSeek = null;
      libAudioFilePlay();
      return;
    }
    a.file = false;
    if (a.native) libAudioStop();   /* v2.7.110 — 네이티브 큐로 듣던 소리를 끄고 글자 TTS 책으로 전환 */
    a.b = b; a.page = pg; a.si = 0; a.playing = true; a.failN = 0; a.resumeSeg = false;
    a.startCh = null; a.pendingSeek = null;
    a.segs = libAudioSegs(b, 0);   /* 뒤로 ⏮ 도 되도록 전권 조각을 만들어 두고 시작 장으로 이동 */
    if (!a.segs.length) { toast('이 책에는 읽을 글이 없어요', 2400); a.b = null; return; }
    a.si = libAudioSegIndex(a.segs, pg);
    a.page = a.segs[a.si].p;
    libAudioSegPlay();
  }
  function libAudioToggle() {
    const a = LIB_AUDIO; if (!a.b) return;
    if (a.native) { libAudioNativeToggle(); return; }
    const el = libAudioEl();
    if (a.playing) { a.playing = false; try { el.pause(); } catch (e) {} libAudioBarSync(); libAudioMediaSync('paused'); return; }
    a.playing = true;
    if (a.file) {
      if (el.ended) { const ch = (a.b.audio && a.b.audio.chapters) || []; const ci = Math.max(0, Math.min(ch.length - 1, a.chIdx || 0)); try { el.currentTime = ch[ci] || 0; } catch (e) {} }
      let pr = null;
      try { pr = el.play(); } catch (e) { a.playing = false; libAudioBarSync(); return; }
      if (pr && pr.catch) pr.catch((e) => { if (e && e.name === 'AbortError') return; a.playing = false; libAudioBarSync(); toast('재생(▶)을 한 번 눌러 이어서 들을 수 있습니다', 3000); });
      libAudioBarSync();
      libAudioMediaSync('playing');
      return;
    }
    if (a.resumeSeg) { a.resumeSeg = false; libAudioSegPlay(); libAudioBarSync(); libAudioMediaSync('playing'); return; }   /* 일시정지 중 장을 옮긴 뒤 ▶ — 새 장 첫 조각부터 */
    if (el.src && el.currentTime > 0 && !el.ended) {
      const tk = a.segTk;
      const retry = e => { if (tk === a.segTk && a.playing && !a.file && (!e || e.name !== 'AbortError')) libAudioSegPlay(); };
      try { const p = el.play(); if (p && p.catch) p.catch(retry); } catch (e) { retry(e); }
      libAudioBarSync();
      libAudioMediaSync('playing');
    } else if (el.ended) {
      const prev = a.segs[a.si];
      const nx = a.segs[++a.si];
      if (nx) { a.page = nx.p; if (prev && nx.p !== prev.p) libAudioFollowReader(nx.p); }
      libAudioSegPlay();
    } else libAudioSegPlay();
  }
  function libAudioPage(dir) {
    const a = LIB_AUDIO; if (!a.b) return;
    if (a.native) {
      /* v2.7.110 — 네이티브 큐: ⏮⏭ = 이전 장/다음 장 아이템으로 (보고 있는 읽기 화면도 함께) */
      const cur = a.chIdx;
      const np = Math.max(0, Math.min(libAudioNativeCount(a.b) - 1, cur + dir));
      if (np !== cur) { libAudioNativeGoto(np, a.playing); libAudioFollowReader(np); }
      else { libAudioBarSync(); libAudioReaderBtnSync(); }
      return;
    }
    if (a.file) {
      /* MP3 오디오북: ⏮⏭ = 이전 장 / 다음 장 시작 지점으로 이동 (+ 보고 있는 읽기 화면도 함께 넘김) */
      const cur = libAudioFileChapter();
      const np = Math.max(0, Math.min(a.b.pages.length - 1, cur + dir));
      if (np !== cur) {
        libAudioJumpToPage(np, false);
        libAudioFollowReader(np);
        return;
      }
      libAudioBarSync();
      libAudioMediaSync(a.playing ? 'playing' : 'paused');
      return;
    }
    const seg = a.segs[a.si] || { p: a.page };
    const np = Math.max(0, Math.min(a.b.pages.length - 1, seg.p + dir));
    const idx = libAudioSegIndex(a.segs, np);
    a.si = idx; a.page = a.segs[idx] ? a.segs[idx].p : np;
    if (a.playing) libAudioSegPlay(); else { a.resumeSeg = true; libAudioBarSync(); libAudioMediaSync('paused'); }
    libAudioFollowReader(np);
  }
  function libAudioStop() {
    const a = LIB_AUDIO;
    if (a.native) libAudioNativeStop();   /* v2.7.110 — 네이티브 큐 정지(서비스·카드 내림) */
    a.playing = false;
    a.segTk = (a.segTk || 0) + 1;   /* 대기 중인 조각 콜백 무효화 */
    try {
      const el = a.el || document.getElementById('libAudio');
      if (el) { el.onended = null; el.onerror = null; el.pause(); try { el.currentTime = 0; } catch (e) {} el.removeAttribute('src'); el.load(); }
    } catch (e) {}
    a.b = null; a.segs = []; a.si = 0; a.file = false; a.chIdx = 0; a.resumeSeg = false; a.startCh = null; a.pendingSeek = null;
    const bar = document.getElementById('laBar'); if (bar) bar.remove();
    document.body.classList.remove('with-la');
    libAudioMediaClear();
    libAudioReaderBtnSync();
  }

  /* ── 도서관 오디오북 ↔ 네이티브 재생 큐 (2026-12-29 · smd-v2.7.110) ──────────
     앱(vc21+, window.AndroidMediaService.playQueue)에서는 도서관 오디오드라마 MP3 도
     성경 낭독과 같은 네이티브 재생 큐(MediaPlaybackService)로 재생합니다.
     → 다른 앱으로 넘어가거나 화면이 꺼져도 삼성 상단 미디어 카드가 남고, 카드의 ⏮/▶❚❚/⏭ 도 동작합니다.
     · 오디오드라마는 한 MP3 안에 chapters[] 타임스탬프로 장이 나뉘어 있어서, 큐 아이템을 '장' 단위로 만듭니다
       (모든 아이템 URL 은 같은 MP3 — 재생 위치는 posMs·seekQueue 로 맞춥니다).
     · 화면 제목·부제 = `{책 제목} · {장 제목}` / `빛든말씀 도서관` (네이티브 알림·미디어세션 제목).
     · 웹·Chrome·구버전 앱(playQueue 없음)은 기존 <audio id="libAudio"> + mediaSession 경로를 그대로 씁니다. */
  const LIB_NAT_GRACE = 900;   /* playQueue·nextTrack 명령 직후 늦게 읽힌 스냅숏으로 같은 명령을 되풀이하지 않는 유예(ms) */
  function libAudioNativeSvc() {
    const n = (typeof window !== 'undefined') ? window.AndroidMediaService : null;
    return (n && typeof n.playQueue === 'function') ? n : null;
  }
  function libAudioNativeSnap() {
    try {
      const n = window.AndroidMediaService;
      if (!n || typeof n.queueState !== 'function') return null;
      const s = n.queueState();
      return typeof s === 'string' ? JSON.parse(s) : (s || null);
    } catch (e) { return null; }
  }
  function libAudioNativeIsOurs() {
    const a = LIB_AUDIO; if (!a.native || !a.b) return false;
    const s = libAudioNativeSnap();
    return !!(s && s.active && (!s.b || s.b === a.b.id));
  }
  function libAudioNativeChs(b) { return (b && b.audio && b.audio.chapters) || []; }
  function libAudioNativeCount(b) {
    if (!b) return 0;
    const chs = libAudioNativeChs(b);
    return Math.max(1, Math.min(b.pages.length, chs.length || b.pages.length));
  }
  function libAudioNativeUrl(b) { return AUDIO_CDN + b.audio.src + '?v=' + (b.audio.v || 1); }
  function libAudioNativeItems(b) {
    const n = libAudioNativeCount(b), url = libAudioNativeUrl(b);
    const items = [];
    for (let k = 0; k < n; k++) {
      const h = (b.pages[k] && b.pages[k].h) || '';
      items.push({ b: b.id, c: k + 1, t: h ? `${b.title} · ${h}` : b.title, s: '빛든말씀 도서관', u: url });
    }
    return items;
  }
  function libAudioNativeChapterAt(b, sec) {
    const chs = libAudioNativeChs(b), n = libAudioNativeCount(b);
    let i = 0;
    for (let k = 0; k < n; k++) if (sec >= (chs[k] || 0)) i = k;
    return Math.max(0, Math.min(i, n - 1));
  }
  function libAudioNativePayload(b, k, posSec) {
    return { items: libAudioNativeItems(b), idx: k, posMs: Math.max(0, Math.round((posSec || 0) * 1000)), rate: 1, autoNext: false, bgm: false };
  }
  function libAudioNativeElStop() {
    try {
      const el = document.getElementById('libAudio');
      if (el) { el.onended = null; el.onerror = null; el.pause(); el.removeAttribute('src'); el.load(); }
    } catch (e) {}
  }
  function libAudioNativeTimer(on) {
    const a = LIB_AUDIO;
    if (on) {
      if (!a.natTimer) a.natTimer = setInterval(() => { try { libAudioNativeTick(); } catch (e) {} }, 250);
    } else if (a.natTimer) { clearInterval(a.natTimer); a.natTimer = null; }
  }
  function libAudioNativeStart(b, page) {
    const svc = libAudioNativeSvc();
    if (!svc || !b || !b.audio) return false;
    const a = LIB_AUDIO;
    const n = libAudioNativeCount(b), chs = libAudioNativeChs(b);
    const k = Math.max(0, Math.min(n - 1, (page | 0)));
    const pos = chs[k] || 0;
    libAudioNativeElStop();
    const now = Date.now();
    a.segTk = (a.segTk || 0) + 1;
    a.native = true; a.file = true; a.b = b; a.page = k; a.chIdx = k; a.si = 0; a.segs = [];
    a.playing = true; a.resumeSeg = false; a.startCh = null; a.pendingSeek = null; a.failN = 0;
    a.natIdx = k; a.natPos = pos; a.natDur = b.audio.dur || 0; a.natCount = n; a.natState = 'preparing';
    a.natCmdAt = now; a.natExpect = k; a.natExpectAt = now; a.natEnded = false;
    try { svc.playQueue(JSON.stringify(libAudioNativePayload(b, k, pos))); }
    catch (e) { a.native = false; a.playing = false; a.b = null; a.file = false; a.natExpect = -1; return false; }
    libAudioNativeTimer(true);
    libAudioBarSync();
    libAudioReaderBtnSync();
    return true;
  }
  function libAudioNativeFinish() {
    const a = LIB_AUDIO; if (!a.b || a.natEnded) return;
    libAudioNativeTimer(false);
    a.playing = false; a.natEnded = true; a.natState = 'ended';
    libAudioBarSync();
    libAudioReaderBtnSync();
    try { if (typeof libAudioMediaClear === 'function') libAudioMediaClear(); } catch (e) {}
    toast(`『${a.b.title}』 오디오북을 끝까지 들었습니다`, 3200);
  }
  function libAudioNativeDetach() {
    const a = LIB_AUDIO;
    libAudioNativeTimer(false);
    a.native = false; a.playing = false; a.b = null; a.segs = []; a.si = 0; a.file = false; a.chIdx = 0; a.page = 0;
    a.resumeSeg = false; a.startCh = null; a.pendingSeek = null;
    a.natIdx = -1; a.natPos = 0; a.natDur = 0; a.natCount = 0; a.natState = ''; a.natExpect = -1; a.natEnded = false;
    const bar = document.getElementById('laBar'); if (bar) bar.remove();
    document.body.classList.remove('with-la');
    libAudioMediaClear();
    libAudioReaderBtnSync();
  }
  function libAudioNativeStop() {
    const a = LIB_AUDIO;
    libAudioNativeTimer(false);
    try { const svc = libAudioNativeSvc(); if (svc && typeof svc.stopQueue === 'function') svc.stopQueue(); } catch (e) {}
    a.native = false; a.natEnded = false; a.natState = 'stopped'; a.natExpect = -1;
  }
  /* 그 장 아이템으로 큐를 다시 시작(장 선택·읽기 화면 이동). wantPlay=false 면 준비만 하고 일시정지 */
  function libAudioNativeGoto(k, wantPlay) {
    const a = LIB_AUDIO; if (!a.b) return;
    const svc = libAudioNativeSvc(); if (!svc) return;
    k = Math.max(0, Math.min(libAudioNativeCount(a.b) - 1, k | 0));
    const pos = libAudioNativeChs(a.b)[k] || 0;
    const now = Date.now();
    a.natCmdAt = now; a.natExpect = k; a.natExpectAt = now; a.natIdx = k; a.chIdx = k; a.page = k;
    a.natState = 'preparing'; a.natEnded = false; a.playing = !!wantPlay;
    try {
      svc.playQueue(JSON.stringify(libAudioNativePayload(a.b, k, pos)));
      if (!wantPlay && typeof svc.pauseQueue === 'function') svc.pauseQueue();
    } catch (e) {}
    libAudioNativeTimer(true);
    libAudioBarSync();
    libAudioReaderBtnSync();
  }
  function libAudioNativeToggle() {
    const a = LIB_AUDIO; if (!a.b) return;
    const svc = libAudioNativeSvc(); if (!svc) return;
    if (a.playing) {
      a.playing = false; a.natState = 'paused';
      try { svc.pauseQueue(); } catch (e) {}
      libAudioBarSync(); libAudioReaderBtnSync();
      return;
    }
    const s = libAudioNativeSnap();
    if (s && s.active && (!s.b || s.b === a.b.id)) {
      a.playing = true; a.natState = 'preparing';
      try { svc.resumeQueue(); } catch (e) {}
      libAudioBarSync(); libAudioReaderBtnSync();
      return;
    }
    /* 끝까지 듣거나 서비스가 내려간 뒤 ▶ — 지금 장 처음부터 다시 큐를 시작 */
    libAudioNativeStart(a.b, a.chIdx);
  }
  function libAudioNativeTick() {
    const a = LIB_AUDIO;
    if (!a.native || !a.b) { libAudioNativeTimer(false); return; }
    const s = libAudioNativeSnap();
    if (!s) return;
    if (!s.active) {
      if (a.natEnded) return;
      if ((s.state || '') === 'ended') { libAudioNativeFinish(); return; }
      /* 사용자가 카드 ✕ 로 정지했거나 다른 재생이 큐를 가져감 */
      libAudioNativeDetach();
      return;
    }
    if (s.b && s.b !== a.b.id) { libAudioNativeDetach(); return; }
    libAudioNativeApply(s);
  }
  function libAudioNativeApply(s) {
    const a = LIB_AUDIO; if (!a.b || !a.native) return;
    const n = libAudioNativeCount(a.b);
    const idx = (typeof s.idx === 'number' && s.idx >= 0 && s.idx < n) ? s.idx : 0;
    const pos = (typeof s.posMs === 'number' && s.posMs >= 0) ? s.posMs / 1000 : (a.natPos || 0);
    const st = s.state || '';
    const wasPlaying = a.playing, wasCh = a.chIdx;
    a.natPos = pos;
    if (s.durMs > 0) a.natDur = s.durMs / 1000;
    if (s.count) a.natCount = s.count;
    const playingNow = (st === 'playing') || (st === 'preparing' && wasPlaying);
    a.playing = playingNow;
    a.natState = st;
    let inFlight = false;
    if (a.natExpect >= 0) {
      if (idx === a.natExpect) a.natExpect = -1;
      else if (Date.now() - (a.natExpectAt || 0) < 5000) inFlight = true;
      else a.natExpect = -1;
    }
    const busy = inFlight || (Date.now() - (a.natCmdAt || 0)) < LIB_NAT_GRACE;
    if (!busy) {
      /* 모든 장은 같은 한 MP3. 자연스러운 장 경계에서는 재생기를 건드리지 않고
         시각 표시만 갱신한다. nextTrack + seekQueue 는 같은 파일을 다시 열어
         앞부분 재생/되감김/멈춤을 만들 수 있다. 네이티브 자동 큐 반복도 끈다. */
      if (idx !== a.natIdx) {
        /* 잠금화면의 명시적 이전/다음 버튼만 실제 장 이동.
           큐의 물리 인덱스와 현재 듣는 논리 장은 다를 수 있다. */
        const dest = Math.max(0, Math.min(n - 1, wasCh + idx - a.natIdx));
        libAudioNativeGoto(dest, playingNow);
      } else {
        a.chIdx = libAudioNativeChapterAt(a.b, pos);
      }
    }
    if (a.chIdx !== wasCh) {
      a.page = a.chIdx;
      libAudioBarSync();
      libAudioFollowReader(a.chIdx);
    } else if (playingNow !== wasPlaying) {
      libAudioBarSync();
    }
    if (playingNow !== wasPlaying || a.chIdx !== wasCh) libAudioReaderBtnSync();
  }
  /* 네이티브 큐 이벤트(window.__smdNativeEvent) 중 도서관 몫을 먼저 가로채 처리. 처리했으면 true */
  function libAudioNativeOnEvent(e) {
    const a = LIB_AUDIO;
    if (!a.native || !a.b) return false;
    const id = a.b.id;
    if (e.b && e.b !== id) { libAudioNativeDetach(); return false; }   /* 성경 낭독 등 다른 큐가 서비스를 가져감 */
    const s = libAudioNativeSnap();
    if (s && s.active && s.b && s.b !== id) { libAudioNativeDetach(); return false; }
    if (e.type === 'queueEnded') { libAudioNativeFinish(); return true; }
    if (e.type === 'error') {
      libAudioNativeDetach();
      toast('오디오북을 불러오지 못했어요 · 연결을 확인해 주세요', 3200);
      return true;
    }
    if (e.type === 'ended') { libAudioNativeTick(); return true; }
    /* sync · track 등 — 스냅숏을 바로 읽어 장·재생 상태를 맞춘다 */
    if (s && s.active) libAudioNativeApply(s); else libAudioNativeTick();
    return true;
  }

  /* 리더 안쪽 '차례' 시트 — 어느 쪽에서든 책 제목·차례를 열어 장을 바로 고릅니다. */
  function openLibTocSheet(id) {
    const b = libById(id);
    if (!b) return;
    let cur = 1;
    try {
      const rr = parseRoute();
      if (rr.p[1] && rr.p[2] === 'read') cur = Math.min(b.pages.length, Math.max(1, parseInt(rr.q.get('p'), 10) || 1));
    } catch (e) {}
    openSheet(`
      <div class="sheet-grab"></div>
      <button class="sheet-close" type="button" data-sheet-close aria-label="닫기">✕</button>
      <h2>『${esc(b.title)}』 · 차례</h2>
      <p class="sub">${b.subtitle ? esc(b.subtitle) + ' · ' : ''}${esc(b.author)}</p>
      <ol class="lib-toc lib-toc-sheet">
        ${b.pages.map((pg, k) => `<li><button type="button" class="${k + 1 === cur ? 'cur' : ''}" data-act="go" data-go="#/library/${esc(b.id)}/read?p=${k + 1}" data-audiojump="${k}" data-close="1"><i>${k + 1}</i><span>${esc(pg.h)}</span></button></li>`).join('')}
      </ol>
      <div class="today-actions">
        <button class="btn btn-sm" type="button" data-act="go" data-go="#/library/${esc(b.id)}" data-close="1">책 정보로</button>
        <button class="btn btn-sm" type="button" data-act="go" data-go="#/library/${esc(b.id)}/read?p=${cur}" data-close="1">지금 쪽으로</button>
      </div>
    `);
  }

  /* 페이지 넘김은 history를 쌓지 않습니다(replaceState) — 그래서 ‹ 를 한 번 누르면 곧바로 책 정보로 돌아갑니다. */
  function libSetPage(p) {
    const r = parseRoute();
    const id = r.p[1];
    const b = libById(id);
    if (!b) return;
    p = Math.min(Math.max(1, p), b.pages.length);
    const hash = `#/library/${id}/read?p=${p}`;
    try { history.replaceState({ view: hash }, '', hash); } catch (e) { location.hash = hash; }
    lastRouteKey = null;
    render();
    window.scrollTo(0, 0);
  }

  /* 2026-12-29 · smd-v2.7.108 — 다른 앱·잠금화면에 다녀와도 그 책 읽기 화면을 보고 있으면 현재 재생 장에 맞춥니다 */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (LIB_AUDIO.native) { libAudioNativeTick(); return; }   /* v2.7.110 — 네이티브 큐 상태를 다시 읽어 화면을 맞춥니다 */
    if (!LIB_AUDIO.b || !LIB_AUDIO.playing) return;
    if (LIB_AUDIO.file) libAudioFileTick();
    const ci = libAudioChapter();
    if (ci >= 0) libAudioFollowReader(ci);
    libAudioReaderBtnSync();
  });

  document.addEventListener('play', e => {
    const a = e.target;
    if (TTS.playing && a && /^(AUDIO|VIDEO)$/.test(a.tagName || '') && a !== TTS.audio && a !== TTS_BGM.el && a !== TTS.pre) ttsStop(false, true);
  }, true);

  function render() {
    const r = parseRoute();
    /* 2026-12-29 · smd-v2.7.108 — 이 책 오디오가 재생 중일 때 그 책 읽기 화면으로 돌아오면 현재 재생 장으로 화면을 맞춥니다
       (다른 탭에 있을 때는 강제로 옮기지 않고, 돌아왔을 때만 맞춥니다) */
    if (r.p[0] === 'library' && r.p[2] === 'read' && r.p[1] && typeof LIB_AUDIO !== 'undefined' && LIB_AUDIO.b && LIB_AUDIO.b.id === r.p[1] && LIB_AUDIO.playing && (LIB_AUDIO.file || LIB_AUDIO.segs.length)) {
      const lb = libById(r.p[1]);
      if (lb) {
        const ai = libAudioChapter();
        let cur = parseInt(r.q.get('p'), 10); if (isNaN(cur) || cur < 1) cur = 1;
        cur = Math.min(cur, lb.pages.length);
        if (ai >= 0 && ai < lb.pages.length && ai !== cur - 1) {
          const h = '#/library/' + lb.id + '/read?p=' + (ai + 1);
          r.q.set('p', String(ai + 1));
          try { history.replaceState({ view: h }, '', h); } catch (e) {}
        }
      }
    }
    if ((r.p[0] || 'home') !== 'bible') {
      renderToken++; // cancel a pending reader view, not its audio session
      if (!TTS.playing) { ttsBgmStop(); ttsMediaSessionClear(); }
    }
    ttsSyncLayout(); ttsSyncNow();
    /* 성경 화면을 떠나면 그 장의 읽던 시간을 정리(8초 넘게 봤으면 읽은 장으로) */
    if ((r.p[0] || 'home') !== 'bible' && RD.b) leaveReadSession(null);
    const rk = r.p.join('/') + '?' + r.q.toString();
    if (rk !== lastRouteKey) { lastRouteKey = rk; window.scrollTo(0, 0); }
    setTab(r.p);
    const key = r.p[0] || 'home';
    /* 성경 읽기 화면은 66권 전권 순백(#FFFFFF) 배경 — 읽는 화면일 때만 body.reading */
    document.body.classList.toggle('reading', key === 'bible');
    document.body.classList.toggle('lib-reading', key === 'library');
    document.body.classList.toggle('lib-reader', key === 'library' && r.p[2] === 'read');
    /* 2026-12-29 · smd-v2.7.105 — 통독표(#/plan/chart)는 앱 머리·발을 덮는 한 화면, 통독 탭(#/plan)은 v2 간격 */
    const planChart = key === 'plan' && r.p[1] === 'chart';
    document.body.classList.toggle('chart-open', planChart);
    document.body.classList.toggle('plan-v2', key === 'plan' && !planChart && (r.q.get('t') || 'read') === 'read');
    /* 2026-12-29 · smd-v2.7.114 — 기도 탭(#/prayer) 초슬림: 맨 위 신앙 달력 헤더 한 줄 + 바로 입력칸 + 바로 달력 */
    document.body.classList.toggle('prayer-v2', key === 'prayer');
    if (key !== 'home' && typeof stopHomeBookRoll === 'function') stopHomeBookRoll();
    try {
      if (key === 'home' || !key) {
        ensureStatic().then(() => { if (parseRoute().p[0] === (r.p[0])) pageHome(); });
        view.innerHTML = `<div class="empty">말씀을 준비하고 있습니다…</div>`;
      } else if (key === 'bible') pageBible(r);
      else if (key === 'plan') {
        if (r.p[1] === 'chart') {
          pagePlanChart();
        } else {
          ensureStatic().then(() => {
            if (!MOODS) return;
            pagePlan(r);
          });
          view.innerHTML = `<div class="empty">불러오는 중…</div>`;
        }
      } else if (key === 'prayer') pagePrayer();
      else if (key === 'mission') pageMission(r);
      else if (key === 'praise') pagePraise();
      else if (key === 'share') pageShare(r);
      else if (key === 'news') pageNews(r);
      else if (key === 'me') pageMe(r);
      else if (key === 'search') pageSearch();
      else if (key === 'practice') pagePractice();
      else if (key === 'library') pageLibrary(r);
      else if (key === 'study') { history.replaceState({ view: '#/library' }, '', '#/library'); pageLibrary({ p: ['library'], q: new URLSearchParams('') }); }
      else if (key === 'quiz') pageQuiz();
      else if (key === 'card') pageCard(r);
      else pageHome();
    } catch (err) {
      view.innerHTML = `<div class="card"><b>화면을 그리지 못했습니다.</b><p style="font-size:.85rem">${esc(err.message)}</p></div>`;
    }
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sheetStack.length) { e.preventDefault(); closeSheet(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest) {
      const el = e.target.closest('[role="button"][data-act]');
      if (el && !/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName)) {
        e.preventDefault();
        el.click();
      }
    }
  });

  /* 안드로이드 네이티브 TTS 콜백 */
  window.__ttsDone = () => { if (TTS.playing) ttsNextVerse(); };
  window.__ttsError = () => { if (TTS.playing) ttsWatchdog(ttsEstimate(TTS.verses[TTS.idx] || '')); };

  applyFont();
  bgmSyncBtn();  /* 음악은 앱을 열 때 켜지 않습니다 — 위쪽 ♪ [음악감상] 을 눌렀을 때만 재생 */
  /* 2026-12-27 · smd-v2.7.70 — 대표님 핀셋 지침(#93567) · 부팅 기록 정리
     · 새로고침(state 에 우리 기록이 남아 있음) → 쌓인 화면 기록 그대로 둔다
     · 시트(또는 공유 시트)를 연 채 새로고침 → 사라진 시트의 빈 기록 칸을 history.back() 으로 걷어 낸다
     · 새 부팅 → 첫 칸(base)은 홈. #/bible/… 같은 딥링크 주소로 바로 열었어도 뒤로 한 번이면 홈으로 온다 */
  (function bootHistory() {
    try {
      const cur = history.state;
      const h = location.hash || '#/home';
      if (cur && cur.view) { if (cur.view !== h) history.replaceState({ view: h }, '', h); return; }
      if (cur && (cur.sheet || cur.bdsheet)) { history.back(); return; }
      const top = (h.replace(/^#\/?/, '').split('?')[0].split('/')[0] || 'home');
      history.replaceState({ view: '#/home', base: 1 }, '', '#/home');
      if (top !== 'home') history.pushState({ view: h }, '', h);
    } catch (e) {}
  })();
  render();
  /* 처음 쓰는 기기(별명이 아직 없는 기기)면 별명 등록 창을 한 번 띄우고,
     기존 사용자(localStorage에 기록이 있는 기기)에게는 다시 묻지 않습니다. */
  if (!S.nickSet) {
    let already = false;
    try { already = sessionStorage.getItem('smd.welcome.done') === '1'; } catch (e) {}
    if (!already) setTimeout(openWelcome, 60);
  }
  ensureStatic().catch(() => {});
  // 상단바 높이 → 성경 읽기 상단 고정 위치
  const setTopH = () => {
    const h = $('#topbar');
    if (h) document.documentElement.style.setProperty('--topbar-h', h.getBoundingClientRect().height + 'px');
  };
  setTopH();
  window.addEventListener('resize', setTopH);
  /* 서비스워커 자동 업데이트 — 2026-12-23 · smd-v2.7.42
     앱을 열 때와 앞으로 돌아올 때(visibilitychange) 새 버전을 확인하고,
     새 서비스워커가 활성화(controllerchange)되면 한 번만 자동 새로고침합니다. */
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const hadController = !!navigator.serviceWorker.controller;   /* 첫 설치(제어 없음) 때는 자동 새로고침 안 함 */
    let reloading = false;
    let pendingAudioReload = false;
    let lastCheck = 0;
    let regP = null;
    /* 2026-12-27 · smd-v2.7.69 — 듣는 중(성경 낭독·도서관 오디오북)에 새 버전이 와도 소리를 끊지 않습니다 */
    const libListening = () => !!(TTS.playing || LIB_AUDIO.playing || document.hidden);
    const reloadUpdatedApp = () => {
      if (!hadController || reloading) return;
      if (libListening()) { pendingAudioReload = true; return; }
      pendingAudioReload = false;
      try {
        const last = +(sessionStorage.getItem('smd.sw.reloaded') || 0);
        if (Date.now() - last < 10000) return;                    /* 10초 안 재발동은 무시 → 새로고침 루프 방지 */
        sessionStorage.setItem('smd.sw.reloaded', String(Date.now()));
      } catch (e) {}
      reloading = true;
      location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', reloadUpdatedApp);
    /* 새 서비스워커(sw.js)가 활성화될 때 "지금 소리를 듣는 중인가?" 를 묻습니다 — 듣는 중이면 그 창의 자동 새로고침을 잠시 미룹니다 */
    navigator.serviceWorker.addEventListener('message', e => {
      const d = e.data || {};
      if (d.type !== 'smd-sw-busy?') return;
      const busy = libListening();
      if (busy) pendingAudioReload = true;
      try { if (e.ports && e.ports[0]) e.ports[0].postMessage({ playing: busy }); } catch (err) {}
    });
    // Do not interrupt a listening session, including when unlocking the phone.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && pendingAudioReload && !libListening()) reloadUpdatedApp();
    });
    const swUpdate = force => {
      if (!regP) return;
      const now = Date.now();
      if (!force && now - lastCheck < 60000) return;              /* 1분 안에는 다시 확인하지 않음(과도한 폴링 금지) */
      lastCheck = now;
      regP.then(reg => {
        if (!reg) return;
        try { reg.update().catch(() => {}); } catch (e) {}
      }).catch(() => {});
    };
    window.addEventListener('load', () => {
      regP = navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => null);
      swUpdate(true);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') swUpdate(false);
    });
  }
})();
