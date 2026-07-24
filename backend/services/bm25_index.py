"""
BM25 keyword index — in-memory, rebuilt from ChromaDB on startup.

Why in-memory: rank_bm25 does not persist to disk. On startup, main.py
calls BM25IndexManager.build_from_chroma() to restore from the already-
persisted ChromaDB data. This keeps the two indexes in sync automatically.
"""
from __future__ import annotations
import logging
import re
from functools import lru_cache

from rank_bm25 import BM25Okapi

from models.schemas import ChunkResult

logger = logging.getLogger(__name__)


def _tokenise(text: str) -> list[str]:
    """Simple whitespace + punctuation tokeniser."""
    return re.findall(r"\w+", text.lower())


class BM25IndexManager:
    def __init__(self):
        self._chunks: list[ChunkResult] = []
        self._tokenised: list[list[str]] = []
        self._index: BM25Okapi | None = None

    # ── Build ─────────────────────────────────────────────────────────────

    def build_from_chroma(self, collection) -> None:
        """
        Reconstruct the BM25 index from all documents stored in ChromaDB.
        Called once at application startup.
        """
        total = collection.count()
        if total == 0:
            logger.info("BM25: No existing chunks in ChromaDB — index empty.")
            return

        results = collection.get(include=["documents", "metadatas"])
        ids       = results.get("ids",       [])
        documents = results.get("documents", [])
        metadatas = results.get("metadatas", [])

        self._chunks = []
        self._tokenised = []

        for chunk_id, doc_text, meta in zip(ids, documents, metadatas):
            chunk = ChunkResult(
                chunk_id=chunk_id,
                document_id=meta["document_id"],
                filename=meta["filename"],
                page_number=meta["page_number"],
                text=doc_text,
                score=0.0,
            )
            self._chunks.append(chunk)
            self._tokenised.append(_tokenise(doc_text))

        if self._tokenised:
            self._index = BM25Okapi(self._tokenised)
        logger.info(f"BM25: Rebuilt index with {len(self._chunks)} chunks from ChromaDB.")

    # ── Mutation ─────────────────────────────────────────────────────────

    def add_chunks(self, new_chunks: list[ChunkResult]) -> None:
        """Add newly ingested chunks to the index."""
        for chunk in new_chunks:
            self._chunks.append(chunk)
            self._tokenised.append(_tokenise(chunk.text))
        # Rebuild index (BM25Okapi is immutable — must rebuild on changes)
        if self._tokenised:
            self._index = BM25Okapi(self._tokenised)
        logger.debug(f"BM25: Added {len(new_chunks)} chunks; total={len(self._chunks)}")

    def remove_document(self, document_id: str) -> None:
        """Remove all chunks belonging to a document and rebuild the index."""
        before = len(self._chunks)
        filtered = [
            (c, t) for c, t in zip(self._chunks, self._tokenised)
            if c.document_id != document_id
        ]
        if not filtered:
            self._chunks = []
            self._tokenised = []
            self._index = None
        else:
            self._chunks, self._tokenised = zip(*filtered)  # type: ignore
            self._chunks    = list(self._chunks)
            self._tokenised = list(self._tokenised)
            self._index = BM25Okapi(self._tokenised)
        removed = before - len(self._chunks)
        logger.info(f"BM25: Removed {removed} chunks for document {document_id}")

    # ── Search ────────────────────────────────────────────────────────────

    def search(self, query: str, top_k: int) -> list[tuple[ChunkResult, float]]:
        """
        Return up to top_k (chunk, bm25_score) tuples, sorted descending by score.
        Returns empty list if the index is empty.
        """
        if self._index is None or not self._chunks:
            return []
        tokens = _tokenise(query)
        scores = self._index.get_scores(tokens)
        # Pair each chunk with its score and sort
        ranked = sorted(
            zip(self._chunks, scores),
            key=lambda x: x[1],
            reverse=True,
        )
        return [(c, float(s)) for c, s in ranked[:top_k]]

    @property
    def chunk_count(self) -> int:
        return len(self._chunks)


@lru_cache()
def get_bm25_manager() -> BM25IndexManager:
    """Return the shared BM25IndexManager singleton."""
    return BM25IndexManager()
