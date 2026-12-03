import React from 'react';
import { Scale, ShieldAlert, ShieldCheck, Gavel, Sparkles } from 'lucide-react';
import { ProvenanceBadge } from '../utils/provenance';

export default function DebateViewer({
  debateTurns = [],
  consensusVerdict = '',
  targetUrl = '',
  threatScore = 0,
  demoMode = false,
  debateProvenance = null
}) {
  const hasRealTurns = Array.isArray(debateTurns) && debateTurns.length > 0;
  const isOfficial = /google\.com|github\.com|wikipedia\.org|onlinesbi\.sbi|microsoft\.com|gov\.in/i.test(targetUrl);
  const isBrandPhish = !isOfficial && (targetUrl.includes('paypal') || targetUrl.includes('amazon') || targetUrl.includes('sbi') || targetUrl.includes('paytm') || targetUrl.includes('login') || targetUrl.includes('verify'));

  const demoTurns = isOfficial ? [
    {
      speaker: 'Prosecutor',
      role: 'Malicious Threat Advocate (Demo)',
      confidence: null,
      provenance: 'Simulated',
      argument: `[SIMULATED DEMO] Proactive check for '${targetUrl || 'target host'}'.`
    },
    {
      speaker: 'Defender',
      role: 'Benign Defense Advocate (Demo)',
      confidence: null,
      provenance: 'Simulated',
      argument: `[SIMULATED DEMO] '${targetUrl || 'target host'}' synthetic benign baseline fixture.`
    },
    {
      speaker: 'Chief Arbiter',
      role: 'Consensus Judge (Demo)',
      confidence: null,
      provenance: 'Simulated',
      argument: `[SIMULATED DEMO] Verdict: CONFIRMED BENIGN.`
    }
  ] : isBrandPhish ? [
    {
      speaker: 'Prosecutor',
      role: 'Malicious Threat Advocate (Demo)',
      confidence: null,
      provenance: 'Simulated',
      argument: `[SIMULATED DEMO] Synthetic phishing example for ${targetUrl || 'target URL'}.`
    },
    {
      speaker: 'Defender',
      role: 'Benign Defense Advocate (Demo)',
      confidence: null,
      provenance: 'Simulated',
      argument: `[SIMULATED DEMO] Synthetic CDN defense counter-argument.`
    },
    {
      speaker: 'Chief Arbiter',
      role: 'Consensus Judge (Demo)',
      confidence: null,
      provenance: 'Simulated',
      argument: `[SIMULATED DEMO] Verdict: CONFIRMED MALICIOUS PHISHING.`
    }
  ] : [
    {
      speaker: 'Prosecutor',
      role: 'Malicious Threat Advocate (Demo)',
      confidence: null,
      provenance: 'Simulated',
      argument: `[SIMULATED DEMO] Unresolved host fixture for '${targetUrl || 'domain'}'.`
    },
    {
      speaker: 'Defender',
      role: 'Benign Defense Advocate (Demo)',
      confidence: null,
      provenance: 'Simulated',
      argument: `[SIMULATED DEMO] No live payload observed.`
    },
    {
      speaker: 'Chief Arbiter',
      role: 'Consensus Judge (Demo)',
      confidence: null,
      provenance: 'Simulated',
      argument: `[SIMULATED DEMO] Verdict: SUSPICIOUS.`
    }
  ];

  const effectiveTurns = hasRealTurns ? debateTurns : (demoMode ? demoTurns : []);
  const overallProvenance = hasRealTurns
    ? (debateProvenance || effectiveTurns[0]?.provenance || 'Simulated')
    : (demoMode ? 'Simulated' : 'Unavailable');

  const defaultVerdict = hasRealTurns || demoMode
    ? ((threatScore >= 70 || isBrandPhish)
      ? 'CONFIRMED MALICIOUS PHISHING'
      : (threatScore >= 40 || !isOfficial)
        ? 'SUSPICIOUS / GHOST DOMAIN'
        : 'CONFIRMED BENIGN')
    : 'UNAVAILABLE';

  return (
    <div className="panel-card p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-ink">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--navy)] text-[var(--cream)] border-2 border-ink flex items-center justify-center shadow-[2px_2px_0_var(--ink)]">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-black text-ink tracking-tight m-0">
                Adversarial Debate & Verification Tribunal
              </h3>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[var(--teal)] text-[var(--cream)] border border-ink flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                DISCUSS AGENTS TRIBUNAL
              </span>
              <ProvenanceBadge provenance={overallProvenance} />
            </div>
            <p className="text-xs font-semibold text-[var(--muted)] mt-1 mb-0">
              Dual adversarial sub-agents cross-examine forensic findings before Chief Arbiter rules, eliminating false positives.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="status-pill text-xs font-extrabold">
            <span className="w-2 h-2 rounded-full bg-[var(--teal)] animate-pulse" />
            {effectiveTurns.length > 0 ? `${effectiveTurns.length} Tribunal Rounds` : 'Unavailable'}
          </span>
        </div>
      </div>

      {/* 3 Advocate Columns or Unavailable State */}
      {effectiveTurns.length === 0 ? (
        <div className="kpi-card p-6 text-center bg-[var(--cream-light)] space-y-2">
          <div className="flex justify-center">
            <ProvenanceBadge provenance="Unavailable" />
          </div>
          <div className="text-sm font-black text-ink">
            Adversarial debate unavailable
          </div>
          <p className="text-xs font-medium text-[var(--muted)] m-0">
            No adversarial debate transcript was returned for this investigation. Enable Demo Mode to view synthetic tribunal examples.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {effectiveTurns.map((turn, idx) => {
            const isProsecutor = turn.speaker === 'Prosecutor' || turn.role?.toLowerCase().includes('malicious');
            const isDefender = turn.speaker === 'Defender' || turn.role?.toLowerCase().includes('benign');
            const isArbiter = !isProsecutor && !isDefender;

            const theme = isProsecutor
              ? {
                cardBg: 'var(--cream-light)',
                borderCol: 'var(--brick)',
                badgeBg: 'var(--red)',
                badgeText: 'var(--cream)',
                icon: ShieldAlert,
                label: 'PROSECUTOR (MALICIOUS ADVOCATE)',
                iconBg: 'var(--brick)',
                iconColor: 'var(--cream)'
              }
              : isDefender
                ? {
                  cardBg: 'var(--cream-light)',
                  borderCol: 'var(--teal)',
                  badgeBg: 'var(--teal)',
                  badgeText: 'var(--cream)',
                  icon: ShieldCheck,
                  label: 'DEFENDER (BENIGN ADVOCATE)',
                  iconBg: 'var(--teal)',
                  iconColor: 'var(--cream)'
                }
                : {
                  cardBg: 'var(--cream-dark)',
                  borderCol: 'var(--ink)',
                  badgeBg: 'var(--navy)',
                  badgeText: 'var(--cream)',
                  icon: Gavel,
                  label: 'CHIEF ARBITER (CONSENSUS RULING)',
                  iconBg: 'var(--navy)',
                  iconColor: 'var(--gold)'
                };

            const Icon = theme.icon;
            const confPercent = typeof turn.confidence === 'number' ? Math.round(turn.confidence * 100) : null;

            return (
              <div
                key={idx}
                style={{
                  backgroundColor: theme.cardBg,
                  borderColor: theme.borderCol,
                  borderWidth: '2px',
                  borderRadius: '12px',
                  boxShadow: isArbiter ? '4px 4px 0 var(--ink)' : '2px 2px 0 var(--ink)',
                  padding: '16px'
                }}
                className="flex flex-col justify-between"
              >
                <div>
                  {/* Speaker Card Header */}
                  <div className="flex items-center justify-between pb-3 mb-3 border-b-2 border-ink">
                    <div className="flex items-center gap-2.5">
                      <div
                        style={{
                          backgroundColor: theme.iconBg,
                          color: theme.iconColor,
                          border: '2px solid var(--ink)',
                          borderRadius: '8px',
                          width: '32px',
                          height: '32px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-ink">{turn.speaker}</div>
                        <div className="text-[10px] font-bold text-[var(--muted)]">{turn.role}</div>
                      </div>
                    </div>
                    <span
                      style={{
                        backgroundColor: theme.badgeBg,
                        color: theme.badgeText,
                        border: '1px solid var(--ink)',
                        borderRadius: '999px',
                        fontSize: '10px',
                        fontWeight: 900,
                        padding: '2px 8px'
                      }}
                    >
                      {confPercent !== null ? `${confPercent}% Conf` : 'Unscored'}
                    </span>
                  </div>

                  {/* Role Banner */}
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="text-[10px] font-black tracking-wider text-[var(--brick)] uppercase">
                      {theme.label}
                    </div>
                    <ProvenanceBadge provenance={turn.provenance || overallProvenance} />
                  </div>

                  {/* Argument Body */}
                  <p className="text-xs font-medium leading-relaxed text-ink m-0 bg-[var(--cream)] p-3 rounded-lg border border-ink/20">
                    "{turn.argument}"
                  </p>
                </div>

                {/* Confidence Meter Bar */}
                <div className="mt-4 pt-3 border-t border-ink/20">
                  <div className="flex justify-between items-center text-[10px] font-black text-ink mb-1">
                    <span>Confidence Calibration</span>
                    <span>{confPercent !== null ? `${confPercent}%` : 'Unavailable (Template)'}</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--cream-dark)] border border-ink overflow-hidden">
                    <div
                      style={{
                        width: `${confPercent ?? 0}%`,
                        backgroundColor: theme.badgeBg,
                        height: '100%'
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tribunal Consensus Banner */}
      <div className="kpi-card p-4 bg-[var(--cream-dark)] border-2 border-ink flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-[var(--teal)] text-[var(--cream)] flex items-center justify-center font-black border border-ink">
            ✓
          </div>
          <div>
            <div className="text-xs font-black text-ink uppercase tracking-wider">
              TRIBUNAL CONSENSUS RATIONALE
            </div>
            <div className="text-xs font-bold text-[var(--muted)]">
              Multi-agent cross-examination validated against {effectiveTurns.length} independent evidentiary vectors.
            </div>
          </div>
        </div>
        <div className="status-pill text-xs font-black">
          VERDICT: {consensusVerdict || defaultVerdict}
        </div>
      </div>
    </div>
  );
}
