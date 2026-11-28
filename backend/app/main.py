import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.config import settings
from backend.app.database import init_db, SessionLocal
from backend.app.models.db_models import IndiaCtiDatasetDB
from backend.app.api.router import router as api_router
from backend.app.api.websocket import ws_router
from backend.app.ml.train import load_benchmark_dataset

logging.basicConfig(
    level=logging.INFO if not settings.DEBUG else logging.DEBUG,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("amacti.main")

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing AMACTI Cyber Threat Intelligence Engine...")
    init_db()

    # Pre-seed India-CTI benchmark dataset if empty
    db = SessionLocal()
    try:
        count = db.query(IndiaCtiDatasetDB).count()
        if count == 0:
            dataset = load_benchmark_dataset()
            for item in dataset:
                db_item = IndiaCtiDatasetDB(
                    url=item["url"],
                    domain=item["domain"],
                    label=item["label"],
                    category=item["category"],
                    targeted_entity=item.get("targeted_entity"),
                    features={}
                )
                db.add(db_item)
            db.commit()
            logger.info(f"Pre-seeded {len(dataset)} records into India-CTI dataset table.")

        # Enforce rolling retention limit on startup: keep only latest 15 scans & screenshots
        from backend.app.services.retention_service import prune_investigations_and_screenshots
        prune_investigations_and_screenshots(db, max_keep=15)
    except Exception as e:
        logger.warning(f"Could not pre-seed dataset: {e}")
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

# Enable permissive CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host=settings.HOST, port=settings.PORT, reload=settings.DEBUG)
