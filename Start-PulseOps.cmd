@echo off
cd /d "%~dp0"
node scripts/full.mjs
if errorlevel 1 (
  echo Check Docker Desktop and the prerequisites in QUICKSTART.md.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:3400
pause
