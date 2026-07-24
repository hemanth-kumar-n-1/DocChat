"""
LLM adapters — Ollama (default), OpenAI, Claude.
All adapters support generate() and generate_stream() for SSE streaming.
"""
from __future__ import annotations
import json
import logging
from abc import ABC, abstractmethod
from functools import lru_cache
from typing import Generator

import httpx

from config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class LLMAdapter(ABC):
    @abstractmethod
    def generate(self, system_prompt: str, user_message: str) -> str: ...

    def generate_stream(self, system_prompt: str, user_message: str) -> Generator[str, None, None]:
        """Default: return full answer as single token (streaming not supported)."""
        yield self.generate(system_prompt, user_message)

    @property
    @abstractmethod
    def model_name(self) -> str: ...


class OllamaAdapter(LLMAdapter):
    def __init__(self):
        self._base_url = settings.OLLAMA_BASE_URL.rstrip("/")
        self._model = settings.OLLAMA_MODEL
        logger.info(f"Ollama adapter ready (model={self._model})")

    def generate(self, system_prompt: str, user_message: str) -> str:
        url = f"{self._base_url}/api/chat"
        payload = {
            "model": self._model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user",   "content": user_message},
            ],
            "stream": False,
        }
        try:
            with httpx.Client(timeout=120.0) as client:
                resp = client.post(url, json=payload)
                resp.raise_for_status()
                return resp.json()["message"]["content"]
        except httpx.ConnectError:
            raise RuntimeError(
                f"Cannot connect to Ollama at {self._base_url}. "
                "Run: ollama serve"
            )
        except httpx.TimeoutException:
            raise RuntimeError("Ollama timed out (>120s). Try a smaller model.")
        except httpx.HTTPStatusError as e:
            raise RuntimeError(f"Ollama HTTP {e.response.status_code}: {e.response.text}")

    def generate_stream(self, system_prompt: str, user_message: str) -> Generator[str, None, None]:
        url = f"{self._base_url}/api/chat"
        payload = {
            "model": self._model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user",   "content": user_message},
            ],
            "stream": True,
        }
        try:
            with httpx.Client(timeout=120.0) as client:
                with client.stream("POST", url, json=payload) as resp:
                    resp.raise_for_status()
                    for line in resp.iter_lines():
                        if not line:
                            continue
                        try:
                            data = json.loads(line)
                            token = data.get("message", {}).get("content", "")
                            if token:
                                yield token
                            if data.get("done"):
                                break
                        except json.JSONDecodeError:
                            continue
        except httpx.ConnectError:
            raise RuntimeError(f"Cannot connect to Ollama at {self._base_url}.")

    @property
    def model_name(self) -> str:
        return f"ollama/{self._model}"


class OpenAIAdapter(LLMAdapter):
    def __init__(self):
        import openai
        if not settings.OPENAI_API_KEY:
            raise ValueError("OPENAI_API_KEY required for LLM_BACKEND=openai")
        self._client = openai.OpenAI(api_key=settings.OPENAI_API_KEY)
        self._model = settings.OPENAI_MODEL

    def generate(self, system_prompt: str, user_message: str) -> str:
        try:
            resp = self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user",   "content": user_message},
                ],
                temperature=0.1,
            )
            return resp.choices[0].message.content
        except Exception as e:
            err = str(e)
            if "authentication" in err.lower():
                raise RuntimeError("OpenAI auth failed. Check OPENAI_API_KEY.")
            raise RuntimeError(f"OpenAI error: {err}")

    def generate_stream(self, system_prompt: str, user_message: str) -> Generator[str, None, None]:
        try:
            stream = self._client.chat.completions.create(
                model=self._model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user",   "content": user_message},
                ],
                temperature=0.1,
                stream=True,
            )
            for chunk in stream:
                token = chunk.choices[0].delta.content or ""
                if token:
                    yield token
        except Exception as e:
            raise RuntimeError(f"OpenAI stream error: {e}")

    @property
    def model_name(self) -> str:
        return f"openai/{self._model}"


class ClaudeAdapter(LLMAdapter):
    def __init__(self):
        import anthropic
        if not settings.ANTHROPIC_API_KEY:
            raise ValueError("ANTHROPIC_API_KEY required for LLM_BACKEND=claude")
        self._client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)
        self._model = settings.CLAUDE_MODEL

    def generate(self, system_prompt: str, user_message: str) -> str:
        try:
            resp = self._client.messages.create(
                model=self._model,
                max_tokens=1024,
                system=system_prompt,
                messages=[{"role": "user", "content": user_message}],
            )
            return resp.content[0].text
        except Exception as e:
            raise RuntimeError(f"Claude error: {e}")

    def generate_stream(self, system_prompt: str, user_message: str) -> Generator[str, None, None]:
        try:
            with self._client.messages.stream(
                model=self._model,
                max_tokens=1024,
                system=system_prompt,
                messages=[{"role": "user", "content": user_message}],
            ) as stream:
                for token in stream.text_stream:
                    yield token
        except Exception as e:
            raise RuntimeError(f"Claude stream error: {e}")

    @property
    def model_name(self) -> str:
        return f"claude/{self._model}"


@lru_cache()
def get_llm() -> LLMAdapter:
    backend = settings.LLM_BACKEND.lower()
    adapters = {"ollama": OllamaAdapter, "openai": OpenAIAdapter, "claude": ClaudeAdapter}
    if backend not in adapters:
        raise ValueError(f"Unknown LLM_BACKEND: '{backend}'. Options: ollama, openai, claude")
    return adapters[backend]()
