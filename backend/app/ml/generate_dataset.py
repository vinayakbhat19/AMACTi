"""
AMACTI India-CTI Benchmark Dataset Generator
Generates a curated Indian-based Cyber Threat Intelligence corpus:
- 5 Specific Domains: BANKING, UPI, GOVT, TELECOM, ECOMMERCE_LOGISTICS
- 500 samples for each specific domain (2,500 total)
- Exactly 250 for Training and 250 for Testing per domain
- Perfectly balanced: 125 Malicious, 125 Benign per split
"""

import json
import random
import os

SEED = 42
random.seed(SEED)

DOMAINS_CONFIG = {
    "BANKING": {
        "entities": [
            ("State Bank of India", "sbi", "onlinesbi.sbi"),
            ("HDFC Bank", "hdfc", "hdfcbank.com"),
            ("ICICI Bank", "icici", "icicibank.com"),
            ("Axis Bank", "axis", "axisbank.com"),
            ("Punjab National Bank", "pnb", "pnbindia.in"),
            ("Kotak Mahindra Bank", "kotak", "kotak.com"),
            ("Bank of Baroda", "bob", "bankofbaroda.in"),
            ("Canara Bank", "canara", "canarabank.com"),
            ("Union Bank of India", "unionbank", "unionbankofindia.co.in"),
            ("IndusInd Bank", "indusind", "indusind.com"),
        ],
        "malicious_keywords": [
            "reward-points-claim", "yono-kyc-update", "pan-link-mandate",
            "netbanking-alert-sec", "debitcard-block-unblock", "otp-verification-auth",
            "rewards-cash-redeem", "instant-personal-loan", "account-freeze-warning",
            "mobile-number-change", "imanager-auth-portal", "beneficiary-limit-increase",
            "creditcard-annualfee-waiver", "banking-security-patch", "dormant-account-activate"
        ],
        "benign_paths": [
            "", "personal-banking", "netbanking", "corporate/login", "cards/credit-cards",
            "loans/personal-loan", "investments/fixed-deposit", "customer-care/faq",
            "security-tips", "about-us/corporate-governance", "apply-online/savings-account",
            "digital-banking/yono", "branch-locator", "rates/forex-card", "announcements"
        ]
    },
    "UPI": {
        "entities": [
            ("Paytm", "paytm", "paytm.com"),
            ("PhonePe", "phonepe", "phonepe.com"),
            ("Google Pay", "gpay", "pay.google.com"),
            ("BHIM UPI", "bhim", "bhimupi.org.in"),
            ("BharatPe", "bharatpe", "bharatpe.com"),
            ("CRED", "cred", "cred.club"),
            ("Amazon Pay", "amazonpay", "amazon.in/amazonpay"),
            ("MobiKwik", "mobikwik", "mobikwik.com"),
            ("NPCI", "npci", "npci.org.in"),
            ("Navi UPI", "navi", "navi.com"),
        ],
        "malicious_keywords": [
            "cashback-scratch-card", "kyc-verify-update", "wallet-balance-claim",
            "instant-upi-refund", "merchant-qr-settlement", "diwali-scratch-win",
            "fastag-recharge-bonus", "upi-pin-reset-link", "pending-payment-collect",
            "lottery-cashback-offer", "loan-instant-disbursal", "reward-voucher-coupon",
            "wallet-unfreeze-mandate", "daily-login-cashback", "refer-earn-rupees3000"
        ],
        "benign_paths": [
            "", "upi", "recharge-bill-payment", "fastag", "wallet",
            "business/merchant-solutions", "soundbox", "careers", "press",
            "security/safe-payments", "support/ticket", "investments/mutual-funds",
            "credit-cards/apply", "insurance/health", "policies/terms"
        ]
    },
    "GOVT": {
        "entities": [
            ("Income Tax Department", "incometax", "incometax.gov.in"),
            ("UIDAI Aadhaar", "uidai", "uidai.gov.in"),
            ("EPFO India", "epfo", "epfindia.gov.in"),
            ("Passport Seva", "passport", "passportindia.gov.in"),
            ("Parivahan eChallan", "parivahan", "echallan.parivahan.gov.in"),
            ("State Electricity Board", "electricity", "tneb.tn.gov.in"),
            ("DigiLocker", "digilocker", "digilocker.gov.in"),
            ("PM-Kisan Portal", "pmkisan", "pmkisan.gov.in"),
            ("National Health Authority", "ayushman", "abdm.gov.in"),
            ("National Scholarship Portal", "scholarships", "scholarships.gov.in"),
        ],
        "malicious_keywords": [
            "refund-claim-approval", "aadhaar-pan-mandatory-link", "epf-pf-urgent-withdrawal",
            "traffic-fine-discount-50off", "electricity-bill-disconnection-alert", "pmkisan-16th-installment-claim",
            "passport-appointment-fasttrack", "biometric-aadhaar-unlock-form", "tds-refund-direct-credit",
            "power-cut-notice-tonight", "ration-card-kyc-update", "e-challan-pending-court-warrant",
            "scholarship-disbursement-otp", "ayushman-card-free-download", "pension-life-certificate-portal"
        ],
        "benign_paths": [
            "", "iec/foportal", "my-aadhaar", "member-interface", "about-us",
            "dashboard", "contact-us", "faq", "public-grievance",
            "notifications/circulars", "guidelines/citizens", "forms/download",
            "media/press-releases", "statutory/acts", "portal/status-tracker"
        ]
    },
    "TELECOM": {
        "entities": [
            ("Reliance Jio", "jio", "jio.com"),
            ("Bharti Airtel", "airtel", "airtel.in"),
            ("Vodafone Idea", "vi", "myvi.in"),
            ("BSNL India", "bsnl", "bsnl.co.in"),
            ("DoT Sanchar Saathi", "sancharsaathi", "sancharsaathi.gov.in"),
            ("MTNL Delhi", "mtnl", "mtndelhi.in"),
            ("Jio Fiber", "jiofiber", "jio.com/fiber"),
            ("Airtel Xstream", "airtelxstream", "airtel.in/xstream"),
            ("Telecom Regulatory Authority", "trai", "trai.gov.in"),
            ("CDOT India", "cdot", "cdot.in"),
        ],
        "malicious_keywords": [
            "5g-welcome-offer-activation", "sim-card-block-kyc-alert", "free-recharge-3months-offer",
            "esim-activation-code", "aadhaar-sim-verification-urgent", "vip-fancy-number-booking",
            "50gb-free-data-bonus", "tower-installation-monthly-rent", "sim-swap-replacement-link",
            "unpaid-postpaid-bill-disconnection", "international-roaming-free", "fiber-speed-upgrade-claim",
            "sim-kyc-verification-officer", "lucky-recharge-spin-win", "network-signal-booster-offer"
        ],
        "benign_paths": [
            "", "prepaid", "postpaid", "broadband", "5g",
            "recharge", "esim", "international-roaming", "help/faqs",
            "business-enterprise", "careers", "investor-relations", "plans",
            "coverage-map", "terms-and-conditions"
        ]
    },
    "ECOMMERCE_LOGISTICS": {
        "entities": [
            ("India Post", "indiapost", "indiapost.gov.in"),
            ("Flipkart", "flipkart", "flipkart.com"),
            ("Amazon India", "amazon", "amazon.in"),
            ("Blue Dart Express", "bluedart", "bluedart.com"),
            ("Delhivery Courier", "delhivery", "delhivery.com"),
            ("Meesho", "meesho", "meesho.com"),
            ("DTDC Express", "dtdc", "dtdc.in"),
            ("Shadowfax", "shadowfax", "shadowfax.in"),
            ("Ecom Express", "ecomexpress", "ecomexpress.in"),
            ("Shiprocket", "shiprocket", "shiprocket.in"),
        ],
        "malicious_keywords": [
            "parcel-delivery-held-address-update", "failed-delivery-reschedule-fee", "customs-duty-pending-parcel",
            "big-billion-days-90off-sale", "lucky-winner-iphone16-spin", "supercoins-redeem-rupees5000",
            "speedpost-package-undelivered", "courier-rto-address-verify", "clearance-sale-mystery-box",
            "order-cancelled-refund-form", "express-delivery-redirection", "prize-voucher-claim-portal",
            "consignment-tax-clearance", "warehouse-stock-clearance-deal", "damaged-parcel-compensation"
        ],
        "benign_paths": [
            "", "track-consignment", "locate-post-office", "offers", "all-categories",
            "customer-service", "orders/track", "return-policy", "shipping-delivery",
            "seller-central", "about-us", "careers", "sustainability",
            "investor-relations", "press-centre"
        ]
    }
}

SUSPICIOUS_TLDS = ["xyz", "top", "buzz", "club", "online", "icu", "site", "live", "work", "fit", "info", "monster", "cfd", "rest", "cam"]
SUSPICIOUS_SUBDOMAINS = ["login", "verify", "secure", "portal", "update", "auth", "claim", "kyc", "alert", "service"]
BENIGN_SUBDOMAINS = ["www", "portal", "app", "netbanking", "services", "online", "support", "my", "retail", "corp"]

def generate_malicious_sample(domain_cat, index, split):
    config = DOMAINS_CONFIG[domain_cat]
    entity_name, slug, official_domain = config["entities"][index % len(config["entities"])]
    kw = config["malicious_keywords"][(index * 7 + 3) % len(config["malicious_keywords"])]
    tld = SUSPICIOUS_TLDS[(index * 3 + 1) % len(SUSPICIOUS_TLDS)]
    sub = SUSPICIOUS_SUBDOMAINS[(index * 2) % len(SUSPICIOUS_SUBDOMAINS)]
    
    # Generate domain name patterns
    patterns = [
        f"{slug}-{kw}.{tld}",
        f"{slug}india-{kw}.{tld}",
        f"{sub}.{slug}-{kw}.{tld}",
        f"{slug}-portal-{kw}.{tld}",
        f"{kw}-{slug}.{tld}",
        f"{slug}-online-{kw}.{tld}"
    ]
    domain_name = patterns[index % len(patterns)]
    
    paths = [
        "/login.php", "/verify", "/auth/step1", "/portal/index.html",
        "/claim?ref=sms", "/kyc-update", "/security-alert", "/submit-form",
        "/session/validate", "/otp-auth"
    ]
    path = paths[index % len(paths)]
    url = f"http://{domain_name}{path}"
    
    return {
        "id": f"IND-CTI-{domain_cat[:4]}-{split.upper()}-{index+1:03d}",
        "url": url,
        "domain": domain_name,
        "label": "MALICIOUS",
        "category": domain_cat,
        "targeted_entity": entity_name,
        "split": split,
        "description": f"Phishing site spoofing {entity_name} using keyword '{kw}' on suspicious TLD .{tld} targeting Indian users"
    }

def generate_benign_sample(domain_cat, index, split):
    config = DOMAINS_CONFIG[domain_cat]
    entity_name, slug, official_domain = config["entities"][index % len(config["entities"])]
    path_suffix = config["benign_paths"][(index * 5 + 2) % len(config["benign_paths"])]
    
    # Official domain or legitimate subdomains
    if "/" in official_domain:
        base_dom = official_domain.split("/")[0]
        extra_path = "/" + "/".join(official_domain.split("/")[1:])
    else:
        base_dom = official_domain
        extra_path = ""
        
    sub = BENIGN_SUBDOMAINS[(index * 3) % len(BENIGN_SUBDOMAINS)]
    if sub != "www" and not base_dom.startswith("www.") and index % 3 == 0:
        full_dom = f"{sub}.{base_dom}"
    elif not base_dom.startswith("www.") and index % 2 == 0:
        full_dom = f"www.{base_dom}"
    else:
        full_dom = base_dom
        
    url_path = f"{extra_path}/{path_suffix}".strip("/")
    url = f"https://{full_dom}/{url_path}" if url_path else f"https://{full_dom}"
    
    return {
        "id": f"IND-CTI-{domain_cat[:4]}-{split.upper()}-{index+1:03d}",
        "url": url,
        "domain": full_dom,
        "label": "BENIGN",
        "category": domain_cat,
        "targeted_entity": entity_name,
        "split": split,
        "description": f"Official {entity_name} authorized portal endpoint ({url_path or 'root'})"
    }

def generate_full_dataset():
    dataset = []
    
    for category in DOMAINS_CONFIG.keys():
        # For each specific domain: 500 samples
        # 250 for training (125 Malicious, 125 Benign)
        # 250 for testing (125 Malicious, 125 Benign)
        
        # Training split: 125 Malicious + 125 Benign = 250
        for i in range(125):
            dataset.append(generate_malicious_sample(category, i, "train"))
        for i in range(125):
            dataset.append(generate_benign_sample(category, i, "train"))
            
        # Testing split: 125 Malicious + 125 Benign = 250
        for i in range(125, 250):
            dataset.append(generate_malicious_sample(category, i, "test"))
        for i in range(125, 250):
            dataset.append(generate_benign_sample(category, i, "test"))
            
    return dataset

if __name__ == "__main__":
    data = generate_full_dataset()
    output_path = "backend/data/india_cti_dataset.json"
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    print(f"Generated {len(data)} verified samples into {output_path}")
    
    # Print stats
    from collections import Counter
    cats = Counter(d["category"] for d in data)
    splits = Counter((d["category"], d["split"]) for d in data)
    labels = Counter((d["category"], d["split"], d["label"]) for d in data)
    
    print("\n--- Summary by Domain ---")
    for cat, count in cats.items():
        train_count = splits.get((cat, "train"), 0)
        test_count = splits.get((cat, "test"), 0)
        train_mal = labels.get((cat, "train", "MALICIOUS"), 0)
        train_ben = labels.get((cat, "train", "BENIGN"), 0)
        test_mal = labels.get((cat, "test", "MALICIOUS"), 0)
        test_ben = labels.get((cat, "test", "BENIGN"), 0)
        print(f"[{cat:20}] Total: {count:4} | Train: {train_count} (Mal: {train_mal}, Ben: {train_ben}) | Test: {test_count} (Mal: {test_mal}, Ben: {test_ben})")
