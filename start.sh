#!/usr/bin/env bash
set -e

# Add Homebrew to PATH
export PATH="/opt/homebrew/bin:$PATH"

echo "=========================================================="
echo "    AMACTI: Autonomous Cyber Threat Intelligence System   "
echo "=========================================================="

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

# 1. Check Python Virtual Environment
if [ ! -d "venv" ]; then
    echo "[!] Creating Python virtual environment..."
    python3.12 -m venv venv || python3 -m venv venv
    ./venv/bin/pip install -r backend/requirements.lock
fi

# 2. Apply explicit database migrations and seed baseline dataset
echo "[*] Applying database migrations and seeding dataset if needed..."
./venv/bin/python -m backend.app.migrations
./venv/bin/python -c "from backend.app.database import seed_dataset_if_needed; seed_dataset_if_needed()"

# 3. Start Backend in Background
echo "[*] Starting FastAPI Backend on http://localhost:8000 ..."
./venv/bin/python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!

# Trap signals to kill child processes on exit
cleanup() {
    echo ""
    echo "[*] Stopping AMACTI system..."
    kill $BACKEND_PID 2>/dev/null || true
    kill $FRONTEND_PID 2>/dev/null || true
    exit 0
}
trap cleanup SIGINT SIGTERM EXIT

# 4. Start Frontend
if [ -d "frontend/node_modules" ]; then
    echo "[*] Starting React Frontend on http://localhost:3000 ..."
    cd frontend
    npm run dev &
    FRONTEND_PID=$!
    cd ..
else
    echo "[!] Frontend node_modules not found. Run 'cd frontend && npm install' first."
fi

echo ""
echo "=========================================================="
echo "   AMACTI System is LIVE:"
echo "   - Dashboard UI:     http://localhost:3000"
echo "   - Backend API Docs: http://localhost:8000/docs"
echo "   - Healthcheck:      http://localhost:8000/health"
echo "=========================================================="
echo "Press Ctrl+C to stop all services."

wait
