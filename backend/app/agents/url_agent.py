import re
import math
from urllib.parse import urlparse
from typing import Dict, Any, List
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import AgentEvidence

class UrlAnalysisAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            agent_id="url_analysis",
            agent_name="URL Structure & Lexical Analysis Agent",
            default_source="sensor:url_lexical_analyzer"
        )
        self.suspicious_tlds = {
            "xyz", "top", "tk", "ml", "cf", "gq", "buzz", "club", "icu",
            "work", "cn", "pw", "cc", "live", "online", "fit", "rest", "cam"
        }
        self.target_keywords = [
            "sbi", "yono", "hdfc", "icici", "axis", "pnb", "bob", "kotak",
            "upi", "paytm", "phonepe", "gpay", "bhim", "paypal", "amazon",
            "kyc", "otp", "aadhaar", "pan", "refund", "tax", "income-tax",
            "reward", "cashback", "lottery", "claim", "bonus", "winner",
            "verify", "verification", "update", "secure", "login", "signin", "portal"
        ]

    def _shannon_entropy(self, s: str) -> float:
        if not s:
            return 0.0
        prob = [float(s.count(c)) / len(s) for c in dict.fromkeys(s)]
        return -sum([p * math.log(p) / math.log(2.0) for p in prob])

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        parsed = urlparse(target_url if "://" in target_url else f"http://{target_url}")
        hostname = parsed.hostname or domain
        path = parsed.path
        query = parsed.query

        findings: List[str] = []
        risk_points = 0.0

        # 1. Length analysis
        url_len = len(target_url)
        path_len = len(path)
        if url_len > 75:
            findings.append(f"Excessive URL length ({url_len} characters) often used to conceal actual destination.")
            risk_points += 0.15
        elif url_len < 20:
            risk_points += 0.0

        # 2. Shannon Entropy (Randomness / DGA detection)
        domain_entropy = self._shannon_entropy(hostname)
        path_entropy = self._shannon_entropy(path)
        if domain_entropy > 3.85:
            findings.append(f"High domain character entropy ({domain_entropy:.2f}), suggesting algorithmic domain generation (DGA) or machine randomization.")
            risk_points += 0.25

        # 3. IP address host check
        ip_pattern = r"^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$"
        is_ip = bool(re.match(ip_pattern, hostname))
        if is_ip:
            findings.append(f"Host uses raw numeric IP address ({hostname}) rather than a registered domain name.")
            risk_points += 0.40

        # 4. TLD Analysis
        tld = hostname.split(".")[-1].lower() if "." in hostname else ""
        if tld in self.suspicious_tlds:
            findings.append(f"Target employs suspicious top-level domain '.{tld}', statistically correlated with low-cost phishing campaigns.")
            risk_points += 0.25

        # 5. Phishing / Financial keyword matching
        is_official_brand = any(hostname.endswith(off) for off in [
            "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com", "icicibank.com",
            "axisbank.com", "google.com", "google.co.in", "paypal.com",
            "amazon.com", "amazon.in",
            "microsoft.com", "incometax.gov.in", "uidai.gov.in"
        ])

        matched_keywords = [kw for kw in self.target_keywords if kw in target_url.lower()]
        if not is_official_brand:
            if len(matched_keywords) >= 2:
                findings.append(f"Target URL contains high-risk security/banking keywords: {', '.join(matched_keywords)}.")
                risk_points += 0.35
            elif len(matched_keywords) == 1:
                findings.append(f"Target URL contains suspicious keyword: '{matched_keywords[0]}'.")
                risk_points += 0.15
        else:
            findings.append("Verified official domain authority matches brand identifier.")

        # 6. Subdomain depth and hyphenation
        subdomains = hostname.split(".")
        if len(subdomains) > 3:
            findings.append(f"Abnormal subdomain depth ({len(subdomains)} levels) used to simulate trusted brands.")
            risk_points += 0.20

        hyphen_count = hostname.count("-")
        if hyphen_count >= 2:
            findings.append(f"Multiple hyphens in domain ({hyphen_count} hyphens) indicate deliberate brand compounding.")
            risk_points += 0.20

        # 7. Obfuscation & Punycode
        if "xn--" in hostname.lower():
            findings.append("Internationalized Domain Name (IDN/Punycode) detected — potential homograph spoofing attack.")
            risk_points += 0.35

        if "@" in target_url:
            findings.append("URL contains '@' symbol, which causes browsers to ignore the preceding authority.")
            risk_points += 0.45

        # Determine verdict
        normalized_risk = min(1.0, max(0.0, risk_points))
        if normalized_risk >= 0.65:
            verdict = "MALICIOUS"
        elif normalized_risk >= 0.35:
            verdict = "SUSPICIOUS"
        else:
            verdict = "BENIGN"

        if not findings:
            findings.append("No abnormal lexical patterns or structural obfuscation detected.")

        return AgentEvidence(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            verdict=verdict,
            risk_score=round(normalized_risk, 3),
            confidence=None,
            provenance="Observed",
            field_provenance={
                "lexical_metrics": "Observed",
                "keyword_brand_heuristic": "Inferred"
            },
            findings=findings,
            raw_metrics={
                "url_length": url_len,
                "path_length": path_len,
                "query_length": len(query),
                "domain_entropy": round(domain_entropy, 3),
                "path_entropy": round(path_entropy, 3),
                "is_ip": is_ip,
                "tld": tld,
                "matched_keywords": matched_keywords,
                "subdomain_count": len(subdomains),
                "hyphen_count": hyphen_count
            }
        )
