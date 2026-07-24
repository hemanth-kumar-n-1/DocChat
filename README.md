# DocChat — Chat With Your Documents

A production-grade RAG (Retrieval-Augmented Generation) chatbot. Upload PDF, DOCX, or TXT files, ask questions in natural language, and get answers grounded strictly in your documents with source citations. Includes a built-in evaluation system that measures real retrieval and answer-quality metrics.

---

## Quick Start

### Prerequisites
- Python 3.10+
- Node.js 18+
- [Ollama](https://ollama.com) (for the default free local LLM)

### 1. Clone and set up the backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Mac/Linux:
source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Edit .env if you want to use OpenAI or Claude instead of Ollama
```

### 2. Pull the default LLM (Ollama)

```bash
ollama pull llama3.2
```

### 3. Start the backend

```bash
cd backend
uvicorn main:app --reload --port 8000
```

The API will be available at `http://localhost:8000`.
Interactive docs: `http://localhost:8000/docs`

### 4. Start the frontend

```bash
cd frontend
npm install   # if not already done
npm run dev
```

Open `http://localhost:5173` in your browser.

### 5. Upload the sample document and run evaluation

1. In the app, go to **Documents** and upload `backend/data/ai_overview.txt`
2. Go to **Evaluate** and click **Run Evaluation**
3. Watch real metrics computed live against the 15-question test set

---

## RAG Architecture

```
User Question
      │
      ▼
 Embedding Model (all-MiniLM-L6-v2)
      │
      ├──▶ ChromaDB ANN search ──────────────────────────┐
      │    (dense vector, cosine similarity)              │
      │                                                   ▼
      └──▶ BM25 keyword search ──────────────────▶ Merge + Normalise
           (rank_bm25, exact term matching)        (0.5 × dense + 0.5 × BM25)
                                                         │
                                                   Top ~15 candidates
                                                         │
                                                         ▼
                                               Cross-Encoder Reranker
                                         (ms-marco-MiniLM-L-6-v2)
                                         Input: (query, chunk) pairs
                                         Output: relevance logits
                                                         │
                                                   Top 5 chunks
                                                         │
                                                         ▼
                                           LLM (Ollama / OpenAI / Claude)
                                           Strict prompt: answer ONLY from
                                           the provided context
                                                         │
                                                Answer + Source Citations
```

### Why hybrid retrieval?

- **Vector-only** search misses exact keyword matches (product codes, acronyms, names).
- **BM25-only** search misses paraphrases and semantic similarity.
- **Hybrid** combines both signals, normalises scores to [0,1], and takes a weighted sum. This demonstrably improves recall over either method alone.

### Why cross-encoder reranking?

Bi-encoders (used for initial retrieval) encode query and document *independently* — fast but lossy. Cross-encoders process the query and candidate chunk *together*, capturing fine-grained token-level interaction. This yields much higher precision. Running it on only 15 candidates (not the full index) keeps latency acceptable (~200–400ms on CPU).

### Chunking strategy

`RecursiveCharacterTextSplitter` tries to split at paragraph → sentence → word boundaries in order, preserving semantic units. Chunk size ~500 tokens with 75-token overlap prevents evidence from being split across boundaries.

---

## Evaluation System

### How it works

For each question in the test set, the system:
1. Runs the **full pipeline** (hybrid retrieval → reranking → LLM generation)
2. Checks whether the correct source document appears in the top 5 retrieved chunks
3. Calls the LLM **again as a judge** to score faithfulness and relevancy

All metrics are computed by actually running the pipeline — there are no hardcoded or mock values anywhere in the codebase.

### Metrics

| Metric | Definition | Computation |
|--------|-----------|-------------|
| **Hit Rate@5** | Was the correct source document in the top 5 chunks? | `hits / total` |
| **Faithfulness** | Are all answer claims supported by retrieved context? | LLM judge, 1–5 |
| **Relevancy** | Does the answer address the question? | LLM judge, 1–5 |

### Interpreting Hit Rate@5
- `< 70%` — Retrieval is poor. Check chunking strategy, embedding model quality.
- `70–85%` — Acceptable. Try improving chunking overlap or embedding backend.
- `> 85%` — Good retrieval. Focus optimisation on generation quality.

### Interpreting Faithfulness and Relevancy
Both are scored 1–5 by the LLM acting as an impartial judge:
- **5** — Excellent, fully grounded / fully addresses the question
- **3** — Partial issues (one unsupported claim / partial answer)
- **1** — Poor (mostly fabricated / off-topic)

A correct "I don't know" answer (when the context genuinely doesn't contain the answer) scores 5 for Faithfulness and 4–5 for Relevancy.

---

## Swapping Backends

### Switch to OpenAI embeddings (higher quality)

```ini
# .env
EMBEDDING_BACKEND=openai
OPENAI_API_KEY=sk-...
```

> **Note**: Switching embedding backends changes the vector dimension (384 → 1536). You must delete `backend/chroma_db/` and re-upload all documents.

### Switch to OpenAI for generation

```ini
LLM_BACKEND=openai
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
```

### Switch to Claude for generation

```ini
LLM_BACKEND=claude
ANTHROPIC_API_KEY=sk-ant-...
CLAUDE_MODEL=claude-3-haiku-20240307
```

### Use a different Ollama model

```ini
OLLAMA_MODEL=mistral
# After: ollama pull mistral
```

---

## API Reference

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/documents/upload` | Upload and ingest a document |
| `GET`  | `/api/documents` | List all documents |
| `DELETE` | `/api/documents/{id}` | Delete a document |
| `POST` | `/api/chat` | Ask a question |
| `POST` | `/api/evaluate` | Run evaluation pipeline |
| `GET`  | `/health` | Health check |

Interactive API docs: `http://localhost:8000/docs`

---

## Project Structure

```
docChat_project/
├── backend/
│   ├── main.py                  # FastAPI app, startup, routers
│   ├── config.py                # All settings via env vars
│   ├── routers/                 # HTTP endpoints
│   │   ├── documents.py
│   │   ├── chat.py
│   │   └── evaluate.py
│   ├── services/                # Business logic
│   │   ├── ingestion.py         # Parse → chunk → embed → store
│   │   ├── retrieval.py         # Hybrid retrieval + reranking
│   │   ├── generation.py        # Prompt building + LLM call
│   │   ├── evaluation.py        # Metrics computation
│   │   ├── embeddings.py        # Embedding adapters
│   │   ├── llm.py               # LLM adapters
│   │   ├── vector_store.py      # ChromaDB wrapper
│   │   ├── bm25_index.py        # BM25 index manager
│   │   └── document_store.py    # Document registry
│   ├── models/schemas.py        # Pydantic models
│   ├── data/
│   │   ├── ai_overview.txt      # Sample document for evaluation
│   │   └── default_test_set.json # 15 bundled test questions
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── App.jsx
    │   ├── pages/               # UploadPage, ChatPage, EvalPage
    │   ├── components/          # Navbar, DropZone, ChatMessage, etc.
    │   └── api/client.js        # Axios API wrapper
    ├── package.json
    └── vite.config.js
```

---

## Performance Notes

| Operation | Typical latency |
|-----------|----------------|
| Document upload (10-page PDF) | 2–5s |
| Chat query (Ollama llama3.2, CPU) | 10–30s |
| Chat query (OpenAI gpt-4o-mini) | 2–6s |
| Full evaluation (15 questions, Ollama) | 5–15 min |
| Full evaluation (15 questions, OpenAI) | 1–3 min |

The cross-encoder reranker adds ~300ms per query on CPU. If a GPU is available, `sentence-transformers` uses it automatically, reducing this to ~30ms.

---

## Troubleshooting

**"Cannot connect to Ollama"**
Make sure Ollama is running: `ollama serve`

**"No documents have been uploaded"**
Upload at least one document on the Documents page before chatting.

**Evaluation returns low scores on first run**
The default test set is designed around `ai_overview.txt`. Upload that file first.

**ChromaDB errors after switching embedding backends**
Delete `backend/chroma_db/` and re-upload your documents.
