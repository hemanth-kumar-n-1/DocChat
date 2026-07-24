"""
Document management endpoints:
  POST /api/documents/upload        — async background ingestion
  GET  /api/documents/status/{id}   — poll processing status
  GET  /api/documents               — list all documents
  DELETE /api/documents/{id}        — remove document
"""
from __future__ import annotations
import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, File, UploadFile, HTTPException, status

from config import get_settings
from models.schemas import (
    DocumentUploadResponse,
    DocumentListResponse,
    DeleteResponse,
    ProcessingStatus,
)
from services import document_store as ds
from services.ingestion import (
    ingest_document_background,
    delete_document_data,
    file_hash,
    SUPPORTED_EXTENSIONS,
)

router = APIRouter(prefix="/api/documents", tags=["documents"])
logger = logging.getLogger(__name__)
settings = get_settings()


@router.post("/upload", response_model=DocumentUploadResponse, status_code=202)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
):
    """
    Accept a file and start background ingestion immediately.
    Returns 202 Accepted with a document_id to poll for status.
    """
    filename = file.filename or "unknown"
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext}'. Supported: {', '.join(SUPPORTED_EXTENSIONS)}",
        )

    data = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    if len(data) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File too large. Max {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )
    if len(data) == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded file is empty.",
        )

    # ── Duplicate detection ───────────────────────────────────────────────
    fhash = file_hash(data)
    existing = ds.find_by_hash(fhash)
    if existing:
        return DocumentUploadResponse(
            document_id=existing.document_id,
            filename=existing.filename,
            chunk_count=existing.chunk_count,
            status="ready",
            message=f"'{filename}' was already uploaded. Using existing document.",
        )

    # ── New document — start background ingestion ─────────────────────────
    document_id = str(uuid.uuid4())

    # Register immediately so status endpoint can return "processing"
    ds.set_processing_status(ProcessingStatus(
        document_id=document_id,
        status="processing",
        stage="queued",
        progress=0,
        chunk_count=0,
    ))

    background_tasks.add_task(
        ingest_document_background,
        document_id, filename, data, fhash,
    )

    return DocumentUploadResponse(
        document_id=document_id,
        filename=filename,
        chunk_count=0,
        status="processing",
        message=f"'{filename}' is being processed. Poll /api/documents/status/{document_id}",
    )


@router.get("/status/{document_id}", response_model=ProcessingStatus)
async def get_status(document_id: str):
    """Poll processing status for a background upload."""
    s = ds.get_processing_status(document_id)
    if s is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No document found with id '{document_id}'.",
        )
    return s


@router.get("", response_model=DocumentListResponse)
async def list_documents():
    docs = ds.list_documents()
    return DocumentListResponse(documents=docs, total=len(docs))


@router.delete("/{document_id}", response_model=DeleteResponse)
async def delete_document(document_id: str):
    if not ds.document_exists(document_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{document_id}' not found.",
        )
    try:
        delete_document_data(document_id)
    except Exception as e:
        logger.exception(f"Error deleting {document_id}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete: {e}",
        )
    ds.delete_document(document_id)
    return DeleteResponse(
        message="Document deleted successfully.",
        document_id=document_id,
    )
