@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   HiMRI 2.3 - Full Website Launcher
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed.
  echo Install Node.js 18 or newer from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm was not found. Reinstall Node.js with npm enabled.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing project dependencies. This requires an internet connection...
  call npm install
  if errorlevel 1 (
    echo.
    echo ERROR: Dependency installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo.
echo Starting the full React website and Express API...
start "HiMRI Full Site" cmd /k "cd /d ""%~dp0"" && npm run dev"
timeout /t 7 /nobreak >nul
start "" "http://localhost:5177"
echo.
echo HiMRI should open at http://localhost:5177
 echo Keep the HiMRI terminal window open while using the website.
endlocal
