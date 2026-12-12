# Esquema — hojas del Sheet y API

## Hojas
| Hoja | Columnas |
|---|---|
| Movimientos | Fecha · Descripción · Monto · Categoría · Subcategoría · Fijo · Tipo · Medio · Fuente (Correo/Copec Pay/Manual) · ID · Original |
| Reglas | Patrón (`A\|B`) · Categoría · Subcategoría · Fijo · Mostrar como |
| Fijos | Nombre · Emoji · Grupo · Monto manual por defecto |
| Inversiones | ID · Fecha · Cuenta · Tipo (Aporte/Retiro/Saldo inicial/Saldo final) · Monto · Nota. ID `gm:<correo>` = APV Banchile; `mv:<id mov>` = aporte de un movimiento "Inversión" desde `CONFIG.INV_DESDE` (`sincronizarInvMovs_` sincroniza todo al revisar correos, agregar, recategorizar o borrar; un aporte manual o `gm:` del mismo monto ±2 días cubre a un solo movimiento) |
| Prestamos | ID · Fecha · Persona · Tipo (Presté/Me devolvió/Me prestaron/Devolví) · Monto · Nota |
| Activos | ID · Fecha · Item · Tipo (Activo/Deuda) · Valor · Nota (último valor por ítem) |
| Metas | ID · Fecha · Meta · Tipo (Meta = definición [fecha objetivo, monto objetivo, nota = emoji] / Abono / Retiro) · Monto · Nota |
| Cuotas | ID · Fecha · Compra · Tipo (Compra) · Monto total · Nota = JSON `{n, cat, sub, mov}` |
| Config (oculta) | Clave · Valor JSON: presupuestos, vencimientos, layout, categorias |
| MMMYY (ej. DIC26) | A–E gastos random · G–L fijos (K = manual) · N–O resumen · Q–T ingresos (R5:R6 bruto), inversión, reparto · U+ libre del usuario |

Categorías del sistema: `Ingreso`, `Inversión`, `Ignorar` (no cuentan como gasto).

## API (`doPost`, body JSON con `pass`)
- `get` → todos los datos (`exportarDatos_`).
- Respuestas de escritura: `{ ok, patch }` con solo lo que cambió; la web lo mezcla en `applyData` (`movAdd`, `movDel`, `movUpd`, `meses` parciales o colecciones completas).
- `addMov {item}` · `deleteMov {id}` (cualquier fuente; si vino de un correo, su id queda en la propiedad `BORRADOS` y no se reimporta) · `categorize {id, cat, sub, fijo, patron, alias, aplicarAnteriores}`
- `add {tabla, item}` · `delete {tabla, id | ids}` — tablas: Inversiones, Prestamos, Activos, Metas, Cuotas
- `config {clave, valor}` — presupuestos, vencimientos, layout, categorias
- `setIngresos {mes, month, extra}` · `setFijoMes {mes, items:[{nombre, monto}]}` · `saveFijos {mes, lista}` · `saveCats {lista, renames}` · `crearMes {mes}` (crea la hoja del mes si falta; nunca regenera una existente)
- `checkMail` → revisa correos ahora; devuelve todo + `nuevos`.
- Errores siempre como `{ ok:false, error }` (`unauthorized`, `locked` + `espera`, o texto).
