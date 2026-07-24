"""
Hybrid retrieval + cross-encoder reranking pipeline.

Stage 1 — Hybrid retrieval:
  Dense vector search (ChromaDB cosine ANN) + BM25 keyword search.
  Scores normalised to [0,1] and combined with configurable weights.

Stage 2 — Cross-encoder reranking:
  cross-encoder/ms-marco-MiniLM-L-6-v2 scores (query, chunk) pairs jointly,
  capturing fine-grained relevance that bi-encoders miss.
  Applied to the top ~15 candidates; returns final top 5.
"""
from __future__ import annotations
import logging
from functools import lru_cache
from typing import Optional

from config import get_settings
from models.schemas import ChunkResult
from services.embeddings import get_embedder
from services.vector_store import query_collection
from services.bm25_index import get_bm25_manager

logger = logging.getLogger(__name__)
settings = get_settings()


# ─── Cross-encoder ───────────────────────────────────────────────────────────

@lru_cache()
def get_reranker():
    """Load the cross-encoder reranker model (cached singleton)."""
    from sentence_transformers import CrossEncoder
    model_name = settings.RERANKER_MODEL
    logger.info(f"Loading cross-encoder reranker: {model_name}")
    reranker = CrossEncoder(model_name)
    logger.info("Reranker loaded.")
    return reranker


# ─── Hybrid retrieval ────────────────────────────────────────────────────────

def _normalise(scores: list[float]) -> list[float]:
    """Min-max normalise a list of scores to [0, 1]."""
    if not scores:
        return []
    max_s = max(scores)
    min_s = min(scores)
    span = max_s - min_s
    if span == 0:
        return [1.0] * len(scores)
    return [(s - min_s) / span for s in scores]


def hybrid_retrieve(
    query: str,
    top_k: int,
    document_ids: Optional[list[str]] = None,
) -> list[ChunkResult]:
    """
    Combine dense (ChromaDB) and sparse (BM25) retrieval.
    Returns up to top_k deduplicated ChunkResult objects with combined scores.
    """
    embedder = get_embedder()
    query_vector = embedder.embed_query(query)

    # ── Dense retrieval ───────────────────────────────────────────────────
    where_filter = None
    if document_ids:
        if len(document_ids) == 1:
            where_filter = {"document_id": document_ids[0]}
        else:
            where_filter = {"document_id": {"$in": document_ids}}

    dense_results = query_collection(
        query_vector=query_vector,
        top_k=top_k,
        where=where_filter,
    )

    # ── Sparse (BM25) retrieval ───────────────────────────────────────────
    bm25 = get_bm25_manager()
    bm25_results = bm25.search(query, top_k=top_k)

    # Filter BM25 results by document_ids if specified
    if document_ids:
        bm25_results = [(c, s) for c, s in bm25_results if c.document_id in document_ids]

    # ── Merge and normalise ───────────────────────────────────────────────
    # Build a dict keyed by chunk_id
    merged: dict[str, dict] = {}

    # Add dense results
    dense_scores = [r["score"] for r in dense_results]
    dense_norm   = _normalise(dense_scores)
    for result, norm_score in zip(dense_results, dense_norm):
        cid = result["chunk_id"]
        merged[cid] = {**result, "dense_norm": norm_score, "sparse_norm": 0.0}

    # Add / merge BM25 results
    sparse_scores = [s for _, s in bm25_results]
    sparse_norm   = _normalise(sparse_scores)
    for (chunk, _), norm_score in zip(bm25_results, sparse_norm):
        cid = chunk.chunk_id
        if cid in merged:
            merged[cid]["sparse_norm"] = norm_score
        else:
            merged[cid] = {
                "chunk_id":    chunk.chunk_id,
                "document_id": chunk.document_id,
                "filename":    chunk.filename,
                "page_number": chunk.page_number,
                "text":        chunk.text,
                "dense_norm":  0.0,
                "sparse_norm": norm_score,
            }

    # Compute combined score
    w_dense  = settings.DENSE_WEIGHT
    w_sparse = settings.SPARSE_WEIGHT
    for item in merged.values():
        item["score"] = w_dense * item["dense_norm"] + w_sparse * item["sparse_norm"]

    # Sort by combined score descending, take top_k
    ranked = sorted(merged.values(), key=lambda x: x["score"], reverse=True)[:top_k]

    return [
        ChunkResult(
            chunk_id=r["chunk_id"],
            document_id=r["document_id"],
            filename=r["filename"],
            page_number=r["page_number"],
            text=r["text"],
            score=r["score"],
        )
        for r in ranked
    ]


# ─── Reranking ────────────────────────────────────────────────────────────────

def rerank(query: str, candidates: list[ChunkResult], top_n: int) -> list[ChunkResult]:
    """
    Use the cross-encoder to reorder candidates and select the top_n most relevant.
    The cross-encoder processes (query, chunk) jointly — much higher precision
    than bi-encoder cosine similarity alone.
    """
    if not candidates:
        return []

    reranker = get_reranker()
    pairs = [(query, c.text) for c in candidates]
    scores = reranker.predict(pairs)   # returns numpy array of logit scores

    # Attach scores and sort
    ranked = sorted(
        zip(candidates, scores),
        key=lambda x: x[1],
        reverse=True,
    )
    result = []
    for chunk, score in ranked[:top_n]:
        chunk.score = float(score)
        result.append(chunk)
    return result


# ─── Public entry point ───────────────────────────────────────────────────────

def retrieve_and_rerank(
    query: str,
    document_ids: Optional[list[str]] = None,
) -> list[ChunkResult]:
    """
    Full retrieval pipeline:
      1. Hybrid retrieval → top RETRIEVAL_TOP_K candidates
      2. Cross-encoder reranking → top RERANK_TOP_N results

    Returns the final ranked list of ChunkResult objects with reranker scores.
    """
    collection_total = get_bm25_manager().chunk_count
    if collection_total == 0:
        logger.warning("retrieve_and_rerank called but no documents are indexed.")
        return []

    # Stage 1: Hybrid retrieval
    candidates = hybrid_retrieve(
        query=query,
        top_k=settings.RETRIEVAL_TOP_K,
        document_ids=document_ids,
    )
    logger.debug(f"Hybrid retrieval returned {len(candidates)} candidates")

    if not candidates:
        return []

    # Stage 2: Rerank
    final = rerank(query, candidates, top_n=settings.RERANK_TOP_N)
    logger.debug(f"Reranking selected {len(final)} final chunks")

    return final
