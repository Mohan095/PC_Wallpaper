@echo off
title Build Plush 3D Android APK
cd /d "%~dp0"
python build_apk.py
echo.
pause

