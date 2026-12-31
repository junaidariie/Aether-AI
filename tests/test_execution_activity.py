import unittest

from agents_workflow.activity import ExecutionActivity, tool_sources


class ActivityTests(unittest.TestCase):
    def test_activity_spans_and_terminal_event(self):
        execution = ExecutionActivity("assistant", lambda event, data: (event, data))
        started, payload = execution.start("search-1", "search", "Searching the web")
        self.assertEqual(started, "activity_started")
        self.assertEqual(payload["message_id"], "assistant")
        execution.start("rag-1", "retrieve", "Retrieving knowledge")
        event, completed = execution.complete("rag-1")
        self.assertEqual(event, "activity_completed")
        self.assertGreaterEqual(completed["duration_ms"], 0)
        self.assertIn("search-1", execution.active)
        event, finished = execution.finish("failed")
        self.assertEqual(event, "execution_failed")
        self.assertTrue(finished["research"])

    def test_sources_are_discovered_only_from_search_results(self):
        result = "URL: https://example.org/page\nURL: https://example.org/page\nURL: http://name:secret@example.org"
        self.assertEqual(tool_sources("web_search_free", result), [
            {"kind": "web", "url": "https://example.org/page", "domain": "example.org"},
        ])
        self.assertEqual(tool_sources("calculator", result), [])
