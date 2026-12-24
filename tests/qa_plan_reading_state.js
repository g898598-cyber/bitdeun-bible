const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../assets/js/app.js'),'utf8');
const window={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/js/books.js'),'utf8'),{window});
const BOOKS=window.SMD_BOOKS,BMAP=Object.fromEntries(BOOKS.map(x=>[x.id,x]));const S={plan:{},read:{}};const isRead=(b,c)=>!!S.read[b+'.'+c],esc=String;
const block=src.slice(src.indexOf('  function planReadingOrder()'),src.indexOf('  /* ── 기도 · 신앙 달력'));
const {planReadingSummary,planRead,planReadingOrder}=new Function('BOOKS','BMAP','S','isRead','esc',block+';return {planReadingSummary,planRead,planReadingOrder};')(BOOKS,BMAP,S,isRead,esc);
function check(cond,name){assert(cond,name);console.log('PASS '+name)}
let x=planReadingSummary('ot-first');check(x.total===1189&&x.done===0&&x.next.b==='gen'&&x.next.c===1&&x.top.length===0,'empty starts Genesis 1');
x=planReadingSummary('nt-first');check(x.next.b==='mat'&&x.next.c===1,'NT starts Matthew 1');
S.read={'gen.1':'2026-12-24','gen.2':'2026-12-23','gen.3':'2026-12-22','psa.1':'2026-12-22','psa.2':'2026-12-20','mat.1':'2026-12-24','mat.2':'2026-12-24'};
x=planReadingSummary('ot-first');check(x.done===7&&x.next.c===4&&x.next.b==='gen','cumulative existing dates remain');check(x.top.map(r=>r.b).join(',')==='gen,psa,mat','top three sorted by read count');check(x.top[0].pct===6&&x.top[1].pct===1.3&&x.top[2].pct===7.1,'accurate percentages');check(x.top[1].unread===3,'book first unread');
x=planReadingSummary('nt-first');check(x.done===7&&x.next.b==='mat'&&x.next.c===3,'changing order preserves all recorded chapters');
S.plan.order='nt-first';check(planReadingOrder()==='nt-first'&&planRead().includes('#/bible/mat/3'),'saved order and main link');check(planRead().includes('#/bible/gen/4')&&planRead().includes('#/bible/psa/3'),'book links');check(!planRead().includes('read-toggle'),'no manual check control');
S.read['gen.5']='2026-12-24';x=planReadingSummary('ot-first');check(x.next.c===4,'does not skip unread gaps');
S.read['bad.999']='2026-12-24';check(planReadingSummary('ot-first').done===8,'invalid records excluded');
for(let b of BOOKS.filter(x=>x.testament==='new'))for(let i=1;i<=b.chapters;i++)S.read[b.id+'.'+i]='2026-12-25';x=planReadingSummary('nt-first');check(x.next.b==='gen'&&x.next.c===4,'NT complete continues unread OT');
for(let b of BOOKS)for(let i=1;i<=b.chapters;i++)S.read[b.id+'.'+i]='2026-12-26';x=planReadingSummary('ot-first');check(x.done===1189&&x.pct===100&&x.next===null,'whole Bible completes 100%');check(x.top.every(r=>r.pct===100&&r.unread===null),'fully read books complete');check((planRead().match(/role="progressbar"/g)||[]).length===3,'max three progress bars');check(planRead().includes('성경 1독 완료!'),'completion view');
console.log('ALL PASS');