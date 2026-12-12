/* LagoonFLIGHT: waiting list form (/waiting-list/).
 *
 * Prefill from the URL: ?tour=sunset|experience|discovery|privilege|excellence&type=single|duo&date=YYYY-MM-DD
 * and, from the booking calendar, ?date=YYYY-MM-DD&flights=<product:type,...> (same encoding as book.js).
 *
 * WAITLIST_API: endpoint of the ops platform's waiting list (not built yet). Once set, the form POSTs JSON:
 *   { tour, type, passengers, date, other_dates, flights?, contact: { name, email, whatsapp, hotel },
 *     note, language, source: 'website-waitlist' }
 * DEMO_SUBMIT: while WAITLIST_API is '', pretend the request was received (design preview).
 * !!! Set DEMO_SUBMIT to false (or set WAITLIST_API) before launch, otherwise requests are NOT delivered. !!!
 * With both off, the form shows the request ready to send by WhatsApp or email.
 */
const WAITLIST_API = '';
const WL_DEMO_SUBMIT = true;

(() => {
  const form = document.getElementById('wl-form');
  if (!form) return;
  const WHATSAPP = '23059752424', EMAIL = 'info@lagoonflight.com';
  const NAMES = { sunset: 'Sunset', experience: 'Experience', discovery: 'Discovery', privilege: 'Privilege', excellence: 'Excellence' };
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const dateIn = $('wl-date');
  dateIn.min = iso(tomorrow);
  const longDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); };
  const radio = (name, v) => { const r = form.querySelector(`input[name="${name}"][value="${v}"]`); if (r) r.checked = true; return !!r; };
  const val = name => (form.querySelector(`input[name="${name}"]:checked`) || {}).value;

  /* ---- prefill ---------------------------------------------------------- */
  const q = new URLSearchParams(location.search);
  let fromBook = '';
  if (q.get('flights')) {
    const list = q.get('flights').split(',').map(x => x.split(':')).filter(([t]) => NAMES[t]);
    if (list.length) {
      radio('tour', list[0][0]); radio('type', list[0][1] === 'duo' ? 'duo' : 'single');
      const pax = list.reduce((n, [, ty]) => n + (ty === 'duo' ? 2 : 1), 0);
      $('wl-pax').value = String(Math.min(6, Math.max(1, pax)));
      if (list.length > 1) {
        fromBook = q.get('flights');
        const note = $('wl-from-book');
        note.textContent = `From your booking: ${list.map(([t, ty]) => `${NAMES[t]} ${ty === 'duo' ? 'Duo' : 'Single'}`).join(', ')}.`;
        note.hidden = false;
      }
    }
  }
  if (q.get('tour')) radio('tour', q.get('tour'));
  if (q.get('type')) radio('type', q.get('type'));
  const qd = q.get('date');
  if (qd && /^\d{4}-\d{2}-\d{2}$/.test(qd) && qd >= dateIn.min) dateIn.value = qd;
  // a Duo needs at least two passengers
  const syncPax = () => { if (val('type') === 'duo' && +$('wl-pax').value < 2) $('wl-pax').value = '2'; };
  form.querySelectorAll('input[name="type"]').forEach(r => r.addEventListener('change', syncPax));
  $('wl-pax').addEventListener('change', () => { if (+$('wl-pax').value < 2 && val('type') === 'duo') radio('type', 'single'); });
  syncPax();

  /* ---- validation ------------------------------------------------------- */
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const tel = el => (el.intlValue ? el.intlValue() : el.value).trim();
  const phoneOk = v => /^\+?[\d\s().-]{7,20}$/.test(v) && v.replace(/\D/g, '').length >= 7;
  let submitted = false;
  function validate() {
    const bad = [];
    const mark = (field, ok) => { $(field).classList.toggle('is-invalid', !ok); if (!ok) bad.push(field); };
    mark('field-date', !!dateIn.value && dateIn.value >= dateIn.min);
    mark('field-name', !!$('wl-name').value.trim());
    mark('field-email', emailOk($('wl-email').value.trim()));
    const wa = tel($('wl-wa'));
    $('wl-wa-err').textContent = wa ? 'Enter the number with its country code.' : 'Enter your WhatsApp number.';
    mark('field-wa', !!wa && phoneOk(wa));
    mark('field-consent', $('wl-consent').checked);
    return bad;
  }
  form.addEventListener('input', () => { if (submitted) validate(); });
  form.addEventListener('change', () => { if (submitted) validate(); });

  function payload() {
    return {
      tour: val('tour'), type: val('type'), passengers: +$('wl-pax').value,
      date: dateIn.value, other_dates: $('wl-other').value.trim(),
      ...(fromBook ? { flights: fromBook } : {}),
      contact: { name: $('wl-name').value.trim(), email: $('wl-email').value.trim(), whatsapp: tel($('wl-wa')), hotel: $('wl-hotel').value.trim() },
      note: $('wl-note').value.trim(),
      language: (document.documentElement.lang || 'en').slice(0, 2),
      source: 'website-waitlist'
    };
  }
  const text = p => [
    'Waiting list request (lagoonflight.com)', '',
    `Flight: ${NAMES[p.tour]} · ${p.type === 'duo' ? 'Duo' : 'Single'} · ${p.passengers} passenger${p.passengers > 1 ? 's' : ''}`,
    ...(p.flights ? [`From booking: ${p.flights}`] : []),
    `Preferred date: ${longDate(p.date)}`,
    ...(p.other_dates ? [`Other days: ${p.other_dates}`] : []), '',
    `Name: ${p.contact.name}`, `Email: ${p.contact.email}`, `WhatsApp: ${p.contact.whatsapp}`,
    ...(p.contact.hotel ? [`Staying at: ${p.contact.hotel}`] : []),
    ...(p.note ? ['', p.note] : [])
  ].join('\n');

  const done = $('wl-done');
  function show(mode, p) {
    const out = k => done.querySelector(`[data-wl="${k}"]`);
    const fb = done.querySelector('.wl-fallback');
    if (mode === 'sent') {
      out('title').textContent = 'You\'re on the list.';
      out('text').textContent = `We'll message you if a place opens on ${longDate(p.date)}${p.other_dates ? ' or your other days' : ''}.`;
      fb.hidden = true;
    } else {
      out('title').textContent = mode === 'failed' ? 'We couldn\'t send it.' : 'Almost done.';
      out('text').textContent = mode === 'failed' ? 'Nothing was sent. Send your request by WhatsApp or email instead: it\'s already written.' : 'Send your request by WhatsApp or email: it\'s already written.';
      const t = text(p);
      done.querySelector('[data-wl-wa]').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(t)}`;
      done.querySelector('[data-wl-mail]').href = `mailto:${EMAIL}?subject=${encodeURIComponent(`Waiting list: ${NAMES[p.tour]}, ${longDate(p.date)}`)}&body=${encodeURIComponent(t)}`;
      fb.hidden = false;
    }
    form.hidden = true; done.hidden = false;
    done.scrollIntoView({ block: 'center' }); done.focus({ preventScroll: true });
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    submitted = true;
    const bad = validate();
    if (bad.length) {
      const f = $(bad[0]); const el = f.querySelector('input, select, textarea');
      f.scrollIntoView({ block: 'center' }); if (el) el.focus({ preventScroll: true });
      return;
    }
    const p = payload();
    if (!WAITLIST_API) {
      if (WL_DEMO_SUBMIT) { console.warn('[waitlist] DEMO: request not delivered (WAITLIST_API not set)', p); show('sent', p); }
      else show('ready', p);
      return;
    }
    const btn = $('wl-send'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    try {
      const r = await fetch(WAITLIST_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
      if (!r.ok) throw new Error(String(r.status));
      show('sent', p);
    } catch { show('failed', p); }
    finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
  });
})();
