// Animación de números, tooltip y controles generales
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== ANIMACIÓN DE NÚMEROS ======================
// Al entrar cuentan desde 0; al guardar, van del valor anterior al nuevo.
// Color del destello: g = ingreso (verde), r = gasto (rojo), b = inversión/ahorro (celeste).
const lastVals = {};
let pendingFlash = null, flashTimer;
function flashNext(c) { pendingFlash = c; clearTimeout(flashTimer); flashTimer = setTimeout(() => { pendingFlash = null; }, 4000); }
function animateNumbers() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flash = pendingFlash;
  let flashed = false;
  document.querySelectorAll('[data-anim]').forEach(el => {
    const key = el.dataset.anim, to = Number(el.dataset.val) || 0;
    const first = !(key in lastVals), from = first ? 0 : lastVals[key];
    lastVals[key] = to;
    if (el.closest('.hidden')) return;
    if (reduce || from === to) { el.textContent = clp(to); return; }
    if (flash && !first) {
      el.classList.remove('fl-g', 'fl-r', 'fl-b'); void el.offsetWidth; el.classList.add('fl-' + flash); flashed = true;
      setTimeout(() => el.classList.remove('fl-' + flash), 1800);
    }
    cancelAnimationFrame(el._raf);
    const t0 = performance.now(), dur = first ? 1100 : 900;
    el.textContent = clp(from);
    const step = now => {
      const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
      el.textContent = clp(Math.round(from + (to - from) * e));
      if (t < 1) el._raf = requestAnimationFrame(step); else el.textContent = clp(to);
    };
    el._raf = requestAnimationFrame(step);
  });
  if (flashed) pendingFlash = null;
}

// ====================== tooltip ======================
const tip = $('tip');
let tipTouch = null;   // elemento cuyo tooltip se abrió con un toque (celular)
function showTip(t, cx, cy) {
  tip.innerHTML = t.dataset.tip;
  const r = tip.getBoundingClientRect();
  let x = cx + 14, y = cy + 14;
  if (x + r.width > innerWidth - 8) x = cx - r.width - 14;
  if (y + r.height > innerHeight - 8) y = cy - r.height - 14;
  tip.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px'; tip.style.top = Math.max(8, y) + 'px'; tip.style.opacity = 1;
}
const hideTip = () => { tip.style.opacity = 0; tipTouch = null; };
document.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;   // con el dedo, el tooltip se abre al tocar (abajo)
  const t = e.target.closest('[data-tip]');
  if (!t || document.body.classList.contains('private')) { tip.style.opacity = 0; return; }
  showTip(t, e.clientX, e.clientY);
});
// Celular: tocar un gráfico (barra, torta, punto) muestra su detalle; tocar de nuevo o en otro lado lo cierra
let tapStart = null;
document.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') tapStart = { x: e.clientX, y: e.clientY }; }, { passive: true });
document.addEventListener('pointerup', e => {
  if (e.pointerType === 'mouse' || !tapStart) return;
  const moved = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 10; tapStart = null;
  if (moved) return;
  const t = e.target.closest('[data-tip]');
  if (!t || t === tipTouch || document.body.classList.contains('private')) return hideTip();
  tipTouch = t; showTip(t, e.clientX, e.clientY - 30);
});
document.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') tip.style.opacity = 0; });
document.addEventListener('scroll', hideTip, { passive: true, capture: true });

// ====================== controles ======================
$('prevMonth').onclick = () => { monthIdx--; movLimit = 40; render(); };
$('nextMonth').onclick = () => { monthIdx++; movLimit = 40; render(); };
// "Sin hoja del mes · toca para crearla": crea la hoja en el Sheet (igual que el menú "Crear hoja del mes")
const crearHojaMes = async () => {
  if (!$('monthSub').classList.contains('crear')) return;
  const key = months[monthIdx], [y, mo] = key.split('-').map(Number);
  if (!confirm(`¿Crear la hoja de ${MESES[mo - 1]} ${y} en el Sheet? Toma los fijos configurados y los ingresos del mes anterior.`)) return;
  try { applyData(await apiPost({ action: 'crearMes', mes: key })); render(); toast('Hoja del mes creada ✓'); }
  catch (e) { toast('No se pudo crear: ' + (e.message || e)); }
};
$('monthSub').onclick = crearHojaMes;
$('monthSub').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); crearHojaMes(); } };

// Pestañas en el celular: degradado en el borde que tiene más pestañas escondidas
const tabsEl = document.querySelector('.tabs');
const tabsFade = () => {
  const w = tabsEl.parentElement, max = tabsEl.scrollWidth - tabsEl.clientWidth;
  w.classList.toggle('fade-l', tabsEl.scrollLeft > 4); w.classList.toggle('fade-r', tabsEl.scrollLeft < max - 4);
};
tabsEl.addEventListener('scroll', tabsFade, { passive: true });
window.addEventListener('resize', tabsFade);
tabsEl.addEventListener('click', e => { const t = e.target.closest('.tab'); if (t) t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); });
tabsFade();
$('btnRefresh').onclick = () => load();
$('search').oninput = e => { searchTxt = e.target.value; movLimit = 40; renderMovs(computeMonth(months[monthIdx])); };

const setPrivate = on => { document.body.classList.toggle('private', on); $('btnPrivacy').textContent = on ? '🙈' : '👁️'; store.set(LS.priv, on); };
setPrivate(store.get(LS.priv, false));
$('btnPrivacy').onclick = () => setPrivate(!document.body.classList.contains('private'));

const modal = $('modal');
const openModal = () => { $('cfgUrl').value = cfg.url || ''; $('cfgUsd').value = cfg.usd || 950;
  $('btnDemo').textContent = cfg.demo ? 'Salir del demo' : 'Ver demo';
  $('btnLogout').style.display = cfg.pass ? '' : 'none'; modal.classList.add('open'); };
$('btnSettings').onclick = openModal;
$('btnCancel').onclick = () => modal.classList.remove('open');
modal.onclick = e => { if (e.target === modal) modal.classList.remove('open'); };
$('btnSave').onclick = () => {
  const url = $('cfgUrl').value.trim(), changed = url !== cfg.url;
  cfg = { ...cfg, url, usd: Number($('cfgUsd').value) || 950 };
  if (changed) { cfg.pass = ''; store.set(LS.cache, null); data = null; }
  store.set(LS.cfg, cfg); dataVer++; modal.classList.remove('open'); changed ? load('reset') : render();
};
$('btnCheckMail').onclick = async () => {
  if (cfg.demo) return toast('En el modo demo no hay correos que revisar');
  modal.classList.remove('open');
  try {
    const r = await apiPost({ action: 'checkMail' });
    applyData(r); if (r.nuevos) flashNext('r'); render();
    toast(r.nuevos ? `📬 ${r.nuevos} movimiento${r.nuevos > 1 ? 's' : ''} nuevo${r.nuevos > 1 ? 's' : ''}` : '📬 Todo al día, no hay correos nuevos');
  } catch (e) { toast('No se pudo revisar: ' + (e.message || e)); }
};
$('btnLogout').onclick = () => {
  if (!confirm('¿Cerrar sesión? Se borran la contraseña y los datos guardados en este navegador. Tus datos en Google no se tocan.')) return;
  store.clear(); cfg = { ...CFG0(), url: cfg.url }; store.set(LS.cfg, { url: cfg.url, usd: cfg.usd });
  data = null; modal.classList.remove('open'); toast('Sesión cerrada'); showLogin();
};
$('btnDemo').onclick = () => {
  modal.classList.remove('open'); data = null;
  if (cfg.demo) { cfg.demo = false; store.set(LS.cfg, cfg); return load('reset'); }
  cfg.demo = true; store.set(LS.cfg, cfg); load('reset');
};

// ====================== scroll en celular: los bordes de las secciones con scroll mueven la página ======================
// En las secciones con alto fijo (Movimientos, etc.) solo el centro scrollea la caja; si el dedo parte cerca de
// un borde lateral, la caja se "suelta" durante ese gesto y se mueve la página completa.
(() => {
  const BORDE = 0.22; // fracción del ancho de cada lado que scrollea la página
  const fin = () => document.querySelectorAll('.card.edge-pass').forEach(c => c.classList.remove('edge-pass'));
  document.addEventListener('touchstart', e => {
    fin();
    if (e.touches.length !== 1 || document.body.classList.contains('arranging')) return;
    const card = e.target.closest && e.target.closest('.card.h-m, .card.h-l');
    if (!card || card.scrollHeight <= card.clientHeight) return;
    const r = card.getBoundingClientRect(), x = e.touches[0].clientX - r.left;
    const zona = Math.max(44, r.width * BORDE);
    if (x < zona || x > r.width - zona) card.classList.add('edge-pass');
  }, { passive: true });
  document.addEventListener('touchend', e => { if (!e.touches.length) fin(); }, { passive: true });
  document.addEventListener('touchcancel', fin, { passive: true });
})();
