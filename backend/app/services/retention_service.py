import os
import logging
from typing import Optional
from sqlalchemy.orm import Session
from backend.app.models.db_models import InvestigationDB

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

def prune_investigations_and_screenshots(db: Session, max_keep: int = MAX_RETENTION_LIMIT) -> int:
    """
    Maintains a strict rolling window of the last `max_keep` (15) scans in the database.
    Automatically deletes older scans and their associated screenshot files.
    """
    try:
        # Get all investigations ordered newest first
        investigations = db.query(InvestigationDB).order_by(InvestigationDB.created_at.desc()).all()
        total = len(investigations)

        deleted_db_count = 0
        if total > max_keep:
            to_delete = investigations[max_keep:]
            for old_inv in to_delete:
                # Remove screenshot file if it exists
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

        # Also prune disk screenshot files to match max_keep
        prune_screenshot_files(max_keep)

        return deleted_db_count
    except Exception as e:
        logger.error(f"Error during investigations retention prune: {e}")
        db.rollback()
        return 0
