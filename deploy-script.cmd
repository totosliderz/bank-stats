@echo off
REM ===== Sube apps-script/Code.gs a tu Google Apps Script y actualiza la web app =====
REM Doble clic en este archivo despues de cambiar el script. La URL /exec no cambia.
REM Pega aqui el "ID de implementacion" (Implementar > Gestionar implementaciones).
REM OJO: NO es el ID del script. El de implementacion empieza con AKfy...
set DEPLOY_ID=AKfycbxmgI6Vl8Q8XwgoaIM4WSu2j9BgmmIPt5lfeiBs2lGA6paLMbLPI1gdQT5M1T8Xxd1FMA

cd /d "%~dp0"
echo %DEPLOY_ID% | findstr /b "AKfy" >nul || goto :badid

echo.
echo [1/2] Subiendo el codigo...
call clasp push -f > "%TEMP%\clasp_out.txt" 2>&1
type "%TEMP%\clasp_out.txt"
findstr /i "Pushed" "%TEMP%\clasp_out.txt" >nul || goto :error

echo.
echo [2/2] Publicando nueva version de la web app...
call clasp deploy -i %DEPLOY_ID% -d "Actualizado %date% %time%" > "%TEMP%\clasp_out.txt" 2>&1
type "%TEMP%\clasp_out.txt"
findstr /i "Deployed" "%TEMP%\clasp_out.txt" >nul || goto :error

echo.
echo Listo! El script y la web app quedaron actualizados.
pause
exit /b 0

:badid
echo.
echo El DEPLOY_ID no es valido. Debe empezar con AKfy...
echo Lo encuentras en Apps Script: Implementar ^> Gestionar implementaciones ^> ID de implementacion.
echo Para verlos tambien puedes escribir en la terminal:  clasp deployments
pause
exit /b 1

:error
echo.
echo ERROR: algo fallo (mira el mensaje de arriba). No se actualizo todo.
pause
exit /b 1
