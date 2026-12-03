import json
import logging
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from backend.app.config import settings

logger = logging.getLogger("amacti.database")

db_url = settings.DATABASE_URL
connect_args = {}
if db_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

try:
    engine = create_engine(db_url, connect_args=connect_args)
except Exception as e:
    logger.warning(f"Could not connect to {db_url}: {e}. Falling back to local sqlite.")
    db_url = "sqlite:///./amacti.db"
    engine = create_engine(db_url, connect_args={"check_same_thread": False})

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Run explicit versioned schema migrations and seed baseline dataset if empty."""
    from backend.app.migrations import run_migrations

    applied = run_migrations(engine)
    logger.info(
        f"Database schema ready ({len(applied)} new migration(s) applied)."
    )
    seed_dataset_if_needed()


def seed_dataset_if_needed():
    from backend.app.models.db_models import IndiaCtiDatasetDB

    db = SessionLocal()
    try:
        count = db.query(IndiaCtiDatasetDB).count()
        dataset_path = os.path.join(os.path.dirname(__file__), "../data/india_cti_dataset.json")
        if count < 500 and os.path.exists(dataset_path):
            logger.info("Seeding India-CTI synthetic records into database...")
            db.query(IndiaCtiDatasetDB).delete()
            with open(dataset_path, "r", encoding="utf-8") as f:
                records = json.load(f)
            db_objs = [
                IndiaCtiDatasetDB(
                    sample_id=r.get("id"),
                    url=r["url"],
                    domain=r["domain"],
                    label=r["label"],
                    category=r["category"],
                    targeted_entity=r.get("targeted_entity"),
                    split=r.get("split", "train"),
                    description=r.get("description"),
                    features=r.get("features")
                )
                for r in records
            ]
            db.bulk_save_objects(db_objs)
            db.commit()
            logger.info(f"Successfully seeded {len(db_objs)} India-CTI dataset records.")
    except Exception as e:
        db.rollback()
        logger.warning(f"Failed to seed dataset: {e}")
    finally:
        db.close()
