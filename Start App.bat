@echo off
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel% equ 0 (
    py -3 start_local.py --open
) else (
    python start_local.py --open
)
if errorlevel 1 pause
