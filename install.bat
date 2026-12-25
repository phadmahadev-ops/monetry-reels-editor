@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set DEST=%LOCALAPPDATA%\Programs\MonetryReelsEditor

echo ============================================================
echo   Monetry Reels Editor - one-click install
echo ============================================================
echo Installing to: %DEST%
echo.

rem ---- 1. Copy project (skip junk: .git, jobs, backups, caches) ----
if not exist "%DEST%" mkdir "%DEST%"
robocopy "%~dp0." "%DEST%" /E /XD .git jobs __pycache__ /XF *.bak *.log /NFL /NDL /NJH /NJS /NC /NS >nul
if errorlevel 8 goto copyfail

rem ---- 2. Find Python ----
set PY=python
where py >nul 2>nul && set PY=py -3
%PY% -V >nul 2>nul
if errorlevel 1 goto nopython

rem ---- 3. Pillow (MP4 export / fonts) ----
%PY% -c "import PIL" >nul 2>nul
if errorlevel 1 (
  echo [Monetry] Installing Pillow...
  %PY% -m pip install --quiet Pillow
)

rem ---- 4. Desktop + Start Menu shortcuts ----
powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $l=$ws.CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Monetry Reels Editor.lnk'); $l.TargetPath='%DEST%\start.bat'; $l.WorkingDirectory='%DEST%'; $l.Description='Monetry Reels Editor - local studio'; $l.Save(); $l2=$ws.CreateShortcut([Environment]::GetFolderPath('Programs')+'\Monetry Reels Editor.lnk'); $l2.TargetPath='%DEST%\start.bat'; $l2.WorkingDirectory='%DEST%'; $l2.Save();"
echo [Monetry] Shortcuts created (Desktop + Start Menu).

echo.
echo Done. Launching now...
call "%DEST%\start.bat"
exit /b 0

:copyfail
echo [Monetry] Copy failed (robocopy code %errorlevel%)
pause
exit /b 1

:nopython
echo [Monetry] Python 3.10+ not found. Install from https://www.python.org/downloads/
echo          Tick "Add python.exe to PATH" during install.
pause
exit /b 1
