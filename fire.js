// Fig. 0: a toy wildfire-spread model. A fire starts at one point and a westerly
// wind carries it across a field of fuel. Click anywhere on it to start another.
(() => {
  const canvas = document.getElementById('fire');
  const ctx = canvas && canvas.getContext('2d');
  if (!ctx) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = matchMedia('(prefers-color-scheme: dark)');

  const GAP = 8;            // CSS px between dots
  const R = 1.2;            // dot radius
  const TICK = 90;          // ms per step
  const SPREAD = 0.12;      // ignition chance per neighbour per step, before wind and fuel
  const WIND = 1.4;         // how strongly spread favours the east
  const HOLD = 1500, REGROW = 1500;

  const NEIGHBOURS = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const d = Math.hypot(dx, dy);
    NEIGHBOURS.push([dx, dy, Math.exp((WIND * dx) / d) / d]);
  }

  let W = 0, H = 0, cols = 0, rows = 0, ox = 0, oy = 0, dpr = 1;
  let fuel, state, heat, life;   // state: 0 unburnt, 1 burning, 2 burnt
  let burning = 0, burnt = 0;
  let dotColor = '', charColor = '', fireColor = '';
  let phase = 'burn', phaseAt = 0, regrow = 0;
  let raf = 0, lastTick = 0, onScreen = true;

  // Smooth value noise, so fuel (and so the shape of the front) varies in patches.
  function valueNoise() {
    const perm = new Uint8Array(256), val = new Float32Array(256);
    for (let i = 0; i < 256; i++) { perm[i] = i; val[i] = Math.random(); }
    for (let i = 255; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    const at = (x, y) => val[perm[(perm[x & 255] + y) & 255]];
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      const u = x - xi, v = y - yi;
      const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
    };
  }

  function field() {
    const noise = valueNoise();
    const n = cols * rows;
    fuel = new Float32Array(n);
    state = new Uint8Array(n);
    heat = new Uint8Array(n);
    life = new Uint8Array(n);
    burning = burnt = 0;
    regrow = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      fuel[y * cols + x] = 0.45 + 0.55 * noise(x * 0.12, y * 0.18);
    }
  }

  function ignite(i) {
    if (state[i]) return;
    state[i] = 1;
    life[i] = heat[i] = 6 + ((Math.random() * 4) | 0);
    burning++;
  }

  function light(x, y) {
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) ignite(ny * cols + nx);
    }
  }

  function lightStart() {
    light(Math.round(cols * 0.05), Math.round((rows - 1) * (0.3 + 0.4 * Math.random())));
  }

  function step() {
    const lit = [];
    for (let i = 0; i < state.length; i++) {
      if (state[i] !== 1) continue;
      const x = i % cols, y = (i - x) / cols;
      const vigour = 0.4 + (0.6 * heat[i]) / life[i];
      for (const [dx, dy, w] of NEIGHBOURS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const j = ny * cols + nx;
        if (!state[j] && Math.random() < SPREAD * w * vigour * fuel[j]) lit.push(j);
      }
      if (--heat[i] === 0) { state[i] = 2; burning--; burnt++; }
    }
    for (const j of lit) ignite(j);
  }

  function addDot(i, r) {
    const x = i % cols, y = (i - x) / cols;
    const cx = ox + x * GAP, cy = oy + y * GAP;
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, 6.2832);
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    for (let i = 0; i < state.length; i++) if (!state[i] || (regrow && state[i] === 2)) addDot(i, R);
    ctx.fill();
    if (burnt) {
      ctx.globalAlpha = 1 - regrow;
      ctx.fillStyle = charColor;
      ctx.beginPath();
      for (let i = 0; i < state.length; i++) if (state[i] === 2) addDot(i, R);
      ctx.fill();
    }
    ctx.fillStyle = fireColor;
    for (let i = 0; i < state.length; i++) {
      if (state[i] !== 1) continue;
      const k = heat[i] / life[i];   // 1 when freshly lit, near 0 when nearly out
      ctx.globalAlpha = 0.35 + 0.65 * k;
      ctx.beginPath();
      addDot(i, R * (1.15 + 0.6 * k));
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    raf = 0;
    if (phase === 'burn' && now - lastTick >= TICK) {
      lastTick = now;
      step();
      draw();
      if (!burning) { phase = 'hold'; phaseAt = now; }
    } else if (phase === 'hold' && now - phaseAt >= HOLD) {
      phase = 'regrow'; phaseAt = now;
    } else if (phase === 'regrow') {
      regrow = Math.min(1, (now - phaseAt) / REGROW);
      if (regrow === 1) { field(); lightStart(); phase = 'burn'; }
      draw();
    }
    schedule();
  }

  function schedule() {
    if (!raf && cols && onScreen && !document.hidden && !still.matches) raf = requestAnimationFrame(frame);
  }

  function start() {
    if (!cols) return;
    field();
    lightStart();
    if (still.matches) while (burning && burnt < state.length * 0.4) step();
    else for (let i = 0; i < 10 && burning; i++) step();
    phase = 'burn';
    draw();
    schedule();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.round(rect.width), h = Math.round(rect.height);
    if (!w || !h) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const c = Math.floor((w - 4) / GAP) + 1, r = Math.floor((h - 4) / GAP) + 1;
    ox = (w - (c - 1) * GAP) / 2;
    oy = (h - (r - 1) * GAP) / 2;
    const changed = c !== cols || r !== rows;
    W = w; H = h; cols = c; rows = r;
    if (changed) start();
    else draw();
  }

  function colours() {
    const cs = getComputedStyle(canvas);
    dotColor = cs.getPropertyValue('--fire-dot').trim() || 'rgba(20,22,26,.22)';
    charColor = cs.getPropertyValue('--fire-char').trim() || 'rgba(20,22,26,.82)';
    fireColor = cs.getPropertyValue('--accent').trim() || '#d65a00';
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (still.matches || !cols) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(cols - 1, Math.round((e.clientX - rect.left - ox) / GAP)));
    const y = Math.max(0, Math.min(rows - 1, Math.round((e.clientY - rect.top - oy) / GAP)));
    // Light it where they clicked. If that ground has already burnt, start a fresh field.
    if (phase !== 'burn' || state[y * cols + x] === 2) field();
    light(x, y);
    phase = 'burn';
    draw();
    schedule();
  });

  const recolour = () => { colours(); if (cols) draw(); };
  scheme.addEventListener('change', recolour);
  new MutationObserver(recolour)
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  still.addEventListener('change', start);
  document.addEventListener('visibilitychange', schedule);
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; schedule(); }).observe(canvas);
  colours();
  new ResizeObserver(resize).observe(canvas);
})();
