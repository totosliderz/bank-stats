// Versión, historial de cambios, PWA y arranque
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== versión + PWA ======================
const APP_VERSION = '2.3.1';
// Historial de cambios (lo más nuevo arriba). Al publicar una versión, agrega una entrada aquí y sube version.json.
const CHANGELOG = [
  { v: '2.3.1', f: '2026-12-13', c: ['Si la app no logra hablar con el script de Google (por ejemplo, porque cambiaste la implementación), ahora lo dice claro y te deja poner la nueva dirección.', 'En la pantalla de entrada hay un enlace “Cambiar dirección del script”.'] },
  { v: '2.3.0', f: '2026-12-12', c: ['Celular: al tocar un gráfico (barras, torta, reparto, topes) se ve su detalle; toca de nuevo o en otro lado para cerrarlo.', 'Pestaña Mes: toca el título de una sección para plegarla o desplegarla. Se recuerda en este dispositivo.', 'Las pestañas muestran un degradado con › cuando hay más hacia el lado.', 'Espacio al final de cada pestaña para que el botón + no tape lo último.', 'La proyección del mes ahora son 3 cifras grandes: cierre proyectado, variables y lo que te quedaría.', 'Si un mes no tiene hoja, dice “Sin hoja del mes · toca para crearla” y la crea al tocarlo.', 'Al abrir por primera vez se ven bloques de carga en vez de una pantalla vacía.', 'Movimientos: filtro “Ingresos” y la línea gris de cada movimiento es más corta.', 'Los avisos aparecen encima de la barra de “Ordenar secciones” y no tapan el botón +.'] },
  { v: '2.2.2', f: '2026-12-11', c: ['Inversiones: todas las variantes de Copec (“Copec”, “COPEC PAY”, “Copec Pay”…) se juntan en una sola cuenta, “COPEC Pay”.'] },
  { v: '2.2.1', f: '2026-12-11', c: ['Arreglado: dos inversiones del mismo monto en días cercanos (ej. Copec y BTG) contaban como una sola en “Invertido”.', 'Ahora todos los movimientos Inversión desde diciembre 2026 tienen su aporte en Inversiones, también los que ya estaban (se ponen al día en la próxima revisión de correos). Los que vienen de un movimiento se ven con 🔗.'] },
  { v: '2.2.0', f: '2026-12-11', c: ['Un movimiento de categoría Inversión (detectado del correo, registrado a mano o recategorizado) crea al tiro su aporte en la pestaña Inversiones y suma a “Invertido”. La cuenta es la subcategoría (ej. BTG Pactual).', 'Si cambias su categoría o lo borras, el aporte se quita. Si ya habías registrado ese aporte a mano (mismo monto ±2 días), no se duplica.'] },
  { v: '2.1.0', f: '2026-12-11', c: ['Ahora puedes borrar cualquier movimiento, también los que llegaron solos por correo. Los que borras no se vuelven a importar.'] },
  { v: '2.0.1', f: '2026-12-11', c: ['Celular: en las secciones con scroll (Movimientos, etc.) solo el centro mueve la caja; deslizando cerca de los bordes laterales se mueve la página.'] },
  { v: '2.0.0', f: '2026-12-10', c: ['Código ordenado por partes (css/ y js/ por pestaña), más fácil y barato de mantener. La app funciona igual.', 'Más rápida con muchos meses de datos: cada mes se calcula una sola vez por cambio.', 'Agregados CLAUDE.md y docs/ para trabajar desde Projects o Claude Code.'] },
  { v: '1.9.0', f: '2026-12-10', c: ['Bloqueo por intentos fallidos más inteligente: espera creciente (1, 2, 4… hasta 15 min) y tus dispositivos que ya entraron nunca quedan bloqueados.', 'Regenerar la hoja del mes conserva todo lo que escribas desde la columna U.', 'La app se actualiza sola al volver a ella si pasaron más de 5 minutos.', 'Lista interna de correos ignorados más liviana.'] },
  { v: '1.8.1', f: '2026-12-10', c: ['Arreglado: después de las 21:00 las fechas por defecto (Inversiones, Patrimonio, Préstamos, Metas) quedaban con el día siguiente.', 'Arreglado: si el script falla, ahora muestra un mensaje claro en vez de un error raro.', 'Arreglado: si Google no responde, “Guardando…” se rinde tras 30 s y avisa, en vez de quedar girando.'] },
  { v: '1.8.0', f: '2026-12-10', c: ['Crear categorías nuevas al registrar o categorizar un gasto (＋ Nueva).', 'Editar, renombrar o quitar categorías (✎ junto a las categorías, o ⚙️ → 🏷️ Categorías). Renombrar actualiza movimientos, reglas y topes.', '“Recordar para este comercio” viene desmarcado por defecto.'] },
  { v: '1.7.2', f: '2026-12-10', c: ['Copec Pay: el script lee mejor el correo (alias y comercio, también desde el HTML) y nunca lo clasifica como bencina. CAE, luz, agua, isapre, etc. van a su pago fijo.', 'Si el cargo de la tarjeta ya había entrado mal clasificado (ej. “COPEC” como Bencina), se corrige solo con el detalle de Copec en la siguiente revisión.'] },
  { v: '1.7.1', f: '2026-12-10', c: ['Comida cuenta como gasto fijo (Fixed costs) y no como guilt-free, en el reparto y en la torta.'] },
  { v: '1.7.0', f: '2026-12-10', c: ['Botón “Revisar correos ahora” en ⚙️ Ajustes.', '“Ordenar secciones” se movió a ⚙️ Ajustes.'] },
  { v: '1.6.0', f: '2026-12-10', c: ['El script ahora lee los pagos de cuentas de Copec Pay (CAE, luz, agua…) y los aportes de APV de Banchile (van solos a Inversiones).', 'Evita duplicados: si un pago ya existe (registrado a mano, o la misma compra llegó por la tarjeta y por Copec) con el mismo monto y ±2 días, no lo agrega de nuevo.', 'Al registrar un gasto a mano, avisa si ya hay uno igual.'] },
  { v: '1.5.0', f: '2026-12-09', c: ['Los números principales se animan al entrar a la app.', 'Al guardar, los totales cambian con un destello: verde si es ingreso, rojo si es gasto, celeste si es inversión o ahorro.'] },
  { v: '1.4.0', f: '2026-12-09', c: ['Historial de cambios: toca la versión (abajo a la derecha).', 'Guardar es más rápido: el script devuelve solo lo que cambió, no todos los datos.', 'La contraseña se verifica más rápido después del primer ingreso.'] },
  { v: '1.3.0', f: '2026-12-09', c: ['Cambiar ancho (↔) y alto (↕) de cada sección en modo ordenar.', 'Secciones con scroll interno (alto mediano o grande).', 'Nuevo orden: Movimientos y Pagos fijos lado a lado bajo Gastos por categoría.'] },
  { v: '1.2.1', f: '2026-12-09', c: ['Indicador “Guardando…” que bloquea clics mientras Google responde.'] },
  { v: '1.2.0', f: '2026-12-09', c: ['Registrar ingresos desde el botón + (trabajo, turno, transferencia, reembolso, venta…).', 'Script actualizable con doble clic (deploy-script.cmd, vía clasp).'] },
  { v: '1.1.0', f: '2026-12-09', c: ['Título “Toto’s Bank Stats”.', 'Ingresos editables desde la web.', 'Pagos fijos editables: montos del mes, días de pago y tipos de fijos.', 'Torta de fijos / guilt-free / inversiones / sobra junto al gasto del mes.', 'Modo claro y oscuro.', 'Ordenar secciones.', '“Invertido” sale solo de la pestaña Inversiones.'] },
  { v: '1.0.0', f: '2026-12-09', c: ['Primera versión en GitHub Pages con login por contraseña e instalable como app.', 'Pestañas Mes, Historial, Inversiones, Patrimonio, Préstamos y Metas.', 'Lectura automática de los correos del banco; presupuestos, proyección, calendario de pagos, cargos que suben, cuotas, registro rápido y categorizar desde la web.'] },
];
$('ver').textContent = 'v' + APP_VERSION;
$('ver').onclick = () => openSheet(`<h3>📝 Historial de cambios</h3><div class="sub">Versión actual: v${APP_VERSION}</div>
  ${CHANGELOG.map((e, i) => `<div class="box" style="margin-top:${i ? 10 : 0}px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>v${e.v}</b>
      <span class="cmp">${e.f.split('-').reverse().join('/')}${e.v === APP_VERSION ? ' · <span class="st correo">actual</span>' : ''}</span></div>
    <ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.5">${e.c.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}
  <div class="row-btns"><button class="btn primary" id="clClose">Cerrar</button></div>`) || ($('clClose').onclick = closeSheet);
fetch('version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => { if (v && v.version) $('ver').textContent = 'v' + v.version; }).catch(() => {});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

load('reset');
