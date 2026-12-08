@echo off
title House Rules - Build Shareable ZIP
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Build-House-Rules.ps1"
if errorlevel 1 echo Build failed. Check the output above.
pause
