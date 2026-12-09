@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo Paste GitHub token (classic, repo scope), then press Enter.
echo Token is not saved to disk and is cleared after the run.
echo.
set /p GHTOKEN=
if "%GHTOKEN%"=="" (
  echo No token given.
  pause
  exit /b 2
)
set "GH_TOKEN=%GHTOKEN%"
node "%~dp0scripts\publish-via-api.mjs" %*
set "RESULT=%errorlevel%"
set "GHTOKEN="
set "GH_TOKEN="
echo.
echo exit=%RESULT%
pause
