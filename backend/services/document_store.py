"""
Document registry — persisted as JSON alongside ChromaDB.
Tracks metadata, processing status, and file hashes for duplicate detection.
"""
from __future__ import annotations
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock

from models.schemas import DocumentRecord, ProcessingStatus

logger = logging.getLogger(__name__)

_REGISTRY_FILE = Path(__file__).parent.parent / "chroma_db" / "document_registry.json"
_lock = Lock()
_registry: dict[str, DocumentRecord] = {}
_processing: dict[str, ProcessingStatus] = {}   # in-flight uploads


def _load_registry() -> None:
    global _registry
    if _REGISTRY_FILE.exists():
        try:
            with open(_REGISTRY_FILE, "r", encoding="utf-8") as f:
                raw = json.load(f)
            _registry = {k: DocumentRecord(**v) for k, v in raw.items()}
            logger.info(f"Document registry loaded: {len(_registry)} documents")
        except Exception as e:
            logger.error(f"Could not load document registry: {e}")
            _registry = {}
    else:
        _registry = {}


def _save_registry() -> None:
    _REGISTRY_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(_REGISTRY_FILE, "w", encoding="utf-8") as f:
        json.dump(
            {k: v.model_dump(mode="json") for k, v in _registry.items()},
            f, indent=2, default=str,
        )


def init_registry() -> None:
    _load_registry()


def add_document(record: DocumentRecord) -> None:
    with _lock:
        _registry[record.document_id] = record
        # Remove from processing once done
        _processing.pop(record.document_id, None)
        _save_registry()


def get_document(document_id: str) -> DocumentRecord | None:
    return _registry.get(document_id)


def list_documents() -> list[DocumentRecord]:
    return list(_registry.values())


def delete_document(document_id: str) -> bool:
    with _lock:
        if document_id not in _registry:
            return False
        del _registry[document_id]
        _save_registry()
        return True


def document_exists(document_id: str) -> bool:
    return document_id in _registry


def find_by_hash(file_hash: str) -> DocumentRecord | None:
    """Return existing document if this file was already uploaded."""
    for doc in _registry.values():
        if doc.file_hash == file_hash and doc.status == "ready":
            return doc
    return None


# ── Processing status (background ingestion) ─────────────────────────────────

def set_processing_status(status: ProcessingStatus) -> None:
    with _lock:
        _processing[status.document_id] = status


def get_processing_status(document_id: str) -> ProcessingStatus | None:
    # Check if already done (in registry)
    doc = _registry.get(document_id)
    if doc:
        return ProcessingStatus(
            document_id=document_id,
            status=doc.status,
            stage="done" if doc.status == "ready" else "error",
            progress=100 if doc.status == "ready" else 0,
            chunk_count=doc.chunk_count,
            error_message=doc.error_message,
        )
    # Check in-flight
    return _processing.get(document_id)
