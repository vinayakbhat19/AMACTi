import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from backend.app.models.schemas import MitreTechnique

def generate_stix_bundle(
    investigation_id: str,
    target_url: str,
    domain: str,
    verdict: str,
    risk_score: int,
    mitre_techniques: List[MitreTechnique],
    targeted_brand: Optional[str] = None
) -> Dict[str, Any]:
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")

    identity_id = f"identity--{uuid.uuid4()}"
    indicator_id = f"indicator--{uuid.uuid4()}"
    infra_id = f"infrastructure--{uuid.uuid4()}"

    objects = [
        {
            "type": "identity",
            "spec_version": "2.1",
            "id": identity_id,
            "created": now_str,
            "modified": now_str,
            "name": "AMACTI Autonomous Cyber Threat Intelligence System",
            "identity_class": "system",
            "sectors": ["cybersecurity", "financial-services"]
        },
        {
            "type": "indicator",
            "spec_version": "2.1",
            "id": indicator_id,
            "created": now_str,
            "modified": now_str,
            "name": f"Malicious URL Indicator: {domain}",
            "description": f"AMACTI threat verdict: {verdict} ({risk_score}/100) targeting {targeted_brand or 'BFSI'}",
            "indicator_types": ["malicious-activity", "phishing"],
            "pattern": f"[url:value = '{target_url}' OR domain-name:value = '{domain}']",
            "pattern_type": "stix",
            "pattern_version": "2.1",
            "valid_from": now_str,
            "confidence": 90 if verdict == "MALICIOUS" else 20
        },
        {
            "type": "infrastructure",
            "spec_version": "2.1",
            "id": infra_id,
            "created": now_str,
            "modified": now_str,
            "name": f"Phishing Infrastructure: {domain}",
            "infrastructure_types": ["command-and-control", "phishing"],
            "description": f"Staged web host impersonating {targeted_brand or 'financial service'}"
        },
        {
            "type": "relationship",
            "spec_version": "2.1",
            "id": f"relationship--{uuid.uuid4()}",
            "created": now_str,
            "modified": now_str,
            "relationship_type": "indicates",
            "source_ref": indicator_id,
            "target_ref": infra_id
        }
    ]

    for tech in mitre_techniques:
        ap_id = f"attack-pattern--{uuid.uuid4()}"
        objects.append({
            "type": "attack-pattern",
            "spec_version": "2.1",
            "id": ap_id,
            "created": now_str,
            "modified": now_str,
            "name": tech.name,
            "description": tech.description,
            "external_references": [
                {
                    "source_name": "mitre-attack",
                    "external_id": tech.id,
                    "url": f"https://attack.mitre.org/techniques/{tech.id.replace('.', '/')}/"
                }
            ]
        })
        objects.append({
            "type": "relationship",
            "spec_version": "2.1",
            "id": f"relationship--{uuid.uuid4()}",
            "created": now_str,
            "modified": now_str,
            "relationship_type": "uses",
            "source_ref": infra_id,
            "target_ref": ap_id
        })

    bundle = {
        "type": "bundle",
        "id": f"bundle--{uuid.uuid4()}",
        "objects": objects
    }
    return bundle
