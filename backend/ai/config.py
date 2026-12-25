"""Configuration for the AI Market Research Assistant (Google Gemini)."""

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class AIConfig:
    """Runtime configuration read from backend environment variables."""

    provider: str
    model: str
    api_key: str | None
    max_tool_calls: int
    max_message_chars: int
    max_history_messages: int
    request_timeout_seconds: float
    rate_limit_max_requests: int
    rate_limit_window_seconds: int

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key and self.api_key.strip())


def load_ai_config() -> AIConfig:
    """Load AI configuration dynamically from backend environment variables."""
    return AIConfig(
        provider=os.environ.get("LLM_PROVIDER", "gemini").strip().lower(),
        model=os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip(),
        api_key=os.environ.get("GEMINI_API_KEY"),
        max_tool_calls=int(os.environ.get("AI_MAX_TOOL_CALLS", "5")),
        max_message_chars=int(os.environ.get("AI_MAX_MESSAGE_CHARS", "1500")),
        max_history_messages=int(os.environ.get("AI_MAX_HISTORY_MESSAGES", "10")),
        request_timeout_seconds=float(os.environ.get("AI_REQUEST_TIMEOUT_SECONDS", "30.0")),
        rate_limit_max_requests=int(os.environ.get("AI_RATE_LIMIT_MAX_REQUESTS", "20")),
        rate_limit_window_seconds=int(os.environ.get("AI_RATE_LIMIT_WINDOW_SECONDS", "60")),
    )
