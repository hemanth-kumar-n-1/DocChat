# DocChat — Start backend + frontend
# Usage (from docChat_project folder):
#   powershell -ExecutionPolicy Bypass -File start.ps1

$ROOT     = Split-Path -Parent $MyInvocation.MyCommand.Path
$BACKEND  = "$ROOT\backend"
$FRONTEND = "$ROOT\frontend"
$VENV     = "$BACKEND\.venv"
$PIP      = "$VENV\Scripts\pip.exe"
$PYTHON   = "$VENV\Scripts\python.exe"

Write-Host ""
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  DocChat — Starting up" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# ── Python check ──────────────────────────────────────────────────────────────
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Host "ERROR: Python not found. Install Python 3.10+ and try again." -ForegroundColor Red
    exit 1
}

# ── Node check ────────────────────────────────────────────────────────────────
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "ERROR: Node.js not found. Install Node 18+ and try again." -ForegroundColor Red
    exit 1
}

# ── .env setup ────────────────────────────────────────────────────────────────
if (-not (Test-Path "$BACKEND\.env")) {
    Copy-Item "$BACKEND\.env.example" "$BACKEND\.env"
    Write-Host "Created backend\.env from .env.example" -ForegroundColor Yellow
    Write-Host "Defaulting to Ollama (local LLM). Edit backend\.env to change." -ForegroundColor Yellow
    Write-Host ""
}

# ── Python venv setup ─────────────────────────────────────────────────────────
if (-not (Test-Path $VENV)) {
    Write-Host "[1/3] Creating Python virtual environment..." -ForegroundColor Green
    python -m venv $VENV
    if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: venv creation failed" -ForegroundColor Red; exit 1 }
}

# Check if key packages are installed; only run pip if needed
$chromaInstalled = & $PYTHON -c "import chromadb" 2>&1
$pdfInstalled    = & $PYTHON -c "import pdfplumber" 2>&1
$needsInstall    = ($chromaInstalled -match "ModuleNotFoundError") -or ($pdfInstalled -match "ModuleNotFoundError")

if ($needsInstall) {
    Write-Host "[1/3] Installing Python dependencies (first run, may take 5-10 min)..." -ForegroundColor Green
    & $PIP install -r "$BACKEND\requirements.txt" --quiet
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: pip install failed. Check your internet connection." -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "[1/3] Python dependencies already installed." -ForegroundColor Green
}

# ── Node deps ─────────────────────────────────────────────────────────────────
if (-not (Test-Path "$FRONTEND\node_modules\react")) {
    Write-Host "[2/3] Installing Node dependencies..." -ForegroundColor Green
    npm install --prefix $FRONTEND --silent
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: npm install failed." -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "[2/3] Node dependencies already installed." -ForegroundColor Green
}

# ── Launch servers ────────────────────────────────────────────────────────────
Write-Host "[3/3] Launching backend and frontend..." -ForegroundColor Green
Write-Host ""
Write-Host "  Backend API  ->  http://localhost:8000" -ForegroundColor Cyan
Write-Host "  API Docs     ->  http://localhost:8000/docs" -ForegroundColor Cyan
Write-Host "  Frontend     ->  http://localhost:5173" -ForegroundColor Cyan
Write-Host ""
Write-Host "Each server opens in its own terminal window." -ForegroundColor Yellow
Write-Host "Close both windows to stop the app." -ForegroundColor Yellow
Write-Host ""

# Backend window
Start-Process powershell -ArgumentList @(
    "-NoExit", "-Command",
    "cd '$BACKEND'; Write-Host 'Backend starting on http://localhost:8000 ...' -ForegroundColor Green; .\.venv\Scripts\uvicorn.exe main:app --reload --port 8000 --host 0.0.0.0"
) -WindowStyle Normal

Start-Sleep -Seconds 3

# Frontend window
Start-Process powershell -ArgumentList @(
    "-NoExit", "-Command",
    "cd '$FRONTEND'; Write-Host 'Frontend starting on http://localhost:5173 ...' -ForegroundColor Green; npm run dev"
) -WindowStyle Normal

Write-Host "Opening browser in 6 seconds (waiting for servers to be ready)..." -ForegroundColor Cyan
Start-Sleep -Seconds 6
Start-Process "http://localhost:5173"
