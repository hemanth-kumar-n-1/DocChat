"""
Pydantic schemas for all request/response models.
"""
from __future__ import annotations
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field


# ─── Document ────────────────────────────────────────────────────────────────

class DocumentRecord(BaseModel):
    document_id: str
    filename: str
    chunk_count: int
    status: Literal["processing", "ready", "error"]
    uploaded_at: datetime
    error_message: Optional[str] = None
    file_hash: Optional[str] = None          # SHA-256 for duplicate detection


class DocumentUploadResponse(BaseModel):
    document_id: str
    filename: str
    chunk_count: int
    status: Literal["ready", "processing", "error"]
    message: str


class DocumentListResponse(BaseModel):
    documents: list[DocumentRecord]
    total: int


class DeleteResponse(BaseModel):
    message: str
    document_id: str


# ─── Processing status (background ingest polling) ──────────────────────────

class ProcessingStatus(BaseModel):
    document_id: str
    status: Literal["processing", "ready", "error"]
    stage: str                               # "parsing" | "chunking" | "embedding" | "storing" | "done"
    progress: int                            # 0-100
    chunk_count: int
    error_message: Optional[str] = None


# ─── Chunk ───────────────────────────────────────────────────────────────────

class ChunkResult(BaseModel):
    chunk_id: str
    document_id: str
    filename: str
    page_number: int
    text: str
    score: float = 0.0


# ─── Chat ────────────────────────────────────────────────────────────────────

class ConversationMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    document_ids: Optional[list[str]] = None
    history: Optional[list[ConversationMessage]] = None   # last N turns


class ChatResponse(BaseModel):
    answer: str
    sources: list[ChunkResult]
    model_used: str


# ─── Evaluation ──────────────────────────────────────────────────────────────

class TestCase(BaseModel):
    question: str
    expected_answer: str
    expected_source_document: str


class EvalRequest(BaseModel):
    test_set: Optional[list[TestCase]] = None


class PerQuestionResult(BaseModel):
    question: str
    expected_source: str
    expected_answer: str
    hit: bool
    generated_answer: str
    retrieved_sources: list[ChunkResult]
    faithfulness_score: int
    faithfulness_reasoning: str
    relevancy_score: int
    relevancy_reasoning: str


class AggregateMetrics(BaseModel):
    hit_rate_at_5: float
    avg_faithfulness: float
    avg_relevancy: float
    total_questions: int
    questions_hit: int


class EvalResponse(BaseModel):
    aggregate: AggregateMetrics
    per_question: list[PerQuestionResult]


# ─── Error ───────────────────────────────────────────────────────────────────

class ErrorResponse(BaseModel):
    detail: str
    error_type: Optional[str] = None
