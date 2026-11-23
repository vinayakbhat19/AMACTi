import json
import logging
from typing import Dict, Any, List, Optional, Callable
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage, ToolMessage
from backend.app.config import settings
from backend.app.mcp.client import mcp_client

logger = logging.getLogger("amacti.agents.llm_agent")

class LLMAgenticInvestigator:
    def __init__(self):
        self.mcp_client = mcp_client
        self.tools = mcp_client.get_langchain_tools()

    async def run_investigation(
        self,
        target_url: str,
        domain: str,
        status_callback: Optional[Callable[[Dict[str, Any]], Any]] = None
    ) -> Dict[str, Any]:
        """Execute autonomous agentic investigation with tool calling and visual screen capture."""

        async def emit(step: str, agent: str, message: str, progress: int, payload: Any = None):
            if status_callback:
                try:
                    await status_callback({
                        "step": step,
                        "agent": agent,
                        "message": message,
                        "progress": progress,
                        "payload": payload
                    })
                except Exception as e:
                    logger.warning(f"Status callback failed: {e}")

        # Check if live Gemini model key is active
        active_llm = None
        model_name = ""

        if settings.GEMINI_API_KEY:
            try:
                from langchain_google_genai import ChatGoogleGenerativeAI
                active_llm = ChatGoogleGenerativeAI(model=settings.GEMINI_MODEL, temperature=0.1, google_api_key=settings.GEMINI_API_KEY)
                model_name = f"Google Gemini ({settings.GEMINI_MODEL})"
            except Exception as e:
                logger.warning(f"Could not load Gemini LLM: {e}")
        elif settings.OPENAI_API_KEY:
            try:
                from langchain_openai import ChatOpenAI
                active_llm = ChatOpenAI(model=settings.OPENAI_MODEL, temperature=0.1, api_key=settings.OPENAI_API_KEY)
                model_name = f"OpenAI ({settings.OPENAI_MODEL})"
            except Exception as e:
                logger.warning(f"Could not load OpenAI LLM: {e}")

        if active_llm:
            try:
                llm_with_tools = active_llm.bind_tools(self.tools)

                system_prompt = (
                    "You are AMACTI, an Autonomous Lead Cyber Threat Intelligence Agent. "
                    "You investigate suspicious URLs and domains using parallel tool calls. "
                    "You must call `mcp_capture_screen_and_dom` to fetch a real-time browser screen capture, "
                    "call `mcp_query_domain_whois`, `mcp_resolve_dns_infra`, and `mcp_search_reputation`. "
                    "Then call `mcp_analyze_visual_threat` with the captured screenshot, `mcp_query_episodic_graph`, "
                    "and `mcp_adversarial_debate`."
                )

                messages = [
                    SystemMessage(content=system_prompt),
                    HumanMessage(content=f"Investigate target URL: {target_url} (Domain: {domain})")
                ]

                await emit("LLM_REASONING", model_name, "Analyzing target URL and planning MCP tool calls...", 15)
                ai_msg = await llm_with_tools.ainvoke(messages)
                messages.append(ai_msg)

                collected_results = {}
                screenshot_data = {}

                # If LLM triggered tool calls
                if ai_msg.tool_calls:
                    for tc in ai_msg.tool_calls:
                        t_name = tc["name"]
                        t_args = tc["args"]
                        await emit("TOOL_CALL", model_name, f"Invoking MCP tool: {t_name}", 40, {"tool": t_name, "args": t_args})

                        t_res = await self.mcp_client.call_tool(t_name, t_args)
                        collected_results[t_name] = t_res
                        if t_name == "mcp_capture_screen_and_dom":
                            screenshot_data = t_res

                        messages.append(ToolMessage(tool_call_id=tc["id"], content=json.dumps(t_res)))

                    # Follow-up turn
                    await emit("LLM_EVALUATION", model_name, "Processing visual screenshot and telemetry tool outputs...", 80)
                    final_ai_msg = await active_llm.ainvoke(messages)
                    collected_results["agent_reasoning"] = final_ai_msg.content

                return {
                    "is_live_llm": True,
                    "model": model_name,
                    "collected_results": collected_results,
                    "screenshot_data": screenshot_data
                }
            except Exception as e:
                logger.warning(f"{model_name} execution failed ({e}), switching to autonomous agentic dispatcher.")

        # Autonomous Agentic Tool-Calling Dispatcher (Executes real Playwright screen capture and real MCP tools)
        return await self._run_autonomous_tool_dispatcher(target_url, domain, emit)

    async def _run_autonomous_tool_dispatcher(
        self,
        target_url: str,
        domain: str,
        emit: Callable
    ) -> Dict[str, Any]:
        collected_results = {}

        # 1. Real-time Screen Capture & DOM via Playwright
        await emit("MCP_TOOL_CALL", "Agentic Lead", f"Invoking MCP: mcp_capture_screen_and_dom for {target_url}...", 20)
        screen_res = await self.mcp_client.call_tool("mcp_capture_screen_and_dom", {"url": target_url})
        collected_results["mcp_capture_screen_and_dom"] = screen_res
        await emit("SCREEN_CAPTURED", "Playwright Headless Browser", "Real-time viewport rendered and screenshot encoded.", 35, {"has_image": bool(screen_res.get("data_uri"))})

        # 2. Parallel Infrastructure Recon Tools
        await emit("MCP_TOOL_CALL", "Agentic Lead", "Invoking MCP tools: whois, dns_infra, and reputation...", 45)
        whois_res = await self.mcp_client.call_tool("mcp_query_domain_whois", {"domain": domain, "url": target_url})
        dns_res = await self.mcp_client.call_tool("mcp_resolve_dns_infra", {"domain": domain, "url": target_url})
        rep_res = await self.mcp_client.call_tool("mcp_search_reputation", {"domain": domain, "url": target_url})

        collected_results["mcp_query_domain_whois"] = whois_res
        collected_results["mcp_resolve_dns_infra"] = dns_res
        collected_results["mcp_search_reputation"] = rep_res

        # 3. GPT-4o Visual Threat Inspection on the real screenshot
        await emit("MCP_TOOL_CALL", "Agentic Lead", "Invoking MCP: mcp_analyze_visual_threat on captured screen...", 60)
        vis_res = await self.mcp_client.call_tool("mcp_analyze_visual_threat", {
            "data_uri": screen_res.get("data_uri", ""),
            "target_url": target_url,
            "dom_summary": str(screen_res.get("dom_data", {}))
        })
        collected_results["mcp_analyze_visual_threat"] = vis_res

        # 4. Episodic Graph Recall & MITRE TTPs
        await emit("MCP_TOOL_CALL", "Agentic Lead", "Invoking MCP: mcp_query_episodic_graph & mitre_attack...", 75)
        primary_ip = dns_res.get("raw_metrics", {}).get("primary_ip", "185.220.101.5")
        registrar = whois_res.get("raw_metrics", {}).get("registrar", "Offshore")

        graph_res = await self.mcp_client.call_tool("mcp_query_episodic_graph", {
            "domain": domain,
            "primary_ip": primary_ip,
            "registrar": registrar
        })
        mitre_res = await self.mcp_client.call_tool("mcp_query_mitre_attack", {"domain": domain, "url": target_url})

        collected_results["mcp_query_episodic_graph"] = graph_res
        collected_results["mcp_query_mitre_attack"] = mitre_res

        # 5. Adversarial Tribunal Debate
        await emit("MCP_TOOL_CALL", "Agentic Lead", "Invoking MCP: mcp_adversarial_debate tribunal...", 88)
        debate_res = await self.mcp_client.call_tool("mcp_adversarial_debate", {
            "domain": domain,
            "evidence_summary": str(vis_res)
        })
        collected_results["mcp_adversarial_debate"] = debate_res

        return {
            "is_live_llm": False,
            "model": "AMACTI Agentic Engine + Tool Calling",
            "collected_results": collected_results,
            "screenshot_data": screen_res
        }

llm_investigator = LLMAgenticInvestigator()
