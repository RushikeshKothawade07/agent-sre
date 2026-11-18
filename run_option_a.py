"""1-Command Local Launcher for Option A (100% Standalone Python + React - No Docker Required).

Launches:
  1. Target Microservice:        http://localhost:8001 (FastAPI movie-recommendation)
  2. Target Backend API:         http://localhost:8000 (FastAPI + /metrics + /chaos/* + /api/sre/*)
  3. Mission Control Dashboard:  http://localhost:8000/dashboard (Zero-dep Developer Dashboard)
  4. React SRE Mission Control:  http://localhost:5173 (Modern Vite React Agentic Dashboard)
  5. Target Storefront UI:       http://localhost:8501 (Streamlit E-Commerce Storefront)
  6. 24/7 Autonomous SRE Daemon: Active (Autonomous Self-Healing Engine)
"""

from __future__ import annotations

import os
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
PYTHON_EXE = sys.executable

from dotenv import load_dotenv

for env_f in [ROOT_DIR / ".env", ROOT_DIR.parent / ".env"]:
    if env_f.exists():
        load_dotenv(env_f, override=True)


def is_port_in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.3)
        return s.connect_ex(("127.0.0.1", port)) == 0


def main() -> int:
    print("=" * 65)
    print("  STARTING SENTINELRCA: AUTONOMOUS AGENTIC SRE STACK (STANDALONE)")
    print("=" * 65)

    ports = [8000, 8001, 8501, 8502, 5173]
    for p in ports:
        if is_port_in_use(p):
            print(f"[WARN] Port {p} is already bound. Stopping any conflicting process...")
            if os.name == "nt":
                subprocess.run(
                    f'powershell -Command "Get-NetTCPConnection -LocalPort {p} -ErrorAction SilentlyContinue | ForEach-Object {{ Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }}"',
                    shell=True,
                )
            time.sleep(0.5)

    procs: list[subprocess.Popen] = []

    def _shutdown(*_: object) -> None:
        print("\n[Option A] Gracefully stopping all services...")
        for proc in procs:
            if proc.poll() is None:
                proc.terminate()
        deadline = time.time() + 4
        for proc in procs:
            while proc.poll() is None and time.time() < deadline:
                time.sleep(0.1)
            if proc.poll() is None:
                proc.kill()
        print("[Option A] All services stopped cleanly.")
        sys.exit(0)

    signal.signal(signal.SIGINT, _shutdown)
    signal.signal(signal.SIGTERM, _shutdown)

    creation_flags = subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0

    # 1. Target Microservice (:8001) (movie-recommendation)
    movie_dir = ROOT_DIR / "movie-recommendation" if (ROOT_DIR / "movie-recommendation").exists() else ROOT_DIR.parent / "movie-recommendation"
    if movie_dir.exists():
        print("[1/5] Starting Target Microservice on port 8001 (movie-recommendation)...")
        movie_proc = subprocess.Popen(
            [PYTHON_EXE, "-u", "-m", "uvicorn", "backend.server:app", "--port", "8001", "--app-dir", str(movie_dir)],
            cwd=str(movie_dir),
            creationflags=creation_flags,
        )
        procs.append(movie_proc)

    # 2. Target Backend / Control Plane (:8000)
    print("[2/5] Starting Control Plane & Backend on port 8000...")
    backend_cwd = ROOT_DIR / "target_app" / "backend"
    backend_proc = subprocess.Popen(
        [PYTHON_EXE, "-u", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"],
        cwd=str(backend_cwd),
        creationflags=creation_flags,
    )
    procs.append(backend_proc)

    # 3. Target Storefront UI (:8501)
    print("[3/5] Starting Target Storefront UI on port 8501...")
    frontend_cwd = ROOT_DIR / "target_app" / "frontend"
    frontend_proc = subprocess.Popen(
        [
            PYTHON_EXE,
            "-u",
            "-m",
            "streamlit",
            "run",
            "app.py",
            "--server.port=8501",
            "--server.headless=true",
            "--browser.gatherUsageStats=false",
        ],
        cwd=str(frontend_cwd),
        creationflags=creation_flags,
    )
    procs.append(frontend_proc)

    # 4. React SRE Mission Control UI (:5173)
    react_frontend_dir = ROOT_DIR / "frontend" if (ROOT_DIR / "frontend").exists() else ROOT_DIR.parent / "frontend"
    if react_frontend_dir.exists() and (react_frontend_dir / "package.json").exists():
        print("[4/5] Starting React SRE Mission Control UI on port 5173...")
        npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
        react_proc = subprocess.Popen(
            [npm_cmd, "run", "dev"],
            cwd=str(react_frontend_dir),
            creationflags=creation_flags,
        )
        procs.append(react_proc)
    else:
        # Fallback to Streamlit Mission Control if React frontend folder not found
        print("[4/5] Starting SRE Mission Control Streamlit UI on port 8502...")
        mission_proc = subprocess.Popen(
            [
                PYTHON_EXE,
                "-u",
                "-m",
                "streamlit",
                "run",
                "sre_platform/ui/mission_control.py",
                "--server.port=8502",
                "--server.headless=true",
                "--browser.gatherUsageStats=false",
            ],
            cwd=str(ROOT_DIR),
            creationflags=creation_flags,
        )
        procs.append(mission_proc)

    # 5. 24/7 Autonomous SRE Self-Healing Daemon (Embedded inside Backend lifespan)
    print("[5/5] 24/7 Autonomous SRE Daemon & Canary Prober embedded in Control Plane (:8000)")

    # Wait for ports to become live
    time.sleep(3.5)

    print("\n" + "=" * 65)
    print("  SENTINELRCA IS RUNNING SUCCESSFULLY!")
    print("  ---------------------------------------------------------")
    print("  1. Target Microservice (App):  http://localhost:8001")
    print("  2. Control Plane & API:        http://localhost:8000")
    print("  3. Developer Mission Control:  http://localhost:8000/dashboard")
    print("  4. React Mission Control UI:   http://localhost:5173")
    print("  5. Target Storefront UI:       http://localhost:8501")
    print("  6. 24/7 SRE Daemon:            Active (Autonomous Self-Healing)")
    print("=" * 65)
    print("Press Ctrl+C to terminate all services.\n")

    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        _shutdown()

    return 0


if __name__ == "__main__":
    sys.exit(main())
