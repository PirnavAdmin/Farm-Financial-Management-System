@echo off
title AgriMan Frontend (Vite)
cd /d "%~dp0frontend"

if not exist "node_modules\vite" goto :install_deps
if not exist "node_modules\i18next" goto :install_deps
if not exist "node_modules\react-i18next" goto :install_deps
goto :start_dev

:install_deps
echo ===================================================
echo Installing/updating frontend npm packages...
echo ===================================================
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo Retrying npm install with system CA store...
    set NODE_OPTIONS=--use-system-ca
    call npm install
)

:start_dev
echo ===================================================
echo Starting AgriMan Frontend on http://localhost:5173...
echo ===================================================
call npm run dev
pause
