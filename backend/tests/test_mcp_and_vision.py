import pytest
import os
from backend.app.mcp.server import mcp_server
from backend.app.mcp.client import mcp_client
from backend.app.services.browser_service import browser_service
from backend.app.agents.llm_agent import llm_investigator

@pytest.mark.asyncio
async def test_mcp_server_and_tools():
    # Verify MCP server name and tool registry
    assert mcp_server.name == "AMACTI-ThreatIntel-MCP"
    tools = mcp_client.get_langchain_tools()
    tool_names = [t.name for t in tools]
    assert "mcp_capture_screen_and_dom" in tool_names
    assert "mcp_query_domain_whois" in tool_names
    assert "mcp_resolve_dns_infra" in tool_names
    assert "mcp_adversarial_debate" in tool_names

    # Test calling an MCP tool through the MCP Client
    whois_res = await mcp_client.call_tool("mcp_query_domain_whois", {"domain": "onlinesbi.sbi"})
    assert whois_res is not None
    assert whois_res["verdict"] == "BENIGN"

@pytest.mark.asyncio
async def test_realtime_screen_capture_and_vision():
    # Test real-time visual viewport capture
    res = await browser_service.capture_page_and_dom("http://sbi-reward-points-claim.xyz/verify", "test_screen")
    assert res is not None
    assert "data_uri" in res
    assert res["data_uri"].startswith("data:image/png;base64,")
    assert os.path.exists(res["screenshot_path"])

    # Test GPT-4o vision analysis
    vis_eval = await browser_service.analyze_with_gpt4o_vision(
        res["data_uri"],
        "http://sbi-reward-points-claim.xyz/verify",
        res["dom_data"]
    )
    assert vis_eval is not None
    assert vis_eval["risk_score"] >= 0.70
    assert "State Bank of India" in vis_eval["brand_detected"] or "SBI" in vis_eval["brand_detected"]

@pytest.mark.asyncio
async def test_llm_agentic_tool_calling():
    events = []
    async def callback(e):
        events.append(e)

    result = await llm_investigator.run_investigation("http://paytm-kyc-verify-update.top/login.php", "paytm-kyc-verify-update.top", status_callback=callback)
    assert result is not None
    assert len(events) >= 3
    assert "mcp_capture_screen_and_dom" in result["collected_results"]
    assert "mcp_query_domain_whois" in result["collected_results"]
