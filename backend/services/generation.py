"""
Answer generation with:
  - Strict grounded prompt
  - Conversation history support (multi-turn)
  - Streaming support via generator
"""
from __future__ import annotations
import logging
from typing import Generator, Optional

from models.schemas import ChunkResult, ChatResponse, ConversationMessage
from services.llm import get_llm

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a helpful document assistant. Answer questions strictly \
based on the document excerpts provided.

Rules:
1. Answer ONLY using information explicitly stated in the provided context.
2. If the answer is not in the context, say: "I don't have enough information in the provided documents to answer this question."
3. Do not guess, infer beyond the text, or use outside knowledge.
4. Cite sources using [Source N] notation matching the context numbers.
5. Be concise but complete.
"""


def _build_context_block(chunks: list[ChunkResult]) -> str:
    parts = [
        f"[Source {i+1}: {c.filename}, Page {c.page_number}]\n{c.text}"
        for i, c in enumerate(chunks)
    ]
    return "\n\n---\n\n".join(parts)


def _build_user_message(
    question: str,
    context: str,
    history: Optional[list[ConversationMessage]] = None,
) -> str:
    history_block = ""
    if history:
        turns = []
        for msg in history[-6:]:   # last 3 exchanges (6 messages)
            role = "User" if msg.role == "user" else "Assistant"
            turns.append(f"{role}: {msg.content}")
        history_block = "Previous conversation:\n" + "\n".join(turns) + "\n\n---\n\n"

    return f"""{history_block}Context from documents:

{context}

---

Question: {question}

Answer based strictly on the context above:"""


def generate_answer(
    question: str,
    chunks: list[ChunkResult],
    history: Optional[list[ConversationMessage]] = None,
) -> ChatResponse:
    llm = get_llm()

    if not chunks:
        return ChatResponse(
            answer="I don't have enough information in the provided documents to answer this question.",
            sources=[],
            model_used=llm.model_name,
        )

    context = _build_context_block(chunks)
    user_message = _build_user_message(question, context, history)
    answer = llm.generate(system_prompt=SYSTEM_PROMPT, user_message=user_message)

    return ChatResponse(
        answer=answer.strip(),
        sources=chunks,
        model_used=llm.model_name,
    )


def generate_answer_stream(
    question: str,
    chunks: list[ChunkResult],
    history: Optional[list[ConversationMessage]] = None,
) -> Generator[str, None, None]:
    """
    Stream tokens from the LLM. Yields text chunks as they arrive.
    Falls back to non-streaming if the adapter doesn't support it.
    """
    llm = get_llm()

    if not chunks:
        yield "I don't have enough information in the provided documents to answer this question."
        return

    context = _build_context_block(chunks)
    user_message = _build_user_message(question, context, history)

    # Use streaming if available
    if hasattr(llm, "generate_stream"):
        yield from llm.generate_stream(system_prompt=SYSTEM_PROMPT, user_message=user_message)
    else:
        # Fall back: return full answer as single chunk
        answer = llm.generate(system_prompt=SYSTEM_PROMPT, user_message=user_message)
        yield answer.strip()
