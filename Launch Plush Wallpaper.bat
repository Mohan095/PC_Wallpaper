@echo off
title Plush Live Wallpaper
cd /d "%~dp0"
where pythonw >nul 2>&1
if %errorlevel%==0 (
    start "" pythonw "%~dp0wallpaper_app.py" %*
) else (
    start "" python "%~dp0wallpaper_app.py" %*
)
