"""
Embedding adapters — sentence-transformers (default, free) or OpenAI.
Swap via EMBEDDING_BACKEND env var. Note: switching backends requires
re-uploading documents because vector dimensions differ (384 vs 1536).
"""
from __future__ import annotations
import logging
from abc import ABC, abstractmethod
from functools import lru_cache

from config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class EmbeddingAdapter(ABC):
    @abstractmethod
    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        """Embed a batch of texts. Returns list of float vectors."""

    @abstractmethod
    def embed_query(self, text: str) -> list[float]:
        """Embed a single query string."""

    @property
    @abstractmethod
    def dimension(self) -> int:
        """Vector dimension produced by this adapter."""


class SentenceTransformerAdapter(EmbeddingAdapter):
    """
    Uses all-MiniLM-L6-v2 from sentence-transformers.
    Free, runs locally, 384-dimensional embeddings.
    """

    def __init__(self):
        from sentence_transformers import SentenceTransformer
        model_name = settings.EMBEDDING_MODEL_ST
        logger.info(f"Loading sentence-transformer model: {model_name}")
        self._model = SentenceTransformer(model_name)
        logger.info("Sentence-transformer model loaded.")

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        vectors = self._model.encode(texts, show_progress_bar=False, normalize_embeddings=True)
        return vectors.tolist()

    def embed_query(self, text: str) -> list[float]:
        vector = self._model.encode([text], show_progress_bar=False, normalize_embeddings=True)
        return vector[0].tolist()

    @property
    def dimension(self) -> int:
        return 384


class OpenAIEmbeddingAdapter(EmbeddingAdapter):
    """
    Uses text-embedding-3-small from OpenAI.
    Requires OPENAI_API_KEY. 1536-dimensional embeddings.
    """

    def __init__(self):
        import openai
        if not settings.OPENAI_API_KEY:
            raise ValueError("OPENAI_API_KEY must be set when EMBEDDING_BACKEND=openai")
        self._client = openai.OpenAI(api_key=settings.OPENAI_API_KEY)
        self._model = settings.EMBEDDING_MODEL_OPENAI
        logger.info(f"OpenAI embedding adapter ready (model={self._model})")

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        # OpenAI recommends batching; max 2048 inputs per request
        BATCH = 512
        all_vectors = []
        for i in range(0, len(texts), BATCH):
            batch = texts[i : i + BATCH]
            response = self._client.embeddings.create(input=batch, model=self._model)
            all_vectors.extend([item.embedding for item in response.data])
        return all_vectors

    def embed_query(self, text: str) -> list[float]:
        response = self._client.embeddings.create(input=[text], model=self._model)
        return response.data[0].embedding

    @property
    def dimension(self) -> int:
        return 1536


@lru_cache()
def get_embedder() -> EmbeddingAdapter:
    """Return the configured embedding adapter (cached singleton)."""
    backend = settings.EMBEDDING_BACKEND.lower()
    if backend == "sentence_transformers":
        return SentenceTransformerAdapter()
    elif backend == "openai":
        return OpenAIEmbeddingAdapter()
    else:
        raise ValueError(
            f"Unknown EMBEDDING_BACKEND: '{backend}'. "
            "Valid options: 'sentence_transformers', 'openai'"
        )
