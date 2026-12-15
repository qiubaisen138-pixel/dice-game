@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PYCMD="
where py >nul 2>nul && set "PYCMD=py"
if not defined PYCMD where python >nul 2>nul && set "PYCMD=python"
if not defined PYCMD (
    echo 找不到 Python，請先安裝 Python 3.10 以上，並勾選 Add python.exe to PATH。
    pause
    exit /b 1
)
if not exist ".venv\Scripts\python.exe" (
    echo [1/2] 建立 Python 虛擬環境...
    %PYCMD% -m venv .venv
    if errorlevel 1 (
        echo 建立虛擬環境失敗，請確認已安裝 Python 3.10 以上。
        pause
        exit /b 1
    )
)
echo [2/2] 安裝或更新 Flask...
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
    echo 套件安裝失敗，請檢查網路連線。
    pause
    exit /b 1
)
echo 正在啟動遊戲，請在 Chrome 開啟 http://127.0.0.1:5000
".venv\Scripts\python.exe" app.py
pause
