/**
 * 💸 BANK STATS — lector automático de correos del Banco Edwards / Banco de Chile
 *
 * Qué hace:
 *  - Revisa tu Gmail cada hora buscando "Compra con Tarjeta de Crédito/Débito"
 *    y "Transferencia a Terceros".
 *  - Extrae fecha, monto y comercio/destinatario y los agrega a la hoja "Movimientos"
 *    (sin duplicados).
 *  - Los categoriza solo usando la hoja "Reglas" (editable por ti).
 *  - Arma una hoja por mes (ej. "DIC26") con:
 *      · lista con fecha de los gastos random
 *      · columnas aparte para los pagos fijos mensuales (auto desde correo + manual)
 *      · resumen por categoría, ingresos, inversiones, % y gráfico.
 *
 * Instalación: ver instrucciones en el chat. Resumen:
 *  1. Abre tu Google Sheet de Bank Stats → Extensiones → Apps Script.
 *  2. Pega este archivo completo, guarda.
 *  3. Recarga el Sheet → menú "💸 Bank Stats" → "1. Configurar todo".
 */

// ============================ CONFIGURACIÓN ============================

const CONFIG = {
  // Búsquedas en Gmail (cada una se corre por separado):
  //  · Banco Edwards / Banco de Chile: compras con tarjeta y transferencias
  //  · Copec Pay: pago de cuentas (CAE, luz, agua…)
  //  · Banchile Inversiones: aportes (y rescates) de APV
  QUERIES: [
    '(from:bancoedwards.cl OR from:bancochile.cl) subject:("Compra con Tarjeta" OR "Transferencia a Terceros")',
    'subject:"Pago de cuentas exitoso"',
    'from:banchile.cl subject:(APV OR "Aporte" OR "Rescate")',
  ],
  DIAS_DUPLICADO: 2,
  INV_DESDE: '2026-12-01',   // movimientos "Inversión" desde esta fecha generan su aporte en la hoja Inversiones
  CATS_ESENCIALES: ['Comida'],   // categorías variables que cuentan como "Fixed costs" (no guilt-free)       // mismo monto dentro de ±N días desde otra fuente = duplicado
  DIAS_REVISION: 7,        // cada ejecución mira los últimos N días
  DIAS_HISTORICO: 120,     // para "Importar histórico"
  FACTOR_LIQUIDO: 0.8475,  // bruto → líquido (retención boletas de honorarios)
  HOJA_MOV: 'Movimientos',
  HOJA_REGLAS: 'Reglas',
  HOJA_FIJOS: 'Fijos',
  HOJA_INV: 'Inversiones',
  ZONA: 'America/Santiago',
  // Link a tu web de BankStats (opcional, aparece en el correo del resumen)
  WEB_URL: '',
  // Correo al que llega el resumen mensual ('' = tu propio correo)
  EMAIL_RESUMEN: '',
};

// Columnas de "Movimientos" (orden importa para las fórmulas de la hoja mensual)
const MOV_HEADERS = ['Fecha', 'Descripción', 'Monto', 'Categoría', 'Subcategoría',
                     'Fijo', 'Tipo', 'Medio', 'Fuente', 'ID', 'Original'];

// Categorías que NO son gasto (no aparecen en la lista random ni suman a gastos)
const CATS_NO_GASTO = ['Inversión', 'Ignorar', 'Ingreso'];   // 'Ingreso' = plata que te entró (registro rápido)

// Categorías random que se resumen en la hoja mensual
const CATS_RANDOM = ['Comida', 'Transporte', 'Compra', 'MTG', 'Regalo', 'Salud',
                     'Ropa', 'Casa', 'Vacaciones', 'Otros'];

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
               'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTO = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO',
                     'SEPT', 'OCT', 'NOV', 'DIC'];

// ============================ MENÚ ============================

function onOpen() {
  SpreadsheetApp.getUi().createMenu('💸 Bank Stats')
    .addItem('1. Configurar todo (primera vez)', 'configurarTodo')
    .addSeparator()
    .addItem('Revisar correos ahora', 'revisarCorreos')
    .addItem('Importar histórico (120 días)', 'importarHistorico')
    .addItem('Re-categorizar vacíos con Reglas', 'recategorizar')
    .addSeparator()
    .addItem('Crear hoja del mes actual', 'crearMesActual')
    .addItem('Crear hoja de otro mes…', 'crearMesPreguntando')
    .addItem('🛠 Reparar fórmulas (#ERROR!)', 'repararFormulas')
    .addSeparator()
    .addItem('🔑 Definir contraseña de la web', 'definirContrasena')
    .addItem('📧 Enviarme el resumen del mes pasado (prueba)', 'enviarResumenMensual')
    .addToUi();
}

function configurarTodo() {
  const ss = SpreadsheetApp.getActive();
  crearHojaMovimientos_(ss);
  crearHojaReglas_(ss);
  crearHojaFijos_(ss);
  Object.keys(TABLAS).forEach(t => crearTabla_(ss, t));

  // Trigger cada hora (sin duplicar)
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'revisarCorreos')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('revisarCorreos').timeBased().everyHours(1).create();
  activarResumenMensual_();
  if (!PropertiesService.getScriptProperties().getProperty('PASS_HASH')) definirContrasena();

  const n = procesarCorreos_(CONFIG.DIAS_HISTORICO);
  crearMesActual();
  ss.toast(`Listo ✅ ${n} movimientos importados. Revisión automática cada 1 hora.`,
           'Bank Stats', 8);
}

// ============================ LECTURA DE CORREOS ============================

function revisarCorreos() {
  const n = procesarCorreos_(CONFIG.DIAS_REVISION);
  if (n > 0) {
    // Si empezó un mes nuevo, crea su hoja automáticamente
    const hoy = new Date();
    const nombre = nombreHojaMes_(hoy.getFullYear(), hoy.getMonth());
    if (!SpreadsheetApp.getActive().getSheetByName(nombre)) crearMesActual();
  }
  try { SpreadsheetApp.getActive().toast(`${n} movimientos nuevos`, 'Bank Stats', 4); } catch (e) {}
}

function importarHistorico() {
  const n = procesarCorreos_(CONFIG.DIAS_HISTORICO);
  SpreadsheetApp.getActive().toast(`${n} movimientos nuevos importados`, 'Bank Stats', 6);
}

function procesarCorreos_(dias) {
  const ss = SpreadsheetApp.getActive();
  const hoja = crearHojaMovimientos_(ss);
  const hInv = crearTabla_(ss, 'Inversiones');
  const props = PropertiesService.getScriptProperties();
  const ignorados = JSON.parse(props.getProperty('IGNORADOS') || '[]');   // correos descartados por duplicado
  const borrados = new Set(JSON.parse(props.getProperty('BORRADOS') || '[]'));   // movimientos de correo que se borraron desde la web

  // Movimientos existentes (para no duplicar)
  const datos = hoja.getLastRow() > 1 ? hoja.getRange(2, 1, hoja.getLastRow() - 1, 11).getValues() : [];
  const existentes = datos.map((r, i) => ({ fecha: r[0], monto: r[2], fuente: String(r[8]), fila: i + 2, row: r }))
    .filter(e => e.fecha instanceof Date && typeof e.monto === 'number');
  const invDatos = hInv.getLastRow() > 1 ? hInv.getRange(2, 1, hInv.getLastRow() - 1, 6).getValues() : [];
  const idsExistentes = new Set([...datos.map(r => String(r[9])), ...invDatos.map(r => String(r[0]).replace(/^gm:/, '')), ...ignorados]);
  const reglas = leerReglas_(ss);
  const fijosNombres = leerFijosConfig_(ss).map(f => f.nombre);

  const filas = [], invNuevas = [], enriquecidas = [];
  const nuevoIgnorado = id => { ignorados.push(id); idsExistentes.add(id); };

  CONFIG.QUERIES.forEach(q => {
    let start = 0;
    while (true) {
      const hilos = GmailApp.search(`${q} newer_than:${dias}d`, start, 100);
      if (!hilos.length) break;
      hilos.forEach(hilo => hilo.getMessages().forEach(msg => {
        const id = msg.getId();
        const asunto = msg.getSubject();
        if (borrados.has(id)) return;   // lo borraste a mano: no se vuelve a importar
        const esCopec = /Pago de cuentas/i.test(asunto);
        if (idsExistentes.has(id) && !esCopec) return;   // Copec se re-revisa siempre (para corregir cargos de la tarjeta)
        const fechaCorreo = msg.getDate();
        let cuerpo = msg.getPlainBody() || '';
        const html = () => textoDeHtml_(msg.getBody() || '');

        // ---- APV Banchile → hoja Inversiones ----
        const apv = parsearBanchile(asunto, cuerpo, fechaCorreo) || (/banchile|APV/i.test(asunto) ? parsearBanchile(asunto, html(), fechaCorreo) : null);
        if (apv) {
          const cuenta = (invDatos.map(r => String(r[2])).find(c => /APV/i.test(c))) || 'APV Banco de Chile';
          const dup = invDatos.concat(invNuevas).some(r => /APV/i.test(String(r[2])) && String(r[3]) === apv.tipo &&
            Number(r[4]) === apv.monto && r[1] instanceof Date && Math.abs(r[1] - apv.fecha) <= CONFIG.DIAS_DUPLICADO * 864e5);
          if (dup) { nuevoIgnorado(id); return; }
          invNuevas.push(['gm:' + id, new Date(apv.fecha.getFullYear(), apv.fecha.getMonth(), apv.fecha.getDate()), cuenta, apv.tipo, apv.monto, 'Correo · ' + apv.fondo]);
          idsExistentes.add(id);
          return;
        }

        // ---- Copec Pay: pago de cuentas (CAE, luz, agua…) ----
        if (esCopec) {
          const mov = parsearCopec(asunto, cuerpo, fechaCorreo) || parsearCopec(asunto, html(), fechaCorreo);
          if (!mov) return;
          const cat = clasificarCopec_(mov, reglas, fijosNombres);
          const cerca = e => e.monto === mov.monto && Math.abs(e.fecha - mov.fecha) <= CONFIG.DIAS_DUPLICADO * 864e5;
          const todos = existentes.concat(filas.map(f => ({ fecha: f[0], monto: f[2], fuente: f[8], nueva: f, row: f })));
          if (todos.some(e => String(e.row[9]) === id)) return;                       // ya está registrado este mismo correo
          const prev = todos.find(e => cerca(e) && e.fuente !== 'Copec Pay');
          if (prev) {
            // Si es el cargo de la tarjeta y aún no tiene el detalle de Copec, se lo pasa (aunque el script lo haya clasificado mal, ej. "Bencina")
            if (prev.fuente === 'Correo' && !/^Copec Pay/.test(String(prev.row[7]))) {
              const r = prev.row;
              if (!r[10]) r[10] = r[1];
              r[1] = mov.descripcion; r[3] = cat.categoria; r[4] = cat.sub; r[5] = cat.fijo; r[7] = mov.medio;
              if (prev.fila && enriquecidas.indexOf(prev) < 0) enriquecidas.push(prev);
            }
            if (!idsExistentes.has(id)) nuevoIgnorado(id);
            return;
          }
          if (idsExistentes.has(id)) return;
          filas.push([mov.fecha, mov.descripcion, mov.monto, cat.categoria, cat.sub, cat.fijo, mov.tipo, mov.medio, 'Copec Pay', id, '']);
          idsExistentes.add(id);
          return;
        }

        // ---- Banco (tarjeta / transferencia) → hoja Movimientos ----
        const mov = parsearCorreo(asunto, cuerpo, fechaCorreo);
        if (!mov) return;
        const fuente = 'Correo';
        // Un cargo de tarjeta hecho a través de Copec Pay NO es bencina: queda pendiente hasta que llegue el correo de Copec con el detalle
        const viaCopecPay = /COPEC\s*PAY|APP\s*COPEC|COPECAPP|SERVIPAG|PAGO\s*DE\s*CUENTAS/i.test(mov.descripcion);
        const cat = viaCopecPay ? { categoria: '', sub: 'Copec Pay', fijo: '', alias: '' } : categorizar(mov.descripcion, reglas);

        // ¿Duplicado? mismo monto, ±N días, desde OTRA fuente (registrado a mano, o ya llegó por Copec Pay)
        if (typeof mov.monto === 'number') {
          const cerca = e => e.fuente !== fuente && e.monto === mov.monto && Math.abs(e.fecha - mov.fecha) <= CONFIG.DIAS_DUPLICADO * 864e5;
          const prev = existentes.find(cerca) || filas.map(f => ({ fecha: f[0], monto: f[2], fuente: f[8] })).find(cerca);
          if (prev) { nuevoIgnorado(id); return; }
        }
        filas.push([mov.fecha, cat.alias || mov.descripcion, mov.monto, cat.categoria, cat.sub,
                    cat.fijo, mov.tipo, mov.medio, fuente, id, cat.alias ? mov.descripcion : '']);
        idsExistentes.add(id);
      }));
      if (hilos.length < 100) break;
      start += 100;
    }
  });

  enriquecidas.forEach(e => hoja.getRange(e.fila, 1, 1, 11).setValues([e.row]));
  if (invNuevas.length) hInv.getRange(hInv.getLastRow() + 1, 1, invNuevas.length, 6).setValues(invNuevas);
  if (filas.length) {
    filas.sort((a, b) => a[0] - b[0]);
    hoja.getRange(hoja.getLastRow() + 1, 1, filas.length, MOV_HEADERS.length).setValues(filas);
    hoja.getRange(2, 1, hoja.getLastRow() - 1, MOV_HEADERS.length).sort({ column: 1, ascending: false });
  }
  props.setProperty('IGNORADOS', JSON.stringify(ignorados.slice(-250)));   // ~5 KB (límite de Google: 9 KB por propiedad)
  // Movimientos detectados como "Inversión" (BTG, Racional…) → aporte en la hoja Inversiones
  sincronizarInvMovs_(ss);
  return filas.length + invNuevas.length;
}

/** Fecha en español: "9 de diciembre de 2026 23:57" o "10 de diciembre 2026 - 23:59 hrs." */
function fechaEsp_(txt) {
  const m = String(txt).match(/(\d{1,2}) de ([a-záéíóúñ]+)(?: de)?\s+(\d{4})(?:\s*-?\s*(\d{1,2}):(\d{2}))?/i);
  if (!m) return null;
  const mes = MESES.indexOf(m[2].toLowerCase().replace('setiembre', 'septiembre'));
  return mes < 0 ? null : new Date(+m[3], mes, +m[1], +(m[4] || 12), +(m[5] || 0));
}

/** Copec Pay — "Pago de cuentas exitoso". Función pura. */
function parsearCopec(asunto, cuerpo, fechaCorreo) {
  if (!/Pago de cuentas/i.test(asunto)) return null;
  const t = String(cuerpo).replace(/ /g, ' ').replace(/\s+/g, ' ');
  const mMonto = t.match(/Monto total\s*\$\s*([\d.,]+)/i) || t.match(/Monto\s*\$\s*([\d.,]+)/i);
  if (!mMonto) return null;
  const comercio = (t.match(/Comercio\s+(.+?)\s+(?:Alias|Identificador|Monto)\b/i) || [])[1] || '';
  const alias = (t.match(/Alias\s+(.+?)\s+(?:Identificador|Monto)\b/i) || [])[1] || '';
  const metodo = (t.match(/M[ée]todo de pago\s+(.+?)\s+Fecha/i) || [])[1] || '';
  const mF = t.match(/Fecha de transacci[oó]n\s+(.{8,45}?)(?:hrs|$)/i);
  const fecha = (mF && fechaEsp_(mF[1])) || fechaCorreo;
  const nombre = alias && comercio && normalizar_(alias) !== normalizar_(comercio) ? `${alias} · ${comercio}` : (alias || comercio || 'Pago de cuenta');
  return {
    fecha: fecha, descripcion: nombre.trim(), monto: parsearMonto_(mMonto[1], false),
    tipo: 'Pago de cuenta', medio: 'Copec Pay' + (metodo ? ' · ' + metodo.trim() : ''),
    fuente: 'Copec Pay', alias: alias.trim(), comercio: comercio.trim(),
  };
}

/** Texto plano a partir del HTML del correo (por si el texto plano viene vacío o desordenado). */
function textoDeHtml_(h) {
  return String(h).replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|tr|td|th|li|h\d)>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&#36;|&dollar;/gi, '$').replace(/&amp;/gi, '&')
    .replace(/&aacute;/gi, 'á').replace(/&eacute;/gi, 'é').replace(/&iacute;/gi, 'í').replace(/&oacute;/gi, 'ó').replace(/&uacute;/gi, 'ú').replace(/&ntilde;/gi, 'ñ')
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ');
}

// Palabras que identifican cada tipo de cuenta (se usan solo si ese fijo existe en tu hoja Fijos)
const SINONIMOS_FIJOS = {
  'CAE': ['CAE', 'CREDITO CON AVAL', 'COMISION INGRESA', 'INGRESA'],
  'Luz': ['LUZ', 'ENEL', 'CGE', 'CHILQUINTA', 'SAESA', 'FRONTEL', 'ELECTRIC'],
  'Aguas': ['AGUA', 'AGUAS', 'ESVAL', 'ESSBIO', 'NUEVOSUR', 'SMAPA'],
  'Gas': ['GAS', 'METROGAS', 'ABASTIBLE', 'LIPIGAS', 'GASCO'],
  'Movistar Internet': ['MOVISTAR', 'INTERNET', 'VTR', 'ENTEL', 'MUNDO'],
  'WOM': ['WOM'],
  'Gastos comunes': ['GASTO COMUN', 'GASTOS COMUNES', 'COMUNIDAD', 'EDIFICIO', 'CONDOMINIO'],
  'Isapre': ['ISAPRE', 'CONSALUD', 'COLMENA', 'BANMEDICA', 'CRUZ BLANCA', 'NUEVA MASVIDA', 'VIDA TRES', 'FONASA'],
  'Dividendo': ['DIVIDENDO', 'HIPOTECARIO'],
  'TAG': ['AUTOPISTA', 'TAG', 'COSTANERA NORTE', 'VESPUCIO'],
};

/**
 * Copec Pay solo paga cuentas: nunca es bencina. Busca primero a qué fijo corresponde por el alias
 * (ej. "CAE"), luego por el comercio ("Cae Banco Itaú"), y recién después usa las Reglas.
 */
function clasificarCopec_(mov, reglas, fijosNombres) {
  const textos = [mov.alias, mov.comercio, mov.descripcion].filter(Boolean);
  for (const t of textos) {
    const directo = fijosNombres.find(n => normalizar_(n).length >= 2 && coincide_(t, n));
    if (directo) return { categoria: '', sub: 'Copec Pay', fijo: directo, alias: '' };
    for (const n of fijosNombres) {
      const clave = Object.keys(SINONIMOS_FIJOS).find(k => normalizar_(k) === normalizar_(n));
      if (clave && coincide_(t, SINONIMOS_FIJOS[clave].join('|'))) return { categoria: '', sub: 'Copec Pay', fijo: n, alias: '' };
    }
  }
  const c = categorizar(textos.join(' '), reglas);
  if (c.fijo === 'Bencina' || /bencina/i.test(c.categoria)) return { categoria: 'Otros', sub: 'Pago de cuenta', fijo: '', alias: '' };
  return { categoria: c.categoria || (c.fijo ? '' : 'Otros'), sub: c.sub || 'Pago de cuenta', fijo: c.fijo, alias: '' };
}

/** Banchile Inversiones — aporte (o rescate) de APV. Función pura. */
function parsearBanchile(asunto, cuerpo, fechaCorreo) {
  const t = String(cuerpo).replace(/ /g, ' ').replace(/\s+/g, ' ');
  // Solo correos de Banchile Inversiones con aporte/rescate en el asunto (no confundir con correos del banco)
  if (!/banchile|APV/i.test(asunto) || !/(Aporte|Rescate)/i.test(asunto)) return null;
  const mMonto = t.match(/Monto\s*\$\s*([\d.,]+)/i);
  if (!mMonto) return null;
  const operacion = (t.match(/Operaci[oó]n\s+(.+?)\s+Monto\b/i) || [])[1] || asunto;
  const fondo = ((t.match(/Fondo\s+(.+?)\s+(?:Beneficio|Operaci[oó]n)\b/i) || [])[1] || 'APV').trim();
  const mF = t.match(/Fecha de solicitud\s+(.{8,40}?)\s+Fecha de curse/i) || t.match(/Fecha de solicitud\s+(.{8,30})/i);
  return {
    fecha: (mF && fechaEsp_(mF[1])) || fechaCorreo,
    monto: parsearMonto_(mMonto[1], false),
    tipo: /rescate|retiro/i.test(operacion) ? 'Retiro' : 'Aporte',
    fondo: fondo,
  };
}

/**
 * Convierte un correo en un movimiento. Función pura (testeable).
 * Devuelve {fecha, descripcion, monto, tipo, medio} o null si no aplica.
 */
function parsearCorreo(asunto, cuerpo, fechaCorreo) {
  const txt = String(cuerpo).replace(/ /g, ' ').replace(/\s+/g, ' ');
  const asun = String(asunto || '');

  // --- Compra con tarjeta (crédito o débito) ---
  // "se ha realizado una compra por $2.550 con Tarjeta de Crédito ****3912
  //  en MERPAGO*ARAMARK el 04/12/2026 11:00."
  let m = txt.match(
    /compra por (US\$|USD|\$)\s*([\d.,]+) con Tarjeta de (Cr[ée]dito|D[ée]bito)\s*\*+\s*(\d{3,4}) en (.+?) el (\d{1,2})\/(\d{1,2})\/(\d{4})(?: (\d{1,2}):(\d{2}))?/i
  );
  if (m) {
    const usd = m[1] !== '$';
    const fecha = new Date(+m[8], +m[7] - 1, +m[6], +(m[9] || 0), +(m[10] || 0));
    return {
      fecha: fecha,
      descripcion: limpiarComercio_(m[5]) + (usd ? ' (USD)' : ''),
      monto: parsearMonto_(m[2], usd),
      tipo: 'Compra ' + (/^d/i.test(m[3]) ? 'débito' : 'crédito'),
      medio: (/^d/i.test(m[3]) ? 'TD ' : 'TC ') + '*' + m[4],
    };
  }

  // --- Transferencia a terceros ---
  if (/Transferencia a terceros/i.test(asun) || /Transferencia a terceros/i.test(txt)) {
    const mMonto = txt.match(/Monto\s*\$\s*([\d.,]+)/i);
    if (!mMonto) return null;
    const mNombre = txt.match(/Destino.*?Nombre y Apellido\s*(.+?)\s*Rut\b/i);
    const mFecha = txt.match(
      /Fecha y Hora:?\s*(?:[a-záéíóúñ]+,?\s+)?(\d{1,2}) de ([a-záéíóúñ]+) de (\d{4})\s+(\d{1,2}):(\d{2})/i
    );
    let fecha = fechaCorreo;
    if (mFecha) {
      const mes = MESES.indexOf(mFecha[2].toLowerCase().replace('setiembre', 'septiembre'));
      if (mes >= 0) fecha = new Date(+mFecha[3], mes, +mFecha[1], +mFecha[4], +mFecha[5]);
    }
    return {
      fecha: fecha,
      descripcion: 'Transf. ' + (mNombre ? mNombre[1].trim() : '(sin nombre)'),
      monto: parsearMonto_(mMonto[1], false),
      tipo: 'Transferencia',
      medio: 'Cuenta corriente',
    };
  }

  // Correo del banco que no calza con ningún formato → no se pierde
  if (/Compra con Tarjeta/i.test(asun)) {
    return { fecha: fechaCorreo, descripcion: '⚠️ Revisar: ' + asun, monto: '',
             tipo: 'Desconocido', medio: '' };
  }
  return null;
}

function parsearMonto_(s, conDecimales) {
  s = String(s).trim().replace(/[.,]$/, '');
  if (conDecimales) {
    // US$12,99 o US$12.99 o US$1.234,56
    if (/,\d{1,2}$/.test(s)) return parseFloat(s.replace(/\./g, '').replace(',', '.'));
    return parseFloat(s.replace(/,/g, ''));
  }
  return parseInt(s.replace(/[.,]/g, ''), 10);
}

function limpiarComercio_(s) {
  return String(s).replace(/\s+/g, ' ').trim();
}

// ============================ CATEGORÍAS ============================

/** Primera regla cuyo patrón esté contenido en la descripción (sin mayúsculas/tildes). */
function coincide_(descripcion, patron) {
  const d = normalizar_(descripcion);
  const pats = String(patron).split('|').map(normalizar_).filter(Boolean);
  // El patrón debe empezar al inicio de una palabra ("TAG" no calza con "INSTAGRAM")
  return pats.some(p => new RegExp('(^|[^A-Z0-9])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(d));
}

function categorizar(descripcion, reglas) {
  for (const r of reglas) {
    if (coincide_(descripcion, r[0])) {
      return { categoria: r[1] || '', sub: r[2] || '', fijo: r[3] || '', alias: r[4] || '' };
    }
  }
  return { categoria: '', sub: '', fijo: '', alias: '' };
}

function normalizar_(s) {
  return String(s).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

function leerReglas_(ss) {
  const h = ss.getSheetByName(CONFIG.HOJA_REGLAS);
  if (!h || h.getLastRow() < 2) return REGLAS_DEFAULT;
  return h.getRange(2, 1, h.getLastRow() - 1, 5).getValues().filter(r => r[0]);
}

function recategorizar() {
  const ss = SpreadsheetApp.getActive();
  const h = ss.getSheetByName(CONFIG.HOJA_MOV);
  if (!h || h.getLastRow() < 2) return;
  const reglas = leerReglas_(ss);
  const rango = h.getRange(2, 1, h.getLastRow() - 1, 11);
  const datos = rango.getValues();
  let n = 0;
  datos.forEach(f => {
    if (f[3] === '' && f[5] === '') {
      const c = categorizar(f[10] || f[1], reglas);
      if (c.categoria || c.fijo) {
        f[3] = c.categoria; f[4] = c.sub; f[5] = c.fijo; n++;
        if (c.alias) { if (!f[10]) f[10] = f[1]; f[1] = c.alias; }
      }
    }
  });
  rango.setValues(datos);
  ss.toast(`${n} movimientos categorizados`, 'Bank Stats', 5);
}

// Patrón (separa alternativas con |) | Categoría | Subcategoría | Fijo (nombre en hoja Fijos)
// La PRIMERA regla que calce gana: las más específicas van arriba.
const REGLAS_DEFAULT = [
  // Traspasos propios / inversiones (no cuentan como gasto)
  ['COPEC PAY', 'Inversión', 'Copec Pay', ''],
  ['BTG', 'Inversión', 'BTG Pactual', ''],
  ['RACIONAL', 'Inversión', 'Racional', ''],
  // Fijos mensuales
  ['WOM', '', '', 'WOM'],
  ['MOVISTAR', '', '', 'Movistar Internet'],
  ['AGUAS ANDINAS|AGUAS', '', '', 'Aguas'],
  ['ENEL|CGE', '', '', 'Luz'],
  ['YOUTUBE', '', '', 'YouTube'],
  ['TIDAL', '', '', 'Tidal'],
  ['COPEC|SHELL|ARAMCO|PETROBRAS|ENEX', '', '', 'Bencina'],
  ['AUTOPISTA|COSTANERA NORTE|VESPUCIO NORTE|VESPUCIO SUR|AUTOPASE|TAG', '', '', 'TAG'],
  ['CONSALUD|ISAPRE', '', '', 'Isapre'],
  ['GASTOS COMUNES|COMUNIDAD FELIZ|EDIFITO', '', '', 'Gastos comunes'],
  // Random
  ['UBER EATS|UBEREATS|RAPPI|PEDIDOSYA|DIDI FOOD', 'Comida', 'Delivery', ''],
  ['UBER|CABIFY|DIDI|BIP|METRO|ESTACIONAMIENTO|PARKING', 'Transporte', '', ''],
  ['LIDER|JUMBO|TOTTUS|UNIMARC|SANTA ISABEL|ACUENTA|OK MARKET|OXXO', 'Comida', 'Supermercado', ''],
  ['ARAMARK|SODEXO|STARBUCKS|DUNKIN|JUAN VALDEZ|MCDONALD|BURGER|SUSHI|PIZZA|CAFE', 'Comida', '', ''],
  ['FARMACIA|CRUZ VERDE|SALCOBRAND|AHUMADA|DR SIMI', 'Salud', 'Meds', ''],
  ['CLINICA|LABORATORIO|INTEGRAMEDICA|REDSALUD', 'Salud', '', ''],
  ['IKEA|CASAIDEAS|CASA IDEAS|SODIMAC|EASY|HOMECENTER', 'Casa', 'Depto', ''],
  ['PUNTOTICKET|TICKETMASTER|PASSLINE|TICKETPRO', 'Compra', 'Concierto', ''],
  ['STEAM|PLAYSTATION|NINTENDO|XBOX', 'Compra', 'Gaming', ''],
  ['H&M|ZARA|FALABELLA|RIPLEY|PARIS', 'Compra', '', ''],
  ['MERCADOLIBRE|MERCADO LIBRE', 'Compra', '', ''],
];

// Nombre | Emoji | Grupo | Monto manual por defecto (se copia al crear cada mes)
const FIJOS_DEFAULT = [
  ['WOM', '📱', 'Cuentas', ''],
  ['Movistar Internet', '🛜', 'Cuentas', ''],
  ['Aguas', '💧', 'Cuentas', ''],
  ['Luz', '⚡', 'Cuentas', ''],
  ['YouTube', '▶️', 'Cuentas', ''],
  ['Tidal', '🎵', 'Cuentas', ''],
  ['Bencina', '⛽', 'Transporte', ''],
  ['TAG', '🚧', 'Transporte', ''],
  ['Seguro auto', '🛟', 'Transporte', ''],
  ['Dividendo', '🏠', 'Casa', ''],
  ['Gastos comunes', '💵', 'Casa', ''],
  ['CAE', '🎓', 'Créditos y Seguros', ''],
  ['Crédito BancoChile', '🏦', 'Créditos y Seguros', ''],
  ['Isapre', '🏥', 'Créditos y Seguros', ''],
  ['Otros seguros', '🛡️', 'Créditos y Seguros', ''],
];

// ============================ CREACIÓN DE HOJAS ============================

function crearHojaMovimientos_(ss) {
  let h = ss.getSheetByName(CONFIG.HOJA_MOV);
  if (h) {
    if (h.getRange(1, 11).getValue() === '') h.getRange(1, 11).setValue('Original').setFontWeight('bold');  // migración
    return h;
  }
  h = ss.insertSheet(CONFIG.HOJA_MOV, 0);
  h.getRange(1, 1, 1, MOV_HEADERS.length).setValues([MOV_HEADERS])
    .setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
  h.setFrozenRows(1);
  h.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm');
  h.getRange('C:C').setNumberFormat('$#,##0');
  h.setColumnWidth(2, 260);
  h.hideColumns(10); // ID del correo
  // Validación de categorías para que sea fácil corregir a mano
  const regla = SpreadsheetApp.newDataValidation()
    .requireValueInList(CATS_RANDOM.concat(CATS_NO_GASTO), true)
    .setAllowInvalid(true).build();
  h.getRange('D2:D').setDataValidation(regla);
  h.getRange(1, 1).setNote('Puedes agregar filas a mano (ej. Líder): Fecha, Descripción, Monto, ' +
                           'Categoría. Deja "Fuente" = Manual. Si es un fijo, pon su nombre en "Fijo".');
  return h;
}

function crearHojaReglas_(ss) {
  let h = ss.getSheetByName(CONFIG.HOJA_REGLAS);
  if (h) return h;
  h = ss.insertSheet(CONFIG.HOJA_REGLAS);
  h.getRange(1, 1, 1, 5).setValues([['Patrón (usa | para varias)', 'Categoría', 'Subcategoría', 'Fijo', 'Mostrar como']])
    .setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
  h.getRange(2, 1, REGLAS_DEFAULT.length, 4).setValues(REGLAS_DEFAULT);
  h.setFrozenRows(1);
  h.setColumnWidth(1, 380);
  h.getRange(1, 1).setNote('La primera regla que calce gana. Las más específicas arriba. ' +
                           'Si pones "Fijo", el gasto va a la columna de fijos del mes.');
  return h;
}

function crearHojaFijos_(ss) {
  let h = ss.getSheetByName(CONFIG.HOJA_FIJOS);
  if (h) return h;
  h = ss.insertSheet(CONFIG.HOJA_FIJOS);
  h.getRange(1, 1, 1, 4).setValues([['Nombre', 'Emoji', 'Grupo', 'Monto manual por defecto']])
    .setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
  h.getRange(2, 1, FIJOS_DEFAULT.length, 4).setValues(FIJOS_DEFAULT);
  h.getRange('D:D').setNumberFormat('$#,##0');
  h.setFrozenRows(1);
  h.getRange(1, 4).setNote('Para fijos que no llegan por correo (Dividendo, CAE, Luz por Copec Pay…). ' +
                           'Se copia como monto manual al crear cada mes; después lo ajustas.');
  return h;
}

function nombreHojaMes_(anio, mes0) {
  return MESES_CORTO[mes0] + String(anio).slice(-2);
}

function crearMesActual() {
  const hoy = new Date();
  crearMes(hoy.getFullYear(), hoy.getMonth() + 1);
}

function crearMesPreguntando() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Crear hoja de mes', 'Escribe mes/año, ej: 11/2026', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const m = r.getResponseText().match(/(\d{1,2})\s*\/\s*(\d{4})/);
  if (!m) { ui.alert('Formato inválido. Usa mes/año, ej: 11/2026'); return; }
  crearMes(+m[2], +m[1]);
}

/** Crea (o reemplaza) la hoja del mes. mes = 1..12 */
function crearMes(anio, mes) {
  const ss = SpreadsheetApp.getActive();
  crearHojaMovimientos_(ss);
  const fijosHoja = crearHojaFijos_(ss);
  const fijos = fijosHoja.getLastRow() > 1
    ? fijosHoja.getRange(2, 1, fijosHoja.getLastRow() - 1, 4).getValues().filter(r => r[0])
    : FIJOS_DEFAULT;

  const nombre = nombreHojaMes_(anio, mes - 1);
  const ui = (() => { try { return SpreadsheetApp.getUi(); } catch (e) { return null; } })();
  let h = ss.getSheetByName(nombre);
  let manualPrevio = {}, ingresosPrevios = null, viejo = null;
  if (h) {
    if (ui) {
      const r = ui.alert(`La hoja ${nombre} ya existe`,
        '¿Regenerarla?\n\nSe conservan: ingresos, montos manuales de fijos y todo lo que tengas desde la columna U hacia la derecha (notas, cálculos propios).\nSe rehace: el resto de la hoja (fórmulas, formato y gráficos).',
        ui.ButtonSet.YES_NO);
      if (r !== ui.Button.YES) return;
    }
    // Guardar lo que el usuario escribió a mano
    h.getRange('H5:K40').getValues().forEach(f => { if (f[0] && f[3] !== '') manualPrevio[f[0]] = f[3]; });
    ingresosPrevios = h.getRange('R5:R6').getValues();
    viejo = h;
    viejo.setName(nombre + ' (anterior)');   // se borra al final, después de copiar lo tuyo
  } else {
    // Mes nuevo: parte con los ingresos del mes anterior (después los ajustas)
    const ant = ss.getSheetByName(nombreHojaMes_(new Date(anio, mes - 2, 1).getFullYear(), new Date(anio, mes - 2, 1).getMonth()));
    if (ant) ingresosPrevios = ant.getRange('R5:R6').getValues();
  }
  h = ss.insertSheet(nombre, 0);
  const M = `'${CONFIG.HOJA_MOV}'!`;

  // ---------- Encabezado ----------
  h.getRange('A1').setValue(`${MESES[mes - 1].toUpperCase()} ${anio}`)
    .setFontSize(18).setFontWeight('bold');
  h.getRange('A2').setValue('Desde'); h.getRange('B2').setFormula(`=DATE(${anio},${mes},1)`);
  h.getRange('C2').setValue('Hasta'); h.getRange('D2').setFormula(`=DATE(${anio},${mes}+1,1)`);
  h.getRange('A2:D2').setFontColor('#9ca3af');
  h.getRange('B2:D2').setNumberFormat('dd/MM/yyyy');

  // ---------- Gastos random (lista con fecha) ----------
  cabecera_(h.getRange('A4:E4'), ['Fecha', 'Compra', 'Monto', 'Categoría', 'Sub']);
  const excl = CATS_NO_GASTO.map(c => `${M}D2:D<>"${c}"`).join(', ');
  h.getRange('A5').setFormula(
    `=IFERROR(SORT(FILTER(${M}A2:E, ${M}A2:A>=$B$2, ${M}A2:A<$D$2, ${M}F2:F="", ${excl}), 1, TRUE), "Sin movimientos aún")`
  );
  h.getRange('A5:A').setNumberFormat('dd/MM HH:mm');
  h.getRange('C5:C').setNumberFormat('$#,##0');
  h.setColumnWidth(2, 220);

  // ---------- Fijos mensuales (columnas aparte) ----------
  cabecera_(h.getRange('G4:L4'), ['', 'Cuenta', 'Grupo', 'Auto (correo)', 'Manual', 'Total']);
  const filasFijos = fijos.map((f, i) => {
    const r = 5 + i;
    const manual = manualPrevio[f[0]] !== undefined ? manualPrevio[f[0]] : f[3];
    return [f[1], f[0], f[2],
      `=SUMIFS(${M}C2:C, ${M}F2:F, H${r}, ${M}A2:A, ">="&$B$2, ${M}A2:A, "<"&$D$2)`,
      manual,
      `=IF(K${r}<>"", K${r}, J${r})`];
  });
  const finFijos = 4 + filasFijos.length;
  h.getRange(5, 7, filasFijos.length, 6).setValues(filasFijos);
  h.getRange(`J5:L${finFijos}`).setNumberFormat('$#,##0');
  h.getRange(`K5:K${finFijos}`).setBackground('#fef9c3'); // celdas para escribir
  h.getRange(finFijos + 1, 8).setValue('Total fijos');
  h.getRange(finFijos + 1, 12).setFormula(`=SUM(L5:L${finFijos})`).setNumberFormat('$#,##0');
  h.getRange(finFijos + 1, 8, 1, 5).setFontWeight('bold');
  h.getRange('G3').setValue('Amarillo = escribe a mano si no llega por correo')
    .setFontColor('#9ca3af').setFontStyle('italic');
  h.setColumnWidth(8, 150);

  // ---------- Resumen por categoría ----------
  cabecera_(h.getRange('N4:O4'), ['Categoría', 'Total']);
  const grupos = [...new Set(fijos.map(f => f[2]))];
  const cats = [...new Set(grupos.concat(CATS_RANDOM))];
  const filasRes = cats.map((c, i) => {
    const r = 5 + i;
    return [c,
      `=SUMIF($I$5:$I$${finFijos}, N${r}, $L$5:$L$${finFijos})` +
      ` + SUMIFS(${M}C2:C, ${M}D2:D, N${r}, ${M}F2:F, "", ${M}A2:A, ">="&$B$2, ${M}A2:A, "<"&$D$2)`];
  });
  const finRes = 4 + filasRes.length;
  h.getRange(5, 14, filasRes.length, 2).setValues(filasRes);
  const sinCat = finRes + 1;
  h.getRange(sinCat, 14, 1, 2).setValues([['❓ Sin categoría',
    `=SUMIFS(${M}C2:C, ${M}D2:D, "", ${M}F2:F, "", ${M}A2:A, ">="&$B$2, ${M}A2:A, "<"&$D$2)`]]);
  const totGasto = sinCat + 1;
  h.getRange(totGasto, 14, 1, 2).setValues([['Total gastos', `=SUM(O5:O${sinCat})`]])
    .setFontWeight('bold');
  h.getRange(`O5:O${totGasto}`).setNumberFormat('$#,##0');

  // ---------- Ingresos / neto / inversión (columnas Q:S) ----------
  cabecera_(h.getRange('Q4:S4'), ['Ingresos', 'Bruto', 'Líquido']);
  const ing = ingresosPrevios || [[''], ['']];
  h.getRange('Q5:S7').setValues([
    ['Month', ing[0][0], `=R5*${Math.round(CONFIG.FACTOR_LIQUIDO * 10000)}/10000`],
    ['Extra', ing[1][0], `=R6*${Math.round(CONFIG.FACTOR_LIQUIDO * 10000)}/10000`],
    ['Total ingresos (+ recibidos)', '', `=SUM(S5:S6)+SUMIFS(${M}C2:C, ${M}D2:D, "Ingreso", ${M}A2:A, ">="&$B$2, ${M}A2:A, "<"&$D$2)`],
  ]);
  h.getRange('R5:R6').setBackground('#fef9c3');
  h.getRange('Q9:S10').setValues([
    ['Total gastos', '', `=O${totGasto}`],
    ['Neto', '', '=S7-S9'],
  ]);
  h.getRange('Q10:S10').setFontWeight('bold');

  // Inversión: sale de lo que registras en la pestaña Inversiones de la web (hoja "Inversiones")
  cabecera_(h.getRange('Q12:S12'), ['Inversión / ahorro', '', 'Monto']);
  const I = `'Inversiones'!`;
  crearTabla_(ss, 'Inversiones');
  h.getRange('Q13:S17').setValues([
    ['Aportes − retiros (web)', '', `=SUMIFS(${I}E2:E, ${I}D2:D, "Aporte", ${I}B2:B, ">="&$B$2, ${I}B2:B, "<"&$D$2)-SUMIFS(${I}E2:E, ${I}D2:D, "Retiro", ${I}B2:B, ">="&$B$2, ${I}B2:B, "<"&$D$2)`],
    ['Traspasos detectados (correo)', '', `=SUMIFS(${M}C2:C, ${M}D2:D, "Inversión", ${M}A2:A, ">="&$B$2, ${M}A2:A, "<"&$D$2)`],
    ['', '', ''],
    ['', '', ''],
    ['Total invertido', '', '=S13'],
  ]);
  h.getRange('Q14:S14').setFontColor('#9ca3af');
  h.getRange('Q17:S17').setFontWeight('bold');
  h.getRange('Q19:S19').setValues([['Sobrante guardado', '', '=S10-S17']]).setFontWeight('bold');
  h.getRange('S5:S19').setNumberFormat('$#,##0');
  h.getRange('R5:R6').setNumberFormat('$#,##0');

  // ---------- % recomendado ----------
  cabecera_(h.getRange('Q21:T21'), ['Reparto', 'Total', '%', 'Recomendado']);
  h.getRange('Q22:T25').setValues([
    ['Fixed Costs (+ ' + CONFIG.CATS_ESENCIALES.join(', ') + ')', `=L${finFijos + 1}` + CONFIG.CATS_ESENCIALES.map(c =>
      `+SUMIFS(${M}C2:C, ${M}D2:D, "${c}", ${M}F2:F, "", ${M}A2:A, ">="&$B$2, ${M}A2:A, "<"&$D$2)`).join(''), '=IFERROR(R22/$S$7,0)', '50-60%'],
    ['Invest - Savings', '=S17', '=IFERROR(R23/$S$7,0)', '15-20%'],
    ['Guilt-Free', `=O${totGasto}-R22`, '=IFERROR(R24/$S$7,0)', '20-35%'],
    ['Sin asignar', '=S7-SUM(R22:R24)', '=IFERROR(R25/$S$7,0)', ''],
  ]);
  h.getRange('R22:R25').setNumberFormat('$#,##0');
  h.getRange('S22:S25').setNumberFormat('0%');

  // NOTA: al regenerar se conservan ingresos (R5:R6) y montos manuales de fijos (K).

  // ---------- Gráficos ----------
  const torta = h.newChart().asPieChart()
    .addRange(h.getRange(`N5:O${sinCat}`))
    .setTitle('Gastos por categoría')
    .setOption('pieHole', 0.4)
    .setOption('sliceVisibilityThreshold', 0.01)
    .setPosition(28, 17, 0, 0)
    .setOption('width', 480).setOption('height', 320)
    .build();
  h.insertChart(torta);

  const barras = h.newChart().asColumnChart()
    .addRange(h.getRange('Q22:Q24'))
    .addRange(h.getRange('S22:S24'))
    .setTitle('Reparto del ingreso')
    .setOption('legend', { position: 'none' })
    .setOption('vAxis', { format: 'percent' })
    .setPosition(45, 17, 0, 0)
    .setOption('width', 480).setOption('height', 260)
    .build();
  h.insertChart(barras);

  h.setFrozenRows(4);
  adaptarFormulasAlIdioma_(h);
  if (viejo) {
    // Lo que escribiste desde la columna U en adelante se copia tal cual a la hoja nueva
    const cols = Math.max(viejo.getMaxColumns() - 20, 0), filas = Math.max(viejo.getLastRow(), 1);
    if (cols > 0) {
      if (h.getMaxColumns() < viejo.getMaxColumns()) h.insertColumnsAfter(h.getMaxColumns(), viejo.getMaxColumns() - h.getMaxColumns());
      viejo.getRange(1, 21, filas, cols).copyTo(h.getRange(1, 21));
    }
    ss.deleteSheet(viejo);
  }
  SpreadsheetApp.flush();
  return h;
}

function cabecera_(rango, valores) {
  rango.setValues([valores]).setFontWeight('bold')
    .setBackground('#1f2937').setFontColor('#ffffff');
}

// ============================ API PARA LA WEB (second brain) ============================
//
// Publica: Implementar → Nueva implementación → Tipo "Aplicación web"
//   · Ejecutar como: Yo   · Quién tiene acceso: Cualquier usuario
// La URL termina en /exec. La web pide una CONTRASEÑA que tú defines (menú → Definir contraseña).
// La contraseña nunca se guarda en texto: solo su hash con sal. Sin la contraseña correcta no devuelve nada.
// Tras 10 intentos fallidos se bloquea 15 minutos.

function hashPass_(salt, pass) {
  let h = salt + '|' + pass;
  for (let i = 0; i < 500; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8)
      .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  }
  return h;
}

function definirContrasena() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Contraseña de BankStats web',
    'Escribe la contraseña para entrar a la página (mínimo 8 caracteres).\nSi ya tenías una, esta la reemplaza.',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const pass = r.getResponseText();
  if (pass.length < 8) { ui.alert('Muy corta: usa al menos 8 caracteres.'); return; }
  const props = PropertiesService.getScriptProperties();
  const salt = Utilities.getUuid();
  props.setProperties({ PASS_SALT: salt, PASS_HASH: hashPass_(salt, pass) });
  props.deleteProperty('API_TOKEN');   // ya no se usa
  ui.alert('Contraseña guardada ✓\n\nEntra a la página y escríbela. Los dispositivos con la contraseña anterior tendrán que volver a entrar.');
}

/**
 * true si la contraseña es correcta.
 * Protección contra adivinar: tras 10 intentos fallidos se bloquean los ingresos NUEVOS por 1 min,
 * y cada fallo extra duplica la espera (2, 4, 8… hasta 15 min). Los dispositivos que ya entraron
 * en las últimas 6 h siguen funcionando aunque haya bloqueo (así nadie puede dejarte afuera).
 */
function autorizado_(pass) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('PASS_SALT'), hash = props.getProperty('PASS_HASH');
  if (!salt || !hash || typeof pass !== 'string' || !pass) return false;
  const cache = CacheService.getScriptCache();
  const k = 'ok_' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, hash + '|' + pass, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('').slice(0, 40);
  if (cache.get(k)) { cache.put(k, '1', 21600); return true; }      // dispositivo ya verificado: pasa siempre

  const hasta = Number(cache.get('bloqueo_hasta') || 0);
  if (Date.now() < hasta) { const e = new Error('bloqueado'); e.espera = Math.ceil((hasta - Date.now()) / 1000); throw e; }

  if (hashPass_(salt, pass) === hash) { cache.put(k, '1', 21600); cache.remove('fallos'); return true; }

  const fallos = Number(cache.get('fallos') || 0) + 1;
  cache.put('fallos', String(fallos), 3600);
  if (fallos >= 10) {
    const seg = Math.min(900, 60 * Math.pow(2, fallos - 10));
    cache.put('bloqueo_hasta', String(Date.now() + seg * 1000), seg + 5);
  }
  return false;
}

function checkAuth_(pass) {
  try { return autorizado_(pass) ? null : { ok: false, error: 'unauthorized' }; }
  catch (e) { return { ok: false, error: 'locked', espera: e.espera || 60 }; }
}

function doGet(e) {
  return json_({ ok: true, info: 'BankStats API. Usa la página para entrar.' });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

const fmtFecha_ = d => (d instanceof Date) ? Utilities.formatDate(d, CONFIG.ZONA, "yyyy-MM-dd'T'HH:mm") : '';

function movimientoDeFila_(r, fila) {
  return {
    id: String(r[9] || 'fila:' + fila),
    original: String(r[10] || ''),
    fecha: fmtFecha_(r[0]),
    desc: String(r[1]),
    monto: typeof r[2] === 'number' ? r[2] : 0,
    moneda: /\(USD\)\s*$/.test(String(r[1])) ? 'USD' : 'CLP',
    cat: String(r[3]), sub: String(r[4]), fijo: String(r[5]),
    tipo: String(r[6]), medio: String(r[7]), fuente: String(r[8]),
  };
}

function leerMovimientos_(ss) {
  const hm = ss.getSheetByName(CONFIG.HOJA_MOV);
  if (!hm || hm.getLastRow() < 2) return [];
  return hm.getRange(2, 1, hm.getLastRow() - 1, 11).getValues()
    .map((r, i) => ({ r: r, fila: i + 2 }))
    .filter(x => x.r[0] instanceof Date)
    .map(({ r, fila }) => movimientoDeFila_(r, fila));
}

function leerFijosConfig_(ss) {
  const hf = ss.getSheetByName(CONFIG.HOJA_FIJOS);
  return (hf && hf.getLastRow() > 1)
    ? hf.getRange(2, 1, hf.getLastRow() - 1, 4).getValues().filter(r => r[0])
        .map(r => ({ nombre: String(r[0]), emoji: String(r[1]), grupo: String(r[2]),
                     manualDefault: typeof r[3] === 'number' ? r[3] : null }))
    : FIJOS_DEFAULT.map(r => ({ nombre: r[0], emoji: r[1], grupo: r[2], manualDefault: null }));
}

/** Lee una hoja de mes (ej. DIC26). Devuelve [clave 'yyyy-MM', info] o null. */
function leerHojaMes_(h) {
  const m = h.getName().match(new RegExp('^(' + MESES_CORTO.join('|') + ')(\\d{2})$'));
  if (!m) return null;
  const num = v => (typeof v === 'number' ? v : null);
  const clave = `20${m[2]}-${String(MESES_CORTO.indexOf(m[1]) + 1).padStart(2, '0')}`;
  const fijos = [];
  for (const f of h.getRange('G5:L60').getValues()) {
    if (!f[1] || f[1] === 'Total fijos') break;
    fijos.push({ emoji: String(f[0]), nombre: String(f[1]), grupo: String(f[2]),
                 auto: num(f[3]) || 0, manual: num(f[4]), total: num(f[5]) || 0 });
  }
  const ing = h.getRange('R5:S7').getValues();
  const inv = h.getRange('S13:S17').getValues().map(r => num(r[0]) || 0);
  return [clave, {
    hoja: h.getName(),
    fijos: fijos,
    ingresos: { brutoMonth: num(ing[0][0]), brutoExtra: num(ing[1][0]),
                liquidoMonth: num(ing[0][1]) || 0, liquidoExtra: num(ing[1][1]) || 0,
                total: num(ing[2][1]) || 0 },
    inversion: { aportes: inv[0], traspasos: inv[1], total: inv[4] },
  }];
}

/** Meses: todos, o solo las claves pedidas (más rápido). */
function leerMeses_(ss, claves) {
  const meses = {};
  const hojas = claves
    ? claves.map(c => { const m = String(c).split('-'); return ss.getSheetByName(nombreHojaMes_(+m[0], +m[1] - 1)); }).filter(Boolean)
    : ss.getSheets();
  hojas.forEach(h => { const r = leerHojaMes_(h); if (r) meses[r[0]] = r[1]; });
  return meses;
}

const leerReglasWeb_ = ss => leerReglas_(ss).map(r => ({ patron: String(r[0]), cat: String(r[1] || ''), sub: String(r[2] || ''), fijo: String(r[3] || ''), alias: String(r[4] || '') }));

function exportarDatos_() {
  const ss = SpreadsheetApp.getActive();
  return {
    ok: true,
    generado: fmtFecha_(new Date()),
    factorLiquido: CONFIG.FACTOR_LIQUIDO,
    movimientos: leerMovimientos_(ss),
    fijosConfig: leerFijosConfig_(ss),
    meses: leerMeses_(ss),
    inversiones: leerInversiones_(ss),
    prestamos: leerTabla_(ss, 'Prestamos'),
    activos: leerTabla_(ss, 'Activos'),
    metas: leerTabla_(ss, 'Metas'),
    cuotas: leerTabla_(ss, 'Cuotas'),
    reglas: leerReglasWeb_(ss),
    config: leerConfig_(ss),
  };
}

/**
 * Respuesta rápida: solo lo que cambió. La web lo mezcla con lo que ya tiene.
 * patch puede traer: movimientos, movAdd, movDel, reglas, fijosConfig, meses (solo los meses tocados),
 * inversiones, prestamos, activos, metas, cuotas, config.
 */
function respuesta_(patch, extra) {
  return Object.assign({ ok: true, generado: fmtFecha_(new Date()), patch: patch }, extra || {});
}
const TABLA_CLAVE_ = { Inversiones: 'inversiones', Prestamos: 'prestamos', Activos: 'activos', Metas: 'metas', Cuotas: 'cuotas' };
function patchTabla_(ss, tabla) {
  const k = TABLA_CLAVE_[tabla];
  const p = {}; p[k] = tabla === 'Inversiones' ? leerInversiones_(ss) : leerTabla_(ss, tabla);
  if (tabla === 'Inversiones') p.meses = leerMeses_(ss, [Utilities.formatDate(new Date(), CONFIG.ZONA, 'yyyy-MM')]);
  return p;
}

// ============================ REGISTROS MANUALES DESDE LA WEB ============================
//
// Tablas que la web puede agregar/borrar vía POST (con el mismo token).
// También puedes escribir filas a mano en el Sheet (la columna ID puede quedar vacía).
//   Inversiones: ID | Fecha | Cuenta  | Tipo | Monto | Nota   (Aporte · Retiro · Saldo inicial · Saldo final)
//   Prestamos:   ID | Fecha | Persona | Tipo | Monto | Nota   (Presté · Me devolvió · Me prestaron · Devolví)
//   Activos:     ID | Fecha | Item    | Tipo | Valor | Nota   (Activo · Deuda) — último valor por ítem
//   Metas:       ID | Fecha | Meta    | Tipo | Monto | Nota   (Meta = definición · Abono · Retiro)
//   Config:      Clave | Valor (JSON)                          (presupuestos por categoría, etc.)

const TABLAS = {
  Inversiones: { nombre: 'Cuenta', tipos: ['Aporte', 'Retiro', 'Saldo inicial', 'Saldo final'], monto: 'Monto' },
  Prestamos: { nombre: 'Persona', tipos: ['Presté', 'Me devolvió', 'Me prestaron', 'Devolví'], monto: 'Monto' },
  Activos: { nombre: 'Item', tipos: ['Activo', 'Deuda'], monto: 'Valor' },
  // Metas: fila "Meta" = definición (Fecha = fecha objetivo, Monto = objetivo, Nota = emoji). "Abono"/"Retiro" = movimientos.
  Metas: { nombre: 'Meta', tipos: ['Meta', 'Abono', 'Retiro'], monto: 'Monto' },
  // Cuotas: Monto = total de la compra; Nota = JSON {"n":6,"cat":"Compra","sub":"","mov":"<id del movimiento>"}
  Cuotas: { nombre: 'Compra', tipos: ['Compra'], monto: 'Monto total' },
};
const HOJA_CONFIG = 'Config';

function crearTabla_(ss, tabla) {
  let h = ss.getSheetByName(tabla);
  if (h) return h;
  const t = TABLAS[tabla];
  h = ss.insertSheet(tabla);
  h.getRange(1, 1, 1, 6).setValues([['ID', 'Fecha', t.nombre, 'Tipo', t.monto, 'Nota']])
    .setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
  h.setFrozenRows(1);
  h.getRange('B:B').setNumberFormat('dd/MM/yyyy');
  h.getRange('E:E').setNumberFormat('$#,##0');
  h.getRange('D2:D').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(t.tipos, true).setAllowInvalid(false).build());
  h.hideColumns(1);
  return h;
}
function crearHojaInversiones_(ss) { return crearTabla_(ss, 'Inversiones'); }

function leerTabla_(ss, tabla) {
  const h = ss.getSheetByName(tabla);
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, 6).getValues()
    .map((r, i) => ({ r: r, fila: i + 2 }))
    .filter(x => x.r[1] instanceof Date && x.r[2] && typeof x.r[4] === 'number')
    .map(({ r, fila }) => ({
      id: String(r[0] || 'fila:' + fila),
      fecha: Utilities.formatDate(r[1], CONFIG.ZONA, 'yyyy-MM-dd'),
      nombre: String(r[2]), tipo: String(r[3]), monto: r[4], nota: String(r[5] || ''),
    }));
}
// Compatibilidad: la web espera "cuenta" en inversiones
function leerInversiones_(ss) { return leerTabla_(ss, 'Inversiones').map(x => { x.nombre = cuentaInv_(x.nombre); return Object.assign({ cuenta: x.nombre }, x); }); }
// Nombres de cuenta que se juntan en uno solo (ej. "Copec", "COPEC PAY", "Copec Pay" → "COPEC Pay")
const CUENTAS_INV_ = [[/copec/i, 'COPEC Pay']];
function cuentaInv_(nombre) { const n = String(nombre || '').trim(); const c = CUENTAS_INV_.find(([re]) => re.test(n)); return c ? c[1] : n; }

function leerConfig_(ss) {
  const h = ss.getSheetByName(HOJA_CONFIG);
  const out = {};
  if (!h || h.getLastRow() < 1) return out;
  h.getRange(1, 1, h.getLastRow(), 2).getValues().forEach(r => {
    if (!r[0]) return;
    try { out[r[0]] = JSON.parse(r[1]); } catch (e) { out[r[0]] = r[1]; }
  });
  return out;
}
function guardarConfig_(ss, clave, valor) {
  let h = ss.getSheetByName(HOJA_CONFIG);
  if (!h) { h = ss.insertSheet(HOJA_CONFIG); h.hideSheet(); }
  const n = h.getLastRow();
  const claves = n ? h.getRange(1, 1, n, 1).getValues().flat().map(String) : [];
  const i = claves.indexOf(clave);
  const fila = i >= 0 ? i + 1 : n + 1;
  h.getRange(fila, 1, 1, 2).setValues([[clave, JSON.stringify(valor)]]);
}

/**
 * Entrada de la web. Cualquier error se devuelve como JSON {ok:false, error} (nunca la página de error de Google),
 * para que la web pueda mostrar un mensaje claro.
 */
function doPost(e) {
  try {
    return doPostSeguro_(e);
  } catch (err) {
    console.error(err && err.stack || err);
    return json_({ ok: false, error: 'Error en el script: ' + (err && err.message || err) });
  }
}

function doPostSeguro_(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'JSON inválido' }); }
  const denegado = checkAuth_(body.pass);
  if (denegado) return json_(denegado);
  if (body.action === 'get') return json_(exportarDatos_());

  // Un guardado a la vez (evita pisarse). Si hay otro en curso por más de 20 s, avisa en vez de fallar.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: 'Hay otro guardado en curso. Intenta de nuevo en unos segundos.' });
  try {
    const ss = SpreadsheetApp.getActive();

    if (body.action === 'config') {
      if (['presupuestos', 'vencimientos', 'layout', 'categorias'].indexOf(body.clave) < 0) return json_({ ok: false, error: 'Clave inválida' });
      guardarConfig_(ss, body.clave, body.valor || {});
      return json_(respuesta_({ config: leerConfig_(ss) }));
    }

    if (body.action === 'checkMail') { const n = procesarCorreos_(CONFIG.DIAS_REVISION); return json_(Object.assign(exportarDatos_(), { ok: true, nuevos: n })); }
    if (body.action === 'addMov') return json_(agregarMovimiento_(ss, body.item || {}));
    if (body.action === 'saveCats') return json_(guardarCategorias_(ss, body));
    if (body.action === 'setIngresos') return json_(guardarIngresos_(ss, body));
    if (body.action === 'setFijoMes') return json_(guardarFijoMes_(ss, body));
    if (body.action === 'saveFijos') return json_(guardarTiposFijos_(ss, body));
    if (body.action === 'categorize') return json_(categorizarDesdeWeb_(ss, body));
    if (body.action === 'deleteMov') return json_(borrarMovimiento_(ss, String(body.id)));
    if (body.action === 'crearMes') {   // crea la hoja del mes si no existe (nunca regenera una que ya está)
      if (!hojaDeMes_(ss, body.mes)) return json_({ ok: false, error: 'Mes inválido' });
      return json_(respuesta_({ meses: leerMeses_(ss, [body.mes]) }));
    }

    const tabla = body.tabla || 'Inversiones';
    const t = TABLAS[tabla];
    if (!t) return json_({ ok: false, error: 'Tabla inválida' });
    const h = crearTabla_(ss, tabla);

    if (body.action === 'add') {
      const it = body.item || {};
      const m = String(it.fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const monto = Number(it.monto);
      const nombre = tabla === 'Inversiones' ? cuentaInv_(it.nombre || it.cuenta) : String(it.nombre || it.cuenta || '').trim();
      if (!m) return json_({ ok: false, error: 'Fecha inválida' });
      if (!nombre || nombre.length > 60) return json_({ ok: false, error: 'Nombre inválido' });
      if (t.tipos.indexOf(it.tipo) < 0) return json_({ ok: false, error: 'Tipo inválido' });
      if (!isFinite(monto) || monto < 0) return json_({ ok: false, error: 'Monto inválido' });
      h.appendRow([Utilities.getUuid(), new Date(+m[1], +m[2] - 1, +m[3]), nombre, it.tipo, monto,
                   String(it.nota || '').slice(0, 200)]);
      return json_(respuesta_(patchTabla_(ss, tabla)));
    }

    if (body.action === 'delete') {
      const ids = h.getLastRow() > 1 ? h.getRange(2, 1, h.getLastRow() - 1, 1).getValues().flat().map(String) : [];
      const pedidos = Array.isArray(body.ids) ? body.ids.map(String) : [String(body.id)];
      const filas = pedidos.map(id => {
        let fila = ids.indexOf(id) + 2;
        const mf = id.match(/^fila:(\d+)$/);   // filas escritas a mano (sin ID)
        if (fila < 2 && mf && !ids[+mf[1] - 2]) fila = +mf[1];
        return fila;
      }).filter(f => f >= 2);
      if (!filas.length) return json_({ ok: false, error: 'No encontrado' });
      [...new Set(filas)].sort((a, b) => b - a).forEach(f => h.deleteRow(f));   // de abajo hacia arriba
      return json_(respuesta_(patchTabla_(ss, tabla)));
    }
    return json_({ ok: false, error: 'Acción desconocida' });
  } finally {
    lock.releaseLock();
  }
}


// ============================ RESUMEN MENSUAL POR CORREO ============================
// Se envía solo el día 1 de cada mes (~9:00) con el cierre del mes anterior.

function activarResumenMensual_() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'enviarResumenMensual')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('enviarResumenMensual').timeBased().onMonthDay(1).atHour(9).create();
}

function enviarResumenMensual() {
  // Antes de resumir, trae los últimos correos del banco
  try { procesarCorreos_(CONFIG.DIAS_REVISION); } catch (e) {}
  const D = exportarDatos_();
  const hoy = new Date();
  const ant = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const key = Utilities.formatDate(ant, CONFIG.ZONA, 'yyyy-MM');
  const r = construirResumen(D, key);
  const to = CONFIG.EMAIL_RESUMEN || Session.getEffectiveUser().getEmail();
  MailApp.sendEmail({ to: to, subject: r.asunto, htmlBody: r.html, name: "Toto's Bank Stats" });
  try { SpreadsheetApp.getActive().toast('Resumen enviado a ' + to, 'Bank Stats', 5); } catch (e) {}
}

/** Función pura: arma el resumen del mes `key` (yyyy-MM) a partir de exportarDatos_(). */
function construirResumen(D, key) {
  const NO = ['Inversión', 'Ignorar', 'Ingreso'];
  const addM = (k, n) => { const [y, m] = k.split('-').map(Number); const d = new Date(y, m - 1 + n, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const clp = n => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function mes(k) {
    const movs = (D.movimientos || []).filter(m => m.fecha.slice(0, 7) === k);
    const info = (D.meses || {})[k];
    const random = movs.filter(m => !m.fijo && NO.indexOf(m.cat) < 0);
    const fijos = info && info.fijos.length ? info.fijos
      : (D.fijosConfig || []).map(f => ({ nombre: f.nombre, emoji: f.emoji, grupo: f.grupo,
          total: movs.filter(m => m.fijo === f.nombre).reduce((s, m) => s + m.monto, 0) }));
    const fijosTotal = fijos.reduce((s, f) => s + (f.total || 0), 0);
    const randomTotal = random.reduce((s, m) => s + m.monto, 0);
    const cats = {}, catsR = {}, com = {};
    fijos.forEach(f => { if (f.total) cats[f.grupo] = (cats[f.grupo] || 0) + f.total; });
    random.forEach(m => { const c = m.cat || 'Sin categoría'; cats[c] = (cats[c] || 0) + m.monto; catsR[c] = (catsR[c] || 0) + m.monto;
      const n = m.desc.replace(/^MERPAGO\*/i, '').replace(/^Transf\. /, '').trim(); com[n] = (com[n] || 0) + m.monto; });
    const invRegs = (D.inversiones || []).filter(x => x.fecha.slice(0, 7) === k && (x.tipo === 'Aporte' || x.tipo === 'Retiro'));
    const inversion = invRegs.reduce((s, x) => s + (x.tipo === 'Aporte' ? x.monto : -x.monto), 0);
    const recibidos = movs.filter(m => m.cat === 'Ingreso').reduce((s, m) => s + m.monto, 0);
    const ingresos = (info ? (info.ingresos.liquidoMonth || 0) + (info.ingresos.liquidoExtra || 0) : 0) + recibidos;
    return { k, movs, random, fijos, fijosTotal, randomTotal, gastos: fijosTotal + randomTotal, cats, catsR, com,
             ingresos, inversion, neto: ingresos - fijosTotal - randomTotal, sobrante: ingresos - fijosTotal - randomTotal - inversion };
  }

  const M = mes(key), P = mes(addM(key, -1));
  const MES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const [yy, mm] = key.split('-').map(Number);
  const titulo = MES[mm - 1] + ' ' + yy;
  const tieneP = P.gastos > 0;
  const delta = (cur, prev, inv) => {
    if (!tieneP || !prev) return '';
    const d = (cur - prev) / Math.abs(prev), up = d > 0;
    if (Math.abs(d) < 0.02) return '<span style="color:#888">＝</span>';
    const malo = inv ? !up : up;
    return `<span style="color:${malo ? '#d64545' : '#1a9a3a'};font-weight:600">${up ? '▲' : '▼'}${Math.abs(Math.round(d * 100))}%</span>`;
  };

  // Destacados (texto)
  const dest = [];
  if (tieneP) {
    const dg = M.gastos - P.gastos;
    dest.push(`Gastaste <b>${clp(Math.abs(dg))} ${dg > 0 ? 'más' : 'menos'}</b> que en ${MES[(mm + 10) % 12]}.`);
  }
  const topCat = Object.entries(M.catsR).sort((a, b) => b[1] - a[1])[0];
  if (topCat) dest.push(`Tu mayor gasto variable fue <b>${esc(topCat[0])}</b> con ${clp(topCat[1])}.`);
  if (M.ingresos) dest.push(M.sobrante >= 0 ? `Te sobraron <b>${clp(M.sobrante)}</b> después de invertir. 💪`
                                            : `Gastaste <b>${clp(-M.sobrante)}</b> más de lo que entró (después de invertir).`);

  // Presupuestos
  const B = (D.config && D.config.presupuestos) || {};
  const bud = Object.keys(B).filter(c => B[c] > 0).map(c => ({ c, g: M.catsR[c] || 0, t: B[c] }))
    .sort((a, b) => b.g / b.t - a.g / a.t);

  // Fijos que subieron
  const prevF = {}; P.fijos.forEach(f => prevF[f.nombre] = f.total || 0);
  const subieron = M.fijos.filter(f => f.total > 0 && prevF[f.nombre] > 0 && (f.total - prevF[f.nombre]) / prevF[f.nombre] > 0.08 && f.total - prevF[f.nombre] >= 1000)
    .map(f => ({ n: (f.emoji ? f.emoji + ' ' : '') + f.nombre, a: prevF[f.nombre], b: f.total }));

  // Metas
  const metas = {};
  (D.metas || []).forEach(r => { const g = metas[r.nombre] = metas[r.nombre] || { def: null, ah: 0, mes: 0 };
    if (r.tipo === 'Meta') g.def = r;
    else { const v = r.tipo === 'Abono' ? r.monto : -r.monto; if (r.fecha.slice(0, 7) <= key) g.ah += v; if (r.fecha.slice(0, 7) === key) g.mes += v; } });
  const metasL = Object.entries(metas).filter(([, g]) => g.def && g.ah < g.def.monto);

  // ---------- HTML (estilos inline para clientes de correo) ----------
  const card = (inner) => `<div style="background:#fff;border:1px solid #e6e6ea;border-radius:14px;padding:16px 18px;margin:0 0 14px">${inner}</div>`;
  const h2 = t => `<div style="font-size:12px;font-weight:700;color:#777;text-transform:uppercase;letter-spacing:.6px;margin:0 0 10px">${t}</div>`;
  const row = (a, b, c) => `<tr><td style="padding:6px 0;border-bottom:1px solid #f0f0f3;font-size:14px;color:#222">${a}</td><td style="padding:6px 0;border-bottom:1px solid #f0f0f3;text-align:right;font-size:14px;color:#222;white-space:nowrap">${b}</td><td style="padding:6px 0 6px 10px;border-bottom:1px solid #f0f0f3;text-align:right;font-size:12px;white-space:nowrap;width:60px">${c || ''}</td></tr>`;
  const table = rows => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">${rows}</table>`;
  const kpi = (l, v, d) => `<td style="padding:6px;width:50%"><div style="background:#f6f6f8;border-radius:12px;padding:12px"><div style="font-size:12px;color:#777">${l}</div><div style="font-size:20px;font-weight:700;color:#111;margin-top:2px">${v}</div><div style="font-size:12px;margin-top:2px">${d || '&nbsp;'}</div></div></td>`;

  const catRows = Object.entries(M.cats).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([c, v]) => row(esc(c), clp(v), delta(v, P.cats[c] || 0))).join('');
  const comRows = Object.entries(M.com).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([c, v], i) => row(`${i + 1}. ${esc(c)}`, clp(v), '')).join('');
  const budRows = bud.map(x => { const p = x.g / x.t, col = p > 1 ? '#d64545' : p >= .8 ? '#c98a00' : '#1a9a3a';
    return `<div style="margin:0 0 10px"><div style="font-size:13.5px;color:#222">${esc(x.c)} <span style="float:right;color:#555">${clp(x.g)} / ${clp(x.t)}</span></div>
      <div style="height:8px;background:#eee;border-radius:5px;margin-top:5px;overflow:hidden"><div style="height:8px;width:${Math.min(p, 1) * 100}%;background:${col};border-radius:5px"></div></div>
      <div style="font-size:12px;color:${col};margin-top:3px;font-weight:600">${p > 1 ? '✕ Excedido en ' + clp(x.g - x.t) : (p >= .8 ? '⚠ ' : '✓ ') + Math.round(p * 100) + '% usado'}</div></div>`; }).join('');
  const metaRows = metasL.map(([n, g]) => { const p = g.ah / g.def.monto;
    return `<div style="margin:0 0 10px"><div style="font-size:13.5px;color:#222">${esc(g.def.nota || '🎯')} ${esc(n)} <span style="float:right;color:#555">${clp(g.ah)} / ${clp(g.def.monto)}</span></div>
      <div style="height:8px;background:#eee;border-radius:5px;margin-top:5px;overflow:hidden"><div style="height:8px;width:${Math.min(p, 1) * 100}%;background:#00a888;border-radius:5px"></div></div>
      <div style="font-size:12px;color:#777;margin-top:3px">${Math.round(p * 100)}% · este mes ${g.mes >= 0 ? '+' : ''}${clp(g.mes)}</div></div>`; }).join('');

  const html = `<!DOCTYPE html><html><body style="margin:0;background:#f1f1f4;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:20px 14px">
    <div style="font-size:13px;color:#777">💸 Toto's Bank Stats · resumen mensual</div>
    <div style="font-size:26px;font-weight:800;color:#111;margin:2px 0 14px;text-transform:capitalize">${titulo}</div>
    ${card(`<div style="font-size:13px;color:#777">Gastaste</div><div style="font-size:34px;font-weight:800;color:#111;letter-spacing:-.5px">${clp(M.gastos)}</div>
      <div style="font-size:13px;color:#555;margin-top:2px">Fijos ${clp(M.fijosTotal)} · Variables ${clp(M.randomTotal)} ${tieneP ? '· vs mes anterior ' + delta(M.gastos, P.gastos) : ''}</div>
      ${dest.length ? `<ul style="margin:12px 0 0;padding-left:18px;font-size:14px;color:#333;line-height:1.5">${dest.map(d => `<li>${d}</li>`).join('')}</ul>` : ''}`)}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:-6px 0 8px"><tr>${kpi('Ingresos líquidos', clp(M.ingresos), delta(M.ingresos, P.ingresos, true))}${kpi('Neto', clp(M.neto), delta(M.neto, P.neto, true))}</tr>
      <tr>${kpi('Invertido', clp(M.inversion), delta(M.inversion, P.inversion, true))}${kpi('Sobrante', clp(M.sobrante), delta(M.sobrante, P.sobrante, true))}</tr></table>
    ${catRows ? card(h2('Por categoría') + table(catRows)) : ''}
    ${budRows ? card(h2('Presupuestos') + budRows) : ''}
    ${subieron.length ? card(h2('⚠️ Cargos que subieron') + table(subieron.map(x => row(esc(x.n), clp(x.a) + ' → <b>' + clp(x.b) + '</b>',
        `<span style="color:#d64545;font-weight:600">+${Math.round((x.b - x.a) / x.a * 100)}%</span>`)).join(''))) : ''}
    ${comRows ? card(h2('Dónde más gastaste') + table(comRows)) : ''}
    ${metaRows ? card(h2('🎯 Metas de ahorro') + metaRows) : ''}
    ${CONFIG.WEB_URL ? `<div style="text-align:center;margin:16px 0"><a href="${esc(CONFIG.WEB_URL)}" style="background:#2b7be0;color:#fff;text-decoration:none;padding:11px 20px;border-radius:10px;font-weight:600;font-size:14px;display:inline-block">Ver detalle en BankStats</a></div>` : ''}
    <div style="font-size:11px;color:#999;text-align:center;margin-top:10px">Generado automáticamente por tu Apps Script de Bank Stats.</div>
  </div></body></html>`;

  return { asunto: `💸 Resumen de ${titulo}: gastaste ${clp(M.gastos)}${tieneP ? ' (' + (M.gastos > P.gastos ? '▲' : '▼') + Math.abs(Math.round((M.gastos - P.gastos) / P.gastos * 100)) + '%)' : ''}`, html };
}


// ============================ MOVIMIENTOS DESDE LA WEB ============================

function filaDeMovimiento_(h, id) {
  const ids = h.getLastRow() > 1 ? h.getRange(2, 10, h.getLastRow() - 1, 1).getValues().flat().map(String) : [];
  let fila = ids.indexOf(id) + 2;
  const mf = id.match(/^fila:(\d+)$/);
  if (fila < 2 && mf && !ids[+mf[1] - 2]) fila = +mf[1];
  return fila >= 2 ? fila : 0;
}

/** Registro rápido: agrega un gasto manual (Líder, efectivo, etc.). */
function agregarMovimiento_(ss, it) {
  const m = String(it.fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  const monto = Number(it.monto);
  const desc = String(it.desc || '').trim().slice(0, 80);
  if (!m) return { ok: false, error: 'Fecha inválida' };
  if (!desc) return { ok: false, error: 'Falta la descripción' };
  if (!isFinite(monto) || monto <= 0) return { ok: false, error: 'Monto inválido' };
  const h = crearHojaMovimientos_(ss);
  const fecha = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0));
  const id = Utilities.getUuid();
  const fila = [fecha, desc, monto,
    String(it.cat || ''), String(it.sub || ''), String(it.fijo || ''), 'Manual', String(it.medio || 'Manual'), 'Manual', id, ''];
  h.getRange(h.getLastRow() + 1, 1, 1, MOV_HEADERS.length).setValues([fila]);
  h.getRange(2, 1, h.getLastRow() - 1, MOV_HEADERS.length).sort({ column: 1, ascending: false });
  const p = { movAdd: movimientoDeFila_(fila, 0) };
  const mi = sincronizarInvMovs_(ss);
  if (mi.length) patchInv_(ss, p, mi);
  return respuesta_(p, { id: id });
}

/**
 * Cambia la categoría de un movimiento y, si viene "patron", crea/actualiza una regla
 * para que todos los siguientes de ese comercio queden igual (y opcionalmente los anteriores).
 */
function categorizarDesdeWeb_(ss, b) {
  const h = ss.getSheetByName(CONFIG.HOJA_MOV);
  if (!h) return { ok: false, error: 'Sin movimientos' };
  const fila = filaDeMovimiento_(h, String(b.id));
  if (!fila) return { ok: false, error: 'Movimiento no encontrado' };
  const cat = String(b.cat || ''), sub = String(b.sub || ''), fijo = String(b.fijo || '');
  const alias = String(b.alias || '').trim().slice(0, 80);
  const r = h.getRange(fila, 1, 1, 11).getValues()[0];
  r[3] = cat; r[4] = sub; r[5] = fijo;
  if (alias) { if (!r[10]) r[10] = r[1]; r[1] = alias; }
  h.getRange(fila, 1, 1, 11).setValues([r]);

  const patron = String(b.patron || '').trim().slice(0, 120);
  let n = 0;
  if (patron) {
    const hr = crearHojaReglas_(ss);
    // quita una regla anterior con el mismo patrón y agrega la nueva ARRIBA (gana sobre las genéricas)
    if (hr.getLastRow() > 1) {
      const pats = hr.getRange(2, 1, hr.getLastRow() - 1, 1).getValues().flat().map(x => String(x).trim().toUpperCase());
      for (let i = pats.length - 1; i >= 0; i--) if (pats[i] === patron.toUpperCase()) hr.deleteRow(i + 2);
    }
    hr.insertRowBefore(2);
    hr.getRange(2, 1, 1, 5).setValues([[patron, cat, sub, fijo, alias]]);

    if (b.aplicarAnteriores && h.getLastRow() > 1) {
      const rango = h.getRange(2, 1, h.getLastRow() - 1, 11);
      const datos = rango.getValues();
      datos.forEach(f => {
        if (coincide_(f[10] || f[1], patron)) {
          f[3] = cat; f[4] = sub; f[5] = fijo;
          if (alias) { if (!f[10]) f[10] = f[1]; f[1] = alias; }
          n++;
        }
      });
      rango.setValues(datos);
    }
  }
  // Si se aplicó a varios, devuelve todos los movimientos; si no, solo el editado
  const p = { reglas: leerReglasWeb_(ss) };
  if (n) p.movimientos = leerMovimientos_(ss);
  else p.movUpd = movimientoDeFila_(h.getRange(fila, 1, 1, 11).getValues()[0], fila);
  const mi = sincronizarInvMovs_(ss);
  if (mi.length) patchInv_(ss, p, mi);
  return respuesta_(p, { aplicados: n });
}

/**
 * Movimientos con categoría "Inversión" → aporte en la hoja Inversiones (ID "mv:<id del movimiento>").
 * Sincroniza TODO (desde CONFIG.INV_DESDE): cada movimiento Inversión tiene su aporte, y los "mv:" cuyo
 * movimiento se borró o cambió de categoría se quitan. Si ya hay un aporte igual que no viene de un movimiento
 * (registrado a mano, o el APV leído del correo de Banchile: mismo monto ±N días), ese lo cubre y no se duplica.
 * Cada aporte cubre a UN solo movimiento (dos inversiones del mismo monto el mismo día cuentan las dos).
 * Devuelve los meses ("yyyy-MM") que cambiaron.
 */
function sincronizarInvMovs_(ss) {
  const hm = ss.getSheetByName(CONFIG.HOJA_MOV);
  const movs = hm && hm.getLastRow() > 1 ? hm.getRange(2, 1, hm.getLastRow() - 1, 11).getValues() : [];
  const desde = new Date(CONFIG.INV_DESDE + 'T00:00:00');
  const dia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const quieren = movs.filter(r => r[3] === 'Inversión' && r[9] && !/^fila:/.test(String(r[9])) &&
    r[0] instanceof Date && r[0] >= desde && typeof r[2] === 'number' && r[2] > 0)
    .sort((a, b) => a[0] - b[0]);

  const hInv = crearTabla_(ss, 'Inversiones');
  const inv = hInv.getLastRow() > 1 ? hInv.getRange(2, 1, hInv.getLastRow() - 1, 6).getValues() : [];
  // Junta en la hoja los nombres de cuenta que son la misma (ej. variantes de Copec → "COPEC Pay")
  const colCuenta = inv.map(x => [cuentaInv_(x[2])]);
  if (colCuenta.some((c, i) => c[0] !== String(inv[i][2]))) { hInv.getRange(2, 3, inv.length, 1).setValues(colCuenta); colCuenta.forEach((c, i) => inv[i][2] = c[0]); }
  const ids = inv.map(r => String(r[0]));
  const idsQuieren = new Set(quieren.map(r => 'mv:' + r[9]));
  const usados = new Set();   // aportes (no "mv:") que ya cubren a un movimiento
  const norm = x => normalizar_(String(x || ''));
  const nuevas = [], meses = new Set();
  const clave = d => Utilities.formatDate(d, CONFIG.ZONA, 'yyyy-MM');

  quieren.forEach(r => {
    const invId = 'mv:' + r[9];
    if (ids.indexOf(invId) >= 0) return;   // ya tiene su aporte
    const d = dia(r[0]), texto = norm(r[4] + ' ' + r[1] + ' ' + r[10]);
    const cands = inv.map((x, i) => ({ x, i })).filter(({ x, i }) => !usados.has(i) && !/^mv:/.test(String(x[0])) &&
      x[3] === 'Aporte' && Number(x[4]) === r[2] && x[1] instanceof Date && Math.abs(dia(x[1]) - d) <= CONFIG.DIAS_DUPLICADO * 864e5);
    if (cands.length) {
      // prefiere el de la misma cuenta (ej. "APV" con el APV de Banchile), y si no, el de fecha más cercana
      const parecida = c => { const n = norm(c.x[2]); return n && (texto.indexOf(n) >= 0 || n.split(' ').some(w => w.length >= 3 && texto.indexOf(w) >= 0)); };
      cands.sort((a, b) => (parecida(b) - parecida(a)) || (Math.abs(dia(a.x[1]) - d) - Math.abs(dia(b.x[1]) - d)));
      usados.add(cands[0].i);
      return;
    }
    nuevas.push([invId, d, cuentaInv_(r[4] || r[1]) || 'Inversión', 'Aporte', r[2], 'Movimiento · ' + String(r[1]).slice(0, 150)]);
    meses.add(clave(d));
  });

  const quitar = [];
  inv.forEach((x, i) => { if (/^mv:/.test(ids[i]) && !idsQuieren.has(ids[i])) { quitar.push(i + 2); if (x[1] instanceof Date) meses.add(clave(x[1])); } });
  quitar.sort((a, b) => b - a).forEach(f => hInv.deleteRow(f));
  if (nuevas.length) hInv.getRange(hInv.getLastRow() + 1, 1, nuevas.length, 6).setValues(nuevas);
  return [...meses];
}

/** Agrega al patch las inversiones y los meses tocados (para que la web los vea al tiro). */
function patchInv_(ss, p, claves) {
  SpreadsheetApp.flush();   // que la hoja del mes recalcule "Aportes − retiros" antes de leerla
  p.inversiones = leerInversiones_(ss);
  p.meses = Object.assign(p.meses || {}, leerMeses_(ss, claves));
  return p;
}

function borrarMovimiento_(ss, id) {
  const h = ss.getSheetByName(CONFIG.HOJA_MOV);
  const fila = h ? filaDeMovimiento_(h, id) : 0;
  if (!fila) return { ok: false, error: 'No encontrado' };
  const [fuente, gmId] = h.getRange(fila, 9, 1, 2).getValues()[0].map(String);
  // Si vino de un correo, se recuerda su id para que la próxima revisión no lo vuelva a importar
  if (fuente !== 'Manual' && gmId && !/^fila:/.test(gmId)) {
    const props = PropertiesService.getScriptProperties();
    const borrados = JSON.parse(props.getProperty('BORRADOS') || '[]');
    if (borrados.indexOf(gmId) < 0) borrados.push(gmId);
    props.setProperty('BORRADOS', JSON.stringify(borrados.slice(-350)));   // ~7 KB (límite: 9 KB por propiedad)
  }
  h.deleteRow(fila);
  const p = { movDel: id };
  const mi = sincronizarInvMovs_(ss);   // si tenía aporte en Inversiones, se quita
  if (mi.length) patchInv_(ss, p, mi);
  return respuesta_(p);
}


// ============================ IDIOMA DE LAS FÓRMULAS ============================
// En planillas con configuración regional que usa coma decimal (ej. Español-Chile),
// los argumentos se separan con ";" en vez de ",". Las fórmulas del script se escriben con ","
// y aquí se convierten si hace falta (si no, aparece #ERROR!).

function usaPuntoYComa_(ss) {
  const loc = String(ss.getSpreadsheetLocale() || 'en_US');
  // Locales con punto decimal (usan ","); todos los demás usan ";"
  const punto = /^(en|ja|zh|ko|th|he|iw|hi|ms|fil|tl|ga|cy|sw)(_|$)|^es_(MX|US|419|DO|GT|HN|NI|PA|PE|PR|SV)$/;
  return !punto.test(loc);
}

/** Cambia "," por ";" fuera de los textos entre comillas. */
function convertirSeparadores_(f) {
  let out = '', enTexto = false;
  for (const ch of f) {
    if (ch === '"') enTexto = !enTexto;
    out += (!enTexto && ch === ',') ? ';' : ch;
  }
  return out;
}

function adaptarFormulasAlIdioma_(h) {
  const ss = h.getParent();
  if (!usaPuntoYComa_(ss)) return 0;
  const rango = h.getDataRange();
  const formulas = rango.getFormulas();
  let n = 0;
  formulas.forEach((fila, i) => fila.forEach((f, j) => {
    if (f && f.indexOf(',') >= 0) {
      const g = convertirSeparadores_(f);
      if (g !== f) { h.getRange(i + 1, j + 1).setFormula(g); n++; }
    }
  }));
  return n;
}

/** Menú: repara las hojas de mes ya creadas (DIC26, etc.). */
function repararFormulas() {
  const ss = SpreadsheetApp.getActive();
  const re = new RegExp('^(' + MESES_CORTO.join('|') + ')(\\d{2})$');
  let n = 0;
  ss.getSheets().filter(h => re.test(h.getName())).forEach(h => {
    // también corrige el factor líquido con decimales de versiones anteriores
    ['S5', 'S6'].forEach(a => {
      const f = h.getRange(a).getFormula();
      if (/\*0[.,]\d+/.test(f)) h.getRange(a).setFormula(f.replace(/\*0[.,](\d+)/, (m, d) => '*' + d + '/' + Math.pow(10, d.length)));
    });
    n += adaptarFormulasAlIdioma_(h);
  });
  SpreadsheetApp.getUi().alert(`Listo ✅ ${n} fórmulas corregidas.`);
}


// ============================ INGRESOS Y FIJOS DESDE LA WEB ============================

function hojaDeMes_(ss, clave) {
  const m = String(clave || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const nombre = nombreHojaMes_(+m[1], +m[2] - 1);
  return ss.getSheetByName(nombre) || crearMes(+m[1], +m[2]);
}

/** Ingresos brutos del mes (Month y Extra). La hoja calcula el líquido. */
function guardarIngresos_(ss, b) {
  const h = hojaDeMes_(ss, b.mes);
  if (!h) return { ok: false, error: 'Mes inválido' };
  const v = x => (x === '' || x == null) ? '' : (isFinite(Number(x)) && Number(x) >= 0 ? Number(x) : null);
  const month = v(b.month), extra = v(b.extra);
  if (month === null || extra === null) return { ok: false, error: 'Monto inválido' };
  h.getRange('R5:R6').setValues([[month], [extra]]);
  return respuesta_({ meses: leerMeses_(ss, [b.mes]) });
}

/** Montos manuales de fijos en un mes. items: [{nombre, monto}] ('' = volver a usar el monto del correo). */
function guardarFijoMes_(ss, b) {
  let h = hojaDeMes_(ss, b.mes);
  if (!h) return { ok: false, error: 'Mes inválido' };
  const items = Array.isArray(b.items) ? b.items : [{ nombre: b.nombre, monto: b.monto }];
  let nombres = h.getRange('H5:H60').getValues().flat().map(String);
  if (items.some(it => nombres.indexOf(String(it.nombre)) < 0)) {   // fijo agregado después de crear la hoja
    const m = b.mes.split('-'); h = crearMes(+m[0], +m[1]);
    nombres = h.getRange('H5:H60').getValues().flat().map(String);
  }
  for (const it of items) {
    const i = nombres.indexOf(String(it.nombre));
    if (i < 0) return { ok: false, error: `"${it.nombre}" no existe en la hoja Fijos` };
    const monto = (it.monto === '' || it.monto == null) ? '' : Number(it.monto);
    if (monto !== '' && (!isFinite(monto) || monto < 0)) return { ok: false, error: 'Monto inválido' };
    h.getRange(5 + i, 11).setValue(monto);
  }
  return respuesta_({ meses: leerMeses_(ss, [b.mes]) });
}

/** Reemplaza la lista de tipos de fijos y regenera la hoja del mes (conserva montos manuales). */
function guardarTiposFijos_(ss, b) {
  const lista = (Array.isArray(b.lista) ? b.lista : [])
    .map(f => [String(f.nombre || '').trim().slice(0, 40), String(f.emoji || '').slice(0, 4), String(f.grupo || 'Cuentas').trim().slice(0, 30),
               (f.montoDefault === '' || f.montoDefault == null || !isFinite(Number(f.montoDefault))) ? '' : Number(f.montoDefault)])
    .filter(f => f[0]);
  if (!lista.length) return { ok: false, error: 'La lista está vacía' };
  if (new Set(lista.map(f => f[0].toUpperCase())).size !== lista.length) return { ok: false, error: 'Hay nombres repetidos' };
  const h = crearHojaFijos_(ss);
  if (h.getLastRow() > 1) h.getRange(2, 1, h.getLastRow() - 1, 4).clearContent();
  h.getRange(2, 1, lista.length, 4).setValues(lista);
  // Regenera el mes que estás viendo y el actual
  const hoy = new Date();
  const claves = [...new Set([b.mes, Utilities.formatDate(hoy, CONFIG.ZONA, 'yyyy-MM')].filter(Boolean))];
  claves.forEach(c => { const m = c.split('-'); if (ss.getSheetByName(nombreHojaMes_(+m[0], +m[1] - 1))) crearMes(+m[0], +m[1]); });
  return respuesta_({ fijosConfig: leerFijosConfig_(ss), meses: leerMeses_(ss, claves) });
}


// ============================ CATEGORÍAS EDITABLES ============================
/** Guarda la lista de categorías y aplica renombres en Movimientos, Reglas y presupuestos. */
function guardarCategorias_(ss, b) {
  const lista = (Array.isArray(b.lista) ? b.lista : []).map(x => String(x).trim().slice(0, 30)).filter(Boolean);
  if (!lista.length) return { ok: false, error: 'La lista está vacía' };
  const renames = (Array.isArray(b.renames) ? b.renames : []).filter(r => r && r.de && r.a && r.de !== r.a)
    .map(r => ({ de: String(r.de), a: String(r.a).trim().slice(0, 30) }));
  const mapa = {}; renames.forEach(r => mapa[r.de] = r.a);
  if (renames.length) {
    const hm = ss.getSheetByName(CONFIG.HOJA_MOV);
    if (hm && hm.getLastRow() > 1) {
      const rg = hm.getRange(2, 4, hm.getLastRow() - 1, 1), v = rg.getValues();
      rg.setValues(v.map(r => [mapa[r[0]] || r[0]]));
    }
    const hr = ss.getSheetByName(CONFIG.HOJA_REGLAS);
    if (hr && hr.getLastRow() > 1) {
      const rg = hr.getRange(2, 2, hr.getLastRow() - 1, 1), v = rg.getValues();
      rg.setValues(v.map(r => [mapa[r[0]] || r[0]]));
    }
    const cfg = leerConfig_(ss);
    if (cfg.presupuestos) {
      const p = {}; Object.keys(cfg.presupuestos).forEach(k => p[mapa[k] || k] = cfg.presupuestos[k]);
      guardarConfig_(ss, 'presupuestos', p);
    }
  }
  guardarConfig_(ss, 'categorias', lista);
  const patch = { config: leerConfig_(ss) };
  if (renames.length) { patch.movimientos = leerMovimientos_(ss); patch.reglas = leerReglasWeb_(ss); }
  return respuesta_(patch);
}
