"""
Document ingestion pipeline — now supports background async processing.
File → Parse → Chunk → Embed → ChromaDB + BM25 index
Includes SHA-256 hash for duplicate detection.
"""
from __future__ import annotations
import hashlib
import io
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path

from langchain_text_splitters import RecursiveCharacterTextSplitter

from config import get_settings
from models.schemas import DocumentRecord, ChunkResult, ProcessingStatus
from services.embeddings import get_embedder
from services.vector_store import get_chroma_collection
from services.bm25_index import get_bm25_manager
from services import document_store as ds

logger = logging.getLogger(__name__)
settings = get_settings()

SUPPORTED_EXTENSIONS = {".pdf", ".txt", ".docx"}


# ─── Hash ─────────────────────────────────────────────────────────────────────

def file_hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# ─── Parsers ─────────────────────────────────────────────────────────────────

def _parse_pdf(data: bytes) -> list[tuple[int, str]]:
    import pdfplumber
    pages = []
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        for i, page in enumerate(pdf.pages, start=1):
            text = page.extract_text() or ""
            if text.strip():
                pages.append((i, text))
    return pages


def _parse_docx(data: bytes) -> list[tuple[int, str]]:
    from docx import Document
    doc = Document(io.BytesIO(data))
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    if not paragraphs:
        return []
    PAGE_SIZE = 40
    pages = []
    for page_num, i in enumerate(range(0, len(paragraphs), PAGE_SIZE), start=1):
        chunk_text = "\n".join(paragraphs[i: i + PAGE_SIZE])
        pages.append((page_num, chunk_text))
    return pages


def _parse_txt(data: bytes) -> list[tuple[int, str]]:
    text = data.decode("utf-8", errors="replace").strip()
    if not text:
        return []
    return [(1, text)]


def parse_document(filename: str, data: bytes) -> list[tuple[int, str]]:
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext}'. Supported: {', '.join(SUPPORTED_EXTENSIONS)}"
        )
    try:
        if ext == ".pdf":
            pages = _parse_pdf(data)
        elif ext == ".docx":
            pages = _parse_docx(data)
        else:
            pages = _parse_txt(data)
    except ValueError:
        raise
    except Exception as e:
        raise RuntimeError(f"Could not parse {ext} file: {e}") from e

    if not pages:
        raise RuntimeError("Document contains no extractable text.")
    return pages


# ─── Chunking ────────────────────────────────────────────────────────────────

def chunk_pages(pages: list[tuple[int, str]], document_id: str, filename: str) -> list[ChunkResult]:
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.CHUNK_SIZE,
        chunk_overlap=settings.CHUNK_OVERLAP,
        length_function=len,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks: list[ChunkResult] = []
    counter = 0
    for page_number, page_text in pages:
        for text in splitter.split_text(page_text):
            text = text.strip()
            if not text:
                continue
            chunks.append(ChunkResult(
                chunk_id=f"{document_id}_chunk_{counter:04d}",
                document_id=document_id,
                filename=filename,
                page_number=page_number,
                text=text,
                score=0.0,
            ))
            counter += 1
    return chunks


# ─── Background ingest ────────────────────────────────────────────────────────

def ingest_document_background(document_id: str, filename: str, data: bytes, fhash: str) -> None:
    """
    Full ingestion pipeline — meant to run in FastAPI BackgroundTasks.
    Reports progress via document_store.set_processing_status().
    """
    def _status(stage: str, progress: int, chunk_count: int = 0):
        ds.set_processing_status(ProcessingStatus(
            document_id=document_id,
            status="processing",
            stage=stage,
            progress=progress,
            chunk_count=chunk_count,
        ))

    try:
        _status("parsing", 10)
        pages = parse_document(filename, data)

        _status("chunking", 30)
        chunks = chunk_pages(pages, document_id, filename)
        if not chunks:
            raise RuntimeError("Document produced no text chunks after splitting.")

        _status("embedding", 50, len(chunks))
        embedder = get_embedder()
        # Embed in batches of 32 for better memory behaviour on CPU
        all_vectors = []
        batch_size = 32
        texts = [c.text for c in chunks]
        for i in range(0, len(texts), batch_size):
            batch_vectors = embedder.embed_texts(texts[i:i+batch_size])
            all_vectors.extend(batch_vectors)
        vectors = all_vectors

        _status("storing", 80, len(chunks))
        collection = get_chroma_collection()
        collection.add(
            ids=[c.chunk_id for c in chunks],
            embeddings=vectors,
            documents=[c.text for c in chunks],
            metadatas=[{
                "document_id": c.document_id,
                "filename":    c.filename,
                "page_number": c.page_number,
                "chunk_id":    c.chunk_id,
            } for c in chunks],
        )

        bm25 = get_bm25_manager()
        bm25.add_chunks(chunks)

        # Register with study tracker (subject detection, progress tracking)
        from services.study_tracker import register_document
        preview_text = " ".join(c.text for c in chunks[:5])  # first ~5 chunks for subject detection
        register_document(document_id, filename, len(chunks), preview_text)

        record = DocumentRecord(
            document_id=document_id,
            filename=filename,
            chunk_count=len(chunks),
            status="ready",
            uploaded_at=datetime.now(timezone.utc),
            file_hash=fhash,
        )
        ds.add_document(record)
        logger.info(f"Ingested '{filename}' → {len(chunks)} chunks")

    except Exception as e:
        logger.exception(f"Background ingest failed for {filename}")
        error_record = DocumentRecord(
            document_id=document_id,
            filename=filename,
            chunk_count=0,
            status="error",
            uploaded_at=datetime.now(timezone.utc),
            file_hash=fhash,
            error_message=str(e),
        )
        ds.add_document(error_record)


def delete_document_data(document_id: str) -> None:
    collection = get_chroma_collection()
    results = collection.get(where={"document_id": document_id}, include=["metadatas"])
    chunk_ids = results.get("ids", [])
    if chunk_ids:
        collection.delete(ids=chunk_ids)
    bm25 = get_bm25_manager()
    bm25.remove_document(document_id)
