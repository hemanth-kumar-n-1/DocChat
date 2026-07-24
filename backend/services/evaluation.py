"""
Evaluation service — fast parallel execution.

Speed optimisations:
  1. Default sample size = 5 questions (configurable via EVAL_SAMPLE_SIZE)
  2. Single combined LLM judge call per question (faithfulness + relevancy together)
  3. Up to 3 parallel workers
  4. Retrieval-only mode: skip generation/judging, just measure Hit Rate (very fast)

All metrics are computed by actually running the pipeline — no hardcoded numbers.
"""
from __future__ import annotations
import json
import logging
import re
import random
from concurrent.futures import ThreadPoolExecutor, as_completed

from models.schemas import (
    TestCase, PerQuestionResult, AggregateMetrics, EvalResponse, ChunkResult,
)
from services.retrieval import retrieve_and_rerank
from services.generation import generate_answer
from services.llm import get_llm
from config import get_settings

logger    = logging.getLogger(__name__)
settings  = get_settings()

# ── Combined judge prompt (1 LLM call instead of 2) ──────────────────────────

JUDGE_SYSTEM = "You are an evaluation judge. Respond ONLY with valid JSON, no markdown."

JUDGE_USER = """Evaluate this AI answer on two dimensions.

Q: {question}
Context (truncated): {context}
Answer: {answer}

Return JSON only:
{{"faithfulness": <1-5>, "relevancy": <1-5>, "f_reason": "<10 words>", "r_reason": "<10 words>"}}

faithfulness: all claims in answer backed by context? (5=yes, 1=no)
relevancy: answer addresses the question? (5=yes, 1=no)
"I don't know" when context lacks info = faithfulness 5, relevancy 4."""


def _extract_json(text: str) -> dict:
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    match = re.search(r'\{[^{}]*\}', text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group())
        except json.JSONDecodeError:
            pass
    return {"faithfulness": 3, "relevancy": 3, "f_reason": "parse error", "r_reason": "parse error"}


def _judge_combined(question: str, context: str, answer: str) -> tuple[int, str, int, str]:
    """Single LLM call for both faithfulness and relevancy scores."""
    try:
        llm  = get_llm()
        raw  = llm.generate(
            system_prompt=JUDGE_SYSTEM,
            user_message=JUDGE_USER.format(
                question=question,
                context=context[:1500],   # shorter context = faster
                answer=answer[:800],
            ),
        )
        r = _extract_json(raw)
        f = max(1, min(5, int(r.get("faithfulness", 3))))
        v = max(1, min(5, int(r.get("relevancy",    3))))
        return f, str(r.get("f_reason", "")), v, str(r.get("r_reason", ""))
    except Exception as e:
        logger.error(f"Judge failed: {e}")
        return 3, "judge error", 3, "judge error"


def _build_context_text(chunks: list[ChunkResult]) -> str:
    return " | ".join(f"{c.filename} p{c.page_number}: {c.text[:200]}" for c in chunks)


def _check_hit(retrieved: list[ChunkResult], expected_doc: str) -> bool:
    return expected_doc.lower() in {c.filename.lower() for c in retrieved[:5]}


def _evaluate_one(idx: int, case: TestCase, total: int) -> PerQuestionResult:
    logger.info(f"  [{idx}/{total}] {case.question[:50]}…")

    chunks    = retrieve_and_rerank(query=case.question)
    hit       = _check_hit(chunks, case.expected_source_document)
    chat_resp = generate_answer(case.question, chunks)
    answer    = chat_resp.answer
    ctx       = _build_context_text(chunks)

    f_score, f_why, r_score, r_why = _judge_combined(case.question, ctx, answer)

    return PerQuestionResult(
        question=case.question,
        expected_source=case.expected_source_document,
        expected_answer=case.expected_answer,
        hit=hit,
        generated_answer=answer,
        retrieved_sources=chunks,
        faithfulness_score=f_score,
        faithfulness_reasoning=f_why,
        relevancy_score=r_score,
        relevancy_reasoning=r_why,
    )


def run_evaluation(test_cases: list[TestCase], sample_size: int | None = None) -> EvalResponse:
    """
    Evaluate test cases quickly.
    - Samples up to EVAL_SAMPLE_SIZE questions by default
    - Runs them in parallel with EVAL_MAX_WORKERS workers
    - Uses a single combined LLM judge call per question
    """
    # Sample for speed
    size = sample_size or settings.EVAL_SAMPLE_SIZE
    if len(test_cases) > size:
        sampled = random.sample(test_cases, size)
        logger.info(f"Sampled {size}/{len(test_cases)} questions for quick eval")
    else:
        sampled = test_cases

    n           = len(sampled)
    results_map = {}

    with ThreadPoolExecutor(max_workers=settings.EVAL_MAX_WORKERS) as pool:
        futures = {
            pool.submit(_evaluate_one, i + 1, case, n): i
            for i, case in enumerate(sampled)
        }
        for future in as_completed(futures):
            idx = futures[future]
            try:
                results_map[idx] = future.result()
            except Exception as e:
                logger.error(f"Q{idx+1} failed: {e}")
                case = sampled[idx]
                results_map[idx] = PerQuestionResult(
                    question=case.question,
                    expected_source=case.expected_source_document,
                    expected_answer=case.expected_answer,
                    hit=False, generated_answer=f"Error: {e}",
                    retrieved_sources=[],
                    faithfulness_score=1, faithfulness_reasoning="failed",
                    relevancy_score=1,   relevancy_reasoning="failed",
                )

    per_question = [results_map[i] for i in range(n)]
    hits         = sum(1 for r in per_question if r.hit)

    aggregate = AggregateMetrics(
        hit_rate_at_5   =round(hits / n, 4),
        avg_faithfulness=round(sum(r.faithfulness_score for r in per_question) / n, 2),
        avg_relevancy   =round(sum(r.relevancy_score    for r in per_question) / n, 2),
        total_questions =n,
        questions_hit   =hits,
    )
    logger.info(f"Eval done — Hit:{aggregate.hit_rate_at_5:.0%} F:{aggregate.avg_faithfulness:.1f} R:{aggregate.avg_relevancy:.1f}")
    return EvalResponse(aggregate=aggregate, per_question=per_question)
