// Language switcher (Google Website Translator).
// The site is written in English. Visitors can pick another language from the
// globe button in the top bar. On the first visit the language is picked from
// the browser settings, so a visitor from Saudi Arabia sees Arabic, from Brazil
// Portuguese, and so on. The choice is remembered.
//
// To add a language: add a line to LANGS (Google language code + its own name).
(function () {
  var LANGS = [
    ['en', 'English'],
    ['ar', 'العربية'],
    ['es', 'Español'],
    ['fr', 'Français'],
    ['pt', 'Português'],
    ['ru', 'Русский'],
    ['fa', 'فارسی'],
    ['tr', 'Türkçe']
  ];
  var CODES = LANGS.map(function (l) { return l[0]; });
  var KEY = 'sg-lang';

  function readCookie() {
    var m = document.cookie.match(/(?:^|;\s*)googtrans=\/en\/([a-zA-Z-]+)/);
    return m ? m[1] : 'en';
  }

  function setCookie(code) {
    var host = location.hostname;
    var root = host.replace(/^www\./, '');
    var expire = 'expires=Thu, 01 Jan 1970 00:00:00 GMT';
    // clear old values on every domain form Google might have used
    [';path=/', ';path=/;domain=' + host, ';path=/;domain=.' + root].forEach(function (p) {
      document.cookie = 'googtrans=;' + expire + p;
    });
    if (code === 'en') return;
    var v = 'googtrans=/en/' + code;
    document.cookie = v + ';path=/';
    if (root.indexOf('.') > 0) document.cookie = v + ';path=/;domain=.' + root;
  }

  function choose(code) {
    try { localStorage.setItem(KEY, code); } catch (e) {}
    setCookie(code);
    location.reload();
  }

  // first visit: follow the browser language if we offer it
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  if (!saved) {
    var prefs = navigator.languages || [navigator.language || 'en'];
    var pick = 'en';
    for (var i = 0; i < prefs.length; i++) {
      var c = String(prefs[i]).toLowerCase().split('-')[0];
      if (c === 'en') break;
      if (CODES.indexOf(c) > -1) { pick = c; break; }
    }
    try { localStorage.setItem(KEY, pick); } catch (e) {}
    if (pick !== 'en' && readCookie() !== pick) setCookie(pick);
  }

  // the saved choice wins; the cookie is only what Google reads
  var current = null;
  try { current = localStorage.getItem(KEY); } catch (e) {}
  if (!current) current = readCookie();
  if (CODES.indexOf(current) < 0) current = 'en';
  if (current !== 'en' && readCookie() !== current) setCookie(current);

  // hide Google's own bar and tooltips, style our button
  var css = document.createElement('style');
  css.textContent =
    'iframe.skiptranslate,.goog-te-banner-frame,#goog-gt-tt,.goog-te-balloon-frame,' +
    '.VIpgJd-ZVi9od-ORHb-OEVmcd,.VIpgJd-ZVi9od-aZ2wEe-wOHMyf,#google_translate_element{display:none!important}' +
    'body{top:0!important;position:static!important}' +
    '.goog-text-highlight{background:none!important;box-shadow:none!important}' +
    'font[style]{background:none!important;box-shadow:none!important}' +
    '.lang-switch{position:relative}' +
    // keep the top bar on one line now that it has one more button
    '#site-nav button,#site-nav a{white-space:nowrap}' +
    '@media (max-width:1379px){#search-input{width:150px!important}}' +
    '@media (max-width:1179px){#search-container{display:none!important}}' +
    '@media (min-width:1024px) and (max-width:1179px){.lang-switch>button span{display:none}.lang-switch>button{padding:0 9px}}' +
    '.lang-switch>button{display:flex;align-items:center;gap:6px;height:36px;padding:0 10px;border:1px solid #e2e8f0;' +
    'border-radius:8px;background:#fff;color:#475569;font:600 13px/1 inherit;cursor:pointer;transition:border-color .15s,color .15s}' +
    '.lang-switch>button:hover,.lang-switch.open>button{border-color:#2E7CC6;color:#1A3A5C}' +
    '.lang-switch svg{width:16px;height:16px;flex-shrink:0}' +
    '.lang-menu{display:none;position:absolute;right:0;top:calc(100% + 6px);min-width:170px;background:#fff;' +
    'border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 12px 32px rgba(15,23,42,.14);padding:6px;z-index:70}' +
    '.lang-switch.open .lang-menu{display:block}' +
    '.lang-menu button{display:flex;width:100%;justify-content:space-between;align-items:center;gap:12px;padding:8px 10px;' +
    'border:0;border-radius:8px;background:none;font:500 14px/1.2 inherit;color:#334155;cursor:pointer;text-align:left}' +
    '.lang-menu button:hover{background:#f1f5f9}' +
    '.lang-menu button.on{color:#1A3A5C;font-weight:700;background:#eef4fb}' +
    '.lang-menu small{font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:.04em}';
  document.head.appendChild(css);

  var globe = '<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke-width="1.8"/>' +
    '<path stroke-width="1.8" d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>';

  function buildSwitcher() {
    var box = document.querySelector('[data-lang-switch]') ||
              document.querySelector('#site-nav > div > div:last-child');
    if (!box) return;
    var wrap = document.createElement('div');
    wrap.className = 'lang-switch notranslate';
    wrap.setAttribute('translate', 'no');
    wrap.innerHTML =
      '<button type="button" aria-haspopup="true" aria-expanded="false" aria-label="Choose language">' +
      globe + '<span>' + current.toUpperCase() + '</span></button>' +
      '<div class="lang-menu" role="menu">' +
      LANGS.map(function (l) {
        return '<button type="button" role="menuitem" data-lang="' + l[0] + '"' +
          (l[0] === current ? ' class="on"' : '') + '><span>' + l[1] + '</span><small>' + l[0] + '</small></button>';
      }).join('') + '</div>';
    if (box.hasAttribute('data-lang-switch')) box.appendChild(wrap);
    else box.insertBefore(wrap, box.firstChild);

    var btn = wrap.firstChild;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = wrap.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    wrap.querySelectorAll('[data-lang]').forEach(function (b) {
      b.addEventListener('click', function () {
        var code = b.getAttribute('data-lang');
        if (code !== current) choose(code);
        else wrap.classList.remove('open');
      });
    });
    document.addEventListener('click', function () { wrap.classList.remove('open'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') wrap.classList.remove('open'); });
  }

  // Google script only loads when a visitor wants another language
  function loadGoogle() {
    var holder = document.createElement('div');
    holder.id = 'google_translate_element';
    document.body.appendChild(holder);
    window.googleTranslateElementInit = function () {
      new google.translate.TranslateElement({
        pageLanguage: 'en',
        includedLanguages: CODES.filter(function (c) { return c !== 'en'; }).join(','),
        autoDisplay: false
      }, 'google_translate_element');
      // if the cookie didn't work (blocked, or page opened as a file),
      // pick the language in Google's hidden menu instead
      var tries = 0;
      var t = setInterval(function () {
        var combo = document.querySelector('select.goog-te-combo');
        var done = /translated-(ltr|rtl)/.test(document.documentElement.className);
        if (done || ++tries > 40) { clearInterval(t); return; }
        if (combo && combo.options.length > 1 && tries > 4) {
          combo.value = current;
          combo.dispatchEvent(new Event('change'));
        }
      }, 250);
    };
    var s = document.createElement('script');
    s.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    s.async = true;
    document.body.appendChild(s);
  }

  function start() {
    buildSwitcher();
    if (current !== 'en') loadGoogle();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
