// Proyección a fin de mes y presupuestos por categoría
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== PROYECCIÓN FIN DE MES ======================
function isCurrent(M) { const n = new Date(); return M.y === n.getFullYear() && M.mo === n.getMonth() + 1; }
function projection(M, P) {
  const day = new Date().getDate();
  const prevF = {}; if (P) P.fijos.forEach(f => prevF[f.nombre] = f.total);
  const fijosPend = M.fijos.filter(f => !f.total).reduce((s, f) => s + (prevF[f.nombre] || 0), 0);
  const ritmo = M.randomTotal / Math.max(day, 1);
  const randomProj = ritmo * M.nDays;
  return { day, ritmo, randomProj, fijosPend, fijosProj: M.fijosTotal + fijosPend, total: M.fijosTotal + fijosPend + randomProj };
}
function renderProjection(M, P) {
  if (!isCurrent(M) || !M.random.length) { $('projBox').innerHTML = ''; return; }
  const pr = projection(M, P);
  const queda = M.ingresos ? M.ingresos - pr.total - M.inversion : null;
  $('projBox').innerHTML = `<div class="proj">📈 <b>Proyección al cierre: <span class="money">${clp(pr.total)}</span></b>
    ${P ? ' · ' + cmp(pr.total, P.gastos) : ''}<br>
    Variables a tu ritmo actual (<span class="money">${clpShort(pr.ritmo)}</span>/día): <b class="money">${clp(pr.randomProj)}</b>${pr.fijosPend ? ` · fijos pendientes (según el mes pasado): <b class="money">${clp(pr.fijosPend)}</b>` : ''}
    ${queda != null ? `<br>Te quedarían <b class="money ${queda < 0 ? 'neg' : ''}">${clp(queda)}</b> después de invertir.` : ''}</div>`;
}

// ====================== PRESUPUESTOS ======================
let budEditing = false;
const budgets = () => (data.config && data.config.presupuestos) || {};
function renderBudgets(M) {
  const B = budgets();
  const btn = $('budEditBtn');
  btn.textContent = budEditing ? 'Cancelar' : '✎ Editar topes';
  if (budEditing) {
    const cats = [...new Set(['Comida', 'Transporte', 'Compra', 'MTG', 'Regalo', 'Salud', 'Ropa', 'Casa', 'Vacaciones', 'Otros', 'Sin categoría',
      ...data.movimientos.map(m => m.cat).filter(c => c && !NO_GASTO.includes(c)), ...Object.keys(B)])];
    $('budBox').innerHTML = `<div class="bud-edit">${cats.map(c => `<div><label>${esc(c)}</label>
      <input class="inp bud-in" data-c="${esc(c)}" inputmode="numeric" placeholder="sin tope" value="${B[c] ? Number(B[c]).toLocaleString('es-CL') : ''}"></div>`).join('')}</div>
      <div class="hint">Tope mensual de gastos variables por categoría. Deja vacío para no tener tope.</div>
      <button class="btn primary" id="budSave" style="margin-top:12px;width:100%">Guardar topes</button>`;
    $('budBox').querySelectorAll('.bud-in').forEach(i => i.addEventListener('input', e => { const d = e.target.value.replace(/[^\d]/g, ''); e.target.value = d ? Number(d).toLocaleString('es-CL') : ''; }));
    $('budSave').onclick = async () => {
      const v = {}; $('budBox').querySelectorAll('.bud-in').forEach(i => { const n = Number(i.value.replace(/[^\d]/g, '')); if (n) v[i.dataset.c] = n; });
      $('budSave').disabled = true;
      try { const r = await apiPost({ action: 'config', clave: 'presupuestos', valor: v }); applyData(r); budEditing = false; toast('Topes guardados ✓'); render(); }
      catch (e) { toast('No se pudo guardar: ' + (e.message || e)); $('budSave').disabled = false; }
    };
    return;
  }
  const cats = Object.keys(B).filter(c => B[c] > 0);
  if (!cats.length) { $('budBox').innerHTML = '<div class="empty">Sin topes todavía. Toca “✎ Editar topes” para poner un máximo mensual por categoría (ej. Magic, Comida).</div>'; return; }
  const cur = isCurrent(M), day = new Date().getDate();
  const rows = cats.map(c => {
    const gasto = M.catsRandom[c] || 0, tope = B[c], p = gasto / tope;
    const proj = cur ? gasto / Math.max(day, 1) * M.nDays : null;
    const st = p > 1 ? 'bad' : (p >= .8 || (proj && proj > tope)) ? 'warn' : 'ok';
    return { c, gasto, tope, p, proj, st };
  }).sort((a, b) => b.p - a.p);
  const col = { ok: 'var(--good)', warn: 'var(--warn)', bad: 'var(--bad)' }, ico = { ok: '✓', warn: '⚠', bad: '✕' };
  $('budBox').innerHTML = `<div style="display:grid;gap:4px 24px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">` + rows.map(r => `<div class="bud-row">
    <div class="bud-head"><span><i class="dot" style="background:${colorOf(r.c)}"></i>${esc(r.c)}</span><span class="r"><span class="money">${clp(r.gasto)}</span> / <span class="money">${clp(r.tope)}</span></span></div>
    <div class="bud-bar" data-tip="${esc(r.c)}: <b>${clp(r.gasto)}</b> de ${clp(r.tope)} (${pct(r.p)})${r.proj != null ? '<br>Proyección al cierre: ' + clp(r.proj) : ''}">
      <div class="bud-fill" style="width:${Math.min(r.p, 1) * 100}%;background:${col[r.st]}"></div>
      ${r.proj != null && r.proj > r.gasto ? `<div class="bud-proj" style="left:${Math.min(r.proj / r.tope, 1) * 100}%"></div>` : ''}
    </div>
    <div class="bud-note"><b class="${r.st}">${ico[r.st]} ${r.p > 1 ? 'Excedido en <span class="money">' + clp(r.gasto - r.tope) + '</span>' : 'Quedan <span class="money">' + clp(r.tope - r.gasto) + '</span>'}</b>
      ${r.proj != null ? ` · al ritmo actual cierras en <span class="money">${clpShort(r.proj)}</span>${r.proj > r.tope && r.p <= 1 ? ' (te pasarías)' : ''}` : ''}</div></div>`).join('') + '</div>' +
    (cur ? '<div class="hint">La línea punteada es la proyección al cierre del mes según tu ritmo de gasto.</div>' : '');
}
$('budEditBtn').onclick = () => { budEditing = !budEditing; renderBudgets(computeMonth(months[monthIdx])); };
