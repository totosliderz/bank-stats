# Handoff — Toto's Bank Stats

## Cómo funciona
1. **Apps Script** (en el Google Sheet "Bank Stats") revisa Gmail **cada hora** (últimos 7 días):
   compras con tarjeta y transferencias (Banco Edwards / Banco de Chile), pagos de cuentas de **Copec Pay**
   y aportes/rescates de **APV Banchile** (estos van a la hoja Inversiones).
   Evita duplicados: mismo monto ±2 días desde otra fuente (manual vs correo, Copec vs tarjeta) = uno solo.
   Copec se re-revisa siempre para corregir el cargo de la tarjeta (ej. "COPEC" mal clasificado como Bencina).
2. Categoriza con la hoja **Reglas** (primera que calza gana; patrón al inicio de palabra) y la hoja **Fijos**.
3. Crea una **hoja por mes** (`DIC26`, …): gastos random, fijos (auto por correo + manual), resumen, ingresos, reparto, gráficos.
4. El día 1 a las ~9:00 manda un **resumen mensual** por correo.
5. La **web** (GitHub Pages) pide la contraseña y habla con el script por POST (`doPost`). La contraseña se guarda
   en el script solo como hash con sal; tras 10 fallos hay bloqueo creciente (1→15 min) que no afecta a dispositivos ya verificados.

## Estado (v2.3.0, 12-dic-2026)
Pestañas: Mes, Historial, Inversiones, Patrimonio, Préstamos, Metas. Registro rápido (gasto/ingreso/cuotas),
categorizar con reglas y alias, categorías editables, presupuestos, proyección, calendario de pagos, cargos que suben,
modo claro/oscuro, secciones ordenables/redimensionables y plegables, animación de números, historial de cambios, PWA.
Borrar cualquier movimiento; movimientos Inversión crean su aporte en Inversiones. En el celular: tooltips al tocar,
degradado en las pestañas, skeleton de carga, filtro Ingresos y proyección en 3 cifras (v2.3.0, ítems 11–19).

## Pendiente (de la revisión senior + usuario exigente)
- 20. Título corto ("💸 Bank Stats") en pantallas angostas. (Descartado por ahora.)
- Los ítems 11–19 quedaron hechos en v2.3.0.

## Ideas sin hacer
Importar meses antiguos del Excel (AGO–NOV 2025, ABRIL26), leer sueldo/abonos y PAC desde correos,
respaldo semanal automático del Sheet, comparar con el mismo mes del año anterior, integrar resumen en el second brain.

## Datos importantes
- "Comida" cuenta como **fijo** en el reparto (`ESENCIALES` en `js/core.js` y `CONFIG.CATS_ESENCIALES` en el script).
- Ingreso líquido = bruto × 0,8475 (boletas de honorarios). Ingresos "recibidos" (registro rápido) se suman aparte.
- "Invertido" sale solo de la hoja Inversiones (aportes − retiros), no de traspasos detectados.
- Lo escrito desde la columna U de una hoja de mes se conserva al regenerarla.
