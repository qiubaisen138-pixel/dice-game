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
    echo 建立 Python 虛擬環境...
    %PYCMD% -m venv .venv
    if errorlevel 1 (
        echo 建立虛擬環境失敗，請確認已安裝 Python 3.10 以上。
        pause
        exit /b 1
    )
)
echo 安裝測試所需套件...
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
    echo 套件安裝失敗，請檢查網路連線。
    pause
    exit /b 1
)
echo 執行完整測試...
".venv\Scripts\python.exe" -m unittest discover -s tests -v
if errorlevel 1 (
    echo 測試未全部通過，請保留上方錯誤訊息。
    pause
    exit /b 1
)
echo 全部自動測試通過。
pause
