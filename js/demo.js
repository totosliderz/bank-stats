// Datos de ejemplo del modo demo
// (Toto's Bank Stats — los archivos se cargan en el orden de index.html y comparten variables globales)

// ====================== datos demo ======================
function demoData() {
  const now = new Date();
  const movs = [], meses = {};
  const pick = a => a[Math.floor(rnd() * a.length)];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const random = [
    ['MERPAGO*ARAMARK', 'Comida', '', 1800, 4500], ['STARBUCKS', 'Comida', '', 2900, 5200], ['LIDER', 'Comida', 'Supermercado', 15000, 70000],
    ['UBER', 'Transporte', '', 3200, 9000], ['CABIFY', 'Transporte', '', 3500, 8000], ['CRUZ VERDE', 'Salud', 'Meds', 4000, 25000],
    ['MERCADOLIBRE', 'Compra', '', 9000, 60000], ['CARD KINGDOM', 'MTG', '', 5000, 40000], ['SUSHI BLUE', 'Comida', '', 9000, 22000],
    ['STEAMGAMES.COM', 'Compra', 'Gaming', 6000, 25000], ['RAPPI', 'Comida', 'Delivery', 8000, 19000], ['FALABELLA', 'Regalo', '', 12000, 45000],
  ];
  const fijosConfig = [
    ['WOM','📱','Cuentas'],['Movistar Internet','🛜','Cuentas'],['Aguas','💧','Cuentas'],['Luz','⚡','Cuentas'],['YouTube','▶️','Cuentas'],
    ['Tidal','🎵','Cuentas'],['Bencina','⛽','Transporte'],['TAG','🚧','Transporte'],['Seguro auto','🛟','Transporte'],
    ['Dividendo','🏠','Casa'],['Gastos comunes','💵','Casa'],['CAE','🎓','Créditos y Seguros'],['Crédito BancoChile','🏦','Créditos y Seguros'],
    ['Isapre','🏥','Créditos y Seguros'],['Otros seguros','🛡️','Créditos y Seguros'],
  ].map(([nombre, emoji, grupo]) => ({ nombre, emoji, grupo, manualDefault: null }));
  const fijoMonto = { 'WOM': 49479, 'Movistar Internet': 25033, 'Aguas': 5100, 'Luz': 34194, 'YouTube': 5500, 'Tidal': 3100, 'Bencina': 42224,
    'TAG': 18000, 'Seguro auto': 34046, 'Dividendo': 1136838, 'Gastos comunes': 58893, 'CAE': 151980, 'Crédito BancoChile': 415948, 'Isapre': 109322, 'Otros seguros': 45000 };
  const porCorreo = ['WOM', 'Movistar Internet', 'YouTube', 'Tidal', 'Bencina', 'TAG'];
  const f2 = (y, m, d, h, mi) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
  for (let back = 13; back >= 0; back--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const y = dt.getFullYear(), mo = dt.getMonth() + 1, nd = new Date(y, mo, 0).getDate();
    const lastDay = back === 0 ? now.getDate() : nd;
    const n = Math.round(lastDay * (1.1 + rnd() * .6));
    for (let i = 0; i < n; i++) {
      const [desc, cat, sub, lo, hi] = pick(random);
      const d = 1 + Math.floor(rnd() * lastDay);
      const usd = desc.startsWith('STEAM');
      movs.push({ fecha: f2(y, mo, d, 8 + Math.floor(rnd() * 14), Math.floor(rnd() * 60)), desc: usd ? desc + ' (USD)' : desc,
        monto: usd ? Math.round((lo + rnd() * (hi - lo)) / 95) / 10 : Math.round((lo + rnd() * (hi - lo)) / 10) * 10, moneda: usd ? 'USD' : 'CLP',
        cat, sub, fijo: '', tipo: 'Compra crédito', medio: 'TC *3912', fuente: 'Correo' });
    }
    const fijos = fijosConfig.map(f => {
      const v = Math.round(fijoMonto[f.nombre] * (0.95 + rnd() * .1));
      const auto = porCorreo.includes(f.nombre) && (back > 0 || rnd() > .4);
      const manual = !porCorreo.includes(f.nombre) && (back > 0 || rnd() > .35);
      if (auto) movs.push({ fecha: f2(y, mo, Math.min(3 + Math.floor(rnd() * 20), lastDay), 10, 0), desc: f.nombre.toUpperCase(), monto: v, moneda: 'CLP',
        cat: '', sub: '', fijo: f.nombre, tipo: 'Compra crédito', medio: 'TC *3912', fuente: 'Correo' });
      return { ...f, auto: auto ? v : 0, manual: manual ? v : null, total: auto || manual ? v : 0 };
    });
    movs.push({ fecha: f2(y, mo, Math.min(6, lastDay), 9, 30), desc: 'Transf. Copec Pay SpA', monto: 150000, moneda: 'CLP', cat: 'Inversión', sub: 'Copec Pay', fijo: '', tipo: 'Transferencia', medio: 'Cuenta corriente', fuente: 'Correo' });
    const bruto = 4500000, extra = back % 2 ? 600000 : 0;
    meses[`${y}-${String(mo).padStart(2, '0')}`] = {
      hoja: ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEPT','OCT','NOV','DIC'][mo - 1] + String(y).slice(-2),
      fijos, ingresos: { brutoMonth: bruto, brutoExtra: extra, liquidoMonth: bruto * .8475, liquidoExtra: extra * .8475, total: (bruto + extra) * .8475 },
      inversion: { apv: 250000, btg: 250000, racional: 100000, traspasos: 150000, total: 750000 },
    };
  }
  const inversiones = []; let iid = 0;
  const cuentas = [['APV Banco de Chile', 8200000, 250000, .006], ['BTG Pactual', 5400000, 250000, .008], ['Racional', 2100000, 100000, .012]];
  cuentas.forEach(([c, ini, ap, mu]) => {
    let saldo = ini;
    for (let back = 11; back >= 0; back--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - back, 1);
      const y = dt.getFullYear(), mo = dt.getMonth() + 1;
      if (back === 11) inversiones.push({ id: 'd' + iid++, fecha: f2(y, mo, 1, 0, 0).slice(0, 10), cuenta: c, tipo: 'Saldo inicial', monto: ini, nota: '' });
      inversiones.push({ id: 'd' + iid++, fecha: f2(y, mo, 5, 0, 0).slice(0, 10), cuenta: c, tipo: 'Aporte', monto: ap, nota: 'Aporte mensual' });
      saldo += ap;
      saldo = Math.round(saldo * (1 + mu + (rnd() - .45) * (c === 'Racional' ? .06 : .02)));
      if (back > 0) inversiones.push({ id: 'd' + iid++, fecha: f2(y, mo, 28, 0, 0).slice(0, 10), cuenta: c, tipo: 'Saldo final', monto: saldo, nota: '' });
    }
  });
  const d0 = new Date(now.getFullYear(), now.getMonth() - 11, 3), iso = d => d.toISOString().slice(0, 10);
  const activos = [
    { id: 'a1', fecha: iso(d0), nombre: 'Depto', tipo: 'Activo', monto: 145000000, nota: '' },
    { id: 'a2', fecha: iso(d0), nombre: 'Auto', tipo: 'Activo', monto: 9500000, nota: '' },
  ];
  for (let back = 11, deuda = 118000000; back >= 0; back--, deuda -= 420000)
    activos.push({ id: 'h' + back, fecha: iso(new Date(now.getFullYear(), now.getMonth() - back, 5)), nombre: 'Crédito hipotecario', tipo: 'Deuda', monto: deuda, nota: '' });
  activos.push({ id: 'a3', fecha: iso(new Date(now.getFullYear(), now.getMonth() - 5, 10)), nombre: 'Depto', tipo: 'Activo', monto: 149000000, nota: 'Tasación' });
  const prestamos = [
    { id: 'p1', fecha: iso(new Date(now.getFullYear(), now.getMonth() - 3, 8)), nombre: 'Amigo (demo)', tipo: 'Presté', monto: 469990, nota: '' },
    { id: 'p2', fecha: iso(new Date(now.getFullYear(), now.getMonth() - 1, 2)), nombre: 'Amigo (demo)', tipo: 'Me devolvió', monto: 170000, nota: '' },
    { id: 'p3', fecha: iso(new Date(now.getFullYear(), now.getMonth() - 2, 15)), nombre: 'Familiar (demo)', tipo: 'Me prestaron', monto: 1000000, nota: 'Muebles depto' },
    { id: 'p4', fecha: iso(new Date(now.getFullYear(), now.getMonth(), 1)), nombre: 'Familiar (demo)', tipo: 'Devolví', monto: 250000, nota: '' },
  ];
  const metas = [];
  const addM = (nombre, emoji, objetivo, mesesHasta, abono, nAbonos) => {
    metas.push({ id: 'm' + nombre, fecha: iso(new Date(now.getFullYear(), now.getMonth() + mesesHasta, 15)), nombre, tipo: 'Meta', monto: objetivo, nota: emoji });
    for (let i = nAbonos - 1; i >= 0; i--) metas.push({ id: 'm' + nombre + i, fecha: iso(new Date(now.getFullYear(), now.getMonth() - i, 2)), nombre, tipo: 'Abono', monto: abono, nota: '' });
  };
  addM('Viaje a Japón', '✈️', 3000000, 10, 200000, 5);
  addM('Batería nueva', '🥁', 800000, 2, 100000, 4);
  addM('Fondo de emergencia', '🛟', 6000000, 18, 300000, 8);
  const config = { presupuestos: { 'Comida': 250000, 'MTG': 60000, 'Compra': 150000, 'Transporte': 60000 },
    vencimientos: { 'Dividendo': 5, 'Gastos comunes': 10, 'CAE': 15, 'Crédito BancoChile': 12, 'Isapre': 10, 'Luz': 18, 'Aguas': 22, 'WOM': 20, 'Movistar Internet': 25, 'YouTube': 8, 'Tidal': 14, 'Seguro auto': 28, 'Otros seguros': 28 } };
  // suscripción de ejemplo que sube de precio este mes
  for (let back = 3; back >= 0; back--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - back, 1);
    movs.push({ fecha: f2(dt.getFullYear(), dt.getMonth() + 1, Math.min(4, now.getDate()), 9, 0), desc: 'NETFLIX.COM', monto: back ? 9990 : 11990, moneda: 'CLP', cat: 'Compra', sub: 'Suscripción', fijo: '', tipo: 'Compra crédito', medio: 'TC *3912', fuente: 'Correo' });
  }
  movs.forEach((m, i) => { m.id = m.id || 'mv' + i; m.original = m.original || ''; });
  movs.push({ id: 'mvKIOSKO', fecha: f2(now.getFullYear(), now.getMonth() + 1, Math.min(3, now.getDate()), 13, 10), desc: 'MERPAGO*KSK8821', monto: 3500, moneda: 'CLP', cat: '', sub: '', fijo: '', tipo: 'Compra crédito', medio: 'TC *3912', fuente: 'Correo', original: '' });
  const pm = new Date(now.getFullYear(), now.getMonth() - 2, 14);
  const cuotas = [{ id: 'c1', fecha: iso(pm), nombre: 'Refrigerador Ripley', tipo: 'Compra', monto: 410980, nota: JSON.stringify({ n: 6, cat: 'Casa', sub: 'Depto' }) }];
  const reglas = [];
  return { ok: true, inversiones, activos, prestamos, metas, cuotas, reglas, config, generado: f2(now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()), movimientos: movs, fijosConfig, meses };
}

let rsz; let lastNarrow = narrow();
window.addEventListener('resize', () => { clearTimeout(rsz); rsz = setTimeout(() => { if (narrow() !== lastNarrow && data) { lastNarrow = narrow(); render(); } }, 200); });

initSections();
