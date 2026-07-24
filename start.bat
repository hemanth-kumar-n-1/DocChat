@echo off
setlocal

set ROOT=%~dp0
set BACKEND=%ROOT%backend
set FRONTEND=%ROOT%frontend
set VENV=%BACKEND%\.venv
set PIP=%VENV%\Scripts\pip.exe
set PYTHON=%VENV%\Scripts\python.exe
set UVICORN=%VENV%\Scripts\uvicorn.exe

echo.
echo ==========================================
echo   DocChat AI Learning OS
echo ==========================================
echo.

:: ── Checks ───────────────────────────────────────────────────────────────────
where python >nul 2>&1 || (echo ERROR: Python not found. Install from https://python.org & pause & exit /b 1)
where node   >nul 2>&1 || (echo ERROR: Node.js not found. Install from https://nodejs.org   & pause & exit /b 1)

:: ── .env ─────────────────────────────────────────────────────────────────────
if not exist "%BACKEND%\.env" (
    copy "%BACKEND%\.env.example" "%BACKEND%\.env" >nul
    echo Created backend\.env ^(defaults to Ollama^)
)

:: ── Python venv ───────────────────────────────────────────────────────────────
if not exist "%VENV%" (
    echo [1/3] Creating Python virtual environment...
    python -m venv "%VENV%"
)

:: ── Python deps ───────────────────────────────────────────────────────────────
"%PYTHON%" -c "import chromadb, pdfplumber, aiofiles, sqlalchemy" >nul 2>&1
if errorlevel 1 (
    echo [1/3] Installing Python dependencies ^(first run: ~5-10 min^)...
    "%PIP%" install -r "%BACKEND%\requirements.txt" --quiet
    "%PIP%" install email-validator==2.2.0 --quiet
)
echo [1/3] Python OK.

:: ── Node deps ────────────────────────────────────────────────────────────────
if not exist "%FRONTEND%\node_modules\react" (
    echo [2/3] Installing Node dependencies...
    call npm install --prefix "%FRONTEND%" --silent
)
echo [2/3] Node OK.

:: ── Build frontend ───────────────────────────────────────────────────────────
echo [3/3] Building frontend...
call npm run build --prefix "%FRONTEND%"
if errorlevel 1 (echo ERROR: Frontend build failed & pause & exit /b 1)
echo [3/3] Frontend built.

:: ── Start ────────────────────────────────────────────────────────────────────
echo.
echo ==========================================
echo   http://localhost:8000
echo   API docs: http://localhost:8000/api/docs
echo   Press Ctrl+C to stop
echo ==========================================
echo.

cd /d "%BACKEND%"
"%UVICORN%" main:app --port 8000 --host 0.0.0.0

pause
