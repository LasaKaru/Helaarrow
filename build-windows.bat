@echo off
rem HELARROW: build the Windows installer on this PC, signed if desktop\signing.env says how (I3).
rem Double-click it, or run from a terminal:  build-windows.bat
rem The installer ends up in desktop\dist. Guide: docs\SIGNING.md
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is needed: https://nodejs.org
  goto fail
)

if not exist "desktop\signing.env" (
  echo.
  echo  No desktop\signing.env found: this build will be UNSIGNED.
  echo  To sign it, copy desktop\signing.env.example to desktop\signing.env and fill it in.
  echo.
)

echo [1/4] Installing packages...
call npm ci
if errorlevel 1 goto fail

echo [2/4] Building the game...
call npm run desktop:prepare
if errorlevel 1 goto fail

echo [3/4] Installing the desktop shell...
pushd desktop
call npm ci
if errorlevel 1 goto failpop

echo [4/4] Building the installer...
call node build\sign.cjs --check
call node build\dist.cjs
if errorlevel 1 goto failpop
popd

echo.
echo Done. The installer is in desktop\dist
start "" explorer "desktop\dist"
if "%~1"=="" pause
exit /b 0

:failpop
popd
:fail
echo.
echo Build failed. Scroll up for the error.
if "%~1"=="" pause
exit /b 1
