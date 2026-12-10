// Pestaña Metas de ahorro
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== METAS DE AHORRO ======================
function metasModel() {
  const rows = data.metas || [];
  const goals = {};
  rows.forEach(r => {
    const g = goals[r.nombre] = goals[r.nombre] || { nombre: r.nombre, def: null, movs: [], ids: [] };
    g.ids.push(r.id);
    if (r.tipo === 'Meta') g.def = r; else g.movs.push(r);
  });
  const now = new Date(), ck = curKey();
  return Object.values(goals).filter(g => g.def).map(g => {
    g.movs.sort((a, b) => a.fecha.localeCompare(b.fecha));
    const ahorrado = g.movs.reduce((s, r) => s + (r.tipo === 'Abono' ? r.monto : -r.monto), 0);
    const objetivo = g.def.monto, falta = Math.max(objetivo - ahorrado, 0);
    const emoji = g.def.nota || '🎯';
    const target = new Date(g.def.fecha + 'T12:00');
    const mesesRest = Math.max((target.getFullYear() - now.getFullYear()) * 12 + target.getMonth() - now.getMonth(), 0);
    const necesario = falta ? falta / Math.max(mesesRest, 1) : 0;
    // ritmo: promedio mensual de los últimos 3 meses con movimientos (desde el primer abono)
    const first = g.movs.length ? keyOf(g.movs[0].fecha) : ck;
    const last3 = [monthKeyAdd(ck, -2), monthKeyAdd(ck, -1), ck].filter(k => k >= first);
    const net = k => g.movs.filter(r => keyOf(r.fecha) === k).reduce((s, r) => s + (r.tipo === 'Abono' ? r.monto : -r.monto), 0);
    const ritmo = last3.length ? last3.reduce((s, k) => s + net(k), 0) / last3.length : 0;
    let eta = null;
    if (!falta) eta = 'done';
    else if (ritmo > 0) { const n = Math.ceil(falta / ritmo); const d = new Date(now.getFullYear(), now.getMonth() + n, 1); eta = d; }
    const done = !falta;
    const estado = done ? 'done' : (eta && eta !== 'done' && eta <= new Date(target.getFullYear(), target.getMonth() + 1, 0)) ? 'ok' : 'late';
    // esperado a hoy (línea punteada): lineal desde la creación de la meta
    const start = g.movs.length ? new Date(g.movs[0].fecha + 'T12:00') : now;
    const span = target - start, esperado = span > 0 ? Math.min(Math.max((now - start) / span, 0), 1) * objetivo : 0;
    // acumulado por mes
    const hist = {}; let acc = 0;
    g.movs.forEach(r => { acc += r.tipo === 'Abono' ? r.monto : -r.monto; hist[keyOf(r.fecha)] = acc; });
    return { ...g, ahorrado, objetivo, falta, emoji, target, mesesRest, necesario, ritmo, eta, estado, done, esperado, hist };
  }).sort((a, b) => (a.done - b.done) || (a.target - b.target));
}

function renderMetas() {
  const G = metasModel();
  const act = G.filter(g => !g.done);
  $('metKpis').innerHTML = [
    { l: 'Ahorrado en metas', v: `<span data-anim="metAh" data-val="${G.reduce((s, g) => s + g.ahorrado, 0)}">${clp(G.reduce((s, g) => s + g.ahorrado, 0))}</span>`, s: `de ${clpShort(G.reduce((s, g) => s + g.objetivo, 0))} en total` },
    { l: 'Necesitas al mes', v: clp(act.reduce((s, g) => s + g.necesario, 0)), s: 'para llegar a tiempo a todas' },
    { l: 'Tu ritmo actual', v: clp(act.reduce((s, g) => s + Math.max(g.ritmo, 0), 0)), s: 'promedio últimos 3 meses' },
    { l: 'Metas', v: `${act.length} activa${act.length !== 1 ? 's' : ''}`, s: `${G.length - act.length} cumplida${G.length - act.length !== 1 ? 's' : ''} · ${act.filter(g => g.estado === 'late' && g.movs.length).length} atrasada${act.filter(g => g.estado === 'late' && g.movs.length).length !== 1 ? 's' : ''}` },
  ].map(x => `<div class="kpi"><div class="l">${x.l}</div><div class="v money">${x.v}</div><div class="s">${x.s}</div></div>`).join('');

  const showDone = $('metShowDone').checked;
  const fmtM = d => MESES[d.getMonth()] + ' ' + d.getFullYear();
  $('metGoals').innerHTML = G.filter(g => showDone || !g.done).map((g, i) => {
    const p = g.objetivo ? g.ahorrado / g.objetivo : 0;
    const chip = g.done ? '<span class="st done">✓ cumplida</span>' : !g.movs.length ? '<span class="st manual">nueva</span>' : g.estado === 'ok' ? '<span class="st correo">a tiempo</span>' : '<span class="st late">atrasada</span>';
    const ks = Object.keys(g.hist).sort(); let accv = 0; const spark = [];
    if (ks.length) for (let k = ks[0]; k <= curKey(); k = monthKeyAdd(k, 1)) { if (g.hist[k] != null) accv = g.hist[k]; spark.push(accv); }
    return `<div class="goal">
      <div class="goal-h"><span class="emo">${esc(g.emoji)}</span><div class="t"><b>${esc(g.nombre)}</b><span class="cmp">para ${fmtM(g.target)}${g.mesesRest && !g.done ? ` · faltan ${g.mesesRest} mes${g.mesesRest > 1 ? 'es' : ''}` : ''}</span></div>${chip}</div>
      <div class="goal-amt money">${clp(g.ahorrado)} <small>/ ${clp(g.objetivo)} · ${Math.round(p * 100)}%</small></div>
      <div class="gbar" data-tip="Llevas <b>${pct(p)}</b>${!g.done ? '<br>Línea punteada: donde deberías ir hoy (' + clp(g.esperado) + ')' : ''}">
        <div class="f" style="width:${Math.min(p, 1) * 100}%;${g.done ? 'background:var(--good)' : ''}"></div>
        ${!g.done && g.esperado ? `<div class="exp" style="left:${Math.min(g.esperado / g.objetivo, 1) * 100}%"></div>` : ''}</div>
      ${g.done ? '' : `
      <div class="acc-row"><span>Falta</span><span class="money">${clp(g.falta)}</span></div>
      <div class="acc-row"><span>Necesitas</span><span class="money">${clp(g.necesario)}/mes</span></div>
      <div class="acc-row"><span>Tu ritmo</span><span class="money">${g.ritmo > 0 ? clp(g.ritmo) + '/mes' : 'sin abonos recientes'}</span></div>
      <div class="acc-row"><span>Llegarías</span><span>${g.eta && g.eta !== 'done' ? fmtM(g.eta) : '—'}</span></div>`}
      ${spark.length > 1 ? `<div style="display:flex;justify-content:flex-end">${sparkline(spark, 'var(--s3)')}</div>` : ''}
      <div class="goal-act"><input class="inp g-monto" inputmode="numeric" placeholder="Monto" data-i="${i}">
        <button class="btn primary g-ab" data-n="${esc(g.nombre)}">+ Abonar</button><button class="btn g-re" data-n="${esc(g.nombre)}">− Retirar</button></div>
      <div class="goal-links"><button class="g-ed" data-n="${esc(g.nombre)}">✎ Editar</button><button class="g-del" data-n="${esc(g.nombre)}">🗑 Eliminar meta</button></div>
    </div>`;
  }).join('') || '<div class="empty">Crea tu primera meta: un viaje, un mazo, un fondo de emergencia…</div>';

  const box = $('metGoals');
  box.querySelectorAll('.g-monto').forEach(i => i.addEventListener('input', e => { const d = e.target.value.replace(/[^\d]/g, ''); e.target.value = d ? Number(d).toLocaleString('es-CL') : ''; }));
  const mov = (btn, tipo) => {
    const inp = btn.parentElement.querySelector('.g-monto');
    const monto = Number(inp.value.replace(/[^\d]/g, ''));
    if (monto) flashNext('b');
    addReg('Metas', { nombre: btn.dataset.n, tipo, monto, fecha: isoLocal(), nota: '' }, btn);
  };
  box.querySelectorAll('.g-ab').forEach(b => b.onclick = () => mov(b, 'Abono'));
  box.querySelectorAll('.g-re').forEach(b => b.onclick = () => mov(b, 'Retiro'));
  box.querySelectorAll('.g-ed').forEach(b => b.onclick = () => {
    const g = G.find(x => x.nombre === b.dataset.n);
    $('metNombre').value = g.nombre; $('metEmoji').value = g.emoji; $('metFecha').value = g.def.fecha;
    $('metObjetivo').value = g.objetivo.toLocaleString('es-CL'); $('metFormTitle').textContent = 'Editar meta'; $('metSave').textContent = 'Guardar cambios';
    $('metNombre').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  box.querySelectorAll('.g-del').forEach(b => b.onclick = async () => {
    const g = G.find(x => x.nombre === b.dataset.n);
    if (!confirm(`¿Eliminar la meta "${g.nombre}" y todos sus abonos?`)) return;
    try { applyData(await apiPost({ action: 'delete', tabla: 'Metas', ids: g.ids })); toast('Meta eliminada'); render(); }
    catch (e) { toast('No se pudo borrar: ' + (e.message || e)); }
  });

  renderMetChart(G);

  const regs = (data.metas || []).filter(r => r.tipo !== 'Meta').slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
  const emo = Object.fromEntries(G.map(g => [g.nombre, g.emoji]));
  $('metRegs').innerHTML = regs.slice(0, 20).map(r => `<div class="reg"><span>${esc(emo[r.nombre] || '🎯')}</span>
    <div class="d">${esc(r.nombre)} · ${esc(r.tipo)}<div class="m">${r.fecha.split('-').reverse().join('/')}</div></div>
    <span class="money ${r.tipo === 'Retiro' ? 'negv' : 'pos'}">${r.tipo === 'Retiro' ? '−' : '+'}${clp(r.monto)}</span><button class="x" data-id="${esc(r.id)}" aria-label="Borrar">✕</button></div>`).join('') || '<div class="empty">Sin movimientos.</div>';
  $('metRegs').querySelectorAll('.x').forEach(b => b.onclick = () => delReg('Metas', b.dataset.id));
  if (!$('metFecha').value) { const d = new Date(); d.setFullYear(d.getFullYear() + 1); $('metFecha').value = isoLocal(d); }
}

function renderMetChart(G) {
  const live = G.filter(g => Object.keys(g.hist).length).slice(0, 8);
  if (!live.length) { $('metChart').innerHTML = '<div class="empty">Aún sin abonos.</div>'; $('metLegend').innerHTML = ''; return; }
  const startK = live.map(g => Object.keys(g.hist).sort()[0]).sort()[0];
  const ks = []; for (let k = startK; k <= curKey(); k = monthKeyAdd(k, 1)) ks.push(k);
  const series = live.map((g, i) => { let a = 0; return { g, c: `var(--s${[3, 1, 7, 2, 5, 4, 6, 8][i]})`, v: ks.map(k => (a = g.hist[k] != null ? g.hist[k] : a)) }; });
  const n = ks.length, W = narrow() ? 380 : 760, Ht = 220, pl = 48, pr = 14, pt = 12, pb = 24;
  const mx = niceMax(Math.max(...series.flatMap(s2 => s2.v), ...live.map(g => g.objetivo * 0), 1));
  const X = i => n === 1 ? (pl + W - pr) / 2 : pl + i * (W - pl - pr) / (n - 1);
  const Y = v => pt + (Ht - pt - pb) * (1 - v / mx);
  let s = '';
  [0, .5, 1].forEach(t => { const y = Y(mx * t); s += `<line class="gridline" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="axis" x="${pl - 6}" y="${y + 3}" text-anchor="end">${clpShort(mx * t)}</text>`; });
  const step = Math.ceil(n / (narrow() ? 6 : 12));
  ks.forEach((k, i) => { if (i % step === 0 || i === n - 1) s += `<text class="axis" x="${X(i)}" y="${Ht - 6}" text-anchor="middle">${MES_C[Number(k.slice(5)) - 1]}</text>`; });
  series.forEach(se => {
    s += `<path class="line" stroke="${se.c}" d="${se.v.map((v, i) => (i ? 'L' : 'M') + X(i) + ',' + Y(v)).join(' ')}"/>`;
    se.v.forEach((v, i) => s += `<circle class="pt" cx="${X(i)}" cy="${Y(v)}" r="${n > 18 ? 2.5 : 3.5}" fill="${se.c}"/>`);
  });
  const half = n === 1 ? (W - pl - pr) / 2 : (W - pl - pr) / (n - 1) / 2;
  ks.forEach((k, i) => { const [yy, mm] = k.split('-').map(Number);
    s += `<rect class="hit" x="${X(i) - half}" y="${pt}" width="${half * 2}" height="${Ht - pt - pb}" data-tip="<b>${MESES[mm - 1]} ${yy}</b><br>${series.map(se => `<i class=dot style=background:${se.c}></i>${esc(se.g.nombre)}: <b>${clp(se.v[i])}</b> / ${clpShort(se.g.objetivo)}`).join('<br>')}"/>`; });
  $('metChart').innerHTML = `<svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Ahorro acumulado en metas">${s}</svg>`;
  $('metLegend').innerHTML = series.map(se => `<span><i class="dot" style="background:${se.c}"></i>${esc(se.g.emoji)} ${esc(se.g.nombre)}</span>`).join('');
}

$('metObjetivo').addEventListener('input', e => { const d = e.target.value.replace(/[^\d]/g, ''); e.target.value = d ? Number(d).toLocaleString('es-CL') : ''; });
$('metShowDone').onchange = renderMetas;
$('metSave').onclick = () => addReg('Metas', { nombre: $('metNombre').value.trim(), tipo: 'Meta', monto: readMonto('metObjetivo'),
    fecha: $('metFecha').value, nota: $('metEmoji').value.trim() || '🎯' }, $('metSave'), () => {
  $('metNombre').value = ''; $('metObjetivo').value = ''; $('metEmoji').value = '🎯';
  $('metFormTitle').textContent = 'Nueva meta'; $('metSave').textContent = 'Crear meta'; });
