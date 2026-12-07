import argparse
import logging
from datetime import datetime, timezone
from typing import Callable, List, Optional, Tuple
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine
from backend.app.database import Base, engine

logger = logging.getLogger("amacti.migrations")

MigrationFn = Callable[[Engine], None]


def _ensure_migrations_table(target_engine: Engine) -> None:
    with target_engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version VARCHAR(64) PRIMARY KEY,
                    description TEXT NOT NULL,
                    applied_at VARCHAR(64) NOT NULL
                )
                """
            )
        )


def _column_names(target_engine: Engine, table_name: str) -> set[str]:
    insp = inspect(target_engine)
    if not insp.has_table(table_name):
        return set()
    return {col["name"] for col in insp.get_columns(table_name)}


def _m0001_initial_schema(target_engine: Engine) -> None:
    import backend.app.models.db_models  # noqa: F401 - register ORM models
    Base.metadata.create_all(bind=target_engine)


def _m0002_india_cti_columns(target_engine: Engine) -> None:
    cols = _column_names(target_engine, "india_cti_dataset")
    if not cols:
        return
    with target_engine.begin() as conn:
        if "sample_id" not in cols:
            conn.execute(text("ALTER TABLE india_cti_dataset ADD COLUMN sample_id VARCHAR(64)"))
        if "split" not in cols:
            conn.execute(text("ALTER TABLE india_cti_dataset ADD COLUMN split VARCHAR(16) DEFAULT 'train'"))
        if "description" not in cols:
            conn.execute(text("ALTER TABLE india_cti_dataset ADD COLUMN description TEXT"))


def _m0003_ownership_columns(target_engine: Engine) -> None:
    inv_cols = _column_names(target_engine, "investigations")
    fb_cols = _column_names(target_engine, "analyst_feedbacks")
    with target_engine.begin() as conn:
        if inv_cols and "owner_id" not in inv_cols:
            conn.execute(text("ALTER TABLE investigations ADD COLUMN owner_id VARCHAR(64)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_investigations_owner_id ON investigations (owner_id)"))
        if fb_cols and "owner_id" not in fb_cols:
            conn.execute(text("ALTER TABLE analyst_feedbacks ADD COLUMN owner_id VARCHAR(64)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_analyst_feedbacks_owner_id ON analyst_feedbacks (owner_id)"))


def _m0004_investigation_traces(target_engine: Engine) -> None:
    from backend.app.models.db_models import InvestigationTraceDB
    InvestigationTraceDB.__table__.create(bind=target_engine, checkfirst=True)


MIGRATIONS: List[Tuple[str, str, MigrationFn]] = [
    ("0001_initial_schema", "Create core AMACTI ORM tables", _m0001_initial_schema),
    ("0002_india_cti_metadata_columns", "Add sample_id, split, and description to india_cti_dataset", _m0002_india_cti_columns),
    ("0003_report_ownership_columns", "Add owner_id columns and indexes on investigations and analyst_feedbacks", _m0003_ownership_columns),
    ("0004_investigation_traces", "Add investigation_traces table with ownership and replay indexing", _m0004_investigation_traces),
]


def get_applied_migrations(target_engine: Optional[Engine] = None) -> List[str]:
    eng = target_engine or engine
    _ensure_migrations_table(eng)
    with eng.connect() as conn:
        rows = conn.execute(text("SELECT version FROM schema_migrations ORDER BY version ASC")).fetchall()
        return [r[0] for r in rows]


def run_migrations(target_engine: Optional[Engine] = None) -> List[str]:
    """Apply all pending ordered migrations and record them in schema_migrations."""
    eng = target_engine or engine
    _ensure_migrations_table(eng)
    already_applied = set(get_applied_migrations(eng))
    newly_applied: List[str] = []

    for version, description, fn in MIGRATIONS:
        if version in already_applied:
            continue
        fn(eng)
        now_iso = datetime.now(timezone.utc).isoformat()
        with eng.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO schema_migrations (version, description, applied_at) VALUES (:v, :d, :ts)"
                ),
                {"v": version, "d": description, "ts": now_iso},
            )
        newly_applied.append(version)
        logger.info(f"Applied database migration {version}: {description}")

    return newly_applied


def main() -> None:
    parser = argparse.ArgumentParser(description="AMACTI Explicit Database Migration Runner")
    parser.add_argument("--check", action="store_true", help="Exit non-zero if pending migrations exist")
    args = parser.parse_args()

    applied = set(get_applied_migrations(engine))
    pending = [v for v, _, _ in MIGRATIONS if v not in applied]
    if args.check:
        if pending:
            print(f"Pending migrations: {', '.join(pending)}")
            raise SystemExit(1)
        print(f"All {len(MIGRATIONS)} migrations applied.")
        return

    newly = run_migrations(engine)
    if newly:
        print(f"Applied migrations: {', '.join(newly)}")
    else:
        print("Database schema up to date.")


if __name__ == "__main__":
    main()
