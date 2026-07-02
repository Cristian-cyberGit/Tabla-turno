@echo off
:: Cambiar al directorio donde se encuentra este archivo .bat
cd /d "%~dp0"

title Goodyear ASRS Dashboard - Servidor

echo =======================================================
echo        INICIANDO SERVIDOR DEL DASHBOARD ASRS
echo =======================================================
echo.
echo [*] Usando el entorno virtual: TablaTurno
echo [*] Servidor: server.py
echo [*] URL: http://localhost:8050
echo.

:: Verificar si el entorno virtual existe
if not exist "TablaTurno\Scripts\python.exe" (
    color 0C
    echo [ERROR] No se encontro el interprete de Python en: TablaTurno\Scripts\python.exe
    echo Por favor, asegurese de que la carpeta de entorno virtual 'TablaTurno' existe en este directorio.
    echo.
    pause
    exit /b
)

:: Verificar si el script del servidor existe
if not exist "server.py" (
    color 0C
    echo [ERROR] No se encontro el archivo 'server.py' en este directorio: %CD%
    echo.
    pause
    exit /b
)

:: Abrir el navegador con la dirección del Dashboard
echo [*] Abriendo el navegador en http://localhost:8050 ...
start http://localhost:8050

:: Ejecutar el servidor usando el Python del entorno virtual directamente
echo [*] Iniciando el servidor... (Presiona Ctrl+C para cerrarlo)
echo.
"TablaTurno\Scripts\python.exe" "server.py"

echo.
echo [!] Servidor detenido.
pause
