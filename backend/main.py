"""
DocChat — single-server entry point.
FastAPI serves both the REST API (/api/*) AND the built React frontend (/*).

Build frontend first:  cd frontend && npm run build
Then run:              cd backend && uvicorn main:app --port 8000
Everything on:         http://localhost:8000
"""
import logging
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse

from config import get_settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger(__name__)
settings = get_settings()

FRONTEND_DIST = Path(__file__).parent.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("=" * 60)
    logger.info("DocChat starting up…")
    logger.info(f"  Embedding : {settings.EMBEDDING_BACKEND}")
    logger.info(f"  LLM       : {settings.LLM_BACKEND}")
    logger.info(f"  ChromaDB  : {settings.CHROMA_PERSIST_DIR}")
    logger.info(f"  Frontend  : {'found ✓' if FRONTEND_DIST.exists() else 'NOT BUILT'}")
    logger.info("=" * 60)

    # ── Auth DB ───────────────────────────────────────────────────────────────
    from auth.database import init_db
    await init_db()
    logger.info("Auth database ready.")

    # ── RAG services ──────────────────────────────────────────────────────────
    from services.document_store import init_registry
    init_registry()

    # Init study tracker
    from services.study_tracker import init_tracker
    init_tracker()

    from services.vector_store import get_chroma_collection
    collection = get_chroma_collection()

    from services.bm25_index import get_bm25_manager
    bm25 = get_bm25_manager()
    bm25.build_from_chroma(collection)
    logger.info(f"BM25 ready: {bm25.chunk_count} chunks")

    logger.info("Loading embedding model…")
    from services.embeddings import get_embedder
    get_embedder().embed_query("warmup")
    logger.info("Embedding model ready.")

    logger.info("Loading cross-encoder reranker…")
    from services.retrieval import get_reranker
    get_reranker()
    logger.info("Reranker ready.")

    logger.info(f"DocChat ready → http://localhost:8000")
    yield
    logger.info("DocChat shutting down.")


app = FastAPI(
    title="DocChat API",
    version="3.0.0",
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── API routers ───────────────────────────────────────────────────────────────
from routers.auth      import router as auth_router
from routers.documents import router as documents_router
from routers.chat      import router as chat_router
from routers.evaluate  import router as evaluate_router
from routers.resources import router as resources_router
from routers.jarvis    import router as jarvis_router

app.include_router(auth_router)
app.include_router(documents_router)
app.include_router(chat_router)
app.include_router(evaluate_router)
app.include_router(resources_router)
app.include_router(jarvis_router)


# ── Health ────────────────────────────────────────────────────────────────────
async def _health_response():
    from services.bm25_index import get_bm25_manager
    return JSONResponse({
        "status": "ok",
        "embedding_backend": settings.EMBEDDING_BACKEND,
        "llm_backend": settings.LLM_BACKEND,
        "indexed_chunks": get_bm25_manager().chunk_count,
    })

@app.get("/health",     tags=["health"])
async def health(): return await _health_response()

@app.get("/api/health", tags=["health"])
async def health_api(): return await _health_response()


# ── Static + SPA ─────────────────────────────────────────────────────────────
if FRONTEND_DIST.exists():
    _assets = FRONTEND_DIST / "assets"
    if _assets.exists():
        app.mount("/assets", StaticFiles(directory=str(_assets)), name="assets")

    @app.get("/favicon.svg", include_in_schema=False)
    async def favicon():
        f = FRONTEND_DIST / "favicon.svg"
        return FileResponse(str(f)) if f.exists() else JSONResponse({}, 404)

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "health":
            raise HTTPException(status_code=404, detail="Not found")
        index = FRONTEND_DIST / "index.html"
        return FileResponse(str(index)) if index.exists() else JSONResponse({"error": "Frontend not built"})
else:
    @app.get("/", include_in_schema=False)
    async def no_frontend():
        return JSONResponse({
            "message": "DocChat API running.",
            "api_docs": "http://localhost:8000/api/docs",
            "note": "Run: cd frontend && npm run build",
        })
