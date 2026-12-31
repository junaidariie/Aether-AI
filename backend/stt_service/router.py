import logging
import os
import tempfile
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from groq import Groq

router = APIRouter(prefix="/stt", tags=["STT"])
logger = logging.getLogger(__name__)
MAX_AUDIO_BYTES = 100 * 1024 * 1024
SUPPORTED_EXTENSIONS = {".flac", ".mp3", ".mp4", ".mpeg", ".mpga", ".m4a", ".ogg", ".wav", ".webm"}


def transcribe_audio(
    file_path: str,
    language_detection: bool = False,
    language: str = "auto",
) -> dict:
    """Transcribe one temporary audio file through Groq Whisper."""
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=503, detail="GROQ_API_KEY is not configured.")
    model = os.getenv("GROQ_STT_MODEL", "whisper-large-v3-turbo")
    try:
        with open(file_path, "rb") as audio_file:
            request = {
                "file": audio_file,
                "model": model,
                "temperature": 0,
                "response_format": "verbose_json",
            }
            if language != "auto":
                request["language"] = language
            response = Groq().audio.transcriptions.create(
                **request,
            )
        result = {"text": str(response.text).strip(), "segments": []}
        if language_detection:
            result["detected_language"] = getattr(response, "language", None)
        return result
    except Exception as exc:
        logger.exception("Groq transcription failed")
        raise HTTPException(status_code=502, detail=f"Audio transcription failed: {exc}") from exc


@router.get("/supported_languages")
async def stt_supported_languages():
    return {
        "Supported Languages": ["auto", "en", "ar", "hi", "bn", "gu", "ta", "te", "mr", "ur"],
        "automatic_detection": True,
    }


@router.post("")
async def stt(
    file_path: UploadFile = File(...),
    language_detection: bool = Query(False),
    language: str = Query("auto", min_length=2, max_length=8),
):
    suffix = Path(file_path.filename or "").suffix.lower()
    if suffix not in SUPPORTED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported audio format.")

    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as temporary_file:
            temporary_path = temporary_file.name
            total = 0
            while chunk := await file_path.read(1024 * 1024):
                total += len(chunk)
                if total > MAX_AUDIO_BYTES:
                    raise HTTPException(status_code=413, detail="Audio file is too large.")
                temporary_file.write(chunk)
        if language != "auto" and not language.isalpha():
            raise HTTPException(status_code=422, detail="Language must be an ISO language code or auto.")
        return transcribe_audio(temporary_path, language_detection, language)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid audio upload: {exc}") from exc
    finally:
        if temporary_path:
            Path(temporary_path).unlink(missing_ok=True)
        await file_path.close()
