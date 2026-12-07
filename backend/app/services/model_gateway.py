import time
import json
import logging
from typing import Dict, Any, Optional, List
import httpx
from backend.app.config import settings
from backend.app.services.redaction import redact_secrets_in_text

logger = logging.getLogger("amacti.services.model_gateway")

class ModelGatewayService:
    def __init__(self):
        self.mode = settings.MODEL_GATEWAY_MODE  # 'auto', 'gemini', 'local_llm', 'heuristic'
        self.stats = {
            "total_requests": 0,
            "gemini_requests": 0,
            "local_llm_requests": 0,
            "heuristic_requests": 0,
            "fallback_triggers": 0,
            "total_latency_ms": 0.0,
            "last_active_model": None,
            "last_investigation_id": None,
            "gemini_latency_ms": None,
            "gemini_verified": False,
            "last_gemini_status": "unconfigured",
            "local_llm_latency_ms": None,
            "heuristic_latency_ms": None,
            "agent_speeds_ms": {},
            "verdict_outcomes": {},
            "tool_error_count": 0,
            "tool_timeout_count": 0,
            "avg_queue_wait_ms": None,
            "throughput": {
                "urls_per_minute": None,
                "investigations_recorded": 0,
                "avg_investigation_ms": None,
            },
            "recent_investigations": [],
            "logs": []
        }

        # Static synthetic sample fixtures (kept only for the gateway UI regression table)
        self.ground_truth_samples = [
            {"id": 1, "url": "http://sbi-reward-points-claim.xyz/verify", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 96, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 2, "url": "https://secure-login.update-paypal.com/verify", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 92, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 3, "url": "http://paytm-kyc-verify-update.top/login.php", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 94, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 4, "url": "http://claim-amazon-voucher.tk/win", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 88, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 5, "url": "http://192.168.1.105/shell.php?cmd=whoami", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 98, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 6, "url": "http://incometax-refund-gov.in.net/pan-link", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 91, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 7, "url": "http://hdfc-netbanking-login-auth.com/account", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 95, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 8, "url": "http://airtel-5g-upgrade-free.club/sim", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 89, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 9, "url": "http://icici-rewards-card-redeem.online", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 93, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 10, "url": "http://jio-recharge-offer-500.tk/claim", "ground_truth": "MALICIOUS", "predicted": "MALICIOUS", "score": 90, "confidence": None, "latency_ms": None, "result": "TP"},
            {"id": 11, "url": "https://onlinesbi.sbi", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 6, "confidence": None, "latency_ms": None, "result": "TN"},
            {"id": 12, "url": "https://www.paypal.com", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 4, "confidence": None, "latency_ms": None, "result": "TN"},
            {"id": 13, "url": "https://paytm.com", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 5, "confidence": None, "latency_ms": None, "result": "TN"},
            {"id": 14, "url": "https://www.amazon.in", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 5, "confidence": None, "latency_ms": None, "result": "TN"},
            {"id": 15, "url": "https://docs.google.com/document/d/1BxiMVs0XRA5", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 3, "confidence": None, "latency_ms": None, "result": "TN"},
            {"id": 16, "url": "https://incometax.gov.in", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 4, "confidence": None, "latency_ms": None, "result": "TN"},
            {"id": 17, "url": "https://www.hdfcbank.com", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 6, "confidence": None, "latency_ms": None, "result": "TN"},
            {"id": 18, "url": "https://www.airtel.in", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 5, "confidence": None, "latency_ms": None, "result": "TN"},
            {"id": 19, "url": "https://www.icicibank.com", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 7, "confidence": None, "latency_ms": None, "result": "TN"},
            {"id": 20, "url": "https://www.jio.com", "ground_truth": "BENIGN", "predicted": "BENIGN", "score": 4, "confidence": None, "latency_ms": None, "result": "TN"}
        ]

        self.benchmark_metrics = {
            "dataset_name": "Synthetic Regression Sample Fixtures (Static)",
            "samples_evaluated": len(self.ground_truth_samples),
            "accuracy": None,
            "precision": None,
            "recall": None,
            "f1_score": None,
            "specificity": None,
            "roc_auc": None,
            "confusion_matrix": {
                "true_positives": 10,
                "false_positives": 0,
                "true_negatives": 10,
                "false_negatives": 0
            },
            "avg_latency_ms": None,
            "samples": self.ground_truth_samples
        }

    def set_mode(self, mode: str) -> str:
        if mode in ["auto", "gemini", "openrouter", "local_llm", "heuristic"]:
            self.mode = mode
            self._log_event(f"Gateway mode switched to: {mode.upper()}", "SYSTEM", 0)
            return self.mode
        raise ValueError(f"Invalid mode: {mode}")

    def set_gemini_api_key(self, api_key: str) -> bool:
        """Update Gemini API key in process memory only (HTTP writes to .env are disabled)."""
        cleaned = (api_key or "").strip()
        if not cleaned or any(ch in cleaned for ch in ("\r", "\n", "\x00")):
            raise ValueError("Invalid API key format")
        settings.GEMINI_API_KEY = cleaned
        self.stats["gemini_verified"] = False
        self.stats["last_gemini_status"] = "configured_unverified"
        self._log_event("Google Gemini API Key updated in memory (non-persistent)", "Gemini Gateway", 0)
        return True

    async def get_ollama_models(self) -> List[Dict[str, Any]]:
        """Query host Ollama daemon for installed models and tool capabilities."""
        try:
            url = f"{settings.LOCAL_LLM_URL.replace('/v1', '')}/api/tags"
            async with httpx.AsyncClient(timeout=2.0) as client:
                res = await client.get(url)
                if res.status_code == 200:
                    data = res.json()
                    models = data.get("models", [])
                    return [
                        {
                            "name": m.get("name"),
                            "model": m.get("model"),
                            "size_gb": round(m.get("size", 0) / (1024**3), 2),
                            "format": m.get("details", {}).get("format", "gguf"),
                            "family": m.get("details", {}).get("family", "llama"),
                            "parameter_size": m.get("details", {}).get("parameter_size", "8.0B"),
                            "supports_tools": "tools" in m.get("capabilities", [])
                        }
                        for m in models
                    ]
        except Exception as e:
            logger.debug(f"Ollama tags query notice: {e}")
        return []

    def _log_event(
        self,
        detail: str,
        model_used: str,
        latency_ms: float,
        fallback: bool = False,
        investigation_id: Optional[str] = None,
        status: str = "completed",
        failure_reason: Optional[str] = None,
    ):
        log_entry = {
            "timestamp": time.strftime("%H:%M:%S"),
            "investigation_id": investigation_id,
            "model": model_used,
            "detail": redact_secrets_in_text(detail),
            "latency_ms": round(latency_ms, 1),
            "fallback": fallback,
            "status": status,
            "failure_reason": redact_secrets_in_text(failure_reason) if failure_reason else None,
        }
        self.stats["logs"].insert(0, log_entry)
        if len(self.stats["logs"]) > 50:
            self.stats["logs"].pop()

    def record_investigation_telemetry(
        self,
        investigation_id: str,
        total_duration_ms: float,
        agent_timings_ms: Dict[str, float],
        gateway_model: Optional[str] = None,
        gateway_latency_ms: Optional[float] = None,
        gateway_status: Optional[str] = None,
        gateway_failure_reason: Optional[str] = None,
        overall_verdict: Optional[str] = None,
        tool_error_count: int = 0,
        tool_timeout_count: int = 0,
        avg_queue_wait_ms: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Record measured per-investigation trace metrics keyed by investigation_id."""
        clean_total_ms = round(max(float(total_duration_ms or 0.0), 0.0), 2)
        clean_agent_timings = {
            str(agent_id): round(max(float(ms), 0.0), 2)
            for agent_id, ms in (agent_timings_ms or {}).items()
            if ms is not None
        }
        clean_queue_wait = round(max(float(avg_queue_wait_ms), 0.0), 2) if avg_queue_wait_ms is not None else None

        entry = {
            "investigation_id": investigation_id,
            "recorded_at": time.strftime("%H:%M:%S"),
            "total_duration_ms": clean_total_ms,
            "gateway_model": gateway_model or self.stats.get("last_active_model"),
            "gateway_status": gateway_status,
            "gateway_failure_reason": redact_secrets_in_text(gateway_failure_reason) if gateway_failure_reason else None,
            "gateway_latency_ms": round(float(gateway_latency_ms), 2) if gateway_latency_ms is not None else None,
            "overall_verdict": overall_verdict,
            "tool_error_count": int(tool_error_count or 0),
            "tool_timeout_count": int(tool_timeout_count or 0),
            "avg_queue_wait_ms": clean_queue_wait,
            "agent_timings_ms": clean_agent_timings,
        }

        self.stats["last_investigation_id"] = investigation_id
        self.stats["tool_error_count"] += int(tool_error_count or 0)
        self.stats["tool_timeout_count"] += int(tool_timeout_count or 0)
        if overall_verdict:
            outcomes = self.stats.setdefault("verdict_outcomes", {})
            outcomes[overall_verdict] = outcomes.get(overall_verdict, 0) + 1
        self.stats["recent_investigations"].insert(0, entry)
        if len(self.stats["recent_investigations"]) > 25:
            self.stats["recent_investigations"].pop()

        # Recompute rolling average per-agent timings and queue wait across recorded investigations
        sums: Dict[str, float] = {}
        counts: Dict[str, int] = {}
        queue_waits: List[float] = []
        for inv in self.stats["recent_investigations"]:
            if inv.get("avg_queue_wait_ms") is not None:
                queue_waits.append(float(inv["avg_queue_wait_ms"]))
            for agent_id, ms in inv.get("agent_timings_ms", {}).items():
                sums[agent_id] = sums.get(agent_id, 0.0) + float(ms)
                counts[agent_id] = counts.get(agent_id, 0) + 1
        self.stats["agent_speeds_ms"] = {
            agent_id: round(sums[agent_id] / counts[agent_id], 2)
            for agent_id in sums
        }
        self.stats["avg_queue_wait_ms"] = (
            round(sum(queue_waits) / len(queue_waits), 2) if queue_waits else None
        )

        recorded = self.stats["recent_investigations"]
        n_inv = len(recorded)
        avg_inv_ms = sum(float(i["total_duration_ms"]) for i in recorded) / n_inv if n_inv else 0.0
        self.stats["throughput"] = {
            "urls_per_minute": round(60000.0 / avg_inv_ms, 2) if avg_inv_ms > 0 else None,
            "investigations_recorded": n_inv,
            "avg_investigation_ms": round(avg_inv_ms, 2) if n_inv else None,
            "local_llm_tokens_sec": None,
            "gemini_tokens_sec": None,
        }
        logger.info("investigation_trace %s", json.dumps(entry, default=str))
        return entry

    async def execute_tool_calling_verification(self, target_url: str, domain: str) -> Dict[str, Any]:
        """
        Executes syntactic and heuristic verification checks with measured execution latency.
        """
        suite_t0 = time.perf_counter()
        tool_calls = []

        # Tool 1: validate_url_syntax
        step_t0 = time.perf_counter()
        is_ip = any(char.isdigit() for char in domain.replace(".", "")) and domain.replace(".", "").isdigit()
        has_scheme = target_url.startswith("http://") or target_url.startswith("https://")
        url_valid = has_scheme and "." in domain
        tool_calls.append({
            "tool": "check_url_validity",
            "args": {"url": target_url, "domain": domain},
            "status": "VALID" if url_valid else "INVALID_SYNTAX",
            "latency_ms": round((time.perf_counter() - step_t0) * 1000, 3),
            "findings": f"URL syntax: {'Valid' if url_valid else 'Malformed'}; IP host: {is_ip}"
        })

        # Tool 2: inspect_tld_heuristics
        step_t0 = time.perf_counter()
        is_suspicious_tld = any(target_url.endswith(t) or f"{t}/" in target_url for t in [".tk", ".xyz", ".top", ".ml", ".club"])
        tool_calls.append({
            "tool": "tool_query_whois_and_dns",
            "args": {"domain": domain},
            "status": "FLAGGED" if is_suspicious_tld else "CLEAN",
            "latency_ms": round((time.perf_counter() - step_t0) * 1000, 3),
            "findings": "High-risk TLD lexical match (WHOIS age not queried live here)" if is_suspicious_tld else "Standard TLD lexical check passed (WHOIS age not queried live here)"
        })

        # Tool 3: inspect_tls_scheme
        step_t0 = time.perf_counter()
        is_tls = target_url.startswith("https://")
        tool_calls.append({
            "tool": "tool_check_tls_certificate",
            "args": {"domain": domain},
            "status": "VALID_HTTPS" if is_tls else "INSECURE_HTTP",
            "latency_ms": round((time.perf_counter() - step_t0) * 1000, 3),
            "findings": "URL scheme is HTTPS (live TLS handshake not performed here)" if is_tls else "Cleartext HTTP scheme (no TLS)"
        })

        # Tool 4: scan_brand_lure_and_forms
        step_t0 = time.perf_counter()
        has_brand_keyword = any(k in target_url.lower() for k in ["paypal", "amazon", "sbi", "paytm", "login", "verify", "secure", "bank"])
        has_mismatch = has_brand_keyword and not any(legit in domain.lower() for legit in ["paypal.com", "amazon.in", "amazon.com", "onlinesbi.sbi", "paytm.com"])
        tool_calls.append({
            "tool": "tool_scan_phishing_brand_spoof",
            "args": {"url": target_url, "domain": domain},
            "status": "IMPERSONATION_DETECTED" if has_mismatch else "NOMINAL",
            "latency_ms": round((time.perf_counter() - step_t0) * 1000, 3),
            "findings": "Brand/credential keyword mismatch on non-allowlisted domain" if has_mismatch else "No deceptive brand keyword mismatch detected"
        })

        # Tool 5: heuristic_risk_indicator_check
        step_t0 = time.perf_counter()
        is_threat = has_mismatch or is_suspicious_tld or is_ip or "shell.php" in target_url
        tool_calls.append({
            "tool": "tool_query_threat_reputation",
            "args": {"domain": domain},
            "status": "HEURISTIC_FLAGGED" if is_threat else "CLEAN_HEURISTIC",
            "latency_ms": round((time.perf_counter() - step_t0) * 1000, 3),
            "findings": "Lexical/brand/IP risk markers present (no external feed queried here)" if is_threat else "No local heuristic risk markers matched"
        })

        total_tool_time = round((time.perf_counter() - suite_t0) * 1000, 3)

        return {
            "target_url": target_url,
            "domain": domain,
            "overall_tool_validity": "SUSPICIOUS_HEURISTIC" if is_threat else "VERIFIED_SYNTAX",
            "total_tools_called": len(tool_calls),
            "tool_calling_duration_ms": total_tool_time,
            "tool_calls": tool_calls
        }

    async def analyze_threat(
        self,
        target_url: str,
        domain: str,
        evidence_map: Dict[str, Any],
        investigation_id: Optional[str] = None,
        demo_mode: bool = False,
        run_tool_suite: bool = True,
    ) -> Dict[str, Any]:
        """
        Single primary Model Gateway entrypoint with explicit provider/fallback telemetry.
        Outputs advisory synthesis only (affects_verdict=False); deterministic rules govern verdicts.
        """
        self.stats["total_requests"] += 1
        start_time = time.perf_counter()

        tool_call_results = (
            await self.execute_tool_calling_verification(target_url, domain)
            if run_tool_suite
            else None
        )

        selected_mode = self.mode
        selected_provider = (
            "local_llm" if selected_mode == "local_llm"
            else "openrouter" if selected_mode == "openrouter"
            else "heuristic" if selected_mode == "heuristic"
            else "gemini"
        )
        failure_reasons: List[str] = []

        def _attach_meta(
            payload: Dict[str, Any],
            *,
            actual_provider: str,
            status: str,
            fallback_outcome: str,
            elapsed_ms: float,
            failure_reason: Optional[str],
            outputs_provided: List[str],
            dispatched: bool = False,
            response_status: str = "not_dispatched",
        ) -> Dict[str, Any]:
            usage = payload.get("usage")
            cost_usd = payload.get("cost_usd")
            cost_known = bool(payload.get("cost_known", False))
            if not cost_known and actual_provider in ("local_llm", "heuristic", "simulated_demo"):
                cost_usd = 0.0
                cost_known = True
            elif actual_provider == "none":
                cost_usd = None
                cost_known = False

            payload["selected_mode"] = selected_mode
            payload["selected_provider"] = selected_provider
            payload["actual_provider"] = actual_provider
            payload["status"] = status
            payload["dispatched"] = dispatched
            payload["response_status"] = response_status
            payload["failure_reason"] = failure_reason
            payload["fallback_outcome"] = fallback_outcome
            payload["outputs_provided"] = outputs_provided
            payload["affects_verdict"] = False
            payload["confidence"] = None
            payload["tool_verification"] = tool_call_results
            payload["investigation_id"] = investigation_id
            payload["gateway_latency_ms"] = round(elapsed_ms, 2)
            payload["ttft_ms"] = payload.get("ttft_ms")
            payload["ttft_measured"] = bool(payload.get("ttft_measured", False))
            payload["usage"] = usage
            payload["cost_usd"] = cost_usd
            payload["cost_known"] = cost_known
            return payload

        gemini_dispatched = False
        # Mode: Forced Local LLM
        if self.mode == "local_llm":
            res, err = await self._call_local_llm(target_url, domain, evidence_map)
            if res:
                elapsed = (time.perf_counter() - start_time) * 1000
                self.stats["local_llm_requests"] += 1
                self.stats["local_llm_latency_ms"] = round(elapsed, 1)
                self.stats["last_active_model"] = f"Local LLM ({settings.LOCAL_LLM_MODEL})"
                self._record_latency(elapsed)
                self._log_event(
                    f"Primary Ollama {settings.LOCAL_LLM_MODEL} synthesis for {domain}",
                    self.stats["last_active_model"],
                    elapsed,
                    investigation_id=investigation_id,
                    status="completed",
                )
                res.setdefault("provenance", "Inferred")
                return _attach_meta(
                    res,
                    actual_provider="local_llm",
                    status="completed",
                    fallback_outcome="primary_succeeded",
                    elapsed_ms=elapsed,
                    failure_reason=None,
                    outputs_provided=["advisory_summary", "advisory_verdict", "key_iocs"],
                    dispatched=True,
                    response_status="ok",
                )
            if err:
                failure_reasons.append(err)

        # Mode: Forced OpenRouter
        elif self.mode == "openrouter":
            if settings.OPENROUTER_API_KEY:
                res, err = await self._call_openrouter(target_url, domain, evidence_map)
                if res:
                    elapsed = (time.perf_counter() - start_time) * 1000
                    self.stats["last_active_model"] = f"OpenRouter ({settings.OPENROUTER_MODEL})"
                    self._record_latency(elapsed)
                    self._log_event(
                        f"Primary OpenRouter synthesis for {domain}",
                        self.stats["last_active_model"],
                        elapsed,
                        investigation_id=investigation_id,
                        status="completed",
                    )
                    res.setdefault("provenance", "Inferred")
                    return _attach_meta(
                        res,
                        actual_provider="openrouter",
                        status="completed",
                        fallback_outcome="primary_succeeded",
                        elapsed_ms=elapsed,
                        failure_reason=None,
                        outputs_provided=["advisory_summary", "advisory_verdict", "key_iocs"],
                        dispatched=True,
                        response_status="ok",
                    )
                if err:
                    failure_reasons.append(err)
            else:
                failure_reasons.append("OPENROUTER_API_KEY not configured")

        # Mode: Forced Gemini
        elif self.mode == "gemini":
            if settings.GEMINI_API_KEY:
                gemini_dispatched = True
                res, err = await self._call_gemini(target_url, domain, evidence_map)
                if res:
                    elapsed = (time.perf_counter() - start_time) * 1000
                    self.stats["gemini_requests"] += 1
                    self.stats["gemini_latency_ms"] = round(elapsed, 1)
                    self.stats["gemini_verified"] = True
                    self.stats["last_gemini_status"] = "verified"
                    self.stats["last_active_model"] = f"Google Gemini ({settings.GEMINI_MODEL})"
                    self._record_latency(elapsed)
                    self._log_event(
                        f"Primary Gemini synthesis for {domain}",
                        self.stats["last_active_model"],
                        elapsed,
                        investigation_id=investigation_id,
                        status="completed",
                    )
                    res.setdefault("provenance", "Inferred")
                    return _attach_meta(
                        res,
                        actual_provider="gemini",
                        status="completed",
                        fallback_outcome="primary_succeeded",
                        elapsed_ms=elapsed,
                        failure_reason=None,
                        outputs_provided=["advisory_summary", "advisory_verdict", "key_iocs"],
                        dispatched=True,
                        response_status="ok",
                    )
                self.stats["gemini_verified"] = False
                self.stats["last_gemini_status"] = "error"
                if err:
                    failure_reasons.append(err)
            else:
                failure_reasons.append("GEMINI_API_KEY not configured")

        # Mode: Auto (Gemini Primary -> Local LLM Fallback -> Unavailable unless demo_mode)
        elif self.mode == "auto":
            if settings.GEMINI_API_KEY:
                gemini_dispatched = True
                res, err = await self._call_gemini(target_url, domain, evidence_map)
                if res:
                    elapsed = (time.perf_counter() - start_time) * 1000
                    self.stats["gemini_requests"] += 1
                    self.stats["gemini_latency_ms"] = round(elapsed, 1)
                    self.stats["gemini_verified"] = True
                    self.stats["last_gemini_status"] = "verified"
                    self.stats["last_active_model"] = f"Google Gemini ({settings.GEMINI_MODEL})"
                    self._record_latency(elapsed)
                    self._log_event(
                        f"Primary Gemini analysis for {domain}",
                        self.stats["last_active_model"],
                        elapsed,
                        investigation_id=investigation_id,
                        status="completed",
                    )
                    res.setdefault("provenance", "Inferred")
                    return _attach_meta(
                        res,
                        actual_provider="gemini",
                        status="completed",
                        fallback_outcome="primary_succeeded",
                        elapsed_ms=elapsed,
                        failure_reason=None,
                        outputs_provided=["advisory_summary", "advisory_verdict", "key_iocs"],
                        dispatched=True,
                        response_status="ok",
                    )
                self.stats["gemini_verified"] = False
                self.stats["last_gemini_status"] = "error"
                if err:
                    failure_reasons.append(err)
                self.stats["fallback_triggers"] += 1
            else:
                failure_reasons.append("GEMINI_API_KEY not configured")

            local_res, local_err = await self._call_local_llm(target_url, domain, evidence_map)
            if local_res:
                elapsed = (time.perf_counter() - start_time) * 1000
                self.stats["local_llm_requests"] += 1
                self.stats["fallback_triggers"] += 1
                self.stats["local_llm_latency_ms"] = round(elapsed, 1)
                self.stats["last_active_model"] = f"Local LLM Fallback ({settings.LOCAL_LLM_MODEL})"
                self._record_latency(elapsed)
                joined_fail = "; ".join(failure_reasons) if failure_reasons else None
                self._log_event(
                    f"Degraded fallback to Ollama {settings.LOCAL_LLM_MODEL} for {domain}",
                    self.stats["last_active_model"],
                    elapsed,
                    fallback=True,
                    investigation_id=investigation_id,
                    status="degraded",
                    failure_reason=joined_fail,
                )
                local_res.setdefault("provenance", "Inferred")
                return _attach_meta(
                    local_res,
                    actual_provider="local_llm",
                    status="degraded",
                    fallback_outcome="fell_back_to_local_llm",
                    elapsed_ms=elapsed,
                    failure_reason=joined_fail,
                    outputs_provided=["advisory_summary", "advisory_verdict", "key_iocs"],
                    dispatched=True,
                    response_status="ok",
                )
            if local_err:
                failure_reasons.append(local_err)

        # Heuristic mode or explicit Demo Mode only; normal auto/gemini/local_llm returns Unavailable when no LLM runs
        if self.mode == "heuristic" or demo_mode:
            elapsed = (time.perf_counter() - start_time) * 1000
            self.stats["heuristic_requests"] += 1
            self.stats["heuristic_latency_ms"] = round(elapsed, 1)
            is_demo_fallback = demo_mode and self.mode != "heuristic"
            model_name = "Simulated Demo Fixture Model" if is_demo_fallback else "Embedded ML Heuristic Classifier"
            self.stats["last_active_model"] = model_name
            self._record_latency(elapsed)
            joined_fail = "; ".join(failure_reasons) if failure_reasons else None
            status_val = "degraded" if is_demo_fallback else "completed"
            self._log_event(
                f"Evaluated via {model_name} for {domain}",
                model_name,
                elapsed,
                fallback=is_demo_fallback,
                investigation_id=investigation_id,
                status=status_val,
                failure_reason=joined_fail,
            )
            h_res = self._generate_heuristic_score(target_url, domain, evidence_map, demo_mode=demo_mode)
            return _attach_meta(
                h_res,
                actual_provider="simulated_demo" if is_demo_fallback else "heuristic",
                status=status_val,
                fallback_outcome="fell_back_to_demo_fixture" if is_demo_fallback else "heuristic_mode_selected",
                elapsed_ms=elapsed,
                failure_reason=joined_fail,
                outputs_provided=["advisory_summary", "advisory_verdict", "key_iocs"],
                dispatched=gemini_dispatched,
                response_status="heuristic_local" if not gemini_dispatched else "fallback_after_error",
            )

        elapsed = (time.perf_counter() - start_time) * 1000
        joined_fail = "; ".join(failure_reasons) if failure_reasons else "No live LLM provider configured or reachable"
        self.stats["last_active_model"] = "Unavailable"
        self._record_latency(elapsed)
        self._log_event(
            f"Model inference unavailable for {domain} ({joined_fail})",
            "Unavailable",
            elapsed,
            fallback=False,
            investigation_id=investigation_id,
            status="unavailable",
            failure_reason=joined_fail,
        )
        return _attach_meta(
            {
                "risk_score": None,
                "overall_verdict": "UNAVAILABLE",
                "provenance": "Unavailable",
                "summary": f"Model gateway synthesis unavailable ({joined_fail}). Rule-based Decision Agent remains authoritative.",
                "key_iocs": [],
                "model_used": "Unavailable",
                "is_fallback": False,
                "fallback_unavailable": True,
            },
            actual_provider="none",
            status="unavailable",
            fallback_outcome="no_provider_succeeded",
            elapsed_ms=elapsed,
            failure_reason=joined_fail,
            outputs_provided=[],
            dispatched=gemini_dispatched,
            response_status="error" if gemini_dispatched else "not_dispatched",
        )

    def _record_latency(self, elapsed_ms: float):
        self.stats["total_latency_ms"] += elapsed_ms

    async def _call_gemini(self, target_url: str, domain: str, evidence_map: Dict[str, Any]) -> tuple[Optional[Dict[str, Any]], Optional[str]]:
        """Call Google Gemini for advisory threat synthesis."""
        try:
            from langchain_google_genai import ChatGoogleGenerativeAI
            from langchain_core.messages import HumanMessage, SystemMessage

            llm = ChatGoogleGenerativeAI(
                model=settings.GEMINI_MODEL,
                temperature=0.1,
                google_api_key=settings.GEMINI_API_KEY
            )

            prompt = (
                f"You are an Autonomous Cyber Threat Intelligence Agent evaluating target URL: {target_url}\n"
                f"Domain: {domain}\n"
                f"Forensic Evidence Map: {json.dumps(evidence_map, default=str)[:1200]}\n\n"
                "Think step-by-step. Identify all threats: phishing lures, brand mimicry, credential forms, "
                "C2 beacons, obfuscated scripts, and redirect hops.\n"
                "Return JSON with keys: risk_score (0-100), overall_verdict ('MALICIOUS', 'SUSPICIOUS', 'BENIGN'), "
                "summary (clear forensic reasoning), key_iocs (list of strings)."
            )

            response = await llm.ainvoke([
                SystemMessage(content="You are a Lead Cyber Threat Intelligence evaluator. Output JSON only."),
                HumanMessage(content=prompt)
            ])

            raw_content = response.content
            if isinstance(raw_content, list):
                content = "".join(
                    block.get("text", "") if isinstance(block, dict) else str(block)
                    for block in raw_content
                ).strip()
            else:
                content = str(raw_content or "").strip()
            if "```json" in content:
                content = content.split("```json")[1].split("```")[0].strip()
            elif "```" in content:
                content = content.split("```")[1].split("```")[0].strip()

            parsed = json.loads(content)
            parsed["model_used"] = f"Google Gemini ({settings.GEMINI_MODEL})"
            parsed["is_fallback"] = False
            usage_meta = getattr(response, "usage_metadata", None)
            if isinstance(usage_meta, dict):
                p_tok = usage_meta.get("input_tokens") or usage_meta.get("prompt_tokens")
                c_tok = usage_meta.get("output_tokens") or usage_meta.get("completion_tokens")
                t_tok = usage_meta.get("total_tokens")
                parsed["usage"] = {
                    "prompt_tokens": int(p_tok) if p_tok is not None else None,
                    "completion_tokens": int(c_tok) if c_tok is not None else None,
                    "total_tokens": int(t_tok) if t_tok is not None else None,
                }
            # Cost not computed without live billing tier mapping; keep unknown distinct from zero
            parsed["cost_usd"] = None
            parsed["cost_known"] = False
            parsed["ttft_ms"] = None
            parsed["ttft_measured"] = False
            return parsed, None
        except Exception as e:
            err_detail = redact_secrets_in_text(f"{type(e).__name__}: {e}".strip(": "))
            err_msg = f"Gemini error ({err_detail[:120]})"
            logger.debug(err_msg)
            return None, err_msg

    async def _call_openrouter(self, target_url: str, domain: str, evidence_map: Dict[str, Any]) -> tuple[Optional[Dict[str, Any]], Optional[str]]:
        """Call OpenRouter chat completions API for advisory threat synthesis."""
        try:
            url = f"{settings.OPENROUTER_BASE_URL.rstrip('/')}/chat/completions"
            prompt = (
                f"You are an Autonomous Cyber Threat Intelligence Agent evaluating target URL: {target_url}\n"
                f"Domain: {domain}\n"
                f"Telemetry: {json.dumps(evidence_map, default=str)[:900]}\n\n"
                "Return valid JSON only with keys: risk_score (integer 0-100), overall_verdict ('MALICIOUS'/'SUSPICIOUS'/'BENIGN'), "
                "summary (plain-English forensic reasoning), key_iocs (list of strings)."
            )
            payload = {
                "model": settings.OPENROUTER_MODEL,
                "messages": [
                    {"role": "system", "content": "You are a Lead Cyber Threat Intelligence evaluator. Output JSON only."},
                    {"role": "user", "content": prompt},
                ],
                "temperature": 0.1,
                "max_tokens": 300,
                "response_format": {"type": "json_object"},
            }
            headers = {
                "Authorization": f"Bearer {settings.OPENROUTER_API_KEY}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://amacti.local",
                "X-Title": "AMACTI",
            }
            async with httpx.AsyncClient(timeout=14.0) as client:
                resp = await client.post(url, headers=headers, json=payload)
                if resp.status_code != 200:
                    return None, f"OpenRouter HTTP {resp.status_code}"
                data = resp.json()
                content = data["choices"][0]["message"]["content"]
                if "```json" in content:
                    content = content.split("```json")[1].split("```")[0].strip()
                elif "```" in content:
                    content = content.split("```")[1].split("```")[0].strip()
                parsed = json.loads(content)
                parsed["model_used"] = f"OpenRouter ({settings.OPENROUTER_MODEL})"
                parsed["is_fallback"] = False
                raw_usage = data.get("usage")
                if isinstance(raw_usage, dict):
                    p_tok = raw_usage.get("prompt_tokens")
                    c_tok = raw_usage.get("completion_tokens")
                    t_tok = raw_usage.get("total_tokens")
                    parsed["usage"] = {
                        "prompt_tokens": int(p_tok) if p_tok is not None else None,
                        "completion_tokens": int(c_tok) if c_tok is not None else None,
                        "total_tokens": int(t_tok) if t_tok is not None else None,
                    }
                    raw_cost = raw_usage.get("cost")
                    if isinstance(raw_cost, (int, float)):
                        parsed["cost_usd"] = round(float(raw_cost), 8)
                        parsed["cost_known"] = True
                    else:
                        parsed["cost_usd"] = None
                        parsed["cost_known"] = False
                else:
                    parsed["cost_usd"] = None
                    parsed["cost_known"] = False
                parsed["ttft_ms"] = None
                parsed["ttft_measured"] = False
                return parsed, None
        except Exception as e:
            err_detail = redact_secrets_in_text(f"{type(e).__name__}: {e}".strip(": "))
            err_msg = f"OpenRouter error ({err_detail[:120]})"
            logger.debug(err_msg)
            return None, err_msg

    async def _call_local_llm(self, target_url: str, domain: str, evidence_map: Dict[str, Any]) -> tuple[Optional[Dict[str, Any]], Optional[str]]:
        """Call Local LLM via Ollama for advisory fallback reasoning."""
        try:
            url = f"{settings.LOCAL_LLM_URL.rstrip('/')}/chat/completions"
            prompt = (
                f"You are an Autonomous Cyber Threat Intelligence Agent. Evaluate target URL: {target_url}\n"
                f"Domain: {domain}\n"
                f"Telemetry: {json.dumps(evidence_map, default=str)[:900]}\n\n"
                "Think carefully. Identify all threats: brand impersonation, deceptive login inputs, domain anomalies, and evasion tactics.\n"
                "Return valid JSON only with keys: risk_score (integer 0-100), overall_verdict ('MALICIOUS'/'SUSPICIOUS'/'BENIGN'), "
                "summary (detailed plain-English explanation), key_iocs (list of strings)."
            )

            payload = {
                "model": settings.LOCAL_LLM_MODEL,
                "messages": [
                    {"role": "system", "content": "You are a cyber threat intelligence analyzer. Return valid JSON only."},
                    {"role": "user", "content": prompt}
                ],
                "temperature": 0.1,
                "max_tokens": 260,
                "response_format": {"type": "json_object"},
            }

            async with httpx.AsyncClient(timeout=14.0) as client:
                resp = await client.post(url, json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    content = data["choices"][0]["message"]["content"]
                    if "```json" in content:
                        content = content.split("```json")[1].split("```")[0].strip()
                    elif "```" in content:
                        content = content.split("```")[1].split("```")[0].strip()
                    parsed = json.loads(content)
                    parsed["model_used"] = f"Local LLM ({settings.LOCAL_LLM_MODEL})"
                    parsed["is_fallback"] = True
                    raw_usage = data.get("usage")
                    if isinstance(raw_usage, dict):
                        p_tok = raw_usage.get("prompt_tokens")
                        c_tok = raw_usage.get("completion_tokens")
                        t_tok = raw_usage.get("total_tokens")
                        parsed["usage"] = {
                            "prompt_tokens": int(p_tok) if p_tok is not None else None,
                            "completion_tokens": int(c_tok) if c_tok is not None else None,
                            "total_tokens": int(t_tok) if t_tok is not None else None,
                        }
                    parsed["cost_usd"] = 0.0
                    parsed["cost_known"] = True
                    parsed["ttft_ms"] = None
                    parsed["ttft_measured"] = False
                    return parsed, None
                return None, f"Local LLM HTTP {resp.status_code}"
        except Exception as e:
            err_detail = redact_secrets_in_text(f"{type(e).__name__}: {e}".strip(": "))
            err_msg = f"Local LLM unavailable ({err_detail[:120]})"
            logger.debug(err_msg)
            return None, err_msg

    def _generate_heuristic_score(
        self,
        target_url: str,
        domain: str,
        evidence_map: Dict[str, Any],
        demo_mode: bool = False
    ) -> Dict[str, Any]:
        """Local heuristic evaluation when explicitly configured in heuristic mode or demo_mode."""
        is_threat = any(k in target_url.lower() for k in ["paypal", "amazon", "login", "verify", "kyc", "reward", "refund", ".tk", ".xyz", ".top"])
        is_gov_or_bank = any(b in domain.lower() for b in ["sbi", "paytm", "incometax", "gov", "bank"])

        score = 88 if (is_threat and is_gov_or_bank) else (65 if is_threat else 15)
        verdict = "MALICIOUS" if score >= 80 else ("SUSPICIOUS" if score >= 45 else "BENIGN")
        provenance = "Simulated" if demo_mode else "Inferred"

        return {
            "risk_score": score,
            "overall_verdict": verdict,
            "confidence": None,
            "provenance": provenance,
            "summary": f"{'[SIMULATED DEMO] ' if demo_mode else ''}Rule-based gateway evaluation of {domain}: {verdict} profile from lexical patterns.",
            "key_iocs": ["brand-spoof", "cred-harvest"] if score >= 80 else [],
            "model_used": "Simulated Demo Fixture Model" if (demo_mode and self.mode != "heuristic") else "Embedded ML Heuristic Classifier",
            "is_fallback": self.mode != "heuristic"
        }

    def get_monitoring_metrics(self) -> Dict[str, Any]:
        """Return measured gateway status, routing statistics, and investigation-linked logs."""
        total = self.stats["total_requests"]
        avg_lat = round(self.stats["total_latency_ms"] / total, 2) if total > 0 else None
        fallback_rate = round((self.stats["fallback_triggers"] / total) * 100, 1) if total > 0 else None

        gemini_configured = bool(settings.GEMINI_API_KEY)
        gemini_verified = bool(gemini_configured and self.stats.get("gemini_verified"))
        gemini_status = (
            "verified" if gemini_verified
            else ("error" if (gemini_configured and self.stats.get("last_gemini_status") == "error")
                  else ("configured_unverified" if gemini_configured else "unconfigured"))
        )

        return {
            "mode": self.mode,
            "primary_model": f"Google Gemini ({settings.GEMINI_MODEL})",
            "fallback_model": f"Local LLM ({settings.LOCAL_LLM_MODEL} @ {settings.LOCAL_LLM_URL})",
            "gemini_available": gemini_configured,
            "gemini_configured": gemini_configured,
            "gemini_verified": gemini_verified,
            "gemini_status": gemini_status,
            "stats": {
                "total_requests": total,
                "gemini_requests": self.stats["gemini_requests"],
                "local_llm_requests": self.stats["local_llm_requests"],
                "heuristic_requests": self.stats["heuristic_requests"],
                "fallback_triggers": self.stats["fallback_triggers"],
                "fallback_rate_pct": fallback_rate,
                "avg_latency_ms": avg_lat,
                "last_active_model": self.stats["last_active_model"],
                "last_investigation_id": self.stats["last_investigation_id"],
                "gemini_latency_ms": self.stats["gemini_latency_ms"],
                "local_llm_latency_ms": self.stats["local_llm_latency_ms"],
                "heuristic_latency_ms": self.stats["heuristic_latency_ms"],
                "agent_speeds_ms": self.stats["agent_speeds_ms"],
                "verdict_outcomes": self.stats.get("verdict_outcomes", {}),
                "tool_error_count": self.stats.get("tool_error_count", 0),
                "tool_timeout_count": self.stats.get("tool_timeout_count", 0),
                "avg_queue_wait_ms": self.stats.get("avg_queue_wait_ms"),
                "throughput": self.stats["throughput"]
            },
            "evaluation_benchmark": self.benchmark_metrics,
            "recent_investigations": self.stats["recent_investigations"][:15],
            "recent_routing_logs": self.stats["logs"][:15]
        }

model_gateway = ModelGatewayService()
