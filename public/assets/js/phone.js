/* LagoonFLIGHT: international phone field.
 * Enhances <input type="tel" data-intl> with a country picker (flag + dial code).
 * The dial code lives on the button; the field holds only the local number. Forms read the full number
 * with input.intlValue() ("+44 7700 900123"). Typing or pasting a number that starts with + (or 00)
 * moves its code onto the button. The picker can be searched by country name, ISO code or dial code.
 */
(() => {
  const RAW = 'MU|Mauritius|230;RE|Réunion|262;FR|France|33;GB|United Kingdom|44;DE|Germany|49;ZA|South Africa|27;IT|Italy|39;CH|Switzerland|41;BE|Belgium|32;IN|India|91;US|United States|1;' +
    'AF|Afghanistan|93;AL|Albania|355;DZ|Algeria|213;AD|Andorra|376;AO|Angola|244;AG|Antigua and Barbuda|1268;AR|Argentina|54;AM|Armenia|374;AU|Australia|61;AT|Austria|43;AZ|Azerbaijan|994;' +
    'BS|Bahamas|1242;BH|Bahrain|973;BD|Bangladesh|880;BB|Barbados|1246;BY|Belarus|375;BZ|Belize|501;BJ|Benin|229;BT|Bhutan|975;BO|Bolivia|591;BA|Bosnia and Herzegovina|387;BW|Botswana|267;BR|Brazil|55;BN|Brunei|673;BG|Bulgaria|359;BF|Burkina Faso|226;BI|Burundi|257;' +
    'KH|Cambodia|855;CM|Cameroon|237;CA|Canada|1;CV|Cape Verde|238;CF|Central African Republic|236;TD|Chad|235;CL|Chile|56;CN|China|86;CO|Colombia|57;KM|Comoros|269;CG|Congo|242;CD|Congo (DRC)|243;CR|Costa Rica|506;CI|Côte d’Ivoire|225;HR|Croatia|385;CU|Cuba|53;CY|Cyprus|357;CZ|Czechia|420;' +
    'DK|Denmark|45;DJ|Djibouti|253;DM|Dominica|1767;DO|Dominican Republic|1809;EC|Ecuador|593;EG|Egypt|20;SV|El Salvador|503;GQ|Equatorial Guinea|240;ER|Eritrea|291;EE|Estonia|372;SZ|Eswatini|268;ET|Ethiopia|251;' +
    'FJ|Fiji|679;FI|Finland|358;GF|French Guiana|594;PF|French Polynesia|689;GA|Gabon|241;GM|Gambia|220;GE|Georgia|995;GH|Ghana|233;GR|Greece|30;GD|Grenada|1473;GP|Guadeloupe|590;GT|Guatemala|502;GN|Guinea|224;GW|Guinea-Bissau|245;GY|Guyana|592;' +
    'HT|Haiti|509;HN|Honduras|504;HK|Hong Kong|852;HU|Hungary|36;IS|Iceland|354;ID|Indonesia|62;IR|Iran|98;IQ|Iraq|964;IE|Ireland|353;IL|Israel|972;JM|Jamaica|1876;JP|Japan|81;JO|Jordan|962;' +
    'KZ|Kazakhstan|7;KE|Kenya|254;KI|Kiribati|686;XK|Kosovo|383;KW|Kuwait|965;KG|Kyrgyzstan|996;LA|Laos|856;LV|Latvia|371;LB|Lebanon|961;LS|Lesotho|266;LR|Liberia|231;LY|Libya|218;LI|Liechtenstein|423;LT|Lithuania|370;LU|Luxembourg|352;' +
    'MO|Macao|853;MG|Madagascar|261;MW|Malawi|265;MY|Malaysia|60;MV|Maldives|960;ML|Mali|223;MT|Malta|356;MH|Marshall Islands|692;MQ|Martinique|596;MR|Mauritania|222;YT|Mayotte|262;MX|Mexico|52;FM|Micronesia|691;MD|Moldova|373;MC|Monaco|377;MN|Mongolia|976;ME|Montenegro|382;MA|Morocco|212;MZ|Mozambique|258;MM|Myanmar|95;' +
    'NA|Namibia|264;NR|Nauru|674;NP|Nepal|977;NL|Netherlands|31;NC|New Caledonia|687;NZ|New Zealand|64;NI|Nicaragua|505;NE|Niger|227;NG|Nigeria|234;KP|North Korea|850;MK|North Macedonia|389;NO|Norway|47;OM|Oman|968;' +
    'PK|Pakistan|92;PW|Palau|680;PS|Palestine|970;PA|Panama|507;PG|Papua New Guinea|675;PY|Paraguay|595;PE|Peru|51;PH|Philippines|63;PL|Poland|48;PT|Portugal|351;PR|Puerto Rico|1787;QA|Qatar|974;' +
    'RO|Romania|40;RU|Russia|7;RW|Rwanda|250;KN|Saint Kitts and Nevis|1869;LC|Saint Lucia|1758;VC|Saint Vincent and the Grenadines|1784;WS|Samoa|685;SM|San Marino|378;ST|São Tomé and Príncipe|239;SA|Saudi Arabia|966;SN|Senegal|221;RS|Serbia|381;SC|Seychelles|248;SL|Sierra Leone|232;SG|Singapore|65;SK|Slovakia|421;SI|Slovenia|386;SB|Solomon Islands|677;SO|Somalia|252;KR|South Korea|82;SS|South Sudan|211;ES|Spain|34;LK|Sri Lanka|94;SD|Sudan|249;SR|Suriname|597;SE|Sweden|46;SY|Syria|963;' +
    'TW|Taiwan|886;TJ|Tajikistan|992;TZ|Tanzania|255;TH|Thailand|66;TL|Timor-Leste|670;TG|Togo|228;TO|Tonga|676;TT|Trinidad and Tobago|1868;TN|Tunisia|216;TR|Türkiye|90;TM|Turkmenistan|993;TV|Tuvalu|688;' +
    'UG|Uganda|256;UA|Ukraine|380;AE|United Arab Emirates|971;UY|Uruguay|598;UZ|Uzbekistan|998;VU|Vanuatu|678;VA|Vatican City|39;VE|Venezuela|58;VN|Vietnam|84;YE|Yemen|967;ZM|Zambia|260;ZW|Zimbabwe|263';
  const POPULAR = 11; // first entries shown above the A–Z list
  const ALL = RAW.split(';').map(r => { const [iso, name, dial] = r.split('|'); return { iso, name, dial }; });
  const TOP = ALL.slice(0, POPULAR);
  const REST = ALL.slice(POPULAR).concat(ALL.slice(0, POPULAR)).sort((a, b) => a.name.localeCompare(b.name));
  // which country wins when several share a dial code
  const PREFERRED = { 1: 'US', 7: 'RU', 39: 'IT', 262: 'RE', 44: 'GB' };
  const flag = iso => String.fromCodePoint(...[...iso].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
  const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const byIso = iso => ALL.find(c => c.iso === iso);

  function detect(value, current) {
    const digits = value.replace(/[^\d+]/g, '');
    if (!digits.startsWith('+')) return null;
    const d = digits.slice(1);
    for (let len = Math.min(4, d.length); len >= 1; len--) {
      const code = d.slice(0, len);
      const hits = ALL.filter(c => c.dial === code);
      if (hits.length) {
        if (current && hits.includes(current)) return current;
        return byIso(PREFERRED[code]) || hits[0];
      }
    }
    return null;
  }

  function guessDefault() {
    const langs = navigator.languages || [navigator.language || ''];
    for (const l of langs) { const m = /-([A-Z]{2})$/i.exec(l); if (m) { const c = byIso(m[1].toUpperCase()); if (c) return c; } }
    return null;
  }

  let uid = 0;
  function enhance(input) {
    const id = ++uid;
    const wrap = document.createElement('div');
    wrap.className = 'tel';
    input.parentNode.insertBefore(wrap, input);
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'tel-btn';
    btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    const pop = document.createElement('div');
    pop.className = 'tel-pop'; pop.hidden = true;
    pop.innerHTML = `<input class="tel-search" type="search" autocomplete="off" spellcheck="false" placeholder="Search country or code" aria-label="Search country or code" role="combobox" aria-expanded="true" aria-controls="tel-list-${id}" aria-autocomplete="list"><ul class="tel-list" id="tel-list-${id}" role="listbox" aria-label="Country codes"></ul>`;
    wrap.append(btn, input, pop);
    const search = pop.querySelector('.tel-search'), list = pop.querySelector('.tel-list');
    let current = null, items = [], active = 0;

    function setBtn() {
      btn.innerHTML = current
        ? `<span class="tel-flag" aria-hidden="true">${flag(current.iso)}</span><span class="tel-dial">+${current.dial}</span>`
        : `<svg class="tel-globe" aria-hidden="true"><use href="#i-globe"/></svg><span class="tel-dial">Code</span>`;
      btn.insertAdjacentHTML('beforeend', '<svg class="tel-caret" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>');
      btn.setAttribute('aria-label', current ? `Country code: ${current.name} +${current.dial}. Change` : 'Choose country code');
    }

    function render() {
      const q = fold(search.value.trim().replace(/^\+/, ''));
      const match = c => !q || fold(c.name).includes(q) || c.dial.startsWith(q) || c.iso.toLowerCase() === q;
      const rank = c => (fold(c.name).startsWith(q) || c.dial === q ? 0 : 2) + (TOP.includes(c) ? 0 : 1);
      const rows = q ? REST.filter(match).sort((a, b) => rank(a) - rank(b)) : TOP.concat(REST);
      items = rows;
      active = Math.max(0, current ? rows.indexOf(current) : 0);
      if (q) active = 0;
      list.innerHTML = rows.length
        ? rows.map((c, i) => `${!q && i === POPULAR ? '<li class="tel-sep" role="presentation"></li>' : ''}<li role="option" id="tel-${id}-${i}" data-i="${i}" aria-selected="${c === current}"><span class="tel-flag" aria-hidden="true">${flag(c.iso)}</span><span class="tel-name">${c.name}</span><span class="tel-code">+${c.dial}</span></li>`).join('')
        : '<li class="tel-empty" role="presentation">No country found</li>';
      highlight(false);
    }
    function highlight(scroll = true) {
      list.querySelectorAll('[role="option"]').forEach(li => li.classList.toggle('is-active', +li.dataset.i === active));
      const el = list.querySelector(`[data-i="${active}"]`);
      if (el) { search.setAttribute('aria-activedescendant', el.id); if (scroll) el.scrollIntoView({ block: 'nearest' }); }
      else search.removeAttribute('aria-activedescendant');
    }
    function open() {
      pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); wrap.classList.add('is-open');
      search.value = ''; render();
      const el = list.querySelector(`[data-i="${active}"]`); if (el) list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.offsetHeight / 2;
      search.focus();
    }
    function close(focusBtn) {
      if (pop.hidden) return;
      pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); wrap.classList.remove('is-open');
      if (focusBtn) btn.focus();
    }
    function choose(c) {
      current = c; setBtn();
      close(false);
      input.focus();
      const end = input.value.length; input.setSelectionRange(end, end);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    // a number typed or pasted with its +code (or 00): move the code onto the button, keep the rest in the field
    function absorb(final) {
      const v = input.value;
      if (!/^\s*(\+|00)/.test(v)) return;
      const norm = v.replace(/^\s*00/, '+').trimStart();
      const d = detect(norm, current);
      if (!d) return;
      if (d !== current) { current = d; setBtn(); }
      const re = new RegExp('^\\+[\\s().-]*' + d.dial.split('').join('[\\s().-]*') + (final ? '' : '(?=[\\s().-])') + '[\\s().-]*');
      if (re.test(norm)) input.value = norm.replace(re, '');
    }
    // the full international number, e.g. "+230 5852 5757"
    input.intlValue = () => {
      absorb(true);
      const n = input.value.trim();
      if (!n) return '';
      if (n.startsWith('+')) return n;
      return current ? `+${current.dial} ${n.replace(/^0+(?=\d)/, '')}` : n;
    };

    btn.addEventListener('click', () => (pop.hidden ? open() : close(true)));
    search.addEventListener('input', render);
    search.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(items.length - 1, active + 1); highlight(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); highlight(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (items[active]) choose(items[active]); }
      else if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'Tab') close(false);
    });
    list.addEventListener('mousedown', e => e.preventDefault());
    list.addEventListener('click', e => { const li = e.target.closest('[role="option"]'); if (li) choose(items[+li.dataset.i]); });
    document.addEventListener('click', e => { if (!wrap.contains(e.target)) close(false); });
    input.addEventListener('input', e => absorb(e.inputType === 'insertFromPaste'));
    input.addEventListener('blur', () => absorb(true));

    current = detect(input.value) || guessDefault();
    setBtn();
    absorb(true);
  }

  document.querySelectorAll('input[type="tel"][data-intl]').forEach(enhance);
})();
