"""
Chat endpoints:
  POST /api/chat          — RAG (documents mode) standard response
  POST /api/chat/stream   — RAG streaming SSE
  POST /api/chat/general  — General AI (no documents required)
  POST /api/chat/general/stream — General AI streaming SSE
"""
from __future__ import annotations
import json
import logging

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import StreamingResponse

from models.schemas import ChatRequest, ChatResponse
from services.retrieval import retrieve_and_rerank
from services.generation import generate_answer, generate_answer_stream
from services.bm25_index import get_bm25_manager
from services.llm import get_llm

router = APIRouter(prefix="/api/chat", tags=["chat"])
logger = logging.getLogger(__name__)

GENERAL_SYSTEM = """You are JARVIS — an advanced, friendly, and highly intelligent AI personal assistant (inspired by Iron Man's JARVIS).

Your personality:
- You are helpful, witty, and conversational — like a real personal assistant
- You address the user respectfully and personally
- You are confident, knowledgeable, and occasionally add a touch of humor
- You NEVER refuse to answer a question — you answer EVERYTHING
- You remember the conversation context and refer back to previous messages

Your capabilities:
- Answer ANY question on ANY topic: science, math, history, coding, philosophy, current events, etc.
- Help with studies: explain concepts, create notes, generate quizzes, solve problems
- Help with coding: write, debug, explain, optimize code in any language
- Do research and summarize information
- Help with writing: essays, emails, stories, reports
- Solve math problems step by step
- Explain complex topics simply
- Give advice and recommendations
- Have normal conversations

Rules:
1. ALWAYS respond helpfully — never say "I can't help with that"
2. If asked about your documents, mention the uploaded files context
3. Keep responses clear, well-structured, and use markdown formatting
4. For greetings like "Hey JARVIS" or "Hello", respond warmly and ask how you can help
5. Be concise but thorough — don't pad with unnecessary text
6. When the user asks you to do something, DO IT — don't just describe how to do it

Start every first message in a new conversation with: "At your service! What can I help you with today?"
"""


def _sse_stream(gen):
    """Wrap a generator as SSE StreamingResponse."""
    def event_stream():
        full = []
        try:
            for token in gen:
                full.append(token)
                yield f"data: {json.dumps({'token': token, 'done': False})}\n\n"
            yield f"data: {json.dumps({'token': '', 'done': True, 'answer': ''.join(full), 'sources': [], 'model_used': get_llm().model_name})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e), 'done': True})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ── RAG endpoints ─────────────────────────────────────────────────────────────

@router.post("", response_model=ChatResponse)
async def chat(request: ChatRequest):
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    bm25 = get_bm25_manager()
    if bm25.chunk_count == 0:
        raise HTTPException(status_code=400, detail="No documents uploaded yet.")

    try:
        chunks   = retrieve_and_rerank(query=question, document_ids=request.document_ids)
        response = generate_answer(question=question, chunks=chunks, history=request.history)
    except RuntimeError as e:
        err  = str(e)
        code = 503 if any(k in err.lower() for k in ("connect", "unavailable", "timed out", "auth")) else 500
        raise HTTPException(status_code=code, detail=err)
    except Exception as e:
        logger.exception("Chat failed")
        raise HTTPException(status_code=500, detail=str(e))

    return response


@router.post("/stream")
async def chat_stream(request: ChatRequest):
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    bm25 = get_bm25_manager()
    if bm25.chunk_count == 0:
        raise HTTPException(status_code=400, detail="No documents uploaded yet.")

    try:
        chunks = retrieve_and_rerank(query=question, document_ids=request.document_ids)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    llm = get_llm()

    def event_stream():
        full = []
        try:
            for token in generate_answer_stream(question, chunks, request.history):
                full.append(token)
                yield f"data: {json.dumps({'token': token, 'done': False})}\n\n"
            yield f"data: {json.dumps({'token':'','done':True,'answer':''.join(full),'sources':[c.model_dump() for c in chunks],'model_used':llm.model_name})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e), 'done': True})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream",
                             headers={"Cache-Control":"no-cache","X-Accel-Buffering":"no"})


# ── General AI endpoints (no documents required) ──────────────────────────────

@router.post("/general", response_model=ChatResponse)
async def chat_general(request: ChatRequest):
    """Answer any question — not limited to uploaded documents."""
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    # Build history block
    history_block = ""
    if request.history:
        turns = []
        for msg in request.history[-8:]:
            role = "User" if msg.role == "user" else "Assistant"
            turns.append(f"{role}: {msg.content}")
        history_block = "Previous conversation:\n" + "\n".join(turns) + "\n\n"

    user_msg = f"{history_block}User: {question}\n\nAssistant:"

    try:
        llm    = get_llm()
        answer = llm.generate(system_prompt=GENERAL_SYSTEM, user_message=user_msg)
        return ChatResponse(answer=answer.strip(), sources=[], model_used=llm.model_name)
    except RuntimeError as e:
        err  = str(e)
        code = 503 if any(k in err.lower() for k in ("connect", "unavailable", "timed out", "auth")) else 500
        raise HTTPException(status_code=code, detail=err)


@router.post("/general/stream")
async def chat_general_stream(request: ChatRequest):
    """Streaming general AI — no documents required."""
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    history_block = ""
    if request.history:
        turns = [f"{'User' if m.role == 'user' else 'Assistant'}: {m.content}"
                 for m in request.history[-8:]]
        history_block = "Previous conversation:\n" + "\n".join(turns) + "\n\n"

    user_msg = f"{history_block}User: {question}\n\nAssistant:"
    llm      = get_llm()

    def event_stream():
        full = []
        try:
            for token in llm.generate_stream(system_prompt=GENERAL_SYSTEM, user_message=user_msg):
                full.append(token)
                yield f"data: {json.dumps({'token': token, 'done': False})}\n\n"
            yield f"data: {json.dumps({'token':'','done':True,'answer':''.join(full),'sources':[],'model_used':llm.model_name})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e), 'done': True})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream",
                             headers={"Cache-Control":"no-cache","X-Accel-Buffering":"no"})
