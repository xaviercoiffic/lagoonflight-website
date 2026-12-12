/* LagoonFLIGHT — site behaviour (no dependencies) */
(() => {
  'use strict';

  /* ---- Weglot ---------------------------------------------------------
     Paste the project's public API key. Languages are configured in the
     Weglot dashboard (en, fr, de, ru, it). Leave empty to skip loading. */
  const WEGLOT_KEY = '';
  if (WEGLOT_KEY) {
    const s = document.createElement('script');
    s.src = 'https://cdn.weglot.com/weglot.min.js';
    s.onload = () => window.Weglot && Weglot.initialize({
      api_key: WEGLOT_KEY,
      hide_switcher: false,
      switchers: [{ location: { target: '#lang-slot', sibling: null }, style: { full_name: false, with_flags: false } }]
    });
    document.head.appendChild(s);
  }

  /* ---- Tours (single source for picker + chart) ---------------------- */
  const TOURS = {
    experience: { name: 'Experience', min: 15, price: 159, duo: 368, tier: 0,
      blurb: 'The essential flight. Over the underwater waterfall and the calm blue lagoon of Le Morne, with views at take-off and landing.',
      waypoints: ['La Prairie', 'The underwater waterfall', 'Îlot Fourneau', 'Le Morne Village', 'La Prairie'] },
    discovery: { name: 'Discovery', min: 25, price: 205, duo: 460, tier: 1,
      blurb: 'More time over the waterfall, then along the shoreline past Bel Ombre to Rivière des Galets. Time enough for photos.',
      waypoints: ['La Prairie', 'The underwater waterfall', 'Îlot Fourneau', 'Le Morne Village', 'Maconde', 'Bel Ombre', 'Rivière des Galets', 'La Prairie'] },
    privilege: { name: 'Privilege', min: 40, price: 299, duo: 648, tier: 2,
      blurb: 'Our most popular flight. Over the waterfall at a higher altitude, then along the south coast to Souillac and the cliffs of Gris Gris.',
      waypoints: ['La Prairie', 'The underwater waterfall', 'Îlot Fourneau', 'Le Morne Village', 'Maconde', 'Bel Ombre', 'Rivière des Galets', 'Souillac', 'Gris Gris', 'La Prairie'] },
    excellence: { name: 'Excellence', min: 80, price: 520, duo: 1090, tier: 3,
      blurb: 'The whole south and south-east coast: Blue Bay Marine Park, Grand Port and on to Île aux Cerfs, then back to Le Morne.',
      waypoints: ['La Prairie', 'The underwater waterfall', 'Îlot Fourneau', 'Le Morne Village', 'Maconde', 'Bel Ombre', 'Rivière des Galets', 'Souillac', 'Gris Gris', 'Île des Deux Cocos', 'Blue Bay Marine Park', 'Grand Port', 'Île au Phare', 'Île aux Cerfs', 'La Prairie'] }
  };
  const MODE_HINT = {
    single: 'One passenger with the pilot. Friends fly one after the other.',
    duo: 'Two seaplanes fly side by side, one passenger in each, talking by radio.'
  };

  const state = { tour: 'privilege', mode: 'single' };
  try {
    const saved = JSON.parse(sessionStorage.getItem('lf-choice') || 'null');
    if (saved && TOURS[saved.tour]) Object.assign(state, saved);
  } catch (e) { /* storage unavailable */ }
  // a tour page (<body data-tour="…">) always shows its own tour
  const pageTour = document.body.dataset.tour;
  if (TOURS[pageTour]) state.tour = pageTour;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- Route chart: draw segments up to the selected tier ------------ */
  const segs = $$('#chart .seg');
  segs.forEach(p => {
    const len = p.getTotalLength();
    p.style.strokeDasharray = len;
    p.style.strokeDashoffset = len;
    p.dataset.len = len;
  });
  function drawChart(tier, animate) {
    let delay = 0;
    segs.forEach(p => {
      const t = +p.dataset.tier, len = +p.dataset.len;
      const on = t <= tier;
      const dur = animate && !reduce ? Math.min(900, 280 + len * 0.9) : 0;
      p.style.transition = dur ? `stroke-dashoffset ${dur}ms cubic-bezier(.16,1,.3,1) ${on ? delay : 0}ms` : 'none';
      p.style.strokeDashoffset = on ? 0 : len;
      if (on) delay += dur * 0.55;
    });
    $$('#chart .wp').forEach(g => g.classList.toggle('off', +g.dataset.tier > tier));
  }

  /* ---- Render state everywhere -------------------------------------- */
  const euro = n => '€' + n.toLocaleString('en');
  function render(animate) {
    const t = TOURS[state.tour];
    // picker rail
    $$('.stop').forEach(b => {
      const bt = TOURS[b.dataset.tour];
      b.setAttribute('aria-checked', String(b.dataset.tour === state.tour));
      b.classList.toggle('is-passed', bt.min < t.min);
      b.tabIndex = b.dataset.tour === state.tour ? 0 : -1;
    });
    const rail = $('.rail');
    if (rail) {
      const was = parseFloat(rail.style.getPropertyValue('--fill')), now = t.min / 80;
      rail.style.setProperty('--fill', now.toFixed(4));
      // the seaplane hops to the new stop, facing the way it flies, then turns back to face right
      const plane = $('.rail-plane');
      if (plane && !isNaN(was) && was !== now) {
        plane.classList.remove('is-flying');
        plane.classList.toggle('is-back', now < was);
        void plane.offsetWidth;
        plane.classList.add('is-flying');
        clearTimeout(plane._t);
        plane._t = setTimeout(() => plane.classList.remove('is-flying', 'is-back'), 760);
      }
    }
    $$('.mode [data-mode]').forEach(b => {
      b.setAttribute('aria-checked', String(b.dataset.mode === state.mode));
      b.tabIndex = b.dataset.mode === state.mode ? 0 : -1;
    });
    const form = $('#picker');
    if (form) {
      form.tour.value = state.tour;
      form.type.value = state.mode;
    }
    const out = (k, fn) => $$(`[data-out="${k}"]`).forEach(fn);
    out('name-long', el => { el.textContent = `${t.name} · ${t.min} minutes`; });
    out('mode-hint', el => { el.textContent = MODE_HINT[state.mode]; });
    out('price', el => {
      if (state.mode === 'duo' && t.duo == null) {
        el.innerHTML = '<span class="tbc">Duo price TBC</span>';
      } else {
        el.innerHTML = `<small>from</small>${euro(state.mode === 'duo' ? t.duo : t.price)}`;
      }
    });
    out('per', el => {
      el.textContent = state.mode === 'duo'
        ? 'for two · two seaplanes'
        : 'per passenger';
    });
    // chart
    $$('.chart-tabs [data-tour]').forEach(b => {
      const on = b.dataset.tour === state.tour;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    out('title', el => { el.innerHTML = `${t.name} <span>· ${t.min} min</span>`; });
    out('blurb', el => { el.textContent = t.blurb; });
    out('waypoints', el => {
      const last = t.waypoints.length - 1;
      el.innerHTML = t.waypoints.map((w, i) => {
        const cls = [i === 0 || i === last ? 'is-base' : '', /waterfall/i.test(w) ? 'is-key' : ''].filter(Boolean).join(' ');
        return `<li${cls ? ` class="${cls}"` : ''}>${w}</li>`;
      }).join('');
    });
    out('href', el => { el.href = `/seaplane-tours/${state.tour}/`; });
    // every booking link carries the current choice (a link may fix its own type, e.g. the Duo CTA)
    $$('a[href^="/book/"]').forEach(a => {
      // links that name their own tour (tour cards, mega menu) keep it: never book what the button doesn't say
      if (a.dataset.tour === undefined && !a.dataset.typeChecked) {
        const own = new URL(a.href, location.href).searchParams.get('tour');
        a.dataset.tour = own || '';
      }
      if (a.dataset.tour) return;
      const fixed = a.dataset.type || (new URL(a.href, location.href).searchParams.get('type') === 'duo' && !a.dataset.typeChecked ? 'duo' : null);
      if (fixed && !a.dataset.type) a.dataset.type = fixed;
      a.dataset.typeChecked = '1';
      a.href = `/book/?tour=${state.tour}&type=${a.dataset.type || state.mode}`;
    });
    // on small screens, slide the map so the end of the selected route is in view
    const frame = $('.chart-frame');
    if (frame && frame.scrollWidth > frame.clientWidth + 4) {
      // keep the start and the waterfall label in view; only Excellence slides to the far east
      const target = (t.tier === 3 ? 1 : 0) * (frame.scrollWidth - frame.clientWidth);
      frame.scrollTo({ left: target, behavior: animate && !reduce ? 'smooth' : 'auto' });
    }
    drawChart(t.tier, animate);
    try { sessionStorage.setItem('lf-choice', JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function setTour(k, focus) {
    if (!TOURS[k] || k === state.tour) return;
    state.tour = k;
    render(true);
    if (focus) focus.focus();
  }

  // radio-group keyboard (arrow keys) for rail + mode + chart tabs
  function arrowNav(group, items, onPick) {
    group.addEventListener('keydown', e => {
      const i = items.indexOf(document.activeElement);
      if (i < 0) return;
      let n = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % items.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + items.length) % items.length;
      if (e.key === 'Home') n = 0;
      if (e.key === 'End') n = items.length - 1;
      if (n == null) return;
      e.preventDefault();
      onPick(items[n]);
      items[n].focus();
    });
  }

  const stops = $$('.stop');
  stops.forEach(b => b.addEventListener('click', () => setTour(b.dataset.tour)));
  if (stops.length) arrowNav($('.rail'), stops, b => setTour(b.dataset.tour));

  const modes = $$('.mode [data-mode]');
  modes.forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; render(false); }));
  if (modes.length) arrowNav($('.mode'), modes, b => { state.mode = b.dataset.mode; render(false); });

  const tabs = $$('.chart-tabs [data-tour]');
  tabs.forEach(b => b.addEventListener('click', () => setTour(b.dataset.tour)));
  if (tabs.length) arrowNav($('.chart-tabs'), tabs, b => setTour(b.dataset.tour));

  render(false);

  // draw the route the first time the chart scrolls into view
  const chart = $('#chart');
  if (chart && 'IntersectionObserver' in window) {
    drawChart(-1, false);
    const io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) { drawChart(TOURS[state.tour].tier, true); io.disconnect(); }
    }, { threshold: 0.2 });
    io.observe(chart);
  }

  /* ---- Photo pins: keep labels on their real place under object-fit:cover */
  const view = $('#view'), img = $('#view-img');
  const pins = $$('.pin');
  function placePins() {
    if (!view || !img) return;
    const cw = view.clientWidth, ch = view.clientHeight;
    const iw = img.naturalWidth || 2000, ih = img.naturalHeight || 1333;
    const s = Math.max(cw / iw, ch / ih);
    const rw = iw * s, rh = ih * s;
    const pos = getComputedStyle(img).objectPosition.split(' ').map(v => parseFloat(v) / 100);
    const ox = (cw - rw) * (isNaN(pos[0]) ? .5 : pos[0]);
    const oy = (ch - rh) * (isNaN(pos[1]) ? .5 : pos[1]);
    const copy = $('.hero-copy');
    const cr = copy ? copy.getBoundingClientRect() : null, vr = view.getBoundingClientRect();
    pins.forEach(p => {
      const x = ox + (+p.dataset.x) * rw, y = oy + (+p.dataset.y) * rh;
      const len = parseFloat(getComputedStyle(p).getPropertyValue('--len')) || 60;
      // hide a pin if it falls off-frame or its label would collide with the headline
      // near the top edge the label hangs below the point instead of above it
      p.classList.toggle('down', y - len < 130);
      let hide = x < 24 || x > cw - 24 || y > ch - 12;
      p.hidden = hide;
      p.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      if (!hide && cr) {
        // hide when the dot or its label would touch the headline block
        const lab = p.querySelector('.pin-label');
        if (!p.dataset.side) p.dataset.side = p.classList.contains('left') ? 'left' : 'right';
        p.classList.toggle('left', p.dataset.side === 'left');
        let r = lab.getBoundingClientRect();
        if (r.right > vr.right - 12) p.classList.add('left');
        else if (r.left < vr.left + 12) p.classList.remove('left');
        const lb = lab.getBoundingClientRect();
        const box = { l: Math.min(lb.left, vr.left + x) - 16, r: Math.max(lb.right, vr.left + x) + 16,
                      t: Math.min(lb.top, vr.top + y) - 16, b: Math.max(lb.bottom, vr.top + y) + 16 };
        const avoid = [cr, $('.site-head')].map(r => r && r.getBoundingClientRect ? r.getBoundingClientRect() : r);
        if (avoid.some(r => r && box.l < r.right && box.r > r.left && box.t < r.bottom && box.b > r.top)) p.hidden = true;
      }
    });
  }
  if (view && img && pins.length) {
    const go = () => { placePins(); requestAnimationFrame(() => { const p = $('.pins'); if (p) p.classList.add('is-in'); }); };
    if (img.complete) go(); else img.addEventListener('load', go, { once: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placePins);
    if ('ResizeObserver' in window) new ResizeObserver(placePins).observe(view);
    else window.addEventListener('resize', placePins);
  }

  /* ---- Mobile menu --------------------------------------------------- */
  const menuBtn = $('.menu-btn'), nav = $('#nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        nav.classList.remove('is-open'); menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.focus();
      }
    });
  }

  /* ---- Vimeo video layers: load on demand, reveal only once playing ---- */
  const noMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = navigator.connection && navigator.connection.saveData;
  const vimeoFrames = new Map();
  window.addEventListener('message', e => {
    if (!/^https:\/\/player\.vimeo\.com$/.test(e.origin)) return;
    let d = e.data; try { if (typeof d === 'string') d = JSON.parse(d); } catch (_) { return; }
    const layer = [...vimeoFrames.keys()].find(l => vimeoFrames.get(l).contentWindow === e.source);
    if (!layer || !d) return;
    const post = msg => e.source.postMessage(JSON.stringify(msg), 'https://player.vimeo.com');
    if (d.event === 'ready') { post({ method: 'addEventListener', value: 'play' }); post({ method: 'addEventListener', value: 'timeupdate' }); }
    if (d.event === 'play' || d.event === 'timeupdate' || d.event === 'playProgress') {
      layer.classList.add('is-playing');
      const host = layer.closest('.window-view'); if (host) host.classList.add('has-video');
    }
  });
  const vimeoMount = (layer, id) => {
    if (vimeoFrames.has(layer)) return vimeoFrames.get(layer);
    const f = document.createElement('iframe');
    f.src = `https://player.vimeo.com/video/${id}?background=1&autoplay=1&muted=1&loop=1&autopause=0&dnt=1&api=1`;
    f.allow = 'autoplay; fullscreen; picture-in-picture'; f.title = ''; f.tabIndex = -1; f.loading = 'eager';
    layer.appendChild(f); vimeoFrames.set(layer, f); return f;
  };
  const vimeoCmd = (layer, method) => { const f = vimeoFrames.get(layer); if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ method }), 'https://player.vimeo.com'); };

  if (!noMotion && !saveData) {
    const heroLayer = $('.window-view .vid-layer');
    if (heroLayer) {
      const start = () => vimeoMount(heroLayer, heroLayer.dataset.vimeo);
      if (document.readyState === 'complete') setTimeout(start, 300); else window.addEventListener('load', () => setTimeout(start, 300), { once: true });
    }
    const cards = $$('.tour-card[data-vimeo]');
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const play = card => { const l = card.querySelector('.vid-layer'); if (vimeoFrames.has(l)) vimeoCmd(l, 'play'); else vimeoMount(l, card.dataset.vimeo); };
    const stop = card => { const l = card.querySelector('.vid-layer'); vimeoCmd(l, 'pause'); };
    if (canHover) {
      cards.forEach(card => {
        card.addEventListener('mouseenter', () => play(card));
        card.addEventListener('mouseleave', () => stop(card));
        card.addEventListener('focusin', () => play(card));
        card.addEventListener('focusout', () => stop(card));
      });
    } else if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => entries.forEach(en => en.intersectionRatio > .7 ? play(en.target) : stop(en.target)), { threshold: [0, .7] });
      cards.forEach(c => io.observe(c));
    }
  }

  /* ---- AI booking assistant --------------------------------------------
     The agent, its tools and records live in the ops platform behind a public
     chat API (ops docs §10). Set CHAT_API to its endpoint to switch the widget on.
     Expected contract: POST {messages:[{role,content}], lang} -> {reply}. */
  const CHAT_API = '';
  const aiBtn = $('.head-ai'), ai = $('#assistant');
  if (aiBtn && ai) {
    const log = $('.assistant-log', ai), form = $('.assistant-form', ai), input = $('#assistant-input');
    const offline = $('.assistant-offline', ai), suggest = $('.assistant-suggest', ai);
    const history = [];
    const setAi = open => {
      ai.hidden = !open; aiBtn.setAttribute('aria-expanded', String(open));
      if (open) input.focus(); else aiBtn.focus();
    };
    aiBtn.addEventListener('click', () => setAi(ai.hidden));
    $('.assistant-close', ai).addEventListener('click', () => setAi(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !ai.hidden) setAi(false); });
    ai.setAttribute('data-lenis-prevent', '');
    const add = (text, who) => { const p = document.createElement('p'); p.className = 'msg ' + who; p.textContent = text; log.appendChild(p); log.scrollTop = log.scrollHeight; return p; };
    const ask = async text => {
      text = text.trim(); if (!text) return;
      add(text, 'me'); input.value = ''; suggest.hidden = true;
      if (!CHAT_API) { offline.hidden = false; return; }
      history.push({ role: 'user', content: text });
      const wait = add('Typing…', 'bot typing');
      try {
        const r = await fetch(CHAT_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history, lang: document.documentElement.lang }) });
        if (!r.ok) throw new Error(r.status);
        const d = await r.json();
        wait.remove(); add(d.reply || '', 'bot'); history.push({ role: 'assistant', content: d.reply || '' });
      } catch (err) { wait.remove(); offline.hidden = false; }
    };
    form.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
    $$('button', suggest).forEach(b => b.addEventListener('click', () => ask(b.textContent)));
  }

  /* ---- Tours dropdown ------------------------------------------------ */
  const dropBtn = $('.nav-drop > button'), dropPanel = $('#tours-menu');
  if (dropBtn && dropPanel) {
    const setDrop = open => { dropPanel.classList.toggle('is-open', open); dropBtn.setAttribute('aria-expanded', String(open)); };
    dropBtn.addEventListener('click', e => { e.stopPropagation(); setDrop(!dropPanel.classList.contains('is-open')); });
    document.addEventListener('click', e => { if (!e.target.closest('.nav-drop')) setDrop(false); });
    // hover intent on desktop pointers
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const drop = dropBtn.closest('.nav-drop'); let t;
      drop.addEventListener('mouseenter', () => { if (window.innerWidth > 960) { clearTimeout(t); t = setTimeout(() => setDrop(true), 90); } });
      drop.addEventListener('mouseleave', () => { if (window.innerWidth > 960) { clearTimeout(t); t = setTimeout(() => setDrop(false), 220); } });
    }
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && dropPanel.classList.contains('is-open')) { setDrop(false); dropBtn.focus(); } });
  }

  /* ---- Picker height feeds the headline position ---------------------- */
  const pickerEl = $('#picker');
  if (pickerEl && 'ResizeObserver' in window) {
    new ResizeObserver(() => document.documentElement.style.setProperty('--picker-h', pickerEl.offsetHeight + 'px')).observe(pickerEl);
  }

  /* ---- Reviews scroller ---------------------------------------------- */
  const quotes = $('#quotes');
  $$('.quote-nav button').forEach(b => b.addEventListener('click', () => {
    const card = quotes.querySelector('figure');
    const step = card ? card.getBoundingClientRect().width + 18 : 320;
    quotes.scrollBy({ left: step * +b.dataset.dir, behavior: reduce ? 'auto' : 'smooth' });
  }));
  // arrows switch off at either end
  const qNav = $$('.quote-nav button');
  const qEnds = () => {
    if (!quotes) return;
    const max = quotes.scrollWidth - quotes.clientWidth - 2;
    qNav.forEach(b => { b.disabled = +b.dataset.dir < 0 ? quotes.scrollLeft <= 2 : quotes.scrollLeft >= max; });
    const nav = $('.quote-nav'); if (nav) nav.hidden = max <= 2;
  };
  if (quotes) { quotes.addEventListener('scroll', qEnds, { passive: true }); window.addEventListener('resize', qEnds); qEnds(); }
})();

/* Looping plane beside "Before you fly": runs only while on screen; still under reduced motion. */
(() => {
  const svg = document.querySelector('.loop-plane');
  if (!svg || !svg.pauseAnimations) return;
  svg.pauseAnimations();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { svg.setCurrentTime(3.4); return; }
  new IntersectionObserver(([e]) => e.isIntersecting ? svg.unpauseAnimations() : svg.pauseAnimations(), { threshold: 0.2 }).observe(svg);
})();

/* Mark the menu link for the current section. */
(() => {
  const path = location.pathname.replace(/index\.html$/, '');
  document.querySelectorAll('.site-head .nav a[href^="/"]').forEach(a => {
    const href = a.getAttribute('href');
    if (href !== '/' && (path === href || (href.length > 1 && path.startsWith(href) && !a.closest('.drop-panel')))) a.setAttribute('aria-current', 'page');
  });
  if (path.startsWith('/seaplane-tours/') || path.startsWith('/duo-flights/')) {
    const b = document.querySelector('.nav-drop > button'); if (b) b.classList.add('is-current');
  }
})();

/* Cookie consent. Choice stored in localStorage 'lf-consent' as {v, analytics, at}.
   Nothing optional loads before consent: scripts that need it check window.lfConsent.analytics
   or listen for the 'lf:consent' event (detail = the stored choice). Re-ask when CONSENT_V changes. */
(() => {
  const CONSENT_V = 1, KEY = 'lf-consent';
  const box = document.getElementById('cookie');
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (_) {}
  if (saved && saved.v !== CONSENT_V) saved = null;
  window.lfConsent = saved || { v: CONSENT_V, analytics: false, at: null };
  if (!box) return;
  let opener = null;
  const show = from => { opener = from || null; box.hidden = false; box.querySelector('[data-consent="all"]').focus({ preventScroll: true }); };
  const hide = () => { box.hidden = true; if (opener) opener.focus(); };
  box.querySelectorAll('[data-consent]').forEach(b => b.addEventListener('click', () => {
    const choice = { v: CONSENT_V, analytics: b.dataset.consent === 'all', at: new Date().toISOString() };
    try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch (_) {}
    window.lfConsent = choice;
    document.dispatchEvent(new CustomEvent('lf:consent', { detail: choice }));
    hide();
  }));
  document.querySelectorAll('[data-cookie-open]').forEach(b => b.addEventListener('click', () => show(b)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden && saved) hide(); });
  if (!saved) setTimeout(() => { box.hidden = false; }, 600);
})();

/* Route stop lists: hide the dotted connector on the last stop of each wrapped line. */
(() => {
  const lists = document.querySelectorAll('.route-stops');
  if (!lists.length) return;
  const mark = () => lists.forEach(ol => {
    const li = [...ol.children];
    li.forEach((el, i) => el.classList.toggle('is-eol', i < li.length - 1 && li[i + 1].offsetTop > el.offsetTop + 4));
  });
  const ro = 'ResizeObserver' in window ? new ResizeObserver(mark) : null;
  lists.forEach(ol => { ro ? ro.observe(ol) : 0; new MutationObserver(mark).observe(ol, { childList: true }); });
  if (document.fonts) document.fonts.ready.then(mark);
  mark();
})();
