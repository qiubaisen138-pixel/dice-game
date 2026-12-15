@echo off
rem English-named launcher (same as the Chinese one; safe if the ZIP tool garbles file names).
chcp 65001 >nul
cd /d "%~dp0"
set "PYCMD="
where py >nul 2>nul && set "PYCMD=py"
if not defined PYCMD where python >nul 2>nul && set "PYCMD=python"
if not defined PYCMD (
    echo Python was not found. Please install Python 3.10 or newer from python.org and tick "Add python.exe to PATH".
    pause
    exit /b 1
)
if not exist ".venv\Scripts\python.exe" (
    echo [1/2] Creating virtual environment...
    %PYCMD% -m venv .venv
    if errorlevel 1 (
        echo Failed to create the virtual environment. Python 3.10 or newer is required.
        pause
        exit /b 1
    )
)
echo [2/2] Installing or updating Flask...
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
    echo Package installation failed. Please check your network connection.
    pause
    exit /b 1
)
echo Starting the game. Open http://127.0.0.1:5000 in Chrome.
".venv\Scripts\python.exe" app.py
pause
