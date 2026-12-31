"""Centralized Bedrock Mantle chat-model configuration.

Mantle exposes an OpenAI-compatible API, so LangGraph agents use ChatOpenAI
instead of the traditional boto3 Bedrock Runtime integration.
"""

import os
import logging
from functools import lru_cache

from dotenv import load_dotenv
from langchain_core.language_models import BaseChatModel
from langchain_openai import ChatOpenAI

load_dotenv()

MANTLE_BASE_URL = os.getenv(
    "BEDROCK_BASE_URL",
    "https://bedrock-mantle.us-east-1.api.aws/v1",
)
SMALL_MODEL_ID = os.getenv(
    "BEDROCK_SMALL_MODEL_ID",
    "qwen.qwen3-next-80b-a3b-instruct",
)
LARGE_MODEL_ID = os.getenv(
    "BEDROCK_LARGE_MODEL_ID",
    "moonshotai.kimi-k2.5",
)
MAX_COMPLETION_TOKENS = int(os.getenv("BEDROCK_MAX_COMPLETION_TOKENS", "4096"))
MODEL_IDS = {"simple": SMALL_MODEL_ID, "complex": LARGE_MODEL_ID}
logger = logging.getLogger(__name__)


def _message_debug_info(message) -> dict:
    content = getattr(message, "content", "")
    return {
        "type": type(message).__name__,
        "tool_call_id": getattr(message, "tool_call_id", None),
        "tool_calls": [
            call.get("id")
            for call in (getattr(message, "tool_calls", None) or [])
            if isinstance(call, dict)
        ],
        "content_length": len(content) if isinstance(content, str) else None,
    }


class DebugChatOpenAI(ChatOpenAI):
    """ChatOpenAI wrapper that logs message flow without credentials."""

    def _log_input(self, messages) -> None:
        logger.info(
            "Mantle LLM input model=%s messages=%s",
            self.model_name,
            [_message_debug_info(message) for message in messages],
        )

    def _generate(self, messages, *args, **kwargs):
        self._log_input(messages)
        return super()._generate(messages, *args, **kwargs)

    def _stream(self, messages, *args, **kwargs):
        self._log_input(messages)
        yield from super()._stream(messages, *args, **kwargs)

    async def _agenerate(self, messages, *args, **kwargs):
        self._log_input(messages)
        return await super()._agenerate(messages, *args, **kwargs)

    async def _astream(self, messages, *args, **kwargs):
        self._log_input(messages)
        async for chunk in super()._astream(messages, *args, **kwargs):
            yield chunk


def _mantle_api_key() -> str:
    api_key = os.getenv("BEDROCK_API_KEY")
    if not api_key:
        raise RuntimeError("BEDROCK_API_KEY is required for Bedrock Mantle inference.")
    return api_key


def model_for_task(task: str) -> str:
    """Return the Mantle model ID assigned to a request complexity."""
    try:
        return MODEL_IDS[task]
    except KeyError as exc:
        raise ValueError(f"Unsupported task complexity: {task!r}") from exc


def _model_options(model_id: str, temperature: float) -> dict:
    options = {
        "model": model_id,
        "api_key": _mantle_api_key(),
        "base_url": MANTLE_BASE_URL,
        "temperature": temperature,
        "max_completion_tokens": MAX_COMPLETION_TOKENS,
        "max_retries": 0,
        "timeout": float(os.getenv("BEDROCK_TIMEOUT_SECONDS", "90")),
    }
    # reasoning_effort is supported by the tested GPT-OSS Mantle models.
    if model_id.startswith("openai.gpt-oss-"):
        options["reasoning_effort"] = os.getenv("BEDROCK_REASONING_EFFORT", "low")
    return options


@lru_cache(maxsize=2)
def get_llm(model_type: str) -> BaseChatModel:
    """Create one cached Mantle chat model for the selected request tier."""
    if model_type not in MODEL_IDS:
        raise ValueError(f"Unsupported model type: {model_type!r}")
    return DebugChatOpenAI(**_model_options(MODEL_IDS[model_type], temperature=0))


def create_chat_model(model_type: str, temperature: float = 0.0) -> BaseChatModel:
    """Return the selected cached model or a configured non-default variant."""
    if temperature == 0:
        return get_llm(model_type)
    if model_type not in MODEL_IDS:
        raise ValueError(f"Unsupported model type: {model_type!r}")
    return DebugChatOpenAI(**_model_options(MODEL_IDS[model_type], temperature=temperature))
