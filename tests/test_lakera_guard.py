import ast
import json
import os
from pathlib import Path
import unittest
from unittest.mock import AsyncMock, Mock, patch

import requests

from agents_workflow.activity import ExecutionActivity
from security.lakera_guard import GuardUnavailableError, is_input_flagged


class LakeraGuardTests(unittest.TestCase):
    def check_verdict(self, verdict):
        with patch.dict(os.environ, {
            "LAKERA_GUARD_API_KEY": "test-key",
            "LAKERA_GUARD_PROJECT_ID": "test-project",
        }), patch("security.lakera_guard.requests.post") as post:
            post.return_value.json.return_value = verdict
            result = is_input_flagged("test input")
            self.assertEqual(post.call_args.kwargs["json"], {
                "messages": [{"role": "user", "content": "test input"}],
                "project_id": "test-project", "breakdown": True,
            })
            self.assertEqual(post.call_args.kwargs["timeout"], 10)
            return result

    def test_allowed_and_blocked(self):
        self.assertFalse(self.check_verdict({"flagged": False}))
        self.assertTrue(self.check_verdict({"flagged": True}))

    def test_malformed_verdicts_fail_closed(self):
        for verdict in ({}, {"flagged": "false"}, {"flagged": None}, [], None):
            with self.subTest(verdict=verdict), self.assertRaises(GuardUnavailableError):
                self.check_verdict(verdict)

    def test_missing_configuration(self):
        with patch.dict(os.environ, {}, clear=True), self.assertRaises(GuardUnavailableError):
            is_input_flagged("test")

    def test_provider_failures_fail_closed(self):
        for error in (requests.Timeout(), requests.HTTPError(), ValueError()):
            with self.subTest(error=error), patch.dict(os.environ, {
                "LAKERA_GUARD_API_KEY": "test", "LAKERA_GUARD_PROJECT_ID": "test",
            }), patch("security.lakera_guard.requests.post", side_effect=error):
                with self.assertRaises(GuardUnavailableError):
                    is_input_flagged("test")


class ChatGuardOrderingTests(unittest.IsolatedAsyncioTestCase):
    async def test_guard_stops_execution_before_routing(self):
        # Load the real endpoint without importing model providers or opening DBs.
        tree = ast.parse((Path(__file__).resolve().parents[1] / "app.py").read_text(encoding="utf-8"))
        endpoint = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name == "chat_stream")
        endpoint.decorator_list = []
        endpoint.args.defaults = []
        module = ast.fix_missing_locations(ast.Module(body=[endpoint], type_ignores=[]))
        for verdict, error, expected in (
            (True, None, "input_blocked"),
            (False, GuardUnavailableError(), "guard_unavailable"),
            (False, None, None),
        ):
            guard = Mock(return_value=verdict, side_effect=error)
            decision = AsyncMock(side_effect=RuntimeError("stop after routing"))

            async def threadpool(fn, *args):
                return fn(*args)

            scope = {
                "ChatRequest": object, "User": object, "ExecutionActivity": ExecutionActivity,
                "GuardUnavailableError": GuardUnavailableError, "is_input_flagged": guard,
                "run_in_threadpool": threadpool, "_run_decision": decision,
                "sse_event": lambda event, data: json.dumps({"event": event, **data}),
                "StreamingResponse": lambda body, **kwargs: body,
            }
            exec(compile(module, "app.py", "exec"), scope)
            request = Mock(message="test input", message_id="test-id")
            stream = await scope["chat_stream"](request, Mock())
            events = [json.loads(event) async for event in stream]
            guard.assert_called_once_with("test input")
            if expected:
                decision.assert_not_called()
                self.assertEqual(len(events), 1)
                self.assertEqual(events[0]["code"], expected)
            else:
                decision.assert_awaited_once_with("test input")
                self.assertFalse(any("code" in event for event in events))


if __name__ == "__main__":
    unittest.main()
