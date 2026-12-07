from typing import List, Dict, Any, Optional, Literal
from pydantic import BaseModel, Field, model_validator
from datetime import datetime, timezone

ProvenanceLabel = Literal["Observed", "Inferred", "Simulated", "Unavailable"]
EvidenceStatus = Literal["completed", "partial", "timed_out", "failed"]

class InvestigationRequest(BaseModel):
    url: str = Field(
        ...,
        min_length=1,
        max_length=2048,
        description="Target URL to investigate",
        examples=["http://sbi-kyc-update-login.xyz/verify"],
    )
    tags: Optional[List[str]] = Field(default=[], max_length=20, description="Optional analyst tags")
    force_live_llm: Optional[bool] = Field(default=False, description="Force real OpenAI call if API key configured")
    demo_mode: bool = Field(default=False, description="When true, allow clearly labeled synthetic demo outputs")
    fixture_source: Optional[str] = Field(default=None, description="Identifier of fixture dataset/file if running from a fixture")
    replay_source: Optional[str] = Field(default=None, description="Identifier of replay archive/trace if replaying prerecorded evidence")
    replay_case_id: Optional[str] = Field(default=None, description="Optional vetted offline replay case ID from offline_replay_eval_v1.json")

class AgentSummary(BaseModel):
    checked: str = ""
    tool_or_source: str = ""
    found: str = ""
    linked_evidence_ids: List[str] = Field(default_factory=list)
    risk_implication: str = ""
    could_not_verify: List[str] = Field(default_factory=list)


class AgentEvidence(BaseModel):
    evidence_id: str = ""
    agent_id: str
    agent_name: str
    source: str = ""
    source_ref: Optional[str] = None
    collected_at: str = ""
    status: EvidenceStatus = "completed"
    verdict: str = "BENIGN"  # BENIGN, SUSPICIOUS, MALICIOUS, UNAVAILABLE
    risk_score: float = 0.0  # 0.0 to 1.0
    confidence: Optional[float] = None  # Calibrated confidence only when supported; None for rule heuristics
    provenance: ProvenanceLabel = "Observed"
    field_provenance: Dict[str, ProvenanceLabel] = Field(default_factory=dict)
    summary: str = ""
    structured_summary: Optional[AgentSummary] = None
    findings: List[str] = []
    raw_metrics: Dict[str, Any] = {}
    execution_time_ms: float = 0.0

    @model_validator(mode="after")
    def _populate_evidence_metadata(self) -> "AgentEvidence":
        if not self.evidence_id:
            self.evidence_id = f"ev:{self.agent_id}"
        if not self.collected_at:
            self.collected_at = datetime.now(timezone.utc).isoformat()
        if self.provenance == "Simulated" and not self.source_ref:
            self.source_ref = f"fixture:synthetic/{self.agent_id}"
        if not self.source:
            if self.source_ref:
                self.source = self.source_ref
            elif self.provenance == "Unavailable":
                self.source = f"unavailable:{self.agent_id}"
            elif self.provenance == "Simulated":
                self.source = f"fixture:synthetic/{self.agent_id}"
            else:
                self.source = f"agent:{self.agent_id}"
        if self.structured_summary is None:
            found_text = "; ".join(self.findings[:2]) if self.findings else "No findings recorded."
            if self.status in ("timed_out", "failed") or self.provenance == "Unavailable":
                risk_imp = f"No adverse risk weight applied ({self.status}, provenance={self.provenance})."
            else:
                risk_imp = f"Reported {self.verdict} signal (raw risk {round(self.risk_score * 100)}/100, provenance={self.provenance})."
            unverified = [
                f"{k} unavailable" for k, prov in self.field_provenance.items() if prov == "Unavailable"
            ]
            if self.provenance == "Unavailable" and not unverified:
                unverified = [f"{self.agent_name} telemetry unavailable"]
            self.structured_summary = AgentSummary(
                checked=f"{self.agent_name} checks",
                tool_or_source=self.source,
                found=found_text,
                linked_evidence_ids=[self.evidence_id],
                risk_implication=risk_imp,
                could_not_verify=unverified,
            )
        elif not self.structured_summary.linked_evidence_ids:
            self.structured_summary.linked_evidence_ids = [self.evidence_id]
        if not self.summary and self.structured_summary:
            s = self.structured_summary
            unver = ", ".join(s.could_not_verify) if s.could_not_verify else "None"
            self.summary = (
                f"Checked: {s.checked}. Source: {s.tool_or_source}. "
                f"Found: {s.found}. Risk impact: {s.risk_implication} "
                f"Unverified: {unver}."
            )
        return self

class DebateTurn(BaseModel):
    speaker: str  # Prosecutor, Defender, Chief Arbiter
    role: str     # Malicious Advocate, Benign Advocate, Verdict Arbiter
    argument: str
    cited_evidence: List[str] = []
    confidence: Optional[float] = None
    provenance: ProvenanceLabel = "Simulated"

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
    provenance: ProvenanceLabel = "Unavailable"

class MitreTechnique(BaseModel):
    id: str
    name: str
    tactic: str
    description: str

class ScoreContribution(BaseModel):
    rule_id: str
    agent_id: Any
    agent_name: str
    supporting_evidence_ids: List[str] = Field(default_factory=list)
    observed_or_derived_value: str
    provenance: ProvenanceLabel = "Unavailable"
    raw_score: int = 0
    weight_pct: float = 0.0
    delta_points: float = 0.0
    signed_delta: str = "+0.0"
    active: bool = True


class ScoreExplanation(BaseModel):
    profile: str
    base_score: float = 0.0
    contributions: List[ScoreContribution] = Field(default_factory=list)
    raw_sum_before_cap: float = 0.0
    cap_range: str = "0..100"
    cap_applied: bool = False
    capped_score: float = 0.0
    rounding_method: str = "round_half_even_int"
    rounding_delta: float = 0.0
    final_score: int = 0
    verdict: str = "INSUFFICIENT_EVIDENCE"
    risk_tier: str = "INSUFFICIENT"
    verdict_thresholds: Dict[str, Any] = Field(default_factory=dict)
    threshold_applied: str = ""


class GatewaySynthesisSummary(BaseModel):
    selected_mode: str = "auto"
    selected_provider: str = "gemini"
    actual_provider: str = "none"
    model_used: str = "Unavailable"
    status: Literal["completed", "degraded", "unavailable"] = "unavailable"
    dispatched: bool = False
    response_status: Optional[str] = None
    provenance: ProvenanceLabel = "Unavailable"
    latency_ms: Optional[float] = None
    ttft_ms: Optional[float] = None
    ttft_measured: bool = False
    usage: Optional[Dict[str, Any]] = None
    cost_usd: Optional[float] = None
    cost_known: bool = False
    failure_reason: Optional[str] = None
    fallback_outcome: str = "no_provider_succeeded"
    outputs_provided: List[str] = Field(default_factory=list)
    affects_verdict: bool = False
    verdict_impact_note: str = "Advisory narrative synthesis only; deterministic Decision Agent weighted rules solely govern risk_score and overall_verdict."
    advisory_verdict: Optional[str] = None
    advisory_risk_score: Optional[int] = None
    summary: str = ""


ExecutionActivityMode = Literal["live", "replay", "simulated"]
GuardrailOutcome = Literal["allow", "block", "review"]


class AgentExecutionTrace(BaseModel):
    span_id: str
    parent_id: str
    agent_id: str
    agent_name: str
    stage: str
    started_at: str
    ended_at: Optional[str] = None
    started_offset_ms: float = 0.0
    ended_offset_ms: float = 0.0
    queue_time_ms: float = 0.0
    duration_ms: float = 0.0
    status: str = "completed"
    provenance: ProvenanceLabel = "Unavailable"
    activity_mode: ExecutionActivityMode = "live"
    input_evidence_ids: List[str] = Field(default_factory=list)
    output_evidence_id: Optional[str] = None
    tool_call_ids: List[str] = Field(default_factory=list)


ToolExecutionKind = Literal["local", "external", "replay", "cache", "skip", "block", "timeout"]


class ToolCallTrace(BaseModel):
    tool_call_id: str
    parent_id: str
    agent_id: str
    agent_name: str
    tool_name: str
    sanitized_input: Dict[str, Any] = Field(default_factory=dict)
    policy_decision: str = "allow"
    execution_kind: ToolExecutionKind = "local"
    started_at: str
    ended_at: Optional[str] = None
    started_offset_ms: float = 0.0
    ended_offset_ms: float = 0.0
    duration_ms: float = 0.0
    attempts: int = 1
    status: str = "completed"
    error_category: Optional[str] = None
    error_summary: Optional[str] = None
    evidence_produced: Optional[str] = None
    activity_mode: ExecutionActivityMode = "live"


class AgentHandoffTrace(BaseModel):
    handoff_id: str
    producer_agent_id: str
    consumer_agent_id: str
    stage: str
    evidence_ids: List[str] = Field(default_factory=list)
    shared_state_keys: List[str] = Field(default_factory=list)
    used_by_downstream: bool = True
    usage_note: str = ""
    timestamp: str


class GuardrailDecisionTrace(BaseModel):
    guardrail_id: str
    parent_id: str
    agent_id: str
    policy_name: str
    policy_version: str
    requested_action: str
    outcome: GuardrailOutcome
    reason_code: str
    dispatched: bool
    sanitized_target: Optional[str] = None
    timestamp: str


class ScoringTrace(BaseModel):
    span_id: str
    parent_id: str
    scorer_version: str = "SCORE_MATRIX_V1"
    scorer_type: str = "deterministic_weighted_rules"
    evidence_used: List[str] = Field(default_factory=list)
    contributions: List[ScoreContribution] = Field(default_factory=list)
    evidence_sufficiency: Dict[str, Any] = Field(default_factory=dict)
    final_verdict: str = "INSUFFICIENT_EVIDENCE"
    final_score: int = 0
    risk_tier: str = "INSUFFICIENT"
    duration_ms: float = 0.0
    started_offset_ms: float = 0.0
    ended_offset_ms: float = 0.0


class ModelAdvisoryTrace(BaseModel):
    span_id: str
    parent_id: str
    selected_provider: str = "gemini"
    actual_provider: str = "none"
    model_id: str = "Unavailable"
    status: str = "unavailable"
    dispatched: bool = False
    response_status: Optional[str] = None
    fallback_outcome: str = "no_provider_succeeded"
    failure_reason: Optional[str] = None
    latency_ms: Optional[float] = None
    ttft_ms: Optional[float] = None
    ttft_measured: bool = False
    prompt_tokens: Optional[int] = None
    completion_tokens: Optional[int] = None
    total_tokens: Optional[int] = None
    cost_usd: Optional[float] = None
    cost_known: bool = False
    affects_verdict: bool = False
    advisory_verdict: Optional[str] = None
    advisory_risk_score: Optional[int] = None
    started_offset_ms: float = 0.0
    ended_offset_ms: float = 0.0


class PersistenceTrace(BaseModel):
    report_saved: Optional[bool] = None
    trace_saved: Optional[bool] = None
    partial_state_saved: bool = False
    error: Optional[str] = None
    saved_at: Optional[str] = None


class InvestigationTrace(BaseModel):
    trace_version: str = "1.0"
    investigation_id: str
    correlation_id: str
    owner_id: Optional[str] = None
    activity_mode: ExecutionActivityMode = "live"
    replay_source: Optional[str] = None
    replay_case_id: Optional[str] = None
    fixture_source: Optional[str] = None
    sanitized_target_url: str
    domain: str
    started_at: str
    ended_at: Optional[str] = None
    elapsed_ms: float = 0.0
    overall_verdict: str = "INSUFFICIENT_EVIDENCE"
    risk_score: int = 0
    risk_tier: str = "INSUFFICIENT"
    evidence_sufficiency: Dict[str, Any] = Field(default_factory=dict)
    agent_executions: List[AgentExecutionTrace] = Field(default_factory=list)
    tool_calls: List[ToolCallTrace] = Field(default_factory=list)
    handoffs: List[AgentHandoffTrace] = Field(default_factory=list)
    guardrails: List[GuardrailDecisionTrace] = Field(default_factory=list)
    scoring: Optional[ScoringTrace] = None
    model_advisory: Optional[ModelAdvisoryTrace] = None
    persistence: PersistenceTrace = Field(default_factory=PersistenceTrace)


class InvestigationReport(BaseModel):
    id: str
    owner_id: Optional[str] = None
    correlation_id: Optional[str] = None
    target_url: str
    domain: str
    created_at: str
    demo_mode: bool = False
    overall_verdict: str  # BENIGN, SUSPICIOUS, MALICIOUS, INSUFFICIENT_EVIDENCE
    risk_score: int       # 0 - 100
    risk_tier: str        # LOW, MEDIUM, HIGH, CRITICAL, INSUFFICIENT
    confidence: float     # Evidence sensor coverage ratio (0.0 - 1.0)
    summary: str
    targeted_brand: Optional[str] = None
    mitre_tactics: List[str] = []
    mitre_techniques: List[MitreTechnique] = []
    provenance_summary: Dict[str, ProvenanceLabel] = Field(default_factory=dict)
    evidence_quality: Optional[Dict[str, Any]] = None
    agent_evidence: Dict[str, AgentEvidence] = {}
    debate_turns: List[DebateTurn] = []
    debate_consensus: str = ""
    threat_graph: ThreatGraphData = ThreatGraphData()
    recommendations: List[str] = []
    stix_bundle: Optional[Dict[str, Any]] = None
    screenshot_data_uri: Optional[str] = None
    decision_matrix: Optional[Dict[str, Any]] = None
    score_explanation: Optional[ScoreExplanation] = None
    agent_attribution: Optional[Dict[str, Any]] = None
    contradictions: List[Dict[str, Any]] = Field(default_factory=list)
    agent_findings: Optional[Dict[str, Any]] = None
    dom_data: Optional[Dict[str, Any]] = None
    gateway_summary: Optional[GatewaySynthesisSummary] = None
    telemetry: Optional[Dict[str, Any]] = None
    trace: Optional[InvestigationTrace] = None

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
