@echo off
REM ===== Sube apps-script/Code.gs a tu Google Apps Script y actualiza la web app =====
REM Doble clic en este archivo despues de cambiar el script. La URL /exec no cambia.
REM El "ID de implementacion" (empieza con AKfy...) va en el archivo deploy-id.txt,
REM junto a este. Ese archivo NO se sube a GitHub (esta en .gitignore): el repo es publico.

cd /d "%~dp0"
REM Asegura que Node y clasp se encuentren aunque la ventana se haya abierto antes de instalarlos
set "PATH=%ProgramFiles%\nodejs;%APPDATA%\npm;%USERPROFILE%\AppData\Roaming\npm;%PATH%"
set "CLASP=%APPDATA%\npm\clasp.cmd"
if not exist "%CLASP%" set "CLASP=%USERPROFILE%\AppData\Roaming\npm\clasp.cmd"
if not exist "%CLASP%" set "CLASP=clasp"
if not exist "%ProgramFiles%\nodejs\node.exe" goto :noclasp
if not exist "deploy-id.txt" goto :noid
set DEPLOY_ID=
set /p DEPLOY_ID=<"deploy-id.txt"
set "DEPLOY_ID=%DEPLOY_ID: =%"
echo %DEPLOY_ID% | findstr /b "AKfy" >nul || goto :badid

echo.
echo [1/2] Subiendo el codigo...
call "%CLASP%" push -f > "%TEMP%\clasp_out.txt" 2>&1
type "%TEMP%\clasp_out.txt"
findstr /i "Pushed" "%TEMP%\clasp_out.txt" >nul || goto :error

echo.
echo [2/2] Publicando nueva version de la web app...
call "%CLASP%" deploy -i %DEPLOY_ID% -d "Actualizado %date% %time%" > "%TEMP%\clasp_out.txt" 2>&1
type "%TEMP%\clasp_out.txt"
findstr /i "Deployed" "%TEMP%\clasp_out.txt" >nul || goto :error

echo.
echo Listo! El script y la web app quedaron actualizados.
pause
exit /b 0

:noclasp
echo.
echo No encuentro clasp. Instala Node.js (nodejs.org) y luego en una terminal:
echo   npm install -g @google/clasp
echo   clasp login
pause
exit /b 1

:noid
echo.
echo Falta el archivo deploy-id.txt junto a este .cmd.
echo Crealo con el Bloc de notas y pega dentro solo el ID de implementacion (AKfy...).
goto :comoid

:badid
echo.
echo El ID en deploy-id.txt no es valido. Debe empezar con AKfy...
:comoid
echo Lo encuentras en Apps Script: Implementar ^> Gestionar implementaciones ^> ID de implementacion.
echo Para verlos tambien puedes escribir en la terminal:  clasp deployments
pause
exit /b 1

:error
echo.
echo ERROR: algo fallo (mira el mensaje de arriba). No se actualizo todo.
pause
exit /b 1
