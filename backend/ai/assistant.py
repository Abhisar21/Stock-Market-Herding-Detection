"""Google Gemini (`google-genai`) orchestration, history sanitization, and rate limiting."""

import threading
import time
from collections import defaultdict, deque
from typing import Any

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from backend.api.data_store import DataStore

from .config import AIConfig, load_ai_config
from .prompts import FEW_SHOT_EXAMPLES, SYSTEM_PROMPT
from .tools import REGISTERED_TOOLS, execute_registered_tool

ACADEMIC_DISCLAIMER = (
    "This AI Market Research Assistant summarizes historical S&P 500 dispersion, "
    "econometric herding tests, and unsupervised model outputs for research purposes only. "
    "It does not provide financial or investment advice."
)


class RateLimitExceeded(Exception):
    """Raised when a client IP exceeds the configured request rate limit."""


class SlidingWindowRateLimiter:
    """Thread-safe per-IP sliding-window rate limiter."""

    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check_and_record(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise RateLimitExceeded(
                    f"Rate limit exceeded ({self.max_requests} requests per {self.window_seconds}s)."
                )
            q.append(now)


def sanitize_history(
    raw_history: Any,
    max_messages: int,
    max_chars_per_message: int,
) -> list[dict[str, str]]:
    """Validate and bound client-supplied conversation history.

    Only 'user' and 'assistant' string messages are accepted; system/developer/tool
    roles are rejected to prevent instruction override or fake tool-call injection.
    """
    if raw_history is None:
        return []
    if not isinstance(raw_history, list):
        raise ValueError("'history' must be a list of message objects.")

    cleaned: list[dict[str, str]] = []
    for item in raw_history[-max_messages:]:
        if not isinstance(item, dict):
            raise ValueError("Each history entry must be an object with 'role' and 'content'.")
        role = item.get("role")
        content = item.get("content")
        if role not in {"user", "assistant"}:
            raise ValueError("History message 'role' must be 'user' or 'assistant'.")
        if not isinstance(content, str) or not content.strip():
            raise ValueError("History message 'content' must be a non-empty string.")
        cleaned.append(
            {
                "role": role,
                "content": content.strip()[:max_chars_per_message],
            }
        )
    return cleaned


def validate_user_message(message: Any, max_chars: int) -> str:
    """Validate the incoming user prompt."""
    if not isinstance(message, str) or not message.strip():
        raise ValueError("'message' must be a non-empty string.")
    cleaned = message.strip()
    if len(cleaned) > max_chars:
        raise ValueError(
            f"'message' exceeds maximum length of {max_chars} characters (got {len(cleaned)})."
        )
    return cleaned


def build_gemini_tool() -> types.Tool:
    """Convert REGISTERED_TOOLS schemas into Gemini FunctionDeclaration objects."""
    declarations: list[types.FunctionDeclaration] = []
    for name, (_handler, schema) in REGISTERED_TOOLS.items():
        raw_params = schema.get("parameters", {})
        raw_props = raw_params.get("properties", {})

        gem_props: dict[str, types.Schema] = {}
        for prop_name, prop_def in raw_props.items():
            raw_type = prop_def.get("type", "string")
            is_nullable = False
            if isinstance(raw_type, list):
                is_nullable = "null" in raw_type
                non_null = [t for t in raw_type if t != "null"]
                base_type = non_null[0] if non_null else "string"
            else:
                base_type = str(raw_type)

            schema_type = types.Type.NUMBER if base_type == "number" else types.Type.STRING
            raw_enum = prop_def.get("enum")
            clean_enum = [str(v) for v in raw_enum if v is not None] if raw_enum else None

            gem_props[prop_name] = types.Schema(
                type=schema_type,
                description=prop_def.get("description", ""),
                nullable=is_nullable,
                enum=clean_enum,
            )

        params_schema = types.Schema(
            type=types.Type.OBJECT,
            properties=gem_props,
            required=[],
        )
        declarations.append(
            types.FunctionDeclaration(
                name=name,
                description=schema.get("description", ""),
                parameters=params_schema,
            )
        )
    return types.Tool(function_declarations=declarations)


def to_gemini_contents(
    safe_history: list[dict[str, str]],
    user_message: str,
) -> list[types.Content]:
    """Convert few-shot examples, validated history, and user prompt into Gemini Contents."""
    contents: list[types.Content] = []
    for msg in [*FEW_SHOT_EXAMPLES, *safe_history, {"role": "user", "content": user_message}]:
        gemini_role = "user" if msg["role"] == "user" else "model"
        contents.append(
            types.Content(
                role=gemini_role,
                parts=[types.Part.from_text(text=msg["content"])],
            )
        )
    return contents


def _extract_model_content(response: Any) -> types.Content:
    """Extract model Content from response or reconstruct from function_calls."""
    candidates = getattr(response, "candidates", None) or []
    if candidates and getattr(candidates[0], "content", None) is not None:
        return candidates[0].content

    fcs = getattr(response, "function_calls", None) or []
    parts = [
        types.Part.from_function_call(name=fc.name, args=dict(fc.args or {}))
        for fc in fcs
    ]
    return types.Content(role="model", parts=parts)


def run_assistant_chat(
    store: DataStore,
    message: Any,
    history: Any = None,
    config: AIConfig | None = None,
    client: Any | None = None,
) -> dict[str, Any]:
    """Run one user turn with Google Gemini (`google-genai`) manual function calling."""
    cfg = config or load_ai_config()
    if client is None:
        if cfg.provider != "gemini":
            raise RuntimeError(f"Unsupported LLM provider '{cfg.provider}'.")
        if not cfg.is_configured:
            raise PermissionError("Gemini API key is not configured on the backend.")
        client = genai.Client(
            api_key=cfg.api_key,
            http_options=types.HttpOptions(timeout=int(cfg.request_timeout_seconds * 1000)),
        )

    user_msg = validate_user_message(message, cfg.max_message_chars)
    safe_history = sanitize_history(
        history,
        max_messages=cfg.max_history_messages,
        max_chars_per_message=cfg.max_message_chars,
    )

    contents = to_gemini_contents(safe_history, user_msg)
    gemini_tool = build_gemini_tool()

    tools_used: list[dict[str, Any]] = []
    citations: set[str] = set()
    tool_calls_count = 0
    max_rounds = cfg.max_tool_calls + 2
    rounds = 0
    limit_reached = False

    def _make_config(allow_tools: bool) -> types.GenerateContentConfig:
        tool_cfg = (
            types.ToolConfig(
                function_calling_config=types.FunctionCallingConfig(
                    mode="AUTO" if allow_tools else "NONE"
                )
            )
        )
        return types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            tools=[gemini_tool],
            tool_config=tool_cfg,
            automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        )

    try:
        response = client.models.generate_content(
            model=cfg.model,
            contents=contents,
            config=_make_config(allow_tools=True),
        )

        while rounds < max_rounds:
            rounds += 1
            raw_fcs = getattr(response, "function_calls", None)
            if not isinstance(raw_fcs, list) or not raw_fcs:
                break

            if limit_reached:
                break

            contents.append(_extract_model_content(response))
            tool_response_parts: list[types.Part] = []

            for fc in raw_fcs:
                fc_name = getattr(fc, "name", "") or ""
                fc_args_raw = getattr(fc, "args", None)

                if tool_calls_count >= cfg.max_tool_calls:
                    limit_reached = True
                    tool_response_parts.append(
                        types.Part.from_function_response(
                            name=fc_name or "unknown_tool",
                            response={
                                "ok": False,
                                "error": f"Tool call limit ({cfg.max_tool_calls}) reached for this turn.",
                            },
                        )
                    )
                    continue

                tool_calls_count += 1
                if fc_args_raw is None:
                    parsed_args: Any = {}
                elif isinstance(fc_args_raw, dict):
                    parsed_args = dict(fc_args_raw)
                else:
                    parsed_args = fc_args_raw

                exec_res = execute_registered_tool(store, fc_name, parsed_args)

                tools_used.append(
                    {
                        "tool": fc_name,
                        "arguments": parsed_args if isinstance(parsed_args, dict) else {},
                        "ok": bool(exec_res.get("ok")),
                    }
                )
                if exec_res.get("ok") and isinstance(exec_res.get("result"), dict):
                    src = exec_res["result"].get("source")
                    if src:
                        citations.add(str(src))

                tool_response_parts.append(
                    types.Part.from_function_response(
                        name=fc_name or "unknown_tool",
                        response=exec_res,
                    )
                )

            contents.append(types.Content(role="user", parts=tool_response_parts))

            # Never retry quota errors; if limit_reached, disable further tool calls
            response = client.models.generate_content(
                model=cfg.model,
                contents=contents,
                config=_make_config(allow_tools=not limit_reached),
            )
            if limit_reached:
                final_fcs = getattr(response, "function_calls", None) or []
                if final_fcs:
                    break

    except (TimeoutError, httpx.TimeoutException) as exc:
        raise TimeoutError("Gemini API request timed out.") from exc
    except genai_errors.APIError as exc:
        code = getattr(exc, "code", None)
        msg_lower = str(exc).lower()
        if code == 429 or "resource_exhausted" in msg_lower or "quota" in msg_lower:
            raise RateLimitExceeded(
                "Gemini API rate limit or free-tier quota exceeded (HTTP 429). Please wait before retrying."
            ) from exc
        if code in (401, 403) or "api_key_invalid" in msg_lower or "permission" in msg_lower:
            raise PermissionError("Gemini API authentication failed. Check backend GEMINI_API_KEY.") from exc
        raise RuntimeError(f"Gemini API error (HTTP {code or 'unknown'}).") from exc

    reply_text = (getattr(response, "text", None) or "").strip()
    if limit_reached and not reply_text:
        reply_text = (
            f"The analysis could not be completed within the permitted tool-call limit "
            f"({cfg.max_tool_calls} calls). Please narrow your date range or ask a more specific question."
        )
    elif not reply_text:
        reply_text = "I was unable to generate a grounded response from the available tools."

    return {
        "reply": reply_text,
        "tools_used": tools_used,
        "citations": sorted(citations),
        "disclaimer": ACADEMIC_DISCLAIMER,
        "request_status": "tool_limit_reached" if limit_reached else "ok",
    }
