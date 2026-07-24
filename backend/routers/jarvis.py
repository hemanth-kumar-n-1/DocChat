"""
JARVIS Study Assistant endpoints — all grounded in uploaded documents.

  POST /api/jarvis/summarize       — chapter/document summary
  POST /api/jarvis/flashcards      — generate flashcards from doc
  POST /api/jarvis/quiz            — generate MCQ quiz from doc
  POST /api/jarvis/explain         — explain a concept from the doc
  POST /api/jarvis/notes           — generate revision notes
  POST /api/jarvis/roadmap         — generate learning roadmap for subject
  GET  /api/jarvis/learning        — continue learning list (real docs)
  GET  /api/jarvis/learning/{id}   — study state for one document
"""
from __future__ import annotations
import json
import logging
import re

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Optional

from services.retrieval import retrieve_and_rerank
from services.llm import get_llm
from services.bm25_index import get_bm25_manager
from services import document_store as ds
from services.study_tracker import (
    get_learning_list, get_document_state, record_activity, time_since,
)

router = APIRouter(prefix="/api/jarvis", tags=["jarvis"])
logger = logging.getLogger(__name__)


# ── Request models ────────────────────────────────────────────────────────────

class StudyRequest(BaseModel):
    document_id: str
    topic: Optional[str] = None        # optional: focus on specific topic/chapter
    count: int = Field(5, ge=1, le=20) # how many items to generate


class ExplainRequest(BaseModel):
    document_id: Optional[str] = None  # if None, uses general knowledge
    concept: str = Field(..., min_length=2)
    style: str = "normal"              # "simple" | "normal" | "detailed" | "eli5"


# ── Helpers ───────────────────────────────────────────────────────────────────

def _get_doc_context(document_id: str, query: str, max_chunks: int = 6) -> str:
    """Retrieve relevant chunks from a document as context string."""
    chunks = retrieve_and_rerank(query=query, document_ids=[document_id])
    if not chunks:
        raise HTTPException(400, "Could not retrieve content from this document. Is it indexed?")
    ctx_parts = [f"[p.{c.page_number}] {c.text}" for c in chunks[:max_chunks]]
    return "\n\n---\n\n".join(ctx_parts)


def _llm_call(system: str, user: str) -> str:
    llm = get_llm()
    try:
        return llm.generate(system_prompt=system, user_message=user)
    except RuntimeError as e:
        raise HTTPException(503, str(e))


def _check_doc(document_id: str) -> None:
    if not ds.document_exists(document_id):
        raise HTTPException(404, "Document not found. Upload it first.")
    bm25 = get_bm25_manager()
    if bm25.chunk_count == 0:
        raise HTTPException(400, "No documents indexed.")


# ── Summarize ─────────────────────────────────────────────────────────────────

@router.post("/summarize")
async def summarize(req: StudyRequest):
    """Generate a chapter/topic summary from the document."""
    _check_doc(req.document_id)
    query   = req.topic or "main concepts summary overview introduction"
    context = _get_doc_context(req.document_id, query, max_chunks=8)
    doc     = ds.get_document(req.document_id)
    topic_hint = f" Focus on: {req.topic}." if req.topic else ""

    answer = _llm_call(
        system="""You are JARVIS, an expert AI study tutor. Create clear, structured summaries 
that help students understand and remember key concepts. Use markdown formatting.""",
        user=f"""Based on this document content from '{doc.filename}', create a comprehensive summary.{topic_hint}

Document Content:
{context}

Create a well-structured summary with:
- **Overview** (2-3 sentences)
- **Key Concepts** (bullet points)
- **Important Points** (numbered list)
- **Quick Revision** (3-5 one-liners)

Make it study-friendly and easy to revise."""
    )

    record_activity(req.document_id, "summary")
    return {
        "type": "summary",
        "document_id": req.document_id,
        "filename": doc.filename,
        "topic": req.topic,
        "content": answer,
    }


# ── Flashcards ────────────────────────────────────────────────────────────────

@router.post("/flashcards")
async def flashcards(req: StudyRequest):
    """Generate study flashcards (Q&A pairs) from the document."""
    _check_doc(req.document_id)
    query   = req.topic or "key definitions concepts terms important"
    context = _get_doc_context(req.document_id, query, max_chunks=8)
    doc     = ds.get_document(req.document_id)

    raw = _llm_call(
        system="""You are JARVIS, an expert AI study tutor. Generate flashcards in valid JSON only.
No explanation, no markdown code blocks, just a JSON array.""",
        user=f"""Based on this content from '{doc.filename}', generate exactly {req.count} flashcards.

Content:
{context}

Return ONLY this JSON (no other text):
[
  {{"q": "Question here?", "a": "Answer here", "topic": "Topic name"}},
  ...
]

Make questions clear and answers concise. Cover the most important concepts."""
    )

    # Parse JSON from LLM response
    cards = []
    try:
        # Extract JSON array
        match = re.search(r'\[.*\]', raw, re.DOTALL)
        if match:
            cards = json.loads(match.group())
    except Exception:
        # Fallback: parse as text
        cards = [{"q": "Could not parse flashcards", "a": raw[:200], "topic": "General"}]

    record_activity(req.document_id, "flashcard")
    return {
        "type": "flashcards",
        "document_id": req.document_id,
        "filename": doc.filename,
        "topic": req.topic,
        "cards": cards,
        "count": len(cards),
    }


# ── Quiz (MCQ) ────────────────────────────────────────────────────────────────

@router.post("/quiz")
async def quiz(req: StudyRequest):
    """Generate multiple-choice questions from the document."""
    _check_doc(req.document_id)
    query   = req.topic or "key concepts important facts definitions"
    context = _get_doc_context(req.document_id, query, max_chunks=8)
    doc     = ds.get_document(req.document_id)

    raw = _llm_call(
        system="""You are JARVIS, an expert AI study tutor. Generate MCQ quiz questions in valid JSON only.
No explanation, no markdown, just a JSON array.""",
        user=f"""Based on this content from '{doc.filename}', generate {req.count} MCQ questions.

Content:
{context}

Return ONLY this JSON:
[
  {{
    "q": "Question text?",
    "options": ["A) option1", "B) option2", "C) option3", "D) option4"],
    "answer": "A",
    "explanation": "Brief explanation why A is correct"
  }},
  ...
]

Make questions test actual understanding, not just memory. Vary difficulty."""
    )

    questions = []
    try:
        match = re.search(r'\[.*\]', raw, re.DOTALL)
        if match:
            questions = json.loads(match.group())
    except Exception:
        questions = [{"q": "Parse error", "options": [], "answer": "", "explanation": raw[:200]}]

    record_activity(req.document_id, "quiz")
    return {
        "type": "quiz",
        "document_id": req.document_id,
        "filename": doc.filename,
        "topic": req.topic,
        "questions": questions,
        "count": len(questions),
    }


# ── Explain concept ───────────────────────────────────────────────────────────

@router.post("/explain")
async def explain(req: ExplainRequest):
    """JARVIS explains a concept — from document if provided, or general knowledge."""
    style_prompts = {
        "simple":  "Explain simply in 3-4 sentences with an easy analogy.",
        "eli5":    "Explain Like I'm 5 years old. Use very simple words and a fun analogy.",
        "normal":  "Give a clear explanation with examples.",
        "detailed": "Give a detailed technical explanation with examples, use cases, and important points.",
    }
    style_hint = style_prompts.get(req.style, style_prompts["normal"])

    if req.document_id:
        _check_doc(req.document_id)
        context = _get_doc_context(req.document_id, req.concept, max_chunks=5)
        doc     = ds.get_document(req.document_id)
        source_hint = f"Use information from '{doc.filename}' as your primary source."
        context_block = f"\nDocument Content:\n{context}\n"
        record_activity(req.document_id, "question")
    else:
        source_hint = "Use your general knowledge."
        context_block = ""

    answer = _llm_call(
        system="""You are JARVIS, an expert AI study tutor and assistant. 
You help students understand concepts clearly and thoroughly.
Always be encouraging and educational. Use markdown for formatting.""",
        user=f"""Explain: "{req.concept}"
{source_hint}
{context_block}
Style: {style_hint}

Include:
- Clear definition
- How it works
- Real example
- Why it matters (if applicable)"""
    )

    return {
        "type": "explanation",
        "concept": req.concept,
        "style": req.style,
        "content": answer,
        "document_id": req.document_id,
    }


# ── Revision Notes ────────────────────────────────────────────────────────────

@router.post("/notes")
async def revision_notes(req: StudyRequest):
    """Generate concise revision notes from document content."""
    _check_doc(req.document_id)
    query   = req.topic or "all important points definitions formulas rules"
    context = _get_doc_context(req.document_id, query, max_chunks=10)
    doc     = ds.get_document(req.document_id)

    answer = _llm_call(
        system="You are JARVIS, an expert study assistant. Create revision notes in markdown.",
        user=f"""Create revision notes from '{doc.filename}'.{' Topic: ' + req.topic if req.topic else ''}

Content:
{context}

Format as:
# {req.topic or doc.filename} — Revision Notes

## Key Definitions
- term: definition

## Important Concepts  
...

## Formulas / Rules (if any)
...

## Must Remember
(bullet points of critical things to remember for exams)

Keep it concise and exam-ready."""
    )

    record_activity(req.document_id, "summary")
    return {
        "type": "notes",
        "document_id": req.document_id,
        "filename": doc.filename,
        "topic": req.topic,
        "content": answer,
    }


# ── Learning Roadmap ──────────────────────────────────────────────────────────

@router.post("/roadmap")
async def learning_roadmap(req: StudyRequest):
    """Generate a learning roadmap for the subject/document."""
    _check_doc(req.document_id)
    query   = req.topic or "introduction overview structure chapters"
    context = _get_doc_context(req.document_id, query, max_chunks=6)
    doc     = ds.get_document(req.document_id)
    state   = get_document_state(req.document_id)
    subject = state.get("subject", "the subject") if state else "the subject"

    answer = _llm_call(
        system="You are JARVIS, an expert study planner. Create structured learning roadmaps in markdown.",
        user=f"""Create a learning roadmap for studying '{doc.filename}' ({subject}).

Document overview:
{context}

Create a week-by-week study plan:
## 📚 Learning Roadmap: {subject}

### Week 1 — Foundations
...

### Week 2 — Core Concepts  
...

(Continue as appropriate)

### Milestones
- [ ] milestone 1
- [ ] milestone 2

### Resources & Tips
...

Make it realistic and actionable."""
    )

    return {
        "type": "roadmap",
        "document_id": req.document_id,
        "filename": doc.filename,
        "subject": subject,
        "content": answer,
    }


# ── Continue Learning list ────────────────────────────────────────────────────

@router.get("/learning")
async def continue_learning():
    """
    Returns real uploaded documents with study progress.
    Used by the dashboard 'Continue Learning' section.
    """
    items = get_learning_list(limit=12)
    result = []
    for item in items:
        result.append({
            "document_id":    item["document_id"],
            "filename":       item["filename"],
            "subject":        item["subject"],
            "color":          item["color"],
            "progress_pct":   item["progress_pct"],
            "questions_asked":item.get("questions_asked", 0),
            "quizzes_taken":  item.get("quizzes_taken", 0),
            "last_accessed":  time_since(item.get("last_accessed")),
            "created_at":     time_since(item.get("created_at")),
        })
    return {"documents": result, "total": len(result)}


@router.get("/learning/{document_id}")
async def get_study_state(document_id: str):
    """Get detailed study state for one document."""
    state = get_document_state(document_id)
    if not state:
        raise HTTPException(404, "No study data for this document.")
    return {
        **state,
        "last_accessed_human": time_since(state.get("last_accessed")),
        "created_at_human":    time_since(state.get("created_at")),
    }
