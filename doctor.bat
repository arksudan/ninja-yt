@echo off
rem Ninja YT doctor (Windows): prints a full diagnostic report and copies it to the clipboard.
setlocal
cd /d "%~dp0"
title Ninja YT doctor
call :findpy
if not defined PY goto :nopy
"%PY%" "%~dp0host\win_setup.py" --doctor
echo.
pause
exit /b

:nopy
set "R=%TEMP%\ninjayt-report.txt"
> "%R%" echo ===== NINJA YT DOCTOR REPORT - Windows, NO PYTHON =====
>> "%R%" echo Paste this whole report to the AI together with HANDOFF.md.
>> "%R%" echo folder: %~dp0
>> "%R%" ver
>> "%R%" echo PYTHON: NOT FOUND - py launcher and python.exe missing; the WindowsApps stub is ignored
>> "%R%" echo FIX: run install.bat - it installs Python with winget - or install Python 3 from python.org
>> "%R%" echo --- where python ---
where python >> "%R%" 2>&1
>> "%R%" echo --- where winget ---
where winget >> "%R%" 2>&1
>> "%R%" echo --- registry ---
reg query "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.ytdlp.downloader" >> "%R%" 2>&1
reg query "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.ytdlp.downloader" >> "%R%" 2>&1
>> "%R%" echo ===== END REPORT =====
type "%R%"
clip < "%R%"
echo.
echo ^>^> Report copied to the clipboard (also saved to %R%).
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
