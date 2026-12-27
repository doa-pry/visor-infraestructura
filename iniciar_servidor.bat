@echo off
title Visor de Proyectos - Servidor local

cd /d "%~dp0"

echo ==========================================
echo   VISOR DE PROYECTOS
echo ==========================================
echo.
echo Carpeta:
echo %CD%
echo.

REM Primero prueba con el launcher de Python de Windows
where py >nul 2>&1
if %errorlevel%==0 (
    echo Iniciando servidor con PY...
    start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:8000"
    py -m http.server 8000 --bind 127.0.0.1
    goto :fin
)

REM Si no existe PY, prueba con PYTHON
where python >nul 2>&1
if %errorlevel%==0 (
    echo Iniciando servidor con PYTHON...
    start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:8000"
    python -m http.server 8000 --bind 127.0.0.1
    goto :fin
)

echo.
echo ERROR:
echo No se encontro Python desde Windows.
echo.
echo Abra Anaconda Prompt y ejecute:
echo.
echo     cd /d "%CD%"
echo     python -m http.server 8000
echo.
pause

:fin