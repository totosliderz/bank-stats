# 💸 BankStats

Dashboard personal de finanzas. La página (este repo, en GitHub Pages) **no contiene datos**:
los lee de mi Google Sheet a través de un Apps Script protegido con contraseña.

- `index.html` — la app completa (mes, historial, inversiones, patrimonio, préstamos, metas).
- `apps-script-BankStats.gs` — copia del script que va en el Sheet (Extensiones → Apps Script). Solo referencia: el que corre es el del Sheet.
- `sw.js` + `manifest.webmanifest` — para instalarla como app en el celular.
- `version.json` — versión que muestra el banner inferior derecho.

## Entrar
La página pide una **contraseña**. Se define en el Sheet: menú 💸 Bank Stats → 🔑 Definir contraseña de la web.
El script solo guarda un hash de la contraseña (nunca el texto) y bloquea 15 minutos tras 10 intentos fallidos.

Para que solo pida la contraseña, pega la URL `/exec` del Apps Script en `SCRIPT_URL` dentro de `index.html`.
En computadores ajenos, desmarca "Recordar en este dispositivo" o usa ⚙️ → "Cerrar sesión" al terminar.
