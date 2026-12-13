// Estado, configuración, carga de datos, login y cálculo de cada mes
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== config & estado ======================
const LS = { cfg: 'bankstats.cfg', cache: 'bankstats.cache', priv: 'bankstats.private' };
const NO_GASTO = ['Inversión', 'Ignorar', 'Ingreso'];
const ESENCIALES = ['Comida'];   // categorías variables que cuentan como "fijos" en el reparto (no guilt-free)
const TIPOS_INGRESO = ['Trabajo / boleta', 'Turno extra', 'Transferencia recibida', 'Reembolso', 'Venta', 'Regalo recibido', 'Otro ingreso'];
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const MES_C = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
// Color sigue a la categoría (nunca al ranking). Lo que no está aquí → "Otros".
const CAT_COLOR = {
  'Comida': 'var(--s1)', 'Transporte': 'var(--s2)', 'Compra': 'var(--s3)', 'Cuentas': 'var(--s4)',
  'Casa': 'var(--s5)', 'Créditos y Seguros': 'var(--s6)', 'MTG': 'var(--s7)', 'Regalo': 'var(--s8)',
};
// Color fijo por categoría; las categorías nuevas o renombradas toman los colores que quedan libres
const colorOf = c => {
  if (CAT_COLOR[c]) return CAT_COLOR[c];
  try {
    const lista = catsUsuario(), libres = Object.keys(CAT_COLOR).filter(k => !lista.includes(k)).map(k => CAT_COLOR[k]);
    const sinColor = lista.filter(x => !CAT_COLOR[x]), i = sinColor.indexOf(c);
    if (i >= 0 && i < libres.length) return libres[i];
  } catch (e) {}
  return 'var(--s-other)';
};
const hasColor = c => c !== 'Otros' && colorOf(c) !== 'var(--s-other)';

// cfg y caché van a localStorage si "Recordar en este dispositivo"; si no, a sessionStorage (se borra al cerrar la pestaña)
const store = {
  get(k, d) { try { let v = localStorage.getItem(k); if (v == null) v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try {
    const keep = k === LS.priv || !cfg || cfg.remember !== false;
    const a = keep ? localStorage : sessionStorage, b = keep ? sessionStorage : localStorage;
    a.setItem(k, JSON.stringify(v)); b.removeItem(k);
  } catch (e) {} },
  clear() { try { [LS.cfg, LS.cache].forEach(k => { localStorage.removeItem(k); sessionStorage.removeItem(k); }); } catch (e) {} },
};
// ← Pega aquí la URL /exec de tu Apps Script. Así cada dispositivo solo te pide la contraseña.
const SCRIPT_URL = '';
const CFG0 = () => ({ url: SCRIPT_URL, pass: '', usd: 950, demo: false, remember: true });
let cfg = { ...CFG0(), ...store.get(LS.cfg, {}) };
if (!cfg.url) cfg.url = SCRIPT_URL;
delete cfg.token;
let data = null;
let dataVer = 0, _movCache = { d: null, v: -1, list: [] };
function parseNota(r) { try { return JSON.parse(r.nota || '{}'); } catch (e) { return {}; } }
function cuotaPlans() {
  return (data.cuotas || []).map(r => { const n = parseNota(r); return { ...r, n: Math.max(1, parseInt(n.n, 10) || 1), cat: n.cat || 'Compra', sub: n.sub || '', mov: n.mov || '' }; });
}
// Movimientos reales + cuotas repartidas mes a mes (la compra original enlazada deja de contar completa)
function getMovs() {
  if (_movCache.d === data && _movCache.v === dataVer) return _movCache.list;
  const plans = cuotaPlans();
  const linked = new Set(plans.map(p => p.mov).filter(Boolean));
  const list = (data.movimientos || []).filter(m => !linked.has(m.id));
  plans.forEach(p => {
    const k0 = keyOf(p.fecha), dd = Number(p.fecha.slice(8, 10)) || 1, cuota = Math.round(p.monto / p.n);
    for (let i = 0; i < p.n; i++) {
      const k = monthKeyAdd(k0, i), [y, mo] = k.split('-').map(Number), dim = new Date(y, mo, 0).getDate();
      list.push({ id: 'cuota:' + p.id + ':' + i, planId: p.id, fecha: `${k}-${String(Math.min(dd, dim)).padStart(2, '0')}T12:00`,
        desc: `${p.nombre} · cuota ${i + 1}/${p.n}`, monto: i === p.n - 1 ? p.monto - cuota * (p.n - 1) : cuota, moneda: 'CLP',
        cat: p.cat, sub: p.sub, fijo: '', tipo: 'Cuota', medio: 'Cuotas', fuente: 'Cuotas' });
    }
  });
  _movCache = { d: data, v: dataVer, list };
  return list;
}
let months = [];
let monthIdx = 0;
let filterCat = 'Todas';
let searchTxt = '';
let movLimit = 40;
let view = 'mes';
let hGran = 'mes', hRange = 12, hAgg = 'avg';
let hSel = ['tot:Gastos totales'];
let hSelTouched = false;

const $ = id => document.getElementById(id);
const clp = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString('es-CL');
const clpShort = n => {
  const a = Math.abs(n), sg = n < 0 ? '-' : '';
  if (a >= 1e6) return sg + '$' + (a / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + 'M';
  if (a >= 1e3) return sg + '$' + Math.round(a / 1e3) + 'k';
  return clp(n);
};
const pct = x => (isFinite(x) ? Math.round(x * 100) : 0) + '%';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const keyOf = d => d.slice(0, 7);
const narrow = () => window.innerWidth < 600;
// Fecha local (Chile) en formato yyyy-mm-dd. OJO: toISOString() usa UTC y después de las 21:00 daría el día siguiente.
const isoLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function monthKeyAdd(k, n) { const [y, m] = k.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function curKey() { const n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0'); }
const toCLP = m => m.moneda === 'USD' ? m.monto * (Number(cfg.usd) || 950) : m.monto;

// ====================== carga de datos ======================
// fetch con tiempo máximo: si Google no responde, se rinde con un mensaje claro (en vez de quedar "cargando" para siempre)
async function fetchJSON(url, body, ms = 30000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body), redirect: 'follow', signal: ctl.signal });
    const txt = await res.text();
    try { return JSON.parse(txt); }
    catch (e) { throw new Error('Google respondió algo inesperado. Intenta de nuevo en un momento.'); }
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Google no respondió a tiempo. Revisa tu internet e intenta de nuevo.');
    // TypeError = el navegador no pudo leer la respuesta. Con internet bueno, casi siempre es que la dirección
    // del script ya no existe (se borró o cambió la implementación) y Google responde una página sin permiso CORS.
    if (e instanceof TypeError) { const err = new Error(navigator.onLine === false ? 'Sin internet.' : 'No se pudo conectar con el script de Google.'); err.red = navigator.onLine !== false; throw err; }
    throw e;
  } finally { clearTimeout(t); }
}
const msgBloqueo = r => { const s2 = r.espera || 60; return `Demasiados intentos fallidos. Espera ${s2 >= 90 ? Math.ceil(s2 / 60) + ' minutos' : s2 + ' segundos'} e intenta de nuevo.`; };
async function fetchData(url, pass) { return fetchJSON(url, { pass, action: 'get' }, 45000); }
let lastLoadAt = 0, loading = false;
// Al volver a la app (otra pestaña, celular bloqueado…), si pasaron +5 min, trae datos nuevos sin molestar
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || cfg.demo || !cfg.pass || loading) return;
  if (Date.now() - lastLoadAt < 5 * 60e3) return;
  if (sheetBg.classList.contains('open') || $('modal').classList.contains('open') || document.body.classList.contains('arranging')) return;
  load();
});
async function load(force) {
  const btn = $('btnRefresh');
  if (cfg.demo) {
    data = demoData();
    setBanner('Modo demo con datos de ejemplo. <a href="#" id="bannerLogin" style="color:inherit;font-weight:600">Entrar con mi contraseña →</a>');
    return render(true);
  }
  if (!cfg.url || !cfg.pass) return showLogin();
  const cached = store.get(LS.cache, null);
  if (cached && !data) { data = cached; render(true); }
  if (!data) skeleton(true);   // primera vez en este dispositivo: bloques grises mientras Google responde
  btn.classList.add('spin'); loading = true;
  try {
    const json = await fetchData(cfg.url, cfg.pass);
    if (!json.ok) {
      if (json.error === 'unauthorized' || json.error === 'locked') {
        cfg.pass = ''; store.set(LS.cfg, cfg); store.set(LS.cache, null); data = null;
        return showLogin(json.error === 'locked' ? msgBloqueo(json) : 'La contraseña cambió. Vuelve a entrar.');
      }
      throw new Error(json.error);
    }
    dataVer++; data = json; store.set(LS.cache, json); setBanner(''); lastLoadAt = Date.now();
    render(!cached || force === 'reset');
  } catch (e) {
    setBanner('No se pudo actualizar (' + esc(e.message || e) + ').' + (data ? ' Mostrando la última copia guardada.' : '') +
      (e.red ? ' Si cambiaste la implementación del script, <a href="#" id="bannerUrl" style="color:inherit;font-weight:600">pon la nueva dirección →</a>' : ''));
    if (!data) { data = { movimientos: [], meses: {}, fijosConfig: [] }; render(true); }
  } finally { btn.classList.remove('spin'); loading = false; skeleton(false); }
}
function skeleton(on) {
  $('skel').classList.toggle('hidden', !on);
  document.body.classList.toggle('skel-on', on);
}

// ====================== login ======================
function showLogin(msg, editUrl) {
  skeleton(false);
  $('loginErr').textContent = msg || '';
  const showUrl = !cfg.url || editUrl;
  $('loginUrlWrap').style.display = showUrl ? '' : 'none';
  $('loginUrlChange').style.display = showUrl ? 'none' : '';
  $('loginUrl').value = cfg.url || '';
  $('loginRemember').checked = cfg.remember !== false;
  $('login').classList.add('open');
  setTimeout(() => (showUrl ? $('loginUrl') : $('loginPass')).focus(), 50);
}
// Cambiar la dirección del script (ej. después de crear una implementación nueva en Apps Script)
$('loginUrlChange').onclick = () => { $('loginUrlWrap').style.display = ''; $('loginUrlChange').style.display = 'none'; $('loginUrl').select(); $('loginUrl').focus(); };
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const url = $('loginUrlWrap').style.display === 'none' ? cfg.url : $('loginUrl').value.trim(), pass = $('loginPass').value;
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) return ($('loginErr').textContent = 'Revisa la dirección del script (debe terminar en /exec).');
  if (!pass) return ($('loginErr').textContent = 'Escribe tu contraseña.');
  $('loginBtn').disabled = true; $('loginBtn').textContent = 'Entrando…'; $('loginErr').textContent = '';
  try {
    const json = await fetchData(url, pass);
    if (!json.ok) throw new Error(json.error === 'unauthorized' ? 'Contraseña incorrecta.' : json.error === 'locked' ? msgBloqueo(json) : json.error);
    cfg = { ...cfg, url, pass, demo: false, remember: $('loginRemember').checked };
    store.set(LS.cfg, cfg); dataVer++; data = json; store.set(LS.cache, json); lastLoadAt = Date.now();
    $('loginPass').value = ''; $('login').classList.remove('open'); setBanner(''); render(true);
  } catch (err) {
    $('loginErr').textContent = err.message && !/Failed to fetch|Unexpected token/i.test(err.message) ? err.message : 'No se pudo conectar. Revisa tu internet o la dirección del script.';
  } finally { $('loginBtn').disabled = false; $('loginBtn').textContent = 'Entrar'; }
});
$('loginDemo').onclick = () => { cfg.demo = true; store.set(LS.cfg, cfg); $('login').classList.remove('open'); data = null; load('reset'); };
$('banner').addEventListener('click', e => {
  if (e.target.id === 'bannerLogin') { e.preventDefault(); cfg.demo = false; store.set(LS.cfg, cfg); data = null; showLogin(); }
  if (e.target.id === 'bannerUrl') { e.preventDefault(); showLogin('Pega la nueva dirección del script (termina en /exec) y tu contraseña.', true); }
});

function setBanner(msg) { const b = $('banner'); b.innerHTML = msg; b.classList.toggle('show', !!msg); }

// ====================== cálculo de un mes ======================
// Movimientos agrupados por mes (se arma una vez por cada cambio de datos)
let _byMonth = { d: null, v: -1, map: {} };
function movsDelMes(key) {
  if (_byMonth.d !== data || _byMonth.v !== dataVer) {
    const map = {};
    getMovs().forEach(m => { const k = keyOf(m.fecha); (map[k] = map[k] || []).push(m); });
    _byMonth = { d: data, v: dataVer, map };
  }
  return _byMonth.map[key] || [];
}

// computeMonth se llama muchas veces por render (mes actual, anterior, historial…): se guarda el resultado
// hasta que cambian los datos (dataVer) o el valor del dólar.
let _monthCache = { d: null, v: -1, usd: null, map: {} };
function computeMonth(key) {
  if (_monthCache.d !== data || _monthCache.v !== dataVer || _monthCache.usd !== cfg.usd) _monthCache = { d: data, v: dataVer, usd: cfg.usd, map: {} };
  return _monthCache.map[key] || (_monthCache.map[key] = computeMonthRaw(key));
}

function computeMonthRaw(key) {
  const movs = movsDelMes(key);
  const info = data.meses[key];
  const random = movs.filter(m => !m.fijo && !NO_GASTO.includes(m.cat));
  const invMovs = movs.filter(m => m.cat === 'Inversión');

  let fijos;
  if (info && info.fijos.length) {
    fijos = info.fijos.map(f => ({ ...f,
      estado: f.auto > 0 ? 'correo' : (f.manual != null ? 'manual' : 'pendiente') }));
  } else {
    fijos = (data.fijosConfig || []).map(f => {
      const auto = movs.filter(m => m.fijo === f.nombre).reduce((s, m) => s + toCLP(m), 0);
      return { ...f, auto, manual: null, total: auto, estado: auto > 0 ? 'correo' : 'pendiente' };
    });
  }
  const fijosTotal = fijos.reduce((s, f) => s + f.total, 0);
  const randomTotal = random.reduce((s, m) => s + toCLP(m), 0);
  const gastos = fijosTotal + randomTotal;

  const cats = {};
  fijos.forEach(f => { if (f.total) cats[f.grupo] = (cats[f.grupo] || 0) + f.total; });
  const catsRandom = {};
  random.forEach(m => { const c = m.cat || 'Sin categoría'; const v = toCLP(m);
    cats[c] = (cats[c] || 0) + v; catsRandom[c] = (catsRandom[c] || 0) + v; });

  const recibidosMovs = movs.filter(m => m.cat === 'Ingreso');
  const recibidos = recibidosMovs.reduce((s, m) => s + toCLP(m), 0);
  const ingSheet = info ? (info.ingresos.liquidoMonth || 0) + (info.ingresos.liquidoExtra || 0) : 0;
  const ingresos = ingSheet + recibidos;
  const traspasos = invMovs.reduce((s, m) => s + toCLP(m), 0);
  const invMes = (data.inversiones || []).filter(x => keyOf(x.fecha) === key && (x.tipo === 'Aporte' || x.tipo === 'Retiro'));
  const inversion = invMes.reduce((s, x) => s + (x.tipo === 'Aporte' ? x.monto : -x.monto), 0);
  const [y, mo] = key.split('-').map(Number);
  const nDays = new Date(y, mo, 0).getDate();
  const daily = Array.from({ length: nDays }, () => ({ total: 0, items: [] }));
  random.forEach(m => { const d = Number(m.fecha.slice(8, 10)) - 1; if (daily[d]) { daily[d].total += toCLP(m); daily[d].items.push(m); } });

  const comercios = {};
  random.forEach(m => {
    const n = m.desc.replace(/^MERPAGO\*/i, '').replace(/^Transf\. /, '').replace(/\s*\(USD\)$/, '').trim();
    comercios[n] = comercios[n] || { total: 0, n: 0, cat: m.cat };
    comercios[n].total += toCLP(m); comercios[n].n++;
  });

  return { key, y, mo, nDays, movs, random, fijos, fijosTotal, randomTotal, gastos, cats, ingresos, inversion,
           traspasos, catsRandom, esencial: ESENCIALES.reduce((s2, c) => s2 + (catsRandom[c] || 0), 0), recibidos, recibidosMovs, ingSheet, neto: ingresos - gastos, sobrante: ingresos - gastos - inversion, daily, comercios, info };
}
