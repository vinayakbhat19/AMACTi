from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field
from datetime import datetime

class InvestigationRequest(BaseModel):
    url: str = Field(..., description="Target URL to investigate", examples=["http://sbi-kyc-update-login.xyz/verify"])
    tags: Optional[List[str]] = Field(default=[], description="Optional analyst tags")
    force_live_llm: Optional[bool] = Field(default=False, description="Force real OpenAI call if API key configured")

class AgentEvidence(BaseModel):
    agent_id: str
    agent_name: str
    verdict: str = "BENIGN"  # BENIGN, SUSPICIOUS, MALICIOUS
    risk_score: float = 0.0  # 0.0 to 1.0
    confidence: float = 0.8  # 0.0 to 1.0
    findings: List[str] = []
    raw_metrics: Dict[str, Any] = {}
    execution_time_ms: float = 0.0

class DebateTurn(BaseModel):
    speaker: str  # Prosecutor, Defender, Chief Arbiter
    role: str     # Malicious Advocate, Benign Advocate, Verdict Arbiter
    argument: str
    cited_evidence: List[str] = []
    confidence: float = 0.85

class GraphNode(BaseModel):
    id: str
    label: str
    type: str  # Domain, IP, Registrar, Campaign, Brand, Investigation
    properties: Dict[str, Any] = {}

class GraphEdge(BaseModel):
    source: str
    target: str
    relationship: str
    properties: Dict[str, Any] = {}

class ThreatGraphData(BaseModel):
    nodes: List[GraphNode] = []
    edges: List[GraphEdge] = []
    matched_campaigns: List[str] = []
    campaign_similarity_score: float = 0.0

class MitreTechnique(BaseModel):
    id: str
    name: str
    tactic: str
    description: str

class InvestigationReport(BaseModel):
    id: str
    target_url: str
    domain: str
    created_at: str
    overall_verdict: str  # BENIGN, SUSPICIOUS, MALICIOUS
    risk_score: int       # 0 - 100
    risk_tier: str        # LOW, MEDIUM, HIGH, CRITICAL
    confidence: float     # 0.0 - 1.0
    summary: str
    targeted_brand: Optional[str] = None
    mitre_tactics: List[str] = []
    mitre_techniques: List[MitreTechnique] = []
    agent_evidence: Dict[str, AgentEvidence] = {}
    debate_turns: List[DebateTurn] = []
    debate_consensus: str = ""
    threat_graph: ThreatGraphData = ThreatGraphData()
    recommendations: List[str] = []
    stix_bundle: Optional[Dict[str, Any]] = None
    screenshot_data_uri: Optional[str] = None
    decision_matrix: Optional[Dict[str, Any]] = None
    agent_findings: Optional[Dict[str, Any]] = None
    dom_data: Optional[Dict[str, Any]] = None

class AnalystFeedbackCreate(BaseModel):
    investigation_id: str
    actual_verdict: str  # BENIGN, MALICIOUS
    analyst_notes: Optional[str] = None
    is_false_positive: bool = False

class AnalystFeedbackResponse(BaseModel):
    id: int
    investigation_id: str
    actual_verdict: str
    analyst_notes: Optional[str]
    is_false_positive: bool
    created_at: str

class SystemStatusResponse(BaseModel):
    status: str
    version: str
    database_connected: bool
    database_type: str
    neo4j_connected: bool
    gemini_configured: bool = False
    openai_configured: bool = False
    active_model: str = "gemini-2.5-flash"
    agents_count: int
    total_investigations: int
