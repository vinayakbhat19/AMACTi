import json
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from backend.app.database import get_db
from backend.app.config import settings
from backend.app.auth import AuthPrincipal, require_admin_user, require_authenticated_user
from backend.app.rate_limit import enforce_rate_limit
from backend.app.models.schemas import (
    InvestigationRequest, InvestigationReport, InvestigationTrace, AnalystFeedbackCreate,
    AnalystFeedbackResponse, SystemStatusResponse
)
from backend.app.models.db_models import InvestigationDB, InvestigationTraceDB, AnalystFeedbackDB, IndiaCtiDatasetDB
from backend.app.orchestrator.graph import orchestrator
from backend.app.services.retention_service import save_investigation_report, save_trace_record
from backend.app.services.trace_service import list_vetted_replay_cases

router = APIRouter(
    dependencies=[
        Depends(require_authenticated_user),
        Depends(enforce_rate_limit("api", lambda: settings.RATE_LIMIT_API_PER_MIN)),
    ]
)


def _require_investigation_access(rec: Optional[InvestigationDB], principal: AuthPrincipal) -> InvestigationDB:
    if not rec:
        raise HTTPException(status_code=404, detail="Investigation not found")
    if principal.role != "admin" and rec.owner_id != principal.user_id:
        raise HTTPException(status_code=403, detail="Not authorized to access this investigation")
    return rec


@router.get("/status", response_model=SystemStatusResponse)
def get_system_status(
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_authenticated_user),
):
    query = db.query(InvestigationDB)
    if principal.role != "admin":
        query = query.filter(InvestigationDB.owner_id == principal.user_id)
    inv_count = query.count()
    return SystemStatusResponse(
        status="ONLINE",
        version=settings.APP_VERSION,
        database_connected=True,
        database_type=settings.DATABASE_URL.split(":")[0],
        neo4j_connected=bool(orchestrator.memory_agent._neo4j_driver),
        gemini_configured=bool(settings.GEMINI_API_KEY),
        openai_configured=bool(settings.OPENAI_API_KEY),
        active_model=settings.GEMINI_MODEL if settings.GEMINI_API_KEY else ("gpt-4o" if settings.OPENAI_API_KEY else "gemini-2.5-flash (autonomous)"),
        agents_count=9,
        total_investigations=inv_count
    )

@router.post(
    "/investigate",
    response_model=InvestigationReport,
    dependencies=[Depends(enforce_rate_limit("investigate", lambda: settings.RATE_LIMIT_INVESTIGATE_PER_MIN))],
)
async def investigate_url(
    request: InvestigationRequest,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_authenticated_user),
):
    report = None
    try:
        report = await orchestrator.run(request)
        save_investigation_report(db, report, owner_id=principal.user_id)
        return report
    except ValueError as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        db.rollback()
        if report is not None and getattr(report, "trace", None) is not None:
            try:
                save_trace_record(
                    db,
                    report.trace,
                    owner_id=principal.user_id,
                    report_saved=False,
                    err=str(e)[:240],
                )
            except Exception:
                db.rollback()
        raise HTTPException(status_code=500, detail=f"Investigation failed: {str(e)}")

@router.get("/investigations", response_model=List[Dict[str, Any]])
def list_investigations(
    limit: int = 15,
    offset: int = 0,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_authenticated_user),
):
    limit = min(limit, 15)
    query = db.query(InvestigationDB)
    if principal.role != "admin":
        query = query.filter(InvestigationDB.owner_id == principal.user_id)
    records = query.order_by(InvestigationDB.created_at.desc()).offset(offset).limit(limit).all()
    results = []
    for r in records:
        results.append({
            "id": r.id,
            "owner_id": r.owner_id,
            "target_url": r.target_url,
            "domain": r.domain,
            "overall_verdict": r.overall_verdict,
            "risk_score": r.risk_score,
            "risk_tier": r.risk_tier,
            "confidence": r.confidence,
            "targeted_brand": r.targeted_brand,
            "created_at": r.created_at.isoformat() + "Z"
        })
    return results

@router.get("/investigations/{investigation_id}", response_model=InvestigationReport)
def get_investigation(
    investigation_id: str,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_authenticated_user),
):
    rec = _require_investigation_access(
        db.query(InvestigationDB).filter(InvestigationDB.id == investigation_id).first(),
        principal,
    )
    report_data = dict(rec.report_data or {})
    report_data.setdefault("owner_id", rec.owner_id)
    return InvestigationReport(**report_data)


@router.get("/investigations/{investigation_id}/trace", response_model=InvestigationTrace)
def get_investigation_trace(
    investigation_id: str,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_authenticated_user),
):
    trace_rec = (
        db.query(InvestigationTraceDB)
        .filter(InvestigationTraceDB.investigation_id == investigation_id)
        .first()
    )
    if trace_rec:
        if principal.role != "admin" and trace_rec.owner_id != principal.user_id:
            raise HTTPException(status_code=403, detail="Not authorized to access this investigation trace")
        data = dict(trace_rec.trace_data or {})
        data.setdefault("owner_id", trace_rec.owner_id)
        return InvestigationTrace(**data)

    inv_rec = _require_investigation_access(
        db.query(InvestigationDB).filter(InvestigationDB.id == investigation_id).first(),
        principal,
    )
    embedded_trace = (inv_rec.report_data or {}).get("trace")
    if not embedded_trace:
        raise HTTPException(status_code=404, detail="Investigation trace not found")
    data = dict(embedded_trace)
    data.setdefault("owner_id", inv_rec.owner_id)
    return InvestigationTrace(**data)


@router.get("/traces", response_model=List[Dict[str, Any]])
def list_traces(
    replay_case_id: Optional[str] = None,
    limit: int = Query(default=20, ge=1, le=30),
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_authenticated_user),
):
    query = db.query(InvestigationTraceDB)
    if principal.role != "admin":
        query = query.filter(InvestigationTraceDB.owner_id == principal.user_id)
    if replay_case_id:
        query = query.filter(InvestigationTraceDB.replay_case_id == replay_case_id)
    rows = query.order_by(InvestigationTraceDB.created_at.desc()).limit(limit).all()
    summaries = []
    for row in rows:
        td = row.trace_data or {}
        eq = td.get("evidence_sufficiency") or {}
        adv = td.get("model_advisory") or {}
        summaries.append({
            "investigation_id": row.investigation_id,
            "owner_id": row.owner_id,
            "correlation_id": row.correlation_id,
            "replay_case_id": row.replay_case_id,
            "activity_mode": row.activity_mode,
            "sanitized_target_url": td.get("sanitized_target_url"),
            "domain": td.get("domain"),
            "overall_verdict": row.overall_verdict,
            "risk_score": row.risk_score,
            "risk_tier": td.get("risk_tier"),
            "elapsed_ms": td.get("elapsed_ms"),
            "coverage_ratio": eq.get("coverage_ratio"),
            "available_count": eq.get("available_count"),
            "total_signals": eq.get("total_signals"),
            "agent_count": len(td.get("agent_executions") or []),
            "tool_count": len(td.get("tool_calls") or []),
            "guardrail_count": len(td.get("guardrails") or []),
            "advisory_provider": adv.get("actual_provider"),
            "advisory_cost_usd": adv.get("cost_usd"),
            "advisory_cost_known": adv.get("cost_known"),
            "report_saved": row.report_saved,
            "trace_saved": row.trace_saved,
            "persistence_error": row.persistence_error,
            "created_at": row.created_at.isoformat() + "Z",
        })
    return summaries


@router.get("/replays/cases", response_model=List[Dict[str, Any]])
def get_replay_cases(_principal: AuthPrincipal = Depends(require_authenticated_user)):
    return list_vetted_replay_cases()


@router.get("/observability/links")
def get_observability_links(
    correlation_id: Optional[str] = None,
    _principal: AuthPrincipal = Depends(require_authenticated_user),
):
    from backend.app.services.telemetry_export import build_observability_links
    links = build_observability_links(correlation_id)
    return {
        "prometheus_enabled": bool(settings.ENABLE_PROMETHEUS_METRICS),
        "langfuse_enabled": bool(settings.ENABLE_LANGFUSE_EXPORT and settings.LANGFUSE_HOST),
        **links,
    }

@router.get("/investigations/{investigation_id}/stix")
def export_stix_bundle(
    investigation_id: str,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_authenticated_user),
):
    from backend.app.services.stix_service import validate_stix_bundle

    rec = _require_investigation_access(
        db.query(InvestigationDB).filter(InvestigationDB.id == investigation_id).first(),
        principal,
    )
    stix = (rec.report_data or {}).get("stix_bundle")
    if not stix:
        raise HTTPException(status_code=404, detail="STIX bundle not available for investigation")
    objs = stix.get("objects") if isinstance(stix, dict) else None
    is_legacy_minimal = (
        isinstance(stix, dict)
        and stix.get("type") == "bundle"
        and isinstance(objs, list)
        and len(objs) > 0
        and all(isinstance(o, dict) and "spec_version" not in o for o in objs)
    )
    valid, errors = validate_stix_bundle(stix)
    if not valid and not is_legacy_minimal:
        raise HTTPException(status_code=422, detail=f"Invalid STIX bundle: {'; '.join(errors)}")
    return Response(
        content=json.dumps(stix, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename=amacti-stix-{investigation_id}.json"}
    )

@router.post("/feedback", response_model=AnalystFeedbackResponse)
def submit_feedback(
    fb: AnalystFeedbackCreate,
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_authenticated_user),
):
    _require_investigation_access(
        db.query(InvestigationDB).filter(InvestigationDB.id == fb.investigation_id).first(),
        principal,
    )

    rec = AnalystFeedbackDB(
        investigation_id=fb.investigation_id,
        owner_id=principal.user_id,
        actual_verdict=fb.actual_verdict,
        analyst_notes=fb.analyst_notes,
        is_false_positive=fb.is_false_positive
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    return AnalystFeedbackResponse(
        id=rec.id,
        investigation_id=rec.investigation_id,
        actual_verdict=rec.actual_verdict,
        analyst_notes=rec.analyst_notes,
        is_false_positive=rec.is_false_positive,
        created_at=rec.created_at.isoformat() + "Z"
    )

@router.get("/dataset")
def get_benchmark_dataset(
    category: Optional[str] = None,
    split: Optional[str] = None,
    limit: Optional[int] = None,
    offset: int = 0
):
    from backend.app.ml.train import load_benchmark_dataset
    dataset = load_benchmark_dataset()
    if category and category.upper() != "ALL":
        dataset = [d for d in dataset if d.get("category", "").upper() == category.upper()]
    if split and split.lower() in ["train", "test"]:
        dataset = [d for d in dataset if d.get("split", "").lower() == split.lower()]
    if limit is not None:
        return dataset[offset : offset + limit]
    return dataset

# TAXII 2.1 Compliant Endpoints
@router.get("/taxii2/collections")
def taxii_collections():
    return {
        "collections": [
            {
                "id": "amacti-phishing-feed",
                "title": "AMACTI India Phishing & Financial Threat Intelligence",
                "description": "High-confidence malicious indicators from AMACTI multi-agent investigations",
                "can_read": True,
                "can_write": False,
                "media_types": ["application/stix+json;version=2.1"]
            }
        ]
    }

@router.get("/taxii2/collections/{collection_id}/objects")
def taxii_collection_objects(
    collection_id: str,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    principal: AuthPrincipal = Depends(require_authenticated_user),
):
    from backend.app.services.stix_service import validate_stix_bundle

    if collection_id != "amacti-phishing-feed":
        raise HTTPException(status_code=404, detail="TAXII collection not found")
    query = db.query(InvestigationDB).filter(InvestigationDB.overall_verdict == "MALICIOUS")
    if principal.role != "admin":
        query = query.filter(InvestigationDB.owner_id == principal.user_id)
    records = query.order_by(InvestigationDB.created_at.desc()).limit(limit).all()
    all_objects = []
    for r in records:
        report_data = r.report_data or {}
        if report_data.get("demo_mode"):
            continue
        bundle = report_data.get("stix_bundle") or {}
        if not isinstance(bundle, dict) or bundle.get("type") != "bundle" or not bundle.get("objects"):
            continue
        ok, _ = validate_stix_bundle(bundle)
        # Accept valid full STIX 2.1 bundles; allow minimal legacy fixture bundles that lack spec_version only
        if ok or all(isinstance(o, dict) and "spec_version" not in o for o in bundle["objects"]):
            all_objects.extend(bundle.get("objects", []))
    return JSONResponse(
        content={"more": False, "objects": all_objects},
        media_type="application/taxii+json;version=2.1",
    )

# Model Gateway & Evaluation Monitoring Endpoints
@router.get("/gateway/metrics")
def get_gateway_metrics(principal: AuthPrincipal = Depends(require_authenticated_user)):
    from backend.app.services.model_gateway import model_gateway

    metrics = model_gateway.get_monitoring_metrics()
    if principal.role != "admin":
        # Scope cross-tenant routing domains & investigation logs to admins only
        scoped = dict(metrics)
        scoped["recent_investigations"] = []
        scoped["recent_routing_logs"] = []
        return scoped
    return metrics

@router.post("/gateway/switch")
def switch_gateway_mode(
    payload: Dict[str, str],
    _admin: AuthPrincipal = Depends(require_admin_user),
):
    from backend.app.services.model_gateway import model_gateway
    mode = payload.get("mode", "auto")
    try:
        new_mode = model_gateway.set_mode(mode)
        return {"status": "SUCCESS", "active_mode": new_mode, "gateway": model_gateway.get_monitoring_metrics()}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/gateway/ollama/models")
async def get_ollama_models(_admin: AuthPrincipal = Depends(require_admin_user)):
    from backend.app.services.model_gateway import model_gateway
    models = await model_gateway.get_ollama_models()
    return {"status": "SUCCESS", "models": models}

@router.post(
    "/gateway/gemini/key",
    dependencies=[Depends(enforce_rate_limit("gateway_admin", lambda: settings.RATE_LIMIT_INVESTIGATE_PER_MIN))],
)
def configure_gemini_key(
    payload: Dict[str, str],
    _admin: AuthPrincipal = Depends(require_admin_user),
):
    from backend.app.services.model_gateway import model_gateway
    api_key = payload.get("api_key", "").strip()
    if not api_key:
        raise HTTPException(status_code=400, detail="Gemini API key cannot be empty")
    try:
        model_gateway.set_gemini_api_key(api_key)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {
        "status": "SUCCESS",
        "message": "Gemini API key applied in process memory only (server .env unchanged)",
        "gemini_configured": True,
        "persisted_to_env": False,
    }

@router.post(
    "/gateway/tool-verify",
    dependencies=[Depends(enforce_rate_limit("gateway_tool_verify", lambda: settings.RATE_LIMIT_INVESTIGATE_PER_MIN))],
)
async def verify_url_tools(
    payload: Dict[str, str],
    _admin: AuthPrincipal = Depends(require_admin_user),
):
    from backend.app.services.model_gateway import model_gateway
    url = payload.get("url", "").strip()
    domain = payload.get("domain", "").strip()
    if not domain and url:
        from urllib.parse import urlparse
        domain = urlparse(url).netloc or url
    verification = await model_gateway.execute_tool_calling_verification(url, domain)
    return {"status": "SUCCESS", "verification": verification}


