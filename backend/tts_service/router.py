import base64
import io
import logging
import os
import re
import uuid
import wave

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from google import genai
from pydantic import BaseModel, Field

router = APIRouter(prefix="/tts", tags=["TTS"])
logger = logging.getLogger(__name__)

# Fixed per the selected Google Gemini TTS integration.
TTS_MODEL = "gemini-3.8-flash-lite-tts"
TTS_DEFAULT_VOICE = os.getenv("GEMINI_TTS_DEFAULT_VOICE", "Kore")
TTS_SAMPLE_RATE = 24_000
TTS_CHUNK_CHARS = int(os.getenv("GEMINI_TTS_CHUNK_CHARS", "2000"))

# Google Gemini TTS prebuilt voices. They support multilingual speech.
TTS_VOICES = {
    "Achernar", "Achird", "Algenib", "Algieba", "Alnilam", "Aoede",
    "Autonoe", "Callirrhoe", "Charon", "Despina", "Enceladus", "Erinome",
    "Fenrir", "Gacrux", "Iapetus", "Kore", "Laomedeia", "Leda", "Orus",
    "Puck", "Pulcherrima", "Rasalgethi", "Sadachbia", "Sadaltager",
    "Schedar", "Sulafat", "Umbriel", "Vindemiatrix", "Zephyr",
    "Zubenelgenubi",
}
subtitle_cache: dict[str, str] = {}


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=100_000)
    language: str = "en"
    voice: str = TTS_DEFAULT_VOICE


def split_text(text: str, limit: int = TTS_CHUNK_CHARS) -> list[str]:
    """Split long text at sentence or word boundaries."""
    chunks = []
    remaining = re.sub(r"\s+", " ", text).strip()
    while remaining:
        if len(remaining) <= limit:
            chunks.append(remaining)
            break
        boundary = max(
            remaining.rfind(". ", 0, limit + 1),
            remaining.rfind("? ", 0, limit + 1),
            remaining.rfind("! ", 0, limit + 1),
            remaining.rfind(" ", 0, limit + 1),
        )
        boundary = boundary if boundary > 0 else limit
        chunks.append(remaining[:boundary].strip())
        remaining = remaining[boundary:].strip()
    return chunks


def _response_audio_bytes(response) -> bytes:
    output_audio = getattr(response, "output_audio", None)
    if output_audio is None and isinstance(response, dict):
        output_audio = response.get("output_audio")
    data = getattr(output_audio, "data", None) if output_audio is not None else None
    if data is None and isinstance(output_audio, dict):
        data = output_audio.get("data")
    if not data:
        raise RuntimeError("Google TTS returned no audio data.")
    return base64.b64decode(data) if isinstance(data, str) else bytes(data)


def _ensure_wav(audio_bytes: bytes) -> bytes:
    """Convert raw 24 kHz mono PCM to WAV while preserving existing WAV data."""
    if audio_bytes[:4] == b"RIFF":
        return audio_bytes
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(TTS_SAMPLE_RATE)
        audio.writeframes(audio_bytes)
    return output.getvalue()


def _generate_chunk(client: genai.Client, text: str, voice: str) -> bytes:
    response = client.interactions.create(
        model=TTS_MODEL,
        input=text,
        response_format={"type": "audio"},
        generation_config={"speech_config": [{"voice": voice}]},
    )
    return _ensure_wav(_response_audio_bytes(response))


def combine_wav_chunks(chunks: list[bytes]) -> bytes:
    """Combine WAV payloads after validating compatible audio formats."""
    if not chunks:
        raise ValueError("No audio chunks were generated.")
    output = io.BytesIO()
    with wave.open(output, "wb") as writer:
        for index, payload in enumerate(chunks):
            with wave.open(io.BytesIO(payload), "rb") as reader:
                params = reader.getparams()
                if index == 0:
                    writer.setparams(params)
                elif params[:3] != writer.getparams()[:3]:
                    raise ValueError("Google TTS chunks have incompatible audio formats.")
                writer.writeframes(reader.readframes(reader.getnframes()))
    return output.getvalue()


@router.post("")
async def tts(tts_params: TTSRequest):
    language = tts_params.language.lower().strip()
    voice = tts_params.voice.strip()
    if language not in {"en", "ar"}:
        raise HTTPException(status_code=422, detail="Language must be 'en' or 'ar'.")
    if voice not in TTS_VOICES:
        raise HTTPException(status_code=422, detail=f"Voice '{voice}' is not supported by Google Gemini TTS.")
    if not os.getenv("GEMINI_API_KEY"):
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY is not configured.")
    try:
        client = genai.Client(
            api_key=os.environ["GEMINI_API_KEY"],
            http_options={"api_version": "v1beta"},
        )
        audio = combine_wav_chunks([
            _generate_chunk(client, chunk, voice)
            for chunk in split_text(tts_params.text)
        ])
        request_id = str(uuid.uuid4())
        subtitle_cache[request_id] = tts_params.text
        return Response(
            content=audio,
            media_type="audio/wav",
            headers={"X-Request-ID": request_id},
        )
    except Exception as exc:
        logger.exception("Google Gemini TTS synthesis failed")
        raise HTTPException(status_code=502, detail=f"Audio generation failed: {exc}") from exc


@router.get("/subtitles/{request_id}")
async def get_subtitles(request_id: str):
    subtitles = subtitle_cache.pop(request_id, None)
    if subtitles is None:
        raise HTTPException(status_code=404, detail="Subtitles not ready")
    return {"request_id": request_id, "subtitles": subtitles}


@router.get("/available_voices")
async def available_voices():
    return {
        "Available Voices": len(TTS_VOICES),
        "Voices": [
            {"Voice": voice, "Gender": "", "Language": "multi"}
            for voice in sorted(TTS_VOICES)
        ],
    }
