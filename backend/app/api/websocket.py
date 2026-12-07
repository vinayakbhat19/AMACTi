import asyncio
import json
import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from backend.app.auth import authenticate_websocket
from backend.app.rate_limit import check_websocket_rate_limit
from backend.app.models.schemas import InvestigationRequest
from backend.app.orchestrator.graph import orchestrator
from backend.app.database import SessionLocal
from backend.app.services.retention_service import save_investigation_report, save_trace_record
from backend.app.services.stream_events import build_stream_event

logger = logging.getLogger("amacti.websocket")
ws_router = APIRouter()

@ws_router.websocket("/ws/investigate")
async def websocket_investigate(websocket: WebSocket):
    principal = authenticate_websocket(websocket)
    if principal is None:
        await websocket.close(code=1008)
        return

    allowed, retry_after = check_websocket_rate_limit(principal)
    if not allowed:
        await websocket.close(code=1008, reason=f"Rate limit exceeded ({retry_after}s)")
        return

    await websocket.accept()
    logger.info(f"WebSocket client authenticated as '{principal.user_id}' for live investigation.")

    try:
        data = await websocket.receive_text()
        req_json = json.loads(data)
        request = InvestigationRequest(**req_json)
        stream_meta = {"investigation_id": None, "max_seq": 0}

        async def status_callback(event: dict):
            try:
                if isinstance(event, dict) and "schema_version" in event and "event_type" in event:
                    stream_meta["investigation_id"] = event.get("investigation_id") or stream_meta["investigation_id"]
                    if isinstance(event.get("seq"), int):
                        stream_meta["max_seq"] = max(stream_meta["max_seq"], event["seq"])
                    await websocket.send_text(json.dumps({
                        "type": event["event_type"],
                        "schema_version": event["schema_version"],
                        "event": event,
                        "data": event,
                    }))
                else:
                    await websocket.send_text(json.dumps({
                        "type": "PROGRESS",
                        "data": event
                    }))
            except Exception as e:
                logger.warning(f"Failed to send websocket progress update: {e}")

        # Run multi-agent orchestrator concurrently with cancel/disconnect listener
        run_task = asyncio.create_task(orchestrator.run(request, status_callback=status_callback))

        async def _watch_cancel():
            while not run_task.done():
                try:
                    raw_msg = await websocket.receive_text()
                    msg = json.loads(raw_msg)
                    if isinstance(msg, dict) and msg.get("action") == "cancel":
                        run_task.cancel()
                        return True
                except WebSocketDisconnect:
                    run_task.cancel()
                    return True
                except Exception:
                    return False
            return False

        cancel_task = asyncio.create_task(_watch_cancel())
        try:
            report = await run_task
        except asyncio.CancelledError:
            cancel_task.cancel()
            if stream_meta["investigation_id"]:
                cancel_event = build_stream_event(
                    event_type="investigation_cancelled",
                    investigation_id=stream_meta["investigation_id"],
                    seq=stream_meta["max_seq"] + 1,
                    status="cancelled",
                    message="Investigation cancelled by caller or connection closed.",
                )
                try:
                    await websocket.send_text(json.dumps({
                        "type": "investigation_cancelled",
                        "schema_version": cancel_event["schema_version"],
                        "event": cancel_event,
                        "data": cancel_event,
                    }))
                except Exception:
                    pass
            return
        finally:
            if not cancel_task.done():
                cancel_task.cancel()

        # Persist to database with caller ownership; surface persistence failure explicitly
        persistence_error = None
        report_saved = True
        trace_saved = False
        db = SessionLocal()
        try:
            save_investigation_report(db, report, owner_id=principal.user_id)
            trace_saved = getattr(report, "trace", None) is not None
        except Exception as db_err:
            report_saved = False
            persistence_error = f"Report persistence failed: {str(db_err)}"
            logger.error(f"Failed to persist report via WS: {db_err}")
            db.rollback()
            if getattr(report, "trace", None) is not None:
                try:
                    save_trace_record(
                        db,
                        report.trace,
                        owner_id=principal.user_id,
                        report_saved=False,
                        err=persistence_error,
                    )
                    trace_saved = True
                except Exception as trace_err:
                    db.rollback()
                    logger.error(f"Failed to persist partial trace via WS: {trace_err}")
            fail_event = build_stream_event(
                event_type="persistence_failed",
                investigation_id=report.id,
                seq=stream_meta["max_seq"] + 1,
                agent_id="persistence",
                agent_name="Report Persistence Service",
                status="failed",
                evidence_ids=[ev.evidence_id for ev in report.agent_evidence.values() if ev.evidence_id],
                message=persistence_error,
                payload={"error": persistence_error, "report_saved": False, "trace_saved": trace_saved},
            )
            stream_meta["max_seq"] += 1
            await websocket.send_text(json.dumps({
                "type": "persistence_failed",
                "schema_version": fail_event["schema_version"],
                "event": fail_event,
                "data": fail_event,
            }))
        finally:
            db.close()

        if getattr(report, "trace", None) is not None or persistence_error:
            persist_evt = build_stream_event(
                event_type="trace_persisted",
                investigation_id=report.id,
                seq=stream_meta["max_seq"] + 1,
                agent_id="persistence",
                agent_name="Report Persistence Service",
                status="completed" if (report_saved and trace_saved) else ("partial" if trace_saved else "failed"),
                correlation_id=getattr(report, "correlation_id", None),
                stage="persistence",
                message=(
                    "Investigation report and trace persisted."
                    if (report_saved and trace_saved)
                    else ("Trace saved while report persistence failed." if trace_saved else "Persistence failed.")
                ),
                payload={
                    "report_saved": report_saved,
                    "trace_saved": trace_saved,
                    "partial_state_saved": (not report_saved and trace_saved) or any(
                        ev.status in ("timed_out", "failed", "partial") for ev in (report.agent_evidence or {}).values()
                    ),
                    "error": persistence_error,
                },
            )
            await websocket.send_text(json.dumps({
                "type": "trace_persisted",
                "schema_version": persist_evt["schema_version"],
                "event": persist_evt,
                "data": persist_evt,
            }))

        # Send final completed report envelope
        await websocket.send_text(json.dumps({
            "type": "COMPLETE",
            "report": report.model_dump(),
            "persistence_failed": bool(persistence_error),
            "persistence_error": persistence_error,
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
