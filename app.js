/* 1 vagy 0? – igaz/hamis gyakorló
   Animációs technikák (YouTube-tutorialok alapján):
   - View Transitions API képernyőváltáshoz (Kevin Powell: same-document view transitions)
   - Egérkövető "spotlight" kártyafény CSS változókkal (Hyperplexed)
   - Betűkeverő "scramble" szöveg-effekt (Hyperplexed)
   - 3D kártyaforgatás rotateY + backface-visibility (Net Ninja / egghead flip card)
   - Húzható, elhajítható kvízkártya (GSAP draggable quiz cards ötlet, pointer eventekkel)
   - GSAP timeline/stagger az eredményképernyőn
   - Saját konfetti részecskerendszer sebesség + csillapítás + gravitáció modellel (varun.ca)
*/
(() => {
const Q = window.QUESTIONS.map((q, i) => ({ ...q, id: i, key: hash(q.q) }));
const $ = s => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EXAM_N = 24, EXAM_SEC = 600;

function hash(s){let h=5381;for(const c of s)h=(h*33)^c.charCodeAt(0);return (h>>>0).toString(36)}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
function norm(s){return s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}

/* ---------- storage (best effort) ---------- */
const store = {
  get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch{return d}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
};
let wrong = store.get('szar_wrong', {}); // key -> number of correct answers since last miss
const saveWrong = () => store.set('szar_wrong', wrong);
function markWrong(q){wrong[q.key]=0;saveWrong()}
function markRight(q){if(q.key in wrong){wrong[q.key]++; if(wrong[q.key]>=2) delete wrong[q.key]; saveWrong()}}
const wrongList = () => Q.filter(q => q.key in wrong);
let hist = store.get('szar_hist', {}); // key -> {n, c, r: last results "1"/"0"}
function record(q,ok){const h=hist[q.key]||{n:0,c:0,r:''};h.n++;if(ok)h.c++;h.r=(h.r+(ok?'1':'0')).slice(-3);hist[q.key]=h;store.set('szar_hist',hist)}
const lastOk = q => { const h=hist[q.key]; return h ? h.r.slice(-1)==='1' : null };

/* haptics + sound (WebAudio blips, off by default) */
const buzz = p => { try{ navigator.vibrate && navigator.vibrate(p) }catch{} };
let soundOn = store.get('szar_sound', false), actx=null;
function blip(ok){
  if(!soundOn) return;
  try{
    actx = actx || new (window.AudioContext||window.webkitAudioContext)();
    const t=actx.currentTime, o=actx.createOscillator(), g=actx.createGain();
    o.type=ok?'triangle':'square'; o.frequency.setValueAtTime(ok?660:220,t);
    if(ok) o.frequency.exponentialRampToValueAtTime(990,t+.12); else o.frequency.exponentialRampToValueAtTime(140,t+.22);
    g.gain.setValueAtTime(ok?.12:.07,t); g.gain.exponentialRampToValueAtTime(.0001,t+(ok?.25:.3));
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t+.32);
  }catch{}
}
const canHover = matchMedia('(hover:hover) and (pointer:fine)').matches;

/* ---------- screens with View Transitions ---------- */
function show(id){
  const swap = () => {
    document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('is-active', s.id===id));
    window.scrollTo(0,0);
  };
  if (document.startViewTransition && !reduce) document.startViewTransition(swap); else swap();
}

/* ---------- scramble text ---------- */
const GLYPHS = '01ABCDEFGHIJKLMNOPRSTUVZÁÉÍÓÖŐÚÜŰ';
function scramble(el, finalText, delay=0){
  if (reduce){el.textContent=finalText;return}
  let frame=0; const total=finalText.length*3+14;
  setTimeout(function tick(){
    el.textContent = [...finalText].map((ch,i)=>{
      if (ch===' '||ch==='?') return ch;
      return frame > i*3+8 ? ch : GLYPHS[Math.random()*GLYPHS.length|0];
    }).join('');
    if (++frame <= total) requestAnimationFrame(tick);
  }, delay);
}

/* ---------- oscilloscope ---------- */
class Scope{
  constructor(canvas,{auto=false,step=34}={}){
    this.c=canvas; this.x=canvas.getContext('2d'); this.bits=[]; this.step=step; this.auto=auto;
    this.off=0; this.target=0; this.running=false; this.t=0;
    new ResizeObserver(()=>this.resize()).observe(canvas); this.resize();
    if (auto){for(let i=0;i<60;i++)this.bits.push({v:Math.random()<.5?1:0,c:null}); this.loop()}
  }
  resize(){const r=this.c.getBoundingClientRect(),d=devicePixelRatio||1;this.w=r.width;this.h=r.height;this.c.width=r.width*d;this.c.height=r.height*d;this.x.setTransform(d,0,0,d,0,0);this.draw()}
  push(v,color){this.bits.push({v,c:color});this.kick()}
  reset(){this.bits=[];this.off=this.target=0;this.draw()}
  kick(){ if(!this.running){this.running=true;this.loop()} }
  loop(){
    const f=()=>{
      if(this.auto){ this.off+=reduce?0:.45; if(this.off>this.step){this.off-=this.step;this.bits.shift();this.bits.push({v:Math.random()<.5?1:0,c:null})} }
      this.t+=.016; this.draw();
      if(this.auto||this.running) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
    if(!this.auto) setTimeout(()=>this.running=false, 900);
  }
  draw(){
    const {x,w,h,step}=this; if(!w)return; x.clearRect(0,0,w,h);
    const hi=h*.22, lo=h*.78;
    // grid
    x.strokeStyle='rgba(60,93,140,.25)';x.lineWidth=1;x.beginPath();
    for(let gx=(-this.off%step);gx<w;gx+=step){x.moveTo(gx,0);x.lineTo(gx,h)}
    x.moveTo(0,h/2);x.lineTo(w,h/2);x.stroke();
    const n=Math.ceil(w/step)+2;
    const bits=this.auto?this.bits:this.bits.slice(-n+1);
    // in quiz mode right-align the trace, leaving an "idle" line before the cursor
    let start=this.auto?-this.off:Math.max(0,w-24-bits.length*step);
    if(!this.auto && bits.length===0){x.strokeStyle='rgba(142,162,192,.5)';x.lineWidth=2;x.beginPath();x.moveTo(0,h/2);x.lineTo(w,h/2);x.stroke();return}
    x.lineWidth=2.4;x.lineJoin='round';
    let prevY=h/2; let px=start;
    if(!this.auto){x.strokeStyle='rgba(142,162,192,.45)';x.beginPath();x.moveTo(0,h/2);x.lineTo(px,h/2);x.stroke()}
    bits.forEach((b,i)=>{
      const y=b.v?hi:lo, col=b.c||(this.auto?'rgba(242,193,78,.55)':'#e6edf7');
      x.strokeStyle=col; x.shadowColor=col; x.shadowBlur=this.auto?6:10;
      x.beginPath();x.moveTo(px,prevY);x.lineTo(px,y);x.lineTo(px+step,y);x.stroke();
      prevY=y;px+=step;
    });
    x.shadowBlur=0;
    if(!this.auto){ // cursor dot
      const pulse=3+Math.sin(this.t*6)*1.2; x.fillStyle='#f2c14e';x.beginPath();x.arc(px,prevY,pulse,0,7);x.fill();
    }
  }
}

/* ---------- confetti (velocity, decay, gravity) ---------- */
const confetti = (() => {
  const cv=$('#confetti'), ctx=cv.getContext('2d'); let parts=[], raf=0;
  const COLS=['#3ddc97','#ff5d73','#f2c14e','#e6edf7','#7aa7ff'];
  function size(){const d=devicePixelRatio||1;cv.width=innerWidth*d;cv.height=innerHeight*d;ctx.setTransform(d,0,0,d,0,0)}
  addEventListener('resize',size); size();
  function burst(x,y,count=140){
    if(reduce)return;
    for(let i=0;i<count;i++){
      const ang=-Math.PI/2+(Math.random()-.5)*Math.PI*.9;
      parts.push({x,y,vx:Math.cos(ang)*(6+Math.random()*10),vy:Math.sin(ang)*(8+Math.random()*12),
        g:.35+Math.random()*.15,d:.975,rot:Math.random()*6,vr:(Math.random()-.5)*.4,
        w:6+Math.random()*6,h:4+Math.random()*8,c:COLS[i%COLS.length],life:1,bin:Math.random()<.5});
    }
    if(!raf)tick();
  }
  function tick(){
    ctx.clearRect(0,0,innerWidth,innerHeight);
    parts=parts.filter(p=>p.life>0&&p.y<innerHeight+40);
    for(const p of parts){
      p.vx*=p.d;p.vy=p.vy*p.d+p.g;p.x+=p.vx;p.y+=p.vy;p.rot+=p.vr;p.life-=.004;
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.globalAlpha=Math.min(1,p.life*2);ctx.fillStyle=p.c;
      if(p.bin){ctx.font='600 14px IBM Plex Mono';ctx.fillText(Math.random()<.5?'1':'0',0,0)}
      else ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h*Math.abs(Math.cos(p.rot*2)));
      ctx.restore();
    }
    raf=parts.length?requestAnimationFrame(tick):0;
  }
  return {burst};
})();

/* ---------- filters ---------- */
const SECS=['I. ZH','II. ZH','Vizsga','Gyűjtemény'];
const TOPICS=[...new Set(Q.map(q=>q.t))].sort((a,b)=>Q.filter(q=>q.t===b).length-Q.filter(q=>q.t===a).length);
const sel={sec:new Set(),topic:new Set()};
function chipRow(el,items,set){
  el.innerHTML='';
  const all=document.createElement('button');all.className='chip';all.textContent='Mind';
  all.setAttribute('aria-pressed',set.size===0);
  all.onclick=()=>{set.clear();renderFilters()};
  el.append(all);
  for(const it of items){
    const b=document.createElement('button');b.className='chip';
    const n=Q.filter(q=>q.s===it||q.t===it).length;
    b.innerHTML=`${esc(it)}<small>${n}</small>`;
    b.setAttribute('aria-pressed',set.has(it));
    b.onclick=()=>{set.has(it)?set.delete(it):set.add(it);renderFilters()};
    el.append(b);
  }
}
function pool(){return Q.filter(q=>(!sel.sec.size||sel.sec.has(q.s))&&(!sel.topic.size||sel.topic.has(q.t)))}
function renderFilters(){
  chipRow($('#secChips'),SECS,sel.sec); chipRow($('#topicChips'),TOPICS,sel.topic);
  $('#poolCount').textContent=pool().length;
}
function renderTopicBars(el, rows, clickable){
  const by={}; for(const r of rows){(by[r.t]=by[r.t]||{n:0,ok:0,bad:0}).n++; if(r.ok===true)by[r.t].ok++; else if(r.ok===false)by[r.t].bad++}
  const keys=Object.keys(by).sort((a,b)=>by[b].n-by[a].n);
  el.innerHTML=keys.map(t=>{const b=by[t],ok=b.ok/b.n*100,bad=b.bad/b.n*100;
    return `<${clickable?'button':'div'} class="tbar" data-t="${esc(t)}"><span class="tbar__name">${esc(t)}</span><span class="tbar__pct">${b.ok}/${b.n}</span>
      <span class="tbar__track"><span class="tbar__ok" style="width:0" data-w="${ok}"></span><span class="tbar__bad" style="width:0" data-w="${bad}"></span></span></${clickable?'button':'div'}>`}).join('');
  requestAnimationFrame(()=>requestAnimationFrame(()=>el.querySelectorAll('[data-w]').forEach(s=>s.style.width=s.dataset.w+'%')));
}
function renderProgress(){
  const m=$('#matrix'); const seen=Q.filter(q=>hist[q.key]);
  const okN=Q.filter(q=>lastOk(q)===true).length;
  const tot=Object.values(hist).reduce((a,h)=>[a[0]+h.n,a[1]+h.c],[0,0]);
  $('#progStats').innerHTML=`<b>${seen.length}</b>/${Q.length} látott · <b>${okN}</b> legutóbb helyes · ${tot[0]?`<b>${Math.round(tot[1]/tot[0]*100)}%</b> pontosság`:'még nincs válasz'}`;
  m.innerHTML=Q.map((q,i)=>{const l=lastOk(q);return `<button style="--i:${i}" class="cell${l===true?' ok':l===false?' bad':''}" data-i="${q.id}" role="listitem" aria-label="${l===true?'helyes':l===false?'rontott':'nem látott'} állítás"></button>`}).join('');
  renderTopicBars($('#tbars'), Q.map(q=>({t:q.t,ok:lastOk(q)})), true);
  $('#peek').hidden=true;
}
function renderHome(){
  renderProgress();
  $('#totalCount').textContent=Q.length;
  const w=wrongList().length; $('#wrongBit').textContent=w;
  $('#wrongDesc').textContent = w ? `${w} állítás vár újragyakorlásra. Kétszeri helyes válasz után lekerül.` : 'Amit elrontasz, ide kerül. Kétszeri helyes válasz után lekerül.';
  renderFilters();
}

/* spotlight pointer tracking */
$('.modes').addEventListener('pointermove',e=>{
  for(const card of document.querySelectorAll('.spot')){
    const r=card.getBoundingClientRect();
    card.style.setProperty('--mx',`${e.clientX-r.left}px`);card.style.setProperty('--my',`${e.clientY-r.top}px`);
  }
});

/* ---------- quiz ---------- */
const heroScope=new Scope($('#heroScope'),{auto:true,step:38});
const quizScope=new Scope($('#quizScope'),{step:26});
let S=null; // session
let timerId=0;

function start(mode, list){
  let qs;
  if(list) qs=shuffle(list);
  else if(mode==='exam') qs=shuffle(pool()).slice(0,EXAM_N);
  else if(mode==='wrong') qs=shuffle(wrongList());
  else if(mode==='practice') qs=smartOrder(pool());
  else qs=shuffle(pool());
  if(!qs.length){ flash(mode==='wrong'?'Még nincs rontott állításod.':'Ehhez a szűréshez nincs állítás.'); return }
  S={mode:mode==='exam'?'exam':'practice',qs,i:0,answers:[],streak:0,best:0,locked:false,flipped:false,startMode:mode};
  quizScope.reset();
  $('#timer').hidden=S.mode!=='exam';
  clearInterval(timerId);
  if(S.mode==='exam'){S.left=EXAM_SEC;tickTimer();timerId=setInterval(tickTimer,1000)}
  updateBar(); renderDeck(true); show('quiz');
}
// rontott → még nem látott → bizonytalan → begyakorolt; csoporton belül véletlen sorrend
function smartOrder(list){
  const g=[[],[],[],[]];
  for(const q of list){const h=hist[q.key];
    if(q.key in wrong) g[0].push(q); else if(!h) g[1].push(q); else if(h.r!=='111'&&h.r.slice(-2)!=='11') g[2].push(q); else g[3].push(q);}
  return g.flatMap(shuffle);
}
function flash(msg){
  const el=document.createElement('div');el.textContent=msg;
  Object.assign(el.style,{position:'fixed',left:'50%',bottom:'28px',transform:'translateX(-50%)',padding:'12px 18px',borderRadius:'12px',background:'#e6edf7',color:'#0d1830',fontWeight:600,zIndex:60});
  document.body.append(el);
  if(window.gsap&&!reduce) gsap.from(el,{y:30,opacity:0,duration:.5,ease:'back.out(2)'});
  setTimeout(()=>el.remove(),2600);
}
function tickTimer(){
  const t=$('#timer'); const m=Math.floor(S.left/60), s=S.left%60;
  t.textContent=`${m}:${String(s).padStart(2,'0')}`; t.classList.toggle('is-low',S.left<=60);
  if(S.left--<=0){clearInterval(timerId);finish(true)}
}
function updateBar(){
  const n=S.qs.length; $('#qCount').textContent=`${Math.min(S.i+1,n)} / ${n}`;
  $('#progFill').style.width=`${(S.i)/n*100}%`;
  const st=$('#streak'); st.textContent=S.streak; st.classList.toggle('is-hot',S.streak>=5);
}
function faceFront(q){
  return `<div class="face face--front">
    <div class="face__meta"><span class="tag">${esc(q.s)}</span><span class="tag">${esc(q.t)}</span></div>
    <p class="face__q">${esc(q.q)}</p>
    <div class="face__foot">${canHover?'← hamis · igaz →':'húzd balra: hamis · jobbra: igaz'}</div>
    <span class="stamp stamp--yes">IGAZ</span><span class="stamp stamp--no">HAMIS</span></div>`;
}
function renderDeck(first){
  const deck=$('#deck'); deck.innerHTML='';
  const q=S.qs[S.i], nq=S.qs[S.i+1];
  if(nq){const u=document.createElement('div');u.className='card under';u.innerHTML=`<div class="card__inner">${faceFront(nq)}</div>`;
    u.style.transform='translateY(16px) scale(.94)';u.style.opacity='.55';deck.append(u)}
  const c=document.createElement('div');c.className='card';c.tabIndex=-1;
  c.innerHTML=`<div class="card__inner">${faceFront(q)}<div class="face face--back"></div></div>`;
  deck.append(c); S.card=c; S.flipped=false; S.locked=false;
  $('#answers').classList.remove('is-off'); $('#nextBtn').hidden=true;
  if(!reduce&&window.gsap) gsap.fromTo(c,{y:first?40:16,scale:first?.9:.94,opacity:first?0:.55},{y:0,scale:1,opacity:1,duration:.55,ease:'back.out(1.6)'});
  attachDrag(c);
  if(canHover&&!reduce&&window.gsap){
    c.addEventListener('pointermove',e=>{ if(S.locked||c.classList.contains('is-dragging'))return;
      const r=c.getBoundingClientRect(),px=(e.clientX-r.left)/r.width-.5,py=(e.clientY-r.top)/r.height-.5;
      gsap.to(c,{rotateY:px*10,rotateX:-py*8,transformPerspective:1200,duration:.5,ease:'power2.out'})});
    c.addEventListener('pointerleave',()=>{ if(!S.locked) gsap.to(c,{rotateY:0,rotateX:0,duration:.7,ease:'elastic.out(1,.5)'})});
  }
}
function tint(c,dx){
  const f=c.querySelector('.face--front'); if(!f)return;
  const k=Math.min(1,Math.abs(dx)/120), yes=dx>0;
  f.style.setProperty('--tintA',k);
  f.style.setProperty('--tintC',yes?'rgba(61,220,151,.85)':'rgba(255,93,115,.85)');
  f.style.setProperty('--tintBg',yes?'rgba(61,220,151,.18)':'rgba(255,93,115,.18)');
  f.style.setProperty('--tintX',yes?'100%':'0%');
  f.querySelector('.stamp--yes').style.opacity=yes?k:0;
  f.querySelector('.stamp--no').style.opacity=yes?0:k;
}
function setT(c,x,y,r){if(window.gsap)gsap.set(c,{x,y,rotate:r});else c.style.transform=`translate(${x}px,${y}px) rotate(${r}deg)`}
function attachDrag(c){
  let sx=0,sy=0,dx=0,drag=false;
  const hy=$('#hintYes'),hn=$('#hintNo');
  c.addEventListener('dragstart',e=>e.preventDefault());
  c.addEventListener('pointerdown',e=>{
    if(S.locked||e.button>0)return;
    e.preventDefault();                       // no text selection / native drag-and-drop
    try{getSelection().removeAllRanges()}catch{}
    drag=true;sx=e.clientX;sy=e.clientY;dx=0;
    try{c.setPointerCapture(e.pointerId)}catch{}
    c.classList.add('is-dragging');
    if(window.gsap){gsap.killTweensOf(c);gsap.set(c,{opacity:1,scale:1,rotateX:0,rotateY:0})} // finish an interrupted entrance
  });
  c.addEventListener('pointermove',e=>{
    if(!drag)return; dx=e.clientX-sx; const dy=(e.clientY-sy)*.25;
    setT(c,dx,dy,dx*.06);
    const k=Math.min(1,Math.abs(dx)/120); hy.style.opacity=dx>0?k:0; hn.style.opacity=dx<0?k:0;
    tint(c,dx);
    if(Math.abs(dx)>110&&!c._armed){c._armed=true;buzz(8)} else if(Math.abs(dx)<=110) c._armed=false;
  });
  const end=()=>{
    if(!drag)return; drag=false;c.classList.remove('is-dragging');hy.style.opacity=hn.style.opacity=0;
    if(Math.abs(dx)<=110) tint(c,0);
    if(Math.abs(dx)>110) answer(dx>0,dx);
    else if(window.gsap&&!reduce) gsap.to(c,{x:0,y:0,rotate:0,duration:.6,ease:'elastic.out(1,.5)'});
    else setT(c,0,0,0);
  };
  c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);c.addEventListener('lostpointercapture',end);
}
function answer(val,dragX=0){
  if(!S||S.locked)return; S.locked=true;
  const q=S.qs[S.i], ok=val===q.a;
  S.answers.push({q,val,ok});
  quizScope.push(val?1:0, ok?'#3ddc97':'#ff5d73');
  if(ok){S.streak++;S.best=Math.max(S.best,S.streak);markRight(q)}else{S.streak=0;markWrong(q)}
  record(q,ok);
  dispatchEvent(new CustomEvent('szar:answer',{detail:{ok}}));
  if(S.mode!=='exam'){ buzz(ok?18:[30,60,30]); blip(ok) } else buzz(10);
  if(window.gsap) gsap.to(S.card,{rotateX:0,rotateY:0,duration:.2});
  tint(S.card,val?120:-120);
  const st=$('#streak');st.classList.remove('pop');void st.offsetWidth;if(ok)st.classList.add('pop');
  $('#answers').classList.add('is-off');
  const c=S.card;
  if(S.mode==='exam'){ // fly away, no feedback
    const dir=val?1:-1;
    if(window.gsap&&!reduce) gsap.to(c,{x:dir*innerWidth*.7,rotate:dir*24,opacity:0,duration:.45,ease:'power2.in',onComplete:advance});
    else advance();
    return;
  }
  // practice: back to centre, then flip
  const back=c.querySelector('.face--back');
  back.classList.add(ok?'is-right':'is-wrong');
  back.innerHTML=`<div class="verdict">${ok?'Helyes':'Nem talált'}</div>
    <p class="back__ans">Az állítás <b>${q.a?'IGAZ (1)':'HAMIS (0)'}</b>${ok?'':`, te ${val?'igazat':'hamisat'} jelöltél.`}</p>
    <p class="back__q">${esc(q.q)}</p>
    ${why(q)?`<p class="back__ex">${esc(why(q))}</p>`:''}${q.fx?`<p class="back__warn">${esc(q.fx)}</p>`:''}${q.nt?`<p class="back__warn">Megjegyzés: ${esc(q.nt)}</p>`:''}
    <p class="back__src">Forrás: ${esc(q.src.join(', '))}</p>`;
  const flip=()=>{c.classList.add('is-flipped');S.flipped=true;const nb=$('#nextBtn');nb.hidden=false;nb.focus({preventScroll:true});
    if(ok&&S.streak>0&&S.streak%10===0){const r=c.getBoundingClientRect();confetti.burst(r.left+r.width/2,r.top+r.height/2,90)}};
  if(window.gsap&&!reduce){gsap.to(c,{x:0,y:0,rotate:0,duration:.35,ease:'power3.out',onComplete:flip});
    if(!ok) gsap.fromTo('#stage',{x:-8},{x:0,duration:.5,ease:'elastic.out(1,.25)'});}
  else {setT(c,0,0,0);flip()}
}
function advance(){
  S.i++; updateBar();
  if(S.i>=S.qs.length) return finish(false);
  renderDeck(false);
}
function finish(timeout){
  clearInterval(timerId);
  const n=S.qs.length, right=S.answers.filter(a=>a.ok).length;
  const answered=S.answers.length;
  const pct=Math.round(right/n*100);
  $('#progFill').style.width='100%';
  $('#resTitle').textContent = timeout?'Lejárt az idő':pct>=90?'Kiváló':pct>=75?'Szép munka':pct>=50?'Majdnem':'Még gyakorolni kell';
  $('#resSub').textContent = `${right} helyes ${n} állításból${answered<n?` (${n-answered} megválaszolatlan)`:''} · leghosszabb sorozat: ${S.best}`;
  const rev=$('#review'); rev.innerHTML='';
  const bad=S.answers.filter(a=>!a.ok);
  if(bad.length){rev.insertAdjacentHTML('beforeend','<h3>Ezeket rontottad el</h3>');
    for(const a of bad) rev.insertAdjacentHTML('beforeend',`<li class="rv"><div class="rv__q">${esc(a.q.q)}</div>
      <div class="rv__a">Helyes: <b class="${a.q.a?'t':'f'}">${a.q.a?'IGAZ':'HAMIS'}</b>${why(a.q)?` · ${esc(why(a.q))}`:''}</div></li>`)}
  if(S.mode==='exam'&&S.answers.some(a=>a.ok)){rev.insertAdjacentHTML('beforeend','<h3>Helyes válaszaid</h3>');
    for(const a of S.answers.filter(a=>a.ok)) rev.insertAdjacentHTML('beforeend',`<li class="rv ok"><div class="rv__q">${esc(a.q.q)}</div><div class="rv__a">Helyes: <b class="${a.q.a?'t':'f'}">${a.q.a?'IGAZ':'HAMIS'}</b></div></li>`)}
  $('#fixBtn').disabled=!bad.length;
  renderTopicBars($('#resTopics'), S.answers.map(a=>({t:a.q.t,ok:a.ok})), false);
  S.bad=bad.map(a=>a.q);
  show('result');
  // result scope replays the session's waveform
  resScope.reset(); S.answers.forEach(a=>resScope.bits.push({v:a.val?1:0,c:a.ok?'#3ddc97':'#ff5d73'}));
  setTimeout(()=>{resScope.resize()},50);
  const ring=$('#ringFg'), C=326.7, col=pct>=75?'#3ddc97':pct>=50?'#f2c14e':'#ff5d73';
  ring.style.stroke=col; ring.style.color=col;
  if(window.gsap&&!reduce){
    const o={v:0};
    gsap.timeline({delay:.35})
      .to(o,{v:pct,duration:1.4,ease:'power3.out',onUpdate(){$('#resPct').textContent=Math.round(o.v);ring.style.strokeDashoffset=C-(C*o.v/100)}})
      .from('.rv, .review h3',{y:16,opacity:0,stagger:.04,duration:.4,ease:'power2.out'},'-=.9')
      .add(()=>{if(pct>=80){confetti.burst(innerWidth*.25,innerHeight*.8);confetti.burst(innerWidth*.75,innerHeight*.8)}},'-=1.1');
  } else {$('#resPct').textContent=pct;ring.style.strokeDashoffset=C-(C*pct/100)}
}
const resScope=new Scope($('#resScope'),{step:22});

/* ---------- read mode ---------- */
let readFilter = store.get('szar_readf','all');
const why = q => q.w || q.e || '';
function renderList(){
  const term=norm($('#search').value.trim());
  let items=pool().filter(q=>!term||norm(q.q+' '+why(q)+' '+q.t+' '+q.e).includes(term));
  if(readFilter==='t') items=items.filter(q=>q.a); else if(readFilter==='f') items=items.filter(q=>!q.a);
  $('#browseCount').textContent=`${items.length} db`;
  document.querySelectorAll('#readSeg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===readFilter));
  const groups={}; for(const q of items)(groups[q.t]=groups[q.t]||[]).push(q);
  const order=TOPICS.filter(t=>groups[t]);
  $('#jump').innerHTML=order.map((t,i)=>`<button data-go="g${i}">${esc(t)}<small>${groups[t].length}</small></button>`).join('');
  const hl = s => { const h=esc(s); if(!term) return h;
    // highlight on the accent-insensitive match
    const n=norm(s); const i=n.indexOf(term); if(i<0) return h;
    return esc(s.slice(0,i))+'<mark>'+esc(s.slice(i,i+term.length))+'</mark>'+esc(s.slice(i+term.length)); };
  $('#list').innerHTML = items.length ? order.map((t,gi)=>`
    <section class="rgroup" id="g${gi}">
      <h2 class="rgroup__title">${esc(t)} <small>${groups[t].length}</small></h2>
      ${groups[t].map(q=>`
      <article class="rcard ${q.a?'is-t':'is-f'}">
        <div class="rcard__verdict"><span class="rcard__bit">${q.a?1:0}</span><span class="rcard__word">${q.a?'IGAZ':'HAMIS'}</span></div>
        <div class="rcard__body">
          <p class="rcard__q">${hl(q.q)}</p>
          <p class="rcard__why"><span class="rcard__lbl">Miért?</span> ${hl(why(q))}</p>
          ${q.fx?`<p class="rcard__warn"><span class="rcard__lbl">Javítva</span> ${esc(q.fx)}</p>`:''}${q.nt?`<p class="rcard__warn"><span class="rcard__lbl">Megjegyzés</span> ${esc(q.nt)}</p>`:''}
          <p class="rcard__meta">${esc(q.s)} · ${esc(q.src.join(', '))}</p>
        </div>
      </article>`).join('')}
    </section>`).join('')
    : '<p class="empty">Nincs találat. Próbálj rövidebb kifejezést, vagy állítsd vissza a szűrőket a főoldalon.</p>';
  updateReadProg();
}
function updateReadProg(){
  if(!$('#browse').classList.contains('is-active'))return;
  const h=document.documentElement.scrollHeight-innerHeight;
  $('#readProg').style.transform=`scaleX(${h>0?Math.min(1,scrollY/h):1})`;
}
addEventListener('scroll',updateReadProg,{passive:true});
$('#readSeg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;readFilter=b.dataset.v;store.set('szar_readf',readFilter);renderList();scrollTo({top:0,behavior:reduce?'auto':'smooth'})});
$('#jump').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;
  const el=document.getElementById(b.dataset.go);
  el.style.scrollMarginTop=($('.readhead').getBoundingClientRect().height+12)+'px';
  el.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'})});
let searchT=0;
$('#search').addEventListener('input',()=>{clearTimeout(searchT);searchT=setTimeout(renderList,120)});

/* ---------- wiring ---------- */
$('#matrix').addEventListener('click',e=>{
  const c=e.target.closest('.cell'); if(!c)return;
  document.querySelectorAll('.cell.is-sel').forEach(x=>x.classList.remove('is-sel')); c.classList.add('is-sel');
  const q=Q[+c.dataset.i], h=hist[q.key], p=$('#peek');
  p.innerHTML=`<div class="peek__q">${esc(q.q)}</div><div class="peek__a">Helyes: <b class="${q.a?'t':'f'}">${q.a?'IGAZ':'HAMIS'}</b> · ${esc(q.t)}${h?` · ${h.c}/${h.n} alkalommal találtad el`:' · még nem láttad'}${why(q)?`<br>${esc(why(q))}`:''}</div>`;
  p.hidden=false; p.style.animation='none'; void p.offsetWidth; p.style.animation='';
});
$('#tbars').addEventListener('click',e=>{const b=e.target.closest('.tbar');if(!b)return;sel.topic=new Set([b.dataset.t]);sel.sec.clear();renderFilters();start('practice')});
const sb=$('#soundBtn'); sb.setAttribute('aria-pressed',soundOn);
sb.addEventListener('click',()=>{soundOn=!soundOn;store.set('szar_sound',soundOn);sb.setAttribute('aria-pressed',soundOn);blip(true)});
let resetArmed=0;
$('#resetBtn').addEventListener('click',e=>{
  if(Date.now()-resetArmed>3000){resetArmed=Date.now();e.target.textContent='Biztosan? Koppints újra a törléshez';return}
  hist={};wrong={};store.set('szar_hist',hist);saveWrong();e.target.textContent='Haladás törlése';resetArmed=0;renderHome();flash('Haladás törölve.');
});
document.querySelectorAll('.mode').forEach(b=>b.addEventListener('click',()=>{
  const m=b.dataset.mode;
  if(m==='browse'){renderList();show('browse');return}
  start(m);
}));
$('#answers').addEventListener('click',e=>{const b=e.target.closest('.ans');if(!b)return;
  const v=b.dataset.ans==='1';
  if(window.gsap&&!reduce&&S&&!S.locked){gsap.to(S.card,{x:v?60:-60,rotate:v?4:-4,duration:.15,ease:'power1.out',onComplete:()=>answer(v)})} else answer(v)});
$('#nextBtn').addEventListener('click',()=>{
  if(!S.flipped)return; S.flipped=false; const c=S.card;
  if(window.gsap&&!reduce) gsap.to(c,{y:-40,opacity:0,scale:.96,duration:.3,ease:'power2.in',onComplete:advance}); else advance();
});
const goHome=()=>{clearInterval(timerId);S=null;renderHome();show('home')};
$('#quitBtn').addEventListener('click',goHome);
$('#homeBtn').addEventListener('click',goHome);
$('#browseBack').addEventListener('click',goHome);
$('#againBtn').addEventListener('click',()=>start(S.startMode));
$('#fixBtn').addEventListener('click',()=>{const b=S.bad;start('practice',b)});

addEventListener('keydown',e=>{
  if(!$('#quiz').classList.contains('is-active')||!S)return;
  const k=e.key.toLowerCase();
  if(S.flipped&&(k===' '||k==='enter')){e.preventDefault();$('#nextBtn').click();return}
  if(S.locked)return;
  if(k==='arrowright'||k==='i'||k==='1'){e.preventDefault();answer(true)}
  else if(k==='arrowleft'||k==='h'||k==='0'){e.preventDefault();answer(false)}
  else if(k==='escape')goHome();
});

renderHome();
function intro(){
  scramble($('#scrambleA'),'Igaz',250); scramble($('#scrambleB'),'hamis?',450);
  if(window.gsap&&!reduce) gsap.from('.mode',{y:24,opacity:0,stagger:.07,duration:.7,ease:'back.out(1.4)',delay:.45,clearProps:'transform,opacity'});
}
if(document.body.classList.contains('booting')) addEventListener('szar:booted',intro,{once:true}); else intro();
})();
