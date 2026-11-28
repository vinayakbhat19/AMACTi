import json
import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from backend.app.models.schemas import InvestigationRequest
from backend.app.orchestrator.graph import orchestrator
from backend.app.database import SessionLocal
from backend.app.models.db_models import InvestigationDB
from backend.app.services.retention_service import prune_investigations_and_screenshots

logger = logging.getLogger("amacti.websocket")
ws_router = APIRouter()

@ws_router.websocket("/ws/investigate")
async def websocket_investigate(websocket: WebSocket):
    await websocket.accept()
    logger.info("WebSocket client connected for live investigation.")

    try:
        data = await websocket.receive_text()
        req_json = json.loads(data)
        request = InvestigationRequest(**req_json)

        async def status_callback(event: dict):
            try:
                await websocket.send_text(json.dumps({
                    "type": "PROGRESS",
                    "data": event
                }))
            except Exception as e:
                logger.warning(f"Failed to send websocket progress update: {e}")

        # Run multi-agent orchestrator with live streaming callback
        report = await orchestrator.run(request, status_callback=status_callback)

        # Persist to database
        db = SessionLocal()
        try:
            db_record = InvestigationDB(
                id=report.id,
                target_url=report.target_url,
                domain=report.domain,
                overall_verdict=report.overall_verdict,
                risk_score=report.risk_score,
                risk_tier=report.risk_tier,
                confidence=report.confidence,
                summary=report.summary,
                targeted_brand=report.targeted_brand,
                report_data=report.model_dump()
            )
            db.add(db_record)
            db.commit()
            # Enforce rolling retention: keep only latest 15 scans & screenshots
            prune_investigations_and_screenshots(db, max_keep=15)
        except Exception as db_err:
            logger.error(f"Failed to persist report via WS: {db_err}")
            db.rollback()
        finally:
            db.close()

        # Send final completed report
        await websocket.send_text(json.dumps({
            "type": "COMPLETE",
            "report": report.model_dump()
        }))

    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected.")
    except Exception as e:
        logger.error(f"WebSocket error: {e}", exc_info=True)
        try:
            await websocket.send_text(json.dumps({
                "type": "ERROR",
                "error": str(e)
            }))
        except Exception:
            pass
    finally:
        try:
            await websocket.close()
        except Exception:
            pass
