@echo off
setlocal
title House Rules - Cloudflare + Music
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-House-Rules.ps1" -Mode Tunnel -Music
if errorlevel 1 (
  pause
  exit /b 1
)
