@echo off
setlocal
title LUMEN - Let loose the deep
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Please install Node.js 20 or newer, then double-click LUMEN.cmd again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Preparing LUMEN for the first time: installing dependencies...
  call npm install
  if errorlevel 1 (
    echo.
    echo Could not install dependencies. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Building LUMEN for the first time...
  call npm run build
  if errorlevel 1 (
    echo.
    echo The build did not complete. Check the messages above and try again.
    pause
    exit /b 1
  )
)

echo.
echo   LUMEN - Let loose the deep
echo   Opening in your default browser...
echo.
echo   Keep this window open while you explore.
echo   Close it or press Ctrl+C when you are finished.
echo.
call npm run preview -- --open
if errorlevel 1 (
  echo.
  echo LUMEN could not start the preview server. Check the messages above.
  pause
)
endlocal
