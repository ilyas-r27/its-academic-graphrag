"""Central config: reads .env from the repo root."""
import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

DATA_RAW = ROOT / "data" / "raw"
DATA_PROCESSED = ROOT / "data" / "processed"

NEO4J_URI = os.getenv("NEO4J_URI", "bolt://localhost:7687")
NEO4J_USER = os.getenv("NEO4J_USER", "neo4j")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD", "")

LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openai")  # openai (any compatible endpoint) | anthropic
LLM_BASE_URL = os.getenv("LLM_BASE_URL") or None
LLM_API_KEY = os.getenv("LLM_API_KEY", "")
LLM_MODEL = os.getenv("LLM_MODEL", "")

EMBED_BACKEND = os.getenv("EMBED_BACKEND", "local")
EMBED_MODEL = os.getenv("EMBED_MODEL", "intfloat/multilingual-e5-small")
EMBED_BASE_URL = os.getenv("EMBED_BASE_URL") or None
EMBED_API_KEY = os.getenv("EMBED_API_KEY", "")

VECTOR_INDEX = "pasal_embedding"

# Public path prefix in front of the API, e.g. "/api" on Vercel (used for the Swagger UI links).
API_ROOT_PATH = os.getenv("API_ROOT_PATH", "")

# Frontend origins allowed to call the API (comma separated), e.g. add the Vercel domain on deploy.
API_CORS_ORIGINS = [
    o.strip() for o in os.getenv("API_CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()
]


def get_driver():
    from neo4j import GraphDatabase

    # Hide expected server notices: queryNodes is deprecated on Neo4j 2025+ but kept for Neo4j 5 /
    # AuraDB compatibility, and MENGATUR does not exist until concepts are loaded.
    return GraphDatabase.driver(
        NEO4J_URI,
        auth=(NEO4J_USER, NEO4J_PASSWORD),
        notifications_disabled_classifications=["DEPRECATION", "UNRECOGNIZED"],
    )
