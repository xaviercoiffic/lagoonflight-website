/* Contact form.
   CONTACT_API: the ops platform's public endpoint for website messages (it lands in the staff inbox).
     POST JSON { name, email, whatsapp, topic, message, source: 'website-contact', turnstile }
     → 2xx when stored. Same protection as the booking API: Turnstile + rate limit, CORS to this domain.
   TURNSTILE_SITEKEY: Cloudflare Turnstile site key; the widget renders only when it is set.
   While CONTACT_API is empty, submitting opens the visitor's email app (or WhatsApp) with the
   message filled in, so the form works before the endpoint exists. */
(() => {
  'use strict';
  const CONTACT_API = '';
  const TURNSTILE_SITEKEY = '';
  const TO = 'info@lagoonflight.com', WA = '23059752424';

  const form = document.getElementById('contact-form');
  if (!form) return;
  const $ = id => document.getElementById(id);
  const status = form.querySelector('.cf-status');
  const done = $('cf-done');
  let token = '';

  if (TURNSTILE_SITEKEY) {
    const slot = $('cf-turnstile'); slot.hidden = false;
    window.onCfTurnstile = () => window.turnstile.render(slot, { sitekey: TURNSTILE_SITEKEY, callback: t => { token = t; } });
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onCfTurnstile'; s.async = true;
    document.head.appendChild(s);
  }

  const checks = [
    ['cf-name', el => el.value.trim().length > 0],
    ['cf-email', el => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim())],
    ['cf-msg', el => el.value.trim().length > 0],
    ['cf-consent', el => el.checked]
  ];
  const setErr = (id, bad) => {
    const el = $(id), err = $(id + '-err'), field = el.closest('.field');
    if (field) field.classList.toggle('is-invalid', bad);
    if (err && !field) err.style.display = bad ? 'block' : 'none';
    el.setAttribute('aria-invalid', String(bad));
    if (err) { if (bad) el.setAttribute('aria-describedby', err.id); else el.removeAttribute('aria-describedby'); }
  };
  checks.forEach(([id, ok]) => $(id).addEventListener(id === 'cf-consent' ? 'change' : 'blur', () => { if ($(id).getAttribute('aria-invalid') === 'true' || id === 'cf-consent') setErr(id, !ok($(id))); }));

  const data = () => ({
    name: $('cf-name').value.trim(), email: $('cf-email').value.trim(), whatsapp: ($('cf-wa').intlValue ? $('cf-wa').intlValue() : $('cf-wa').value).trim(),
    topic: $('cf-topic').value, message: $('cf-msg').value.trim(), source: 'website-contact', turnstile: token
  });
  const text = d => `${d.message}\n\n${d.name}\n${d.email}${d.whatsapp ? '\nWhatsApp: ' + d.whatsapp : ''}`;

  const finish = (title, body, fallback, d) => {
    form.hidden = true; done.hidden = false;
    done.querySelector('[data-done-title]').textContent = title;
    done.querySelector('[data-done-text]').textContent = body;
    const fb = done.querySelector('.cf-fallback');
    fb.hidden = !fallback;
    if (fallback) {
      done.querySelector('[data-mail]').href = `mailto:${TO}?subject=${encodeURIComponent(d.topic + ' (website)')}&body=${encodeURIComponent(text(d))}`;
      done.querySelector('[data-wa]').href = `https://wa.me/${WA}?text=${encodeURIComponent(d.topic + '\n\n' + text(d))}`;
    }
    done.focus();
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    let first = null;
    checks.forEach(([id, ok]) => { const bad = !ok($(id)); setErr(id, bad); if (bad && !first) first = $(id); });
    if (first) { status.textContent = 'Please check the highlighted fields.'; first.focus(); return; }
    const d = data();
    if (!CONTACT_API) {
      finish('Your message is ready.', 'Our message service is being set up. Send it with your email app or by WhatsApp: everything you wrote is filled in.', true, d);
      return;
    }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true; status.textContent = 'Sending…';
    try {
      const r = await fetch(CONTACT_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      if (!r.ok) throw new Error(r.status);
      finish('Message sent.', "We'll reply by email, or by WhatsApp if you left a number.", false, d);
    } catch (err) {
      btn.disabled = false; status.textContent = '';
      finish("We couldn't send your message.", 'Please send it with your email app or by WhatsApp instead: everything you wrote is filled in.', true, d);
    }
  });
})();
