import os

from langchain_core.language_models import BaseChatModel
from langchain_groq import ChatGroq


TASK_MODELS = {
    "simple": "openai/gpt-oss-20b",
    "complex": "openai/gpt-oss-120b",
}

SUPPORTED_MODELS = frozenset(TASK_MODELS.values())


def model_for_task(task: str) -> str:
    """Return the fixed Groq model assigned to a request complexity."""
    try:
        model = TASK_MODELS[task]
    except KeyError as exc:
        raise ValueError(f"Unsupported task complexity: {task!r}") from exc
    return f"groq:{model}"


def _required_api_key(variable_name: str) -> str:
    api_key = os.getenv(variable_name)
    if not api_key:
        raise RuntimeError(
            f"{variable_name} is required for the selected model. "
            "Add it to the backend environment."
        )
    return api_key


def create_chat_model(model_id: str, temperature: float = 0.0) -> BaseChatModel:
    """Create a LangChain chat model from one of the supported Groq model IDs."""
    provider, separator, model = model_id.partition(":")
    if separator and provider != "groq":
        raise ValueError(f"Unsupported model provider: {provider!r}")
    if not separator:
        model = model_id
    if model not in SUPPORTED_MODELS:
        raise ValueError(f"Unknown Groq model ID: {model!r}")

    return ChatGroq(
        model=model,
        api_key=_required_api_key("GROQ_API_KEY"),
        temperature=temperature,
    )
