# 💸 Toto's Bank Stats

Dashboard personal de finanzas. La página (este repo, en GitHub Pages) **no contiene datos**:
los lee de mi Google Sheet a través de un Apps Script protegido con contraseña.

- `index.html` + `css/` + `js/` — la app (mes, historial, inversiones, patrimonio, préstamos, metas). Ver `CLAUDE.md` para la estructura.
- `apps-script/Code.gs` — el script del Sheet. Se sube con `deploy-script.cmd` (clasp), sin copiar y pegar.
- `sw.js` + `manifest.webmanifest` — para instalarla como app en el celular.
- `version.json` — versión que muestra el banner inferior derecho.

## Entrar
La página pide una **contraseña**. Se define en el Sheet: menú 💸 Bank Stats → 🔑 Definir contraseña de la web.
El script solo guarda un hash de la contraseña (nunca el texto) y bloquea 15 minutos tras 10 intentos fallidos.

Para que solo pida la contraseña, pega la URL `/exec` del Apps Script en `SCRIPT_URL` dentro de `index.html`.
En computadores ajenos, desmarca "Recordar en este dispositivo" o usa ⚙️ → "Cerrar sesión" al terminar.

## Actualizar el Apps Script sin copiar y pegar (clasp)
Configuración (una sola vez):
1. Activa la API: https://script.google.com/home/usersettings → "API de Google Apps Script" → Activada.
2. En una terminal: `npm install -g @google/clasp` y luego `clasp login` (abre el navegador para autorizar).
3. En `.clasp.json` pega el **ID del script** (Apps Script → ⚙️ Configuración del proyecto → ID de la secuencia de comandos).
4. Crea el archivo `deploy-id.txt` junto a `deploy-script.cmd` y pega dentro solo el **ID de implementación** (Implementar → Gestionar implementaciones → ID, empieza con `AKfy`). Ese archivo está en `.gitignore`: no se sube a GitHub, porque el ID equivale a la URL `/exec`.

Después: cada vez que cambie `apps-script/Code.gs`, doble clic en `deploy-script.cmd`. Sube el código y publica una nueva versión de la misma URL `/exec`.
Si solo cambia `index.html`, basta con commit + push (no hay que tocar el script).
