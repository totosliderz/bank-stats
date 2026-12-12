// Pestaña Mes: render principal, hero, KPIs, reparto, categorías, fijos, gráficos, movimientos
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== render ======================
let _layoutApplied = null;
function render(resetMonth) {
  if (data && data.config && data.config.layout && _layoutApplied !== data.config.layout) { _layoutApplied = data.config.layout; applyLayout(); }
  const keys = new Set(Object.keys(data.meses || {}));
  (data.movimientos || []).forEach(m => keys.add(keyOf(m.fecha)));
  months = [...keys].filter(Boolean).sort();
  if (!months.length) { const n = new Date(); months = [n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0')]; }
  if (resetMonth) {
    const n = new Date(); const cur = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0');
    monthIdx = months.includes(cur) ? months.indexOf(cur) : months.length - 1;
  }
  monthIdx = Math.max(0, Math.min(monthIdx, months.length - 1));
  const M = computeMonth(months[monthIdx]);
  const P = monthIdx > 0 ? computeMonth(months[monthIdx - 1]) : null;

  $('monthLabel').textContent = MESES[M.mo - 1] + ' ' + M.y;
  const sub = $('monthSub');
  sub.textContent = M.info ? 'Hoja ' + M.info.hoja : 'Sin hoja del mes · toca para crearla';
  sub.classList.toggle('crear', !M.info);
  if (M.info) { sub.removeAttribute('role'); sub.removeAttribute('tabindex'); } else { sub.setAttribute('role', 'button'); sub.tabIndex = 0; }
  $('prevMonth').disabled = monthIdx === 0;
  $('nextMonth').disabled = monthIdx === months.length - 1;
  $('brandSub').textContent = cfg.demo ? '· demo' : '';
  $('foot').textContent = data.generado ? 'Actualizado ' + data.generado.replace('T', ' ') : '';

  renderHero(M, P);
  renderProjection(M, P);
  renderAlerts(M);
  renderBudgets(M);
  renderKpis(M, P);
  renderSplit(M);
  renderDonut(M, P);
  renderFijos(M, P);
  renderCalendar(M, P);
  renderCuotas(M);
  renderDaily(M);
  renderTop(M, P);
  renderChips(M);
  renderMovs(M);
  renderHist();
  if (view === 'hist') renderHistory();
  if (view === 'inv') renderInvest();
  if (view === 'pat') renderPatrimonio();
  if (view === 'pre') renderPrestamos();
  if (view === 'met') renderMetas();
  animateNumbers();
}

function renderHero(M, P) {
  $('heroNum').textContent = clp(M.gastos); $('heroNum').dataset.anim = 'hero'; $('heroNum').dataset.val = M.gastos;
  let d = '';
  if (P && P.gastos > 0) {
    // compara con el mismo día del mes anterior si es el mes en curso
    const now = new Date();
    const isCur = M.y === now.getFullYear() && M.mo === now.getMonth() + 1;
    let ref = P.gastos, lbl = 'el mes anterior completo';
    if (isCur) {
      const day = now.getDate();
      ref = P.daily.slice(0, day).reduce((s, x) => s + x.total, 0);
      const curRandom = M.daily.slice(0, day).reduce((s, x) => s + x.total, 0);
      const diff = curRandom - ref;
      d = `Gastos variables a hoy: <b class="${diff > 0 ? 'up' : 'down'} money">${diff > 0 ? '+' : ''}${clp(diff)}</b> vs mismo día de ${MESES[P.mo - 1]}`;
    } else {
      const diff = M.gastos - ref;
      d = `<b class="${diff > 0 ? 'up' : 'down'} money">${diff > 0 ? '+' : ''}${clp(diff)}</b> vs ${lbl}`;
    }
  }
  $('heroDelta').innerHTML = d;

  const base = Math.max(M.ingresos, M.gastos + M.inversion, 1);
  const parts = [
    { l: 'Fijos + comida', v: M.fijosTotal + M.esencial, c: 'var(--s4)' },
    { l: 'Guilt-free', v: M.randomTotal - M.esencial, c: 'var(--s1)' },
    { l: 'Inversión', v: M.inversion, c: 'var(--s6)' },
  ];
  const libre = Math.max(M.ingresos - M.gastos - M.inversion, 0);
  $('budgetTrack').innerHTML = parts.map(p => `<div style="width:${p.v / base * 100}%;background:${p.c}" data-tip="${p.l}: ${clp(p.v)}"></div>`).join('') +
    (libre ? `<div style="width:${libre / base * 100}%;background:var(--s3);opacity:.55" data-tip="Sobra: ${clp(libre)}"></div>` : '');
  $('budgetLegend').innerHTML = M.ingresos ? '' : '<span>Sin ingresos registrados · toca “Ingresos líquidos” para agregarlos</span>';
  renderHeroPie(M, libre);
}

// Torta: fijos · guilt-free · inversiones · lo que sobra (sobre el ingreso del mes)
function renderHeroPie(M, libre) {
  const segs = [
    { l: 'Fijos + comida', v: M.fijosTotal + M.esencial, c: 'var(--s4)' },
    { l: 'Guilt-free', v: M.randomTotal - M.esencial, c: 'var(--s1)' },
    { l: 'Inversiones', v: Math.max(M.inversion, 0), c: 'var(--s6)' },
    { l: 'Sobra', v: libre, c: 'var(--s3)' },
  ].filter(x => x.v > 0);
  const total = segs.reduce((s2, x) => s2 + x.v, 0);
  if (!total) { $('heroPie').innerHTML = ''; return; }
  const base = M.ingresos || total;
  const R = 52, r = 32, cx = 58, cy = 58;
  let a0 = -Math.PI / 2, paths = '';
  segs.forEach(x => {
    const sw = x.v / total * Math.PI * 2, g = segs.length > 1 ? Math.min(0.02, sw / 3) : 0;
    const a1 = a0 + g, a2 = a0 + sw - g, large = a2 - a1 > Math.PI ? 1 : 0;
    const P1 = (rad, a) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`;
    const d = segs.length === 1 ? `M${cx},${cy - R} A${R},${R} 0 1 1 ${cx - .01},${cy - R} L${cx - .01},${cy - r} A${r},${r} 0 1 0 ${cx},${cy - r} Z`
      : `M${P1(R, a1)} A${R},${R} 0 ${large} 1 ${P1(R, a2)} L${P1(r, a2)} A${r},${r} 0 ${large} 0 ${P1(r, a1)} Z`;
    paths += `<path d="${d}" fill="${x.c}" data-tip="${x.l}: <b>${clp(x.v)}</b> · ${pct(x.v / base)}${M.ingresos ? ' del ingreso' : ''}"></path>`;
    a0 += sw;
  });
  const deficit = M.ingresos && M.ingresos - M.gastos - M.inversion < 0;
  $('heroPie').innerHTML = `<svg viewBox="0 0 116 116" width="116" height="116" role="img" aria-label="Reparto del mes">${paths}
      <text x="58" y="55" text-anchor="middle" font-size="9" fill="var(--text-secondary)">${M.ingresos ? 'de tu ingreso' : 'del total'}</text>
      <text x="58" y="68" text-anchor="middle" font-size="12" font-weight="700" fill="var(--text-primary)" class="money">${clpShort(base)}</text></svg>
    <ul>${segs.map(x => `<li><i class="dot" style="background:${x.c};margin:0"></i>${x.l}<b>${pct(x.v / base)}</b></li>`).join('')}
      ${deficit ? `<li style="color:var(--bad-t)">⚠ Déficit<b class="money" style="color:var(--bad-t)">${clpShort(M.ingresos - M.gastos - M.inversion)}</b></li>` : ''}</ul>`;
}

function renderKpis(M, P) {
  const k = [
    { l: 'Ingresos líquidos', v: M.ingresos, p: P && P.ingresos, s: M.recibidos ? `incluye ${clpShort(M.recibidos)} recibidos` : 'Sueldo + extras' },
    { l: 'Neto', v: M.neto, p: P && P.neto, s: 'Ingresos − gastos' },
    { l: 'Invertido', v: M.inversion, p: P && P.inversion, s: 'Aportes registrados en Inversiones' },
    { l: 'Sobrante', v: M.sobrante, p: P && P.sobrante, s: 'Neto − invertido' },
  ];
  $('kpis').innerHTML = k.map((x, i) => `<div class="kpi ${i === 0 ? 'edit' : ''}" ${i === 0 ? 'id="kpiIng" role="button" title="Editar ingresos"' : ''}>${i === 0 ? '<span class="pen">✎ editar</span>' : ''}<div class="l">${x.l}</div><div class="v money ${x.v < 0 ? 'neg' : ''}" data-anim="kpi${i}" data-val="${x.v}">${clp(x.v)}</div>
    <div class="s">${P ? cmp(x.v, x.p, true) : x.s}</div></div>`).join('');
  $('kpiIng').onclick = () => openIngresos(M);
}

function renderSplit(M) {
  if (!M.ingresos) { $('split').innerHTML = '<div class="empty">Agrega tus ingresos (toca “Ingresos líquidos”) para ver el reparto.</div>'; return; }
  const rows = [
    { l: 'Fixed costs (+ comida)', v: M.fijosTotal + M.esencial, lo: .5, hi: .6, c: 'var(--s4)' },
    { l: 'Invest / savings', v: M.inversion, lo: .15, hi: .2, c: 'var(--s6)' },
    { l: 'Guilt-free', v: M.randomTotal - M.esencial, lo: .2, hi: .35, c: 'var(--s1)' },
  ];
  $('split').innerHTML = rows.map(r => {
    const p = r.v / M.ingresos;
    const st = p < r.lo ? 'bajo' : p > r.hi ? 'sobre' : 'en rango';
    return `<div class="split-row">
      <div class="split-head"><span>${r.l} <span class="chip-status">${st === 'en rango' ? '✓ ' : ''}${st}</span></span><span class="pct">${pct(p)}</span></div>
      <div class="split-bar" data-tip="${r.l}: <b>${clp(r.v)}</b> (${pct(p)})<br>Recomendado ${pct(r.lo)}–${pct(r.hi)}">
        <div class="split-fill" style="width:${Math.min(p, 1) * 100}%;background:${r.c}"></div>
        <div class="split-range" style="left:${r.lo * 100}%;width:${(r.hi - r.lo) * 100}%"></div>
      </div>
      <div class="split-note">Recomendado ${pct(r.lo)}–${pct(r.hi)}</div></div>`;
  }).join('');
}

function renderDonut(M, P) {
  const prevOf = c => {
    if (!P) return null;
    if (c === 'Otros') return Object.entries(P.cats).filter(([k]) => !hasColor(k)).reduce((s, [, v]) => s + v, 0);
    return P.cats[c] || 0;
  };
  let entries = Object.entries(M.cats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const known = entries.filter(([c]) => hasColor(c));
  const other = entries.filter(([c]) => !hasColor(c));
  const otherTotal = other.reduce((s, [, v]) => s + v, 0);
  entries = known.slice();
  if (otherTotal) entries.push(['Otros', otherTotal, other.map(([c, v]) => `${c} ${clp(v)}`).join('<br>')]);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (!total) { $('donutWrap').innerHTML = '<div class="empty" style="width:100%">Sin gastos este mes.</div>'; return; }

  const R = 70, r = 46, cx = 80, cy = 80, gap = 0.012;
  let a0 = -Math.PI / 2;
  const arc = (a1, a2) => {
    const p = (rad, a) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
    const large = a2 - a1 > Math.PI ? 1 : 0;
    const [x1, y1] = p(R, a1), [x2, y2] = p(R, a2), [x3, y3] = p(r, a2), [x4, y4] = p(r, a1);
    return `M${x1},${y1} A${R},${R} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${r},${r} 0 ${large} 0 ${x4},${y4} Z`;
  };
  const segs = entries.map(([c, v, extra], i) => {
    const sweep = v / total * Math.PI * 2;
    const g = entries.length > 1 ? Math.min(gap, sweep / 3) : 0;
    const d = entries.length === 1
      ? `M${cx},${cy - R} A${R},${R} 0 1 1 ${cx - .01},${cy - R} L${cx - .01},${cy - r} A${r},${r} 0 1 0 ${cx},${cy - r} Z`
      : arc(a0 + g, a0 + sweep - g);
    a0 += sweep;
    return `<path class="seg" data-i="${i}" d="${d}" fill="${c === 'Otros' ? 'var(--s-other)' : colorOf(c)}"
      data-tip="${esc(c)}<br><b>${clp(v)}</b> · ${pct(v / total)}${extra ? '<br><span style=color:var(--text-secondary)>' + extra + '</span>' : ''}"></path>`;
  }).join('');
  $('donutWrap').innerHTML = `
    <svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="Gastos por categoría">
      <g id="donutG">${segs}</g>
      <text x="80" y="76" text-anchor="middle" fill="var(--text-secondary)" font-size="10">Total</text>
      <text x="80" y="92" text-anchor="middle" fill="var(--text-primary)" font-size="15" font-weight="700" class="money">${clpShort(total)}</text>
    </svg>
    <ul class="legend">${entries.map(([c, v], i) => `<li data-i="${i}"><i class="dot" style="background:${c === 'Otros' ? 'var(--s-other)' : colorOf(c)}"></i>
      <span class="name">${esc(c)}<small>${cmp(v, prevOf(c))}</small></span><span class="amt money">${clp(v)}</span><span class="pc">${pct(v / total)}</span></li>`).join('')}</ul>`;
  const g = $('donutG'), lis = $('donutWrap').querySelectorAll('.legend li'), paths = g.querySelectorAll('.seg');
  const hl = i => { g.classList.toggle('donut-dim', i != null); paths.forEach(p => p.classList.toggle('hl', p.dataset.i == i)); lis.forEach(l => l.classList.toggle('hl', l.dataset.i == i)); };
  [...paths, ...lis].forEach(el => { el.addEventListener('mouseenter', () => hl(el.dataset.i)); el.addEventListener('mouseleave', () => hl(null)); });
}

function renderFijos(M, P) {
  const prevF = {}; if (P) P.fijos.forEach(f => prevF[f.nombre] = f.total);
  $('fijEditBtn').textContent = (vencEditing || montosEditing) ? 'Cancelar' : '✎ Editar';
  if (montosEditing) {
    $('fijosList').innerHTML = M.fijos.map(f => `<li><div class="em">${esc(f.emoji || '•')}</div><div class="n">${esc(f.nombre)}<div class="g">${f.auto ? 'correo: <span class="money">' + clp(f.auto) + '</span>' : esc(f.grupo)}</div></div>
      <div><input class="inp mon-in" inputmode="numeric" data-n="${esc(f.nombre)}" data-orig="${f.manual ?? ''}" value="${f.manual != null && f.manual !== '' ? Number(f.manual).toLocaleString('es-CL') : ''}" placeholder="${f.auto ? 'auto' : '—'}" style="width:120px;text-align:right"></div></li>`).join('') +
      `<li style="border:0;display:block"><div class="hint">Monto de <b>${MESES[M.mo - 1]}</b>. Si lo dejas vacío se usa lo que llegó por correo. Para cambiar el monto que se copia cada mes, usa “Tipos de fijos”.</div>
       <button class="btn primary" id="monSave" style="width:100%;margin-top:8px">Guardar montos</button></li>`;
    $('fijosList').querySelectorAll('.mon-in').forEach(fmtMontoInput);
    $('monSave').onclick = async () => {
      const items = [...$('fijosList').querySelectorAll('.mon-in')].map(i => ({ nombre: i.dataset.n, monto: i.value.trim() ? numOf(i) : '', orig: i.dataset.orig }))
        .filter(x => String(x.monto) !== String(x.orig)).map(({ nombre, monto }) => ({ nombre, monto }));
      if (!items.length) { montosEditing = false; return render(); }
      $('monSave').disabled = true; $('monSave').textContent = 'Guardando…';
      try { applyData(await apiPost({ action: 'setFijoMes', mes: M.key, items })); montosEditing = false; toast('Montos guardados ✓'); flashNext('r'); render(); }
      catch (e) { toast('No se pudo guardar: ' + (e.message || e)); $('monSave').disabled = false; $('monSave').textContent = 'Guardar montos'; }
    };
    return;
  }
  if (vencEditing) {
    const V = vencs();
    $('fijosList').innerHTML = M.fijos.map(f => `<li><div class="em">${esc(f.emoji || '•')}</div><div class="n">${esc(f.nombre)}<div class="g">${esc(f.grupo)}</div></div>
      <div><label class="cmp">día </label><input class="inp venc-in" type="number" min="1" max="31" inputmode="numeric" data-n="${esc(f.nombre)}" value="${V[f.nombre] || ''}" placeholder="—"></div></li>`).join('') +
      `<li style="border:0;display:block"><div class="hint">Día del mes en que vence cada pago (1–31). Si el mes es más corto, se usa el último día.</div>
       <button class="btn primary" id="vencSave" style="width:100%;margin-top:8px">Guardar días</button></li>`;
    $('vencSave').onclick = async () => {
      const v = {}; $('fijosList').querySelectorAll('.venc-in').forEach(i => { const n = parseInt(i.value, 10); if (n >= 1 && n <= 31) v[i.dataset.n] = n; });
      $('vencSave').disabled = true;
      try { applyData(await apiPost({ action: 'config', clave: 'vencimientos', valor: v })); vencEditing = false; toast('Días guardados ✓'); render(); }
      catch (e) { toast('No se pudo guardar: ' + (e.message || e)); $('vencSave').disabled = false; }
    };
    return;
  }
  const list = M.fijos.slice().sort((a, b) => (a.grupo > b.grupo ? 1 : a.grupo < b.grupo ? -1 : 0));
  const pend = list.filter(f => f.estado === 'pendiente').length;
  $('fijosCount').textContent = pend ? `${pend} pendiente${pend > 1 ? 's' : ''}` : 'todo al día ✓';
  $('fijosList').innerHTML = list.map(f => `<li>
    <div class="em">${esc(f.emoji || '•')}</div>
    <div class="n">${esc(f.nombre)} ${vencBadge(M, f)}<div class="g">${esc(f.grupo)}${P ? ' · ' + (f.estado === 'pendiente' && prevF[f.nombre] ? `<span class="cmp">ant. <span class="money">${clpShort(prevF[f.nombre])}</span></span>` : cmp(f.total, prevF[f.nombre] ?? 0)) : ''}</div></div>
    <div class="a"><span class="money">${f.total ? clp(f.total) : '—'}</span><br>
      <span class="st ${f.estado}">${f.estado === 'correo' ? '✓ correo' : f.estado === 'manual' ? '✎ manual' : 'pendiente'}</span></div></li>`).join('')
    || '<div class="empty">Sin fijos configurados.</div>';
  $('fijosTotal').innerHTML = clp(M.fijosTotal) + (P ? '<div>' + cmp(M.fijosTotal, P.fijosTotal) + '</div>' : '');
  $('fijosTotal').style.textAlign = 'right';
}

function renderDaily(M) {
  const W = narrow() ? 380 : 640, H = narrow() ? 180 : 200, pl = 44, pr = 8, pt = 10, pb = 24;
  const max = Math.max(...M.daily.map(d => d.total), 1);
  const nice = niceMax(max);
  const bw = (W - pl - pr) / M.nDays;
  const now = new Date();
  const isCur = M.y === now.getFullYear() && M.mo === now.getMonth() + 1;
  let s = '';
  [0, .5, 1].forEach(t => {
    const y = pt + (H - pt - pb) * (1 - t);
    s += `<line class="gridline" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="axis" x="${pl - 6}" y="${y + 3}" text-anchor="end">${clpShort(nice * t)}</text>`;
  });
  M.daily.forEach((d, i) => {
    const h = d.total / nice * (H - pt - pb);
    const x = pl + i * bw;
    const y = H - pb - h;
    const w = Math.max(bw - 2, 1);
    const rr = Math.min(4, w / 2, h);
    if (h > 0) s += `<path class="bar ${isCur && i + 1 === now.getDate() ? 'today' : ''}" d="M${x + 1},${H - pb} V${y + rr} Q${x + 1},${y} ${x + 1 + rr},${y} H${x + 1 + w - rr} Q${x + 1 + w},${y} ${x + 1 + w},${y + rr} V${H - pb} Z"/>`;
    const items = d.items.slice(0, 5).map(m => `${esc(m.desc)} · ${clp(toCLP(m))}`).join('<br>') + (d.items.length > 5 ? `<br>+${d.items.length - 5} más` : '');
    s += `<rect class="hit" x="${x}" y="${pt}" width="${bw}" height="${H - pt}" data-tip="<b>${i + 1} ${MES_C[M.mo - 1]}</b> · <b>${clp(d.total)}</b>${items ? '<br><span style=color:var(--text-secondary)>' + items + '</span>' : ''}"/>`;
    if ((i + 1) % 5 === 0 || i === 0) s += `<text class="axis" x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${i + 1}</text>`;
  });
  const prom = M.randomTotal / (isCur ? now.getDate() : M.nDays);
  $('dailyBars').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gasto diario">${s}</svg>
    <div class="split-note">Promedio diario <span class="money">${clp(prom || 0)}</span> · Variables del mes <span class="money">${clp(M.randomTotal)}</span></div>`;
}

function renderTop(M, P) {
  const top = Object.entries(M.comercios).sort((a, b) => b[1].total - a[1].total).slice(0, 7);
  $('topList').innerHTML = top.map(([n, v]) => `<li><span class="nm" title="${esc(n)}">${esc(n)}</span>
    <span class="ct">${v.n}×</span><span style="text-align:right"><span class="money">${clp(v.total)}</span>${P ? '<br>' + cmp(v.total, (P.comercios[n] || {}).total || 0) : ''}</span></li>`).join('') || '<div class="empty">—</div>';
}

function renderChips(M) {
  const cats = ['Todas', 'Ingresos', ...new Set(M.movs.map(movCat).filter(c => c !== 'Ingresos'))];
  if (!cats.includes(filterCat)) filterCat = 'Todas';
  $('chips').innerHTML = cats.map(c => `<button class="chip ${c === filterCat ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
  $('chips').querySelectorAll('.chip').forEach(b => b.onclick = () => { filterCat = b.dataset.c; movLimit = 40; render(); });
}

// Grupo de un movimiento para los filtros (chips) de Movimientos
const movCat = m => m.fijo ? 'Fijos' : m.cat === 'Ingreso' ? 'Ingresos' : (m.cat || 'Sin categoría');
function renderMovs(M) {
  const q = searchTxt.toLowerCase();
  const list = M.movs.filter(m => {
    const c = movCat(m);
    return (filterCat === 'Todas' || c === filterCat) && (!q || (m.desc + ' ' + m.cat + ' ' + m.sub + ' ' + m.fijo).toLowerCase().includes(q));
  }).sort((a, b) => b.fecha.localeCompare(a.fecha));
  $('movCount').textContent = list.length + ' en el mes';
  if (!list.length) { $('movList').innerHTML = `<div class="empty">${filterCat === 'Ingresos' && !q ? 'Sin ingresos registrados este mes. Regístralos con el botón +.' : 'No hay movimientos con ese filtro.'}</div>`; return; }
  let html = '', lastDay = '';
  const shown = list.slice(0, movLimit);
  const dayTotals = {};
  const soloIng = filterCat === 'Ingresos';
  list.forEach(m => { const d = m.fecha.slice(0, 10); if (soloIng ? m.cat === 'Ingreso' : !NO_GASTO.includes(m.cat)) dayTotals[d] = (dayTotals[d] || 0) + toCLP(m); });
  shown.forEach(m => {
    const d = m.fecha.slice(0, 10);
    if (d !== lastDay) {
      const dt = new Date(d + 'T12:00');
      html += `<div class="day-head"><span>${dt.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'short' })}</span><span class="money">${soloIng ? '+' : ''}${clp(dayTotals[d] || 0)}</span></div>`;
      lastDay = d;
    }
    const c = m.fijo ? 'Fijos' : (m.cat || 'Sin categoría');
    const hora = m.fecha.slice(11, 16), medio = m.medio && !['Manual', 'Cuotas'].includes(m.medio) ? m.medio.replace(/^Cuenta corriente$/, 'Cta. cte.') : '';
    const col = m.fijo ? 'var(--s4)' : m.cat === 'Inversión' || m.cat === 'Ingreso' ? 'var(--good)' : colorOf(m.cat);
    // línea gris corta: categoría (o subcategoría) · hora · medio; sin datos repetidos ni horas por defecto
    const meta = [m.fijo ? 'Fijo · ' + m.fijo : (m.sub || c), hora === '00:00' || hora === '12:00' ? '' : hora, medio].filter(Boolean).join(' · ');
    const tag = m.planId ? '<span class="tag">cuota</span>' : m.fuente === 'Manual' ? '<span class="tag">manual</span>' : (!m.cat && !m.fijo) ? '<span class="tag" style="color:var(--warn-t)">sin categoría</span>' : '';
    html += `<div class="mov" data-id="${esc(m.id || '')}" role="button" tabindex="0"><i class="cdot" style="background:${col}"></i>
      <div class="d"><div class="t">${esc(m.desc)}${tag}</div><div class="m">${esc(meta)}</div></div>
      <div class="a money ${m.cat === 'Inversión' || m.cat === 'Ingreso' ? 'inv' : ''}">${m.cat === 'Ingreso' ? '+' : ''}${m.moneda === 'USD' ? 'US$' + m.monto.toLocaleString('es-CL') : clp(m.monto)}</div></div>`;
  });
  if (list.length > movLimit) html += `<button class="more" id="moreBtn">Ver ${Math.min(40, list.length - movLimit)} más</button>`;
  $('movList').innerHTML = html;
  $('movList').querySelectorAll('.mov').forEach(el => el.onclick = () => openMovSheet(el.dataset.id));
  const mb = $('moreBtn'); if (mb) mb.onclick = () => { movLimit += 40; render(); };
}

function renderHist() {
  const last = months.slice(Math.max(0, monthIdx - 5), monthIdx + 1).map(computeMonth);
  const W = 320, H = 170, pl = 40, pr = 6, pt = 10, pb = 22;
  const nice = niceMax(Math.max(...last.map(m => m.gastos), 1));
  const bw = (W - pl - pr) / Math.max(last.length, 1);
  let s = '';
  [0, .5, 1].forEach(t => { const y = pt + (H - pt - pb) * (1 - t);
    s += `<line class="gridline" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="axis" x="${pl - 6}" y="${y + 3}" text-anchor="end">${clpShort(nice * t)}</text>`; });
  last.forEach((m, i) => {
    const h = m.gastos / nice * (H - pt - pb), w = Math.min(bw * .6, 34), x = pl + i * bw + (bw - w) / 2, y = H - pb - h, rr = Math.min(4, h);
    const cur = i === last.length - 1;
    if (h > 0) s += `<path class="bar ${cur ? 'today' : ''}" d="M${x},${H - pb} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${H - pb} Z"/>`;
    s += `<rect class="hit" x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt}" data-tip="<b>${MESES[m.mo - 1]} ${m.y}</b><br>Gastos <b>${clp(m.gastos)}</b><br>Fijos ${clp(m.fijosTotal)} · Variables ${clp(m.randomTotal)}"/>`;
    s += `<text class="axis" x="${pl + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${MES_C[m.mo - 1]}</text>`;
  });
  $('histBars').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gastos de los últimos meses">${s}</svg>`;
}

// "ant. $X ▲12%" (subir gasto = rojo, bajar = verde; invert=true para ingresos/ahorro)
function cmp(cur, prev, invert) {
  if (prev == null) return '';
  if (!prev && !cur) return '';
  if (!prev) return `<span class="cmp">ant. — · <b class="${invert ? 'down' : 'up'}">nuevo</b></span>`;
  const d = (cur - prev) / Math.abs(prev);
  const cls = Math.abs(d) < 0.02 ? 'flat' : ((d > 0) !== !!invert ? 'up' : 'down');
  const arrow = Math.abs(d) < 0.02 ? '＝' : d > 0 ? '▲' : '▼';
  return `<span class="cmp">ant. <span class="money">${clpShort(prev)}</span> · <b class="${cls}">${arrow}${Math.abs(Math.round(d * 100))}%</b></span>`;
}

function niceMax(v) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
