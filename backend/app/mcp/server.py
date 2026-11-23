import logging
from typing import Dict, Any, List
from mcp.server.mcpserver import MCPServer
from backend.app.services.browser_service import browser_service
from backend.app.agents.url_agent import UrlAnalysisAgent
from backend.app.agents.domain_agent import DomainIntelAgent
from backend.app.agents.reputation_agent import ReputationAgent
from backend.app.agents.dns_agent import DnsInfrastructureAgent
from backend.app.agents.threat_intel_agent import ThreatIntelAgent
from backend.app.agents.episodic_memory import EpisodicMemoryAgent
from backend.app.agents.debate_agent import DebateVerificationAgent

logger = logging.getLogger("amacti.mcp.server")

# Initialize official MCP Server
mcp_server = MCPServer("AMACTI-ThreatIntel-MCP")

# Re-use core agent analyzers
url_analyzer = UrlAnalysisAgent()
domain_analyzer = DomainIntelAgent()
reputation_analyzer = ReputationAgent()
dns_analyzer = DnsInfrastructureAgent()
threat_analyzer = ThreatIntelAgent()
memory_analyzer = EpisodicMemoryAgent()
debate_analyzer = DebateVerificationAgent()

@mcp_server.tool()
async def mcp_capture_screen_and_dom(url: str) -> Dict[str, Any]:
    """Capture real-time browser screenshot, DOM inputs, and page title using Playwright Chromium."""
    logger.info(f"MCP Tool: mcp_capture_screen_and_dom called for {url}")
    return await browser_service.capture_page_and_dom(url)

@mcp_server.tool()
async def mcp_analyze_visual_threat(data_uri: str, target_url: str, dom_summary: str) -> Dict[str, Any]:
    """Inspect webpage visual screenshot with GPT-4o Vision for brand spoofing and deceptive credential forms."""
    logger.info(f"MCP Tool: mcp_analyze_visual_threat called for {target_url}")
    return await browser_service.analyze_with_gpt4o_vision(data_uri, target_url, {"summary": dom_summary})

@mcp_server.tool()
async def mcp_query_domain_whois(domain: str, url: str = "") -> Dict[str, Any]:
    """Query WHOIS registration age, registrar, and brand typosquatting edit-distance."""
    logger.info(f"MCP Tool: mcp_query_domain_whois called for {domain}")
    ev = await domain_analyzer.run(url or f"http://{domain}", domain)
    return ev.model_dump()

@mcp_server.tool()
async def mcp_resolve_dns_infra(domain: str, url: str = "") -> Dict[str, Any]:
    """Resolve DNS records (A/MX/NS/TXT), verify MX email authentication, and check ASN bulletproof hosting."""
    logger.info(f"MCP Tool: mcp_resolve_dns_infra called for {domain}")
    ev = await dns_analyzer.run(url or f"http://{domain}", domain)
    return ev.model_dump()

@mcp_server.tool()
async def mcp_search_reputation(domain: str, url: str = "") -> Dict[str, Any]:
    """Query multi-vendor threat reputation from VirusTotal, AbuseIPDB, and Google Safe Browsing."""
    logger.info(f"MCP Tool: mcp_search_reputation called for {domain}")
    ev = await reputation_analyzer.run(url or f"http://{domain}", domain)
    return ev.model_dump()

@mcp_server.tool()
async def mcp_query_mitre_attack(domain: str, url: str = "") -> Dict[str, Any]:
    """Map indicators to MITRE ATT&CK Enterprise TTPs (T1566.002, T1583.001) and threat actor profiles."""
    logger.info(f"MCP Tool: mcp_query_mitre_attack called for {domain}")
    ev = await threat_analyzer.run(url or f"http://{domain}", domain)
    return ev.model_dump()

@mcp_server.tool()
async def mcp_query_episodic_graph(domain: str, primary_ip: str = "185.220.101.5", registrar: str = "Offshore") -> Dict[str, Any]:
    """Query Neo4j episodic threat memory graph to identify campaign linkages and shared infrastructure."""
    logger.info(f"MCP Tool: mcp_query_episodic_graph called for {domain}")
    context = {"primary_ip": primary_ip, "registrar": registrar}
    ev = await memory_analyzer.run(f"http://{domain}", domain, context)
    return ev.model_dump()

@mcp_server.tool()
async def mcp_adversarial_debate(domain: str, evidence_summary: str) -> Dict[str, Any]:
    """Convene adversarial LLM tribunal: Prosecutor vs Defender cross-examination to eliminate false positives."""
    logger.info(f"MCP Tool: mcp_adversarial_debate called for {domain}")
    context = {"evidence_map": {"summary": evidence_summary}}
    ev = await debate_analyzer.run(f"http://{domain}", domain, context)
    return ev.model_dump()
