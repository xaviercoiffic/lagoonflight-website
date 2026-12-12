/* LagoonFLIGHT: article contents (.toc). Marks the section being read with aria-current. */
(() => {
  const links = [...document.querySelectorAll('.toc a[href^="#"]')];
  if (!links.length) return;
  const heads = links.map(a => document.getElementById(a.getAttribute('href').slice(1)));
  let ticking = false;
  const mark = () => {
    ticking = false;
    const line = innerHeight * 0.35;
    let cur = 0;
    heads.forEach((h, i) => { if (h && h.getBoundingClientRect().top <= line) cur = i; });
    links.forEach((a, i) => a.setAttribute('aria-current', String(i === cur)));
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(mark); } }, { passive: true });
  mark();
})();
