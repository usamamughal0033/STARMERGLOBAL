// cart
const CART_KEY = 'sg-rfq-cart';

function _readCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; }
  catch { return []; }
}
function _writeCart(items) { localStorage.setItem(CART_KEY, JSON.stringify(items)); }
function _dispatch() { window.dispatchEvent(new CustomEvent('cart:updated')); }

function getCart() { return _readCart(); }
function getCartItem(id) { return _readCart().find(i => i.id === id); }
function getCartCount() { return _readCart().length; }
function addToCart(item) {
  const cart = _readCart();
  const idx = cart.findIndex(i => i.id === item.id);
  if (idx >= 0) cart[idx] = { ...cart[idx], ...item };
  else cart.push(item);
  _writeCart(cart);
  syncBadge();
  _dispatch();
}
function removeFromCart(id) { _writeCart(_readCart().filter(i => i.id !== id)); syncBadge(); _dispatch(); }
function updateQuantity(id, quantity) {
  const cart = _readCart();
  const idx = cart.findIndex(i => i.id === id);
  if (idx >= 0) { cart[idx].quantity = Math.max(1, quantity); _writeCart(cart); syncBadge(); _dispatch(); }
}
function clearCart() { _writeCart([]); syncBadge(); _dispatch(); }

// after add to quote: save the current page and go to the quote page
const QUOTE_RETURN_KEY = 'sg-quote-return';
function goToQuote() {
  try { sessionStorage.setItem(QUOTE_RETURN_KEY, location.pathname.split('/').pop() + location.search + location.hash); } catch {}
  setTimeout(() => { location.href = 'quote.html'; }, 600);   // small delay so the button shows Added
}
function quoteReturnUrl() {
  let u = '';
  try { u = sessionStorage.getItem(QUOTE_RETURN_KEY) || ''; } catch {}
  return /^[\w-]+\.html(\?[^#]*)?(#.*)?$/.test(u) && !/^quote\.html/.test(u) ? u : 'catalog.html';
}
function syncBadge() {
  const count = _readCart().length;
  document.querySelectorAll('[data-rfq-badge]').forEach(el => {
    el.textContent = count;
    el.style.opacity = count > 0 ? '1' : '0';
  });
}

// data
let _catalog = null;

async function loadCatalog() {
  if (_catalog) return _catalog;
  if (!window.CATALOG_DATA) throw new Error('catalog-data.js not loaded');
  _catalog = window.CATALOG_DATA;
  return _catalog;
}

function getCategories(catalog) { return catalog.categories; }
function getCategoryById(catalog, id) { return catalog.categories.find(c => c.id === id); }
function getAllLines(catalog) {
  return catalog.categories.flatMap(c => c.lines.map(l => ({ ...l, categoryId: c.id, categoryLabel: c.label, categoryColor: c.color })));
}
function getLineById(catalog, id) {
  for (const cat of catalog.categories) {
    const line = cat.lines.find(l => l.id === id);
    if (line) return { ...line, categoryId: cat.id, categoryLabel: cat.label, categoryColor: cat.color, categoryAccent: cat.accentColor };
  }
  return null;
}
function getLinesByCategory(catalog, categoryId) {
  const cat = getCategoryById(catalog, categoryId);
  return cat ? cat.lines.map(l => ({ ...l, categoryId: cat.id, categoryLabel: cat.label, categoryColor: cat.color })) : [];
}
function getAllMachines(catalog) {
  return catalog.categories.flatMap(c => c.lines.flatMap(l => l.machines.map(m => ({ ...m, lineId: l.id, lineName: l.name, categoryId: c.id, categoryLabel: c.label, categoryColor: c.color }))));
}
function getMachineById(catalog, id) { return getAllMachines(catalog).find(m => m.id === id) || null; }
function getMachinesByLine(catalog, lineId) {
  const line = getLineById(catalog, lineId);
  return line ? [...line.machines].sort((a, b) => a.orderInLine - b.orderInLine) : [];
}
function getMachinesByCategory(catalog, categoryId) { return getAllMachines(catalog).filter(m => m.categoryId === categoryId); }
function getAllDiesAndParts(catalog) {
  return catalog.categories.flatMap(c => c.lines.flatMap(l => l.machines.flatMap(m => (m.diesAndParts || []).map(d => ({ ...d, machineId: m.id, machineName: m.name, machineNumber: m.machineNumber, lineId: l.id, lineName: l.name, categoryId: c.id, categoryLabel: c.label, categoryColor: c.color })))));
}
function getDieOrPartById(catalog, id) { return getAllDiesAndParts(catalog).find(d => d.id === id) || null; }
function getDiesAndPartsByMachine(catalog, machineId) {
  const machine = getMachineById(catalog, machineId);
  return machine ? (machine.diesAndParts || []) : [];
}
function getDiesAndPartsByCategory(catalog, categoryId) { return getAllDiesAndParts(catalog).filter(d => d.categoryId === categoryId); }

function searchCatalog(catalog, query, limit = 10) {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  const results = [];
  for (const cat of catalog.categories) {
    for (const line of cat.lines) {
      const ls = scoreItem(q, [line.id, line.lineNumber, line.name, line.description, cat.label]);
      if (ls > 0) results.push({ type: 'line', score: ls, item: { ...line, categoryId: cat.id, categoryLabel: cat.label, categoryColor: cat.color } });
      for (const machine of line.machines) {
        const ms = scoreItem(q, [machine.id, machine.machineNumber, machine.model, machine.name, machine.function, machine.description, cat.label]);
        if (ms > 0) results.push({ type: 'machine', score: ms, item: { ...machine, lineId: line.id, lineName: line.name, lineRate: line.productionRate, categoryId: cat.id, categoryLabel: cat.label } });
        for (const dp of (machine.diesAndParts || [])) {
          const ds = scoreItem(q, [dp.id, dp.partNumber, dp.model, dp.name, dp.description, dp.type, machine.name, cat.label]);
          if (ds > 0) results.push({ type: 'die-part', score: ds, item: { ...dp, machineId: machine.id, machineName: machine.name, lineId: line.id, lineName: line.name, lineRate: line.productionRate, categoryId: cat.id, categoryLabel: cat.label } });
        }
      }
    }
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}
function scoreItem(q, fields) {
  let s = 0;
  for (const f of fields) {
    if (!f) continue;
    const l = f.toLowerCase();
    if (l === q) s += 10; else if (l.startsWith(q)) s += 6; else if (l.includes(q)) s += 2;
  }
  return s;
}

// image pools
const MACHINE_IMG_POOL = [
  'https://images.unsplash.com/photo-1565514928093-9ea92a2ae1c7?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1517154421773-0529f29ea451?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1536328526067-a5e6d4d99c34?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1611532736597-de2d4265fba3?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1518770660439-4636190af475?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1574345143793-7b21f6f72e54?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1563770660941-20978e870e26?w=520&auto=format&q=78',
];
const DIE_PART_IMG_POOL = [
  'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1609618956069-ba5f3e0e3ca1?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1537462715879-360eeb61a0ad?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1565791380713-1756b9a05343?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=520&auto=format&q=78',
  'https://images.unsplash.com/photo-1616401784845-180882ba9ba8?w=520&auto=format&q=78',
];
function _simpleHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function getImageSrc(imagePath, fallbackColor, label, type) {
  if (imagePath) return imagePath;
  const pool = type === 'die-part' ? DIE_PART_IMG_POOL : MACHINE_IMG_POOL;
  return pool[_simpleHash(label || type || 'x') % pool.length];
}

// cards use the small copy of a picture (scripts/small_images.py), the product page the big one
function smallImage(src) {
  return src && /^assets\/(STARMER\/_plated|images\/gallery)\//.test(src) ? src.replace(/\.(jpe?g|png)$/i, '.small.webp#.$1') : src;
}
function getCardImage(...args) { return smallImage(getImageSrc(...args)); }
// no small copy there: show the big picture
document.addEventListener('error', e => {
  const m = e.target.tagName === 'IMG' && (e.target.getAttribute('src') || '').match(/^(.*)\.small\.webp#(\.\w+)$/);
  if (m) { e.stopPropagation(); e.target.src = m[1] + m[2]; }
}, true);

// category gallery (3 images, middle one big, moves every 3s)
const GALLERY_MS = 3000;
const GALLERY_BASE = 'assets/images/gallery/';
const GALLERY_MIN_RING = 5; // repeat short lists so it can keep going round

// product images for each category (first one is the main image)
const CATEGORY_GALLERY = {
  // client asked to remove swirl and grape candy images
  'hard-candy': [
    ['render-10-main.jpg', 'Hard Boiled Candy'],
    ['render-11.jpg', 'Assorted Hard Candy'],
    ['render-12.jpg', 'Fruit-Shaped Hard Candy'],
    ['chain-die-candy.jpg', 'Liquid Centre-Filled Candy'],
    ['05-powder-centre-filled-candy.jpg', 'Powder Centre-Filled Candy'],
    ['06-bubble-gum-filled-candy.jpg', 'Bubble Gum-Filled Candy'],
  ],
  'lollipop': [
    ['render-00-main.jpg', 'Assorted Lollipops'],
    ['flat-lollipops.jpg', 'Flat Lollipops'],
    ['round-lollipops.jpg', 'Ball Lollipops'],
  ],
  'bubble-gum': [
    ['ball-gum.jpg', 'Ball Gum'],
    ['render-02.jpg', 'Bazooka Bubble Gum'],
    ['centre-filled-gum.jpg', 'Centre-Filled Bubble Gum'],
    ['pillow-wrap-gum.jpg', 'Pop Bubble Pillow Wrap'],
    ['bubble-gum-pellets.jpg', 'Mint Pellet Gum'],
    ['render-05.jpg', 'Coated Pellet Gum'],
  ],
  'chew-toffee': [
    ['render-00-main.jpg', 'Chews & Toffees'],
    ['render-01.jpg', 'Caramel & Chocolate Toffee'],
    ['chain-die-toffee.jpg', 'Chain Die Toffee'],
    ['chew-stick-lollipops.jpg', 'Chew Stick Lollipop'],
    ['double-twist-chews.jpg', 'Double Twist Chews'],
    ['fudge.jpg', 'Fudge'],
    ['render-05.jpg', 'Wrapped Toffee'],
    ['render-06.jpg', 'Zombie Chew'],
  ],
  'pharma': [
    ['render-00-main.jpg', 'Medicated Lozenges'],
    ['lozenges-triangle.jpg', 'Hard Lozenges'],
    ['render-01.jpg', 'Assorted Lozenges'],
    ['render-02.jpg', 'Herbal Lozenges'],
    ['render-03.jpg', 'Tablet Lozenges'],
  ],
};

function galleryItems(cat) {
  return (CATEGORY_GALLERY[cat.id] || []).map(([file, name]) => ({
    src: smallImage(`${GALLERY_BASE}${cat.id}/${file}`), name,
  }));
}

function buildCategoryGallery(mount, cat) {
  if (!mount) return;
  const items = galleryItems(cat);
  if (items.length < 3) { mount.innerHTML = ''; return; }
  // need extra slides on both sides so the loop works, so repeat short lists
  let ring = items;
  while (ring.length < GALLERY_MIN_RING) ring = ring.concat(items);

  const arrow = d => `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="${d}"/></svg>`;

  // light category colour for the background
  const c = cat.color || '#334155';
  const tint = `--gal-c:${c};--gal-bg1:${c}08;--gal-bg2:${c}14;` +
               `--gal-bd:${c}24;--gal-nav-bd:${c}33;--gal-dot:${c}40;`;

  mount.innerHTML = `
    <div class="sg-gal is-init" style="${tint}" role="region" aria-label="${cat.label} gallery">
      <button class="sg-gal__nav prev" aria-label="Previous">${arrow('M15 19l-7-7 7-7')}</button>
      <button class="sg-gal__nav next" aria-label="Next">${arrow('M9 5l7 7-7 7')}</button>
      <div class="sg-gal__stage">
        ${ring.map((it, i) => `
          <div class="sg-gal__slide" data-i="${i}">
            <img src="${it.src}" alt="${it.name}" decoding="async"/>
          </div>`).join('')}
      </div>
      <p class="sg-gal__caption"></p>
      <div class="sg-gal__dots">
        ${items.map((_, i) => `<button class="sg-gal__dot" data-i="${i}"
           aria-label="Show image ${i + 1}"></button>`).join('')}
      </div>
    </div>`;

  const root = mount.firstElementChild;
  const slides = [...root.querySelectorAll('.sg-gal__slide')];
  const dots = [...root.querySelectorAll('.sg-gal__dot')];
  const caption = root.querySelector('.sg-gal__caption');
  const n = ring.length, real = items.length;
  let active = 0, timer = null;

  function render() {
    slides.forEach((el, i) => {
      // distance from the current slide (going round)
      let d = (i - active + n) % n;
      if (d > n / 2) d -= n;
      el.classList.toggle('is-active', d === 0);
      el.classList.toggle('is-prev', d === -1);
      el.classList.toggle('is-next', d === 1);
      // others wait at the side
      el.classList.toggle('is-gone', d < -1);
    });
    dots.forEach((el, i) => el.classList.toggle('is-on', i === active % real));
    caption.textContent = ring[active].name;
  }
  const go = i => { active = ((i % n) + n) % n; render(); };
  const start = () => { stop(); timer = setInterval(() => go(active + 1), GALLERY_MS); };
  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
  // dot click: go to the closest copy of that image
  const goReal = r => {
    let best = active, bestD = Infinity;
    for (let i = r; i < n; i += real) {
      let d = (i - active + n) % n; if (d > n / 2) d -= n;
      if (Math.abs(d) < Math.abs(bestD)) { best = i; bestD = d; }
    }
    go(best);
  };

  root.querySelector('.prev').addEventListener('click', () => { go(active - 1); start(); });
  root.querySelector('.next').addEventListener('click', () => { go(active + 1); start(); });
  dots.forEach(d => d.addEventListener('click', () => { goReal(+d.dataset.i); start(); }));
  slides.forEach(s => s.addEventListener('click', () => { go(+s.dataset.i); start(); }));

  // pause when the tab is hidden
  const onVis = () => document.hidden ? stop() : start();
  document.addEventListener('visibilitychange', onVis);

  render();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-init')));
  start();

  // stop the old timer when another category is opened
  mount._stopGallery = () => {
    stop();
    document.removeEventListener('visibilitychange', onVis);
  };
}

// app
const PAGE = document.body.dataset.page;

// scroll position: new page opens at top, back/forward goes to where you were.
// pages are built with JS so we save and restore the position ourselves.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const NAV_TYPE = performance.getEntriesByType?.('navigation')?.[0]?.type || 'navigate';
const SCROLL_KEY = () => 'sg-scroll:' + location.pathname + location.search;
if (!location.hash && NAV_TYPE !== 'back_forward') window.scrollTo(0, 0);
window.addEventListener('pagehide', () => {
  try { sessionStorage.setItem(SCROLL_KEY(), String(Math.round(window.scrollY))); } catch {}
});
function restoreScrollOnReturn() {
  if (NAV_TYPE !== 'back_forward' || location.hash) return;
  let y = 0;
  try { y = +sessionStorage.getItem(SCROLL_KEY()) || 0; } catch {}
  if (!y) return;
  // run twice because images can still change the height
  requestAnimationFrame(() => window.scrollTo(0, y));
  setTimeout(() => window.scrollTo(0, y), 350);
}

// back button (all pages except home)
// goes back in history if we came from our own site, otherwise to the parent page
function backParentUrl(catalog) {
  const q = new URLSearchParams(location.search);
  const id = q.get('id') || '';
  const catOfLine = lineId => catalog.categories.find(c => c.lines.some(l => l.id === lineId));
  switch (PAGE) {
    case 'product': {
      const m = getMachineById(catalog, id);
      if (m) return `line.html?id=${encodeURIComponent(m.lineId)}`;
      const d = getDieOrPartById(catalog, id);
      if (d) return `product.html?id=${encodeURIComponent(d.machineId)}`;
      return 'catalog.html';
    }
    case 'line': {
      const c = catOfLine(id);
      return c ? `catalog.html?category=${encodeURIComponent(c.id)}` : 'catalog.html';
    }
    case 'catalog': {
      if (q.get('line')) return `catalog.html?category=${encodeURIComponent(q.get('category') || '')}`;
      if (q.get('category')) return 'catalog.html';
      return 'index.html';
    }
    case 'quote': return quoteReturnUrl();
    default: return 'index.html';
  }
}

function initBackButton(catalog) {
  if (PAGE === 'home') return;
  const nav = document.getElementById('site-nav');
  const logo = nav?.querySelector('a[href="index.html"]');
  if (!logo || nav.querySelector('.nav-back')) return;
  const wrap = document.createElement('div');
  wrap.className = 'flex items-center gap-2 sm:gap-3 shrink-0';
  logo.replaceWith(wrap);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'nav-back';
  btn.setAttribute('aria-label', 'Go back');
  btn.innerHTML = `<svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M15 19l-7-7 7-7"/></svg><span>Back</span>`;
  wrap.append(btn, logo);
  // also add it at the start of the breadcrumb
  document.querySelectorAll('nav.flex.items-center.text-sm:not(#site-nav)').forEach(crumb => {
    const b = btn.cloneNode(true);
    b.classList.add('nav-back--crumb');
    b.addEventListener('click', goBack);
    crumb.prepend(b);
  });
  btn.addEventListener('click', goBack);
  function goBack() {
    // catalog steps have their own history entries
    if (history.state?.sgCatalog && history.state.parent) { history.back(); return; }
    let fromSite = false;
    try { fromSite = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch {}
    try { fromSite = fromSite || !!sessionStorage.getItem(LAST_PAGE_KEY); } catch {}
    if (fromSite && history.length > 1) { history.back(); return; }
    // opened from a link or bookmark, so go one level up
    location.href = backParentUrl(catalog);
  }
}
// remember we were on the site (some browsers don't send the referrer)
const LAST_PAGE_KEY = 'sg-last-page';
window.addEventListener('pagehide', () => { try { sessionStorage.setItem(LAST_PAGE_KEY, location.href); } catch {} });

document.addEventListener('DOMContentLoaded', async () => {
  let catalog = null;
  try { catalog = await loadCatalog(); }
  catch (e) { console.error('Catalog load failed:', e); showLoadError(); return; }
  initGlobalNav(catalog);
  initBackButton(catalog);
  syncBadge();
  switch (PAGE) {
    case 'home':    initHomePage(catalog);    break;
    case 'catalog': initCatalogPage(catalog); break;
    case 'line':    initLinePage(catalog);    break;
    case 'product': initProductPage(catalog); break;
    case 'dies':    initDiesPage(catalog);    break;
    case 'search':  initSearchPage(catalog);  break;
    case 'quote':   initQuotePage(catalog);   break;
    case 'enquiry': initEnquiryPage(catalog); break;
  }
  restoreScrollOnReturn();
});

function showLoadError() { document.getElementById('load-error')?.classList.remove('hidden'); }

function initGlobalNav(catalog) {
  const nav = document.getElementById('site-nav');
  if (nav) window.addEventListener('scroll', () => nav.classList.toggle('nav-scrolled', window.scrollY > 50), { passive: true });
  const toggle = document.getElementById('nav-toggle');
  const mobileMenu = document.getElementById('mobile-menu');
  if (toggle && mobileMenu) {
    toggle.addEventListener('click', () => mobileMenu.classList.toggle('open'));
    document.addEventListener('click', e => { if (nav && !nav.contains(e.target)) mobileMenu.classList.remove('open'); });
  }
  const megaInner = document.getElementById('lines-mega-inner');
  if (megaInner) {
    megaInner.innerHTML = getCategories(catalog).map(cat => `
      <div class="mega-col">
        <div class="mega-col-title">${cat.label}</div>
        ${cat.lines.map(l => `<a href="line.html?id=${l.id}">${l.name}</a>`).join('')}
        <a href="catalog.html?category=${cat.id}" style="color:#94a3b8;font-size:11px;padding-top:4px;">View All →</a>
      </div>`).join('');
  }
  const machinesDd = document.getElementById('machines-dropdown-inner');
  if (machinesDd) {
    machinesDd.innerHTML =
      getCategories(catalog).map(cat => `<div class="dropdown-section-label">${cat.label}</div><a href="catalog.html?category=${cat.id}&type=machine">${cat.label} Machines</a>`).join('');
  }
  const diesDd = document.getElementById('dies-dropdown-inner');
  if (diesDd) {
    diesDd.innerHTML = `<a href="dies.html">View All Dies &amp; Parts</a>` +
      getCategories(catalog).map(cat => `<div class="dropdown-section-label">${cat.label}</div><a href="dies.html?category=${cat.id}">${cat.label} Dies &amp; Parts</a>`).join('');
  }
  setupSearch(catalog, document.getElementById('search-input'), document.getElementById('search-dropdown'), document.getElementById('search-container'));
  setupSearch(catalog, document.getElementById('mobile-search-input'), document.getElementById('search-dropdown'));
  const yr = document.getElementById('footer-year');
  if (yr) yr.textContent = new Date().getFullYear();
  const mobileCatLinks = document.getElementById('mobile-cat-links');
  if (mobileCatLinks) {
    mobileCatLinks.innerHTML = getCategories(catalog).map(c => `<a href="catalog.html?category=${c.id}" class="block py-2 text-sm font-medium text-slate-600 border-b border-slate-100 pl-4">${c.label}</a>`).join('');
  }
}

function setupSearch(catalog, input, dropdown, container) {
  if (!input || !dropdown) return;
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const q = input.value.trim();
      if (!q) { dropdown.classList.add('hidden'); return; }
      renderSearchDropdown(searchCatalog(catalog, q, 6), dropdown);
      dropdown.classList.remove('hidden');
    }, 150);
  });
  input.addEventListener('keydown', e => {
    const items = dropdown.querySelectorAll('.search-result-item');
    const focused = dropdown.querySelector('.search-result-item.focused');
    let idx = [...items].indexOf(focused);
    if (e.key === 'ArrowDown') { e.preventDefault(); if (focused) focused.classList.remove('focused'); items[(idx + 1) % items.length]?.classList.add('focused'); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (focused) focused.classList.remove('focused'); items[(idx - 1 + items.length) % items.length]?.classList.add('focused'); }
    else if (e.key === 'Enter') { const a = dropdown.querySelector('.focused'); if (a) { e.preventDefault(); a.click(); } }
    else if (e.key === 'Escape') { dropdown.classList.add('hidden'); input.blur(); }
  });
  document.addEventListener('click', e => { const c = container || document; if (!c.contains(e.target)) dropdown.classList.add('hidden'); });
}

function resultHref(result) {
  if (result.type === 'line') return `line.html?id=${result.item.id}`;
  return `product.html?id=${result.item.id}`;
}

function renderSearchDropdown(results, dropdown) {
  if (!results.length) { dropdown.innerHTML = `<div class="px-4 py-3 text-sm text-slate-500">No results found.</div>`; return; }
  dropdown.innerHTML = results.map(r => {
    const typeLabel = r.type === 'line' ? 'Line' : r.type === 'machine' ? 'Machine' : 'Die / Part';
    const num = r.item.lineNumber || r.item.machineNumber || r.item.partNumber || r.item.id;
    const model = r.type === 'line' ? '' : (r.item.model || '');
    return `<a href="${resultHref(r)}" class="search-result-item">
      <span class="result-type type-${r.type === 'die-part' ? 'die-part' : r.type}">${typeLabel}</span>
      <span class="result-number">${num}${model ? `<span class="result-model"> · ${model}</span>` : ''}</span>
      <span class="result-name">${r.item.name}</span>
      <span class="result-cat">${[r.item.categoryLabel, r.item.lineName, r.item.lineRate || r.item.productionRate].filter(Boolean).join(' · ')}</span>
    </a>`;
  }).join('');
}

// home
function initHomePage(catalog) {
  initCandyCanvas();

  // Stats counter
  const statsSection = document.getElementById('stats');
  if (statsSection) {
    const observer = new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      statsSection.querySelectorAll('.stat-item').forEach(el => el.classList.add('in-view'));
      statsSection.querySelectorAll('.counter[data-target]').forEach(el => countUp(el, parseInt(el.dataset.target), 1800));
    }, { threshold: 0.3 });
    observer.observe(statsSection);
  }

  initHeroMotion();
  initHeroButtons();

  // Category cards
  const catsGrid = document.getElementById('home-categories-grid');
  if (catsGrid) {
    catsGrid.innerHTML = getCategories(catalog).map((cat, i) => buildHomeCategoryCard(cat, i)).join('');
    initHomeCardMotion(catsGrid);
  }

  // Typing animation
  const heroTyping = document.getElementById('hero-typing');
  if (heroTyping) {
    const words = ['Hard Candy Lines', 'Lollipop Systems', 'Toffee Equipment', 'Bubble Gum Lines', 'Pharma Machinery', 'Complete Turnkey Lines'];
    let wi = 0, ci = 0, deleting = false, waiting = false;
    function typeStep() {
      if (waiting) { waiting = false; setTimeout(typeStep, 1800); return; }
      const word = words[wi];
      if (!deleting) {
        heroTyping.textContent = word.slice(0, ci + 1);
        ci++;
        if (ci === word.length) { deleting = true; waiting = true; setTimeout(typeStep, 0); return; }
      } else {
        heroTyping.textContent = word.slice(0, ci - 1);
        ci--;
        if (ci === 0) { deleting = false; wi = (wi + 1) % words.length; }
      }
      setTimeout(typeStep, deleting ? 48 : 88);
    }
    typeStep();
  }

  // Scroll reveal
  const revealObs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('revealed'); revealObs.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll('[data-reveal]').forEach(el => revealObs.observe(el));
}

// category photos
const CAT_IMAGES = {
  'hard-candy':  'assets/images/categories/hard-candy-render2.webp',
  'lollipop':    'assets/images/categories/lollipop-render.webp',
  'chew-toffee': 'assets/images/categories/chew-toffee-render.webp',
  'bubble-gum':  'assets/images/categories/bubble-gum-render2.webp',
  'pharma':      'assets/images/categories/pharma-render.webp',
};

const CAT_VISUAL = {
  'hard-candy': {
    rate: '200 – 1,000 kg/hr',
    tagline: 'Deposited, Stamped & Drop-Rolled',
    bg: 'linear-gradient(135deg,#EF4444 0%,#B91C1C 100%)',
    icon: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="40" r="26" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.5)" stroke-width="2"/>
      <circle cx="40" cy="40" r="17" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.35)" stroke-width="1.5"/>
      <path d="M24 28 Q40 33 56 28" stroke="rgba(255,255,255,0.6)" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <path d="M21 38 Q40 44 59 38" stroke="rgba(255,255,255,0.6)" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <path d="M21 48 Q40 54 59 48" stroke="rgba(255,255,255,0.6)" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <circle cx="32" cy="30" r="5" fill="rgba(255,255,255,0.32)"/>
    </svg>`
  },
  'lollipop': {
    rate: '200 – 450 kg/hr',
    tagline: 'Stick, Flat & Novelty Shapes',
    bg: 'linear-gradient(135deg,#8B5CF6 0%,#6D28D9 100%)',
    icon: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <line x1="40" y1="72" x2="40" y2="52" stroke="rgba(255,255,255,0.7)" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="40" cy="35" r="22" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.5)" stroke-width="2"/>
      <path d="M40 15 Q56 22 56 35 Q56 48 40 52 Q24 48 24 35 Q24 22 40 15" stroke="rgba(255,255,255,0.42)" stroke-width="2" fill="none"/>
      <circle cx="33" cy="27" r="5" fill="rgba(255,255,255,0.38)"/>
    </svg>`
  },
  'chew-toffee': {
    rate: '400 – 800 kg/hr',
    tagline: 'Chew, Toffee & Caramel Lines',
    bg: 'linear-gradient(135deg,#D97706 0%,#92400E 100%)',
    icon: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="14" y="29" width="52" height="22" rx="9" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.5)" stroke-width="2"/>
      <ellipse cx="14" cy="40" rx="7" ry="11" fill="rgba(255,255,255,0.28)" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
      <ellipse cx="66" cy="40" rx="7" ry="11" fill="rgba(255,255,255,0.28)" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
      <line x1="40" y1="29" x2="40" y2="51" stroke="rgba(255,255,255,0.38)" stroke-width="1.5"/>
      <rect x="22" y="33" width="14" height="8" rx="3" fill="rgba(255,255,255,0.22)"/>
    </svg>`
  },
  'bubble-gum': {
    rate: '250 – 600 kg/hr',
    tagline: 'Ball, Bazooka & Centre-Filled Gum',
    bg: 'linear-gradient(135deg,#EC4899 0%,#BE185D 100%)',
    icon: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="44" r="16" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.5)" stroke-width="2"/>
      <circle cx="18" cy="44" r="10" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.38)" stroke-width="1.5"/>
      <circle cx="62" cy="44" r="10" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.38)" stroke-width="1.5"/>
      <circle cx="29" cy="21" r="9" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.35)" stroke-width="1.5"/>
      <circle cx="51" cy="21" r="9" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.35)" stroke-width="1.5"/>
      <circle cx="34" cy="37" r="4" fill="rgba(255,255,255,0.42)"/>
    </svg>`
  },
  'pharma': {
    rate: '450 kg/hr',
    tagline: 'Pharmaceutical Production Lines',
    bg: 'linear-gradient(135deg,#14B8A6 0%,#0F766E 100%)',
    icon: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="31" width="64" height="18" rx="9" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.5)" stroke-width="2"/>
      <line x1="40" y1="31" x2="40" y2="49" stroke="rgba(255,255,255,0.5)" stroke-width="1.5"/>
      <rect x="10" y="55" width="22" height="8" rx="4" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
      <rect x="48" y="55" width="22" height="8" rx="4" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
      <line x1="36" y1="17" x2="36" y2="27" stroke="rgba(255,255,255,0.65)" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="31" y1="22" x2="41" y2="22" stroke="rgba(255,255,255,0.65)" stroke-width="2.5" stroke-linecap="round"/>
      <ellipse cx="26" cy="40" rx="10" ry="5" fill="rgba(255,255,255,0.18)"/>
    </svg>`
  }
};

function buildHomeCategoryCard(cat, i = 0) {
  const lineCount = cat.lines.length;
  const machineCount = cat.lines.reduce((sum, l) => sum + l.machines.length, 0);
  const vis = CAT_VISUAL[cat.id] || { rate: 'Custom', tagline: '' };
  const imgUrl = CAT_IMAGES[cat.id] || '';
  return `
    <article class="home-cat-card" style="--c:${cat.color};--i:${i}">
      <div class="hcc-media">
        ${imgUrl ? `<img class="hcc-img" src="${imgUrl}" alt="${cat.label}" width="1000" height="563" loading="lazy" onerror="this.style.display='none'"/>` : ''}
        <span class="hcc-shine" aria-hidden="true"></span>
        ${vis.rate ? `<span class="hcc-cap">${vis.rate}</span>` : ''}
      </div>
      <div class="hcc-body">
        <span class="hcc-eyebrow">${vis.tagline || ''}</span>
        <h3 class="hcc-title">${cat.label}</h3>
        <div class="hcc-meta">
          <div class="hcc-stat"><span class="hcc-n" data-count="${lineCount}">${lineCount}</span><span class="hcc-l">Lines</span></div>
          <div class="hcc-stat"><span class="hcc-n" data-count="${machineCount}" data-suffix="+">${machineCount}+</span><span class="hcc-l">Machines</span></div>
        </div>
        <a class="hcc-link" href="catalog.html?category=${cat.id}">
          Explore Equipment
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7"/></svg>
        </a>
      </div>
    </article>`;
}

// home hero animation: first lines come in like a rope through the rope sizer,
// "Custom Parts." fills up like a mould. Plays once.
function initHeroMotion() {
  const hero = document.getElementById('hero');
  if (!hero || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const h1 = hero.querySelector('h1');
  if (!h1) return;

  // put each line of the heading in its own span
  let line = 0;
  [...h1.childNodes].forEach(n => {
    if (n.nodeType === 3 && n.textContent.trim()) {
      const span = document.createElement('span');
      span.className = 'hl-rope';
      span.style.setProperty('--k', line++);
      span.textContent = n.textContent.trim();
      n.replaceWith(span);
    } else if (n.nodeType === 1 && n.classList.contains('hero-gradient-text')) {
      n.classList.add('hl-mould');
      n.style.setProperty('--k', line++);
    }
  });

  const after = 0.2 + line * 0.28 + 0.9;
  const seq = [
    [hero.querySelector('span.inline-flex'), 0],
    [hero.querySelector('.hero-lead'), after - 0.6],
    [hero.querySelector('.hero-typing-badge'), after - 0.45],
    [hero.querySelector('.flex.flex-wrap.gap-4'), after - 0.3],
  ];
  seq.forEach(([el, d]) => { if (el) { el.classList.add('hero-in'); el.style.setProperty('--d', Math.max(0, d) + 's'); } });
  hero.classList.add('hero-motion');

}

// hero buttons (no movement, just a shine on the text and a glow)
function initHeroButtons() {
  const hero = document.getElementById('hero');
  if (!hero) return;
  [
    [hero.querySelector('a[href="catalog.html"]'), 'hero-cta--browse'],
    [hero.querySelector('a[href="custom-quote.html"]'), 'hero-cta--custom'],
  ].forEach(([el, mod]) => {
    if (!el) return;
    el.classList.add('hero-cta', mod);
    const label = document.createElement('span');
    label.className = 'hero-cta-label';
    // span around the text so the shine is only on the text
    [...el.childNodes].forEach(n => {
      if (n.nodeType === 3 && n.textContent.trim()) {
        const w = document.createElement('span');
        w.className = 'hero-cta-text';
        w.textContent = n.textContent.trim();
        label.append(w);
      } else if (n.nodeType === 1) label.append(n);
    });
    // add an arrow to Custom Parts too
    if (mod === 'hero-cta--custom' && !label.querySelector('.cta-go')) {
      label.insertAdjacentHTML('beforeend', '<svg class="cta-go w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7"/></svg>');
    }
    el.textContent = '';
    el.append(label);
    // ripple on click
    el.addEventListener('pointerdown', ev => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const r = el.getBoundingClientRect();
      const dot = document.createElement('span');
      dot.className = 'cta-ripple';
      dot.style.left = (ev.clientX - r.left) + 'px';
      dot.style.top = (ev.clientY - r.top) + 'px';
      el.append(dot);
      dot.addEventListener('animationend', () => dot.remove());
    });
  });
}

// home category cards: fade in and count up when they come into view,
// tilt on mouse hover (desktop only)
function initHomeCardMotion(grid) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cards = [...grid.querySelectorAll('.home-cat-card')];

  const countUp = el => {
    const to = +el.dataset.count, suffix = el.dataset.suffix || '';
    const t0 = performance.now(), dur = 1100;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(to * e) + (p === 1 ? suffix : '');
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = '0';
    requestAnimationFrame(step);
  };

  if ('IntersectionObserver' in window) {
    grid.classList.add('is-armed');
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      const card = e.target;
      card.classList.add('is-in');
      io.unobserve(card);
      setTimeout(() => card.querySelectorAll('[data-count]').forEach(countUp),
                 200 + (+card.style.getPropertyValue('--i') || 0) * 110);
      // remove the delay after they appear so hover is quick
      setTimeout(() => card.classList.add('is-settled'), 1400);
    }), { threshold: 0.25 });
    cards.forEach(c => io.observe(c));
  }

  addPointerTilt(cards);
}

// tilt card toward the mouse (not on touch screens)
function addPointerTilt(cards) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  cards.forEach(card => {
    let raf = 0;
    card.addEventListener('pointermove', ev => {
      const r = card.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width - 0.5, y = (ev.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        card.style.setProperty('--rx', (-y * 6).toFixed(2) + 'deg');
        card.style.setProperty('--ry', (x * 7).toFixed(2) + 'deg');
        card.style.setProperty('--px', (-x * 14).toFixed(1) + 'px');
        card.style.setProperty('--py', (-y * 10).toFixed(1) + 'px');
      });
    });
    card.addEventListener('pointerleave', () => {
      cancelAnimationFrame(raf);
      ['--rx', '--ry', '--px', '--py'].forEach(p => card.style.removeProperty(p));
    });
  });
}

function initCandyCanvas() {
  const canvas = document.getElementById('candy-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H;

  function resize() {
    const p = canvas.parentElement;
    W = canvas.width = p ? p.offsetWidth : window.innerWidth;
    H = canvas.height = p ? p.offsetHeight : window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  const COLORS = ['#FF6B9D','#FFB347','#6EE7A0','#7DD3FC','#FCA5A5','#FDE68A','#A5F3FC','#DDD6FE','#FBCFE8','#FED7AA'];

  function makeParticle(randomY) {
    const types = ['circle','lollipop','wrapped','pill'];
    return {
      x: Math.random() * (W || 1200),
      y: randomY ? Math.random() * (H || 800) : -60 - Math.random() * 200,
      size: 7 + Math.random() * 11,
      vy: 0.5 + Math.random() * 1.3,
      vx: (Math.random() - 0.5) * 0.5,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.022,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      type: types[Math.floor(Math.random() * types.length)],
      alpha: 0.65 + Math.random() * 0.28
    };
  }

  const particles = Array.from({ length: 65 }, () => makeParticle(true));

  function drawRR(cx, cy, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(cx - w/2 + r, cy - h/2);
    ctx.lineTo(cx + w/2 - r, cy - h/2);
    ctx.quadraticCurveTo(cx + w/2, cy - h/2, cx + w/2, cy - h/2 + r);
    ctx.lineTo(cx + w/2, cy + h/2 - r);
    ctx.quadraticCurveTo(cx + w/2, cy + h/2, cx + w/2 - r, cy + h/2);
    ctx.lineTo(cx - w/2 + r, cy + h/2);
    ctx.quadraticCurveTo(cx - w/2, cy + h/2, cx - w/2, cy + h/2 - r);
    ctx.lineTo(cx - w/2, cy - h/2 + r);
    ctx.quadraticCurveTo(cx - w/2, cy - h/2, cx - w/2 + r, cy - h/2);
    ctx.closePath();
  }

  function drawParticle(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.alpha;
    ctx.shadowColor = 'rgba(0,0,0,0.18)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = 'rgba(80,80,120,0.1)';
    ctx.lineWidth = 1.2;
    const s = p.size;

    if (p.type === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      ctx.globalAlpha = p.alpha * 0.65;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(-s * 0.28, -s * 0.28, s * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (p.type === 'lollipop') {
      ctx.shadowBlur = 3;
      ctx.strokeStyle = 'rgba(160,160,180,0.55)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(0, s * 0.8); ctx.lineTo(0, s * 2.8); ctx.stroke();
      ctx.fillStyle = p.color; ctx.strokeStyle = 'rgba(80,80,120,0.1)'; ctx.lineWidth = 1.2;
      ctx.shadowBlur = 7; ctx.shadowOffsetX = 2; ctx.shadowOffsetY = 3;
      ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      ctx.globalAlpha = p.alpha * 0.6;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(-s * 0.28, -s * 0.28, s * 0.28, 0, Math.PI * 2); ctx.fill();
    } else if (p.type === 'wrapped') {
      const w = s * 2.2, h = s * 0.9, r = Math.min(h / 2, 5);
      drawRR(0, 0, w, h, r); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.ellipse(-w/2, 0, s * 0.2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w/2, 0, s * 0.2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      const w = s * 2, h = s * 0.85, r = h / 2;
      ctx.beginPath();
      ctx.arc(-w/2 + r, 0, r, Math.PI / 2, 3 * Math.PI / 2);
      ctx.lineTo(w/2 - r, -h/2);
      ctx.arc(w/2 - r, 0, r, -Math.PI / 2, Math.PI / 2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, -h/2); ctx.lineTo(0, h/2); ctx.stroke();
    }
    ctx.restore();
  }

  function animate() {
    ctx.clearRect(0, 0, W, H);
    for (const p of particles) {
      p.y += p.vy; p.x += p.vx; p.rot += p.vr;
      if (p.y > H + 60) { p.y = -60; p.x = Math.random() * W; }
      if (p.x < -60) p.x = W + 60;
      if (p.x > W + 60) p.x = -60;
      drawParticle(p);
    }
    requestAnimationFrame(animate);
  }
  animate();
}

function countUp(el, target, duration) {
  const start = performance.now();
  const frame = now => {
    const p = Math.min((now - start) / duration, 1);
    el.textContent = Math.round((p * (2 - p)) * target).toLocaleString();
    if (p < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// catalog
function initCatalogPage(catalog) {
  const params = new URLSearchParams(window.location.search);
  const preCategory = params.get('category');
  const preType = params.get('type');
  let selectedCategory = null, selectedLine = null;

  const step1Panel = document.getElementById('step1-panel');
  const step2Panel = document.getElementById('step2-panel');
  const step3Panel = document.getElementById('step3-panel');
  const stepIndicator = document.getElementById('step-indicator');

  const catGrid = document.getElementById('cat-select-grid');
  if (catGrid) {
    catGrid.innerHTML = getCategories(catalog).map((cat, i) => `
      <button class="cat-photo-btn" data-cat-id="${cat.id}" style="--i:${i}">
        <div class="cat-photo-btn-inner">
          <img src="${CAT_IMAGES[cat.id] || ''}" alt="" aria-hidden="true" loading="lazy" onerror="this.style.opacity='0'"/>
          <span class="cat-photo-btn-shine" aria-hidden="true"></span>
          <div class="cat-photo-btn-overlay" style="background:linear-gradient(to top, ${cat.color}cc 0%, ${cat.color}59 46%, ${cat.color}00 80%), linear-gradient(to top, rgba(8,15,30,0.82) 0%, rgba(8,15,30,0.22) 42%, transparent 72%)"></div>
          <div class="cat-photo-btn-label">
            <h4>${cat.label}</h4>
            <p>${cat.lines.length} production line${cat.lines.length !== 1 ? 's' : ''}</p>
            <span class="cat-photo-btn-go">View lines &rarr;</span>
          </div>
          <div class="cat-photo-btn-check">✓</div>
        </div>
      </button>`).join('');
    // fade in one by one, tilt on hover
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      catGrid.classList.add('is-armed');
      requestAnimationFrame(() => requestAnimationFrame(() => catGrid.classList.add('is-in')));
      setTimeout(() => catGrid.classList.add('is-settled'), 1500);
    }
    addPointerTilt([...catGrid.querySelectorAll('.cat-photo-btn')]);
    catGrid.querySelectorAll('.cat-photo-btn').forEach(btn => {
      btn.addEventListener('click', () => go({ category: btn.dataset.catId }));
    });
  }

  function buildStep2(cat) {
    const gal = document.getElementById('step2-gallery');
    if (gal) { gal._stopGallery?.(); buildCategoryGallery(gal, cat); }
    setAttr('step2-enquire', 'href', `enquiry.html?category=${encodeURIComponent(cat.id)}`);
    setEl('step2-enquire-cat', cat.label.toLowerCase().replace(/\s*production$/, '') + ' line');
    const lineGrid = document.getElementById('line-select-grid');
    if (!lineGrid) return;
    const vis = CAT_VISUAL[cat.id];
    const bg = vis?.bg || `linear-gradient(135deg,${cat.color},${cat.color}cc)`;
    lineGrid.innerHTML = cat.lines.map(l => `
      <button class="rate-btn line-card-rich" data-line-id="${l.id}">
        <div class="line-card-accent" style="background:${bg}">
          <svg class="w-7 h-7 opacity-70" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round">
            <circle cx="12" cy="12" r="9" opacity="0.5"/>
            <path d="M12 7v5l3.5 2"/>
          </svg>
          <span class="text-white/80 text-xs font-bold tracking-wide">${l.productionRate || 'Custom'}</span>
        </div>
        <div class="line-card-body">
          <div class="font-mono text-xs text-blue-600 font-bold mb-0.5">${l.lineNumber || ''}</div>
          <div class="font-bold text-slate-800 text-sm leading-snug mb-1">${l.name}</div>
          <div class="flex items-center gap-1 text-xs text-slate-500">
            <svg class="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
            ${l.machines?.length || 0} machines in line
          </div>
        </div>
      </button>`).join('');
    lineGrid.querySelectorAll('.rate-btn').forEach(btn => {
      btn.addEventListener('click', () => go({ category: cat.id, line: btn.dataset.lineId }));
    });
    const backBtn2 = document.getElementById('step2-back');
    if (backBtn2) backBtn2.onclick = () => goUp({});
    const lbl = document.getElementById('step2-cat-label');
    if (lbl) lbl.textContent = cat.label;
    // use the category colour
    const eyebrow = document.getElementById('step2-eyebrow');
    if (eyebrow) eyebrow.style.color = cat.color;
    const rule = document.getElementById('step2-rule');
    if (rule) rule.style.background = `linear-gradient(90deg, ${cat.color}, ${cat.color}55)`;
  }

  function buildStep3(line, cat) {
    const lineInfoEl = document.getElementById('step3-line-info');
    if (lineInfoEl) {
      lineInfoEl.innerHTML = `
        <div class="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <span class="text-xs font-mono text-blue-600 bg-blue-50 px-2 py-0.5 rounded font-bold">${line.lineNumber}</span>
            <h3 class="text-xl font-bold text-slate-800 mt-1">${line.name}</h3>
            <p class="text-slate-500 text-sm mt-1">${line.description}</p>
          </div>
          <a href="line.html?id=${line.id}" class="shrink-0 bg-primary text-white text-sm font-semibold px-5 py-2.5 rounded-xl hover:bg-accent transition-colors inline-flex items-center gap-2">
            View Complete Line
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
          </a>
        </div>`;
    }
    const machineGrid = document.getElementById('step3-machine-grid');
    if (machineGrid) machineGrid.innerHTML = line.machines.sort((a, b) => a.orderInLine - b.orderInLine).map(m => buildMachineCard(m, cat)).join('');
    const backBtn3 = document.getElementById('step3-back');
    if (backBtn3) backBtn3.onclick = () => goUp({ category: cat.id });
  }

  function showStep(n) {
    step1Panel?.classList.toggle('hidden', n !== 1);
    step2Panel?.classList.toggle('hidden', n !== 2);
    step3Panel?.classList.toggle('hidden', n !== 3);
    if (stepIndicator) {
      stepIndicator.querySelectorAll('.step-indicator-item').forEach((el, i) => {
        el.classList.remove('active', 'done');
        if (i + 1 === n) el.classList.add('active');
        else if (i + 1 < n) el.classList.add('done');
      });
    }
  }

  // each step has its own url (catalog.html, ?category=, ?category=&line=)
  // so the browser back button goes to the previous step and keeps the scroll
  const urlFor = st => {
    const p = new URLSearchParams();
    if (st.category) p.set('category', st.category);
    if (st.line) p.set('line', st.line);
    return 'catalog.html' + (p.toString() ? '?' + p : '');
  };
  const stateFromUrl = () => {
    const p = new URLSearchParams(location.search);
    return { category: p.get('category') || '', line: p.get('line') || '' };
  };
  function render(st, scrollY) {
    const cat = st.category ? getCategoryById(catalog, st.category) : null;
    catGrid?.querySelectorAll('.cat-photo-btn').forEach(b => b.classList.toggle('selected', !!cat && b.dataset.catId === cat.id));
    if (!cat) { selectedCategory = selectedLine = null; showStep(1); }
    else {
      selectedCategory = cat;
      buildStep2(cat);
      const line = st.line ? cat.lines.find(l => l.id === st.line) : null;
      if (line) {
        selectedLine = getLineById(catalog, line.id);
        document.querySelectorAll('#line-select-grid .rate-btn').forEach(b => b.classList.toggle('selected', b.dataset.lineId === line.id));
        buildStep3(selectedLine, cat);
        showStep(3);
      } else { selectedLine = null; showStep(2); }
    }
    if (scrollY != null) window.scrollTo({ top: scrollY, left: 0, behavior: 'instant' });
  }
  // go to a step (adds a history entry)
  function go(st) {
    history.replaceState({ ...(history.state || {}), sgCatalog: true, y: Math.round(scrollY) }, '', location.href);
    history.pushState({ sgCatalog: true, parent: location.pathname.split('/').pop() + location.search, y: 0 }, '', urlFor(st));
    render(st, 0);
  }
  // in-page back links
  function goUp(parent) {
    const target = urlFor(parent);
    if (history.state?.sgCatalog && history.state.parent === target) { history.back(); return; }
    history.replaceState({ sgCatalog: true, y: 0 }, '', target);
    render(parent, 0);
  }
  window.addEventListener('popstate', e => {
    if (PAGE !== 'catalog') return;
    render(stateFromUrl(), e.state?.y ?? 0);
  });

  if (preType !== 'machine') {
    const start = stateFromUrl();
    if (start.category || start.line) render(start, null);
  }

  if (preType === 'machine') {
    const panel = document.getElementById('machines-panel');
    if (panel) {
      panel.classList.remove('hidden');
      step1Panel?.classList.add('hidden');
      const machines = preCategory ? getMachinesByCategory(catalog, preCategory) : getAllMachines(catalog);
      panel.innerHTML = `<h2 class="text-lg font-bold text-slate-700 mb-5">All Machines</h2><div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">${machines.map(m => buildMachineCard(m, getCategoryById(catalog, m.categoryId))).join('')}</div>`;
    }
  }
}

function buildMachineCard(machine, cat) {
  const img = getCardImage(machine.image, cat?.color, machine.machineNumber, 'machine');
  const inCart = !!getCartItem(machine.id);
  return `<article class="product-card border border-slate-200 rounded-2xl overflow-hidden bg-white">
    <a href="product.html?id=${machine.id}">
      <div class="h-56 overflow-hidden bg-white flex items-center justify-center p-3"><img src="${img}" alt="${machine.name}" class="w-full h-full object-contain" loading="lazy"/></div>
    </a>
    <div class="p-5">
      <div class="flex items-center gap-2 mb-2 flex-wrap">
        <span class="font-mono text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded font-bold">${machine.machineNumber}</span>
        ${machine.model ? `<span class="font-mono text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-bold">${machine.model}</span>` : ''}
        ${inCart ? '<span class="text-xs text-green-600 font-semibold">✓ In Quote</span>' : ''}
      </div>
      <h3 class="font-bold text-slate-800 text-sm mb-3 leading-snug">${machine.name}</h3>
      <div class="flex gap-2">
        <a href="product.html?id=${machine.id}" class="text-xs font-semibold text-blue-700 border border-blue-600 px-3 py-1.5 rounded-lg hover:bg-blue-700 hover:text-white transition-colors">View Details</a>
        <button onclick="quickAddToCart('${machine.id}','${machine.machineNumber}','${machine.name.replace(/'/g,"\\'")}',this)"
          class="text-xs font-semibold bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg hover:bg-primary hover:text-white transition-colors">Add to Quote</button>
      </div>
    </div>
  </article>`;
}

window.quickAddToCart = function(id, partNumber, name, btn) {
  addToCart({ id, partNumber, name, quantity: 1, selectedVoltage: 'To be confirmed', selectedFinish: 'Standard' });
  showToast(`${name} added to quote.`);
  if (btn) { btn.textContent = '✓ Added'; }
  goToQuote();
};

// line page
// line flow: 3 stages, machines kept in booklet order
const FLOW_ICONS = {
  batching: 'M4 7h16M4 12h16M4 17h10',
  cooking: 'M12 3v3m0 12v3M5.6 5.6l2.1 2.1m8.6 8.6l2.1 2.1M3 12h3m12 0h3M5.6 18.4l2.1-2.1m8.6-8.6l2.1-2.1',
  packing: 'M4 7l8-4 8 4v10l-8 4-8-4V7zm8-4v18M4 7l8 4 8-4',
};
// stage title and text (bubble gum is mixed, not cooked)
const FLOW_TEXT = {
  candy: {
    batching: ['Batching &amp; Mixing', 'Glucose is stored and sugar is dissolved into syrup, with steam supplied to the tanks and cooker.'],
    cooking: ['Cooking &amp; Forming', 'The syrup is cooked under vacuum, cooled, kneaded, rolled into a rope, centre-filled, sized and formed.'],
    packing: ['Wrapping &amp; Packing', 'Formed pieces are cooled and hardened, then wrapped and packed ready for despatch.'],
  },
  lollipop: {
    batching: ['Batching &amp; Mixing', 'Glucose is stored and sugar is dissolved into syrup, with steam supplied to the tanks and cooker.'],
    cooking: ['Cooking &amp; Forming', 'The syrup is cooked, cooled, kneaded, rolled into a rope, sized and formed into lollipops on sticks.'],
    packing: ['Wrapping &amp; Packing', 'Lollipops are cooled and hardened, then wrapped and packed ready for despatch.'],
  },
  toffee: {
    batching: ['Batching &amp; Mixing', 'Glucose is stored and steam is supplied to the toffee cooker.'],
    cooking: ['Cooking &amp; Forming', 'The toffee is cooked in batches, cooled, pulled, rolled into a rope, centre-filled, sized and formed.'],
    packing: ['Wrapping &amp; Packing', 'Formed toffee is cooled to set, then wrapped and packed ready for despatch.'],
  },
  gum: {
    batching: ['Batching &amp; Mixing', 'Sugar is ground, the gum base is softened, and both are mixed into a smooth mass and moved to the extruder.'],
    cooking: ['Extrusion &amp; Forming', 'The gum is extruded into a rope, centre-filled, sized, cooled and formed into shape.'],
    packing: ['Wrapping &amp; Packing', 'Formed gum is cooled, conditioned or coated, then wrapped and packed ready for despatch.'],
  },
};
const FLOW_ORDER = ['batching', 'cooking', 'packing'];

function flowFamily(catId) {
  return { 'bubble-gum': 'gum', 'chew-toffee': 'toffee', lollipop: 'lollipop' }[catId] || 'candy';
}

// which stage a machine goes in, by name
const FORMER = /uniplast|forming|former|plant/i;
function flowStageOf(m, family, machines) {
  const n = m.name;
  // cooling conveyor before a forming machine cools the rope (ball gum line)
  if (/cooling conveyor/i.test(n) &&
      machines.some(x => x.orderInLine > m.orderInLine && FORMER.test(x.name))) return 'cooking';
  if (/wrap|pillow|cut *&|twist|pack|ac unit|air condition|cooling tunnel|close body|open body|cooling conveyor|vibrat|coating pan|running ball/i.test(n)) return 'packing';
  // gum lines
  if (family === 'gum' && /grinder|heating cabinet|mixer|rest table|trolly|trolley/i.test(n)) return 'batching';
  // candy / lollipop lines
  if (/glucose|steam|dissolv|storage tank|grinder|heating cabinet/i.test(n)) return 'batching';
  return 'cooking';
}

function buildLineFlow(mount, line, cat) {
  if (!mount) return;
  const machines = (line.machines || []).slice()
    .sort((a, b) => (a.orderInLine || 0) - (b.orderInLine || 0));
  if (!machines.length) { mount.innerHTML = ''; return; }

  const c = cat?.color || '#334155';
  const family = flowFamily(cat?.id || line.categoryId);
  // keep booklet order: a machine can't go back to an earlier stage.
  // dies, stands and molds stay with forming.
  let reached = 0;
  const stageIdx = new Map(machines.map(m => {
    const raw = FLOW_ORDER.indexOf(flowStageOf(m, family, machines));
    if (/\bdies?\b|stand|mold|plunger/i.test(m.name)) return [m, raw];
    reached = Math.max(reached, raw);
    return [m, reached];
  }));
  const groups = FLOW_ORDER.map((key, i) => ({
    key, icon: FLOW_ICONS[key],
    title: FLOW_TEXT[family][key][0], blurb: FLOW_TEXT[family][key][1],
    items: machines.filter(m => stageIdx.get(m) === i),
  })).filter(g => g.items.length);

  const chip = m => `
    <a class="flow-chip" href="product.html?id=${m.id}" title="${m.name}">
      <span class="flow-chip__img"><img src="${getCardImage(m.image, c, m.machineNumber, 'machine')}"
        alt="${m.name}" loading="lazy"/></span>
      <span class="flow-chip__name">${m.name}</span>
    </a>`;

  const stage = (g, i) => `
    <section class="flow-stage">
      <header class="flow-stage__head">
        <span class="flow-stage__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
               stroke-linecap="round" stroke-linejoin="round"><path d="${g.icon}"/></svg>
        </span>
        <span>
          <b>Stage ${i + 1}</b>
          <h4>${g.title}</h4>
        </span>
        <span class="flow-stage__count">${g.items.length}</span>
      </header>
      <p class="flow-stage__blurb">${g.blurb}</p>
      <div class="flow-chips">${g.items.map(chip).join('')}</div>
    </section>`;

  const arrow = `<div class="flow-arrow" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
           stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>
    </div>`;

  mount.innerHTML = `
    <div class="flow" style="--flow-c:${c};--flow-soft:${c}14;--flow-line:${c}2E;">
      <div class="flow__intro">
        <h3>How this line works</h3>
        <p>${machines.length} machines, working end to end in three stages.
           Tap any machine to open its specification.</p>
      </div>
      <div class="flow__track">
        ${groups.map((g, i) => stage(g, i)).join(arrow)}
      </div>
    </div>`;
}

// machine strip in the line header: one background image repeated, moves left and loops
function startLineBelt(track, sources) {
  if (!track) return;
  const belt = track.querySelector('.lh__belt');
  const srcs = sources.filter(Boolean);
  const tryNext = () => {
    const src = srcs.shift();
    if (!src) { track.style.display = 'none'; return; }
    const probe = new Image();
    probe.onload = () => {
      const size = () => {
        const h = track.clientHeight || 1;
        const tile = Math.max(1, Math.round(h * probe.naturalWidth / probe.naturalHeight));
        belt.style.setProperty('--tile', tile + 'px');
        belt.style.setProperty('--dur', (tile / 16).toFixed(1) + 's');  // about 16px per second
      };
      belt.style.backgroundImage = `url("${src}")`;
      size();
      window.addEventListener('resize', size, { passive: true });
    };
    probe.onerror = tryNext;
    probe.src = src;
  };
  tryNext();
}

function initLinePage(catalog) {
  const params = new URLSearchParams(window.location.search);
  const line = getLineById(catalog, params.get('id'));
  const notFound = document.getElementById('line-not-found');
  const wrapper = document.getElementById('line-wrapper');
  if (!line) { notFound?.classList.remove('hidden'); wrapper?.classList.add('hidden'); return; }
  notFound?.classList.add('hidden'); wrapper?.classList.remove('hidden');
  const cat = getCategoryById(catalog, line.categoryId);
  document.title = `${line.name} — Starmer Global`;
  {
    const ms = (line.machines || []).slice().sort((a, b) => a.orderInLine - b.orderInLine);
    const desc = line.description ||
      `${line.name} by Starmer Global: ${ms.length} machines from ${ms[0]?.name || 'cooking'} to ${ms[ms.length - 1]?.name || 'wrapping'}.`;
    setPageSEO({
      title: `${line.name}${/\d/.test(line.productionRate || '') && !/kg/i.test(line.name) ? ` (${line.productionRate})` : ''} | ${cat?.label || 'Confectionery'} | Starmer Global`,
      description: desc,
      path: `/line.html?id=${encodeURIComponent(line.id)}`,
      image: `/assets/images/lines/${line.id}.jpg`,
      crumbs: [['Home', '/'], [cat?.label || 'Equipment', `/catalog.html?category=${line.categoryId}`], [line.name]],
      product: {
        name: line.name, description: desc, sku: line.lineNumber || line.id,
        category: cat?.label,
        additionalProperty: [
          line.productionRate && { '@type': 'PropertyValue', name: 'Production rate', value: line.productionRate },
          { '@type': 'PropertyValue', name: 'Machines in line', value: String(ms.length) },
        ].filter(Boolean),
      },
    });
  }
  setEl('bc-category', cat?.label || '');
  setEl('bc-line', line.name);
  setAttr('bc-cat-link', 'href', `catalog.html?category=${line.categoryId}`);
  setEl('line-number', line.lineNumber);
  setEl('line-name', line.name);
  setEl('line-rate', line.productionRate ? `Production Rate: ${line.productionRate}` : '');
  setEl('line-description', line.description);
  buildLineFlow(document.getElementById('line-flow'), line, cat);

  // hero banner
  const bannerEl = document.getElementById('line-banner');
  if (bannerEl) {
    const vis = CAT_VISUAL[line.categoryId];
    const bgGrad = vis?.bg || `linear-gradient(135deg,${cat?.color || '#1A3A5C'},#0D2035)`;
    // line image made by scripts/build_line_headers.py, category photo if missing
    const lineImg = `assets/images/lines/${line.id}.jpg`;
    const catImg = CAT_IMAGES[line.categoryId] || '';
    const mCount = line.machines?.length || 0;
    // header animation (css .lh-*), off for reduced motion
    bannerEl.innerHTML = `
      <div class="lh" style="background:${bgGrad};">
        <div class="lh__track" aria-hidden="true">
          <div class="lh__belt"></div>
        </div>
        <div class="lh__shade" aria-hidden="true"></div>
        <div class="lh__sweep" aria-hidden="true"></div>
        <div class="max-w-7xl mx-auto px-6 lh__body">
          <div class="lh-in lh__code" style="--d:.05s">${line.lineNumber || ''} &nbsp;&middot;&nbsp; ${cat?.label || ''}</div>
          <h1 class="lh-in lh__title" style="--d:.18s">${line.name}</h1>
          ${line.description ? `<p class="lh-in lh__desc" style="--d:.34s">${line.description}</p>` : ''}
          <div class="lh-in lh__pills" style="--d:.5s">
            ${line.productionRate ? `<span style="display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,0.12);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.2);color:rgba(255,255,255,0.9);font-size:0.75rem;font-weight:600;padding:0.35rem 0.8rem;border-radius:99px;"><svg style="width:14px;height:14px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>${line.productionRate}</span>` : ''}
            <span style="display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,0.12);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.2);color:rgba(255,255,255,0.9);font-size:0.75rem;font-weight:600;padding:0.35rem 0.8rem;border-radius:99px;">⚙ ${mCount} Machines</span>
            <span style="display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,0.12);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.2);color:rgba(255,255,255,0.9);font-size:0.75rem;font-weight:600;padding:0.35rem 0.8rem;border-radius:99px;">✓ Certified · QMS · Safety</span>
          </div>
        </div>
      </div>`;
    startLineBelt(bannerEl.querySelector('.lh__track'), [lineImg, catImg]);
  }

  // overview + specs
  const overviewEl = document.getElementById('line-overview');
  if (overviewEl) {
    overviewEl.classList.remove('hidden');
    const mCount = line.machines?.length || 0;
    const estMin = Math.round(mCount * 3.5);
    const estMax = Math.round(mCount * 5.5);
    const overviewText =
      `Built to a documented quality management system (QMS) with safety-compliant design, the ${line.name} is engineered for reliable, continuous production at ${line.productionRate || 'your specified rate'}. Its ${mCount} machines work in sequence as a fully integrated line, from raw-material handling through to finished, wrapped product.`;
    const specs = [
      { label: 'Production Rate', value: line.productionRate || 'Custom' },
      { label: 'Machines in Line', value: `${mCount} machines` },
      { label: 'Est. Floor Space', value: `${estMin} – ${estMax} m²` },
      { label: 'Power Supply', value: '380V / 3Ph / 50Hz' },
      { label: 'Certifications', value: 'Certified · QMS · Safety Compliant' },
    ];
    overviewEl.innerHTML = `
      <div class="grid lg:grid-cols-3 gap-8">
        <div class="lg:col-span-2">
          <h2 class="text-lg font-bold text-primary mb-3">About This Line</h2>
          <p class="text-slate-600 leading-relaxed text-sm">${overviewText}</p>
        </div>
        <div>
          <h2 class="text-lg font-bold text-primary mb-3">Key Specifications</h2>
          <div class="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
            ${specs.map(s => `<div class="line-spec-row"><span class="line-spec-label">${s.label}</span><span class="line-spec-value">${s.value}</span></div>`).join('')}
          </div>
        </div>
      </div>`;
  }

  const lineCartId = `line:${line.id}`;
  const addLineBtn = document.getElementById('add-line-btn');
  if (addLineBtn && getCartItem(lineCartId)) addLineBtn.textContent = '✓ Complete Line Added';
  addLineBtn?.addEventListener('click', () => {
    const mCount = line.machines?.length || getMachinesByLine(catalog, line.id).length;
    addToCart({
      id: lineCartId,
      partNumber: line.lineNumber,
      name: line.name,
      quantity: 1,
      selectedVoltage: '—',
      selectedFinish: 'Standard',
      isLine: true,
      lineId: line.id,
      machineCount: mCount,
    });
    showToast('Complete Line added to quote.');
    addLineBtn.textContent = '✓ Complete Line Added';
    goToQuote();
  });
  renderPipeline(catalog, line, cat);
}

function renderPipeline(catalog, line, cat) {
  const track = document.getElementById('pipeline-track');
  if (!track) return;
  const machines = getMachinesByLine(catalog, line.id);
  track.innerHTML = machines.map((m, i) => {
    const img = getCardImage(m.image, cat?.color, m.machineNumber, 'machine');
    const inCart = !!getCartItem(m.id);
    const arrow = i < machines.length - 1 ? `<div class="pipeline-arrow"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg></div>` : '';
    return `<div class="pipeline-machine-card${inCart ? ' in-cart' : ''}" style="--i:${Math.min(i, 8)}">
      <div class="pipeline-machine-img"><img src="${img}" alt="${m.name}" loading="lazy"/></div>
      <div class="pipeline-machine-body">
        <div class="pipeline-order">Step ${m.orderInLine}</div>
        <div class="pipeline-machine-num">${m.machineNumber}${m.model ? ` · ${m.model}` : ''}</div>
        <div class="pipeline-machine-name">${m.name}</div>
        <div class="pipeline-machine-actions">
          <a href="product.html?id=${m.id}" class="text-xs font-semibold text-blue-600 border border-blue-500 px-2 py-1 rounded-md hover:bg-blue-600 hover:text-white transition-colors">Details</a>
          <button onclick="quickAddToCart('${m.id}','${m.machineNumber}','${m.name.replace(/'/g,"\\'")}',this)"
            class="text-xs font-semibold ${inCart?'bg-green-100 text-green-700':'bg-slate-100 text-slate-700'} px-2 py-1 rounded-md hover:bg-primary hover:text-white transition-colors">
            ${inCart ? '✓ Added' : '+ Quote'}
          </button>
        </div>
      </div>
    </div>${arrow}`;
  }).join('');
  startPipelineMotion(track);
}

// machine cards fade in one by one when the section comes into view
function startPipelineMotion(track) {
  const scroller = track.closest('.pipeline-scroll');
  if (!scroller || track.classList.contains('is-armed')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;

  track.classList.add('is-armed');
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    track.classList.add('is-in');
    io.disconnect();
    // remove the delay after they appear
    setTimeout(() => track.classList.add('is-settled'), 1600);
  }, { threshold: 0.2 });
  io.observe(scroller);
}

// seo for line and product pages (other pages get it from scripts/build_seo.py)
const SEO_SITE = 'https://www.starmerglobal.com';
function setPageSEO({ title, description, path, image, crumbs, product }) {
  const abs = p => (/^https?:/.test(p) ? p : SEO_SITE + (p.startsWith('/') ? '' : '/') + p);
  const meta = (attr, key, value) => {
    if (!value) return;
    let el = document.head.querySelector(`meta[${attr}="${key}"]`);
    if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.append(el); }
    el.setAttribute('content', value);
  };
  const desc = String(description || '').replace(/\s+/g, ' ').trim();
  const short = desc.length > 158 ? desc.slice(0, 155).replace(/\s+\S*$/, '') + '…' : desc;
  const url = abs(path);
  const img = image ? abs(encodeURI(image)) : abs('/assets/images/og-image.jpg');
  if (title) document.title = title;
  meta('name', 'description', short);
  meta('property', 'og:title', title);
  meta('property', 'og:description', short);
  meta('property', 'og:url', url);
  meta('property', 'og:image', img);
  meta('property', 'og:type', product ? 'product' : 'website');
  meta('name', 'twitter:title', title);
  meta('name', 'twitter:description', short);
  meta('name', 'twitter:image', img);
  let canon = document.head.querySelector('link[rel="canonical"]');
  if (!canon) { canon = document.createElement('link'); canon.rel = 'canonical'; document.head.append(canon); }
  canon.href = url;

  const graph = [];
  if (product) graph.push({
    '@type': 'Product', ...product, url, image: img,
    brand: { '@type': 'Brand', name: 'Starmer Global' },
    manufacturer: { '@type': 'Organization', name: 'Starmer Global', url: SEO_SITE + '/' },
  });
  if (crumbs?.length) graph.push({
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, href], i) => ({
      '@type': 'ListItem', position: i + 1, name, ...(href ? { item: abs(href) } : { item: url }),
    })),
  });
  if (!graph.length) return;
  let ld = document.getElementById('page-jsonld');
  if (!ld) { ld = document.createElement('script'); ld.type = 'application/ld+json'; ld.id = 'page-jsonld'; document.head.append(ld); }
  ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
}

// product / machine page
function initProductPage(catalog) {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const machine = getMachineById(catalog, id);
  const diePart = !machine ? getDieOrPartById(catalog, id) : null;
  const item = machine || diePart;
  const notFound = document.getElementById('product-not-found');
  const wrapper = document.getElementById('product-detail-wrapper');
  if (!item) { notFound?.classList.remove('hidden'); wrapper?.classList.add('hidden'); return; }
  notFound?.classList.add('hidden'); wrapper?.classList.remove('hidden');
  const cat = getCategoryById(catalog, item.categoryId);
  document.title = `${item.name} — Starmer Global`;
  {
    const parentLine = machine ? getLineById(catalog, machine.lineId) : null;
    const specs = Object.entries(item.specs || {}).filter(([k]) => k !== 'modelNumber');
    const desc = (item.description || item.function ||
      `${item.name} by Starmer Global with full technical specifications.`).slice(0, 300);
    setPageSEO({
      title: `${item.name}${item.model ? ` ${item.model}` : ''}${parentLine ? ` | ${parentLine.name}` : ''} | Starmer Global`,
      description: desc,
      path: `/product.html?id=${encodeURIComponent(item.id)}`,
      image: item.image && !/coming-soon/.test(item.image) ? '/' + item.image : null,
      crumbs: [['Home', '/'], [cat?.label || 'Equipment', `/catalog.html?category=${item.categoryId}`],
               ...(parentLine ? [[parentLine.name, `/line.html?id=${parentLine.id}`]] : []), [item.name]],
      product: {
        name: item.name, description: desc,
        sku: item.machineNumber || item.partNumber || item.id,
        mpn: item.model || undefined,
        category: cat?.label,
        additionalProperty: specs.slice(0, 12).map(([k, v]) =>
          ({ '@type': 'PropertyValue', name: formatSpecKey(k), value: String(v) })),
      },
    });
  }

  // hero banner
  const heroBanner = document.getElementById('product-hero-banner');
  if (heroBanner) {
    const vis = CAT_VISUAL[item.categoryId];
    const bgGrad = vis?.bg || `linear-gradient(135deg,#1A3A5C 0%,#2E7CC6 100%)`;
    const bgImg = CAT_IMAGES[item.categoryId] || '';
    heroBanner.classList.remove('hidden');
    heroBanner.innerHTML = `
      <div style="background:${bgGrad};padding:5.5rem 0 2rem;position:relative;overflow:hidden;">
        ${bgImg ? `<img src="${bgImg}" alt="" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.12;" loading="lazy" onerror="this.style.display='none'"/>` : ''}
        <div style="position:absolute;inset:0;background:linear-gradient(to right,rgba(0,0,0,0.3) 0%,transparent 70%);"></div>
        <div class="max-w-7xl mx-auto px-6" style="position:relative;">
          <div style="color:rgba(255,255,255,0.5);font-size:0.68rem;font-family:monospace;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;margin-bottom:0.5rem;">${machine ? machine.machineNumber : (diePart?.partNumber || '')} &nbsp;&middot;&nbsp; ${cat?.label || ''}</div>
          <h1 style="color:#fff;font-size:clamp(1.6rem,3.5vw,2.2rem);font-weight:800;margin:0 0 0.4rem;line-height:1.2;">${item.name}</h1>
          <p style="color:rgba(255,255,255,0.65);font-size:0.85rem;margin:0;">${machine ? machine.function : (diePart ? `Type: ${diePart.type}` : '')}</p>
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:1rem;">
            <span style="background:rgba(255,255,255,0.12);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.2);color:rgba(255,255,255,0.9);font-size:0.7rem;font-weight:600;padding:0.3rem 0.75rem;border-radius:99px;">✓ Certified</span>
            <span style="background:rgba(255,255,255,0.12);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.2);color:rgba(255,255,255,0.9);font-size:0.7rem;font-weight:600;padding:0.3rem 0.75rem;border-radius:99px;">✓ Safety Compliant</span>
            <span style="background:rgba(255,255,255,0.12);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,0.2);color:rgba(255,255,255,0.9);font-size:0.7rem;font-weight:600;padding:0.3rem 0.75rem;border-radius:99px;">QMS</span>
          </div>
        </div>
      </div>`;
  }

  setEl('bc-category', cat?.label || '');
  setAttr('bc-cat-link', 'href', `catalog.html?category=${item.categoryId}`);
  if (machine) {
    const line = getLineById(catalog, machine.lineId);
    setEl('bc-line', line?.name || '');
    setAttr('bc-line-link', 'href', `line.html?id=${machine.lineId}`);
  }
  setEl('breadcrumb-name', item.name);
  const imgContainer = document.getElementById('product-image-container');
  if (imgContainer) {
    const t = machine ? 'machine' : 'die-part';
    const src = getImageSrc(item.image, cat?.color, machine?.machineNumber || diePart?.partNumber, t);
    imgContainer.innerHTML = `<img src="${src}" alt="${item.name}" class="w-full h-full object-contain rounded-2xl"/>`;
  }
  const pNum = machine ? machine.machineNumber : diePart?.partNumber;
  const modelNum = (machine ? machine.model : diePart?.model) || '';
  setEl('detail-part-number', pNum);
  setEl('chip-part-num', pNum);
  setEl('detail-model', modelNum);
  setEl('chip-model', modelNum);
  // hide model badges if there is no model number
  if (!modelNum) ['detail-model', 'chip-model'].forEach(id => {
    const el = document.getElementById(id); if (el) el.style.display = 'none';
  });
  setEl('detail-name', item.name);
  setEl('detail-function', machine ? machine.function : (diePart ? `Type: ${diePart.type}` : ''));
  setEl('detail-description', item.description);
  if (diePart) {
    const badge = document.getElementById('detail-type-badge');
    if (badge) { badge.textContent = diePart.type === 'die' ? 'Die' : 'Spare Part'; badge.className = `part-type-badge type-${diePart.type}`; badge.classList.remove('hidden'); }
  }
  const specsTbl = document.getElementById('specs-table');
  if (specsTbl && item.specs) {
    specsTbl.innerHTML = Object.entries(item.specs).map(([k, v]) => `<tr><th scope="row">${formatSpecKey(k)}</th><td>${v}</td></tr>`).join('');
  }
  const addBtn = document.getElementById('add-to-quote-btn');
  if (addBtn) {
    if (getCartItem(item.id)) addBtn.textContent = '✓ Update Quote';
    addBtn.addEventListener('click', () => {
      addToCart({ id: item.id, partNumber: machine?.machineNumber || diePart?.partNumber, name: item.name, quantity: 1, selectedVoltage: 'To be confirmed', selectedFinish: 'Standard' });
      showToast('Added to quote request.');
      addBtn.textContent = '✓ Update Quote';
      goToQuote();
    });
  }
  const dpsSection = document.getElementById('dies-parts-section');
  if (machine && dpsSection) {
    const dps = getDiesAndPartsByMachine(catalog, machine.id);
    if (dps.length) {
      dpsSection.classList.remove('hidden');
      const grid = document.getElementById('dies-parts-grid');
      if (grid) grid.innerHTML = dps.map(dp => buildDiePartCard(dp, cat)).join('');
    }
  }

  if (machine) buildCompareUI(catalog, machine);
}

// compare machines: same type of machine in the same category, from other lines.
// rules go from most specific to least (all cookers together, tanks separate)
const COMPARE_TYPE_RULES = [
  [/chain die forming|forming plant/, 'Chain Die Forming Plant'],
  [/chain die/, 'Chain Die'],
  [/rotary.*die|forming die/, 'Rotary Forming Die'],
  [/cooker/, 'Cooker'],
  [/steam generator/, 'Steam Generator'],
  [/steam header/, 'Steam Header'],
  [/glucose tank/, 'Glucose Tank'],
  [/storage tank/, 'Storage Tank'],
  [/dissolving tank/, 'Dissolving Tank'],
  [/vacuum pump/, 'Vacuum Pump'],
  [/cooling table/, 'Cooling Table'],
  [/kneading/, 'Kneading Machine'],
  [/(center|centre).*liquid|liquid.*(pump|filling)/, 'Center Filling Liquid Pump'],
  [/(center|centre).*powder|powder.*(pump|filling)/, 'Center Filling Powder Pump'],
  [/batch roller/, 'Batch Roller'],
  [/rope sizer/, 'Rope Sizer'],
  [/uniplast/, 'Uniplast Forming Machine'],
  [/die stand/, 'Die Stand'],
  [/cooling tunnel/, 'Cooling Tunnel'],
  [/cooling conveyor/, 'Cooling Conveyor'],
  [/bubble gum mixer/, 'Bubble Gum Mixer'],
  [/bubble gum extruder/, 'Bubble Gum Extruder'],
  [/ac unit/, 'AC Unit'],
  [/vibrator/, 'Vibrator'],
  [/wrapping/, 'Wrapping Machine'],
];

function machineTypeKey(name) {
  const s = (name || '').toLowerCase()
    .replace(/\(.*?\)/g, ' ')            // remove (4 Stages), (5 Ton) etc
    .replace(/\bsew[-\s]?\d+\b/g, ' ')   // remove SEW codes
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  for (const [re, key] of COMPARE_TYPE_RULES) if (re.test(s)) return key;
  return s;
}

function buildCompareUI(catalog, machine) {
  const mount = document.getElementById('compare-mount');
  const view = document.getElementById('compare-view');
  const mainGrid = document.getElementById('product-main-grid');
  const diesSection = document.getElementById('dies-parts-section');
  if (!mount || !view) return;
  const category = getCategoryById(catalog, machine.categoryId);
  if (!category) { mount.innerHTML = ''; view.innerHTML = ''; return; }

  const myType = machineTypeKey(machine.name);
  const candidates = [];
  category.lines.forEach(l => l.machines.forEach(m => {
    if (m.id !== machine.id && machineTypeKey(m.name) === myType) {
      candidates.push({ ...m, lineName: l.name });
    }
  }));
  if (!candidates.length) { mount.innerHTML = ''; view.innerHTML = ''; return; }

  let currentIdx = 0;
  let diesWasVisible = false;

  mount.innerHTML = `
    <button id="compare-toggle" type="button"
      class="inline-flex items-center gap-2 text-sm font-semibold text-primary border border-primary/30 bg-primary/5 px-4 py-2.5 rounded-xl hover:bg-primary hover:text-white transition-colors">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4M16 17H4m0 0l4 4m-4-4l4-4"/></svg>
      Compare with similar machines (${candidates.length})
    </button>`;

  document.getElementById('compare-toggle').addEventListener('click', openCompare);

  function openCompare() {
    diesWasVisible = diesSection && !diesSection.classList.contains('hidden');
    mainGrid?.classList.add('hidden');
    diesSection?.classList.add('hidden');
    view.classList.remove('hidden');
    renderCompareBody();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeCompare() {
    view.classList.add('hidden');
    view.innerHTML = '';
    mainGrid?.classList.remove('hidden');
    if (diesWasVisible) diesSection?.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function imageCell(m) {
    const img = getCardImage(m.image, category.color, m.machineNumber, 'machine');
    return `<div class="rounded-xl overflow-hidden bg-white aspect-[4/3] ring-1 ring-slate-200"><img src="${img}" alt="${m.name}" class="w-full h-full object-contain" loading="lazy"/></div>`;
  }

  function nameCell(m, isCurrent) {
    return `
      <div class="font-mono text-[11px] font-bold ${isCurrent ? 'text-blue-600' : 'text-slate-500'}">${m.machineNumber || ''}${m.model ? ' · ' + m.model : ''}</div>
      <div class="font-bold text-primary leading-tight text-sm mt-0.5">${m.name}${isCurrent ? ' <span class="text-[10px] font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded align-middle whitespace-nowrap">This machine</span>' : ''}</div>
      <div class="text-[11px] text-slate-500">${m.lineName || ''}</div>`;
  }

  function quoteBtn(m) {
    const inCart = !!getCartItem(m.id);
    const safeName = (m.name || '').replace(/'/g, "\\'");
    return `<button onclick="quickAddToCart('${m.id}','${m.machineNumber}','${safeName}',this)"
      class="w-full text-sm font-semibold ${inCart ? 'bg-green-100 text-green-700' : 'bg-primary text-white'} px-4 py-2.5 rounded-xl hover:bg-accent hover:text-white transition-colors flex items-center justify-center gap-2">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
      ${inCart ? '✓ Added to Quote' : 'Add to Quote'}
    </button>`;
  }

  function renderCompareBody() {
    const cand = candidates[currentIdx] || candidates[0];
    const aSpecs = machine.specs || {}, bSpecs = cand.specs || {};
    const keys = [...new Set([...Object.keys(aSpecs), ...Object.keys(bSpecs)])];
    const dl = 'border-l border-slate-200';
    const specRows = keys.map(k => {
      const a = aSpecs[k] != null && aSpecs[k] !== '' ? aSpecs[k] : '—';
      const b = bSpecs[k] != null && bSpecs[k] !== '' ? bSpecs[k] : '—';
      const bg = String(a) !== String(b) ? `style="background:${category.color}1f"` : '';
      return `
        <div class="px-4 py-2.5 border-t border-slate-100 text-sm font-semibold text-slate-600 align-top" ${bg}>${formatSpecKey(k)}</div>
        <div class="px-4 py-2.5 border-t border-slate-100 text-sm text-slate-700 align-top" ${bg}>${a}</div>
        <div class="px-4 py-2.5 border-t border-slate-100 text-sm text-slate-700 align-top ${dl}" ${bg}>${b}</div>`;
    }).join('');
    view.innerHTML = `
      <div class="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm">
        <div class="flex items-center justify-between gap-3 mb-5 flex-wrap">
          <div>
            <h2 class="text-lg font-extrabold text-primary">Compare Machines</h2>
            <p class="text-xs text-slate-500">Same-type ${category.label} machines. Differing values are highlighted.</p>
          </div>
          <button id="compare-close" type="button"
            class="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 border border-slate-300 px-4 py-2 rounded-xl hover:bg-slate-50 transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"/></svg>
            Close comparison
          </button>
        </div>

        <div class="overflow-x-auto rounded-xl border border-slate-200">
          <div class="compare-grid">
            <!-- controls -->
            <div class="px-4 pt-4"></div>
            <div class="px-4 pt-4 flex items-end">
              <span class="text-[11px] font-bold text-blue-700 uppercase tracking-widest">This machine</span>
            </div>
            <div class="px-4 pt-4 pl-5 ${dl}">
              <label for="compare-select" class="block text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-1">Compare with</label>
              <select id="compare-select" class="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-primary/40">
                ${candidates.map((c, i) => `<option value="${i}" ${i === currentIdx ? 'selected' : ''}>${c.name} — ${c.lineName}</option>`).join('')}
              </select>
            </div>
            <!-- images -->
            <div class="p-4 flex flex-col items-center justify-center text-center">
              <span class="inline-flex items-center justify-center w-12 h-12 rounded-full bg-slate-100 text-slate-500 mb-2">
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4M16 17H4m0 0l4 4m-4-4l4-4"/></svg>
              </span>
              <span class="text-[11px] font-semibold text-slate-500 uppercase tracking-wide leading-tight">Side&nbsp;by&nbsp;side</span>
            </div>
            <div class="p-4 pr-5">${imageCell(machine)}</div>
            <div class="p-4 pl-5 ${dl}">${imageCell(cand)}</div>
            <!-- names -->
            <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-end"><span class="text-xs font-bold text-slate-500 uppercase tracking-wide">Specification</span></div>
            <div class="px-4 py-3 bg-blue-50/40 border-t border-slate-200">${nameCell(machine, true)}</div>
            <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 ${dl}">${nameCell(cand, false)}</div>
            <!-- specs -->
            ${specRows}
            <!-- add to quote -->
            <div class="p-4 border-t border-slate-200"></div>
            <div class="p-4 border-t border-slate-200">${quoteBtn(machine)}</div>
            <div class="p-4 border-t border-slate-200 ${dl}">${quoteBtn(cand)}</div>
          </div>
        </div>
      </div>`;

    document.getElementById('compare-close').addEventListener('click', closeCompare);
    document.getElementById('compare-select').addEventListener('change', (e) => {
      currentIdx = parseInt(e.target.value, 10) || 0;
      renderCompareBody();
    });
  }
}

function buildDiePartCard(dp, cat) {
  const img = getCardImage(dp.image, cat?.color, dp.partNumber, 'die-part');
  return `<article class="border border-slate-200 rounded-xl overflow-hidden bg-white hover:shadow-md transition-shadow">
    <div class="h-44 overflow-hidden bg-white flex items-center justify-center p-3"><img src="${img}" alt="${dp.name}" class="w-full h-full object-contain" loading="lazy"/></div>
    <div class="p-4">
      <div class="flex items-center gap-2 mb-2">
        <span class="font-mono text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded font-bold">${dp.partNumber}</span>
        ${dp.model ? `<span class="font-mono text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-bold">${dp.model}</span>` : ''}
        <span class="part-type-badge type-${dp.type}">${dp.type === 'die' ? 'Die' : 'Part'}</span>
      </div>
      <p class="text-sm font-semibold text-slate-700 mb-3 leading-snug">${dp.name}</p>
      <div class="flex gap-2">
        <a href="product.html?id=${dp.id}" class="text-xs font-semibold text-blue-700 border border-blue-600 px-3 py-1 rounded-lg hover:bg-blue-700 hover:text-white transition-colors">View</a>
        <button onclick="quickAddToCart('${dp.id}','${dp.partNumber}','${dp.name.replace(/'/g,"\\'")}',this)"
          class="text-xs font-semibold bg-slate-100 text-slate-700 px-3 py-1 rounded-lg hover:bg-primary hover:text-white transition-colors">+ Quote</button>
      </div>
    </div>
  </article>`;
}

// dies page
function initDiesPage(catalog) {
  const params = new URLSearchParams(window.location.search);
  let activeCat = params.get('category') || 'all';
  let activeType = 'all';
  let searchQ = '';

  const catFilter = document.getElementById('dies-cat-filter');
  if (catFilter) {
    catFilter.innerHTML = `<label class="flex items-center gap-2 cursor-pointer text-sm"><input type="radio" name="dp-cat" value="all" ${activeCat === 'all' ? 'checked' : ''} class="accent-blue-700"/><span class="text-slate-600">All Categories</span></label>` +
      getCategories(catalog).map(cat => `<label class="flex items-center gap-2 cursor-pointer text-sm"><input type="radio" name="dp-cat" value="${cat.id}" ${activeCat === cat.id ? 'checked' : ''} class="accent-blue-700"/><span class="text-slate-600">${cat.label}</span></label>`).join('');
    catFilter.querySelectorAll('input[name="dp-cat"]').forEach(inp => inp.addEventListener('change', () => { activeCat = inp.value; renderDies(); }));
  }

  const typeFilter = document.getElementById('dies-type-filter');
  if (typeFilter) {
    typeFilter.querySelectorAll('[data-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        typeFilter.querySelectorAll('[data-type]').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        activeType = btn.dataset.type;
        renderDies();
      });
    });
  }

  document.getElementById('dies-search')?.addEventListener('input', e => { searchQ = e.target.value.trim(); renderDies(); });

  function renderDies() {
    const grid = document.getElementById('dies-grid');
    const countEl = document.getElementById('dies-count');
    if (!grid) return;
    let items = activeCat === 'all' ? getAllDiesAndParts(catalog) : getDiesAndPartsByCategory(catalog, activeCat);
    if (activeType !== 'all') items = items.filter(d => d.type === activeType);
    if (searchQ) { const q = searchQ.toLowerCase(); items = items.filter(d => d.id.toLowerCase().includes(q) || d.partNumber.toLowerCase().includes(q) || d.name.toLowerCase().includes(q) || (d.machineName||'').toLowerCase().includes(q)); }
    if (countEl) countEl.textContent = `${items.length} item${items.length !== 1 ? 's' : ''}`;
    if (!items.length) { grid.innerHTML = `<div class="col-span-full text-center py-16 text-slate-500">No dies or parts found.</div>`; return; }
    grid.innerHTML = items.map(dp => {
      const cat = getCategoryById(catalog, dp.categoryId);
      const img = getCardImage(dp.image, cat?.color, dp.partNumber, 'die-part');
      return `<article class="product-card border border-slate-200 rounded-2xl overflow-hidden bg-white">
        <div class="h-52 overflow-hidden bg-white flex items-center justify-center p-3"><img src="${img}" alt="${dp.name}" class="w-full h-full object-contain" loading="lazy"/></div>
        <div class="p-5">
          <div class="flex items-center gap-2 mb-2 flex-wrap">
            <span class="font-mono text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded font-bold">${dp.partNumber}</span>
            ${dp.model ? `<span class="font-mono text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-bold">${dp.model}</span>` : ''}
            <span class="part-type-badge type-${dp.type}">${dp.type === 'die' ? 'Die' : 'Part'}</span>
          </div>
          <h3 class="font-bold text-slate-800 text-sm mb-3 leading-snug">${dp.name}</h3>
          <div class="flex gap-2">
            <a href="product.html?id=${dp.id}" class="text-xs font-semibold text-blue-700 border border-blue-600 px-3 py-1.5 rounded-lg hover:bg-blue-700 hover:text-white transition-colors">View Details</a>
            <button onclick="quickAddToCart('${dp.id}','${dp.partNumber}','${dp.name.replace(/'/g,"\\'")}',this)"
              class="text-xs font-semibold bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg hover:bg-primary hover:text-white transition-colors">+ Quote</button>
          </div>
        </div>
      </article>`;
    }).join('');
  }
  renderDies();
}

// search page
function initSearchPage(catalog) {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('q') || '';
  const searchInput = document.getElementById('page-search-input');
  if (searchInput) searchInput.value = q;
  if (q) runSearch(catalog, q);
  searchInput?.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = searchInput.value.trim(); if (v) { history.replaceState(null,'',`?q=${encodeURIComponent(v)}`); runSearch(catalog, v); } } });
  document.getElementById('page-search-btn')?.addEventListener('click', () => { const v = searchInput?.value.trim(); if (v) { history.replaceState(null,'',`?q=${encodeURIComponent(v)}`); runSearch(catalog, v); } });
}

function runSearch(catalog, q) {
  const results = searchCatalog(catalog, q, 50);
  const grid = document.getElementById('search-results-grid');
  const countEl = document.getElementById('search-count');
  const emptyEl = document.getElementById('search-empty');
  setEl('search-query-label', `"${q}"`);
  if (countEl) countEl.textContent = `${results.length} result${results.length !== 1 ? 's' : ''}`;
  if (!grid) return;
  if (!results.length) { grid.innerHTML = ''; emptyEl?.classList.remove('hidden'); return; }
  emptyEl?.classList.add('hidden');
  grid.innerHTML = results.map(r => {
    const cat = getCategoryById(catalog, r.item.categoryId);
    const href = r.type === 'line' ? `line.html?id=${r.item.id}` : `product.html?id=${r.item.id}`;
    const num = r.item.lineNumber || r.item.machineNumber || r.item.partNumber || r.item.id;
    const typeLabel = r.type === 'line' ? 'Production Line' : r.type === 'machine' ? 'Machine' : 'Die / Part';
    const img = getCardImage(r.item.image, cat?.color, num, r.type);
    return `<article class="product-card border border-slate-200 rounded-2xl overflow-hidden bg-white">
      <a href="${href}"><div class="h-40 overflow-hidden bg-white"><img src="${img}" alt="${r.item.name}" class="w-full h-full object-contain p-2" loading="lazy"/></div></a>
      <div class="p-5">
        <div class="flex items-center gap-2 mb-2 flex-wrap">
          <span class="font-mono text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded font-bold">${num}</span>
          <span class="result-type type-${r.type === 'die-part' ? 'die-part' : r.type}">${typeLabel}</span>
        </div>
        <h3 class="font-bold text-slate-800 text-sm mb-1 leading-snug">${r.item.name}</h3>
        <p class="text-xs text-slate-500 mb-3">${cat?.label || ''}</p>
        <a href="${href}" class="text-xs font-semibold text-blue-700 border border-blue-600 px-3 py-1.5 rounded-lg hover:bg-blue-700 hover:text-white transition-colors">View Details</a>
      </div>
    </article>`;
  }).join('');
}

// quote page
function initQuotePage(catalog) {
  // continue browsing: go back to the page we came from
  const back = quoteReturnUrl();
  document.querySelectorAll('[data-continue-browsing]').forEach(a => {
    a.setAttribute('href', back);
    a.addEventListener('click', e => {
      let ref = '';
      try { const r = new URL(document.referrer); if (r.origin === location.origin) ref = r.pathname.split('/').pop() + r.search + r.hash; } catch {}
      if (ref && ref === back && history.length > 1) { e.preventDefault(); history.back(); }
    });
  });
  renderQuoteTable();
  window.addEventListener('cart:updated', renderQuoteTable);
  const form = document.getElementById('rfq-form');
  form?.addEventListener('submit', e => {
    e.preventDefault();
    if (!validateRFQForm(form)) return;
    const cart = getCart();
    if (!cart.length) { showFormError('Your quote list is empty. Please add products first.'); return; }
    submitRFQ(form, cart);
  });
}

// enquiry page (talk to an expert). ?category=id selects the category
function initEnquiryPage(catalog) {
  const form = document.getElementById('enquiry-form');
  const grid = document.getElementById('enquiry-cats');
  if (!form || !grid) return;
  const pre = new URLSearchParams(location.search).get('category') || '';
  const opts = [
    ...catalog.categories.map(c => ({ id: c.id, label: c.label, img: CAT_IMAGES[c.id], rate: CAT_VISUAL[c.id]?.rate || '' })),
    { id: 'not-sure', label: 'Not sure yet', img: '', rate: 'General advice' },
  ];
  grid.innerHTML = opts.map(o => `
    <label class="enq-cat">
      <input type="radio" name="category" value="${o.id}" class="sr-only" ${o.id === pre ? 'checked' : ''}/>
      <span class="enq-cat__img">${o.img
        ? `<img src="${o.img}" alt="" loading="lazy"/>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path stroke-linecap="round" stroke-linejoin="round" d="M8.2 9a3.8 3.8 0 117.4 1.2c-.6 1.5-2.4 2-3.1 3.3-.2.4-.3.8-.3 1.5M12 18h.01"/></svg>`}</span>
      <span class="enq-cat__text"><b>${o.label}</b><small>${o.rate}</small></span>
    </label>`).join('');
  grid.addEventListener('change', () => grid.classList.remove('field-error'));

  form.addEventListener('submit', e => {
    e.preventDefault();
    let valid = true;
    const picked = form.querySelector('input[name="category"]:checked');
    if (!picked) { grid.classList.add('field-error'); valid = false; }
    ['contact', 'email', 'country', 'notes'].forEach(name => {
      const input = form[name], wrap = input?.closest('.form-field');
      const ok = !!input?.value.trim() && (name !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value));
      wrap?.classList.toggle('field-error', !ok);
      if (!ok) valid = false;
    });
    if (!valid) { showFormError('Please choose a category and fill in the required fields.'); return; }
    hideFormError();

    const catLabel = opts.find(o => o.id === picked.value)?.label || picked.value;
    const date = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
    const company = form.company.value.trim();
    const fields = {
      from_company: company || 'N/A',
      from_contact: form.contact.value.trim(),
      from_email:   form.email.value.trim(),
      from_phone:   form.phone.value.trim() || 'N/A',
      from_country: form.country.value.trim(),
      notes:        form.notes.value.trim(),
      item_list:    `CATEGORY ENQUIRY: ${catLabel}\nNeed: ${form.topic.value}\nTarget output: ${form.capacity.value}`,
      date,
    };
    const subject = `Enquiry — ${catLabel} — ${company || fields.from_contact} — ${date}`;
    const btn = form.querySelector('[type="submit"]');
    const label = btn?.innerHTML;
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
    postRFQ({ subject, fields }).then(() => {
      form.classList.add('hidden');
      document.getElementById('enquiry-success')?.classList.remove('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }).catch(() => {
      const body = [`ENQUIRY: ${catLabel}`, `Date: ${date}`, '', `Name: ${fields.from_contact}`, `Company: ${fields.from_company}`,
        `Email: ${fields.from_email}`, `Phone: ${fields.from_phone}`, `Country: ${fields.from_country}`, '',
        `Need: ${form.topic.value}`, `Target output: ${form.capacity.value}`, '', fields.notes].join('\n');
      location.href = `mailto:info@starmerglobal.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }).finally(() => { if (btn) { btn.disabled = false; btn.innerHTML = label; } });
  });
}

// send quote request to Forminit (it saves the files and emails us).
// endpoint is window.RFQ_ENDPOINT on each page
const RFQ_MAX_BYTES = 10 * 1024 * 1024;   // max 10 MB of attachments

// our field names -> Forminit names. phone is a normal text field because
// fi-sender-phone only accepts a strict format
const FORMINIT_KEYS = {
  from_email:   'fi-sender-email',
  from_contact: 'fi-sender-fullName',
  from_company: 'fi-text-company',
  from_phone:   'fi-text-phone',
  from_country: 'fi-text-country',
  notes:        'fi-text-message',
  item_list:    'fi-text-items',
  date:         'fi-text-date',
};

async function postRFQ({ subject, fields, files = [] }) {
  const endpoint = window.RFQ_ENDPOINT;
  if (!endpoint || endpoint === 'YOUR_FORMINIT_ENDPOINT') throw new Error('NO_ENDPOINT');
  const total = files.reduce((s, f) => s + (f.size || 0), 0);
  if (total > RFQ_MAX_BYTES) throw new Error('TOO_BIG');
  const fd = new FormData();
  if (subject) fd.append('fi-text-subject', subject);
  Object.entries(fields).forEach(([k, v]) => {
    fd.append(FORMINIT_KEYS[k] || `fi-text-${k}`, v == null ? '' : String(v));
  });
  files.forEach((f, i) => fd.append(`fi-file-attachment${i + 1}`, f, f.name));
  const res = await fetch(endpoint, { method: 'POST', body: fd, headers: { 'Accept': 'application/json' } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.error || 'SEND_FAILED');
  return json;
}
window.postRFQ = postRFQ;

function lineBadge(item) {
  return item.isLine
    ? ` <span class="ml-1 inline-block text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded align-middle whitespace-nowrap">Complete Line · ${item.machineCount} machines</span>`
    : '';
}

function qtyStepper(item) {
  return `
    <div class="flex items-center gap-1">
      <button class="qty-btn" data-action="dec" data-id="${item.id}" aria-label="Decrease quantity">−</button>
      <span class="w-6 text-center text-sm font-medium">${item.quantity}</span>
      <button class="qty-btn" data-action="inc" data-id="${item.id}" aria-label="Increase quantity">+</button>
    </div>`;
}

function bindCartActions(root) {
  root.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id, item = getCartItem(id), a = btn.dataset.action;
      if (a === 'inc') updateQuantity(id, (item?.quantity || 1) + 1);
      else if (a === 'dec') updateQuantity(id, (item?.quantity || 1) - 1);
      else if (a === 'remove') removeFromCart(id);
    });
  });
}

function renderQuoteTable() {
  const cart = getCart();
  const tbody = document.getElementById('cart-tbody');
  const cards = document.getElementById('cart-cards');
  const empty = document.getElementById('cart-empty');
  const wrapper = document.getElementById('cart-table-wrapper');
  if (!cart.length) { wrapper?.classList.add('hidden'); empty?.classList.remove('hidden'); return; }
  empty?.classList.add('hidden'); wrapper?.classList.remove('hidden');

  // on phones show cards instead of a table
  if (cards) {
    cards.innerHTML = cart.map(item => `
      <div class="p-4" data-item-id="${item.id}">
        <div class="flex items-start justify-between gap-3 mb-2">
          <span class="font-mono text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded font-bold">${item.partNumber}</span>
          <button data-action="remove" data-id="${item.id}" aria-label="Remove ${item.name}"
            class="text-slate-300 hover:text-red-500 transition-colors text-lg font-bold leading-none -mt-0.5">✕</button>
        </div>
        <p class="font-medium text-slate-700 text-sm mb-3">${item.name}${lineBadge(item)}</p>
        <div class="flex items-center justify-between gap-3">
          <span class="text-xs text-slate-500">Voltage: ${item.selectedVoltage || '—'}</span>
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold text-slate-500 uppercase tracking-wide">Qty</span>
            ${qtyStepper(item)}
          </div>
        </div>
      </div>`).join('');
    bindCartActions(cards);
  }

  if (!tbody) return;
  tbody.innerHTML = cart.map(item => `
    <tr data-item-id="${item.id}">
      <td class="py-4 pr-4"><span class="font-mono text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded font-bold whitespace-nowrap">${item.partNumber}</span></td>
      <td class="py-4 pr-4 font-medium text-slate-700 text-sm">${item.name}${lineBadge(item)}</td>
      <td class="py-4 pr-4 text-xs text-slate-500 whitespace-nowrap">${item.selectedVoltage || '—'}</td>
      <td class="py-4 pr-4">
        <div class="flex justify-center">${qtyStepper(item)}</div>
      </td>
      <td class="py-4 text-right"><button data-action="remove" data-id="${item.id}" aria-label="Remove ${item.name}" class="text-slate-300 hover:text-red-500 transition-colors text-lg font-bold leading-none">✕</button></td>
    </tr>`).join('');
  bindCartActions(tbody);
}

function submitRFQ(form, cart) {
  const btn = form.querySelector('[type="submit"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
  const date = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
  const itemLines = cart.map((item, i) => {
    const desc = item.isLine ? `${item.name} — COMPLETE LINE (${item.machineCount} machines)` : item.name;
    return `${i + 1}. ${item.partNumber} — ${desc} | Qty: ${item.quantity} | Voltage: ${item.selectedVoltage || 'TBC'}`;
  }).join('\n');
  const fields = {
    from_company: form.company.value.trim(),
    from_contact: form.contact.value.trim(),
    from_email:   form.email.value.trim(),
    from_phone:   form.phone.value.trim() || 'N/A',
    from_country: form.country.value.trim(),
    notes:        form.notes.value.trim() || 'None.',
    item_list:    itemLines,
    date
  };
  const input = document.getElementById('quote-attachments');
  const files = input && input.files ? Array.from(input.files) : [];
  const subject = `RFQ — Starmer Global — ${fields.from_company} — ${date}`;
  postRFQ({ subject, fields, files, replyto: fields.from_email }).then(() => {
    clearCart();
    document.getElementById('quote-success')?.classList.remove('hidden');
    document.getElementById('rfq-form')?.classList.add('hidden');
    document.getElementById('cart-table-wrapper')?.classList.add('hidden');
    document.getElementById('cart-empty')?.classList.add('hidden');
  }).catch(err => {
    if (err && err.message === 'TOO_BIG') {
      showFormError('Your attachments exceed 10 MB total. Please remove some files, or email them directly to info@starmerglobal.com.');
    } else {
      fallbackMailto(form, cart);
    }
  }).finally(() => { if (btn) { btn.disabled = false; btn.textContent = 'Submit Quote Request'; } });
}

function fallbackMailto(form, cart) {
  const date = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
  const subject = `RFQ — Starmer Global — ${form.company.value.trim()} — ${date}`;
  const body = ['REQUEST FOR QUOTATION','=====================',`Date: ${date}`,'','CONTACT','-------',`Company: ${form.company.value.trim()}`,`Contact: ${form.contact.value.trim()}`,`Email: ${form.email.value.trim()}`,`Phone: ${form.phone.value.trim()||'N/A'}`,`Country: ${form.country.value.trim()}`,'','ITEMS','-----', ...cart.map((item,i)=>`${i+1}. ${item.partNumber} — ${item.isLine ? `${item.name} — COMPLETE LINE (${item.machineCount} machines)` : item.name} | Qty: ${item.quantity}`),'','NOTES','-----', form.notes.value.trim()||'None.','','Sent via Starmer Global online catalog.'].join('\n');
  window.location.href = `mailto:info@starmerglobal.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function validateRFQForm(form) {
  let valid = true;
  ['company','contact','email','country'].forEach(name => {
    const input = form[name], wrap = input?.closest('.form-field');
    if (!input?.value.trim()) { wrap?.classList.add('field-error'); valid = false; } else wrap?.classList.remove('field-error');
  });
  const email = form.email;
  if (email?.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) { email.closest('.form-field')?.classList.add('field-error'); valid = false; }
  if (!valid) showFormError('Please fill in all required fields correctly.'); else hideFormError();
  return valid;
}

function showFormError(msg) { const el = document.getElementById('form-validation-msg'); if (el) { el.textContent = msg; el.classList.remove('hidden'); } }
function hideFormError() { document.getElementById('form-validation-msg')?.classList.add('hidden'); }

function setEl(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }
function setAttr(id, attr, val) { const el = document.getElementById(id); if (el) el.setAttribute(attr, val); }
function formatSpecKey(key) { return key.replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase()).replace(/_/g,' '); }
function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  (toast.querySelector('span') || toast).textContent = message;
  toast.classList.add('toast-visible');
  setTimeout(() => toast.classList.remove('toast-visible'), 2800);
}
