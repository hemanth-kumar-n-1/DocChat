"""
Evaluation endpoint:
  POST /api/evaluate
"""
from __future__ import annotations
import json
import logging
from pathlib import Path

from fastapi import APIRouter, HTTPException, status

from models.schemas import EvalRequest, EvalResponse, TestCase
from services.evaluation import run_evaluation
from services.bm25_index import get_bm25_manager

router = APIRouter(prefix="/api/evaluate", tags=["evaluate"])
logger = logging.getLogger(__name__)

_DEFAULT_TEST_SET_PATH = Path(__file__).parent.parent / "data" / "default_test_set.json"


def _load_default_test_set() -> list[TestCase]:
    """Load the bundled default test set from data/default_test_set.json."""
    if not _DEFAULT_TEST_SET_PATH.exists():
        raise FileNotFoundError(
            f"Default test set not found at {_DEFAULT_TEST_SET_PATH}. "
            "Please upload the sample document (ai_overview.pdf) and ensure "
            "data/default_test_set.json is present."
        )
    with open(_DEFAULT_TEST_SET_PATH, "r", encoding="utf-8") as f:
        raw = json.load(f)
    return [TestCase(**item) for item in raw]


@router.post("", response_model=EvalResponse)
async def evaluate(request: EvalRequest):
    """
    Run the evaluation pipeline against a test set.

    - If test_set is omitted, uses the bundled default 15-question set
      (requires the sample document ai_overview.pdf to be uploaded first).
    - All metrics are computed by actually running the RAG pipeline —
      no mock or hardcoded values.

    Returns aggregate metrics + per-question breakdown.
    """
    # Ensure documents are indexed
    bm25 = get_bm25_manager()
    if bm25.chunk_count == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "No documents are indexed. Please upload at least one document "
                "before running evaluation."
            ),
        )

    # Resolve test set
    if request.test_set:
        test_cases = request.test_set
        logger.info(f"Running evaluation with {len(test_cases)} user-supplied questions")
    else:
        try:
            test_cases = _load_default_test_set()
            logger.info(f"Running evaluation with {len(test_cases)} default questions")
        except FileNotFoundError as e:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=str(e),
            )

    if not test_cases:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Test set is empty.",
        )

    # Run evaluation pipeline
    try:
        result = run_evaluation(test_cases)
    except RuntimeError as e:
        err = str(e)
        if "cannot connect" in err.lower() or "unavailable" in err.lower():
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=err)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Evaluation failed: {err}",
        )
    except Exception as e:
        logger.exception("Unexpected evaluation error")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Evaluation failed unexpectedly: {e}",
        )

    return result
