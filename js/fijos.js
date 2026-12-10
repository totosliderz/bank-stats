// Calendario de pagos, tipos de fijos e ingresos del mes
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== CALENDARIO DE PAGOS ======================
let vencEditing = false, montosEditing = false;
const vencs = () => (data.config && data.config.vencimientos) || {};
function dueInfo(M, f) {
  const dia = vencs()[f.nombre]; if (!dia) return null;
  const d = Math.min(dia, M.nDays);
  const now = new Date(), cur = isCurrent(M);
  const past = M.y < now.getFullYear() || (M.y === now.getFullYear() && M.mo < now.getMonth() + 1);
  const today = now.getDate();
  let st, txt;
  if (f.total > 0) { st = 'paid'; txt = '✓ pagado'; }
  else if (past || (cur && d < today)) { st = 'late'; txt = past ? 'no registrado' : `vencido hace ${today - d} día${today - d > 1 ? 's' : ''}`; }
  else if (cur && d === today) { st = 'soon'; txt = 'vence hoy'; }
  else if (cur && d - today <= 5) { st = 'soon'; txt = `vence en ${d - today} día${d - today > 1 ? 's' : ''}`; }
  else { st = ''; txt = `día ${d}`; }
  return { d, st, txt };
}
function vencBadge(M, f) { const i = dueInfo(M, f); return i ? `<span class="vd ${i.st}">📅 ${i.st === 'paid' || i.st === '' ? 'día ' + i.d : i.txt}</span>` : ''; }

function renderCalendar(M, P) {
  const prevF = {}; if (P) P.fijos.forEach(f => prevF[f.nombre] = f.total);
  const items = M.fijos.map(f => ({ f, i: dueInfo(M, f), monto: f.total || prevF[f.nombre] || 0 })).filter(x => x.i);
  if (!items.length) {
    $('calSub').textContent = '';
    $('calGrid').innerHTML = ''; $('calList').innerHTML = '<div class="empty">Toca “📅 Días de pago” en Pagos fijos para poner el día en que vence cada uno.</div>';
    return;
  }
  const pend = items.filter(x => x.i.st !== 'paid');
  $('calSub').innerHTML = pend.length ? `${pend.length} por pagar · <span class="money">${clp(pend.reduce((s, x) => s + x.monto, 0))}</span>` : 'todo pagado ✓';
  const first = (new Date(M.y, M.mo - 1, 1).getDay() + 6) % 7;   // lunes = 0
  const now = new Date(), cur = isCurrent(M);
  let h = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div class="wd">${d}</div>`).join('');
  for (let i = 0; i < first; i++) h += '<div class="day empty"></div>';
  for (let d = 1; d <= M.nDays; d++) {
    const its = items.filter(x => x.i.d === d);
    const worst = its.some(x => x.i.st === 'late') ? 'var(--bad)' : its.some(x => x.i.st === 'soon') ? 'var(--warn)' : its.length && its.every(x => x.i.st === 'paid') ? 'var(--good)' : its.length ? 'var(--text-muted)' : '';
    const tip = its.map(x => `${esc(x.f.emoji || '•')} ${esc(x.f.nombre)}: <b>${clp(x.monto)}</b> · ${x.i.txt}`).join('<br>');
    h += `<div class="day ${cur && d === now.getDate() ? 'today' : ''} ${its.length ? 'has' : ''}" ${its.length ? `data-tip="<b>Día ${d}</b><br>${tip.replace(/"/g, '&quot;')}"` : ''}>
      ${d}${worst ? `<i class="flag" style="background:${worst}"></i>` : ''}<div class="ems">${its.map(x => esc(x.f.emoji || '•')).join('')}</div></div>`;
  }
  $('calGrid').innerHTML = h;
  const order = items.slice().sort((a, b) => (a.i.st === 'paid') - (b.i.st === 'paid') || a.i.d - b.i.d);
  $('calList').innerHTML = `<ul class="fijos">${order.map(x => `<li><div class="em">${esc(x.f.emoji || '•')}</div>
    <div class="n">${esc(x.f.nombre)}<div class="g">día ${x.i.d}${x.f.total ? '' : ' · estimado según mes anterior'}</div></div>
    <div class="a"><span class="money">${x.monto ? clp(x.monto) : '—'}</span><br><span class="vd ${x.i.st}">${x.i.txt}</span></div></li>`).join('')}</ul>`;
}
const rerenderFijos = () => renderFijos(computeMonth(months[monthIdx]), monthIdx > 0 ? computeMonth(months[monthIdx - 1]) : null);
$('fijEditBtn').onclick = () => {
  if (vencEditing || montosEditing) { vencEditing = montosEditing = false; return rerenderFijos(); }
  const M = computeMonth(months[monthIdx]);
  openSheet(`<h3>✎ Pagos fijos</h3><div class="sub">${MESES[M.mo - 1]} ${M.y}</div>
    <div style="display:grid;gap:8px">
      <button class="btn" id="feMontos" style="text-align:left">💲 Montos de este mes<br><span class="cmp">Cuando un fijo cambió de precio (luz, isapre, dividendo…)</span></button>
      <button class="btn" id="feDias" style="text-align:left">📅 Días de pago<br><span class="cmp">Para el calendario y los avisos de vencimiento</span></button>
      <button class="btn" id="feTipos" style="text-align:left">⚙️ Tipos de fijos<br><span class="cmp">Agregar, quitar o renombrar fijos y su monto por defecto</span></button>
    </div><div class="row-btns"><button class="btn" id="feClose">Cerrar</button></div>`);
  $('feClose').onclick = closeSheet;
  $('feMontos').onclick = () => { closeSheet(); montosEditing = true; rerenderFijos(); };
  $('feDias').onclick = () => { closeSheet(); vencEditing = true; rerenderFijos(); };
  $('feTipos').onclick = () => openTiposFijos(M);
};

// ====================== TIPOS DE FIJOS ======================
function openTiposFijos(M) {
  const grupos = [...new Set(['Cuentas', 'Transporte', 'Casa', 'Créditos y Seguros', ...(data.fijosConfig || []).map(f => f.grupo)])];
  const row = f => `<input class="inp ft-emo" maxlength="4" value="${esc(f.emoji || '')}" style="text-align:center">
    <input class="inp ft-nom" maxlength="40" value="${esc(f.nombre || '')}" placeholder="Nombre" data-orig="${esc(f.nombre || '')}">
    <input class="inp ft-gru g-col" list="ftGrupos" value="${esc(f.grupo || 'Cuentas')}">
    <input class="inp ft-mon" inputmode="numeric" placeholder="—" value="${f.manualDefault ? Number(f.manualDefault).toLocaleString('es-CL') : ''}" style="text-align:right">
    <button class="x ft-del" aria-label="Quitar" style="border:0;background:none;color:var(--text-muted);cursor:pointer;font-size:16px">✕</button>`;
  openSheet(`<h3>⚙️ Tipos de fijos</h3>
    <div class="sub">El monto por defecto se copia a cada mes nuevo (para lo que no llega por correo). Puedes cambiarlo mes a mes en “Montos de este mes”.</div>
    <datalist id="ftGrupos">${grupos.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
    <div class="fij-tipos" id="ftGrid"><span class="hd">Ícono</span><span class="hd">Nombre</span><span class="hd g-col">Grupo</span><span class="hd">Monto def.</span><span></span>
      ${(data.fijosConfig || []).map(row).join('')}</div>
    <button class="btn" id="ftAdd" style="width:100%;margin-top:10px">+ Agregar fijo</button>
    <div class="hint">Si renombras un fijo, revisa también sus reglas en la hoja Reglas para que los cargos del correo sigan llegando a él.</div>
    <div class="row-btns"><button class="btn" id="ftCancel">Cancelar</button><button class="btn primary" id="ftSave">Guardar</button></div>`);
  const wire = () => {
    $('ftGrid').querySelectorAll('.ft-mon').forEach(i => { if (!i._w) { fmtMontoInput(i); i._w = 1; } });
    $('ftGrid').querySelectorAll('.ft-del').forEach(b => b.onclick = () => { const i = [...$('ftGrid').children].indexOf(b); for (let k = 0; k < 5; k++) $('ftGrid').children[i - 4].remove(); });
  };
  wire();
  $('ftAdd').onclick = () => { $('ftGrid').insertAdjacentHTML('beforeend', row({ emoji: '💡', grupo: 'Cuentas' })); wire(); $('ftGrid').querySelectorAll('.ft-nom').forEach((x, i, a) => i === a.length - 1 && x.focus()); };
  $('ftCancel').onclick = closeSheet;
  $('ftSave').onclick = async () => {
    const g = $('ftGrid'), noms = g.querySelectorAll('.ft-nom'), emos = g.querySelectorAll('.ft-emo'), grus = g.querySelectorAll('.ft-gru'), mons = g.querySelectorAll('.ft-mon');
    const lista = [...noms].map((n, i) => ({ nombre: n.value.trim(), emoji: emos[i].value.trim(), grupo: grus[i].value.trim() || 'Cuentas', montoDefault: mons[i].value.trim() ? numOf(mons[i]) : '' })).filter(f => f.nombre);
    if (!lista.length) return toast('Deja al menos un fijo');
    if (new Set(lista.map(f => f.nombre.toUpperCase())).size !== lista.length) return toast('Hay nombres repetidos');
    $('ftSave').disabled = true; $('ftSave').textContent = 'Guardando…';
    try { applyData(await apiPost({ action: 'saveFijos', mes: M.key, lista })); closeSheet(); toast('Fijos actualizados ✓'); render(); }
    catch (e) { toast('No se pudo guardar: ' + (e.message || e)); $('ftSave').disabled = false; $('ftSave').textContent = 'Guardar'; }
  };
}

// ====================== INGRESOS DEL MES ======================
function openIngresos(M) {
  const ing = (M.info && M.info.ingresos) || {};
  const F = (data.factorLiquido || 0.8475);
  openSheet(`<h3>💰 Ingresos de ${MESES[M.mo - 1]} ${M.y}</h3><div class="sub">Montos <b>brutos</b>; el líquido se calcula con la retención (× ${String(F).replace('.', ',')}).</div>
    <label class="l">Sueldo / Month (bruto)</label><input class="inp" id="inMonth" inputmode="numeric" value="${ing.brutoMonth ? Number(ing.brutoMonth).toLocaleString('es-CL') : ''}" placeholder="0">
    <label class="l">Extras: turnos, boletas, etc. (bruto)</label><input class="inp" id="inExtra" inputmode="numeric" value="${ing.brutoExtra ? Number(ing.brutoExtra).toLocaleString('es-CL') : ''}" placeholder="0">
    <div class="box" id="inPrev"></div>
    <div class="row-btns"><button class="btn" id="inCancel">Cancelar</button><button class="btn primary" id="inSave">Guardar</button></div>`);
  const prev = () => { const a = numOf($('inMonth')), b = numOf($('inExtra'));
    $('inPrev').innerHTML = `Líquido total: <b class="money">${clp((a + b) * F)}</b>${(M.info && M.info.ingresos.total) ? ` <span class="cmp">(antes ${clp(M.info.ingresos.total)})</span>` : ''}`; };
  ['inMonth', 'inExtra'].forEach(id => { fmtMontoInput($(id)); $(id).addEventListener('input', prev); }); prev();
  $('inCancel').onclick = closeSheet;
  $('inSave').onclick = async () => {
    $('inSave').disabled = true; $('inSave').textContent = 'Guardando…';
    try {
      applyData(await apiPost({ action: 'setIngresos', mes: M.key, month: $('inMonth').value.trim() ? numOf($('inMonth')) : '', extra: $('inExtra').value.trim() ? numOf($('inExtra')) : '' }));
      closeSheet(); toast('Ingresos guardados ✓'); flashNext('g'); render();
    } catch (e) { toast('No se pudo guardar: ' + (e.message || e)); $('inSave').disabled = false; $('inSave').textContent = 'Guardar'; }
  };
}
