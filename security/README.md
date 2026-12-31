# Lakera input guard

Chat input is checked before the decision model, supervisor, RAG queries, or
tools run. Only the submitted user message is screened. This does not add
screening to uploads, retrieved content, tools, or model output.

Configure these variables in the backend process environment or hosting
platform's secret settings, **not in a dotenv file or frontend configuration**:

- `LAKERA_GUARD_API_KEY`: Lakera's documented environment variable for the API key.
- `LAKERA_GUARD_PROJECT_ID`: this application's environment variable for Lakera's
  `project_id` request field. Set it to your configured Lakera project.

Restart the backend after configuring the environment. No new virtual environment
or dependency is required; the project already depends on `requests`.

In the Lakera dashboard, configure the project's relevant harmful-content policies
and use blocking mode. **Detect mode always returns `flagged: false`**, per the
official quickstart, and therefore does not block requests through this integration.

A flagged verdict ends the request and displays a harmful-content notice.
Timeouts, HTTP errors, missing configuration, and malformed verdicts also stop
execution but display a temporary safety-check-unavailable message instead.
Allowed requests proceed silently. Provider responses and submitted content are
not logged by the guard.

See [Lakera's official quickstart](https://docs.lakera.ai/docs/quickstart).
Any key shared in chat should be rotated before use.
