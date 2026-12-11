// Pestaña Inversiones
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== INVERSIONES ======================
let invIdx = null, invTipo = 'Aporte';
const TIPO_HELP = {
  'Aporte': 'Plata que pasaste a la inversión este mes.',
  'Retiro': 'Plata que sacaste de la inversión.',
  'Saldo final': 'Lo que dice la app al cierre del mes. Con esto se calcula tu retorno.',
  'Saldo inicial': 'Solo si quieres corregir el inicio. Si no, se usa el saldo final del mes anterior.',
};


// Cuentas que son la misma con distinto nombre (igual que cuentaInv_ en el script)
const cuentaInv = n => /copec/i.test(n || '') ? 'COPEC Pay' : n;

function investModel() {
  (data.inversiones || []).forEach(r => { r.cuenta = r.nombre = cuentaInv(r.cuenta || r.nombre); });
  const regs = (data.inversiones || []).slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!regs.length) return { months: [curKey()], accounts: [], byMonth: { [curKey()]: { accs: {}, tot: emptyTot() } } };
  const accounts = [...new Set(regs.map(r => r.cuenta))];
  const first = keyOf(regs[0].fecha);
  const last = [keyOf(regs[regs.length - 1].fecha), curKey()].sort().pop();
  const months = []; for (let k = first; k <= last; k = monthKeyAdd(k, 1)) months.push(k);

  const byMonth = {}, prevFinal = {}, capital = {}, started = {};
  months.forEach(k => {
    const accs = {}, tot = emptyTot();
    accounts.forEach(a => {
      const rs = regs.filter(r => r.cuenta === a && keyOf(r.fecha) === k);
      const ini = rs.filter(r => r.tipo === 'Saldo inicial').pop();
      const fin = rs.filter(r => r.tipo === 'Saldo final').pop();
      const aportes = rs.filter(r => r.tipo === 'Aporte').reduce((s, r) => s + r.monto, 0);
      const retiros = rs.filter(r => r.tipo === 'Retiro').reduce((s, r) => s + r.monto, 0);
      if (!started[a] && !rs.length) return;
      const inicio = ini ? ini.monto : (prevFinal[a] || 0);
      if (!started[a]) { started[a] = true; capital[a] = inicio; }
      else if (ini && prevFinal[a] != null) { /* corrección de inicio: no cambia capital */ }
      capital[a] += aportes - retiros;
      const est = !fin;
      const final = fin ? fin.monto : inicio + aportes - retiros;
      const retorno = est ? null : final - inicio - aportes + retiros;
      const base = inicio + aportes;
      accs[a] = { inicio, aportes, retiros, final, est, retorno, pct: retorno != null && base ? retorno / base : null,
                  capital: capital[a], regs: rs, iniManual: !!ini };
      prevFinal[a] = final;
      tot.inicio += inicio; tot.aportes += aportes; tot.retiros += retiros; tot.final += final; tot.capital += capital[a];
      if (retorno != null) { tot.retorno += retorno; tot.baseRet += base; tot.conRet++; }
      if (est) tot.est++;
    });
    tot.pct = tot.baseRet ? tot.retorno / tot.baseRet : null;
    tot.acum = tot.final - tot.capital;
    byMonth[k] = { accs, tot };
  });
  return { months, accounts, byMonth };
}
function emptyTot() { return { inicio: 0, aportes: 0, retiros: 0, final: 0, capital: 0, retorno: 0, baseRet: 0, conRet: 0, est: 0, pct: null, acum: 0 }; }
const pct1 = x => x == null ? '—' : (x > 0 ? '+' : '') + (x * 100).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + '%';
const sign = (v, cls) => v == null ? '—' : `<span class="${cls !== false ? (v > 0 ? 'pos' : v < 0 ? 'negv' : '') : ''}">${v > 0 ? '+' : ''}${clp(v)}</span>`;

function renderInvest() {
  const IM = investModel();
  if (invIdx == null || invIdx >= IM.months.length) invIdx = IM.months.length - 1;
  const k = IM.months[invIdx], B = IM.byMonth[k], Pm = invIdx > 0 ? IM.byMonth[IM.months[invIdx - 1]] : null;
  const [y, mo] = k.split('-').map(Number);
  $('invMonthLabel').textContent = MESES[mo - 1] + ' ' + y;
  $('invPrev').disabled = invIdx === 0; $('invNext').disabled = invIdx === IM.months.length - 1;
  const T = B.tot;

  $('invKpis').innerHTML = [
    { l: 'Patrimonio', v: `<span data-anim="invPat" data-val="${T.final}">${clp(T.final)}</span>`, s: (T.est ? `${T.est} cuenta${T.est > 1 ? 's' : ''} sin saldo final` : 'Saldo final del mes') + (Pm ? '<br>' + cmp(T.final, Pm.tot.final, true) : '') },
    { l: 'Aportado este mes', v: clp(T.aportes - T.retiros), s: T.retiros ? `Aportes ${clpShort(T.aportes)} · retiros ${clpShort(T.retiros)}` : 'Aportes − retiros' },
    { l: 'Retorno del mes', v: T.conRet ? sign(T.retorno) : '—', s: T.conRet ? pct1(T.pct) + ' sobre lo invertido' : 'Falta el saldo final' },
    { l: 'Retorno acumulado', v: sign(T.acum), s: `Capital aportado ${clpShort(T.capital)}` + (T.capital ? ' · ' + pct1(T.acum / T.capital) : '') },
  ].map(x => `<div class="kpi"><div class="l">${x.l}</div><div class="v money">${x.v}</div><div class="s">${x.s}</div></div>`).join('');

  // cuentas
  $('invAccSub').textContent = IM.accounts.length ? '' : 'aún sin registros';
  $('invAccs').innerHTML = IM.accounts.filter(a => B.accs[a]).map(a => {
    const c = B.accs[a], pc = Pm && Pm.accs[a];
    return `<div class="acc">
      <div class="acc-h"><b>${esc(a)}</b>${c.est ? '<span class="est">estimado</span>' : `<span class="${c.retorno >= 0 ? 'pos' : 'negv'}" style="font-size:13px;font-weight:600">${pct1(c.pct)}</span>`}</div>
      <div class="acc-row"><span>Inicio${c.iniManual ? ' ✎' : ''}</span><span class="money">${clp(c.inicio)}</span></div>
      <div class="acc-row"><span>Aportes</span><span class="money">${c.aportes ? '+' + clp(c.aportes) : '—'}</span></div>
      ${c.retiros ? `<div class="acc-row"><span>Retiros</span><span class="money">−${clp(c.retiros)}</span></div>` : ''}
      <div class="acc-row"><span>Retorno</span><span class="money">${sign(c.retorno)}</span></div>
      <div class="acc-row big"><span>Final</span><span class="money">${clp(c.final)}</span></div>
      <div class="acc-row"><span>${pc ? cmp(c.final, pc.final, true) : ''}</span><span class="cmp">acum. <span class="money">${sign(c.final - c.capital)}</span></span></div>
    </div>`;
  }).join('') || '<div class="empty">Registra tu primer aporte o saldo inicial en "Registrar".</div>';

  renderInvLine(IM);
  renderInvRet(IM);

  // registros
  const regs = (data.inversiones || []).filter(r => keyOf(r.fecha) === k).sort((a, b) => b.fecha.localeCompare(a.fecha));
  $('invRegCount').textContent = regs.length ? regs.length + '' : '';
  const icon = { 'Aporte': '➕', 'Retiro': '➖', 'Saldo final': '🏁', 'Saldo inicial': '🚩' };
  $('invRegs').innerHTML = regs.map(r => `<div class="reg"><span>${icon[r.tipo] || '•'}</span>
    <div class="d">${esc(r.cuenta)} · ${esc(r.tipo)}<div class="m">${r.fecha.split('-').reverse().join('/')}${r.nota ? ' · ' + esc(r.nota) : ''}</div></div>
    <span class="money">${clp(r.monto)}</span>${/^mv:/.test(r.id)
      ? '<span class="x" title="Viene de un movimiento con categoría Inversión: para quitarlo, cambia su categoría o bórralo en Movimientos" style="cursor:help">🔗</span>'
      : `<button class="x" data-id="${esc(r.id)}" title="Borrar" aria-label="Borrar">✕</button>`}</div>`).join('')
    || '<div class="empty">Sin registros este mes.</div>';
  $('invRegs').querySelectorAll('button.x').forEach(b => b.onclick = () => invDelete(b.dataset.id));

  // tabla
  const ms = IM.months.slice(-12);
  let h = `<table class="hist"><thead><tr><th class="c0">Cuenta</th>${ms.map(m => { const [yy, mm] = m.split('-').map(Number); return `<th>${MES_C[mm - 1]}${ms.some(x => x.slice(0, 4) !== m.slice(0, 4)) ? " '" + String(yy).slice(2) : ''}</th>`; }).join('')}</tr></thead><tbody>`;
  const rowsFor = (name, get) => `<tr class="row"><td class="c0">${esc(name)}</td>${ms.map(m => { const c = get(IM.byMonth[m]); if (!c) return '<td>—</td>';
    return `<td class="money">${clpShort(c.final)}${c.est ? '<span style="color:var(--warn)">*</span>' : ''}<br><span class="cmp ${c.retorno == null ? '' : c.retorno >= 0 ? 'pos' : 'negv'}">${c.retorno == null ? 'sin saldo' : (c.retorno > 0 ? '+' : '') + clpShort(c.retorno)}</span></td>`; }).join('')}</tr>`;
  IM.accounts.forEach(a => h += rowsFor(a, b => b.accs[a]));
  if (IM.accounts.length > 1) h += rowsFor('Total', b => Object.keys(b.accs).length ? { final: b.tot.final, est: b.tot.est, retorno: b.tot.conRet ? b.tot.retorno : null } : null).replace('class="row"', 'class="row tot"');
  h += '</tbody></table><div class="hint">* sin saldo final: se estima como inicio + aportes − retiros (sin retorno).</div>';
  $('invTable').innerHTML = IM.accounts.length ? h : '<div class="empty">—</div>';
  const tw = $('invTable'); tw.scrollLeft = tw.scrollWidth;

  // form
  $('invCuentas').innerHTML = [...new Set(['APV Banco de Chile', 'BTG Pactual', 'Racional', 'Copec Pay', ...IM.accounts])].map(a => `<option value="${esc(a)}">`).join('');
  if (!$('invFecha').value) $('invFecha').value = isoLocal();
  $('invTipoHelp').textContent = TIPO_HELP[invTipo];
}

function renderInvLine(IM) {
  const ks = IM.months.slice(-24), n = ks.length;
  const W = narrow() ? 380 : 760, Ht = 220, pl = 48, pr = 14, pt = 12, pb = 24;
  const fin = ks.map(k => IM.byMonth[k].tot.final), cap = ks.map(k => IM.byMonth[k].tot.capital);
  const mx = niceMax(Math.max(...fin, ...cap, 1));
  const X = i => n === 1 ? (pl + W - pr) / 2 : pl + i * (W - pl - pr) / (n - 1);
  const Y = v => pt + (Ht - pt - pb) * (1 - v / mx);
  let s = '';
  [0, .5, 1].forEach(t => { const y = Y(mx * t); s += `<line class="gridline" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="axis" x="${pl - 6}" y="${y + 3}" text-anchor="end">${clpShort(mx * t)}</text>`; });
  const step = Math.ceil(n / (narrow() ? 6 : 12));
  ks.forEach((k, i) => { if (i % step === 0 || i === n - 1) s += `<text class="axis" x="${X(i)}" y="${Ht - 6}" text-anchor="middle">${MES_C[Number(k.slice(5)) - 1]}</text>`; });
  const path = v => v.map((x, i) => (i ? 'L' : 'M') + X(i) + ',' + Y(x)).join(' ');
  s += `<path d="${path(fin)} L${X(n - 1)},${Y(0)} L${X(0)},${Y(0)} Z" fill="var(--s1)" fill-opacity=".08"/>`;
  s += `<path class="line" stroke="var(--text-secondary)" stroke-dasharray="5 4" d="${path(cap)}"/>`;
  s += `<path class="line" stroke="var(--s1)" d="${path(fin)}"/>`;
  fin.forEach((v, i) => s += `<circle class="pt" cx="${X(i)}" cy="${Y(v)}" r="${n > 18 ? 2.5 : 4}" fill="var(--s1)"/>`);
  const half = n === 1 ? (W - pl - pr) / 2 : (W - pl - pr) / (n - 1) / 2;
  ks.forEach((k, i) => { const T = IM.byMonth[k].tot; const [yy, mm] = k.split('-').map(Number);
    s += `<rect class="hit" x="${X(i) - half}" y="${pt}" width="${half * 2}" height="${Ht - pt - pb}" data-tip="<b>${MESES[mm - 1]} ${yy}</b><br>Patrimonio <b>${clp(T.final)}</b><br>Capital aportado ${clp(T.capital)}<br>Retorno acumulado <b>${(T.acum > 0 ? '+' : '') + clp(T.acum)}</b>"/>`; });
  $('invLine').innerHTML = n ? `<svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Patrimonio vs capital">${s}</svg>` : '';
}

function renderInvRet(IM) {
  const ks = IM.months.slice(-12), n = ks.length;
  const vals = ks.map(k => IM.byMonth[k].tot.conRet ? IM.byMonth[k].tot.retorno : null);
  const W = 380, Ht = 200, pl = 48, pr = 8, pt = 12, pb = 24;
  const mxA = niceMax(Math.max(...vals.map(v => Math.abs(v || 0)), 1));
  const hasNeg = vals.some(v => v < 0);
  const mn = hasNeg ? -mxA : 0, mx = mxA;
  const Y = v => pt + (Ht - pt - pb) * (1 - (v - mn) / (mx - mn));
  const bw = (W - pl - pr) / n, w = Math.min(bw * .6, 28);
  let s = '';
  (hasNeg ? [-1, 0, 1] : [0, .5, 1]).forEach(t => { const v = mxA * t, y = Y(v); s += `<line class="gridline" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text class="axis" x="${pl - 6}" y="${y + 3}" text-anchor="end">${clpShort(v)}</text>`; });
  vals.forEach((v, i) => {
    const x = pl + i * bw + (bw - w) / 2, [yy, mm] = ks[i].split('-').map(Number);
    if (v != null && v !== 0) { const y0 = Y(0), y1 = Y(v); s += `<rect x="${x}" y="${Math.min(y0, y1)}" width="${w}" height="${Math.abs(y1 - y0)}" rx="3" fill="${v >= 0 ? 'var(--good)' : 'var(--bad)'}"/>`; }
    if (v == null) s += `<text x="${x + w / 2}" y="${Y(0) - 4}" text-anchor="middle" font-size="10" fill="var(--text-muted)">·</text>`;
    s += `<rect class="hit" x="${pl + i * bw}" y="${pt}" width="${bw}" height="${Ht - pt - pb}" data-tip="<b>${MESES[mm - 1]} ${yy}</b><br>${v == null ? 'Sin saldo final' : 'Retorno <b>' + (v > 0 ? '+' : '') + clp(v) + '</b> · ' + pct1(IM.byMonth[ks[i]].tot.pct)}"/>`;
    if (n <= 6 || i % 2 === n % 2 || i === n - 1) s += `<text class="axis" x="${x + w / 2}" y="${Ht - 6}" text-anchor="middle">${MES_C[mm - 1]}</text>`;
  });
  $('invRet').innerHTML = `<svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Retorno mensual">${s}</svg><div class="hint">Verde = ganancia, rojo = pérdida. Sin barra = falta el saldo final.</div>`;
}


async function invSave() {
  const cuenta = $('invCuenta').value.trim();
  const monto = Number(String($('invMonto').value).replace(/[^\d]/g, ''));
  const fecha = $('invFecha').value;
  if (!cuenta) return toast('Escribe la cuenta');
  if (!monto && invTipo !== 'Saldo final') return toast('Escribe el monto');
  if (!fecha) return toast('Elige la fecha');
  const btn = $('invSave'); btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    const r = await apiPost({ action: 'add', tabla: 'Inversiones', item: { fecha, cuenta, nombre: cuenta, tipo: invTipo, monto, nota: $('invNota').value.trim() } });
    applyData(r);
    $('invMonto').value = ''; $('invNota').value = '';
    const IM = investModel(); invIdx = IM.months.indexOf(keyOf(fecha));
    toast(`${invTipo} guardado ✓`); flashNext('b'); render();
  } catch (e) { toast('No se pudo guardar: ' + (e.message || e)); }
  finally { btn.disabled = false; btn.textContent = 'Guardar'; }
}

async function invDelete(id) {
  if (!confirm('¿Borrar este registro?')) return;
  try {
    const r = await apiPost({ action: 'delete', tabla: 'Inversiones', id });
    applyData(r);
    toast('Borrado'); render();
  } catch (e) { toast('No se pudo borrar: ' + (e.message || e)); }
}

$('invTipo').querySelectorAll('button').forEach(b => b.onclick = () => {
  invTipo = b.dataset.t; $('invTipo').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  $('invTipoHelp').textContent = TIPO_HELP[invTipo]; });
['invMonto', 'patMonto', 'preMonto'].forEach(id => $(id).addEventListener('input', e => { const d = e.target.value.replace(/[^\d]/g, ''); e.target.value = d ? Number(d).toLocaleString('es-CL') : ''; }));
const readMonto = id => Number(String($(id).value).replace(/[^\d]/g, ''));
$('invSave').onclick = invSave;
$('invPrev').onclick = () => { invIdx--; renderInvest(); };
$('invNext').onclick = () => { invIdx++; renderInvest(); };
