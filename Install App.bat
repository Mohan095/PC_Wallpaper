@echo off
title Install Plush Live Wallpaper
cd /d "%~dp0"
python "%~dp0install_app.py"
if %errorlevel% neq 0 (
    echo.
    echo Installation failed. Make sure Python 3.10+ is installed.
    pause
    exit /b 1
)
echo.
echo Launching Plush Live Wallpaper...
start "" "%LOCALAPPDATA%\Programs\PlushLiveWallpaper\Launch Silent.vbs"
pause
