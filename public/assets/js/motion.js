/* LagoonFLIGHT · scroll motion (GSAP + ScrollTrigger + SplitText + Lenis)
   Everything here is progressive: without JS, or with reduced motion, the page
   renders fully static. The `gs` class (set in <head>) only pre-hides the hero copy
   so its entrance has no flash; it is removed here, or by a fail-safe timer. */
(() => {
  const html = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !window.gsap || !window.ScrollTrigger) { html.classList.remove('gs'); return; }

  const { gsap, ScrollTrigger, SplitText } = window;
  gsap.registerPlugin(ScrollTrigger);
  if (SplitText) gsap.registerPlugin(SplitText);
  const ease = 'expo.out';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ---- Lenis smooth scroll, driven by the GSAP ticker -------------------- */
  let lenis = null;
  if (window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    window.lenis = lenis;
    const headOffset = () => { const h = $('.site-head'); return h ? -(h.getBoundingClientRect().bottom + 16) : 0; };
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (id.length < 2) return;
      const el = document.getElementById(id.slice(1));
      if (!el) return;
      e.preventDefault();
      lenis.scrollTo(el, { offset: headOffset(), duration: 1.4 });
      history.replaceState(null, '', id);
    });
  }

  /* Line masks clip descenders (g, y) and accents (Î) with tight line-heights:
     give each mask breathing room and cancel it with a negative margin. */
  const padMasks = self => (self.masks || []).forEach(m => { m.style.padding = '0.14em 0.06em 0.2em'; m.style.margin = '-0.14em -0.06em -0.2em'; });

  /* Line-by-line reveal for a heading; re-splits on resize. */
  const revealLines = (el, vars = {}) => {
    if (!SplitText) return gsap.from(el, { y: 40, autoAlpha: 0, duration: 1, ease, ...vars });
    return SplitText.create(el, {
      type: 'lines', mask: 'lines', autoSplit: true,
      onSplit: self => (padMasks(self), gsap.from(self.lines, { yPercent: 110, duration: 1.2, ease, stagger: 0.09, ...vars }))
    });
  };

  /* ---- Hero entrance ----------------------------------------------------- */
  const heroLayers = $$('.window-view > picture, .window-view > .pins, .window-view > .vid-layer');
  const startHero = () => {
    const tl = gsap.timeline({ defaults: { ease } });
    tl.from(heroLayers, { scale: 1.1, duration: 2.4, ease: 'power3.out', transformOrigin: '50% 50%' }, 0);
    const heroTitle = $('.hero-copy h1') || $('.page-head h1');
    if (SplitText && heroTitle) {
      SplitText.create(heroTitle, {
        type: 'lines', mask: 'lines', autoSplit: true,
        onSplit: self => (padMasks(self), tl.from(self.lines, { yPercent: 110, duration: 1.3, stagger: 0.1 }, 0.25))
      });
    }
    tl.from('.hero-copy .crumbs, .page-head .crumbs', { y: 16, autoAlpha: 0, duration: 1 }, 0.1)
      .from('.page-head .lede, .page-head .meta, .page-head-grid > :not(:first-child)', { y: 24, autoAlpha: 0, duration: 1, stagger: 0.08 }, 0.5)
      .from('.hero-copy .ctas', { y: 24, autoAlpha: 0, duration: 1 }, 0.8)
      .from('.hero-kicker', { y: 24, autoAlpha: 0, duration: 1 }, 0.15)
      .from('.hero-sub', { y: 24, autoAlpha: 0, duration: 1 }, 0.55)
      .from('.hero-desc', { y: 24, autoAlpha: 0, duration: 1 }, 0.65)
      .from('.hero-cta', { y: 24, autoAlpha: 0, duration: 1 }, 0.8)
      .from('.site-head', { y: -30, autoAlpha: 0, duration: 1.1 }, 0.1);
    html.classList.remove('gs');
  };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(startHero);

  /* Hero drifts and the copy lifts away as you scroll past it. */
  if ($('.window')) {
    gsap.to(heroLayers, { yPercent: 10, ease: 'none', scrollTrigger: { trigger: '.window', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero-copy', { yPercent: -30, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.window', start: '35% top', end: 'bottom top', scrub: true } });
  }

  /* ---- Section headings -------------------------------------------------- */
  $$('.h-section, .h-sub, .close-copy h2, .safety-statement').filter(h => !h.closest('.hero-copy, .page-head')).forEach(h => {
    revealLines(h, { scrollTrigger: { trigger: h, start: 'top 88%', once: true } });
  });

  /* ---- Fade-up for supporting copy, batched as it enters ----------------- */
  const fadeSel = [
    '.picker', '.picker-note', '.eyebrow', '.tours-sub', '.tours-head p',
    '.route-copy .lede', '.route-copy .body', '.route-copy .link-arrow', '.chart-tabs', '.chart-frame', '.chart-meta',
    '.duo-copy > :not(h2)', '.safety-copy > :not(.safety-statement):not(.vh)',
    '.practical-head p', '.qa > div', '.practical-head + * .link-arrow',
    '.reviews-head .quote-row', '.journal-head .link-arrow', '.post',
    '.close-copy > :not(h2)', '.foot-grid > *', '.foot-top > *', '.partners',
    '.facts', '.cols > * > :not(h2)', '.steps > li', '.points > *', '.prose > *', '.notice', '.compare-wrap',
    '.photo-row figure', '.related > *', '.reach-list > *', '.summary'
  ].join(',');
  const fades = $$(fadeSel);
  gsap.set(fades, { y: 40, autoAlpha: 0 });
  ScrollTrigger.batch(fades, {
    start: 'top 90%', once: true,
    onEnter: batch => gsap.to(batch, { y: 0, autoAlpha: 1, duration: 1.1, ease, stagger: 0.08, overwrite: true })
  });

  /* ---- Tour cards rise in, staggered ------------------------------------- */
  const cards = $$('.tour-card');
  if (cards.length) {
    gsap.set(cards, { y: 90, autoAlpha: 0 });
    ScrollTrigger.batch(cards, {
      start: 'top 92%', once: true,
      onEnter: batch => gsap.to(batch, { y: 0, autoAlpha: 1, duration: 1.3, ease, stagger: 0.1, overwrite: true })
    });
  }

  /* ---- Reviews slide in from the right ----------------------------------- */
  const quotes = $$('.quotes figure');
  if (quotes.length) {
    gsap.from(quotes, { x: 120, autoAlpha: 0, duration: 1.3, ease, stagger: 0.08, scrollTrigger: { trigger: '.quotes', start: 'top 85%', once: true } });
  }

  /* ---- Split photos: wipe open, then parallax inside the frame ----------- */
  $$('.split-photo').forEach(fig => {
    const img = fig.querySelector('img');
    const fromLeft = !fig.closest('.flip');
    gsap.fromTo(fig, { clipPath: fromLeft ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)' }, {
      clipPath: 'inset(0 0% 0 0%)', duration: 1.6, ease: 'expo.inOut',
      scrollTrigger: { trigger: fig, start: 'top 80%', once: true }
    });
    if (img) {
      gsap.fromTo(img, { yPercent: -7, scale: 1.16 }, {
        yPercent: 7, scale: 1.16, ease: 'none',
        scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    }
  });

  /* ---- Closing photo parallax -------------------------------------------- */
  const closeImg = $('.close-window > picture img');
  if (closeImg) {
    gsap.fromTo(closeImg, { yPercent: -8, scale: 1.18 }, {
      yPercent: 8, scale: 1.18, ease: 'none',
      scrollTrigger: { trigger: '.close-window', start: 'top bottom', end: 'bottom top', scrub: true }
    });
  }

  /* Footer wordmark rises out of the floor. */
  if ($('.foot-mark img')) {
    gsap.from('.foot-mark img', { x: 60, autoAlpha: 0, duration: 1.6, ease, scrollTrigger: { trigger: '.foot-mark', start: 'top 98%', once: true } });
  }

  /* Images below the fold change layout as they load. */
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
