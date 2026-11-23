from typing import TypedDict, Dict, Any, List, Optional
from backend.app.models.schemas import AgentEvidence, InvestigationReport

class InvestigationState(TypedDict):
    investigation_id: str
    target_url: str
    domain: str
    tags: List[str]
    evidence_map: Dict[str, AgentEvidence]
    context: Dict[str, Any]
    current_step: str
    logs: List[str]
    report: Optional[InvestigationReport]
