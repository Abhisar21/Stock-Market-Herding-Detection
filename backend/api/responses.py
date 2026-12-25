"""Consistent JSON response and error formatting helpers."""

import math
from typing import Any

from flask import Response, jsonify


def round_safe(value: Any, digits: int = 6) -> float | None:
    """Round finite numbers cleanly; return None for NaN/Inf/None."""
    if value is None:
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(num):
        return None
    return round(num, digits)


def success_response(data: Any, meta: dict[str, Any] | None = None, status: int = 200) -> tuple[Response, int]:
    """Build a standardized JSON success envelope."""
    payload: dict[str, Any] = {
        "status": "ok",
        "data": data,
    }
    if meta is not None:
        payload["meta"] = meta
    return jsonify(payload), status


def error_response(message: str, code: str = "BAD_REQUEST", status: int = 400) -> tuple[Response, int]:
    """Build a standardized JSON error envelope."""
    return (
        jsonify(
            {
                "status": "error",
                "error": {
                    "code": code,
                    "message": message,
                },
            }
        ),
        status,
    )
