@echo off
setlocal
title House Rules - Cloudflare
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-House-Rules.ps1" -Mode Tunnel
if errorlevel 1 (
  pause
  exit /b 1
)
