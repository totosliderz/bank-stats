// Detector de cargos que suben
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== DETECTOR DE CARGOS QUE SUBEN ======================
const normMerchant = d => String(d).toUpperCase().replace(/^MERPAGO\*|^DL\*|^PAYPAL \*/, '').replace(/\s*\(USD\)$/, '')
  .replace(/[0-9#*]+/g, ' ').replace(/\s+/g, ' ').trim();
function detectIncreases(M) {
  const idx = months.indexOf(M.key);
  const prevMs = months.slice(Math.max(0, idx - 3), idx).map(computeMonth);
  const P = prevMs[prevMs.length - 1];
  const out = [];
  // 1) fijos (dividendo, luz, isapre…) vs mes anterior
  if (P) {
    const prevF = {}; P.fijos.forEach(f => prevF[f.nombre] = f.total);
    M.fijos.forEach(f => {
      const pv = prevF[f.nombre];
      if (f.total > 0 && pv > 0) {
        const d = f.total - pv;
        if (d / pv > 0.08 && d >= 1000) out.push({ nombre: (f.emoji ? f.emoji + ' ' : '') + f.nombre, tipo: 'Fijo', prev: pv, cur: f.total, d, p: d / pv, hist: prevMs.map(m => (m.fijos.find(x => x.nombre === f.nombre) || {}).total || 0) });
      }
    });
  }
  // 2) cargos recurrentes detectados solos (1 cargo al mes, mismo comercio, ≥2 de los 3 meses anteriores)
  const byM = ms => { const o = {}; ms.movs.filter(m => !m.fijo && !NO_GASTO.includes(m.cat)).forEach(m => { const k = normMerchant(m.desc); (o[k] = o[k] || []).push(toCLP(m)); }); return o; };
  const cur = byM(M), prevs = prevMs.map(byM);
  let monitored = 0;
  Object.entries(cur).forEach(([k, arr]) => {
    if (arr.length !== 1 || k.length < 3) return;
    const hist = prevs.map(o => o[k] && o[k].length === 1 ? o[k][0] : null);
    const seen = hist.filter(v => v != null);
    if (seen.length < 2) return;
    // parecido entre sí (suscripción): variación < 25%
    const mn = Math.min(...seen), mx = Math.max(...seen);
    if (mx / mn > 1.25) return;
    monitored++;
    const pv = seen[seen.length - 1], c = arr[0], d = c - pv;
    if (d / pv > 0.05 && d >= 500) out.push({ nombre: k, tipo: 'Recurrente', prev: pv, cur: c, d, p: d / pv, hist: hist.map(v => v || 0) });
  });
  return { list: out.sort((a, b) => b.d - a.d), monitored, nFijos: M.fijos.filter(f => f.total > 0).length };
}
function renderAlerts(M) {
  const R = detectIncreases(M);
  $('alertBadge').innerHTML = R.list.length ? `<span class="badge">${R.list.length} alerta${R.list.length > 1 ? 's' : ''}</span>` : '<span class="badge ok">✓ todo normal</span>';
  $('alertBox').innerHTML = R.list.length ? R.list.map(a => `<div class="alert">
      <div class="ic ${a.p < .15 ? 'warn' : ''}">▲</div>
      <div class="d">${esc(a.nombre)}<div class="m">${a.tipo === 'Fijo' ? 'Pago fijo' : 'Cargo recurrente detectado'} · antes <span class="money">${clp(a.prev)}</span></div></div>
      ${sparkline(a.hist.concat(a.cur), 'var(--text-secondary)')}
      <div class="a"><span class="money">${clp(a.cur)}</span><br><span class="cmp"><b class="up">+${Math.round(a.p * 100)}%</b> · <span class="money">+${clpShort(a.d)}</span>${a.tipo === 'Recurrente' ? ' · <span class="money">' + clpShort(a.d * 12) + '</span>/año' : ''}</span></div></div>`).join('')
    : `<div class="empty" style="padding:10px 0">Ningún cargo subió este mes. Revisando ${R.nFijos} fijos${R.monitored ? ` y ${R.monitored} cargo${R.monitored > 1 ? 's' : ''} recurrente${R.monitored > 1 ? 's' : ''}` : ''}.</div>`;
}
