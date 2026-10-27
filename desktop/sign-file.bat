@echo off
rem Sign one or more files with the settings in desktop\signing.env (I3).
rem Drag an .exe onto this file, or run:  sign-file.bat path\to\file.exe
rem Note: to ship an installer, prefer build-windows.bat, which signs the game,
rem the uninstaller and the installer together and keeps the update file correct.
setlocal
cd /d "%~dp0"
if "%~1"=="" (
  echo Drag an .exe onto sign-file.bat, or run: sign-file.bat file.exe
  pause
  exit /b 1
)
node build\sign.cjs %*
if errorlevel 1 (
  echo Signing failed.
  pause
  exit /b 1
)
echo Signed.
pause
