"""FastAPI backend for the frontend. Contract: docs/api.md.

Run from the repo root:
    uvicorn api.main:app --reload --port 8000
Swagger UI: http://localhost:8000/docs
"""
import logging
import re
import time
from contextlib import asynccontextmanager

import anthropic
import httpx
import openai
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from neo4j.exceptions import AuthError, ServiceUnavailable, SessionExpired

from api import graph
from api.schemas import (
    AskRequest,
    AskResponse,
    GraphData,
    Health,
    PasalDetail,
    SksRequest,
    SksResponse,
    Source,
)
from kg import config
from kg.llm import LLMRefusal
from kg.retrieve import answer
from rules.sks_rules import SOURCE as SKS_SOURCE
from rules.sks_rules import max_sks

log = logging.getLogger("api")

DEFAULT_DOC = "PR33-2025"
MAX_GRAPH_IDS = 20
CITED_PASAL = re.compile(r"Pasal\s+(\d+[A-Z]?)")
SKS_NOTE = (
    "Berlaku untuk Program Sarjana dan Sarjana Terapan semester III dan seterusnya. "
    "Semester I dan II paling banyak 20 sks (Pasal 51 ayat (1))."
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # One driver for the API's own read queries; kg.retrieve.answer() manages its own.
    app.state.driver = config.get_driver()
    yield
    app.state.driver.close()


app = FastAPI(
    title="GraphRAG Peraturan Akademik ITS",
    version="1.0.0",
    lifespan=lifespan,
    root_path=config.API_ROOT_PATH,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.API_CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(ServiceUnavailable)
@app.exception_handler(SessionExpired)
@app.exception_handler(AuthError)
async def neo4j_down(request: Request, exc: Exception) -> JSONResponse:
    log.warning("Neo4j error on %s: %s", request.url.path, exc)
    return JSONResponse(status_code=503, content={"detail": "Neo4j tidak tersedia"})


@app.exception_handler(openai.OpenAIError)
@app.exception_handler(anthropic.AnthropicError)
@app.exception_handler(LLMRefusal)
async def llm_failed(request: Request, exc: Exception) -> JSONResponse:
    log.warning("LLM error on %s: %r", request.url.path, exc)
    return JSONResponse(status_code=502, content={"detail": f"LLM gagal: {_short(exc)}"})


@app.exception_handler(httpx.HTTPError)
async def embedding_failed(request: Request, exc: httpx.HTTPError) -> JSONResponse:
    # The 'onnx' embedding backend downloads its model files with httpx (kg/embeddings.py).
    log.warning("Embedding error on %s: %r", request.url.path, exc)
    return JSONResponse(status_code=502, content={"detail": f"Embedding gagal: {_short(exc)}"})


def _short(exc: Exception, limit: int = 200) -> str:
    text = str(exc).strip() or type(exc).__name__
    return text if len(text) <= limit else text[:limit] + "…"


@app.get("/health", response_model=Health)
def health(request: Request) -> Health:
    try:
        docs = graph.documents(request.app.state.driver)
        neo4j_ok = True
    except Exception as exc:  # any failure here just means "not ready"
        log.warning("Health check: Neo4j unavailable: %s", exc)
        docs, neo4j_ok = [], False
    llm_ok = bool(config.LLM_MODEL)
    return Health(
        status="ok" if neo4j_ok and llm_ok else "degraded",
        neo4j=neo4j_ok,
        llm_configured=llm_ok,
        dokumen=[d["id"] for d in docs],
        jumlah_pasal=sum(d["jumlah_pasal"] for d in docs),
    )


def _to_source(item: dict, cited: set[str]) -> Source:
    return Source(
        id=item["id"],
        nomor=item["nomor"],
        dokumen=item["dokumen"],
        isi=item["isi"],
        score=item.get("score"),
        sumber=item["sumber"],
        dari=item.get("dari"),
        dikutip=item["nomor"] in cited,
    )


@app.post("/ask", response_model=AskResponse)
def ask(req: AskRequest) -> AskResponse:
    if not config.LLM_MODEL:
        raise HTTPException(status_code=502, detail="LLM gagal: LLM_MODEL belum diisi di .env")
    started = time.perf_counter()
    res = answer(req.question, mode=req.mode, k=req.k, doc=req.doc)
    cited = set(CITED_PASAL.findall(res["answer"]))
    return AskResponse(
        question=req.question,
        mode=req.mode,
        answer=res["answer"],
        sources=[_to_source(it, cited) for it in res.get("items", [])],
        cypher=res.get("cypher"),
        error=res.get("error"),
        context=res["context"] if req.include_context else None,
        elapsed_ms=round((time.perf_counter() - started) * 1000),
    )


@app.get("/pasal/{nomor}", response_model=PasalDetail)
def pasal(request: Request, nomor: str, doc: str = DEFAULT_DOC) -> PasalDetail:
    detail = graph.pasal_detail(request.app.state.driver, doc, nomor.strip())
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Pasal {nomor} tidak ditemukan di {doc}")
    return PasalDetail(**detail)


@app.get("/graph", response_model=GraphData, response_model_exclude_none=True)
def subgraph(
    request: Request,
    ids: str = Query(..., description="Id pasal dipisah koma, mis. PR33-2025:P74,PR33-2025:P33"),
) -> GraphData:
    id_list = list(dict.fromkeys(i.strip() for i in ids.split(",") if i.strip()))
    if not id_list:
        raise HTTPException(status_code=422, detail="Parameter ids kosong")
    if len(id_list) > MAX_GRAPH_IDS:
        raise HTTPException(status_code=422, detail=f"Maksimal {MAX_GRAPH_IDS} id pasal")
    return GraphData(**graph.subgraph(request.app.state.driver, id_list))


@app.post("/rules/sks", response_model=SksResponse)
def rules_sks(req: SksRequest) -> SksResponse:
    value = max_sks(req.ips)
    if value is None:
        raise HTTPException(status_code=422, detail="Rule engine tidak menghasilkan nilai tunggal untuk IPS ini")
    return SksResponse(ips=req.ips, max_sks=value, sumber=SKS_SOURCE, catatan=SKS_NOTE)
