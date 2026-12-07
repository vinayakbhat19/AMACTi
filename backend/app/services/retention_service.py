import os
import logging
from typing import Any, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from backend.app.models.db_models import InvestigationDB, InvestigationTraceDB

logger = logging.getLogger("amacti.services.retention")

MAX_RETENTION_LIMIT = 15
SCREENSHOTS_DIR = os.path.abspath("backend/data/screenshots")

def prune_screenshot_files(max_keep: int = MAX_RETENTION_LIMIT) -> int:
    """
    Scans the screenshots directory and keeps only the most recent `max_keep` screenshots,
    deleting all older .png files.
    """
    if not os.path.exists(SCREENSHOTS_DIR):
        return 0

    try:
        png_files = [
            os.path.join(SCREENSHOTS_DIR, f)
            for f in os.listdir(SCREENSHOTS_DIR)
            if f.endswith(".png") and not f.startswith(".")
        ]
        # Sort newest to oldest by modification time
        png_files.sort(key=lambda p: os.path.getmtime(p), reverse=True)

        deleted_count = 0
        if len(png_files) > max_keep:
            for fpath in png_files[max_keep:]:
                try:
                    os.remove(fpath)
                    deleted_count += 1
                except Exception as e:
                    logger.warning(f"Failed to delete old screenshot {fpath}: {e}")

        if deleted_count > 0:
            logger.info(f"Pruned {deleted_count} older screenshot files. Retained latest {max_keep} on disk.")
        return deleted_count
    except Exception as e:
        logger.warning(f"Error while pruning screenshot files: {e}")
        return 0

def prune_investigations_and_screenshots(
    db: Session,
    max_keep: int = MAX_RETENTION_LIMIT,
    owner_id: Optional[str] = None,
) -> int:
    """
    Maintains a rolling window of the last `max_keep` (15) scans (scoped per owner when provided).
    Automatically deletes older scans and their associated screenshot files.
    """
    try:
        query = db.query(InvestigationDB)
        if owner_id is not None:
            query = query.filter(InvestigationDB.owner_id == owner_id)
        investigations = query.order_by(InvestigationDB.created_at.desc()).all()
        total = len(investigations)

        deleted_db_count = 0
        if total > max_keep:
            to_delete = investigations[max_keep:]
            for old_inv in to_delete:
                ss_file = os.path.join(SCREENSHOTS_DIR, f"{old_inv.id}.png")
                if os.path.exists(ss_file):
                    try:
                        os.remove(ss_file)
                    except Exception as e:
                        logger.warning(f"Failed to remove screenshot for {old_inv.id}: {e}")

                db.delete(old_inv)
                deleted_db_count += 1

            db.commit()
            logger.info(f"Auto-pruned {deleted_db_count} old scans from database (retaining latest {max_keep}).")

        prune_screenshot_files(max_keep)

        return deleted_db_count
    except Exception as e:
        logger.error(f"Error during investigations retention prune: {e}")
        db.rollback()
        return 0


def prune_traces(
    db: Session,
    max_keep: int = 30,
    owner_id: Optional[str] = None,
) -> int:
    """Retain recent InvestigationTraceDB rows (allowing replay compare across recent runs)."""
    try:
        query = db.query(InvestigationTraceDB)
        if owner_id is not None:
            query = query.filter(InvestigationTraceDB.owner_id == owner_id)
        rows = query.order_by(InvestigationTraceDB.created_at.desc()).all()
        deleted = 0
        if len(rows) > max_keep:
            for old in rows[max_keep:]:
                db.delete(old)
                deleted += 1
            db.commit()
        return deleted
    except Exception as e:
        logger.warning(f"Error while pruning investigation traces: {e}")
        db.rollback()
        return 0


def save_investigation_report(db: Session, report: Any, owner_id: Optional[str]) -> InvestigationDB:
    """Persist an InvestigationReport owned by `owner_id` plus its trace, enforcing rolling retention."""
    if getattr(report, "owner_id", None) != owner_id:
        report.owner_id = owner_id

    saved_at = datetime.now(timezone.utc).isoformat()
    trace_obj = getattr(report, "trace", None)
    if trace_obj is not None:
        trace_obj.owner_id = owner_id
        trace_obj.persistence.report_saved = True
        trace_obj.persistence.trace_saved = True
        trace_obj.persistence.partial_state_saved = any(
            getattr(ex, "status", None) in ("timed_out", "failed", "partial")
            for ex in (getattr(trace_obj, "agent_executions", None) or [])
        )
        trace_obj.persistence.error = None
        trace_obj.persistence.saved_at = saved_at

    db_record = InvestigationDB(
        id=report.id,
        owner_id=owner_id,
        target_url=report.target_url,
        domain=report.domain,
        overall_verdict=report.overall_verdict,
        risk_score=report.risk_score,
        risk_tier=report.risk_tier,
        confidence=report.confidence,
        summary=report.summary,
        targeted_brand=report.targeted_brand,
        report_data=report.model_dump(),
    )
    db.add(db_record)
    db.commit()
    prune_investigations_and_screenshots(db, max_keep=MAX_RETENTION_LIMIT, owner_id=owner_id)

    if trace_obj is not None:
        save_trace_record(db, trace_obj, owner_id=owner_id, report_saved=True, err=None)

    return db_record


def save_trace_record(
    db: Session,
    trace_obj: Any,
    *,
    owner_id: Optional[str],
    report_saved: bool,
    err: Optional[str] = None,
) -> Optional[InvestigationTraceDB]:
    """Persist InvestigationTraceDB independently so partial/failed report saves still retain trace state."""
    if trace_obj is None:
        return None
    saved_at = datetime.now(timezone.utc).isoformat()
    trace_obj.owner_id = owner_id
    trace_obj.persistence.report_saved = report_saved
    trace_obj.persistence.trace_saved = True
    trace_obj.persistence.partial_state_saved = (not report_saved) or any(
        getattr(ex, "status", None) in ("timed_out", "failed", "partial")
        for ex in (getattr(trace_obj, "agent_executions", None) or [])
    )
    trace_obj.persistence.error = err
    trace_obj.persistence.saved_at = saved_at

    trace_dict = trace_obj.model_dump() if hasattr(trace_obj, "model_dump") else dict(trace_obj)
    existing = db.query(InvestigationTraceDB).filter(InvestigationTraceDB.investigation_id == trace_obj.investigation_id).first()
    if existing:
        existing.owner_id = owner_id
        existing.report_saved = report_saved
        existing.trace_saved = True
        existing.persistence_error = err
        existing.trace_data = trace_dict
        db_trace = existing
    else:
        db_trace = InvestigationTraceDB(
            investigation_id=trace_obj.investigation_id,
            owner_id=owner_id,
            correlation_id=trace_obj.correlation_id,
            replay_case_id=trace_obj.replay_case_id,
            activity_mode=trace_obj.activity_mode,
            overall_verdict=trace_obj.overall_verdict,
            risk_score=trace_obj.risk_score,
            report_saved=report_saved,
            trace_saved=True,
            persistence_error=err,
            trace_data=trace_dict,
        )
        db.add(db_trace)
    db.commit()
    prune_traces(db, max_keep=30, owner_id=owner_id)
    return db_trace
