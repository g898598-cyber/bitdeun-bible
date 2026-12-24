const fs=require('fs'), vm=require('vm'), assert=require('assert');
const src=fs.readFileSync(require('path').join(__dirname,'../assets/js/app.js'),'utf8');
const block=src.slice(src.indexOf('  const TTS = {'),src.indexOf('  function openTtsSettings()'));
let log=[],els=new Map(),listeners={},swevents={},route='#/bible/psa/1',reloads=0,now=100000,timers=new Map(),timerId=10;
function elem(tag){
 let o={tagName:tag,style:{},dataset:{},classList:{add(){},remove(){},toggle(){}},attrs:{},textContent:'',addEventListener(){},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return k==='src'?this.src:this.attrs[k]},removeAttribute(k){if(k==='src')this.src=''; if(k==='crossorigin')this.crossOrigin=''; delete this.attrs[k]},appendChild(){}};
 if(tag==='audio'){
 Object.assign(o,{paused:true,ended:false,currentTime:0,duration:120,readyState:0,volume:1,muted:false,pause(){log.push(['pause',this.id]);this.paused=true},load(){log.push(['load',this.id,this.src]);this.ended=false;this.paused=true;this.readyState=0;this.currentTime=0},play(){log.push(['play',this.id,this.src]);this.ended=false; if(this.id==='ttsBgmAudio')this.paused=false; // narration remains pending until mocked event
 return Promise.resolve()}})
 }
 return o;
}
const host=elem('div'), bar=elem('div'), play=elem('button');
els.set('ttsHost',host);els.set('ttsBar',bar);els.set('ttsPlay',play);
const doc={hidden:false,visibilityState:'visible',body:{classList:{add(){},remove(){},toggle(){}},appendChild(a){if(a.id)els.set(a.id,a)}},getElementById:id=>els.get(id)||null,createElement:elem,querySelector:()=>null,addEventListener(k,f){(listeners[k]??=[]).push(f)}};
const bridge={};for(const k of ['start','update','pause','resume','stop'])bridge[k]=(...a)=>log.push(['native',k,...a]);
const ms={metadata:null,playbackState:'none',setActionHandler(k,f){this[k]=f},setPositionState(){}};
const storage={getItem(){return null},setItem(){}};
const c={window:{AndroidMediaService:bridge,addEventListener(){}},document:doc,navigator:{mediaSession:ms,serviceWorker:{controller:{},addEventListener(k,f){swevents[k]=f}}},location:{protocol:'https:',reload(){reloads++}},sessionStorage:storage,localStorage:storage,MediaMetadata:function(o){Object.assign(this,o)},S:{ttsAuto:true,lastRead:{b:'psa',c:1},trans:'kr'},BGM:{el:null,want:false,mutedBy:{}},save(){},bgmSyncBtn(){},parseRoute(){return {p:route.replace(/^#\//,'').split('/'),q:{toString:()=>''}};},Date:{now:()=>now},BMAP:{psa:{name:'시편',chapters:150},rut:{name:'룻기',chapters:4}},BOOKS:[{id:'psa',name:'시편'},{id:'rut',name:'룻기'}],bookCache:{rut:{chapters:[['x','y'],['z','w']]}},$:s=>els.get(s.slice(1))||null,$$:()=>[],pad:n=>String(n).padStart(2,'0'),esc:s=>String(s),bgmPause(){},bgmResume(){},toast(){},recordRead(){},go(s){route=s},bsbAudioUrl(){return ''},setInterval(){return 1},clearInterval(){},setTimeout(f,ms){const id=++timerId;timers.set(id,{f,ms});return id},clearTimeout(id){timers.delete(id)},console};
vm.createContext(c);
vm.runInContext(block+'\nwindow.state=TTS;',c);
let t=c.window.state;
const run=s=>vm.runInContext(s,c);
function check(b,m){assert(b,m);console.log('PASS '+m)}
run("mountTts('psa',1,['test'],false);ttsStart()");
check(t.playing&&log.some(x=>x[0]==='native'&&x[1]==='start'),'explicit play starts native foreground session');
const a=t.audio; a.paused=false;a.readyState=4;a.onplaying();
doc.hidden=true;doc.visibilityState='hidden';
a.ended=true;a.paused=true;a.onended();
check(t.playing&&t.c===2&&route==='#/bible/psa/2','hidden chapter end starts next chapter');
check(t.audio===a&&a.src.includes('psa_002'),'same audio object and next source');
let p=log.filter(x=>x[0]==='native'&&x[1]==='pause').length;
run("mountTts('psa',2,['test'],false)");
check(t.playing&&t.c===2&&a.paused===true,'pending playback survives async reader render');
check(log.filter(x=>x[0]==='native'&&x[1]==='pause').length===p,'no Android service pause while buffering');
a.paused=false;a.readyState=4;a.onplaying();
run("mountTts('psa',2,['test'],false)");
check(t.playing&&t.audio===a&&t.c===2,'same chapter rerender does not stop playback');
a.ended=true;a.paused=true;a.onended();
check(t.c===3&&t.playing,'second hidden chapter advances once');
run("mountTts('psa',3,['test'],false);ttsStop()");
check(!t.playing&&ms.playbackState==='paused','explicit pause stops autoplay');
if(a.onended)a.onended();
check(t.c===3&&!t.playing,'late ended cannot advance after pause');
if(a.onplaying)a.onplaying();
check(ms.playbackState==='paused','stale playing event cannot restart native session');
c.window.__smdMediaAction('play');
check(t.playing&&ms.playbackState==='playing','lockscreen play resumes');
c.window.__smdMediaAction('stop');
check(!t.playing&&log.some(x=>x[0]==='native'&&x[1]==='stop'),'lockscreen stop releases service');
route='#/bible/psa/150';run("mountTts('psa',150,['test'],false);ttsStart()");
a.ended=true;a.paused=true;a.onended();check(!t.playing&&t.c===150,'end of book retains original stop behavior');
route='#/bible/rut/1';run("mountTts('rut',1,['x','y'],false);ttsStart();");
check(t.playing&&!t.drama,'verse speech mode begins');
a.ended=true;a.paused=true;a.onended();
check(t.idx===1,'verse advances');
a.ended=true;a.paused=true;a.onended();check(t.c===2&&t.playing,'verse mode crosses chapter');
t.idx=1;t.baseSec=4;
run("mountTts('rut',2,['z','w'],false)");
check(t.idx===1&&t.baseSec===4&&t.playing,'async render preserves already advancing verse');

// The live render() is exercised with a lightweight, media-free UI stub.
Object.assign(c,{RD:{b:null},renderToken:0,lastRouteKey:null,view:{innerHTML:''},setTab(){},pagePraise(){},pagePrayer(){},stopHomeBookRoll(){}});
c.window.scrollTo=()=>{};c.document.body.classList.toggle=()=>{};
const renderBlock=src.slice(src.indexOf('  function render() {'),src.indexOf("  document.addEventListener('keydown'",src.indexOf('  function render() {')));
vm.runInContext(renderBlock,c);
route='#/praise';run('render()');check(t.playing&&t.b==='rut'&&t.c===2&&!host.hidden,'praise menu browsing keeps current narration and player');
// do not load any real data or audio during mock verification.
run('ttsStop(false,true)');
route='#/bible/psa/1';run("mountTts('psa',1,['test'],false);ttsStart()");
a.paused=false;a.currentTime=1;now+=1000;run('ttsNarrationObserve()');
check(log.some(x=>x[0]==='play'&&x[1]==='ttsBgmAudio'),'music starts only after narrative progress');
route='#/prayer';run('render()');check(t.playing&&!host.hidden,'prayer menu keeps player');
a.ended=true;a.paused=true;a.onended();check(t.playing&&t.c===2&&route==='#/prayer','chapter continues without changing other menu');
a.paused=false;a.ended=false;a.currentTime=0;now+=3100;run('ttsNarrationObserve()');check(t.guard.waiting&&run('TTS_BGM.el.paused'),'narration stall pauses BGM');
now+=5000;run('ttsNarrationObserve()');check(t.retryTimer&&t.playing&&t.c===2,'retry requested for same chapter, not advancing');
let retry=timers.get(t.retryTimer);retry.f();a.paused=false;a.currentTime=.5;now+=1000;run('ttsNarrationObserve()');check(t.playing&&t.guard.started&&!t.guard.waiting,'successful retry restores verified playback');
a.paused=true;run('ttsNarrationObserve()');check(!t.playing&&!t.retryTimer&&host.hidden,'actual pause treated as focus loss; never retries');
route='#/bible/psa/2';run("mountTts('psa',2,['test'],false);ttsStart()");
a.paused=false;a.currentTime=1;now+=1000;run('ttsNarrationObserve()');c.window.__smdMediaAction('focusloss');check(!t.playing&&!t.retryTimer,'native focus loss explicitly stops guard');
run('ttsStart()');
a.paused=false;a.currentTime=0;now+=9000;run('ttsNarrationObserve()');
const obsolete=timers.get(t.retryTimer);check(!!obsolete,'stalled retry queued');run('ttsStop(false,true)');run('ttsStart()');const activeToken=t.token;obsolete.f();check(t.token===activeToken,'old retry cannot affect new playback session');
a.paused=false;a.currentTime=0;
for(let i=0;i<3;i++){now+=9000;run('ttsNarrationObserve()');check(t.retryTimer>0,'bounded retry '+(i+1));let job=timers.get(t.retryTimer);job.f();a.paused=false;a.currentTime=0;}
now+=9000;run('ttsNarrationObserve()');check(!t.playing&&!t.retryTimer&&run('TTS_BGM.el.paused'),'retry cap stops both streams');
run('ttsStart()');a.paused=false;a.currentTime=1;now+=1000;run('ttsNarrationObserve()');
const sw=src.slice(src.indexOf("  if ('serviceWorker' in navigator && location.protocol"),src.lastIndexOf('})();'));
vm.runInContext(sw,c);swevents.controllerchange();check(reloads===0,'service-worker update does not reload while background listening');
doc.hidden=false;doc.visibilityState='visible';for(const f of listeners.visibilitychange)f();check(reloads===0,'unlock does not reload while listening');
run('ttsStop()');for(const f of listeners.visibilitychange)f();check(reloads===1,'reload allowed only after pause, visible');
console.log('ALL PASS (mocked media and native bridge; no actual phone/audio)');
