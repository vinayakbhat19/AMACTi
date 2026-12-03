import logging
from typing import Dict, Any, List
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import AgentEvidence, ThreatGraphData, GraphNode, GraphEdge
from backend.app.config import settings

logger = logging.getLogger("amacti.episodic_memory")

class EpisodicMemoryAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            agent_id="episodic_memory",
            agent_name="Episodic Memory & Threat Graph Agent (★ Novel)",
            default_source="store:neo4j_episodic_graph"
        )
        self._neo4j_driver = None
        self._init_neo4j()

    def _init_neo4j(self):
        try:
            from neo4j import GraphDatabase
            self._neo4j_driver = GraphDatabase.driver(
                settings.NEO4J_URI,
                auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD)
            )
            self._neo4j_driver.verify_connectivity()
            logger.info("Connected to Neo4j graph database successfully.")
        except Exception as e:
            logger.info(f"Neo4j not active or unreachable ({e}). Using embedded local memory graph store.")
            self._neo4j_driver = None

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        findings: List[str] = []
        risk_points = 0.0

        demo_mode = bool(context.get("demo_mode", False))
        clean_domain = domain.lower().split(":")[0]
        primary_ip = context.get("primary_ip")
        registrar = context.get("registrar")
        impersonated_brand = context.get("impersonated_brand")

        is_known_benign = any(clean_domain.endswith(d) for d in [
            "google.com", "google.co.in", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com",
            "icicibank.com", "github.com", "microsoft.com", "gov.in", "nic.in"
        ])

        nodes: List[GraphNode] = []
        edges: List[GraphEdge] = []
        matched_campaigns: List[str] = []
        similarity_score = 0.0
        provenance = "Unavailable"

        if not demo_mode:
            # Neo4j historical graph is not wired for recall in live runs when driver is inactive
            nodes.append(
                GraphNode(
                    id=clean_domain,
                    label=clean_domain,
                    type="Domain",
                    properties={"status": "Current Investigation Only", "graph_store": "Unavailable"}
                )
            )
            if primary_ip and primary_ip != "0.0.0.0":
                nodes.append(
                    GraphNode(
                        id=primary_ip,
                        label=primary_ip,
                        type="IP",
                        properties={"source": "DNS Probe (Observed)"}
                    )
                )
                edges.append(GraphEdge(source=clean_domain, target=primary_ip, relationship="RESOLVES_TO"))

            findings.append("Historical threat graph unavailable (Neo4j database disconnected); no campaign correlation performed.")
            threat_graph = ThreatGraphData(
                nodes=nodes,
                edges=edges,
                matched_campaigns=[],
                campaign_similarity_score=0.0,
                provenance="Unavailable"
            )
            return AgentEvidence(
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                verdict="UNAVAILABLE",
                risk_score=0.0,
                confidence=None,
                provenance="Unavailable",
                field_provenance={"neo4j_history": "Unavailable", "current_nodes": "Observed" if primary_ip else "Unavailable"},
                findings=findings,
                raw_metrics={
                    "matched_campaigns": [],
                    "similarity_score": 0.0,
                    "node_count": len(nodes),
                    "edge_count": len(edges),
                    "graph_data": threat_graph.model_dump()
                }
            )

        # Explicit Demo Mode: clearly labeled synthetic campaign graph
        provenance = "Simulated"
        primary_ip = primary_ip or "185.220.101.5"
        registrar = registrar or "Simulated Privacy Registrar (Demo)"

        if is_known_benign:
            nodes.append(GraphNode(id=clean_domain, label=clean_domain, type="Domain", properties={"status": "Trusted (Demo)"}))
            nodes.append(GraphNode(id="trusted_net", label="Enterprise Infrastructure (Demo)", type="Campaign", properties={"category": "Benign"}))
            edges.append(GraphEdge(source=clean_domain, target="trusted_net", relationship="PART_OF_CAMPAIGN"))
            findings.append("[SIMULATED DEMO] Episodic Graph: Synthetic benign baseline match.")
            risk_points = 0.01
        else:
            is_phish = any(w in target_url.lower() for w in [
                "sbi", "upi", "paytm", "kyc", "otp", "verify", "update", "refund", "claim", "bank",
                "paypal", "amazon", "apple", "netflix", "microsoft", "secure", "login", "signin"
            ])

            is_nxdomain = primary_ip == "0.0.0.0" or "NXDOMAIN" in registrar or "UNREGISTERED" in registrar

            brand_target = impersonated_brand or (
                "PayPal Inc" if "paypal" in target_url.lower()
                else "Amazon Inc" if "amazon" in target_url.lower()
                else "State Bank of India" if "sbi" in target_url.lower()
                else None
            )

            if is_nxdomain and not brand_target:
                nodes.extend([
                    GraphNode(id=clean_domain, label=clean_domain, type="Domain", properties={"risk": "HIGH", "status": "NXDOMAIN Ghost Host"}),
                    GraphNode(id="nxdomain_dns", label="DNS A/AAAA: None (NXDOMAIN)", type="Infrastructure", properties={"status": "UNRESOLVED"}),
                    GraphNode(id="unregistered_whois", label="WHOIS: No Delegation", type="Registrar", properties={"status": "INACTIVE"}),
                    GraphNode(id="orphan_actor", label="Threat Actor: Uncorrelated Typo/Disposable Lure (Demo)", type="ThreatActor", properties={"attribution": "Zero Known Threat Mesh"})
                ])
                edges.extend([
                    GraphEdge(source=clean_domain, target="nxdomain_dns", relationship="FAILED_RESOLUTION"),
                    GraphEdge(source=clean_domain, target="unregistered_whois", relationship="LACKS_REGISTRATION"),
                    GraphEdge(source=clean_domain, target="orphan_actor", relationship="POTENTIAL_SINKHOLE")
                ])
                findings.append("[SIMULATED DEMO] Synthetic ghost-domain graph.")
                similarity_score = 0.0
                risk_points = 0.65
            elif is_phish or brand_target:
                if "paypal" in target_url.lower():
                    campaign_name = "Global-PayPal-Credential-Harvest-Mesh (Demo)"
                    actor_name = "UNC-PhishGroup-PayPal (Demo)"
                    matched_campaigns.extend([campaign_name, "FinPhish-Global-Cluster (Demo)"])
                elif "amazon" in target_url.lower():
                    campaign_name = "Amazon-Prime-Lure-Wave (Demo)"
                    actor_name = "UNC-RetailScam-Cluster (Demo)"
                    matched_campaigns.extend([campaign_name, "Ad-Fraud-Ring-02 (Demo)"])
                else:
                    campaign_name = "Operation Fake-UPI-Harvest-2026 (Demo)"
                    actor_name = "UNC-FinPhish-India (Demo)"
                    matched_campaigns.extend([campaign_name, "FinPhish-India-Ring-04 (Demo)"])

                similarity_score = 0.92
                findings.append(f"[SIMULATED DEMO] Synthetic campaign overlap ({int(similarity_score * 100)}%) with '{campaign_name}'.")
                risk_points = 0.90

                nodes.extend([
                    GraphNode(id=clean_domain, label=clean_domain, type="Domain", properties={"risk": "High", "target": brand_target or "Generic", "provenance": "Simulated"}),
                    GraphNode(id=primary_ip if not is_nxdomain else "DNS A/AAAA: NXDOMAIN", label=primary_ip if not is_nxdomain else "DNS A/AAAA: None (NXDOMAIN)", type="IP" if not is_nxdomain else "Infrastructure", properties={"asn": context.get("asn") or "Unassigned"}),
                    GraphNode(id=registrar, label=registrar, type="Registrar", properties={"privacy": "Simulated"}),
                    GraphNode(id=campaign_name, label=campaign_name, type="Campaign", properties={"mode": "Demo"}),
                    GraphNode(id=actor_name, label=actor_name, type="ThreatActor", properties={"mode": "Demo"}),
                    GraphNode(id=brand_target or "Target Brand Asset", label=brand_target or "Target Brand Asset", type="Brand", properties={"impersonated": "TRUE"})
                ])

                edges.extend([
                    GraphEdge(source=clean_domain, target=primary_ip if not is_nxdomain else "DNS A/AAAA: NXDOMAIN", relationship="RESOLVES_TO" if not is_nxdomain else "FAILED_RESOLUTION"),
                    GraphEdge(source=clean_domain, target=registrar, relationship="REGISTERED_WITH"),
                    GraphEdge(source=clean_domain, target=brand_target or "Target Brand Asset", relationship="IMPERSONATES"),
                    GraphEdge(source=clean_domain, target=campaign_name, relationship="PART_OF_CAMPAIGN"),
                    GraphEdge(source=campaign_name, target=actor_name, relationship="ATTRIBUTED_TO")
                ])
            else:
                nodes.append(GraphNode(id=clean_domain, label=clean_domain, type="Domain", properties={"status": "Uncorrelated (Demo)"}))
                findings.append("[SIMULATED DEMO] First encounter placeholder graph.")
                risk_points = 0.25

        threat_graph = ThreatGraphData(
            nodes=nodes,
            edges=edges,
            matched_campaigns=matched_campaigns,
            campaign_similarity_score=similarity_score,
            provenance=provenance
        )

        normalized_risk = min(1.0, max(0.0, risk_points))
        if normalized_risk >= 0.65:
            verdict = "MALICIOUS"
        elif normalized_risk >= 0.35:
            verdict = "SUSPICIOUS"
        else:
            verdict = "BENIGN"

        return AgentEvidence(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            verdict=verdict,
            risk_score=round(normalized_risk, 3),
            confidence=None,
            provenance=provenance,
            field_provenance={"neo4j_history": "Simulated"},
            findings=findings,
            raw_metrics={
                "matched_campaigns": matched_campaigns,
                "similarity_score": similarity_score,
                "node_count": len(nodes),
                "edge_count": len(edges),
                "graph_data": threat_graph.model_dump()
            }
        )
