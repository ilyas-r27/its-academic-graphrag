"""Embedding backends: local sentence-transformers, ONNX Runtime, or an OpenAI-compatible endpoint."""
import hashlib
import threading

from kg import config

# The 'onnx' backend runs intfloat/multilingual-e5-small without torch (used on Vercel).
# fp16 export: query vectors match the local model (cosine 1.0000, same top-1 on Aura).
# Files are pinned by revision and sha256, downloaded into memory once per process.
ONNX_SUPPORTED_MODEL = "intfloat/multilingual-e5-small"
ONNX_FILES = {
    "model": (
        "Xenova/multilingual-e5-small",  # ONNX export of the intfloat weights
        "761b726dd34fb83930e26aab4e9ac3899aa1fa78",
        "onnx/model_fp16.onnx",
        "0e0fe349c99ea21c6f3aa273af21f7fb753c1e1174ef1647032029c2be3251c3",
    ),
    "tokenizer": (
        "intfloat/multilingual-e5-small",
        "614241f622f53c4eeff9890bdc4f31cfecc418b3",
        "onnx/tokenizer.json",
        "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
    ),
}
ONNX_MAX_TOKENS = 512

_local_model = None
_onnx = None
_onnx_lock = threading.Lock()


def _prefix(kind: str) -> str:
    # e5 models expect "query: " / "passage: " prefixes
    if "e5" in config.EMBED_MODEL.lower():
        return "query: " if kind == "query" else "passage: "
    return ""


def _embed_local(texts: list[str]) -> list[list[float]]:
    global _local_model
    if _local_model is None:
        from sentence_transformers import SentenceTransformer

        _local_model = SentenceTransformer(config.EMBED_MODEL)
    return _local_model.encode(texts, normalize_embeddings=True).tolist()


def _download(repo: str, revision: str, path: str, sha256: str) -> bytes:
    """Fetch into memory: on Vercel /tmp is already used by the installed dependencies."""
    import httpx

    url = f"https://huggingface.co/{repo}/resolve/{revision}/{path}"
    resp = httpx.get(url, follow_redirects=True, timeout=120)
    resp.raise_for_status()
    if hashlib.sha256(resp.content).hexdigest() != sha256:
        raise RuntimeError(f"Checksum {path} tidak cocok")
    return resp.content


def _load_onnx():
    global _onnx
    with _onnx_lock:
        if _onnx is None:
            if config.EMBED_MODEL != ONNX_SUPPORTED_MODEL:
                raise ValueError(f"EMBED_BACKEND=onnx hanya mendukung {ONNX_SUPPORTED_MODEL}")
            import onnxruntime
            from tokenizers import Tokenizer

            tokenizer = Tokenizer.from_str(_download(*ONNX_FILES["tokenizer"]).decode("utf-8"))
            tokenizer.enable_truncation(ONNX_MAX_TOKENS)
            tokenizer.enable_padding()
            session = onnxruntime.InferenceSession(
                _download(*ONNX_FILES["model"]), providers=["CPUExecutionProvider"]
            )
            _onnx = (tokenizer, session)
    return _onnx


def _embed_onnx(texts: list[str]) -> list[list[float]]:
    import numpy as np

    tokenizer, session = _load_onnx()
    enc = tokenizer.encode_batch(texts)
    ids = np.array([e.ids for e in enc], dtype=np.int64)
    mask = np.array([e.attention_mask for e in enc], dtype=np.int64)
    feeds = {"input_ids": ids, "attention_mask": mask}
    if "token_type_ids" in {i.name for i in session.get_inputs()}:
        feeds["token_type_ids"] = np.zeros_like(ids)
    hidden = session.run(None, feeds)[0].astype(np.float32)
    pooled = (hidden * mask[..., None]).sum(1) / mask.sum(1, keepdims=True)  # mean pooling, as e5
    return (pooled / np.linalg.norm(pooled, axis=1, keepdims=True)).tolist()


def _embed_openai(texts: list[str]) -> list[list[float]]:
    from openai import OpenAI

    client = OpenAI(base_url=config.EMBED_BASE_URL, api_key=config.EMBED_API_KEY or "none")
    resp = client.embeddings.create(model=config.EMBED_MODEL, input=texts)
    return [d.embedding for d in resp.data]


_BACKENDS = {"local": _embed_local, "onnx": _embed_onnx, "openai": _embed_openai}


def embed_texts(texts: list[str], kind: str = "passage") -> list[list[float]]:
    """kind: 'passage' for documents, 'query' for questions."""
    backend = _BACKENDS.get(config.EMBED_BACKEND)
    if backend is None:
        raise ValueError(f"EMBED_BACKEND tidak dikenal: {config.EMBED_BACKEND!r} (pilih: {', '.join(_BACKENDS)})")
    return backend([_prefix(kind) + t for t in texts])
