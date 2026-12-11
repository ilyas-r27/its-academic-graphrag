"""Single entry point for every LLM call, so the provider can be swapped via .env.

LLM_PROVIDER=openai    any OpenAI-compatible endpoint (OpenAI, Groq, OpenRouter, Ollama)
LLM_PROVIDER=anthropic Claude through the official Anthropic SDK
"""
import json
import re

from kg import config

# Claude models that accept server-side refusal fallbacks (retried on another model if declined).
ANTHROPIC_FALLBACK_MODELS = ("claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2")
ANTHROPIC_MAX_TOKENS = 16000

_client = None


class LLMRefusal(RuntimeError):
    """The model declined to answer."""


def _get_client():
    global _client
    if _client is None:
        if not config.LLM_MODEL:
            raise RuntimeError("LLM_MODEL is empty. Fill LLM_* in .env first.")
        if config.LLM_PROVIDER == "anthropic":
            import anthropic

            _client = anthropic.Anthropic(api_key=config.LLM_API_KEY or None)
        else:
            from openai import OpenAI

            _client = OpenAI(base_url=config.LLM_BASE_URL, api_key=config.LLM_API_KEY or "none")
    return _client


def _chat_openai(prompt: str, system: str | None, temperature: float) -> str:
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})
    resp = _get_client().chat.completions.create(
        model=config.LLM_MODEL, messages=messages, temperature=temperature
    )
    return resp.choices[0].message.content or ""


def _chat_anthropic(prompt: str, system: str | None) -> str:
    # No temperature: current Claude models reject sampling parameters.
    params = {
        "model": config.LLM_MODEL,
        "max_tokens": ANTHROPIC_MAX_TOKENS,
        "messages": [{"role": "user", "content": prompt}],
    }
    if system:
        params["system"] = system
    if config.LLM_MODEL in ANTHROPIC_FALLBACK_MODELS:
        params["betas"] = ["server-side-fallback-2026-07-01"]
        params["fallbacks"] = "default"
    resp = _get_client().beta.messages.create(**params)
    if resp.stop_reason == "refusal":
        raise LLMRefusal("Model menolak menjawab pertanyaan ini.")
    return "".join(block.text for block in resp.content if block.type == "text")


def chat(prompt: str, system: str | None = None, temperature: float = 0.0) -> str:
    """temperature applies to OpenAI-compatible providers only."""
    if config.LLM_PROVIDER == "anthropic":
        return _chat_anthropic(prompt, system)
    return _chat_openai(prompt, system, temperature)


def chat_json(prompt: str, system: str | None = None) -> dict:
    """Ask for JSON and parse the first {...} block. Works with providers without JSON mode."""
    text = chat(prompt, system)
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if not m:
        raise ValueError(f"No JSON in LLM output: {text[:200]}")
    return json.loads(m.group(0))
