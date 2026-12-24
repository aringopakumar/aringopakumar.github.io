// Light/dark toggle. Follows the system setting until the visitor picks a mode,
// then remembers the pick. The saved choice is applied in <head> before first paint.
(() => {
  const root = document.documentElement;
  const button = document.querySelector('.theme');
  if (!button) return;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  const current = () => root.dataset.theme || (system.matches ? 'dark' : 'light');

  function update() {
    const next = current() === 'dark' ? 'light' : 'dark';
    button.textContent = next === 'light' ? 'Light' : 'Dark';
    button.setAttribute('aria-label', `Switch to ${next} mode`);
    if (root.dataset.theme) {
      const bg = root.dataset.theme === 'dark' ? '#111214' : '#fdfdfc';
      metas.forEach((m) => { m.content = bg; });
    }
  }

  button.addEventListener('click', () => {
    root.dataset.theme = current() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
    update();
  });
  system.addEventListener('change', update);
  update();
  button.hidden = false;
})();
