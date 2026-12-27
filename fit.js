// Ends every paragraph marked .fit flush with the right margin.
// Justified text stretches every line except the last. This tries tiny nudges to
// word and letter spacing, keeps the ones whose last line lands full, picks the one
// that leaves the most even spacing on every line, and justifies the last line too.
// If nothing lands, the paragraph is left as plain justified text.
(() => {
  const paras = [...document.querySelectorAll('.fit')];
  if (!paras.length) return;

  // Candidate nudges in px. Tightening costs more than loosening: cramped justified
  // lines look worse than airy ones.
  const NUDGES = [];
  for (let ws = -0.75; ws <= 3 + 1e-9; ws += 0.25) {
    for (let ls = -0.12; ls <= 0.24 + 1e-9; ls += 0.06) {
      const cost = (ws < 0 ? -2.5 * ws : ws) / 2 + (ls < 0 ? -2 * ls : ls) / 0.16;
      NUDGES.push([+ws.toFixed(2), +ls.toFixed(2), cost]);
    }
  }

  function set(p, ws, ls) {
    p.style.wordSpacing = ws ? ws + 'px' : '';
    p.style.letterSpacing = ls ? ls + 'px' : '';
  }

  // Lay the paragraph out ragged-right (justifying never moves a line break) and
  // report how far its last line reaches and how short its worst other line falls.
  function measure(p) {
    p.style.textAlign = 'left';
    const range = document.createRange();
    range.selectNodeContents(p);
    const box = p.getBoundingClientRect();
    const lines = new Map();
    for (const r of range.getClientRects()) {
      if (!r.width) continue;
      const key = Math.round(r.bottom);
      lines.set(key, Math.max(lines.get(key) || 0, r.right - box.left));
    }
    p.style.textAlign = '';
    const widths = [...lines.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1] / box.width);
    const reach = widths.pop() ?? 1;
    const worst = widths.length ? 1 - Math.min(...widths) : 0;
    return { reach, worst };
  }

  function fit(p) {
    p.style.textAlignLast = '';
    let pick = null, fallback = null;
    for (const [ws, ls, cost] of NUDGES) {
      set(p, ws, ls);
      const { reach, worst } = measure(p);
      if (reach > 1.001) continue;
      if (reach >= 0.95) {
        const score = worst + 0.012 * cost;
        if (!pick || score < pick.score) pick = { ws, ls, score };
      } else if (!fallback || reach > fallback.reach) {
        fallback = { ws, ls, reach };
      }
    }
    if (!pick && fallback && fallback.reach >= 0.93) pick = fallback;
    if (pick) {
      set(p, pick.ws, pick.ls);
      p.style.textAlignLast = 'justify';
    } else {
      set(p, 0, 0);
    }
  }

  let width = 0;
  function run() {
    const w = paras[0].parentElement.clientWidth;
    if (w === width) return;
    width = w;
    paras.forEach(fit);
  }

  // Fit as soon as the paragraphs' own font is ready (not every font on the page), then
  // show them. The page hides .fit paragraphs until then, so nobody sees the ragged version.
  function start() {
    run();
    document.documentElement.classList.remove('fitting');
    new ResizeObserver(run).observe(paras[0].parentElement);
  }
  const cs = getComputedStyle(paras[0]);
  const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  if (!document.fonts || document.fonts.check(font)) start();
  else document.fonts.load(font).then(start, start);
})();
