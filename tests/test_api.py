import unittest
from fastapi.testclient import TestClient

from app import app


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # No lifespan: health and request validation require no provider or database.
        cls.client = TestClient(app)

    def test_health(self):
        self.assertEqual(self.client.get("/health").json(), {"status": "ok"})

    def test_root(self):
        self.assertEqual(self.client.get("/").status_code, 200)

    def test_empty_chat_message_is_rejected(self):
        self.assertEqual(self.client.post("/api/chat/stream", json={"message": ""}).status_code, 422)
