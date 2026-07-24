"""
ChromaDB setup — persistent local vector store.
Compatible with chromadb >= 0.6.x
"""
from __future__ import annotations
import logging
from functools import lru_cache
from pathlib import Path

import chromadb

from config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

# Resolve absolute path so it works from any working directory
_CHROMA_PATH = str(
    (Path(__file__).parent.parent / settings.CHROMA_PERSIST_DIR).resolve()
    if not Path(settings.CHROMA_PERSIST_DIR).is_absolute()
    else Path(settings.CHROMA_PERSIST_DIR)
)


@lru_cache()
def get_chroma_client() -> chromadb.PersistentClient:
    """Return the shared ChromaDB persistent client (singleton)."""
    logger.info(f"Initialising ChromaDB at: {_CHROMA_PATH}")
    client = chromadb.PersistentClient(path=_CHROMA_PATH)
    return client


@lru_cache()
def get_chroma_collection():
    """Return (or create) the main chunks collection."""
    client = get_chroma_client()
    collection = client.get_or_create_collection(
        name=settings.CHROMA_COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"},
    )
    logger.info(
        f"ChromaDB collection '{settings.CHROMA_COLLECTION_NAME}' "
        f"ready ({collection.count()} existing chunks)"
    )
    return collection


def list_documents_from_chroma() -> list[dict]:
    """
    Scan ChromaDB metadata to reconstruct the document list.
    Returns list of dicts: {document_id, filename, chunk_count}.
    """
    collection = get_chroma_collection()
    total = collection.count()
    if total == 0:
        return []

    results = collection.get(include=["metadatas"])
    metadatas = results.get("metadatas", [])

    docs: dict[str, dict] = {}
    for meta in metadatas:
        doc_id = meta["document_id"]
        if doc_id not in docs:
            docs[doc_id] = {
                "document_id": doc_id,
                "filename":    meta["filename"],
                "chunk_count": 0,
            }
        docs[doc_id]["chunk_count"] += 1

    return list(docs.values())


def query_collection(
    query_vector: list[float],
    top_k: int,
    where: dict | None = None,
) -> list[dict]:
    """
    Perform ANN search in ChromaDB.
    Returns list of dicts: chunk_id, document_id, filename,
    page_number, text, cosine_score.
    """
    collection = get_chroma_collection()
    total = collection.count()
    if total == 0:
        return []

    n_results = min(top_k, total)

    kwargs: dict = {
        "query_embeddings": [query_vector],
        "n_results": n_results,
        "include": ["documents", "metadatas", "distances"],
    }
    if where:
        kwargs["where"] = where

    results = collection.query(**kwargs)

    output = []
    ids       = results.get("ids",       [[]])[0]
    documents = results.get("documents", [[]])[0]
    metadatas = results.get("metadatas", [[]])[0]
    distances = results.get("distances", [[]])[0]

    for chunk_id, doc_text, meta, distance in zip(ids, documents, metadatas, distances):
        # Cosine distance: 0 = identical → convert to similarity score
        cosine_similarity = 1.0 - float(distance)
        output.append(
            {
                "chunk_id":    chunk_id,
                "document_id": meta["document_id"],
                "filename":    meta["filename"],
                "page_number": meta["page_number"],
                "text":        doc_text,
                "score":       cosine_similarity,
            }
        )

    return output
