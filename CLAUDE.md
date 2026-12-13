# Toto's Bank Stats

App personal de finanzas (PWA) en GitHub Pages. La web **no guarda datos**: los lee y escribe en un
Google Sheet a través de un Apps Script publicado como aplicación web, protegido con contraseña.
Antes de un cambio grande, lee `docs/handoff.md`. Formato de datos y API: `docs/esquema.md`.

## Reglas
- **Nunca hagas commit ni push.** Toto hace commit con GitHub Desktop (mensaje "."). Solo edita archivos.
- Al terminar, dile siempre qué hacer:
  - Cambió `apps-script/Code.gs` → doble clic en `deploy-script.cmd` (clasp push + deploy, misma URL).
  - Cambió la web (`index.html`, `css/`, `js/`) → solo commit + push.
  - Si el script crea hojas nuevas o cambia la hoja del mes → además correr en el Sheet
    "💸 Bank Stats → 1. Configurar todo" o "Crear hoja del mes actual".
- **Versión**: la sube sola el hook al hacer commit con "." (`.githooks/`): sube el último número de `APP_VERSION`,
  copia la versión a `version.json` y agrega la entrada arriba de `CHANGELOG` (en `js/app.js`) con lo anotado en `.cambios`.
  Al terminar un cambio, anota en `.cambios` (no se sube a GitHub) qué cambió para el usuario: una línea por cambio,
  palabras simples, sin nombres de archivo. No subas `APP_VERSION` ni edites `CHANGELOG` a mano.
  Cambio grande: Toto escribe la versión nueva en `APP_VERSION` (ej. `3.0.0`) antes del commit.
  Cada PC necesita una vez `git config core.hooksPath .githooks`.
- El repo es **público**: nada de datos personales, nombres reales, contraseñas ni URLs del script en el código.
- Textos de la UI en español de Chile. Montos en CLP con `clp()` / `clpShort()`. Fechas locales con `isoLocal()` (nunca `toISOString()` para "hoy").
- Todo texto que venga de datos (comercios, notas) se escapa con `esc()` antes de ir al HTML.
- Fórmulas del Sheet se escriben con comas: `adaptarFormulasAlIdioma_()` las pasa a `;` si el Sheet está en español.

## Estructura
- `index.html` — solo HTML. Carga `css/styles.css` y los `js/*.js` **en orden** (scripts clásicos que comparten variables globales: el orden importa).
- `js/core.js` estado, login, carga, `computeMonth` (con caché) · `js/api.js` `apiPost`, "Guardando…", `applyData` (mezcla respuestas parciales)
- `js/mes.js` pestaña Mes · `historial.js` · `inversiones.js` · `patrimonio.js` (+ préstamos) · `metas.js`
- `js/presupuestos.js` proyección y topes · `alertas.js` cargos que suben · `fijos.js` calendario, tipos de fijos, ingresos
- `js/registro.js` hoja inferior, categorizar, cuotas, registro rápido · `categorias.js` · `layout.js` ordenar secciones + tema
- `js/ui.js` animación de números, tooltip, controles · `demo.js` datos de ejemplo · `app.js` versión, changelog, arranque
- `apps-script/Code.gs` — el script del Sheet (lectura de correos, hoja del mes, API `doPost`, resumen mensual).
- `sw.js` service worker: si agregas un archivo js/css, súmalo a `SHELL` y sube `CACHE`.

## Probar
Abrir `index.html` → "Ver demo con datos de ejemplo" (no necesita Google). Revisar todas las pestañas en ancho celular (400px) y PC, modo claro y oscuro, sin errores en consola.
