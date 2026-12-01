@echo off
cd /d "%~dp0.."
set PYTHONIOENCODING=utf-8
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" "admin_panel\server.py"
) else (
  python "admin_panel\server.py"
)
if errorlevel 1 pause
