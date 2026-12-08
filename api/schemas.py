"""Request and response models. They mirror docs/api.md; change both in the same PR."""
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

Mode = Literal["hybrid", "vector", "cypher"]


class Health(BaseModel):
    status: Literal["ok", "degraded"]
    neo4j: bool
    llm_configured: bool
    dokumen: list[str]
    jumlah_pasal: int


class AskRequest(BaseModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]
    mode: Mode = "hybrid"
    k: int = Field(5, ge=1, le=10)
    doc: str | None = None
    include_context: bool = False


class Source(BaseModel):
    id: str
    nomor: str
    dokumen: str
    isi: str
    score: float | None
    sumber: Literal["vector", "rujukan", "konsep"]
    dari: str | None
    dikutip: bool


class AskResponse(BaseModel):
    question: str
    mode: Mode
    answer: str
    sources: list[Source]
    cypher: str | None
    error: str | None
    context: str | None
    elapsed_ms: int


class Bab(BaseModel):
    nomor: str
    judul: str


class Ayat(BaseModel):
    id: str
    nomor: str
    isi: str


class PasalDetail(BaseModel):
    id: str
    nomor: str
    dokumen: str
    bab: Bab | None
    bagian_judul: str | None
    isi: str
    ayat: list[Ayat]
    merujuk_ke: list[str]
    dirujuk_oleh: list[str]
    konsep: list[str]


class GraphNode(BaseModel):
    id: str
    label: str
    type: Literal["Pasal", "Bab", "Konsep"]
    nomor: str | None = None
    judul: str | None = None
    requested: bool | None = None


class GraphLink(BaseModel):
    source: str
    target: str
    type: Literal["MERUJUK_KE", "BAGIAN_DARI", "MENGATUR"]


class GraphData(BaseModel):
    nodes: list[GraphNode]
    links: list[GraphLink]


class SksRequest(BaseModel):
    ips: float = Field(ge=0, le=4)


class SksResponse(BaseModel):
    ips: float
    max_sks: int
    sumber: str
    catatan: str
