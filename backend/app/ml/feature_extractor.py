from typing import Dict, Any, List

FEATURE_NAMES = [
    "url_length",
    "path_length",
    "domain_entropy",
    "path_entropy",
    "is_ip",
    "suspicious_tld_flag",
    "matched_keywords_count",
    "subdomain_depth",
    "hyphen_count",
    "domain_age_days",
    "is_brand_squatting",
    "virustotal_malicious_ratio",
    "abuseipdb_score",
    "has_mx_records",
    "dns_ttl",
    "is_bulletproof_asn",
    "mitre_technique_count",
    "threat_actor_linked",
    "episodic_campaign_similarity",
    "episodic_node_overlap",
    "visual_logo_impersonation",
    "has_credential_form",
    "visual_urgency_banner",
    "debate_prosecutor_confidence"
]

def extract_features_from_evidence(evidence_map: Dict[str, Any]) -> List[float]:
    url_ev = evidence_map.get("url_analysis", {})
    url_raw = url_ev.get("raw_metrics", {})

    dom_ev = evidence_map.get("domain_intel", {})
    dom_raw = dom_ev.get("raw_metrics", {})

    rep_ev = evidence_map.get("reputation", {})
    rep_raw = rep_ev.get("raw_metrics", {})

    dns_ev = evidence_map.get("dns_infra", {})
    dns_raw = dns_ev.get("raw_metrics", {})

    threat_ev = evidence_map.get("threat_intel", {})
    threat_raw = threat_ev.get("raw_metrics", {})

    mem_ev = evidence_map.get("episodic_memory", {})
    mem_raw = mem_ev.get("raw_metrics", {})

    vis_ev = evidence_map.get("visual_analysis", {})
    vis_raw = vis_ev.get("raw_metrics", {})

    deb_ev = evidence_map.get("debate_verification", {})

    # 1. URL Analysis features
    f_url_len = float(url_raw.get("url_length", 30))
    f_path_len = float(url_raw.get("path_length", 5))
    f_dom_entropy = float(url_raw.get("domain_entropy", 2.8))
    f_path_entropy = float(url_raw.get("path_entropy", 1.5))
    f_is_ip = 1.0 if url_raw.get("is_ip", False) else 0.0
    f_suspicious_tld = 1.0 if url_raw.get("tld") in ["xyz", "top", "buzz", "club", "online", "icu"] else 0.0
    f_kw_count = float(len(url_raw.get("matched_keywords", [])))
    f_subdomains = float(url_raw.get("subdomain_count", 2))
    f_hyphens = float(url_raw.get("hyphen_count", 0))

    # 2. Domain features
    dom_age = dom_raw.get("domain_age_days")
    f_domain_age = float(dom_age if dom_age is not None else 365)
    f_squatting = 1.0 if dom_raw.get("is_squatting", False) else 0.0

    # 3. Reputation features
    vt = rep_raw.get("virustotal") or {}
    mal = vt.get("malicious", 0)
    tot = max(1, vt.get("total_vendors", 80))
    f_vt_ratio = float(mal) / float(tot)
    abuse = rep_raw.get("abuseipdb") or {}
    f_abuse_score = float(abuse.get("abuse_score", 0)) / 100.0

    # 4. DNS features
    has_mx = dns_raw.get("has_mx_records")
    f_has_mx = 1.0 if (True if has_mx is None else has_mx) else 0.0
    dns_ttl = dns_raw.get("dns_ttl")
    f_dns_ttl = float(dns_ttl if dns_ttl is not None else 3600)
    f_bulletproof = 1.0 if "Bulletproof" in (dns_raw.get("asn") or "") else 0.0

    # 5. Threat Intel
    f_mitre_count = float(len(threat_raw.get("mapped_techniques", [])))
    f_actor_linked = 1.0 if "UNC" in (threat_raw.get("threat_actor") or "") or "FinPhish" in (threat_raw.get("threat_actor") or "") else 0.0

    # 6. Episodic Memory
    f_mem_similarity = float(mem_raw.get("similarity_score", 0.0) or 0.0)
    f_mem_nodes = float(mem_raw.get("node_count", 1) or 1)

    # 7. Visual Analysis
    # Credential harvesting applies when an unauthorized domain presents login/credential forms
    brand_match = vis_raw.get("domain_brand_match")
    f_logo_impersonation = 1.0 if brand_match is False else 0.0
    f_has_cred_form = 1.0 if (vis_raw.get("has_credential_form", False) and brand_match is False) else 0.0
    f_visual_urgency = 1.0 if vis_raw.get("visual_urgency_detected", False) else 0.0

    # 8. Debate
    deb_conf = deb_ev.get("confidence")
    f_debate_conf = float(deb_conf if deb_conf is not None else 0.0)

    return [
        f_url_len,
        f_path_len,
        f_dom_entropy,
        f_path_entropy,
        f_is_ip,
        f_suspicious_tld,
        f_kw_count,
        f_subdomains,
        f_hyphens,
        f_domain_age,
        f_squatting,
        f_vt_ratio,
        f_abuse_score,
        f_has_mx,
        f_dns_ttl,
        f_bulletproof,
        f_mitre_count,
        f_actor_linked,
        f_mem_similarity,
        f_mem_nodes,
        f_logo_impersonation,
        f_has_cred_form,
        f_visual_urgency,
        f_debate_conf
    ]
