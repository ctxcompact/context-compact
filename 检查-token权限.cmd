@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo Paste GitHub token, then press Enter. It is not saved.
echo.
set /p GHTOKEN=
if "%GHTOKEN%"=="" (
  echo No token given.
  pause
  exit /b 2
)
set "GH_TOKEN=%GHTOKEN%"
node "%~dp0scripts\check-token.mjs"
set "RESULT=%errorlevel%"
set "GHTOKEN="
set "GH_TOKEN="
echo.
echo exit=%RESULT%
pause
