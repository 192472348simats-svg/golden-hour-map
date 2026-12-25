from functools import lru_cache

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .engine import Engine, Scenario, status

app = FastAPI(title="Golden Hour Map", version="0.3.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@lru_cache(maxsize=1)
def engine():
    try:
        return Engine.load()
    except (OSError, ValueError, KeyError) as exc:
        raise HTTPException(
            503, "Processed data unavailable or inconsistent. Run the offline pipeline."
        ) from exc


@app.get("/api/meta")
def meta():
    return engine().meta()


@app.get("/api/facilities")
def facilities():
    e = engine()
    return {
        "bases": e.bases,
        "hospitals": [dict(h, status=status(h)) for h in e.hospitals],
    }


@app.post("/api/coverage")
def coverage(query: Scenario):
    try:
        return engine().coverage(query)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.post("/api/recommend")
def recommend(query: Scenario):
    try:
        return engine().recommend(query)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
