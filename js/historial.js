// Pestaña Historial: tabla, evolución, composición; cambio de pestañas
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== HISTORIAL ======================
const SEL_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s7)'];

function historyModel() {
  let ms = months.map(computeMonth);
  let periods;
  if (hGran === 'anio') {
    const byY = {};
    ms.forEach(m => (byY[m.y] = byY[m.y] || []).push(m));
    periods = Object.keys(byY).sort().map(y => ({ label: y + ' (' + byY[y].length + ' mes' + (byY[y].length > 1 ? 'es' : '') + ', ' + (hAgg === 'avg' ? 'prom. mensual' : 'total') + ')',
      short: y + (byY[y].length < 12 ? ` (${byY[y].length}m)` : ''), ms: byY[y] }));
  } else {
    if (hRange) ms = ms.slice(-hRange);
    const now = new Date();
    periods = ms.map(m => { const cur = m.y === now.getFullYear() && m.mo === now.getMonth() + 1;
      return { label: MESES[m.mo - 1] + ' ' + m.y + (cur ? ' (en curso)' : ''), short: MES_C[m.mo - 1] + (ms.some(x => x.y !== m.y) ? " '" + String(m.y).slice(2) : '') + (cur ? '*' : ''), ms: [m] }; });
  }
  const sum = (p, f) => p.ms.reduce((s, m) => s + f(m), 0) / (hGran === 'anio' && hAgg === 'avg' && p.ms.length ? p.ms.length : 1);

  // filas
  const fijosNames = [], fijoInfo = {};
  ms.forEach(m => m.fijos.forEach(f => { if (!fijoInfo[f.nombre]) { fijoInfo[f.nombre] = f; fijosNames.push(f.nombre); } }));
  fijosNames.sort((a, b) => (fijoInfo[a].grupo + a).localeCompare(fijoInfo[b].grupo + b));
  const catNames = [...new Set(ms.flatMap(m => Object.keys(m.catsRandom)))]
    .sort((a, b) => sum({ ms }, m => m.catsRandom[b] || 0) - sum({ ms }, m => m.catsRandom[a] || 0));

  const groups = [
    { name: 'Resumen', rows: [
      { id: 'tot:Gastos totales', name: 'Gastos totales', f: m => m.gastos, tot: true },
      { id: 'tot:Fijos', name: 'Fijos', f: m => m.fijosTotal },
      { id: 'tot:Variables', name: 'Variables', f: m => m.randomTotal },
      { id: 'tot:Ingresos', name: 'Ingresos líquidos', f: m => m.ingresos, inv: true },
      { id: 'tot:Invertido', name: 'Invertido', f: m => m.inversion, inv: true },
      { id: 'tot:Sobrante', name: 'Sobrante', f: m => m.sobrante, inv: true },
    ]},
    { name: 'Pagos fijos', rows: fijosNames.map(n => ({ id: 'fijo:' + n, name: (fijoInfo[n].emoji ? fijoInfo[n].emoji + ' ' : '') + n,
        f: m => (m.fijos.find(f => f.nombre === n) || { total: 0 }).total })) },
    { name: 'Categorías variables', rows: catNames.map(c => ({ id: 'cat:' + c, name: c, dot: colorOf(c),
        f: m => m.catsRandom[c] || 0 })) },
  ];
  groups.forEach(g => g.rows.forEach(r => { r.vals = periods.map(p => sum(p, r.f)); }));
  return { periods, groups, rowsById: Object.fromEntries(groups.flatMap(g => g.rows).map(r => [r.id, r])), ms };
}

function renderHistory() {
  const H = historyModel();
  hSel = hSel.filter(id => H.rowsById[id]);
  if (!hSel.length) hSel = ['tot:Gastos totales'];
  renderHistLine(H);
  renderHistStack(H);
  renderHistTable(H);
}

// Un gráfico por serie seleccionada (cada uno con su propia escala → se ve la fluctuación real)
function renderHistLine(H) {
  const P = H.periods, n = P.length;
  const series = hSel.map((id, i) => ({ r: H.rowsById[id], c: SEL_COLORS[i] }));
  $('selLegend').innerHTML = series.map(s => `<span class="chip" data-id="${esc(s.r.id)}"><i class="dot" style="background:${s.c}"></i>${esc(s.r.name)}${hSel.length > 1 ? ' ✕' : ''}</span>`).join('');
  $('selLegend').querySelectorAll('.chip').forEach(c => c.onclick = () => { if (hSel.length > 1) { hSel = hSel.filter(x => x !== c.dataset.id); renderHistory(); } });
  if (!n) { $('lineChart').innerHTML = '<div class="empty">Aún no hay meses.</div>'; return; }
  const one = series.length === 1;
  const W = one && !narrow() ? 760 : 380, Ht = one && !narrow() ? 220 : 170, pl = 48, pr = 14, pt = 26, pb = 22;
  $('lineChart').innerHTML = `<div class="multi" style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(${one ? 260 : 300}px,1fr))">` +
    series.map(se => {
      const v = se.r.vals;
      const mn = Math.min(0, ...v), mx = niceMax(Math.max(...v.map(Math.abs), 1));
      const X = i => n === 1 ? (pl + W - pr) / 2 : pl + i * (W - pl - pr) / (n - 1);
      const Y = x => pt + (Ht - pt - pb) * (1 - (x - mn) / (mx - mn || 1));
      const nz = v.filter(x => x), avg = nz.length ? nz.reduce((a, b) => a + b, 0) / nz.length : 0;
      let s = `<text x="0" y="13" font-size="12.5" font-weight="600" fill="var(--text-primary)">${esc(se.r.name)}</text>
        <text x="${W}" y="13" font-size="11" text-anchor="end" fill="var(--text-muted)">prom. <tspan class="money">${clpShort(avg)}</tspan></text>`;
      [0, .5, 1].forEach(t => { const val = mn + (mx - mn) * t, y = Y(val);
        s += `<line class="gridline" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="axis" x="${pl - 6}" y="${y + 3}" text-anchor="end">${clpShort(val)}</text>`; });
      if (avg) s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(avg)}" y2="${Y(avg)}" stroke="${se.c}" stroke-opacity=".35" stroke-dasharray="4 4"/>`;
      const step = Math.ceil(n / (one ? 12 : 6));
      P.forEach((p, i) => { if (i % step === 0 || i === n - 1) s += `<text class="axis" x="${X(i)}" y="${Ht - 6}" text-anchor="middle">${esc(p.short)}</text>`; });
      s += `<path d="${v.map((x, i) => (i ? 'L' : 'M') + X(i) + ',' + Y(x)).join(' ')} L${X(n - 1)},${Y(mn)} L${X(0)},${Y(mn)} Z" fill="${se.c}" fill-opacity=".08"/>`;
      s += `<path class="line" stroke="${se.c}" d="${v.map((x, i) => (i ? 'L' : 'M') + X(i) + ',' + Y(x)).join(' ')}"/>`;
      v.forEach((x, i) => { s += `<circle class="pt" cx="${X(i)}" cy="${Y(x)}" r="${n > 18 ? 2.5 : 4}" fill="${se.c}"/>`; });
      const half = n === 1 ? (W - pl - pr) / 2 : (W - pl - pr) / (n - 1) / 2;
      P.forEach((p, i) => {
        s += `<rect class="hit" x="${X(i) - half}" y="${pt}" width="${half * 2}" height="${Ht - pt - pb}"
          data-tip="<b>${esc(p.label)}</b><br>${esc(se.r.name)}: <b>${clp(v[i])}</b>${i ? '<br>' + cmp(v[i], v[i - 1], se.r.inv).replace(/"/g, '&quot;') : ''}${avg ? '<br><span style=color:var(--text-muted)>vs promedio ' + (v[i] >= avg ? '+' : '') + Math.round((v[i] - avg) / Math.abs(avg) * 100) + '%</span>' : ''}"/>`;
      });
      return `<svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="${esc(se.r.name)}">${s}</svg>`;
    }).join('') + '</div>';
}

function renderHistStack(H) {
  const P = H.periods, n = P.length;
  if (!n) { $('stackChart').innerHTML = ''; $('stackLegend').innerHTML = ''; return; }
  // categorías (grupos fijos + variables), color fijo por entidad; resto → Otros
  const keys = [...new Set(H.periods.flatMap(p => p.ms.flatMap(m => Object.keys(m.cats))).filter(hasColor)), 'Otros'];
  const data = P.map(p => {
    const o = {}; keys.forEach(k => o[k] = 0);
    p.ms.forEach(m => Object.entries(m.cats).forEach(([c, v]) => { o[hasColor(c) ? c : 'Otros'] += v; }));
    return o;
  });
  const used = keys.filter(k => data.some(d => d[k] > 0));
  const W = narrow() ? 380 : 760, Ht = narrow() ? 220 : 240, pl = 44, pr = 8, pt = 12, pb = 26;
  const mx = niceMax(Math.max(...data.map(d => used.reduce((s, k) => s + d[k], 0)), 1));
  const bw = (W - pl - pr) / n, w = Math.min(bw * .62, 46);
  const Y = v => (Ht - pt - pb) * v / mx;
  let s = '';
  [0, .5, 1].forEach(t => { const y = pt + (Ht - pt - pb) * (1 - t);
    s += `<line class="gridline" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="axis" x="${pl - 6}" y="${y + 3}" text-anchor="end">${clpShort(mx * t)}</text>`; });
  const step = Math.ceil(n / 12);
  data.forEach((d, i) => {
    const x = pl + i * bw + (bw - w) / 2;
    let base = Ht - pb;
    const tot = used.reduce((s2, k) => s2 + d[k], 0);
    used.forEach(k => {
      const h = Y(d[k]); if (h <= 0) return;
      const gap = h > 3 ? 2 : 0;
      s += `<rect class="stk" x="${x}" y="${base - h + gap}" width="${w}" height="${Math.max(h - gap, .5)}" rx="2" fill="${k === 'Otros' ? 'var(--s-other)' : colorOf(k)}"
        data-tip="<b>${esc(P[i].label)}</b><br>${esc(k)}: <b>${clp(d[k])}</b> · ${pct(d[k] / (tot || 1))}${i ? '<br>' + cmp(d[k], data[i - 1][k]).replace(/"/g, '&quot;') : ''}"/>`;
      base -= h;
    });
    if (i % step === 0 || i === n - 1) s += `<text class="axis" x="${x + w / 2}" y="${Ht - 8}" text-anchor="middle">${esc(P[i].short)}</text>`;
  });
  $('stackChart').innerHTML = `<svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Composición del gasto">${s}</svg>`;
  $('stackLegend').innerHTML = used.map(k => `<span><i class="dot" style="background:${k === 'Otros' ? 'var(--s-other)' : colorOf(k)}"></i>${esc(k)}</span>`).join('');
}

function sparkline(vals, color) {
  const w = 70, h = 20, n = vals.length;
  if (n < 2) return '';
  const mx = Math.max(...vals), mn = Math.min(...vals), r = mx - mn || 1;
  const pts = vals.map((v, i) => `${(i / (n - 1) * (w - 4) + 2).toFixed(1)},${(h - 2 - (v - mn) / r * (h - 4)).toFixed(1)}`).join(' ');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
}

function renderHistTable(H) {
  const P = H.periods;
  if (!P.length) { $('histTable').innerHTML = '<div class="empty">Aún no hay datos.</div>'; return; }
  let h = `<table class="hist"><thead><tr><th class="c0">Concepto</th>${P.map(p => `<th>${esc(p.short)}</th>`).join('')}<th>Prom.</th><th>vs ant.</th><th>Tendencia</th></tr></thead><tbody>`;
  H.groups.forEach(g => {
    if (!g.rows.length) return;
    h += `<tr class="grp"><td class="c0">${esc(g.name)}</td><td colspan="${P.length + 3}"></td></tr>`;
    g.rows.forEach(r => {
      const mx = Math.max(...r.vals.map(Math.abs), 1);
      const nz = r.vals.filter(v => v !== 0);
      const avg = nz.length ? nz.reduce((a, b) => a + b, 0) / nz.length : 0;
      const si = hSel.indexOf(r.id);
      const last = r.vals[r.vals.length - 1], prev = r.vals.length > 1 ? r.vals[r.vals.length - 2] : null;
      h += `<tr class="row ${r.tot ? 'tot' : ''} ${si >= 0 ? 'sel' : ''}" data-id="${esc(r.id)}" ${si >= 0 ? `style="--sel-c:${SEL_COLORS[si]}"` : ''}>
        <td class="c0" title="${esc(r.name)}">${r.dot ? `<i class="dot" style="background:${r.dot}"></i>` : ''}${esc(r.name)}</td>
        ${r.vals.map((v, i) => {
          const a = v ? Math.round(Math.abs(v) / mx * 34) : 0;
          return `<td class="money" style="background:color-mix(in srgb, var(--accent) ${a}%, transparent)${v < 0 ? ';color:var(--bad)' : ''}"
            data-tip="<b>${esc(P[i].label)}</b> · ${esc(r.name)}<br><b>${clp(v)}</b>${i ? '<br>' + cmp(v, r.vals[i - 1], r.inv).replace(/"/g, '&quot;') : ''}">${v ? clpShort(v) : '<span style=color:var(--text-muted)>—</span>'}</td>`;
        }).join('')}
        <td class="avg money">${avg ? clpShort(avg) : '—'}</td>
        <td>${prev != null ? cmp(last, prev, r.inv).replace(/ant\. <span class="money">[^<]*<\/span> · /, '') : ''}</td>
        <td>${sparkline(r.vals, si >= 0 ? SEL_COLORS[si] : 'var(--text-secondary)')}</td></tr>`;
    });
  });
  h += '</tbody></table>';
  const wrap = $('histTable');
  wrap.innerHTML = h;
  wrap.scrollLeft = wrap.scrollWidth;
  wrap.querySelectorAll('tr.row').forEach(tr => tr.onclick = () => {
    const id = tr.dataset.id;
    if (hSel.includes(id)) { if (hSel.length > 1) hSel = hSel.filter(x => x !== id); }
    else if (hSel.length === 1 && hSel[0] === 'tot:Gastos totales' && !hSelTouched) { hSel = [id]; }
    else { hSel.push(id); if (hSel.length > 4) hSel.shift(); }
    hSelTouched = true;
    renderHistory();
  });
}

function setView(v) {
  view = v;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.v === v));
  $('viewMes').classList.toggle('hidden', v !== 'mes');
  $('viewHist').classList.toggle('hidden', v !== 'hist');
  $('viewInv').classList.toggle('hidden', v !== 'inv');
  $('viewPat').classList.toggle('hidden', v !== 'pat');
  $('viewPre').classList.toggle('hidden', v !== 'pre');
  $('viewMet').classList.toggle('hidden', v !== 'met');
  if (v === 'met') renderMetas();
  if (v === 'hist') renderHistory();
  if (v === 'inv') renderInvest();
  if (v === 'pat') renderPatrimonio();
  if (v === 'pre') renderPrestamos();
}
document.querySelectorAll('.tab').forEach(t => t.onclick = () => setView(t.dataset.v));
$('histGran').querySelectorAll('button').forEach(b => b.onclick = () => {
  hGran = b.dataset.g; $('histGran').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  $('histRange').classList.toggle('hidden', hGran !== 'mes'); $('histAgg').classList.toggle('hidden', hGran === 'mes'); renderHistory(); });
$('histAgg').querySelectorAll('button').forEach(b => b.onclick = () => {
  hAgg = b.dataset.a; $('histAgg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderHistory(); });
$('histRange').querySelectorAll('button').forEach(b => b.onclick = () => {
  hRange = Number(b.dataset.r); $('histRange').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderHistory(); });
