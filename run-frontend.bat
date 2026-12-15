@echo off
title AgriMan Frontend (Vite)
cd /d "%~dp0frontend"

node -e "const fs=require('fs'),p=require('./package.json');const deps=[...Object.keys(p.dependencies||{}),...Object.keys(p.devDependencies||{})];process.exit(deps.every(d=>fs.existsSync('node_modules/'+d))?0:1)" >nul 2>&1
if %ERRORLEVEL% NEQ 0 goto :install_deps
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
