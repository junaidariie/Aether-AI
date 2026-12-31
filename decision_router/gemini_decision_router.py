"""One-call Gemini Decision 2 router with a safe Nova Lite fallback."""

import logging
import os
from typing import Any

from dotenv import load_dotenv

from agents_workflow.models import model_for_task

load_dotenv()
logger = logging.getLogger(__name__)
DECISION_MODEL = os.getenv("GOOGLE_DECISION_MODEL", "gemini-decision-2")

QUESTIONS = {
    "complexity": {
        "type": "choice",
        "instructions": (
            "Classify the user request into exactly one category. Choose complex "
            "for multi-step reasoning, advanced coding, research synthesis, "
            "complex document analysis, comparisons, or multi-agent workflows. "
            "Choose simple for greetings, general conversation, basic facts, "
            "simple calculations, straightforward searches, summarization, or "
            "straightforward knowledge-base questions."
        ),
        "criteria": {
            "simple": "Direct, low-complexity work that needs little planning.",
            "complex": "Substantial reasoning, planning, synthesis, or orchestration.",
        },
    }
}


def _value(value: Any, key: str, default: Any = None) -> Any:
    if isinstance(value, dict):
        return value.get(key, default)
    return getattr(value, key, default)


def _probabilities(answer: Any) -> dict[str, float]:
    raw = _value(answer, "probabilities", {}) or {}
    if isinstance(raw, dict):
        return {str(key): float(value) for key, value in raw.items()}
    return {}


def _fallback(reason: str) -> dict[str, Any]:
    logger.warning("Gemini Decision 2 routing failed; using simple fallback: %s", reason)
    return {
        "task": "simple", "model_type": "simple", "model": model_for_task("simple"),
        "confidence": None, "probabilities": {}, "fallback": True,
    }


def route(user_message: str, recent_context: str = "") -> dict[str, Any]:
    """Classify one request exactly once and return the selected model tier."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return _fallback("GEMINI_API_KEY is not configured")
    try:
        from google import genai

        client = genai.Client(api_key=api_key, http_options={"api_version": "v1beta"})
        context = f"Recent conversation:\n{recent_context}\n\n" if recent_context else ""
        result = client.decisions.create(
            model=DECISION_MODEL,
            input=f"{context}Current user request:\n{user_message}",
            questions=QUESTIONS,
        )
        answers = _value(result, "answers", {}) or {}
        answer = answers.get("complexity") if isinstance(answers, dict) else None
        choice = str(_value(answer, "choice", "")).strip().lower()
        if choice not in {"simple", "complex"}:
            return _fallback(f"invalid decision choice: {choice!r}")
        probabilities = _probabilities(answer)
        confidence = probabilities.get(choice)
        if confidence is None:
            confidence = _value(answer, "confidence")
            if confidence is not None:
                confidence = float(confidence)
        return {
            "task": choice, "model_type": choice, "model": model_for_task(choice),
            "confidence": confidence, "probabilities": probabilities, "fallback": False,
        }
    except Exception as exc:
        return _fallback(str(exc))
