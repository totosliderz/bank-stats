// Pestañas Patrimonio y Préstamos
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== PATRIMONIO ======================
let patTipo = 'Activo';
function allMonthsFrom(lists) {
  const fechas = lists.flat().map(r => r.fecha).filter(Boolean).sort();
  const end = curKey(); if (!fechas.length) return [end];
  const out = []; for (let k = keyOf(fechas[0]); k <= end; k = monthKeyAdd(k, 1)) out.push(k);
  return out;
}
function prestamoSaldos(hasta) {   // por persona: + te debe, − le debes
  const sal = {};
  (data.prestamos || []).filter(r => !hasta || keyOf(r.fecha) <= hasta).forEach(r => {
    const sg = { 'Presté': 1, 'Me devolvió': -1, 'Me prestaron': -1, 'Devolví': 1 }[r.tipo] || 0;
    sal[r.nombre] = (sal[r.nombre] || 0) + sg * r.monto;
  });
  return sal;
}
function patrimonioModel() {
  const IM = investModel();
  const ks = allMonthsFrom([data.inversiones || [], data.activos || [], data.prestamos || []]);
  let lastInv = 0;
  return ks.map(k => {
    if (IM.byMonth[k] && Object.keys(IM.byMonth[k].accs).length) lastInv = IM.byMonth[k].tot.final;
    const items = {};
    (data.activos || []).filter(r => keyOf(r.fecha) <= k).sort((a, b) => a.fecha.localeCompare(b.fecha))
      .forEach(r => items[r.nombre] = { tipo: r.tipo, valor: r.monto, fecha: r.fecha });
    const activos = Object.values(items).filter(i => i.tipo === 'Activo').reduce((s, i) => s + i.valor, 0);
    const deudas = Object.values(items).filter(i => i.tipo === 'Deuda').reduce((s, i) => s + i.valor, 0);
    const ps = Object.values(prestamoSaldos(k));
    const meDeben = ps.filter(v => v > 0).reduce((s, v) => s + v, 0), debo = -ps.filter(v => v < 0).reduce((s, v) => s + v, 0);
    const totAct = lastInv + activos + meDeben, totDeu = deudas + debo;
    return { k, inv: lastInv, items, activos, deudas, meDeben, debo, totAct, totDeu, neto: totAct - totDeu };
  });
}
function renderPatrimonio() {
  const PM = patrimonioModel(), L = PM[PM.length - 1], Pv = PM.length > 1 ? PM[PM.length - 2] : null;
  const firstYear = PM.find(x => x.k.slice(0, 4) === L.k.slice(0, 4));
  $('patKpis').innerHTML = [
    { l: 'Patrimonio neto', v: clp(L.neto), s: Pv ? cmp(L.neto, Pv.neto, true) : 'Activos − deudas' },
    { l: 'Activos', v: clp(L.totAct), s: 'Inversiones + bienes + te deben' },
    { l: 'Deudas', v: clp(L.totDeu), s: Pv ? cmp(L.totDeu, Pv.totDeu) : 'Hipotecario, créditos, préstamos' },
    { l: 'Este año', v: firstYear && firstYear !== L ? sign(L.neto - firstYear.neto) : '—', s: firstYear && firstYear !== L ? 'desde ' + MESES[Number(firstYear.k.slice(5)) - 1] : 'Sin historia aún' },
  ].map(x => `<div class="kpi"><div class="l">${x.l}</div><div class="v money">${x.v}</div><div class="s">${x.s}</div></div>`).join('');

  // línea
  const ks = PM.slice(-24), n = ks.length;
  const W = narrow() ? 380 : 760, Ht = 230, pl = 52, pr = 14, pt = 12, pb = 24;
  const all = ks.flatMap(x => [x.neto, x.totAct, x.totDeu]);
  const mn = Math.min(0, ...all), mx = niceMax(Math.max(...all.map(Math.abs), 1));
  const X = i => n === 1 ? (pl + W - pr) / 2 : pl + i * (W - pl - pr) / (n - 1);
  const Y = v => pt + (Ht - pt - pb) * (1 - (v - mn) / (mx - mn || 1));
  let s = '';
  [0, .5, 1].forEach(t => { const v = mn + (mx - mn) * t, y = Y(v); s += `<line class="gridline" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="axis" x="${pl - 6}" y="${y + 3}" text-anchor="end">${clpShort(v)}</text>`; });
  const step = Math.ceil(n / (narrow() ? 6 : 12));
  ks.forEach((x, i) => { if (i % step === 0 || i === n - 1) s += `<text class="axis" x="${X(i)}" y="${Ht - 6}" text-anchor="middle">${MES_C[Number(x.k.slice(5)) - 1]}</text>`; });
  const path = f => ks.map((x, i) => (i ? 'L' : 'M') + X(i) + ',' + Y(f(x))).join(' ');
  s += `<path class="line" stroke="var(--s3)" stroke-dasharray="5 4" d="${path(x => x.totAct)}"/>`;
  s += `<path class="line" stroke="var(--s8)" stroke-dasharray="5 4" d="${path(x => x.totDeu)}"/>`;
  s += `<path d="${path(x => x.neto)} L${X(n - 1)},${Y(Math.max(mn, 0))} L${X(0)},${Y(Math.max(mn, 0))} Z" fill="var(--s1)" fill-opacity=".1"/>`;
  s += `<path class="line" stroke="var(--s1)" stroke-width="2.5" d="${path(x => x.neto)}"/>`;
  ks.forEach((x, i) => s += `<circle class="pt" cx="${X(i)}" cy="${Y(x.neto)}" r="${n > 18 ? 2.5 : 4}" fill="var(--s1)"/>`);
  const half = n === 1 ? (W - pl - pr) / 2 : (W - pl - pr) / (n - 1) / 2;
  ks.forEach((x, i) => { const [yy, mm] = x.k.split('-').map(Number);
    s += `<rect class="hit" x="${X(i) - half}" y="${pt}" width="${half * 2}" height="${Ht - pt - pb}" data-tip="<b>${MESES[mm - 1]} ${yy}</b><br>Patrimonio neto <b>${clp(x.neto)}</b>${i ? '<br>' + cmp(x.neto, ks[i - 1].neto, true).replace(/"/g, '&quot;') : ''}<br>Activos ${clp(x.totAct)} · Deudas ${clp(x.totDeu)}"/>`; });
  $('patLine').innerHTML = `<svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Patrimonio neto">${s}</svg>`;

  // composición
  const [ly, lm] = L.k.split('-').map(Number);
  $('patAsOf').textContent = MESES[lm - 1] + ' ' + ly;
  const row = (ic, name, v, sub, neg) => `<div class="reg"><span>${ic}</span><div class="d">${esc(name)}${sub ? `<div class="m">${sub}</div>` : ''}</div><span class="money ${neg ? 'negv' : ''}">${neg ? '−' : ''}${clp(v)}</span></div>`;
  const itemsA = Object.entries(L.items).filter(([, i]) => i.tipo === 'Activo'), itemsD = Object.entries(L.items).filter(([, i]) => i.tipo === 'Deuda');
  const fmtF = f => 'actualizado ' + f.split('-').reverse().join('/');
  $('patList').innerHTML =
    `<div class="day-head"><span>Activos</span><span class="money">${clp(L.totAct)}</span></div>` +
    row('💰', 'Inversiones', L.inv, 'saldo de la pestaña Inversiones') +
    itemsA.map(([n2, i]) => row('🏠', n2, i.valor, fmtF(i.fecha))).join('') +
    (L.meDeben ? row('🤝', 'Te deben', L.meDeben, 'pestaña Préstamos') : '') +
    `<div class="day-head"><span>Deudas</span><span class="money">${clp(L.totDeu)}</span></div>` +
    (itemsD.map(([n2, i]) => row('🏦', n2, i.valor, fmtF(i.fecha), true)).join('') || '<div class="empty" style="padding:8px 0">Sin deudas registradas. Agrega el saldo del crédito hipotecario.</div>') +
    (L.debo ? row('🤝', 'Debes', L.debo, 'pestaña Préstamos', true) : '') +
    `<div class="fijos-total"><span>Patrimonio neto</span><span class="money">${clp(L.neto)}</span></div>`;

  // registros
  const regs = (data.activos || []).slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
  $('patRegs').innerHTML = regs.slice(0, 12).map(r => `<div class="reg"><span>${r.tipo === 'Deuda' ? '🏦' : '🏠'}</span>
    <div class="d">${esc(r.nombre)} · ${esc(r.tipo)}<div class="m">${r.fecha.split('-').reverse().join('/')}</div></div>
    <span class="money">${clp(r.monto)}</span><button class="x" data-id="${esc(r.id)}" aria-label="Borrar">✕</button></div>`).join('') || '<div class="empty">—</div>';
  $('patRegs').querySelectorAll('.x').forEach(b => b.onclick = () => delReg('Activos', b.dataset.id));
  $('patItems').innerHTML = [...new Set(['Depto', 'Auto', 'Crédito hipotecario', 'Crédito consumo', ...(data.activos || []).map(r => r.nombre)])].map(a => `<option value="${esc(a)}">`).join('');
  if (!$('patFecha').value) $('patFecha').value = isoLocal();
}
$('patTipo').querySelectorAll('button').forEach(b => b.onclick = () => { patTipo = b.dataset.t; $('patTipo').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
$('patItem').addEventListener('change', () => {   // si el ítem ya existe, usa su tipo
  const r = (data.activos || []).find(x => x.nombre === $('patItem').value.trim());
  const t = r ? r.tipo : /cr[eé]dito|hipotec|deuda|pr[eé]stamo/i.test($('patItem').value) ? 'Deuda' : null;
  if (t) $('patTipo').querySelector(`[data-t="${t}"]`).click();
});
$('patSave').onclick = () => addReg('Activos', { nombre: $('patItem').value.trim(), tipo: patTipo, monto: readMonto('patMonto'), fecha: $('patFecha').value }, $('patSave'), () => { $('patMonto').value = ''; });

// ====================== PRÉSTAMOS ======================
let preTipo = 'Presté';
const PRE_HELP = { 'Presté': 'Le pasaste plata a alguien.', 'Me devolvió': 'Te pagó parte o todo lo que te debía.',
  'Me prestaron': 'Alguien te pasó plata a ti.', 'Devolví': 'Pagaste parte o todo lo que debías.' };
function renderPrestamos() {
  const regs = (data.prestamos || []).slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
  const people = {};
  regs.slice().reverse().forEach(r => {
    const p = people[r.nombre] = people[r.nombre] || { prestado: 0, devuelto: 0, recibido: 0, pagado: 0, regs: [], ultima: r.fecha };
    ({ 'Presté': () => p.prestado += r.monto, 'Me devolvió': () => p.devuelto += r.monto, 'Me prestaron': () => p.recibido += r.monto, 'Devolví': () => p.pagado += r.monto }[r.tipo] || (() => {}))();
    p.regs.push(r); p.ultima = r.fecha;
  });
  Object.values(people).forEach(p => p.saldo = p.prestado - p.devuelto - p.recibido + p.pagado);
  const all = Object.entries(people);
  const meDeben = all.filter(([, p]) => p.saldo > 0), debo = all.filter(([, p]) => p.saldo < 0);
  $('preKpis').innerHTML = [
    { l: 'Te deben', v: clp(meDeben.reduce((s, [, p]) => s + p.saldo, 0)), s: meDeben.length + ' persona' + (meDeben.length !== 1 ? 's' : '') },
    { l: 'Debes', v: clp(-debo.reduce((s, [, p]) => s + p.saldo, 0)), s: debo.length + ' persona' + (debo.length !== 1 ? 's' : '') },
  ].map(x => `<div class="kpi"><div class="l">${x.l}</div><div class="v money">${x.v}</div><div class="s">${x.s}</div></div>`).join('');
  const showClosed = $('preShowClosed').checked;
  const list = all.filter(([, p]) => showClosed || Math.abs(p.saldo) > 0).sort((a, b) => Math.abs(b[1].saldo) - Math.abs(a[1].saldo));
  $('prePeople').innerHTML = list.map(([n, p]) => {
    const meDebe = p.saldo > 0, base = meDebe || p.saldo === 0 ? p.prestado : p.recibido;
    const avance = base ? (meDebe || p.saldo === 0 ? p.devuelto : p.pagado) / base : 1;
    return `<div class="acc"><div class="acc-h"><b>${esc(n)}</b><span class="cmp">${p.saldo === 0 ? '✓ saldado' : meDebe ? 'te debe' : 'le debes'}</span></div>
      <div class="acc-row big" style="border:0;margin:0;padding-top:0"><span>Faltante</span><span class="money ${meDebe ? 'pos' : p.saldo < 0 ? 'negv' : ''}">${clp(Math.abs(p.saldo))}</span></div>
      ${p.prestado ? `<div class="acc-row"><span>Le prestaste</span><span class="money">${clp(p.prestado)}</span></div><div class="acc-row"><span>Te devolvió</span><span class="money">${clp(p.devuelto)}</span></div>` : ''}
      ${p.recibido ? `<div class="acc-row"><span>Te prestó</span><span class="money">${clp(p.recibido)}</span></div><div class="acc-row"><span>Le devolviste</span><span class="money">${clp(p.pagado)}</span></div>` : ''}
      <div class="pbar" data-tip="${pct(avance)} devuelto"><div style="width:${Math.min(avance, 1) * 100}%"></div></div>
      <div class="bud-note">${pct(avance)} devuelto · último movimiento ${p.ultima.split('-').reverse().join('/')}</div></div>`;
  }).join('') || '<div class="empty">Nadie te debe ni le debes. 🎉</div>';
  const icon = { 'Presté': '📤', 'Me devolvió': '📥', 'Me prestaron': '📥', 'Devolví': '📤' };
  $('preRegs').innerHTML = regs.map(r => `<div class="reg"><span>${icon[r.tipo] || '•'}</span>
    <div class="d">${esc(r.nombre)} · ${esc(r.tipo)}<div class="m">${r.fecha.split('-').reverse().join('/')}${r.nota ? ' · ' + esc(r.nota) : ''}</div></div>
    <span class="money">${clp(r.monto)}</span><button class="x" data-id="${esc(r.id)}" aria-label="Borrar">✕</button></div>`).join('') || '<div class="empty">Sin movimientos.</div>';
  $('preRegs').querySelectorAll('.x').forEach(b => b.onclick = () => delReg('Prestamos', b.dataset.id));
  $('prePersonas').innerHTML = Object.keys(people).map(a => `<option value="${esc(a)}">`).join('');
  if (!$('preFecha').value) $('preFecha').value = isoLocal();
  $('preHelp').textContent = PRE_HELP[preTipo];
}
$('preTipo').querySelectorAll('button').forEach(b => b.onclick = () => { preTipo = b.dataset.t; $('preTipo').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('preHelp').textContent = PRE_HELP[preTipo]; });
$('preShowClosed').onchange = renderPrestamos;
$('preSave').onclick = () => addReg('Prestamos', { nombre: $('prePersona').value.trim(), tipo: preTipo, monto: readMonto('preMonto'), fecha: $('preFecha').value, nota: $('preNota').value.trim() }, $('preSave'), () => { $('preMonto').value = ''; $('preNota').value = ''; });

// ---- helpers genéricos de registro ----
async function addReg(tabla, item, btn, after) {
  if (!item.nombre) return toast('Falta el nombre');
  if (!item.monto) return toast('Falta el monto');
  if (!item.fecha) return toast('Falta la fecha');
  btn.disabled = true; const t = btn.textContent; btn.textContent = 'Guardando…';
  try { applyData(await apiPost({ action: 'add', tabla, item })); after && after(); toast('Guardado ✓'); render(); }
  catch (e) { toast('No se pudo guardar: ' + (e.message || e)); }
  finally { btn.disabled = false; btn.textContent = t; }
}
async function delReg(tabla, id) {
  if (!confirm('¿Borrar este registro?')) return;
  try { applyData(await apiPost({ action: 'delete', tabla, id })); toast('Borrado'); render(); }
  catch (e) { toast('No se pudo borrar: ' + (e.message || e)); }
}
