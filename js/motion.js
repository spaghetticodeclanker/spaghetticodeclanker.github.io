/* ==========================================================================
   MOTION SETTINGS: set any flag to false to turn that effect off site-wide.
   ========================================================================== */
const MOTION = {
  heroGraphic: true,      // animated network-topology canvas behind the home hero
  heroTrace: true,        // live latency trace strip at the bottom of the home hero
  scrollReveal: true,     // elements with data-motion="reveal" fade/slide in on scroll
  cardHover: true,        // project cards lift and show a cursor-following glow
  pageTransitions: true,  // cross-page fade via the View Transitions API (supporting browsers, http/https only)
  heroEntrance: true,     // staggered entrance of the home hero text (data-motion="entrance")
};

/* README
   ------
   - Turn an effect off: change its flag above to false. Nothing else is needed.
   - Turn everything off: delete the <script src=".../js/motion.js"> tag from the pages.
     The site is fully readable without this file.
   - How it works: this script adds classes to <html> (js-motion, motion-reveal,
     motion-entrance, motion-cardhover). The CSS in site.css only hides or moves
     elements when those classes are present, so if this script fails, or a flag
     is false, all content stays visible.
   - Opt-in markup: data-motion="reveal" (scroll reveal), data-motion="entrance"
     (hero stagger, ordered by style="--i:n"), <canvas data-motion="topology">,
     <svg data-motion="trace">.
   - prefers-reduced-motion: reveals and entrances become instant, card lift is
     removed, the canvas draws one still frame and the trace stays still.
   - The canvas and trace pause when scrolled off-screen or when the tab is hidden.
*/

(() => {
  'use strict';
  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hasIO = 'IntersectionObserver' in window;

  root.classList.add('js-motion');
  if (MOTION.scrollReveal && hasIO && !reduce.matches) root.classList.add('motion-reveal');
  if (MOTION.heroEntrance && !reduce.matches) root.classList.add('motion-entrance');
  if (MOTION.cardHover) root.classList.add('motion-cardhover');

  // Cross-document view transitions: opt in by injecting the at-rule (CSS-only API).
  if (MOTION.pageTransitions && !reduce.matches) {
    const s = document.createElement('style');
    s.textContent = '@view-transition{navigation:auto}' +
      '::view-transition-old(root),::view-transition-new(root){animation-duration:.35s;animation-timing-function:cubic-bezier(.32,.72,0,1)}';
    document.head.appendChild(s);
  }

  // Safety net: if anything below throws, show all hidden content.
  function unhideAll() { root.classList.remove('motion-reveal', 'motion-entrance'); }

  function init() {
    try {
      heroEntrance();
      scrollReveal();
      cardHover();
      topology();
      trace();
    } catch (err) {
      unhideAll();
      if (window.console) console.warn('motion.js disabled:', err);
    }
  }

  /* ---------- hero entrance ---------- */
  function heroEntrance() {
    if (!root.classList.contains('motion-entrance')) return;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('entered')));
  }

  /* ---------- scroll reveal (staggered per batch) ---------- */
  function scrollReveal() {
    if (!root.classList.contains('motion-reveal')) return;
    const io = new IntersectionObserver((entries) => {
      let i = 0;
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.style.transitionDelay = (i++ * 70) + 'ms';
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    document.querySelectorAll('[data-motion~="reveal"]').forEach((el) => io.observe(el));
    // Anything already above the fold on load (e.g. after a hash jump) shows at once.
    window.addEventListener('hashchange', () => document.querySelectorAll('[data-motion~="reveal"]').forEach((el) => el.classList.add('in')));
  }

  /* ---------- card glow follows the pointer ---------- */
  function cardHover() {
    if (!MOTION.cardHover) return;
    document.querySelectorAll('.card').forEach((c) => {
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        c.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });
  }

  /* Run a frame callback only while the element is visible and the tab is shown. */
  function visibleLoop(el, frame) {
    let onScreen = true, raf = 0;
    const tick = (t) => { frame(t); raf = requestAnimationFrame(tick); };
    const update = () => {
      const run = onScreen && !document.hidden && !reduce.matches;
      if (run && !raf) raf = requestAnimationFrame(tick);
      if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    if (hasIO) new IntersectionObserver((es) => { onScreen = es[0].isIntersecting; update(); }).observe(el);
    document.addEventListener('visibilitychange', update);
    if (reduce.addEventListener) reduce.addEventListener('change', update);
    update();
  }

  /* ---------- hero: network topology canvas ---------- */
  function topology() {
    const cv = document.querySelector('canvas[data-motion="topology"]');
    if (!cv || !MOTION.heroGraphic || !cv.getContext) return;
    const ctx = cv.getContext('2d');
    let nodes = [], links = [], packets = [], W = 0, H = 0;
    const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

    function build() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const r = seeded(7), n = Math.round(Math.min(70, Math.max(22, W * H / 17000)));
      nodes = Array.from({ length: n }, () => ({ x: r() * W, y: r() * H, hub: r() < 0.14, ph: r() * 6.28 }));
      links = [];
      nodes.forEach((a, i) => {
        nodes.map((b, j) => ({ j, d: Math.hypot(a.x - b.x, a.y - b.y) }))
          .filter((o) => o.j !== i).sort((p, q) => p.d - q.d).slice(0, a.hub ? 4 : 2)
          .forEach((o) => { if (!links.some((l) => (l.a === i && l.b === o.j) || (l.a === o.j && l.b === i))) links.push({ a: i, b: o.j }); });
      });
      packets = Array.from({ length: Math.max(4, Math.round(links.length / 6)) }, () => pkt(r));
    }
    function pkt(r = Math.random) { return { l: links[Math.floor(r() * links.length)], t: r(), v: 0.0016 + r() * 0.002, dir: r() < 0.5 ? 1 : -1 }; }

    function draw(t = 0) {
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(69,214,227,.13)';
      ctx.beginPath();
      links.forEach((l) => { const a = nodes[l.a], b = nodes[l.b]; ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); });
      ctx.stroke();
      nodes.forEach((p) => {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.hub ? 3.2 : 1.8, 0, 7);
        ctx.fillStyle = p.hub ? 'rgba(69,214,227,.75)' : 'rgba(154,168,188,.45)'; ctx.fill();
        if (p.hub) {
          const breathe = 8 + 1.5 * Math.sin(t / 1400 + p.ph);
          ctx.beginPath(); ctx.arc(p.x, p.y, breathe, 0, 7); ctx.strokeStyle = 'rgba(69,214,227,.22)'; ctx.stroke();
          ctx.strokeStyle = 'rgba(69,214,227,.13)';
        }
      });
      if (reduce.matches) return;
      packets.forEach((k, i) => {
        k.t += k.v; if (k.t > 1) { packets[i] = pkt(); return; }
        const a = nodes[k.l.a], b = nodes[k.l.b], u = k.dir > 0 ? k.t : 1 - k.t;
        const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u, al = Math.sin(k.t * Math.PI);
        const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
        g.addColorStop(0, 'rgba(69,214,227,' + (0.55 * al) + ')'); g.addColorStop(1, 'rgba(69,214,227,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(200,250,255,' + (0.95 * al) + ')'; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill();
      });
    }
    build(); draw();
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { build(); draw(); }, 120); });
    visibleLoop(cv, draw);
  }

  /* ---------- hero: live latency trace ----------
     Samples arrive on a fixed cadence, but the strip scrolls continuously: between
     arrivals the curve group is translated by a sub-pixel fraction of one step, so
     nothing ever jumps. The line is a monotone cubic (no overshoot below the
     baseline on spikes), and one hidden sample on each edge keeps the visible
     tangents stable when a sample is added or dropped. */
  function trace() {
    const tr = document.querySelector('svg[data-motion="trace"]');
    if (!tr || !MOTION.heroTrace) return;
    const N = 120, STEP = 140;              // visible samples, ms between samples
    const EXTRA = 3;                        // off-screen samples: 1 left, 2 right
    let tick = 0, noise = 0, spike = 0, acc = 0, prevT = 0;
    let w = 0, h = 0, dx = 0, ys = [];
    const next = () => {
      tick++;
      const base = 22 + 6 * Math.sin(tick / 17) + 3 * Math.sin(tick / 5.3);
      noise = 0.55 * noise + 0.45 * (Math.random() - 0.5) * 5;
      spike = Math.random() < 0.035 ? 28 + Math.random() * 22 : spike * 0.45;
      return base + noise + spike;
    };
    const samples = [];
    for (let i = 0; i < N + EXTRA; i++) samples.push(next());

    const NS = 'http://www.w3.org/2000/svg';
    tr.innerHTML = '<defs><linearGradient id="tg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#45D6E3" stop-opacity=".18"/><stop offset="1" stop-color="#45D6E3" stop-opacity="0"/></linearGradient></defs>' +
      '<path class="g" fill="none" stroke="rgba(36,50,70,.8)" stroke-dasharray="2 5"/>' +
      '<g class="s"><path class="f" fill="url(#tg)"/>' +
      '<path class="l" fill="none" stroke="#45D6E3" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></g>';
    const grad = tr.querySelector('#tg'), grp = tr.querySelector('.s');
    const line = tr.querySelector('.l'), fill = tr.querySelector('.f'), grid = tr.querySelector('.g');
    const dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', '3.5'); dot.setAttribute('fill', '#45D6E3'); tr.appendChild(dot);

    const yOf = (v) => h - 8 - (v / 70) * (h - 16);
    // Point i sits at x = (i - 1) * dx before the group translation, so index 1 is x = 0.
    const xOf = (i) => (i - 1) * dx;
    // Fritsch-Carlson monotone tangents (uniform spacing).
    function tangents() {
      const n = ys.length, m = [], t = new Array(n);
      for (let i = 0; i < n - 1; i++) m.push((ys[i + 1] - ys[i]) / dx);
      t[0] = m[0]; t[n - 1] = m[n - 2];
      for (let i = 1; i < n - 1; i++) {
        const a = m[i - 1], b = m[i];
        t[i] = a * b <= 0 ? 0 : (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), 0.25 * Math.abs(a + b));
      }
      return t;
    }
    let tg = [];
    function build() {                      // rebuild geometry: on sample arrival and resize only
      ys = samples.map(yOf); tg = tangents();
      const k = dx / 3;
      let d = 'M' + xOf(0).toFixed(2) + ' ' + ys[0].toFixed(2);
      for (let i = 0; i < ys.length - 1; i++) {
        const x0 = xOf(i), x1 = xOf(i + 1);
        d += 'C' + (x0 + k).toFixed(2) + ' ' + (ys[i] + tg[i] * k).toFixed(2) + ' ' +
          (x1 - k).toFixed(2) + ' ' + (ys[i + 1] - tg[i + 1] * k).toFixed(2) + ' ' +
          x1.toFixed(2) + ' ' + ys[i + 1].toFixed(2);
      }
      line.setAttribute('d', d);
      fill.setAttribute('d', d + 'L' + xOf(ys.length - 1).toFixed(2) + ' ' + h + 'L' + xOf(0).toFixed(2) + ' ' + h + 'Z');
    }
    // y on the curve at screen x, given the current scroll offset (control points sit at
    // thirds in x, so x is linear in the Bezier parameter and u maps directly).
    function curveY(x, off) {
      const gx = x + off, i = Math.min(ys.length - 2, Math.max(0, Math.floor(gx / dx) + 1));
      const u = (gx - xOf(i)) / dx, k = dx / 3, v = 1 - u;
      const p0 = ys[i], p1 = ys[i] + tg[i] * k, p2 = ys[i + 1] - tg[i + 1] * k, p3 = ys[i + 1];
      return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3;
    }
    function frame() {
      const off = (acc / STEP) * dx;        // sub-pixel scroll within the current step
      grp.setAttribute('transform', 'translate(' + (-off).toFixed(3) + ' 0)');
      dot.setAttribute('cx', (w - 3).toFixed(2));
      dot.setAttribute('cy', curveY(w - 3, off).toFixed(2));
    }
    function layout() {
      w = tr.clientWidth; h = tr.clientHeight; if (!w) return false;
      dx = w / (N - 1);
      tr.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      grad.setAttribute('y1', '0'); grad.setAttribute('y2', String(h));
      grid.setAttribute('d', 'M0 ' + (h / 2) + 'H' + w);
      build(); frame(); return true;
    }
    layout();
    window.addEventListener('resize', layout);
    visibleLoop(tr, (t) => {
      if (!w && !layout()) return;
      const dt = prevT ? Math.min(t - prevT, 50) : 16; // clamp after a pause: no catch-up burst
      prevT = t; acc += dt;
      let added = false;
      while (acc >= STEP) { acc -= STEP; samples.shift(); samples.push(next()); added = true; }
      if (added) build();
      frame();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
