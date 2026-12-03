import React from 'react';
import { Eye, Sparkles, Lock, Monitor, ImageOff } from 'lucide-react';
import { ProvenanceBadge } from '../utils/provenance';

function extractDisplayHost(domain, targetUrl) {
  if (typeof domain === 'string' && domain.trim()) return domain.trim();
  if (typeof targetUrl !== 'string' || !targetUrl.trim()) return 'No target specified';
  const stripped = targetUrl.trim().replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  return stripped.split(/[/?#]/)[0] || 'No target specified';
}

function isSafeImageUri(uri) {
  if (typeof uri !== 'string') return false;
  const trimmed = uri.trim();
  return (
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
    /^\/api\/[A-Za-z0-9_./-]+$/.test(trimmed)
  );
}

export default function VisualPreview({
  visualEvidence = null,
  evidence = null,
  domain = '',
  targetUrl = '',
  screenshotDataUri = null,
  domData = null,
  browserStreamState = null,
  isAnalyzing = false,
  demoMode = false,
  isFixture = false
}) {
  const effectiveEvidence = visualEvidence || evidence;
  const raw = effectiveEvidence?.raw_metrics || null;
  const displayDomain = extractDisplayHost(domain, targetUrl);
  const effectiveUriRaw = screenshotDataUri || browserStreamState?.screenshotDataUri || null;
  const safeScreenshotUri = isSafeImageUri(effectiveUriRaw) ? effectiveUriRaw.trim() : null;
  const effectiveDomData = domData || (browserStreamState && browserStreamState.status !== 'idle' ? {
    load_status: browserStreamState.loadStatus,
    capture_mode: browserStreamState.captureMode,
    captured_at: browserStreamState.capturedAt,
    source_ref: browserStreamState.sourceRef,
    error_code: browserStreamState.errorCode,
    error_message: browserStreamState.errorMessage,
    title: browserStreamState.title,
  } : null);
  const captureMode = effectiveDomData?.capture_mode || raw?.capture_mode || null;
  const captureStatusLabel = String(
    effectiveDomData?.load_status ||
    raw?.load_status ||
    (browserStreamState?.status === 'running' ? 'PENDING' : (safeScreenshotUri ? 'SUCCESS' : 'UNAVAILABLE'))
  ).toUpperCase();
  const capturedAtDisplay = effectiveDomData?.captured_at || raw?.captured_at || effectiveEvidence?.collected_at || null;
  const linkedEvidenceId = effectiveEvidence?.evidence_id || browserStreamState?.evidenceId || null;
  const isReplayCapture = captureMode === 'replay' || captureStatusLabel === 'REPLAY';
  const isFixtureCapture = Boolean(
    isFixture || demoMode || captureMode === 'fixture' || effectiveEvidence?.provenance === 'Simulated'
  );

  const isFailed =
    effectiveDomData?.load_status === 'FAILED' ||
    effectiveDomData?.load_status === 'TIMEOUT' ||
    effectiveDomData?.load_status === 'BLOCKED' ||
    raw?.detected_brand === 'None (Unreachable Host)';
  const errorCode = effectiveDomData?.error_code || null;
  const sitePresence = raw?.site_presence || (errorCode === 'DNS_PROBE_FINISHED_NXDOMAIN' ? 'DOMAIN_NOT_PRESENT' : null);
  const isDomainNotPresent = sitePresence === 'DOMAIN_NOT_PRESENT' || errorCode === 'DNS_PROBE_FINISHED_NXDOMAIN';
  const isPlaceholderSite = sitePresence === 'PLACEHOLDER_COMING_SOON' || Boolean(raw?.placeholder_detected);

  const visualScore =
    effectiveEvidence && typeof effectiveEvidence.risk_score === 'number'
      ? Math.round(effectiveEvidence.risk_score * 100)
      : null;

  const hasVisualEvidence = Boolean(effectiveEvidence || effectiveDomData);
  const hasBrandData = Boolean(raw?.detected_brand || effectiveDomData?.title || isFailed);
  const hasFormData = Boolean(
    raw && typeof raw.has_credential_form === 'boolean'
  ) || Boolean(effectiveDomData && (typeof effectiveDomData.has_login_fields === 'boolean' || Array.isArray(effectiveDomData.inputs)));
  const hasUrgencyData = Boolean(raw && typeof raw.visual_urgency_detected === 'boolean');

  const isClean = visualScore !== null && visualScore < 40 && !isFailed && raw?.domain_brand_match !== false;
  const brand = isFailed
    ? 'None (Host Unreachable)'
    : raw?.detected_brand || effectiveDomData?.title || null;
  const hasCredForm = !isFailed && Boolean(raw?.has_credential_form || effectiveDomData?.has_login_fields);
  const harvestingFields = Array.isArray(raw?.harvesting_fields) && raw.harvesting_fields.length > 0
    ? raw.harvesting_fields
    : Array.isArray(effectiveDomData?.inputs)
    ? effectiveDomData.inputs.map((i) => i.name || i.type).filter(Boolean)
    : [];
  const urgencyDetected = !isFailed && Boolean(raw?.visual_urgency_detected);
  const pageTitle = effectiveDomData?.title || null;
  const primaryFinding = Array.isArray(effectiveEvidence?.findings) && effectiveEvidence.findings.length > 0
    ? effectiveEvidence.findings[0]
    : null;

  return (
    <div className="panel-card p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-ink">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--navy)] text-[var(--cream)] border-2 border-ink flex items-center justify-center shadow-[2px_2px_0_var(--ink)]">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-black text-ink tracking-tight m-0">
                Visual Brand Spoofing &amp; Webpage Evidence Inspector
              </h3>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[var(--teal)] text-[var(--cream)] border border-ink flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                EVIDENCE-ONLY CAPTURE VIEW
              </span>
              <ProvenanceBadge
                provenance={
                  effectiveEvidence?.provenance ||
                  (safeScreenshotUri ? 'Observed' : 'Unavailable')
                }
              />
            </div>
            <p className="text-xs font-semibold text-[var(--muted)] mt-1 mb-0">
              Displays server-captured Chromium screenshots and observed DOM inspection metadata without loading target pages in your browser.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="status-pill text-xs font-extrabold">
            Visual Threat Score:{' '}
            {visualScore !== null ? (
              <strong className={visualScore >= 70 ? 'text-[var(--red)] ml-1' : visualScore >= 40 ? 'text-[var(--brick)] ml-1' : 'text-[var(--green)] ml-1'}>
                {visualScore}/100
              </strong>
            ) : (
              <strong className="text-[var(--muted)] ml-1">Unavailable</strong>
            )}
          </span>
        </div>
      </div>

      {/* Main Grid: Server Capture Frame (Left 7 Cols) + Forensic Detections (Right 5 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Server Capture Viewport Frame */}
        <div className="lg:col-span-7 bg-[var(--cream-light)] rounded-xl border-2 border-ink overflow-hidden shadow-[3px_3px_0_var(--ink)] flex flex-col">
          {/* Static Address Header (non-clickable plain text) */}
          <div className="bg-[var(--cream-dark)] px-3 py-2 border-b-2 border-ink flex items-center justify-between text-xs font-bold text-ink gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center gap-1 shrink-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--red)] border border-ink inline-block" />
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--amber)] border border-ink inline-block" />
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)] border border-ink inline-block" />
              </div>
              <div className="flex items-center gap-1 px-2.5 py-0.5 bg-[var(--cream-light)] rounded border border-ink text-[11px] font-mono text-ink truncate max-w-[240px] sm:max-w-sm shadow-[1px_1px_0_var(--ink)]">
                <Lock className="w-3 h-3 text-[var(--teal)] shrink-0" />
                <span className="truncate">{displayDomain}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="px-2 py-0.5 rounded text-[10px] font-black border border-ink bg-[var(--teal)] text-[var(--cream-light)] shadow-[1px_1px_0_var(--ink)]">
                {safeScreenshotUri
                  ? isReplayCapture
                    ? '📷 Labeled Replay Frame'
                    : isFixtureCapture
                    ? '📷 Labeled Fixture Image'
                    : '📷 Server Capture Only'
                  : '📷 Capture Unavailable'}
              </span>
            </div>
          </div>

          {/* Read-only Capture Time, Status, Mode & Evidence Link Strip (Phase 5) */}
          <div className="bg-[var(--cream)] px-3 py-1.5 border-b border-ink/20 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-ink">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-1.5 py-0.5 rounded bg-[var(--cream-light)] border border-ink/30 font-black">
                STATUS: {captureStatusLabel}
              </span>
              {captureMode && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--cream-light)] border border-ink/20 text-[var(--muted)]">
                  MODE: {String(captureMode).toUpperCase()}
                </span>
              )}
              {linkedEvidenceId && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--cream-light)] border border-ink/20 text-[var(--teal)] font-bold">
                  EVIDENCE: {linkedEvidenceId}
                </span>
              )}
            </div>
            <span className="text-[var(--muted)] font-bold">
              Captured: {capturedAtDisplay || (isAnalyzing || browserStreamState?.status === 'running' ? 'Pending' : 'Unavailable')}
            </span>
          </div>

          {/* Viewport Screen Content */}
          <div className="p-3 sm:p-4 flex-1 flex flex-col justify-center items-center bg-[#1E232A] min-h-[440px] overflow-hidden">
            {safeScreenshotUri ? (
              <div className="w-full flex flex-col items-center">
                <div className="w-full bg-[#11161D] p-2 rounded-t border-t-2 border-x-2 border-ink flex items-center justify-between text-[11px] font-mono text-slate-300">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${isFailed ? 'bg-amber-400' : isReplayCapture ? 'bg-cyan-400' : isFixtureCapture ? 'bg-sky-400' : 'bg-emerald-400'}`} />
                    <span className="font-bold text-white">
                      {isFailed
                        ? 'Server Capture Error Screen (Headless Chromium)'
                        : isReplayCapture
                        ? 'Prerecorded Replay Frame (Controlled Offline Frame)'
                        : isFixtureCapture
                        ? 'Fixture Image (Simulated Demo Capture — Not Live)'
                        : 'Approved Server-Captured Image (Headless Chromium)'}
                    </span>
                  </div>
                  {errorCode && (
                    <span className="text-[10px] text-amber-300 font-mono">{errorCode}</span>
                  )}
                </div>
                <img
                  src={safeScreenshotUri}
                  alt={
                    isReplayCapture
                      ? `Replay capture frame for ${displayDomain}`
                      : isFixtureCapture
                      ? `Fixture preview image for ${displayDomain}`
                      : `Server-captured Chromium screenshot of ${displayDomain}`
                  }
                  className="w-full h-auto max-h-[500px] object-contain rounded-b border-2 border-ink shadow-2xl"
                />
                <div className="mt-2 text-[10px] font-mono text-slate-400">
                  <span>
                    {isReplayCapture
                      ? 'Rendered from labeled prerecorded replay artifact • Live target links disabled'
                      : isFixtureCapture
                      ? 'Rendered from labeled simulated fixture artifact • Live target links disabled'
                      : 'Rendered from approved stored server screenshot artifact • Live target links disabled'}
                  </span>
                </div>
                {isPlaceholderSite && (
                  <div className="mt-2 w-full rounded border border-amber-400/60 bg-amber-950/60 px-3 py-2 text-[11px] font-bold text-amber-200 text-center">
                    🚧 Placeholder / &ldquo;Coming Soon&rdquo; notice captured — domain resolves in DNS, but no live website application is active.
                  </div>
                )}
              </div>
            ) : (isAnalyzing || browserStreamState?.status === 'running') ? (
              <div className="w-full max-w-md bg-[#161B22] text-[#E6EDF3] rounded-xl p-6 border-2 border-ink shadow-2xl flex flex-col items-center text-center font-mono space-y-4">
                <div className="relative w-16 h-16 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full border-2 border-[var(--teal)] border-t-transparent animate-spin flex items-center justify-center">
                    <Monitor className="w-5 h-5 text-[var(--teal)]" />
                  </div>
                </div>
                <div>
                  <h4 className="text-sm font-black text-white uppercase tracking-wider mb-1">
                    Server Capture Pending
                  </h4>
                  <p className="text-xs text-slate-400 font-sans mb-2">
                    Waiting for server-side Chromium inspection of <strong className="text-[var(--teal)] font-mono">{displayDomain}</strong>.
                  </p>
                  <p className="text-[11px] text-slate-400 font-sans m-0">
                    If headless capture completes and returns an image, it will appear here automatically.
                  </p>
                </div>
              </div>
            ) : (
              <div className="w-full max-w-md bg-[#161B22] text-[#E6EDF3] rounded-xl p-6 border-2 border-ink shadow-2xl flex flex-col items-center text-center font-sans space-y-3">
                <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-600 flex items-center justify-center text-slate-300">
                  <ImageOff className="w-6 h-6" />
                </div>
                <h4 className="text-base font-black text-white m-0">
                  {isDomainNotPresent ? 'URL / Domain Not Present' : 'Capture unavailable'}
                </h4>
                <p className="text-xs text-slate-300 m-0">
                  {isDomainNotPresent
                    ? `Host ${displayDomain} does not exist in DNS (NXDOMAIN) — no website is reachable at this address.`
                    : isFailed
                    ? `Headless browser capture failed for ${displayDomain}${errorCode ? ` (${errorCode})` : ''}.`
                    : 'No server-captured screenshot was returned for this target.'}
                </p>
                {effectiveDomData?.error_message && (
                  <div className="w-full text-[11px] font-mono text-amber-300 bg-[#0D1117] px-3 py-2 rounded border border-slate-700 break-words">
                    {effectiveDomData.error_message}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Forensic Visual Findings Cards */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          {/* Brand Mimicry Card */}
          <div className="kpi-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-ink">Host &amp; Brand Identity</span>
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-full border border-ink ${
                  !hasVisualEvidence && !hasBrandData
                    ? 'bg-[var(--cream-dark)] text-ink'
                    : isFailed
                    ? 'bg-[var(--red)] text-white'
                    : isClean
                    ? 'bg-[var(--green)] text-white'
                    : 'bg-[var(--brick)] text-white'
                }`}
              >
                {!hasVisualEvidence && !hasBrandData
                  ? 'UNAVAILABLE'
                  : isDomainNotPresent
                  ? '🚫 DOMAIN NOT PRESENT'
                  : isFailed
                  ? 'UNREACHABLE / FAILED'
                  : isPlaceholderSite
                  ? '🚧 PLACEHOLDER / COMING SOON'
                  : isClean
                  ? '✅ LOW RISK IDENTITY'
                  : 'FLAGGED / UNVERIFIED'}
              </span>
            </div>
            <div className="text-xs font-medium text-ink bg-[var(--cream)] p-2.5 rounded border border-ink/20 space-y-1">
              <div>
                <span className="font-bold text-[var(--muted)]">Detected Entity: </span>
                <strong className="text-ink">{brand || 'Unavailable'}</strong>
              </div>
              <div>
                <span className="font-bold text-[var(--muted)]">Submitted Host: </span>
                <span className="font-mono text-xs text-ink font-bold">{displayDomain}</span>
              </div>
              {pageTitle && (
                <div>
                  <span className="font-bold text-[var(--muted)]">Observed Page Title: </span>
                  <span className="font-mono text-xs text-ink">{pageTitle}</span>
                </div>
              )}
              <div className="text-[10px] font-bold pt-1">
                {isFailed ? (
                  <span className="text-[var(--brick)]">
                    Host did not load successfully{errorCode ? ` (${errorCode})` : ''}.
                  </span>
                ) : primaryFinding ? (
                  <span className="text-ink">{primaryFinding}</span>
                ) : (
                  <span className="text-[var(--muted)]">No visual identity evidence recorded.</span>
                )}
              </div>
            </div>
          </div>

          {/* Form Harvesting Card */}
          <div className="kpi-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-ink">Credential Harvesting Form</span>
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-full border border-ink ${
                  !hasFormData
                    ? 'bg-[var(--cream-dark)] text-ink'
                    : isFailed
                    ? 'bg-[var(--red)] text-white'
                    : hasCredForm
                    ? 'bg-[var(--brick)] text-white'
                    : 'bg-[var(--teal)] text-white'
                }`}
              >
                {!hasFormData
                  ? 'UNAVAILABLE'
                  : isFailed
                  ? 'UNREACHABLE'
                  : hasCredForm
                  ? 'FORM DETECTED'
                  : '✅ NO CREDENTIAL FORMS'}
              </span>
            </div>
            <div className="text-xs font-medium text-ink bg-[var(--cream)] p-2.5 rounded border border-ink/20 space-y-1">
              <div className="font-bold text-[var(--muted)] text-[10px] uppercase">
                {isFailed ? 'Connection State:' : 'Input Fields Audit:'}
              </div>
              {!hasFormData ? (
                <div className="text-xs text-[var(--muted)] font-semibold">
                  No DOM form inspection evidence available.
                </div>
              ) : isFailed ? (
                <div className="text-xs text-[var(--brick)] font-bold font-mono">
                  Webpage failed to load; DOM inputs could not be inspected.
                </div>
              ) : hasCredForm && harvestingFields.length > 0 ? (
                <div className="flex flex-wrap gap-1 mt-1">
                  {harvestingFields.map((f, idx) => (
                    <span key={idx} className="ioc-pill bg-[var(--brick)] text-white font-mono">
                      #{f}
                    </span>
                  ))}
                </div>
              ) : hasCredForm ? (
                <div className="text-xs text-[var(--brick)] font-bold">
                  Credential/login input fields flagged in DOM inspection.
                </div>
              ) : (
                <div className="text-xs text-[var(--teal)] font-bold">
                  No credential harvesting inputs reported in DOM inspection.
                </div>
              )}
            </div>
          </div>

          {/* Visual Urgency Card */}
          <div className="kpi-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-ink">Psychological Urgency &amp; Risk</span>
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-full border border-ink ${
                  !hasUrgencyData
                    ? 'bg-[var(--cream-dark)] text-ink'
                    : isFailed
                    ? 'bg-[var(--brick)] text-white'
                    : urgencyDetected
                    ? 'bg-[var(--amber)] text-ink'
                    : 'bg-[var(--green)] text-white'
                }`}
              >
                {!hasUrgencyData
                  ? 'UNAVAILABLE'
                  : isFailed
                  ? 'UNREACHABLE'
                  : urgencyDetected
                  ? 'FLAGGED'
                  : '✅ NO URGENCY FLAGGED'}
              </span>
            </div>
            <p className="text-xs font-medium text-ink m-0 bg-[var(--cream)] p-2.5 rounded border border-ink/20">
              {!hasUrgencyData
                ? 'Visual urgency assessment unavailable for this investigation.'
                : isFailed
                ? 'Target link did not load; page copy could not be inspected.'
                : urgencyDetected
                ? 'Coercive urgency or account-action prompts flagged by visual inspection.'
                : 'No coercive urgency prompts reported by visual inspection.'}
            </p>
          </div>
        </div>
      </div>

      {/* Real-Time Browser Network, Redirect & API Call Telemetry */}
      {(() => {
        const netReqs = Array.isArray(raw?.network_requests) && raw.network_requests.length > 0
          ? raw.network_requests
          : (Array.isArray(browserStreamState?.networkRequests) ? browserStreamState.networkRequests : []);
        const thirdParties = Array.isArray(raw?.third_party_domains) && raw.third_party_domains.length > 0
          ? raw.third_party_domains
          : (Array.isArray(browserStreamState?.thirdPartyDomains) ? browserStreamState.thirdPartyDomains : []);
        const finalUrl = raw?.final_url || effectiveDomData?.final_url || browserStreamState?.finalUrl || null;
        const httpStatus = raw?.http_status ?? effectiveDomData?.http_status ?? browserStreamState?.httpStatus ?? null;
        const extScripts = raw?.external_scripts ?? effectiveDomData?.external_scripts ?? browserStreamState?.externalScripts ?? 0;
        const apiCalls = raw?.api_calls_count ?? effectiveDomData?.api_calls_count ?? browserStreamState?.apiCallsCount ?? 0;
        const redirects = Array.isArray(raw?.redirect_chain) && raw.redirect_chain.length > 0
          ? raw.redirect_chain
          : (Array.isArray(effectiveDomData?.redirect_chain) && effectiveDomData.redirect_chain.length > 0
              ? effectiveDomData.redirect_chain
              : (browserStreamState?.redirectChain || []));

        if (!finalUrl && httpStatus === null && netReqs.length === 0) return null;

        return (
          <div className="kpi-card p-4 space-y-2.5 bg-[var(--cream-light)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-ink/20">
              <span className="text-xs font-black uppercase text-ink">
                Isolated Browser Network &amp; API Call Inspection
              </span>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono font-bold">
                {httpStatus !== null && (
                  <span className="px-2 py-0.5 rounded bg-[var(--cream)] border border-ink/30 text-ink">
                    HTTP {httpStatus}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-[var(--cream)] border border-ink/30 text-ink">
                  Requests: {netReqs.length} ({apiCalls} XHR/Fetch)
                </span>
                <span className="px-2 py-0.5 rounded bg-[var(--cream)] border border-ink/30 text-ink">
                  Scripts: {extScripts} • 3rd-Party Hosts: {thirdParties.length}
                </span>
              </div>
            </div>

            {finalUrl && (
              <div className="text-[11px] font-mono text-ink bg-[var(--cream)] px-2.5 py-1.5 rounded border border-ink/20 break-all">
                <strong className="text-[var(--muted)] mr-1.5">Final Destination:</strong>
                {finalUrl}
                {redirects.length > 1 ? ` (${redirects.length - 1} redirect hop(s))` : ''}
              </div>
            )}

            {netReqs.length > 0 && (
              <div className="max-h-44 overflow-y-auto space-y-1 text-[10px] font-mono">
                {netReqs.slice(0, 25).map((req, idx) => (
                  <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded bg-[var(--cream)] border border-ink/15">
                    <span className="text-ink truncate max-w-[70%]">
                      <strong className="text-[var(--teal)] mr-1">{req.method || 'GET'}</strong>
                      <span className="text-[var(--muted)] mr-1">[{req.resource_type || 'other'}]</span>
                      {req.url}
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {req.is_third_party && (
                        <span className="px-1 py-0.5 rounded bg-[var(--amber)] text-ink font-bold">3RD-PARTY</span>
                      )}
                      {req.blocked ? (
                        <span className="px-1 py-0.5 rounded bg-[var(--crimson)] text-white font-bold">BLOCKED</span>
                      ) : (
                        <span className="font-bold text-ink">{req.status ?? '—'}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
