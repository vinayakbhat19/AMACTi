import logging
from typing import Dict, Any, List, Callable
from langchain_core.tools import StructuredTool
from backend.app.mcp.server import (
    mcp_server,
    mcp_capture_screen_and_dom,
    mcp_analyze_visual_threat,
    mcp_query_domain_whois,
    mcp_resolve_dns_infra,
    mcp_search_reputation,
    mcp_query_mitre_attack,
    mcp_query_episodic_graph,
    mcp_adversarial_debate
)

logger = logging.getLogger("amacti.mcp.client")

class MCPClient:
    def __init__(self):
        self.server = mcp_server
        self._tools_registry: Dict[str, Callable] = {
            "mcp_capture_screen_and_dom": mcp_capture_screen_and_dom,
            "mcp_analyze_visual_threat": mcp_analyze_visual_threat,
            "mcp_query_domain_whois": mcp_query_domain_whois,
            "mcp_resolve_dns_infra": mcp_resolve_dns_infra,
            "mcp_search_reputation": mcp_search_reputation,
            "mcp_query_mitre_attack": mcp_query_mitre_attack,
            "mcp_query_episodic_graph": mcp_query_episodic_graph,
            "mcp_adversarial_debate": mcp_adversarial_debate,
        }

    async def call_tool(self, name: str, arguments: Dict[str, Any]) -> Any:
        """Execute tool call adhering to Model Context Protocol."""
        logger.info(f"MCP Client executing tool: {name} with args: {list(arguments.keys())}")
        if name not in self._tools_registry:
            raise ValueError(f"MCP tool '{name}' is not registered on server '{self.server.name}'")
        fn = self._tools_registry[name]
        return await fn(**arguments)

    def get_langchain_tools(self) -> List[StructuredTool]:
        """Convert MCP tools into LangChain / LangGraph compatible StructuredTool objects."""
        return [
            StructuredTool.from_function(
                coroutine=mcp_capture_screen_and_dom,
                name="mcp_capture_screen_and_dom",
                description="Capture real-time browser screenshot, DOM inputs, and page title using Playwright Chromium."
            ),
            StructuredTool.from_function(
                coroutine=mcp_analyze_visual_threat,
                name="mcp_analyze_visual_threat",
                description="Inspect webpage visual screenshot with GPT-4o Vision for brand spoofing and deceptive credential forms."
            ),
            StructuredTool.from_function(
                coroutine=mcp_query_domain_whois,
                name="mcp_query_domain_whois",
                description="Query WHOIS registration age, registrar, and brand typosquatting edit-distance."
            ),
            StructuredTool.from_function(
                coroutine=mcp_resolve_dns_infra,
                name="mcp_resolve_dns_infra",
                description="Resolve DNS records (A/MX/NS/TXT), verify MX email authentication, and check ASN bulletproof hosting."
            ),
            StructuredTool.from_function(
                coroutine=mcp_search_reputation,
                name="mcp_search_reputation",
                description="Query multi-vendor threat reputation from VirusTotal, AbuseIPDB, and Google Safe Browsing."
            ),
            StructuredTool.from_function(
                coroutine=mcp_query_mitre_attack,
                name="mcp_query_mitre_attack",
                description="Map indicators to MITRE ATT&CK Enterprise TTPs (T1566.002, T1583.001) and threat actor profiles."
            ),
            StructuredTool.from_function(
                coroutine=mcp_query_episodic_graph,
                name="mcp_query_episodic_graph",
                description="Query Neo4j episodic threat memory graph to identify campaign linkages and shared infrastructure."
            ),
            StructuredTool.from_function(
                coroutine=mcp_adversarial_debate,
                name="mcp_adversarial_debate",
                description="Convene adversarial LLM tribunal: Prosecutor vs Defender cross-examination to eliminate false positives."
            ),
        ]

mcp_client = MCPClient()
