from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.datasets import router as datasets_router

app = FastAPI(title=settings.app_name, version="0.1.0")
app.include_router(datasets_router)
web_origins = [origin.strip() for origin in settings.web_origin.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=web_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok", "service": "api"}
