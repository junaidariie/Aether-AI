import os
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from decision_router.gemini_decision_router import route
from agents_workflow.models import model_for_task


class DecisionRouterTests(unittest.TestCase):
    def test_provider_choice_selects_complex_model(self):
        client = Mock()
        client.decisions.create.return_value = SimpleNamespace(answers={
            "complexity": {"choice": "complex", "probabilities": {"complex": 0.9}}
        })
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}), patch(
            "google.genai.Client", return_value=client
        ):
            result = route("Analyze these documents")
        self.assertEqual(result["model"], model_for_task("complex"))
        self.assertEqual(result["confidence"], 0.9)
        self.assertFalse(result["fallback"])
        client.decisions.create.assert_called_once()

    def test_invalid_choice_falls_back_without_confidence(self):
        client = Mock()
        client.decisions.create.return_value = {"answers": {"complexity": {"choice": "other"}}}
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}), patch(
            "google.genai.Client", return_value=client
        ):
            result = route("hello")
        self.assertEqual(result["task"], "simple")
        self.assertTrue(result["fallback"])
        self.assertIsNone(result["confidence"])
