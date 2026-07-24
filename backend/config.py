"""
Application configuration — all settings loaded from environment variables.
Copy .env.example to .env and fill in your values.
"""
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # ── Embedding ────────────────────────────────────────────────────────────
    EMBEDDING_BACKEND: str = "sentence_transformers"   # "sentence_transformers" | "openai"
    EMBEDDING_MODEL_ST: str = "all-MiniLM-L6-v2"
    EMBEDDING_MODEL_OPENAI: str = "text-embedding-3-small"

    # ── LLM ──────────────────────────────────────────────────────────────────
    LLM_BACKEND: str = "ollama"                        # "ollama" | "openai" | "claude"
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "llama3.2"
    OPENAI_MODEL: str = "gpt-4o-mini"
    CLAUDE_MODEL: str = "claude-3-haiku-20240307"

    # ── API Keys ──────────────────────────────────────────────────────────────
    OPENAI_API_KEY:    str = ""
    ANTHROPIC_API_KEY: str = ""
    YOUTUBE_API_KEY:   str = ""
    GOOGLE_CLIENT_ID:  str = ""        # Google OAuth client ID (optional)

    # ── Auth / JWT ────────────────────────────────────────────────────────────
    SECRET_KEY:        str = "change-me-in-production-use-random-32-chars"
    BASE_URL:          str = "http://localhost:8000"

    # ── ChromaDB ─────────────────────────────────────────────────────────────
    CHROMA_PERSIST_DIR: str = "./chroma_db"
    CHROMA_COLLECTION_NAME: str = "docchat_chunks"

    # ── Chunking ─────────────────────────────────────────────────────────────
    CHUNK_SIZE: int = 500
    CHUNK_OVERLAP: int = 75

    # ── Retrieval ────────────────────────────────────────────────────────────
    RETRIEVAL_TOP_K: int = 8           # candidates before reranking
    RERANK_TOP_N: int = 3              # final chunks after reranking
    DENSE_WEIGHT: float = 0.5
    SPARSE_WEIGHT: float = 0.5

    # ── Evaluation speed ─────────────────────────────────────────────────────
    EVAL_SAMPLE_SIZE: int = 5          # questions to run in quick eval (from full 15)
    EVAL_MAX_WORKERS: int = 3          # parallel workers (safe for Ollama)

    # ── Reranker ─────────────────────────────────────────────────────────────
    RERANKER_MODEL: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"

    # ── Upload ───────────────────────────────────────────────────────────────
    MAX_UPLOAD_SIZE_MB: int = 50

    # ── CORS ─────────────────────────────────────────────────────────────────
    ALLOWED_ORIGINS: list[str] = ["http://localhost:5173", "http://localhost:3000"]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
