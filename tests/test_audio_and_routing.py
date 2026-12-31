import io
import os
import unittest
import wave
from unittest.mock import patch

from backend.tts_service.router import combine_wav_chunks, split_text
from decision_router.gemini_decision_router import route


def wav_bytes(frames: bytes = b"\x00\x00" * 20) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(16_000)
        audio.writeframes(frames)
    return output.getvalue()


class AudioAndRoutingTests(unittest.TestCase):
    def test_long_text_is_split_within_orpheus_limit(self):
        chunks = split_text("word " * 100, limit=200)
        self.assertTrue(chunks)
        self.assertTrue(all(len(chunk) <= 200 for chunk in chunks))

    def test_wav_chunks_are_combined_into_one_valid_wav(self):
        combined = combine_wav_chunks([wav_bytes(), wav_bytes()])
        with wave.open(io.BytesIO(combined), "rb") as audio:
            self.assertEqual(audio.getnframes(), 40)
            self.assertEqual(audio.getframerate(), 16_000)

    def test_missing_decision_key_uses_nova_lite_without_confidence(self):
        with patch.dict(os.environ, {}, clear=True):
            result = route("hello")
        self.assertEqual(result["task"], "simple")
        self.assertTrue(result["fallback"])
        self.assertIsNone(result["confidence"])


if __name__ == "__main__":
    unittest.main()
