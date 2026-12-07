@echo off
rem Ninja YT installer (Windows). Finds or installs Python, then host\win_setup.py does the rest:
rem yt-dlp + ffmpeg, host launcher + manifest, registry links for Chrome/Edge/Brave, self test.
setlocal
cd /d "%~dp0"
title Ninja YT installer
call :findpy
if defined PY goto :run
echo -- Python not found.
where winget >nul 2>nul
if errorlevel 1 goto :nopy
echo -- installing Python 3.12 with winget (for this user only)...
winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
call :findpy
if not defined PY goto :nopy

:run
"%PY%" "%~dp0host\win_setup.py"
echo.
pause
exit /b

:nopy
echo !! No working Python found, and it could not be installed automatically.
echo !! Install Python 3 from https://www.python.org/downloads/ - tick "Add python.exe to PATH" -
echo !! then run install.bat again.
pause
exit /b 1

:findpy
set "PY="
for /f "delims=" %%P in ('py -3 -c "import sys;print(sys.executable)" 2^>nul') do set "PY=%%P"
if defined PY goto :checkpy
for /f "delims=" %%P in ('where python 2^>nul ^| findstr /v /i "WindowsApps"') do if not defined PY set "PY=%%P"
if defined PY goto :checkpy
for /d %%D in ("%LOCALAPPDATA%\Programs\Python\Python3*") do if exist "%%D\python.exe" set "PY=%%D\python.exe"
if not defined PY goto :eof
:checkpy
"%PY%" -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>nul
if errorlevel 1 set "PY="
goto :eof
