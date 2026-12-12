// Comunicación con el Apps Script: apiPost, "Guardando…", aplicar respuestas parciales
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600); }

const TABLA_KEY = { Inversiones: 'inversiones', Prestamos: 'prestamos', Activos: 'activos', Metas: 'metas' };
// Muestra "Guardando…" mientras Google responde (bloquea clics para no guardar dos veces)
let busyN = 0, busyT1, busyT2;
function busy(on, txt) {
  const el = $('busy');
  if (on) {
    if (busyN++ > 0) return;
    $('busyTxt').textContent = txt || 'Guardando…'; $('busySub').textContent = '';
    el.classList.add('on');                                   // bloquea clics al tiro
    busyT1 = setTimeout(() => el.classList.add('show'), 120); // se ve solo si demora
    busyT2 = setTimeout(() => { $('busySub').textContent = 'Google se está tomando su tiempo… no cierres ni vuelvas a apretar.'; }, 4000);
  } else if (--busyN <= 0) {
    busyN = 0; clearTimeout(busyT1); clearTimeout(busyT2); el.classList.remove('on', 'show');
  }
}
async function apiPost(body) {
  const txt = body.action === 'checkMail' ? 'Revisando correos…' : body.action === 'crearMes' ? 'Creando la hoja del mes…' : body.action === 'delete' || body.action === 'deleteMov' ? 'Borrando…' : body.action === 'config' && body.clave === 'layout' ? null : 'Guardando…';
  if (txt) busy(true, txt);
  try { return await _apiPost(body); } finally { if (txt) busy(false); }
}
// Demo: igual que el script, un movimiento "Inversión" tiene su aporte en Inversiones (id "mv:<id>")
function demoSyncInv(movs) {
  const inv = data.inversiones = data.inversiones || [];
  movs.forEach(m => {
    const id = 'mv:' + m.id, i = inv.findIndex(x => x.id === id);
    if (m.cat === 'Inversión' && i < 0 && !m.borrado) {
      const nombre = (m.sub || m.desc || 'Inversión').trim();
      inv.push({ id, fecha: m.fecha.slice(0, 10), nombre, cuenta: nombre, tipo: 'Aporte', monto: m.monto, nota: 'Movimiento · ' + m.desc });
    } else if ((m.cat !== 'Inversión' || m.borrado) && i >= 0) inv.splice(i, 1);
  });
}
async function _apiPost(body) {
  dataVer++;
  if (cfg.demo) {  // demo: solo en memoria
    const r = _demoPost(body);
    if (body.action === 'addMov') demoSyncInv([data.movimientos[data.movimientos.length - 1]]);
    if (body.action === 'categorize') demoSyncInv(data.movimientos.filter(m => m.id === body.id ||
      (body.patron && body.aplicarAnteriores && coincide(m.original || m.desc, body.patron))));
    return r;
  }
  return _realPost(body);
}
function _demoPost(body) {
  {
    if (body.action === 'addMov') { const it = body.item; data.movimientos.push({ id: 'demo' + Date.now(), fecha: it.fecha.length === 10 ? it.fecha + 'T12:00' : it.fecha, desc: it.desc, monto: it.monto, moneda: 'CLP', cat: it.cat || '', sub: it.sub || '', fijo: it.fijo || '', tipo: 'Manual', medio: it.medio || 'Manual', fuente: 'Manual', original: '' }); return { ...data, ok: true }; }
    if (body.action === 'setIngresos') {
      const m = data.meses[body.mes] = data.meses[body.mes] || { hoja: '', fijos: [], ingresos: {}, inversion: {} };
      const F = 0.8475, a = Number(body.month) || 0, b = Number(body.extra) || 0;
      m.ingresos = { brutoMonth: a, brutoExtra: b, liquidoMonth: a * F, liquidoExtra: b * F, total: (a + b) * F };
      return { ...data, ok: true };
    }
    if (body.action === 'setFijoMes') {
      const m = data.meses[body.mes];
      if (m) body.items.forEach(it => { const f = m.fijos.find(x => x.nombre === it.nombre); if (f) { f.manual = it.monto === '' ? null : it.monto; f.total = f.manual != null ? f.manual : f.auto; } });
      return { ...data, ok: true };
    }
    if (body.action === 'saveFijos') {
      data.fijosConfig = body.lista.map(f => ({ nombre: f.nombre, emoji: f.emoji, grupo: f.grupo, manualDefault: f.montoDefault || null }));
      const m = data.meses[body.mes];
      if (m) m.fijos = data.fijosConfig.map(fc => { const old = m.fijos.find(x => x.nombre === fc.nombre) || {}; const manual = old.manual ?? fc.manualDefault ?? null;
        return { emoji: fc.emoji, nombre: fc.nombre, grupo: fc.grupo, auto: old.auto || 0, manual, total: manual != null ? manual : (old.auto || 0) }; });
      return { ...data, ok: true };
    }
    if (body.action === 'saveCats') {
      const mapa = {}; (body.renames || []).forEach(r => mapa[r.de] = r.a);
      data.movimientos.forEach(m => { if (mapa[m.cat]) m.cat = mapa[m.cat]; });
      data.config = data.config || {}; data.config.categorias = body.lista;
      if (data.config.presupuestos) { const p2 = {}; Object.keys(data.config.presupuestos).forEach(k => p2[mapa[k] || k] = data.config.presupuestos[k]); data.config.presupuestos = p2; }
      return { ...data, ok: true };
    }
    if (body.action === 'crearMes') {
      if (!data.meses[body.mes]) { const [y, mo] = body.mes.split('-').map(Number);
        data.meses[body.mes] = { hoja: ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEPT','OCT','NOV','DIC'][mo - 1] + String(y).slice(-2),
          fijos: (data.fijosConfig || []).map(f => ({ ...f, auto: 0, manual: null, total: 0 })), ingresos: { ...((data.meses[monthKeyAdd(body.mes, -1)] || {}).ingresos || {}) }, inversion: {} }; }
      return { ...data, ok: true };
    }
    if (body.action === 'deleteMov') { demoSyncInv([{ id: body.id, borrado: true }]); data.movimientos = data.movimientos.filter(m => m.id !== body.id); return { ...data, ok: true }; }
    if (body.action === 'categorize') {
      const apply = m => { m.cat = body.cat; m.sub = body.sub; m.fijo = body.fijo; if (body.alias) { if (!m.original) m.original = m.desc; m.desc = body.alias; } };
      const mv = data.movimientos.find(m => m.id === body.id); if (mv) apply(mv);
      let n = 0;
      if (body.patron) {
        data.reglas = (data.reglas || []).filter(r => r.patron.toUpperCase() !== body.patron.toUpperCase());
        data.reglas.unshift({ patron: body.patron, cat: body.cat, sub: body.sub, fijo: body.fijo, alias: body.alias });
        if (body.aplicarAnteriores) data.movimientos.forEach(m => { if (coincide(m.original || m.desc, body.patron)) { apply(m); n++; } });
      }
      return { ...data, ok: true, aplicados: n };
    }
    const k = TABLA_KEY[body.tabla];
    if (body.action === 'add') { const it = { id: 'demo' + Date.now(), ...body.item }; it.nombre = it.nombre || it.cuenta; if (body.tabla === 'Inversiones') it.cuenta = it.nombre; (data[k] = data[k] || []).push(it); }
    if (body.action === 'delete') { const ids = body.ids || [body.id]; data[k] = (data[k] || []).filter(r => !ids.includes(r.id)); }
    if (body.action === 'config') { data.config = data.config || {}; data.config[body.clave] = body.valor; }
    return { ...data, ok: true };
  }
}
async function _realPost(body) {
  const r = await fetchJSON(cfg.url, { pass: cfg.pass, ...body }, body.action === 'checkMail' || body.action === 'saveFijos' ? 90000 : 30000);
  if (!r.ok && (r.error === 'unauthorized' || r.error === 'locked')) { cfg.pass = ''; store.set(LS.cfg, cfg); closeSheet(); showLogin(r.error === 'locked' ? msgBloqueo(r) : 'Vuelve a entrar con tu contraseña.'); }
  if (!r.ok) throw new Error(r.error === 'unauthorized' ? 'Contraseña incorrecta' : r.error);
  return r;
}
// Aplica la respuesta del script: si trae "patch" (solo lo que cambió) lo mezcla; si trae todo, reemplaza.
function applyData(r) {
  dataVer++;
  if (cfg.demo || !r) return;
  if (r.patch && data) {
    const p = r.patch;
    Object.keys(p).forEach(k => {
      if (k === 'meses') data.meses = { ...(data.meses || {}), ...p.meses };
      else if (k === 'movAdd') data.movimientos = [p.movAdd, ...(data.movimientos || [])];
      else if (k === 'movDel') data.movimientos = (data.movimientos || []).filter(m => m.id !== p.movDel);
      else if (k === 'movUpd') data.movimientos = (data.movimientos || []).map(m => m.id === p.movUpd.id ? p.movUpd : m);
      else data[k] = p[k];
    });
    if (r.generado) data.generado = r.generado;
  } else data = r;
  store.set(LS.cache, data);
}
