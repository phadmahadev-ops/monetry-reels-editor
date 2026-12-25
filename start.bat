@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set PORT=8765
set URL=http://localhost:%PORT%/

rem ---- 1. Already running? Just open the browser ----
set SERVER_PID=
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":%PORT% .*LISTENING"') do set SERVER_PID=%%p
if defined SERVER_PID goto running

rem ---- 2. Find Python ----
set PY=python
where py >nul 2>nul && set PY=py -3
%PY% -V >nul 2>nul
if errorlevel 1 goto nopython

rem ---- 3. Ensure Pillow (needed for MP4 export / fonts) ----
%PY% -c "import PIL" >nul 2>nul
if errorlevel 1 goto nopillow
goto startserver

:nopillow
echo [Monetry] Installing Pillow...
%PY% -m pip install --quiet Pillow

:startserver
echo [Monetry] Starting editor on %URL%
start "Monetry Reels Editor" cmd /k "%PY% export_server.py"
timeout /t 3 /nobreak >nul
start "" "%URL%"
exit /b 0

:running
echo [Monetry] Server already running on port %PORT% - opening browser...
start "" "%URL%"
exit /b 0

:nopython
echo [Monetry] Python 3.10+ not found. Install from https://www.python.org/downloads/
echo          Tick "Add python.exe to PATH" during install.
pause
exit /b 1
