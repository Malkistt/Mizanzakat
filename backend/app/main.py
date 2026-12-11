from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from app.api.routes import router as zakat_router

app = FastAPI(
    title="API Sistem Audit & Mitigasi Bias Penyaluran Zakat",
    description="Backend audit keadilan algoritma (Demographic Parity & Equalized Odds) berbasis Maqashid Syariah (Hifz al-Mal).",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": f"Server Error: {type(exc).__name__} - {str(exc)}"},
        headers={"Access-Control-Allow-Origin": "*"},
    )


app.include_router(zakat_router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "message": "Server Audit & Mitigasi Bias Zakat Aktif",
        "docs_url": "/docs",
    }


BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = Path(__file__).resolve().parents[2]

FRONTEND_CANDIDATES = [
    BACKEND_DIR / "frontend" / "Mizanzakat",
    BACKEND_DIR / "frontend",
    ROOT_DIR / "frontend" / "Mizanzakat",
    ROOT_DIR / "frontend",
]

for frontend_path in FRONTEND_CANDIDATES:
    if frontend_path.is_dir() and (frontend_path / "index.html").is_file():
        app.mount("/", StaticFiles(directory=str(frontend_path), html=True), name="frontend")
        break