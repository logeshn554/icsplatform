"""
NexaAssist — Voice Pipeline (STT/TTS)
Whisper-1 for Speech-to-Text, gpt-4o-mini-tts for Text-to-Speech.
"""
from __future__ import annotations

import io
import httpx
from typing import BinaryIO

from .config import get_settings

settings = get_settings()

async def transcribe_audio(audio_file: bytes, filename: str = "recording.wav") -> str:
    """Send audio bytes to whisper-1 via Navigate Labs API."""
    try:
        headers = {
            "Authorization": f"Bearer {settings.navigate_api_key}"
        }
        files = {
            "file": (filename, audio_file, "audio/wav")
        }
        data = {
            "model": settings.model_stt
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            res = await client.post(
                f"{settings.navigate_api_base}/audio/transcriptions",
                headers=headers,
                files=files,
                data=data
            )
            if res.status_code == 200:
                return res.json().get("text", "")
            else:
                print(f"[STT Error] Status {res.status_code}: {res.text}")
                return ""
    except Exception as e:
        print(f"[STT Exception] {e}")
        return ""

async def synthesize_speech(text: str, voice: str = "alloy") -> bytes:
    """Generate audio bytes from text using gpt-4o-mini-tts via Navigate Labs API."""
    try:
        headers = {
            "Authorization": f"Bearer {settings.navigate_api_key}",
            "Content-Type": "application/json"
        }
        payload = {
            "model": settings.model_tts,
            "input": text,
            "voice": voice,
            "response_format": "mp3"
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            res = await client.post(
                f"{settings.navigate_api_base}/audio/speech",
                headers=headers,
                json=payload
            )
            if res.status_code == 200:
                return res.content
            else:
                print(f"[TTS Error] Status {res.status_code}: {res.text}")
                # Return empty bytes or mock audio if API call fails
                return b""
    except Exception as e:
        print(f"[TTS Exception] {e}")
        return b""
