/* Kurzorkövető: "áramköri jel" kurzor
   Technikák YouTube/tutorial alapján:
   - pontos pont + késleltetve követő gyűrű lerp-pel (GSAP custom cursor follower, Cuberto mouse-follower)
   - rugós pontlánc-csóva canvasra rajzolva (uuuulala "damn satisfying cursor", Frank's Laboratory mouse trail)
     -> itt NYÁK-vezetékként / négyszögjelként, derékszögű törésekkel és forrasztási pontokkal
   - környezetfüggő kurzor (Tuts+ hover-effect): IGAZ fölött 1-es zöld, HAMIS fölött 0-s piros,
     gomb fölött ráugrik az elemre ("sticky"), sebességfüggő nyúlás
   - a háttér via-pontjai felizzanak a kurzor körül (grid trail mouse-follow effekt)
*/
(() => {
  if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('has-cursor');

  const mk = (cls, parent = document.body) => { const e = document.createElement('div'); e.className = cls; parent.append(e); return e; };
  const glow = mk('via-glow');
  const cv = document.createElement('canvas'); cv.className = 'trail'; document.body.append(cv);
  const ctx = cv.getContext('2d');
  const ring = mk('cur-ring'); const label = mk('cur-label', ring);
  const dot = mk('cur-dot');

  const COL = { idle: [242,193,78], yes: [61,220,151], no: [255,93,115] };
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, seen: false };
  const R = { x: mouse.x, y: mouse.y, s: 1 };       // ring (lerped)
  let state = 'idle', sticky = null, col = [...COL.idle], down = null;
  const N = 26, SPRING = .42, FRICTION = .5;
  const trail = Array.from({ length: N }, () => ({ x: mouse.x, y: mouse.y, dx: 0, dy: 0 }));
  const ripples = [];
  let running = false, lastMove = 0;

  function size() { const d = devicePixelRatio || 1; cv.width = innerWidth * d; cv.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); }
  addEventListener('resize', size); size();

  function setState(s, text = '') {
    if (s === state && label.textContent === text) return;
    state = s; ring.dataset.state = s; label.textContent = text;
  }

  // ---------- context detection ----------
  function contextFor(el) {
    if (!el || !el.closest) return ['idle', '', null];
    const yes = el.closest('.ans--yes'); if (yes) return ['yes', '1', yes];
    const no = el.closest('.ans--no'); if (no) return ['no', '0', no];
    const card = el.closest('.card:not(.under)');
    if (card && !card.classList.contains('is-flipped')) return ['grab', '⇆', null];
    const btn = el.closest('button, a, .chip, .li, .tbar');
    if (btn) return ['hover', '', btn.matches('.mode, .li, .tbar, .cell') ? null : btn];
    if (el.closest('input, textarea')) return ['text', '', null];
    return ['idle', '', null];
  }

  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    mouse.x = e.clientX; mouse.y = e.clientY; lastMove = performance.now();
    if (!mouse.seen) { mouse.seen = true; R.x = mouse.x; R.y = mouse.y; trail.forEach(p => { p.x = mouse.x; p.y = mouse.y }); document.documentElement.classList.add('cur-on'); }
    dot.style.transform = `translate(${mouse.x}px,${mouse.y}px)`;
    glow.style.setProperty('--cx', mouse.x + 'px'); glow.style.setProperty('--cy', mouse.y + 'px');
    if (down) { // dragging the quiz card: preview the answer
      const dx = mouse.x - down.x;
      if (dx > 40) setState('yes', '1'); else if (dx < -40) setState('no', '0'); else setState('grab', '⇆');
      sticky = null;
    } else {
      const [s, t, st] = contextFor(e.target); setState(s, t); sticky = st;
    }
    kick();
  }, { passive: true });

  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    ring.classList.add('is-down');
    if (e.target.closest && e.target.closest('.card:not(.under)')) { down = { x: e.clientX }; ring.classList.add('is-drag'); }
  });
  addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse') return;
    ring.classList.remove('is-down');
    const c = state === 'yes' ? COL.yes : state === 'no' ? COL.no : COL.idle;
    if (!reduce) ripples.push({ x: e.clientX, y: e.clientY, r: 4, a: 1, c });
    down = null; ring.classList.remove('is-drag'); kick();
  });
  document.addEventListener('pointerleave', () => document.documentElement.classList.remove('cur-on'));
  document.addEventListener('pointerenter', () => { if (mouse.seen) document.documentElement.classList.add('cur-on'); });

  // flash the trail when an answer is judged (app.js dispatches this)
  addEventListener('szar:answer', e => {
    const c = e.detail.ok ? COL.yes : COL.no;
    if (!reduce) { ripples.push({ x: mouse.x, y: mouse.y, r: 6, a: 1, c, big: true }); col = [...c]; }
    kick();
  });

  // ---------- loop ----------
  function kick() { if (!running) { running = true; requestAnimationFrame(tick); } }
  function tick(t) {
    // ring: lerp toward pointer, or stick to the hovered button's centre
    let tx = mouse.x, ty = mouse.y;
    if (sticky && sticky.isConnected) {
      const b = sticky.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      tx = cx + (mouse.x - cx) * .25; ty = cy + (mouse.y - cy) * .25;
    }
    const k = reduce ? 1 : .2;
    const vx = (tx - R.x) * k, vy = (ty - R.y) * k;
    R.x += vx; R.y += vy;
    const speed = Math.min(Math.hypot(vx, vy) / 30, .45), ang = Math.atan2(vy, vx) * 180 / Math.PI;
    ring.style.transform = `translate(${R.x}px,${R.y}px) rotate(${ang}deg) scale(${1 + speed},${1 - speed * .6})`;
    label.style.transform = `rotate(${-ang}deg)`;

    // colour eases toward the state colour
    const target = state === 'yes' ? COL.yes : state === 'no' ? COL.no : COL.idle;
    for (let i = 0; i < 3; i++) col[i] += (target[i] - col[i]) * .12;

    // spring chain
    trail.forEach((p, i) => {
      const prev = i === 0 ? mouse : trail[i - 1], s = i === 0 ? SPRING * 1.6 : SPRING;
      p.dx += (prev.x - p.x) * s; p.dy += (prev.y - p.y) * s;
      p.dx *= FRICTION; p.dy *= FRICTION; p.x += p.dx; p.y += p.dy;
    });

    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (!reduce) drawTrace();
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]; r.r += r.big ? 5 : 3; r.a -= r.big ? .035 : .05;
      if (r.a <= 0) { ripples.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(${r.c[0]},${r.c[1]},${r.c[2]},${r.a})`; ctx.lineWidth = 2;
      ctx.beginPath();
      if (r.big) ctx.rect(r.x - r.r, r.y - r.r, r.r * 2, r.r * 2); else ctx.arc(r.x, r.y, r.r, 0, 7);
      ctx.stroke();
    }

    const moving = trail.some(p => Math.abs(p.dx) + Math.abs(p.dy) > .05) || Math.hypot(tx - R.x, ty - R.y) > .3;
    if (moving || ripples.length || performance.now() - lastMove < 120) requestAnimationFrame(tick);
    else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
  }

  // the trail is drawn as a PCB trace: orthogonal steps (like the oscilloscope square wave), tapering + fading
  function drawTrace() {
    const [r, g, b] = col.map(Math.round);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = `rgb(${r},${g},${b})`; ctx.shadowBlur = 10;
    for (let i = 0; i < N - 1; i++) {
      const p = i === 0 ? mouse : trail[i - 1], q = trail[i];
      if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < .5) continue;
      const f = 1 - i / (N - 1);
      ctx.strokeStyle = `rgba(${r},${g},${b},${f * .9})`; ctx.lineWidth = 1 + f * 3.2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      // horizontal first on even segments, vertical first on odd -> stair-step trace
      if (i % 2) { ctx.lineTo(p.x, q.y); } else { ctx.lineTo(q.x, p.y); }
      ctx.lineTo(q.x, q.y); ctx.stroke();
      if (i % 6 === 5 && f > .2) { // solder pads
        ctx.fillStyle = `rgba(${r},${g},${b},${f})`; ctx.beginPath(); ctx.arc(q.x, q.y, 1.5 + f * 2, 0, 7); ctx.fill();
      }
    }
    ctx.shadowBlur = 0;
  }
})();
