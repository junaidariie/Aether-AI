"""Screen user input only; credentials come from the server environment."""

import os

import requests


class GuardUnavailableError(Exception):
    """The input could not be verified safely."""


def is_input_flagged(message: str) -> bool:
    """Return Lakera's policy verdict, failing closed on any invalid response."""
    api_key = os.environ.get("LAKERA_GUARD_API_KEY", "").strip()
    project_id = os.environ.get("LAKERA_GUARD_PROJECT_ID", "").strip()
    if not api_key or not project_id:
        raise GuardUnavailableError("Lakera Guard is not configured.")

    try:
        response = requests.post(
            "https://api.lakera.ai/v2/guard",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "messages": [{"role": "user", "content": message}],
                "project_id": project_id,
                "breakdown": True,
            },
            timeout=10,
        )
        response.raise_for_status()
        result = response.json()
    except (requests.RequestException, ValueError) as exc:
        # Never expose provider responses, credentials, or submitted content.
        raise GuardUnavailableError("Lakera Guard could not verify the input.") from exc

    if not isinstance(result, dict) or type(result.get("flagged")) is not bool:
        raise GuardUnavailableError("Lakera Guard returned an invalid verdict.")
    return result["flagged"]
