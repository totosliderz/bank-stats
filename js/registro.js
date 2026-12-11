// Hoja inferior, categorizar movimientos, cuotas y registro rápido
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== HOJA INFERIOR (genérica) ======================
const sheetBg = $('sheetBg');
function openSheet(html) { $('sheet').innerHTML = html; sheetBg.classList.add('open'); document.body.style.overflow = 'hidden'; }
function closeSheet() { sheetBg.classList.remove('open'); document.body.style.overflow = ''; }
sheetBg.addEventListener('click', e => { if (e.target === sheetBg) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
const fmtMontoInput = el => el.addEventListener('input', e => { const d = e.target.value.replace(/[^\d]/g, ''); e.target.value = d ? Number(d).toLocaleString('es-CL') : ''; });
const numOf = el => Number(String(el.value).replace(/[^\d]/g, ''));
const DEFAULT_CATS = ['Comida', 'Transporte', 'Compra', 'MTG', 'Regalo', 'Salud', 'Ropa', 'Casa', 'Vacaciones', 'Otros'];
const ESPECIALES = ['Ingreso', 'Inversión', 'Ignorar'];   // no se editan: el sistema las usa
const catsUsuario = () => ((data.config && Array.isArray(data.config.categorias) && data.config.categorias.length) ? data.config.categorias : DEFAULT_CATS);
const CATS_ALL = () => [...new Set([...catsUsuario(),
  ...(data.movimientos || []).map(m => m.cat).filter(c => c && !NO_GASTO.includes(c)), ...ESPECIALES])];
const catChip = (c, sel) => `<button class="chip ${c === sel ? 'on' : ''}" data-c="${esc(c)}">
    <i class="dot" style="margin:0;background:${c === 'Inversión' || c === 'Ingreso' ? 'var(--good)' : c === 'Ignorar' ? 'var(--text-muted)' : colorOf(c)}"></i>${esc(c)}</button>`;
function catChips(sel) {
  return `<div class="cat-chips" id="shCats">${CATS_ALL().map(c => catChip(c, sel)).join('')}
    <button class="chip add-cat" type="button" title="Nueva categoría">＋ Nueva</button><button class="chip edit-cat" type="button" title="Editar categorías">✎</button></div>`;
}
function fijoSelect(sel) {
  return `<select class="inp" id="shFijo"><option value="">— no es un pago fijo —</option>${(data.fijosConfig || []).map(f => `<option ${f.nombre === sel ? 'selected' : ''} value="${esc(f.nombre)}">${esc(f.emoji || '')} ${esc(f.nombre)}</option>`).join('')}</select>`;
}
function wireCatChips(onPick, reabrir) {
  const box = $('shCats');
  const selChip = b => b.onclick = () => {
    const on = !b.classList.contains('on');
    $('shCats').querySelectorAll('.chip').forEach(x => x.classList.remove('on'));
    if (on) { b.classList.add('on'); $('shFijo').value = ''; }
    onPick && onPick();
  };
  box.querySelectorAll('.chip[data-c]').forEach(selChip);
  // ＋ Nueva: escribe el nombre ahí mismo
  box.querySelector('.add-cat').onclick = () => {
    const add = box.querySelector('.add-cat');
    add.outerHTML = `<span class="q-row" id="newCatRow" style="gap:6px"><input class="inp" id="newCatIn" maxlength="30" placeholder="Nombre" style="width:140px;padding:6px 10px">
      <button class="chip on" id="newCatOk" type="button">✓</button></span>`;
    const ok = async () => {
      const n = $('newCatIn').value.trim(); if (!n) return;
      const existe = CATS_ALL().find(c => c.toLowerCase() === n.toLowerCase());
      if (!existe) {
        try { applyData(await apiPost({ action: 'config', clave: 'categorias', valor: [...catsUsuario(), n] })); }
        catch (e) { return toast('No se pudo guardar: ' + (e.message || e)); }
        $('newCatRow').insertAdjacentHTML('beforebegin', catChip(n, ''));
        selChip(box.querySelector(`.chip[data-c="${CSS.escape(n)}"]`));
        toast('Categoría “' + n + '” creada ✓');
      }
      box.querySelectorAll('.chip[data-c]').forEach(x => x.classList.toggle('on', x.dataset.c === (existe || n)));
      $('shFijo').value = '';
      $('newCatRow').outerHTML = '<button class="chip add-cat" type="button">＋ Nueva</button>';
      wireCatChips(onPick, reabrir); onPick && onPick();
    };
    $('newCatOk').onclick = ok;
    $('newCatIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } if (e.key === 'Escape') { e.stopPropagation(); wireCatChips(onPick, reabrir); } };
    $('newCatIn').focus();
  };
  box.querySelector('.edit-cat').onclick = () => openCatManager(reabrir ? reabrir() : null);   // reabrir() guarda lo escrito antes de salir
  $('shFijo').onchange = () => { if ($('shFijo').value) $('shCats').querySelectorAll('.chip').forEach(x => x.classList.remove('on')); onPick && onPick(); };
}
const pickedCat = () => { const b = $('shCats').querySelector('.chip.on'); return b ? b.dataset.c : ''; };

// misma lógica que el script: el patrón debe empezar al inicio de una palabra
const normTxt = t => String(t).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
function coincide(desc, patron) {
  const d = normTxt(desc);
  return String(patron).split('|').map(normTxt).filter(Boolean)
    .some(p => new RegExp('(^|[^A-Z0-9])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(d));
}

// ====================== CATEGORIZAR UN MOVIMIENTO ======================
function openMovSheet(id) {
  if (id.startsWith('cuota:')) return openPlanSheet(id.split(':')[1]);
  const m = (data.movimientos || []).find(x => x.id === id); if (!m) return;
  const raw = m.original || m.desc;
  const plan = cuotaPlans().find(p => p.mov === m.id);
  openSheet(`<h3>${esc(m.desc)}</h3>
    <div class="sub">${m.fecha.slice(0, 10).split('-').reverse().join('/')} · <span class="money">${m.moneda === 'USD' ? 'US$' + m.monto : clp(m.monto)}</span> · ${esc(m.medio || m.fuente || '')}${m.original ? ' · original: ' + esc(m.original) : ''}</div>
    <label class="l">Categoría</label>${catChips(m.fijo ? '' : m.cat)}
    <label class="l">…o es un pago fijo</label>${fijoSelect(m.fijo)}
    <label class="l">Subcategoría (opcional)</label><input class="inp" id="shSub" value="${esc(m.sub || '')}" placeholder="Supermercado, Delivery…">
    <div class="box">
      <label class="chk"><input type="checkbox" id="shRemember"><span><b>Recordar para este comercio</b><br><span class="cmp">Todos los cargos que contengan este texto quedarán igual.</span></span></label>
      <div id="shRemBox">
        <label class="l">Texto que identifica al comercio</label><input class="inp" id="shPatron" value="${esc(normMerchantKey(raw))}">
        <label class="l">Mostrar como (opcional)</label><input class="inp" id="shAlias" maxlength="80" placeholder="Ej.: Almuerzo hospital" value="${m.original ? esc(m.desc) : ''}">
        <label class="chk"><input type="checkbox" id="shPrev" checked><span>Aplicar también a los anteriores <span class="cmp" id="shPrevN"></span></span></label>
      </div>
    </div>
    <div class="box">
      ${plan ? `<div class="q-row"><span style="flex:1">💳 En <b>${plan.n} cuotas</b> de <span class="money">${clp(Math.round(plan.monto / plan.n))}</span></span><button class="btn" id="shUnplan" style="flex:0 0 auto">Quitar cuotas</button></div>`
        : `<label class="l" style="margin-top:0">¿Fue en cuotas?</label><div class="q-row"><input class="inp" id="shN" type="number" min="2" max="48" inputmode="numeric" placeholder="N° de cuotas" style="flex:1"><button class="btn" id="shPlan" style="flex:0 0 auto">Pasar a cuotas</button></div>
        <div class="hint">El total se reparte en los meses siguientes y este mes solo cuenta la primera cuota.</div>`}
    </div>
    <div class="row-btns"><button class="btn" id="shDel" style="color:var(--bad)">Borrar</button><button class="btn" id="shCancel">Cerrar</button><button class="btn primary" id="shSave">Guardar</button></div>`);
  const upd = () => {
    const pat = $('shPatron').value.trim();
    const n = pat ? (data.movimientos || []).filter(x => x.id !== m.id && coincide(x.original || x.desc, pat)).length : 0;
    $('shPrevN').textContent = pat ? `(${n} más)` : '';
    $('shRemBox').style.display = $('shRemember').checked ? '' : 'none';
  };
  wireCatChips(null, () => () => openMovSheet(id)); $('shPatron').oninput = upd; $('shRemember').onchange = upd; upd();
  $('shCancel').onclick = closeSheet;
  $('shSave').onclick = async () => {
    const cat = pickedCat(), fijo = $('shFijo').value;
    if (!cat && !fijo) return toast('Elige una categoría o un pago fijo');
    const rem = $('shRemember').checked, patron = rem ? $('shPatron').value.trim() : '';
    if (rem && patron.length < 3) return toast('El texto del comercio es muy corto');
    $('shSave').disabled = true;
    try {
      const r = await apiPost({ action: 'categorize', id: m.id, cat: fijo ? '' : cat, sub: $('shSub').value.trim(), fijo,
        patron, alias: rem ? $('shAlias').value.trim() : '', aplicarAnteriores: rem && $('shPrev').checked });
      applyData(r); closeSheet(); toast(r.aplicados ? `Guardado ✓ · ${r.aplicados} movimiento${r.aplicados > 1 ? 's' : ''} actualizados` : 'Guardado ✓'); render();
    } catch (e) { toast('No se pudo guardar: ' + (e.message || e)); $('shSave').disabled = false; }
  };
  if ($('shDel')) $('shDel').onclick = async () => {
    if (!confirm(m.fuente === 'Manual' ? '¿Borrar este gasto?'
      : `¿Borrar este movimiento? Vino automático (${m.fuente}) y no se volverá a importar.`)) return;
    try { applyData(await apiPost({ action: 'deleteMov', id: m.id })); closeSheet(); toast('Borrado'); render(); }
    catch (e) { toast('No se pudo borrar: ' + (e.message || e)); }
  };
  if ($('shPlan')) $('shPlan').onclick = async () => {
    const n = parseInt($('shN').value, 10);
    if (!(n >= 2 && n <= 48)) return toast('Pon entre 2 y 48 cuotas');
    const cat = pickedCat() || m.cat || 'Compra';
    try {
      applyData(await apiPost({ action: 'add', tabla: 'Cuotas', item: { nombre: m.desc, tipo: 'Compra', monto: m.monto, fecha: m.fecha.slice(0, 10),
        nota: JSON.stringify({ n, cat, sub: $('shSub').value.trim(), mov: m.id }) } }));
      closeSheet(); toast(`Repartido en ${n} cuotas ✓`); render();
    } catch (e) { toast('No se pudo guardar: ' + (e.message || e)); }
  };
  if ($('shUnplan')) $('shUnplan').onclick = () => deletePlan(plan.id);
}
function normMerchantKey(d) {
  // primera parte "útil" del texto: sin prefijos de pasarela, números ni sufijos
  const t = normMerchant(d).replace(/^TRANSF\.?\s+/, '');
  return t.split(' ').slice(0, 2).join(' ');
}

// ====================== CUOTAS ======================
async function deletePlan(id) {
  if (!confirm('¿Quitar esta compra en cuotas? Si venía de un correo, el cargo vuelve a contar completo en su mes.')) return;
  try { applyData(await apiPost({ action: 'delete', tabla: 'Cuotas', id })); closeSheet(); toast('Cuotas quitadas'); render(); }
  catch (e) { toast('No se pudo borrar: ' + (e.message || e)); }
}
function planStatus(p, key) {
  const i = (Number(key.slice(0, 4)) - Number(p.fecha.slice(0, 4))) * 12 + Number(key.slice(5, 7)) - Number(p.fecha.slice(5, 7));
  const cuota = Math.round(p.monto / p.n);
  const end = monthKeyAdd(keyOf(p.fecha), p.n - 1);
  return { i, cuota, end, activa: i >= 0 && i < p.n, pagadas: Math.min(Math.max(i + 1, 0), p.n), restante: Math.max(p.n - Math.max(i + 1, 0), 0) * cuota };
}
function openPlanSheet(planId) {
  const p = cuotaPlans().find(x => x.id === planId); if (!p) return;
  const st = planStatus(p, curKey()), [ey, em] = st.end.split('-').map(Number);
  openSheet(`<h3>💳 ${esc(p.nombre)}</h3><div class="sub">Compra del ${p.fecha.split('-').reverse().join('/')} · ${esc(p.cat)}</div>
    <div class="acc-row"><span>Total</span><span class="money">${clp(p.monto)}</span></div>
    <div class="acc-row"><span>Cuotas</span><span>${p.n} × <span class="money">${clp(st.cuota)}</span></span></div>
    <div class="acc-row"><span>Pagadas a hoy</span><span>${st.pagadas} de ${p.n}</span></div>
    <div class="acc-row"><span>Falta</span><span class="money">${clp(st.restante)}</span></div>
    <div class="acc-row"><span>Última cuota</span><span>${MESES[em - 1]} ${ey}</span></div>
    <div class="pbar"><div style="width:${st.pagadas / p.n * 100}%"></div></div>
    <div class="row-btns"><button class="btn" id="plDel" style="color:var(--bad)">Quitar cuotas</button><button class="btn primary" id="plClose">Cerrar</button></div>`);
  $('plClose').onclick = closeSheet; $('plDel').onclick = () => deletePlan(p.id);
}
function renderCuotas(M) {
  const plans = cuotaPlans().map(p => ({ p, st: planStatus(p, M.key) })).filter(x => x.st.activa).sort((a, b) => a.st.end.localeCompare(b.st.end));
  if (!plans.length) { $('cuoBox').innerHTML = '<div class="empty" style="padding:8px 0">Sin compras en cuotas este mes. Toca un movimiento para pasarlo a cuotas, o agrega una nueva.</div>'; return; }
  const esteMes = plans.reduce((s, x) => s + x.st.cuota, 0), futuro = plans.reduce((s, x) => s + x.st.restante, 0);
  $('cuoBox').innerHTML = `<div class="budget-legend" style="margin:0 0 8px">Este mes pagas <b class="money" style="color:var(--text-primary)">&nbsp;${clp(esteMes)}&nbsp;</b> en cuotas · comprometido después: <b class="money" style="color:var(--text-primary)">&nbsp;${clp(futuro)}</b></div>
    <ul class="fijos">${plans.map(({ p, st }) => { const [ey, em] = st.end.split('-').map(Number);
      return `<li class="mov" data-plan="${esc(p.id)}"><div class="em">💳</div><div class="n">${esc(p.nombre)}<div class="g">cuota ${st.i + 1} de ${p.n} · termina ${MES_C[em - 1]} ${ey}</div>
        <div class="pbar" style="max-width:220px"><div style="width:${st.pagadas / p.n * 100}%"></div></div></div>
        <div class="a"><span class="money">${clp(st.cuota)}</span><br><span class="cmp">falta <span class="money">${clpShort(st.restante)}</span></span></div></li>`; }).join('')}</ul>`;
  $('cuoBox').querySelectorAll('[data-plan]').forEach(el => el.onclick = () => openPlanSheet(el.dataset.plan));
}

// ====================== REGISTRO RÁPIDO ======================
function openQuickAdd(opts = {}) {
  const iso = isoLocal();
  let modo = opts.ingreso ? 'ingreso' : 'gasto';
  openSheet(`<div class="tipo-ctl" id="qaModo" style="grid-template-columns:1fr 1fr;margin-bottom:12px">
      <button data-m="gasto">➖ Gasto</button><button data-m="ingreso">➕ Ingreso</button></div>
    <h3 id="qaTitle"></h3><div class="sub" id="qaSub"></div>
    <input class="inp big-amt" id="qaMonto" inputmode="numeric" placeholder="$0" autocomplete="off">
    <label class="l">Descripción</label><input class="inp" id="qaDesc" maxlength="80" list="qaSug" autocomplete="off">
    <datalist id="qaSug">${[...new Set((data.movimientos || []).filter(m => m.fuente === 'Manual').map(m => m.desc))].slice(0, 30).map(d => `<option value="${esc(d)}">`).join('')}</datalist>
    <div id="qaGasto"><label class="l">Categoría</label>${catChips('')}
      <label class="l">…o es un pago fijo</label>${fijoSelect('')}</div>
    <div id="qaIngreso" style="display:none"><label class="l">Tipo de ingreso</label>
      <div class="cat-chips" id="qaTipos">${TIPOS_INGRESO.map((t, i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <div class="hint">Monto <b>líquido</b> (lo que te llegó). Se suma a los ingresos del mes, aparte del sueldo y extras que pones en “Ingresos líquidos”.</div></div>
    <div class="inv-form" style="margin-top:12px"><div><label>Fecha</label><input class="inp" id="qaFecha" type="date" value="${iso}"></div>
      <div id="qaNWrap"><label>Cuotas</label><input class="inp" id="qaN" type="number" min="1" max="48" inputmode="numeric" value="${opts.cuotas || 1}"></div></div>
    <div class="hint" id="qaHint"></div>
    <div class="row-btns"><button class="btn" id="qaCancel">Cancelar</button><button class="btn primary" id="qaSave">Guardar</button></div>`);
  const setModo = m => {
    modo = m;
    $('qaModo').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    const ing = m === 'ingreso';
    $('qaTitle').textContent = ing ? '💰 Registrar ingreso' : opts.cuotas ? '💳 Nueva compra en cuotas' : '➖ Registrar gasto';
    $('qaSub').textContent = ing ? 'Plata que te entró: un trabajo, una transferencia, un reembolso…' : 'Para lo que no llega por correo: Líder, efectivo, Copec Pay…';
    $('qaDesc').placeholder = ing ? 'Ej.: turno clínica, devolución Juan…' : 'Líder, almuerzo, regalo…';
    $('qaGasto').style.display = ing ? 'none' : ''; $('qaIngreso').style.display = ing ? '' : 'none'; $('qaNWrap').style.visibility = ing ? 'hidden' : '';
    $('qaMonto').style.color = ing ? 'var(--good-t)' : '';
    hint();
  };
  $('qaModo').querySelectorAll('button').forEach(b => b.onclick = () => setModo(b.dataset.m));
  $('qaTipos').querySelectorAll('.chip').forEach(b => b.onclick = () => { $('qaTipos').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); });
  fmtMontoInput($('qaMonto'));
  const hint = () => { const n = parseInt($('qaN').value, 10) || 1, v = numOf($('qaMonto'));
    $('qaHint').textContent = modo === 'gasto' && n > 1 ? `${n} cuotas de ${clp(Math.round(v / n))}. Si esta compra también te llega por correo del banco, mejor tócala en Movimientos y usa “Pasar a cuotas”, para no duplicarla.` : ''; };
  $('qaN').oninput = hint; $('qaMonto').addEventListener('input', hint);
  setModo(modo);
  // al escribir una descripción conocida, sugiere su categoría (o el tipo de ingreso)
  $('qaDesc').addEventListener('change', () => {
    const d = $('qaDesc').value.trim(); if (!d) return;
    const prev = (data.movimientos || []).find(m => (normTxt(m.desc) === normTxt(d) || coincide(m.desc, d)) && (m.cat || m.fijo));
    if (prev && prev.cat === 'Ingreso') { setModo('ingreso'); $('qaTipos').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x.dataset.t === prev.sub)); return; }
    const rule = !prev && (data.reglas || []).find(r => coincide(d, r.patron));
    const c = prev ? (prev.fijo ? { fijo: prev.fijo } : { cat: prev.cat }) : rule ? (rule.fijo ? { fijo: rule.fijo } : { cat: rule.cat }) : null;
    if (!c || modo !== 'gasto') return;
    $('shCats').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x.dataset.c === c.cat));
    $('shFijo').value = c.fijo || '';
  });
  const estado = () => ({ ...opts, ingreso: modo === 'ingreso', prefill: { monto: $('qaMonto').value, desc: $('qaDesc').value, fecha: $('qaFecha').value, n: $('qaN').value, cat: pickedCat(), fijo: $('shFijo').value } });
  wireCatChips(null, () => { const st = estado(); return () => openQuickAdd(st); });
  if (opts.prefill) {
    const pf = opts.prefill;
    $('qaMonto').value = pf.monto || ''; $('qaDesc').value = pf.desc || ''; if (pf.fecha) $('qaFecha').value = pf.fecha; if (pf.n) $('qaN').value = pf.n;
    $('shCats').querySelectorAll('.chip[data-c]').forEach(x => x.classList.toggle('on', x.dataset.c === pf.cat)); $('shFijo').value = pf.fijo || ''; hint();
  }
  setTimeout(() => $('qaMonto').focus(), 50);
  $('qaCancel').onclick = closeSheet;
  $('qaSave').onclick = async () => {
    const monto = numOf($('qaMonto')), desc = $('qaDesc').value.trim(), fecha = $('qaFecha').value;
    if (!monto) return toast('Escribe el monto');
    if (!desc) return toast('Escribe una descripción');
    let req, ok;
    if (modo === 'ingreso') {
      const t = $('qaTipos').querySelector('.chip.on');
      req = { action: 'addMov', item: { fecha, desc, monto, cat: 'Ingreso', sub: t ? t.dataset.t : 'Otro ingreso', medio: 'Ingreso' } };
      ok = 'Ingreso guardado ✓';
    } else {
      const n = parseInt($('qaN').value, 10) || 1, cat = pickedCat(), fijo = $('shFijo').value;
      if (!cat && !fijo) return toast('Elige una categoría');
      req = n > 1 ? { action: 'add', tabla: 'Cuotas', item: { nombre: desc, tipo: 'Compra', monto, fecha, nota: JSON.stringify({ n, cat: cat || 'Compra', sub: '' }) } }
                  : { action: 'addMov', item: { fecha, desc, monto, cat: fijo ? '' : cat, fijo } };
      ok = n > 1 ? `Compra en ${n} cuotas guardada ✓` : 'Gasto guardado ✓';
    }
    // ¿Ya existe? mismo monto ±2 días (ej. ya llegó por correo)
    const f0 = new Date(fecha + 'T12:00');
    const dup = (data.movimientos || []).find(m => m.monto === monto && Math.abs(new Date(m.fecha) - f0) <= 2.5 * 864e5);
    if (dup && !confirm(`Ya hay un movimiento de ${clp(monto)} el ${dup.fecha.slice(0, 10).split('-').reverse().join('/')} (“${dup.desc}”).\n¿Registrar este igual?`)) return;
    $('qaSave').disabled = true;
    try { applyData(await apiPost(req)); closeSheet(); toast(ok); flashNext(modo === 'ingreso' ? 'g' : 'r'); render(); }
    catch (e) { toast('No se pudo guardar: ' + (e.message || e)); $('qaSave').disabled = false; }
  };
}
$('fab').onclick = () => openQuickAdd();
$('cuoNew').onclick = () => openQuickAdd({ cuotas: 3 });
