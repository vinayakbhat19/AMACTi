import json
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session
from backend.app.database import get_db
from backend.app.config import settings
from backend.app.models.schemas import (
    InvestigationRequest, InvestigationReport, AnalystFeedbackCreate,
    AnalystFeedbackResponse, SystemStatusResponse
)
from backend.app.models.db_models import InvestigationDB, AnalystFeedbackDB, IndiaCtiDatasetDB
from backend.app.orchestrator.graph import orchestrator
from backend.app.services.retention_service import prune_investigations_and_screenshots, MAX_RETENTION_LIMIT

router = APIRouter()

@router.get("/status", response_model=SystemStatusResponse)
def get_system_status(db: Session = Depends(get_db)):
    inv_count = db.query(InvestigationDB).count()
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

@router.post("/investigate", response_model=InvestigationReport)
async def investigate_url(request: InvestigationRequest, db: Session = Depends(get_db)):
    try:
        report = await orchestrator.run(request)

        # Store in database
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

        # Enforce rolling retention: keep only the latest 15 scans & screenshots (auto-prune older)
        prune_investigations_and_screenshots(db, max_keep=MAX_RETENTION_LIMIT)

        return report
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Investigation failed: {str(e)}")

@router.get("/investigations", response_model=List[Dict[str, Any]])
def list_investigations(limit: int = 15, offset: int = 0, db: Session = Depends(get_db)):
    limit = min(limit, 15)
    records = db.query(InvestigationDB).order_by(InvestigationDB.created_at.desc()).offset(offset).limit(limit).all()
    results = []
    for r in records:
        results.append({
            "id": r.id,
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
def get_investigation(investigation_id: str, db: Session = Depends(get_db)):
    rec = db.query(InvestigationDB).filter(InvestigationDB.id == investigation_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Investigation not found")
    return InvestigationReport(**rec.report_data)

@router.get("/investigations/{investigation_id}/stix")
def export_stix_bundle(investigation_id: str, db: Session = Depends(get_db)):
    rec = db.query(InvestigationDB).filter(InvestigationDB.id == investigation_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Investigation not found")
    stix = rec.report_data.get("stix_bundle")
    return Response(
        content=json.dumps(stix, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename=amacti-stix-{investigation_id}.json"}
    )

@router.post("/feedback", response_model=AnalystFeedbackResponse)
def submit_feedback(fb: AnalystFeedbackCreate, db: Session = Depends(get_db)):
    inv = db.query(InvestigationDB).filter(InvestigationDB.id == fb.investigation_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Investigation not found")

    rec = AnalystFeedbackDB(
        investigation_id=fb.investigation_id,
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
def taxii_collection_objects(collection_id: str, db: Session = Depends(get_db)):
    records = db.query(InvestigationDB).filter(InvestigationDB.overall_verdict == "MALICIOUS").limit(50).all()
    all_objects = []
    for r in records:
        bundle = r.report_data.get("stix_bundle", {})
        all_objects.extend(bundle.get("objects", []))
    return {
        "objects": all_objects
    }

# Model Gateway & Evaluation Monitoring Endpoints
@router.get("/gateway/metrics")
def get_gateway_metrics():
    from backend.app.services.model_gateway import model_gateway
    return model_gateway.get_monitoring_metrics()

@router.post("/gateway/switch")
def switch_gateway_mode(payload: Dict[str, str]):
    from backend.app.services.model_gateway import model_gateway
    mode = payload.get("mode", "auto")
    try:
        new_mode = model_gateway.set_mode(mode)
        return {"status": "SUCCESS", "active_mode": new_mode, "gateway": model_gateway.get_monitoring_metrics()}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/gateway/ollama/models")
async def get_ollama_models():
    from backend.app.services.model_gateway import model_gateway
    models = await model_gateway.get_ollama_models()
    return {"status": "SUCCESS", "models": models}

@router.post("/gateway/gemini/key")
def configure_gemini_key(payload: Dict[str, str]):
    from backend.app.services.model_gateway import model_gateway
    api_key = payload.get("api_key", "").strip()
    if not api_key:
        raise HTTPException(status_code=400, detail="Gemini API key cannot be empty")
    success = model_gateway.set_gemini_api_key(api_key)
    return {"status": "SUCCESS", "message": "Gemini API Key saved and activated", "gemini_configured": True}

@router.post("/gateway/tool-verify")
async def verify_url_tools(payload: Dict[str, str]):
    from backend.app.services.model_gateway import model_gateway
    url = payload.get("url", "").strip()
    domain = payload.get("domain", "").strip()
    if not domain and url:
        from urllib.parse import urlparse
        domain = urlparse(url).netloc or url
    verification = await model_gateway.execute_tool_calling_verification(url, domain)
    return {"status": "SUCCESS", "verification": verification}


