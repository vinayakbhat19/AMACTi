import re
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Tuple
from backend.app.models.schemas import MitreTechnique


_STIX_ID_RE = re.compile(r"^[a-z][a-z0-9-]+--[0-9a-fA-F-]{8,64}$")


def _escape_stix_pattern_literal(value: str) -> str:
    """Escape backslashes and single quotes for STIX 2.1 Cyber Observable pattern literals."""
    return str(value or "").replace("\\", "\\\\").replace("'", "\\'")


def validate_stix_bundle(bundle: Any) -> Tuple[bool, List[str]]:
    """Validate core STIX 2.1 bundle schema invariants prior to export or TAXII publishing."""
    errors: List[str] = []
    if not isinstance(bundle, dict):
        return False, ["Bundle must be a JSON object"]
    if bundle.get("type") != "bundle":
        errors.append("Bundle type must be 'bundle'")
    bundle_id = str(bundle.get("id") or "")
    if not bundle_id.startswith("bundle--"):
        errors.append("Bundle id must begin with 'bundle--'")
    objects = bundle.get("objects")
    if not isinstance(objects, list) or len(objects) == 0:
        errors.append("Bundle objects must be a non-empty list")
        return False, errors

    for idx, obj in enumerate(objects):
        if not isinstance(obj, dict):
            errors.append(f"Object[{idx}] is not a dict")
            continue
        if obj.get("spec_version") != "2.1":
            errors.append(f"Object[{idx}] missing spec_version '2.1'")
        obj_id = str(obj.get("id") or "")
        if not _STIX_ID_RE.match(obj_id):
            errors.append(f"Object[{idx}] invalid STIX id '{obj_id}'")
        if obj.get("type") == "indicator":
            if obj.get("pattern_type") != "stix":
                errors.append(f"Indicator[{idx}] pattern_type must be 'stix'")
            pattern = str(obj.get("pattern") or "")
            if not (pattern.startswith("[") and pattern.endswith("]")):
                errors.append(f"Indicator[{idx}] invalid pattern wrapper")
            if not obj.get("valid_from"):
                errors.append(f"Indicator[{idx}] missing valid_from")
            if "confidence" in obj:
                errors.append(f"Indicator[{idx}] must not emit unsupported confidence")
    return len(errors) == 0, errors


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
            "pattern": f"[url:value = '{_escape_stix_pattern_literal(target_url)}' OR domain-name:value = '{_escape_stix_pattern_literal(domain)}']",
            "pattern_type": "stix",
            "pattern_version": "2.1",
            "valid_from": now_str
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
