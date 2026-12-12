// Ordenar/redimensionar secciones y tema claro/oscuro
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== ORDENAR Y REDIMENSIONAR SECCIONES ======================
// layout v2: { _v: 2, order: { viewMes: [ids] }, size: { id: { w: 2|3|4|6, h: ''|'m'|'l' } } }
const WIDTHS = [2, 3, 4, 6], WLABEL = { 2: '⅓', 3: '½', 4: '⅔', 6: 'completo' };
const HEIGHTS = ['', 'm', 'l'], HLABEL = { '': 'alto automático', m: 'alto mediano (con scroll)', l: 'alto grande (con scroll)' };
const DEFAULT_LAYOUT = {
  _v: 2,
  order: { viewMes: [0, 1, 2, 5, 11, 6, 3, 4, 7, 8, 9, 10, 12].map(i => 'viewMes:' + i) },
  size: { 'viewMes:5': { w: 6 }, 'viewMes:11': { w: 3, h: 'm' }, 'viewMes:6': { w: 3, h: 'm' } },
};
const layoutOf = () => {
  const L = (data && data.config && data.config.layout) || store.get('bankstats.layout', null);
  return L && L._v === 2 ? L : DEFAULT_LAYOUT;
};
function initSections() {
  document.querySelectorAll('#viewMes .grid, #viewHist .grid, #viewInv .grid, #viewPat .grid, #viewPre .grid, #viewMet .grid').forEach(grid => {
    const v = grid.closest('[id^=view]').id;
    [...grid.children].forEach((sec, i) => {
      if (!sec.dataset.sec) sec.dataset.sec = v + ':' + i;
      if (!sec.dataset.w0) sec.dataset.w0 = (sec.className.match(/span-(\d)/) || [0, 6])[1];
      if (!sec.querySelector(':scope > .mover')) sec.insertAdjacentHTML('afterbegin', `<div class="mover">
        <span class="mv-lbl"></span>
        <button class="mv-w" title="Cambiar ancho" aria-label="Cambiar ancho">↔</button><button class="mv-h" title="Cambiar alto" aria-label="Cambiar alto">↕</button>
        <button class="mv-up" aria-label="Subir">↑</button><button class="mv-dn" aria-label="Bajar">↓</button></div>`);
    });
  });
  initFolds();
  applyLayout();
}
// ====================== PLEGAR SECCIONES (pestaña Mes) ======================
// Tocar el título de una sección la pliega o despliega. Se recuerda en este dispositivo.
const FOLD_KEY = 'bankstats.plegadas';
function initFolds() {
  const plegadas = store.get(FOLD_KEY, []);
  document.querySelectorAll('#viewMes .grid > .card').forEach(sec => {
    const h = sec.querySelector(':scope > h2');
    if (!h) return;
    sec.classList.add('foldable');
    if (!h.querySelector('.fold')) h.insertAdjacentHTML('afterbegin', '<button class="fold" aria-label="Plegar o desplegar sección">▾</button>');
    setFold(sec, plegadas.includes(sec.dataset.sec), true);
  });
}
function setFold(sec, on, quiet) {
  sec.classList.toggle('folded', on);
  const b = sec.querySelector('.fold'); b.setAttribute('aria-expanded', String(!on));
  if (quiet) return;
  store.set(FOLD_KEY, [...document.querySelectorAll('#viewMes .card.folded')].map(x => x.dataset.sec));
}
document.addEventListener('click', e => {
  const h = e.target.closest('#viewMes .card.foldable > h2');
  if (!h || document.body.classList.contains('arranging')) return;
  if (!e.target.closest('.fold') && e.target.closest('button, input, label, a, select')) return;   // botones del título funcionan normal
  const sec = h.parentElement;
  setFold(sec, !sec.classList.contains('folded'));
  if (!sec.classList.contains('folded')) sec.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});
function setSize(sec, w, h) {
  sec.className = sec.className.replace(/\bspan-\d\b/g, '').replace(/\bh-[ml]\b/g, '').trim() + ` span-${w}` + (h ? ` h-${h}` : '');
  sec.dataset.w = w; sec.dataset.h = h || '';
  sec.querySelector('.mv-lbl').textContent = `${WLABEL[w]}${h ? ' · alto ' + h.toUpperCase() : ''}`;
}
function applyLayout() {
  const L = layoutOf();
  document.querySelectorAll('[id^=view] .grid').forEach(grid => {
    const v = grid.closest('[id^=view]').id, order = L.order && L.order[v];
    const secs = [...grid.children];
    const sorted = order ? [...order.map(id => secs.find(s2 => s2.dataset.sec === id)).filter(Boolean), ...secs.filter(s2 => !order.includes(s2.dataset.sec))]
                         : secs.slice().sort((a, b) => Number(a.dataset.sec.split(':')[1]) - Number(b.dataset.sec.split(':')[1]));
    sorted.forEach(s2 => { grid.appendChild(s2); const z = (L.size && L.size[s2.dataset.sec]) || {}; setSize(s2, z.w || Number(s2.dataset.w0), z.h || ''); });
    updateMovers(grid);
  });
}
function updateMovers(grid) { const kids = [...grid.children]; kids.forEach((s2, i) => { s2.querySelector('.mv-up').disabled = i === 0; s2.querySelector('.mv-dn').disabled = i === kids.length - 1; }); }
let layoutTimer;
function saveLayout() {
  const L = { _v: 2, order: {}, size: {} };
  document.querySelectorAll('[id^=view] .grid').forEach(grid => {
    L.order[grid.closest('[id^=view]').id] = [...grid.children].map(s2 => s2.dataset.sec);
    [...grid.children].forEach(s2 => { if (Number(s2.dataset.w) !== Number(s2.dataset.w0) || s2.dataset.h) L.size[s2.dataset.sec] = { w: Number(s2.dataset.w), h: s2.dataset.h || '' }; });
  });
  store.set('bankstats.layout', L);
  if (data) { data.config = data.config || {}; data.config.layout = L; _layoutApplied = L; }
  clearTimeout(layoutTimer);
  layoutTimer = setTimeout(() => { if (!cfg.demo && cfg.pass) apiPost({ action: 'config', clave: 'layout', valor: L }).then(r => { if (r && r.ok && data) { const c = (r.patch && r.patch.config) || r.config; if (c) { data.config = c; _layoutApplied = c.layout; } store.set(LS.cache, data); } }).catch(() => {}); }, 1200);
}
document.addEventListener('click', e => {
  const b = e.target.closest('.mv-up, .mv-dn, .mv-w, .mv-h'); if (!b) return;
  const sec = b.closest('.card'), grid = sec.parentElement;
  if (b.classList.contains('mv-up') && sec.previousElementSibling) grid.insertBefore(sec, sec.previousElementSibling);
  if (b.classList.contains('mv-dn') && sec.nextElementSibling) grid.insertBefore(sec.nextElementSibling, sec);
  if (b.classList.contains('mv-w')) { const w = WIDTHS[(WIDTHS.indexOf(Number(sec.dataset.w)) + 1) % WIDTHS.length]; setSize(sec, w, sec.dataset.h); toast('Ancho: ' + WLABEL[w]); }
  if (b.classList.contains('mv-h')) { const h = HEIGHTS[(HEIGHTS.indexOf(sec.dataset.h || '') + 1) % HEIGHTS.length]; setSize(sec, Number(sec.dataset.w), h); toast(HLABEL[h][0].toUpperCase() + HLABEL[h].slice(1)); }
  updateMovers(grid); saveLayout(); sec.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});
$('btnLayout').onclick = () => { $('modal').classList.remove('open'); document.body.classList.toggle('arranging'); if (document.body.classList.contains('arranging')) toast(narrow() ? 'Usa ↑ ↓ para mover y ↕ para el alto' : '↑ ↓ mueve · ↔ cambia el ancho · ↕ el alto'); };
$('arrDone').onclick = () => document.body.classList.remove('arranging');
$('arrReset').onclick = () => {
  store.set('bankstats.layout', DEFAULT_LAYOUT); if (data) { data.config = data.config || {}; data.config.layout = DEFAULT_LAYOUT; }
  applyLayout(); saveLayout(); toast('Orden original');
};

// ====================== TEMA CLARO / OSCURO ======================
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  $('btnTheme').textContent = t === 'light' ? '🌙' : '☀️';
  document.querySelector('meta[name=theme-color]').setAttribute('content', t === 'light' ? '#f3f3f6' : '#111113');
  try { localStorage.setItem('bankstats.theme', t); } catch (e) {}
}
setTheme((() => { try { return localStorage.getItem('bankstats.theme'); } catch (e) { return null; } })() ||
         (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
$('btnTheme').onclick = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
