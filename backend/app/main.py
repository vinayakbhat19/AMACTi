import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from backend.app.config import settings
from backend.app.database import init_db, SessionLocal, engine
from backend.app.api.router import router as api_router
from backend.app.api.websocket import ws_router

logging.basicConfig(
    level=logging.INFO if not settings.DEBUG else logging.DEBUG,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("amacti.main")

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing AMACTI Cyber Threat Intelligence Engine...")
    init_db()

    # Enforce rolling retention limit on startup: keep only latest 15 scans & screenshots
    db = SessionLocal()
    try:
        from backend.app.services.retention_service import prune_investigations_and_screenshots
        prune_investigations_and_screenshots(db, max_keep=15)
    except Exception as e:
        logger.warning(f"Startup retention prune notice: {e}")
        db.rollback()
    finally:
        db.close()

    logger.info("AMACTI Multi-Agent Threat Intelligence Engine is READY.")
    yield
    logger.info("Shutting down AMACTI System...")

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Autonomous Multi-Agent Cyber Threat Intelligence System (AMACTI) — 9 AI Agents, Episodic Memory, Adversarial Debate, and STIX 2.1 Threat Sharing.",
    lifespan=lifespan
)

# Restrict CORS explicitly to configured origins (never wildcard with credentials)
allowed_origins = [
    origin.strip()
    for origin in settings.CORS_ALLOWED_ORIGINS.split(",")
    if origin.strip() and origin.strip() != "*"
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Mount routes
app.include_router(api_router, prefix="/api", tags=["Threat Intelligence"])
app.include_router(ws_router, tags=["Realtime WebSocket"])

@app.get("/health")
def health_check():
    return {
        "status": "HEALTHY",
        "system": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "agents": 9
    }


@app.get("/health/live")
def liveness_check():
    return {
        "status": "ALIVE",
        "system": settings.APP_NAME,
        "version": settings.APP_VERSION,
    }


@app.get("/health/ready")
def readiness_check():
    from backend.app.migrations import MIGRATIONS, get_applied_migrations

    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        applied = set(get_applied_migrations(engine))
        pending = [v for v, _, _ in MIGRATIONS if v not in applied]
        if pending:
            return JSONResponse(
                status_code=503,
                content={"status": "NOT_READY", "reason": "pending_migrations", "pending": pending},
            )
        return {
            "status": "READY",
            "database": settings.DATABASE_URL.split(":")[0],
            "migrations_applied": len(applied),
            "agents": 9,
        }
    except Exception as exc:
        return JSONResponse(
            status_code=503,
            content={"status": "NOT_READY", "reason": str(exc)[:140]},
        )

@app.get("/metrics")
def prometheus_metrics():
    if not settings.ENABLE_PROMETHEUS_METRICS:
        return JSONResponse(status_code=404, content={"detail": "Prometheus metrics disabled"})
    from backend.app.services.telemetry_export import metrics_registry
    return Response(
        content=metrics_registry.render_prometheus_text(),
        media_type="text/plain; version=0.0.4; charset=utf-8",
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host=settings.HOST, port=settings.PORT, reload=settings.DEBUG)
