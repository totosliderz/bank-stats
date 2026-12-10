// Administrar categorías
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== ADMINISTRAR CATEGORÍAS ======================
function openCatManager(volver) {
  const usadas = {}; (data.movimientos || []).forEach(m => { if (m.cat) usadas[m.cat] = (usadas[m.cat] || 0) + 1; });
  const fila = c => `<div class="q-row cm-row" style="margin-bottom:6px"><i class="dot" style="margin:0;background:${colorOf(c)}"></i>
    <input class="inp cm-in" maxlength="30" value="${esc(c)}" data-orig="${esc(c)}" style="flex:1">
    <span class="cmp" style="width:54px;text-align:right">${usadas[c] ? usadas[c] + ' mov.' : ''}</span>
    <button class="x cm-del" type="button" aria-label="Quitar" style="border:0;background:none;color:var(--text-muted);cursor:pointer;font-size:16px">✕</button></div>`;
  openSheet(`<h3>🏷️ Categorías</h3><div class="sub">Renombrar cambia también los movimientos, reglas y topes que ya la usan. Quitar una solo la saca de la lista (los movimientos la conservan).</div>
    <div id="cmList">${catsUsuario().map(fila).join('')}</div>
    <button class="btn" id="cmAdd" style="width:100%;margin-top:6px">＋ Agregar categoría</button>
    <div class="hint">“Ingreso”, “Inversión” e “Ignorar” son del sistema y no se editan.</div>
    <div class="row-btns"><button class="btn" id="cmCancel">${volver ? 'Volver' : 'Cancelar'}</button><button class="btn primary" id="cmSave">Guardar</button></div>`);
  const wire = () => $('cmList').querySelectorAll('.cm-del').forEach(b => b.onclick = () => b.closest('.cm-row').remove());
  wire();
  $('cmAdd').onclick = () => { $('cmList').insertAdjacentHTML('beforeend', fila('').replace('data-orig=""', '')); wire(); const ins = $('cmList').querySelectorAll('.cm-in'); ins[ins.length - 1].focus(); };
  $('cmCancel').onclick = () => volver ? volver() : closeSheet();
  $('cmSave').onclick = async () => {
    const rows = [...$('cmList').querySelectorAll('.cm-in')].map(i => ({ a: i.value.trim(), de: i.dataset.orig || '' })).filter(r => r.a);
    const lista = rows.map(r => r.a);
    if (!lista.length) return toast('Deja al menos una categoría');
    if (new Set(lista.map(x => x.toLowerCase())).size !== lista.length) return toast('Hay nombres repetidos');
    if (lista.some(x => ESPECIALES.map(e => e.toLowerCase()).includes(x.toLowerCase()))) return toast('Ese nombre es del sistema');
    const renames = rows.filter(r => r.de && r.de !== r.a).map(r => ({ de: r.de, a: r.a }));
    $('cmSave').disabled = true;
    try {
      applyData(await apiPost({ action: 'saveCats', lista, renames }));
      toast('Categorías guardadas ✓'); render();
      volver ? volver() : closeSheet();
    } catch (e) { toast('No se pudo guardar: ' + (e.message || e)); $('cmSave').disabled = false; }
  };
}
$('btnCats').onclick = () => { $('modal').classList.remove('open'); openCatManager(null); };
