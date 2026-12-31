import os
import unittest
from unittest.mock import patch

from agents_workflow import models


class ModelTests(unittest.TestCase):
    def test_each_tier_selects_its_configured_model(self):
        self.assertEqual(models.model_for_task("simple"), models.SMALL_MODEL_ID)
        self.assertEqual(models.model_for_task("complex"), models.LARGE_MODEL_ID)

    def test_unknown_tier_is_rejected(self):
        with self.assertRaises(ValueError):
            models.model_for_task("unknown")

    def test_model_requires_credentials_before_provider_call(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesRegex(RuntimeError, "BEDROCK_API_KEY"):
                models._model_options(models.SMALL_MODEL_ID, 0)
