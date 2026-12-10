@echo off
REM ===== Sube apps-script/Code.gs a tu Google Apps Script y actualiza la web app =====
REM Doble clic en este archivo despues de cambiar el script. La URL /exec no cambia.
REM Pega aqui el "ID de implementacion" (Implementar > Gestionar implementaciones):
set DEPLOY_ID=1lljp650rZNvb5pH554Z1EuyiPUXWY_XqFtOD3o6Be0wO4mduL7olCsDX

cd /d "%~dp0"
echo.
echo [1/2] Subiendo el codigo...
call clasp push -f || goto :error
echo.
echo [2/2] Publicando nueva version de la web app...
call clasp deploy -i %DEPLOY_ID% -d "Actualizado %date% %time%" || goto :error
echo.
echo Listo! El script y la web app quedaron actualizados.
pause
exit /b 0

:error
echo.
echo Algo fallo. Revisa el mensaje de arriba (hiciste "clasp login"? pegaste los IDs?).
pause
exit /b 1
