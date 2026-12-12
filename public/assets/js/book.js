/* LagoonFLIGHT: booking request form (/book/).
 *
 * BOOKING_API: base URL of the operations platform's public booking API (not built yet).
 *   While it is '' the form still validates everything, then shows the request ready to send
 *   by WhatsApp or email. Once set, the form POSTs the request as JSON to `${BOOKING_API}/requests`
 *   (path to confirm with the Ops API).
 * AVAILABILITY_API: day-level availability from the ops platform, used by the date calendar.
 *   Contract the ops platform must provide (to be added there: its spec currently says the public
 *   API does not expose live capacity):
 *     GET {AVAILABILITY_API}?flights=<product:type,...>&from=YYYY-MM-DD&to=YYYY-MM-DD
 *       e.g. flights=experience%3Asingle%2Cdiscovery%3Asingle%2Cprivilege%3Aduo (URL-encoded list)
 *       product = experience|discovery|privilege|excellence, type = single|duo
 *     -> { "days": [ { "date": "2026-12-14", "status": "available" | "full" | "closed", "note"?: "Public holiday" } ] }
 *   The engine answers per day whether ALL the requested flights can be scheduled that day.
 *   ("limited", if ever sent, is treated as "available".) "full" = not all of these flights fit that day (a Duo
 *   needs two seaplanes at once, so a day can be open for Singles and full for a Duo); "closed" =
 *   Sundays, holidays, blocked days. Days missing from the answer follow the local rules below.
 *   The calendar asks once per visible month range and caches each answer. On a network error it
 *   falls back to the local rules and shows a short note.
 *   While it is '' (now): local rules. Today and earlier are closed, Sundays are closed, every other
 *   day up to 6 months ahead is available; with DEMO_AVAILABILITY on, sample "full" days are
 *   mixed in for design review. With it off, no invented "full" days.
 *   A "full" day can be pressed: it is not selected, it offers the waiting list for that day.
 * TURNSTILE_SITEKEY: the Cloudflare Turnstile site key for this domain. When set (and BOOKING_API is
 *   set), the Turnstile widget is rendered above the submit button and its token is sent with the
 *   request as `turnstile_token`; the API verifies it server-side. Leave '' until the API exists.
 */
const BOOKING_API = '';
const AVAILABILITY_API = '';
// !!! Sample data for design review only. Set to false (or set AVAILABILITY_API) before launch. !!!
// While true and AVAILABILITY_API is empty, the calendar shows made-up "full" days
// (about 1 open day in 6, seeded by the date so they don't change on reload).
const DEMO_AVAILABILITY = true;
// !!! Design preview only: while BOOKING_API is '', pretend the request reached the booking engine.
// Set to false (or set BOOKING_API) before launch, otherwise requests are NOT delivered. !!!
const DEMO_SUBMIT = true;
// Waiting list for fully booked days. The link carries ?date=YYYY-MM-DD&flights=<same encoding as the
// availability request>; /waiting-list/ reads both to prefill its form.
const WAITLIST_URL = '/waiting-list/';
const TURNSTILE_SITEKEY = '';

(() => {
  const form = document.getElementById('book-form');
  if (!form) return;

  const WHATSAPP = '23059752424';
  const EMAIL = 'info@lagoonflight.com';
  const MAX_KG = 100;
  // Prices in EUR. Single is per passenger; Duo is per pair (two seaplanes). Replace from the API when it exists.
  const TOURS = {
    experience: { name: 'Experience', min: 15, single: 159, duo: 368 },
    discovery: { name: 'Discovery', min: 25, single: 205, duo: 460 },
    privilege: { name: 'Privilege', min: 40, single: 299, duo: 648 },
    excellence: { name: 'Excellence', min: 80, single: 520, duo: 1090 }
  };
  const LANGS = { en: 'English', fr: 'Français', de: 'Deutsch', ru: 'Русский', it: 'Italiano' };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const out = (k, fn) => $$(`[data-out="${k}"]`).forEach(fn);
  const euro = n => '€' + n.toLocaleString('en-GB');

  /* ---- state ---------------------------------------------------------- */
  const params = new URLSearchParams(location.search);
  const state = {
    // the party: a list of flights, each with its own tour. Single = one passenger, one seaplane;
    // Duo = two passengers in two seaplanes flying the same route together.
    flights: [],
    touched: new Set(),
    submitted: false
  };
  let flightSeq = 0;
  const blankPax = () => ({ name: '', weight: '' });
  const newFlight = (type, tour) => ({ uid: ++flightSeq, type, tour, pax: type === 'duo' ? [blankPax(), blankPax()] : [blankPax()], stash: null });
  state.flights.push(newFlight(params.get('type') === 'duo' ? 'duo' : 'single', TOURS[params.get('tour')] ? params.get('tour') : 'privilege'));
  const allPax = () => state.flights.flatMap(f => f.pax);
  const flightsKey = () => state.flights.map(f => `${f.tour}:${f.type}`).join(',');

  /* ---- dates: always local parts, never UTC --------------------------- */
  const pad = n => String(n).padStart(2, '0');
  const isoLocal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseISO = s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getMonth() === +m[2] - 1 ? d : null;
  };
  const tomorrow = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); return d; };
  const longDate = d => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  const dateInput = $('#date');
  const presetDate = params.get('date') && parseISO(params.get('date')) ? params.get('date') : '';

  /* ---- availability calendar ------------------------------------------
   * Inline month grid (role="grid"), one or two months depending on the width of the form column.
   * Statuses: available, full, closed, past. Only available days can be chosen; full days open the waiting-list panel.
   * The chosen day is written into the hidden input #date (YYYY-MM-DD).
   */
  const cal = $('#cal');
  const calMonths = $('#cal-months');
  const calLive = $('#cal-live');
  const calNote = $('#cal-note');
  const MONTHS_AHEAD = 6;
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const maxDate = (() => { const d = today0(); d.setMonth(d.getMonth() + MONTHS_AHEAD); return d; })();
  const monthStart = d => new Date(d.getFullYear(), d.getMonth(), 1);
  const monthEnd = d => new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const sameMonth = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
  const monthName = d => d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const fullName = d => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dayMonth = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const STATUS_TEXT = { available: 'Available', full: 'Full', closed: 'Closed', past: 'Not bookable' };

  const avail = { cache: new Map(), days: new Map(), loading: false, failed: false, seq: 0 };
  const calState = { view: monthStart(tomorrow()), focus: tomorrow(), count: 1 };

  // Local rules: today and earlier, Sundays and anything past the booking window are not bookable.
  function statusOf(d) {
    if (d < tomorrow() || d > maxDate) return { status: 'past' };
    const remote = avail.days.get(isoLocal(d));
    if (remote) return remote;
    if (d.getDay() === 0) return { status: 'closed', note: 'Closed on Sundays' };
    if (DEMO_AVAILABILITY && !AVAILABILITY_API) {
      // deterministic sample: hash of the date string
      let h = 2166136261; for (const ch of isoLocal(d)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
      const r = (h >>> 0) % 6;
      if (r === 0) return { status: 'full' };
    }
    return { status: 'available' };
  }
  const selectable = d => statusOf(d).status === 'available';
  const visibleRange = () => [calState.view, monthEnd(new Date(calState.view.getFullYear(), calState.view.getMonth() + calState.count - 1, 1))];

  async function loadAvailability() {
    if (!AVAILABILITY_API) return;
    const [from, to] = visibleRange();
    const flights = flightsKey();
    const key = `${flights}|${isoLocal(from)}|${isoLocal(to)}`;
    const seq = ++avail.seq;
    let data = avail.cache.get(key);
    if (!data) {
      avail.loading = true; renderCal(false);
      try {
        const u = `${AVAILABILITY_API}?flights=${encodeURIComponent(flights)}&from=${isoLocal(from)}&to=${isoLocal(to)}`;
        const r = await fetch(u, { headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error(String(r.status));
        data = await r.json();
        avail.cache.set(key, data);
        avail.failed = false;
      } catch {
        data = null; avail.failed = true;
      }
    }
    if (seq !== avail.seq) return; // a newer request (tour, party or month change) won
    avail.loading = false;
    avail.days = new Map();
    (data && Array.isArray(data.days) ? data.days : []).forEach(x => {
      const st = x && x.status === 'limited' ? 'available' : x && x.status; // "limited" is not shown: treat as available
      if (x && x.date && ['available', 'full', 'closed'].includes(st)) avail.days.set(String(x.date).slice(0, 10), { status: st, note: x.note });
    });
    renderCal(false);
    // a day chosen earlier may no longer be open for this tour or type
    if (dateInput.value && !selectable(parseISO(dateInput.value))) {
      const st = statusOf(parseISO(dateInput.value)).status;
      dateInput.value = '';
      setErr(dateInput, st === 'full' ? 'That day is full for your party. Please choose another day.' : 'That day is no longer available. Please choose another day.');
      calLive.textContent = 'Your date is no longer available. Please choose another day.';
      renderCal(false); update();
    }
  }

  function renderCal(moveFocus) {
    const wide = cal.clientWidth >= 620;
    const count = wide ? 2 : 1;
    if (count !== calState.count) { calState.count = count; }
    const first = monthStart(tomorrow());
    const lastView = monthStart(maxDate);
    // keep the view inside the booking window
    if (calState.view < first) calState.view = first;
    const lastStart = new Date(lastView.getFullYear(), lastView.getMonth() - (count - 1), 1);
    if (calState.view > lastStart) calState.view = lastStart < first ? first : lastStart;
    const sel = dateInput.value;
    const tIso = isoLocal(today0());
    const fIso = isoLocal(calState.focus);
    let html = '';
    for (let m = 0; m < count; m++) {
      const ms = new Date(calState.view.getFullYear(), calState.view.getMonth() + m, 1);
      const lead = (ms.getDay() + 6) % 7; // Monday first
      const start = addDays(ms, -lead);
      html += `<div class="cal-month"><p class="cal-title" id="cal-t-${m}">${monthName(ms)}</p>` +
        `<table class="cal-grid" role="grid" aria-labelledby="cal-t-${m}"><thead><tr>` +
        ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(w => `<th scope="col" abbr="${w}"><span aria-hidden="true">${w.slice(0, 2)}</span><span class="vh">${w}</span></th>`).join('') +
        `</tr></thead><tbody>`;
      for (let r = 0; r < 6; r++) { // always six rows: no jump between months
        html += '<tr>';
        for (let c = 0; c < 7; c++) {
          const d = addDays(start, r * 7 + c);
          if (!sameMonth(d, ms)) { html += '<td role="gridcell" class="cal-out" aria-hidden="true"></td>'; continue; }
          const iso = isoLocal(d), s = statusOf(d), ok = s.status === 'available' || s.status === 'full';
          const label = s.status === 'full' ? `${dayMonth(d)}, fully booked, join the waiting list` : `${fullName(d)}, ${s.note || STATUS_TEXT[s.status]}`;
          html += `<td role="gridcell" class="cal-${s.status}${iso === tIso ? ' is-today' : ''}" aria-selected="${iso === sel}">` +
            `<button type="button" class="cal-day" data-date="${iso}" tabindex="${iso === fIso ? 0 : -1}" aria-label="${label}"${ok ? '' : ' aria-disabled="true"'}>` +
            `<span>${d.getDate()}</span>${s.status === 'full' ? '<small aria-hidden="true">Full</small>' : ''}</button></td>`;
        }
        html += '</tr>';
      }
      html += '</tbody></table></div>';
    }
    calMonths.innerHTML = html;
    cal.classList.toggle('is-loading', avail.loading);
    cal.setAttribute('aria-busy', String(avail.loading));
    calNote.hidden = !avail.failed;
    $('#cal-prev').disabled = calState.view <= first;
    const lastShown = new Date(calState.view.getFullYear(), calState.view.getMonth() + count - 1, 1);
    $('#cal-next').disabled = lastShown >= lastView;
    // the roving tab stop must sit on a rendered day
    if (!calMonths.querySelector('[tabindex="0"]')) {
      const b = calMonths.querySelector(`[data-date="${sel}"]`) || calMonths.querySelector('.cal-available .cal-day') || calMonths.querySelector('.cal-day');
      if (b) { b.tabIndex = 0; calState.focus = parseISO(b.dataset.date); }
    }
    if (moveFocus) { const b = calMonths.querySelector('[tabindex="0"]'); if (b) b.focus(); }
  }

  function showMonth(delta, focusDay) {
    calState.view = new Date(calState.view.getFullYear(), calState.view.getMonth() + delta, 1);
    if (focusDay) calState.focus = focusDay;
    renderCal(!!focusDay);
    loadAvailability();
  }
  function moveFocusTo(d) {
    if (d < tomorrow()) d = tomorrow();
    if (d > maxDate) d = new Date(maxDate);
    calState.focus = d;
    const [from, to] = visibleRange();
    if (d < from || d > to) {
      calState.view = d < from ? monthStart(d) : new Date(d.getFullYear(), d.getMonth() - (calState.count - 1), 1);
      renderCal(true); loadAvailability();
    } else renderCal(true);
  }
  const fullPanel = $('#cal-full');
  function closeFull() { fullPanel.hidden = true; }
  function openFull(d) {
    const iso = isoLocal(d);
    fullPanel.querySelector('[data-out="full-title"]').textContent = `${dayMonth(d)} is fully booked.`;
    const a = fullPanel.querySelector('a');
    a.href = `${WAITLIST_URL}?date=${iso}&flights=${encodeURIComponent(flightsKey())}`;
    a.querySelector('span').textContent = `Join the waiting list for ${dayMonth(d)}`;
    fullPanel.hidden = false;
    calState.focus = d;
    calLive.textContent = `${dayMonth(d)} is fully booked. Join the waiting list and we'll contact you if a place opens up on that day.`;
  }
  $('#cal-full-close').addEventListener('click', () => {
    closeFull();
    const b = calMonths.querySelector('[tabindex="0"]'); if (b) b.focus();
  });
  function choose(d) {
    if (statusOf(d).status === 'full') { openFull(d); return; }
    if (!selectable(d)) {
      const s = statusOf(d);
      calLive.textContent = `${fullName(d)}: ${s.note || STATUS_TEXT[s.status]}. Please choose another day.`;
      return;
    }
    closeFull();
    dateInput.value = isoLocal(d);
    calState.focus = d;
    state.touched.add('date');
    setErr(dateInput, '');
    calLive.textContent = `Selected: ${fullName(d)}.`;
    renderCal(true);
    update();
    if (state.submitted) validate(false);
  }

  $('#cal-prev').addEventListener('click', () => showMonth(-1));
  $('#cal-next').addEventListener('click', () => showMonth(1));
  calMonths.addEventListener('click', e => {
    const b = e.target.closest('.cal-day'); if (!b) return;
    choose(parseISO(b.dataset.date));
  });
  calMonths.addEventListener('keydown', e => {
    const b = e.target.closest('.cal-day'); if (!b) return;
    const d = parseISO(b.dataset.date);
    const dow = (d.getDay() + 6) % 7;
    const moves = {
      ArrowLeft: () => addDays(d, -1), ArrowRight: () => addDays(d, 1),
      ArrowUp: () => addDays(d, -7), ArrowDown: () => addDays(d, 7),
      Home: () => addDays(d, -dow), End: () => addDays(d, 6 - dow),
      PageUp: () => new Date(d.getFullYear(), d.getMonth() - 1, Math.min(d.getDate(), monthEnd(new Date(d.getFullYear(), d.getMonth() - 1, 1)).getDate())),
      PageDown: () => new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), monthEnd(new Date(d.getFullYear(), d.getMonth() + 1, 1)).getDate()))
    };
    if (moves[e.key]) { e.preventDefault(); moveFocusTo(moves[e.key]()); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(d); }
  });
  let calW = 0;
  new ResizeObserver(() => {
    const w = cal.clientWidth; if (Math.abs(w - calW) < 2) return; calW = w;
    const before = calState.count; renderCal(false); if (calState.count !== before) loadAvailability();
  }).observe(cal);

  /* ---- flights: each card has a type, a tour and 1 or 2 passengers --- */
  const list = $('#flight-list');
  const paxLive = $('[data-out="pax-status"]');
  const announce = t => { paxLive.textContent = ''; setTimeout(() => { paxLive.textContent = t; }, 30); };
  const firstIndex = fi => state.flights.slice(0, fi).reduce((a, f) => a + f.pax.length, 0);
  const tourPrice = (tour, type) => TOURS[tour][type];
  const fieldHTML = (k, kind) => kind === 'name'
    ? `<div class="field"><label for="pax-name-${k}">Passenger ${k + 1} name</label><input class="input" id="pax-name-${k}" data-k="name" autocomplete="off" required aria-describedby="pax-name-${k}-err"><p class="err" id="pax-name-${k}-err"></p></div>`
    : `<div class="field"><label for="pax-weight-${k}">Weight</label><div class="input-unit"><input class="input" id="pax-weight-${k}" data-k="weight" type="number" inputmode="numeric" min="1" step="1" required aria-describedby="pax-weight-${k}-err"><span>kg</span></div><p class="err" id="pax-weight-${k}-err"></p></div>`;

  function renderFlights() {
    const removable = state.flights.length > 1;
    list.innerHTML = state.flights.map((f, fi) => {
      const u = f.uid, first = firstIndex(fi);
      const who = f.type === 'duo' ? `Passengers ${first + 1} and ${first + 2}` : `Passenger ${first + 1}`;
      const tours = Object.entries(TOURS).map(([k, t]) =>
        `<input type="radio" name="tour-${u}" id="tour-${u}-${k}" value="${k}" data-f="${fi}" data-set="tour"${f.tour === k ? ' checked' : ''}><label for="tour-${u}-${k}"><b>${t.name}</b><small>${t.min} min · ${euro(t[f.type])}</small></label>`).join('');
      const types = ['single', 'duo'].map(k =>
        `<input type="radio" name="type-${u}" id="type-${u}-${k}" value="${k}" data-f="${fi}" data-set="type"${f.type === k ? ' checked' : ''}><label for="type-${u}-${k}"><b>${k === 'duo' ? 'Duo' : 'Single'}</b><small>${k === 'duo' ? 'two passengers, two seaplanes' : 'one passenger'}</small></label>`).join('');
      const rows = f.pax.map((_, pi) => `<div class="pax-row" data-f="${fi}" data-p="${pi}">${fieldHTML(first + pi, 'name')}${fieldHTML(first + pi, 'weight')}</div>`).join('');
      return `<div class="flight flight--${f.type}" role="group" aria-labelledby="flight-t-${u}" id="flight-${u}">` +
        `<div class="flight-head"><p id="flight-t-${u}">Flight ${fi + 1}<small>${who}</small></p>` +
        (removable ? `<button type="button" class="pax-remove" data-remove="${fi}" aria-label="Remove flight ${fi + 1}"><svg aria-hidden="true"><use href="#i-close"/></svg><span>Remove</span></button>` : '') +
        `</div>` +
        `<fieldset class="flight-opt"><legend class="vh">Flight ${fi + 1}: Single or Duo</legend><div class="seg seg--mini seg--type">${types}</div></fieldset>` +
        `<fieldset class="flight-opt"><legend class="vh">Flight ${fi + 1}: tour</legend><div class="seg seg--mini seg--tours">${tours}</div></fieldset>` +
        `${rows}</div>`;
    }).join('');
    allPax().forEach((p, k) => { $(`#pax-name-${k}`).value = p.name; $(`#pax-weight-${k}`).value = p.weight; });
    if (state.submitted) validate(false);
  }
  const paxAt = row => state.flights[+row.dataset.f].pax[+row.dataset.p];
  const globalIndex = row => firstIndex(+row.dataset.f) + +row.dataset.p;

  let availTimer = null;
  const flightsChanged = () => { closeFull(); renderFlights(); update(); clearTimeout(availTimer); availTimer = setTimeout(loadAvailability, 350); };

  list.addEventListener('input', e => {
    const row = e.target.closest('.pax-row'); if (!row) return;
    const k = e.target.dataset.k;
    paxAt(row)[k] = e.target.value;
    if (k === 'weight') { state.touched.add(e.target.id); checkWeight(globalIndex(row), true); }
    update();
  });
  list.addEventListener('focusout', e => {
    if (e.target.matches('input:not([type=radio])') && e.target.value) { state.touched.add(e.target.id); if (state.submitted) validate(false); }
  });
  list.addEventListener('change', e => {
    const r = e.target; if (!r.dataset.set) return;
    const fi = +r.dataset.f, f = state.flights[fi];
    if (r.dataset.set === 'tour') f.tour = r.value;
    else if (r.value !== f.type) {
      f.type = r.value;
      // keep typed data: the second passenger is put aside, and comes back if Duo is chosen again
      if (f.type === 'duo') f.pax.push(f.stash || blankPax()), f.stash = null;
      else f.stash = f.pax.pop();
      announce(f.type === 'duo' ? `Flight ${fi + 1} is now a Duo: a second passenger was added.` : `Flight ${fi + 1} is now a Single flight.`);
    }
    const id = r.id;
    flightsChanged();
    const again = document.getElementById(id); if (again) again.focus();
  });
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-remove]'); if (!b) return;
    const fi = +b.dataset.remove;
    state.flights.splice(fi, 1);
    flightsChanged();
    announce(`Flight ${fi + 1} removed. ${state.flights.length} flight${state.flights.length > 1 ? 's' : ''}, ${allPax().length} passenger${allPax().length > 1 ? 's' : ''}.`);
    const next = list.querySelectorAll('.flight')[Math.min(fi, state.flights.length - 1)];
    (next.querySelector('.pax-remove') || next.querySelector('.pax-row input')).focus();
  });
  const addFlight = type => {
    state.flights.push(newFlight(type, state.flights.at(-1).tour)); // defaults to the previous card's tour
    flightsChanged();
    const fi = state.flights.length - 1;
    $(`#pax-name-${firstIndex(fi)}`).focus();
    announce(`Flight ${fi + 1} added: ${type === 'duo' ? 'Duo, two passengers' : 'Single, one passenger'}, ${TOURS[state.flights[fi].tour].name}.`);
  };
  $('#add-single').addEventListener('click', () => addFlight('single'));
  $('#add-duo').addEventListener('click', () => addFlight('duo'));

  form.addEventListener('change', e => {
    if (e.target.id === 's-shuttle') update();
    if (e.target.id === 'consent' && state.submitted) validate(false);
  });

  /* ---- validation ----------------------------------------------------- */
  const setErr = (input, msg) => {
    const field = input.closest('.field') || input.closest('.consent');
    if (!field) return;
    field.classList.toggle('is-invalid', !!msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    const err = field.querySelector('.err');
    if (err && msg) err.textContent = msg;
  };
  function dateError() {
    const v = dateInput.value;
    if (!v) return 'Choose the day you would like to fly in the calendar.';
    const d = parseISO(v);
    if (!d) return 'Choose a day in the calendar.';
    if (d < tomorrow()) return 'Choose a date from tomorrow onwards.';
    const st = statusOf(d);
    if (st.status === 'closed') return d.getDay() === 0 ? 'We are closed on Sundays. Please choose another day.' : 'We are closed on this day. Please choose another day.';
    if (st.status === 'full') return 'This day is full. Please choose another day.';
    if (st.status === 'past') return 'Choose a date within the next six months.';
    return '';
  }
  function checkDate(show) { const m = dateError(); if (show) setErr(dateInput, m); return m; }
  function weightError(i) {
    const w = String(allPax()[i].weight).trim();
    if (!w) return 'Enter the weight.';
    const n = Number(w);
    if (!Number.isFinite(n) || n <= 0) return 'Enter the weight in kg.';
    if (n > MAX_KG) return `Maximum ${MAX_KG} kg per passenger.`;
    return '';
  }
  function checkWeight(i, live) {
    const input = $(`#pax-weight-${i}`); if (!input) return '';
    const m = weightError(i);
    // while typing, only shout about the limit; the "missing" error waits for submit
    if (live) setErr(input, Number(allPax()[i].weight) > MAX_KG ? m : (state.submitted ? m : ''));
    return m;
  }
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const tel = el => (el.intlValue ? el.intlValue() : el.value).trim();
  const phoneOk = v => /^\+?[\d\s().-]{7,20}$/.test(v) && v.replace(/\D/g, '').length >= 7;

  const flightOf = i => { let k = 0; for (let fi = 0; fi < state.flights.length; fi++) { k += state.flights[fi].pax.length; if (i < k) return fi; } return 0; };
  function validate(show = true) {
    const errs = [];
    const add = (input, msg) => { setErr(input, msg); if (msg) errs.push({ id: input.id, msg }); };
    add(dateInput, dateError());
    allPax().forEach((p, i) => {
      const fl = `Flight ${flightOf(i) + 1}, passenger ${i + 1}`;
      add($(`#pax-name-${i}`), p.name.trim() ? '' : `${fl}: enter the name.`);
      const m = weightError(i);
      add($(`#pax-weight-${i}`), m && `${fl}: ${m.charAt(0).toLowerCase()}${m.slice(1)}`);
    });
    const name = $('#c-name'), email = $('#c-email'), wa = $('#c-wa'), consent = $('#consent');
    add(name, name.value.trim() ? '' : 'Enter your full name.');
    add(email, !email.value.trim() ? 'Enter your email address.' : emailOk(email.value.trim()) ? '' : 'Enter an email address like name@example.com.');
    add(wa, !tel(wa) ? 'Enter your WhatsApp number.' : phoneOk(tel(wa)) ? '' : 'Choose your country and enter your number.');
    add(consent, consent.checked ? '' : 'Confirm you have read the terms and the privacy policy.');
    // the error text under each field is short; the weight message keeps its passenger number only in the summary
    allPax().forEach((_, i) => { const nf = $(`#pax-name-${i}`).closest('.field'); if (nf.classList.contains('is-invalid')) nf.querySelector('.err').textContent = 'Enter the name.'; });
    allPax().forEach((_, i) => { const w = $(`#pax-weight-${i}`); const f = w.closest('.field'); if (f.classList.contains('is-invalid')) f.querySelector('.err').textContent = weightError(i); });
    const box = $('#error-summary');
    if (show) {
      if (errs.length) {
        box.querySelector('ul').innerHTML = errs.map(e => `<li><a href="#${e.id}">${e.msg}</a></li>`).join('');
        out('err-count', el => { el.textContent = errs.length === 1 ? 'one field' : `${errs.length} fields`; });
        box.hidden = false;
        box.focus();
      } else box.hidden = true;
    } else if (!box.hidden) {
      if (!errs.length) box.hidden = true;
      else {
        box.querySelector('ul').innerHTML = errs.map(e => `<li><a href="#${e.id}">${e.msg}</a></li>`).join('');
        out('err-count', el => { el.textContent = errs.length === 1 ? 'one field' : `${errs.length} fields`; });
      }
    }
    return errs;
  }
  $('#error-summary').addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return;
    e.preventDefault();
    const id = a.getAttribute('href').slice(1);
    const t = id === 'date' ? calMonths.querySelector('[tabindex="0"]') : document.getElementById(id);
    if (t) { t.scrollIntoView({ block: 'center' }); t.focus({ preventScroll: true }); }
  });
  ['#c-name', '#c-email', '#c-wa'].forEach(s => $(s).addEventListener('blur', () => { if (state.submitted) validate(false); }));

  /* ---- summary -------------------------------------------------------- */
  const paxNames = f => f.pax.map(p => p.name.trim()).filter(Boolean).join(' & ') || (f.type === 'duo' ? 'two passengers' : 'one passenger');
  function price() {
    const lines = state.flights.map(f => {
      const t = TOURS[f.tour], amount = tourPrice(f.tour, f.type);
      return { text: `${t.name} · ${f.type === 'duo' ? 'Duo' : 'Single'} · ${paxNames(f)}`, amount };
    });
    return { total: lines.reduce((a, l) => a + l.amount, 0), lines };
  }
  function update() {
    const p = price(), n = allPax().length;
    const d = parseISO(dateInput.value);
    out('s-date', el => { el.textContent = d && !dateError() ? longDate(d) : 'Not chosen yet'; });
    out('s-pax', el => { el.textContent = `${n} · ${state.flights.length} flight${state.flights.length > 1 ? 's' : ''}`; });
    out('s-shuttle-row', el => { el.hidden = !$('#s-shuttle').checked; });
    out('total', el => { el.textContent = euro(p.total); });
    out('s-flights', el => {
      el.innerHTML = '';
      p.lines.forEach(l => { const li = document.createElement('li'); const a = document.createElement('span'); a.textContent = l.text; const b = document.createElement('b'); b.textContent = euro(l.amount); li.append(a, b); el.append(li); });
    });
  }

  /* ---- the request ---------------------------------------------------- */
  // One id per form fill, so a retry after a timeout is the same request on the server (contract §5).
  let requestId = '';
  const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });
  function payload() {
    if (!requestId) requestId = newId();
    return {
      request_id: requestId,
      date: dateInput.value,
      flights: state.flights.map((f, fi) => ({ id: fi + 1, product: f.tour, type: f.type, passengers: f.pax.map(p => ({ name: p.name.trim(), weight_kg: Number(p.weight) })) })),
      contact: { name: $('#c-name').value.trim(), email: $('#c-email').value.trim(), whatsapp: tel($('#c-wa')), language: (document.documentElement.lang || 'en').slice(0, 2) },
      stay: { place: $('#s-place').value.trim(), shuttle: $('#s-shuttle').checked },
      message: $('#m-text').value.trim(),
      source: 'website'
    };
  }
  function recapText(b) {
    const p = price();
    const n = b.flights.reduce((a, f) => a + f.passengers.length, 0);
    const lines = ['Booking request (lagoonflight.com)', '', `Date: ${longDate(parseISO(b.date))}`, `Flights (${b.flights.length}, ${n} passenger${n > 1 ? 's' : ''}):`];
    let k = 0;
    b.flights.forEach((f, i) => {
      const t = TOURS[f.product];
      lines.push(`  Flight ${f.id}: ${t.name} (${t.min} min) · ${f.type === 'duo' ? 'Duo, two seaplanes' : 'Single'} · ${euro(p.lines[i].amount)}`);
      f.passengers.forEach(x => lines.push(`    Passenger ${++k}: ${x.name} (${x.weight_kg} kg)`));
    });
    lines.push(
      '',
      `Name: ${b.contact.name}`,
      `Email: ${b.contact.email}`,
      `WhatsApp: ${b.contact.whatsapp}`,
      `Language: ${LANGS[b.contact.language] || b.contact.language}`,
      `Staying at: ${b.stay.place || 'not given'}`,
      `Hotel shuttle: ${b.stay.shuttle ? 'yes, please' : 'no'}`
    );
    if (b.message) lines.push(`Message: ${b.message}`);
    lines.push('', `Expected total: ${euro(p.total)}, paid on the beach`);
    return lines.join('\n');
  }

  const result = $('#book-result');
  // The booking reference shown on the pass: the server's `reference` when it sends one,
  // otherwise a short form of request_id (the office can find the request by it).
  const shortRef = id => 'LF-' + id.replace(/-/g, '').slice(0, 8).toUpperCase();
  // Decorative barcode drawn from the reference, so the same booking always gets the same bars.
  function barcode(svg, ref) {
    let seed = [...ref].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
    let x = 0, bars = '';
    while (x < 200) { const w = 1 + Math.floor(rnd() * 3); bars += `<rect x="${x}" width="${w}" height="40"/>`; x += w + 1 + Math.floor(rnd() * 3); }
    svg.setAttribute('viewBox', `0 0 ${x} 40`);
    svg.innerHTML = bars;
  }
  function fillPass(b, ref) {
    const p = price();
    const n = b.flights.reduce((a, f) => a + f.passengers.length, 0);
    out('p-name', el => { el.textContent = b.contact.name; });
    out('p-first', el => { el.textContent = b.contact.name.split(/\s+/)[0]; });
    out('p-date', el => { el.textContent = longDate(parseISO(b.date)); });
    out('p-seats', el => { el.textContent = String(n); });
    out('p-total', el => { el.textContent = euro(p.total); });
    out('p-ref', el => { el.textContent = ref; });
    out('p-code', el => barcode(el, ref));
    out('p-flights', el => {
      el.innerHTML = '';
      b.flights.forEach(f => {
        const t = TOURS[f.product];
        const li = document.createElement('li');
        const name = document.createElement('b'); name.textContent = t.name;
        const meta = document.createElement('span'); meta.textContent = `${t.min} min · ${f.type === 'duo' ? 'Duo' : 'Single'} · ${f.passengers.map(x => x.name).join(' & ')}`;
        li.append(name, meta); el.append(li);
      });
    });
  }
  function showResult(mode, b, ref) {
    const text = recapText(b);
    out('recap', el => { el.textContent = text; });
    const wa = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
    const subject = `Booking request: ${b.flights.length === 1 ? `${TOURS[b.flights[0].product].name} ${b.flights[0].type === 'duo' ? 'Duo' : 'Single'}` : `${b.flights.length} flights`}, ${longDate(parseISO(b.date))}`;
    const mail = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    $('#send-wa').href = wa;
    $('#send-mail').href = mail;
    const sent = mode === 'sent';
    if (sent) fillPass(b, ref || shortRef(b.request_id));
    out('done', el => { el.hidden = !sent; });
    result.querySelector('.book-result-head').hidden = sent;
    out('recap-box', el => { el.hidden = sent; });
    form.closest('.book-layout').classList.toggle('is-done', sent);
    out('send-via', el => { el.hidden = sent; });
    out('result-kicker', el => { el.textContent = sent ? 'Request received' : mode === 'failed' ? 'Not sent yet' : 'Almost done'; });
    out('result-title', el => {
      el.innerHTML = sent ? 'Thank you. <strong>We\'re reviewing your request.</strong>'
        : mode === 'failed' ? 'We couldn\'t send it. <strong>Send it another way.</strong>'
        : 'Your request <strong>is ready.</strong>';
    });
    out('result-lede', el => {
      el.textContent = sent ? `We check the schedule and confirm your flight time by email or WhatsApp. Pay on the beach on the day.`
        : mode === 'failed' ? 'Something went wrong on our side. Nothing was sent. Tap WhatsApp or email below: your request is already written.'
        : 'Tap WhatsApp or email to send it to us. We reply to confirm your time. You pay on the beach on the day.';
    });
    $('#book-edit').hidden = sent;
    out('recap-title', el => { el.textContent = sent ? 'Your request' : 'What we receive'; });
    form.hidden = true;
    result.hidden = false;
    result.scrollIntoView({ block: 'start' });
    result.focus({ preventScroll: true });
  }
  $('#book-edit').addEventListener('click', () => {
    result.hidden = true; form.hidden = false;
    form.scrollIntoView({ block: 'start' });
    $('#book-send').focus({ preventScroll: true });
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    state.submitted = true;
    if (validate(true).length) return;
    const b = payload();
    if (!BOOKING_API) {
      if (DEMO_SUBMIT) { console.warn('[book] DEMO_SUBMIT: request not delivered (BOOKING_API not set)', b); showResult('sent', b); }
      else showResult('ready', b);
      return;
    }
    const btn = $('#book-send');
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    try {
      if (TURNSTILE_SITEKEY && window.turnstile) b.turnstile_token = window.turnstile.getResponse(turnstileId) || '';
      const r = await fetch(`${BOOKING_API}/requests`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
      if (!r.ok) throw new Error(String(r.status));
      const reply = await r.json().catch(() => ({}));
      showResult('sent', b, typeof reply.reference === 'string' && reply.reference ? reply.reference : '');
    } catch {
      showResult('failed', b);
      if (window.turnstile && turnstileId != null) window.turnstile.reset(turnstileId);
    } finally {
      btn.disabled = false; btn.removeAttribute('aria-busy');
    }
  });

  /* ---- Turnstile (only when configured) -------------------------------- */
  let turnstileId = null;
  if (BOOKING_API) {
    if (TURNSTILE_SITEKEY) {
      window.onTurnstileLoad = () => {
        const box = $('#turnstile'); box.hidden = false;
        turnstileId = window.turnstile.render(box, { sitekey: TURNSTILE_SITEKEY, action: 'booking' });
      };
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad';
      s.async = true; s.defer = true;
      document.head.appendChild(s);
    }
  }

  renderFlights();
  if (presetDate && selectable(parseISO(presetDate))) { dateInput.value = presetDate; calState.view = monthStart(parseISO(presetDate)); calState.focus = parseISO(presetDate); }
  renderCal(false);
  loadAvailability();
  update();
})();
