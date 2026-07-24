"""
Study progress tracker — persists per-document learning state.
Tracks: last_accessed, study_sessions, questions_asked, progress_pct, subject, color.

Subject detection uses filename + content keywords.
Progress is computed from: questions_asked / estimated_questions_for_doc.
"""
from __future__ import annotations
import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock

logger = logging.getLogger(__name__)

_PROGRESS_FILE = Path(__file__).parent.parent / "chroma_db" / "study_progress.json"
_lock = Lock()

# document_id → StudyState dict
_progress: dict[str, dict] = {}

SUBJECT_RULES = [
    # (keywords_in_filename_or_content, subject_label, color)
    (["data structure", "ds", "linked list", "binary tree", "stack", "queue", "graph", "sorting", "searching", "algorithm"], "Data Structures", "#ef4444"),
    (["operating system", "os", "process", "thread", "memory", "deadlock", "scheduling", "kernel", "cpu"], "Operating Systems", "#3b82f6"),
    (["machine learning", "ml", "neural", "deep learning", "regression", "classification", "clustering", "tensorflow", "pytorch"], "Machine Learning", "#f97316"),
    (["database", "sql", "dbms", "query", "table", "schema", "normalization", "transaction", "index", "join"], "Database / SQL", "#22c55e"),
    (["python", "java", "c++", "javascript", "programming", "code", "function", "class", "object"], "Programming", "#8b5cf6"),
    (["network", "tcp", "ip", "http", "dns", "routing", "protocol", "socket", "bandwidth"], "Computer Networks", "#06b6d4"),
    (["math", "calculus", "algebra", "matrix", "probability", "statistics", "differential", "integral"], "Mathematics", "#eab308"),
    (["physics", "mechanics", "thermodynamics", "electro", "wave", "optics", "quantum"], "Physics", "#a855f7"),
    (["chemistry", "organic", "inorganic", "reaction", "element", "compound", "molecule", "periodic"], "Chemistry", "#10b981"),
    (["history", "geography", "economics", "political", "civics", "sociology"], "Social Studies", "#f43f5e"),
    (["english", "grammar", "literature", "essay", "poem", "vocabulary", "writing"], "English", "#64748b"),
]

def _detect_subject(filename: str, preview_text: str = "") -> tuple[str, str]:
    """Returns (subject_label, color). Defaults to 'General' if no match."""
    combined = (filename + " " + preview_text).lower()
    for keywords, label, color in SUBJECT_RULES:
        if any(k in combined for k in keywords):
            return label, color
    return "General Study", "#6366f1"


def _load() -> None:
    global _progress
    if _PROGRESS_FILE.exists():
        try:
            with open(_PROGRESS_FILE, "r", encoding="utf-8") as f:
                _progress = json.load(f)
        except Exception as e:
            logger.error(f"Could not load study progress: {e}")
            _progress = {}
    else:
        _progress = {}


def _save() -> None:
    _PROGRESS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(_PROGRESS_FILE, "w", encoding="utf-8") as f:
        json.dump(_progress, f, indent=2, default=str)


def init_tracker() -> None:
    _load()


def register_document(document_id: str, filename: str, chunk_count: int, preview_text: str = "") -> None:
    """Called when a document is successfully ingested."""
    with _lock:
        if document_id not in _progress:
            subject, color = _detect_subject(filename, preview_text)
            _progress[document_id] = {
                "document_id":       document_id,
                "filename":          filename,
                "subject":           subject,
                "color":             color,
                "chunk_count":       chunk_count,
                "questions_asked":   0,
                "study_sessions":    0,
                "progress_pct":      0,
                "last_accessed":     None,
                "created_at":        datetime.now(timezone.utc).isoformat(),
                "flashcards_generated": 0,
                "quizzes_taken":     0,
                "summaries_generated": 0,
                "notes":             "",
            }
            _save()


def record_activity(document_id: str, activity: str = "question") -> None:
    """
    Record a study activity for a document.
    activity: 'question' | 'flashcard' | 'quiz' | 'summary' | 'session'
    """
    with _lock:
        if document_id not in _progress:
            return
        state = _progress[document_id]
        state["last_accessed"] = datetime.now(timezone.utc).isoformat()

        if activity == "question":
            state["questions_asked"] = state.get("questions_asked", 0) + 1
        elif activity == "flashcard":
            state["flashcards_generated"] = state.get("flashcards_generated", 0) + 1
        elif activity == "quiz":
            state["quizzes_taken"] = state.get("quizzes_taken", 0) + 1
        elif activity == "summary":
            state["summaries_generated"] = state.get("summaries_generated", 0) + 1
        elif activity == "session":
            state["study_sessions"] = state.get("study_sessions", 0) + 1

        # Compute progress: based on interactions relative to chunk_count
        chunks   = max(state.get("chunk_count", 10), 1)
        q        = state.get("questions_asked", 0)
        fc       = state.get("flashcards_generated", 0)
        qz       = state.get("quizzes_taken", 0)
        sm       = state.get("summaries_generated", 0)
        # weighted score: each interaction adds value
        score    = q * 2 + fc * 3 + qz * 5 + sm * 4
        max_score = chunks * 4   # rough target
        pct = min(int((score / max_score) * 100), 99)  # never auto-complete to 100%
        state["progress_pct"] = max(state.get("progress_pct", 0), pct)

        _save()


def get_learning_list(limit: int = 10) -> list[dict]:
    """Return documents sorted by last_accessed desc — for 'Continue Learning'."""
    items = list(_progress.values())
    # Sort: accessed items first, then by created_at
    items.sort(
        key=lambda x: x.get("last_accessed") or x.get("created_at") or "",
        reverse=True,
    )
    return items[:limit]


def get_document_state(document_id: str) -> dict | None:
    return _progress.get(document_id)


def delete_document_progress(document_id: str) -> None:
    with _lock:
        _progress.pop(document_id, None)
        _save()


def time_since(iso_str: str | None) -> str:
    """Human-readable time since an ISO datetime string."""
    if not iso_str:
        return "never"
    try:
        dt  = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        now = datetime.now(timezone.utc)
        diff = now - dt
        secs = int(diff.total_seconds())
        if secs < 60:   return "just now"
        if secs < 3600: return f"{secs//60}m ago"
        if secs < 86400: return f"{secs//3600}h ago"
        return f"{secs//86400}d ago"
    except Exception:
        return "recently"
