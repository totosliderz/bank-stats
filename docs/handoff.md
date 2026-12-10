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

## Estado (v2.0.0, 10-dic-2026)
Pestañas: Mes, Historial, Inversiones, Patrimonio, Préstamos, Metas. Registro rápido (gasto/ingreso/cuotas),
categorizar con reglas y alias, categorías editables, presupuestos, proyección, calendario de pagos, cargos que suben,
modo claro/oscuro, secciones ordenables/redimensionables, animación de números, historial de cambios, PWA.

## Pendiente (de la revisión senior + usuario exigente)
- 11. Tooltips de gráficos al **tocar** en el celular (hoy solo con mouse).
- 12. Plegar/ocultar secciones de la pestaña Mes.
- 13. Indicar que las pestañas siguen (degradado/íconos) en el celular.
- 14. Espacio al final para que el botón + no tape contenido.
- 15. Proyección como 3 cifras grandes en vez de párrafo.
- 16. "Solo datos de correos" → "Sin hoja del mes · toca para crearla".
- 17. Skeleton de carga al abrir sin caché.
- 18. Movimientos: línea gris más corta y filtro "Ingresos".
- 19. Toast encima de la barra de "Ordenar secciones".
- 20. Título corto ("💸 Bank Stats") en pantallas angostas.

## Ideas sin hacer
Importar meses antiguos del Excel (AGO–NOV 2025, ABRIL26), leer sueldo/abonos y PAC desde correos,
respaldo semanal automático del Sheet, comparar con el mismo mes del año anterior, integrar resumen en el second brain.

## Datos importantes
- "Comida" cuenta como **fijo** en el reparto (`ESENCIALES` en `js/core.js` y `CONFIG.CATS_ESENCIALES` en el script).
- Ingreso líquido = bruto × 0,8475 (boletas de honorarios). Ingresos "recibidos" (registro rápido) se suman aparte.
- "Invertido" sale solo de la hoja Inversiones (aportes − retiros), no de traspasos detectados.
- Lo escrito desde la columna U de una hoja de mes se conserva al regenerarla.
