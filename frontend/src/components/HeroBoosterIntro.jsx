import React, { useState, useEffect, useRef } from 'react';
import { Search, Globe, Rocket, Zap, CornerDownLeft, Sparkles, AlertCircle, Copy, HelpCircle, Flame } from 'lucide-react';
import gsap from 'gsap';

const PRESETS = [
  {
    label: '🔴 SBI YONO Scam',
    url: 'http://sbi-reward-points-claim.xyz/sbi/verify',
    tag: 'Banking Clone'
  },
  {
    label: '🔴 Paytm KYC Fraud',
    url: 'http://paytm-kyc-verify-update.top/login.php',
    tag: 'UPI Scam'
  },
  {
    label: '🔴 Income Tax Spoof',
    url: 'http://incometax-gov-refund-claim.online/portal',
    tag: 'Govt Fraud'
  },
  {
    label: '🟢 Official SBI Portal',
    url: 'https://onlinesbi.sbi',
    tag: 'Legitimate Bank'
  },
  {
    label: '🟢 GitHub Official',
    url: 'https://github.com',
    tag: 'Enterprise'
  },
  {
    label: '🟢 Wikipedia Security',
    url: 'https://www.wikipedia.org/wiki/Computer_security',
    tag: 'Benign Wiki'
  }
];

export default function HeroBoosterIntro({ onInvestigate, isLoading }) {
  const [url, setUrl] = useState('');
  const [validationError, setValidationError] = useState('');
  const [characterReady, setCharacterReady] = useState(false);

  const characterRef = useRef(null);
  const thrusterRef = useRef(null);
  const questionMarkRef = useRef(null);
  const speechBubbleRef = useRef(null);
  const consoleBoxRef = useRef(null);

  useEffect(() => {
    // GSAP Intro Sequence: Booster Character enters from left, zooms to middle, shows ? and speech
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => setCharacterReady(true)
      });

      // 1. Initial State: Far left off-screen, tilted forward in flight
      gsap.set(characterRef.current, {
        x: -400,
        y: 40,
        rotation: 25,
        scale: 0.65,
        opacity: 1
      });

      gsap.set(questionMarkRef.current, {
        scale: 0,
        rotation: -45,
        opacity: 0
      });

      gsap.set(speechBubbleRef.current, {
        scale: 0,
        opacity: 0,
        y: 20
      });

      gsap.set(consoleBoxRef.current, {
        opacity: 0,
        y: 40
      });

      // 2. Flight path: Swoop in rapidly with booster flame
      tl.to(characterRef.current, {
        x: 0,
        y: -10,
        rotation: -8,
        scale: 1.1,
        duration: 1.2,
        ease: 'power3.out'
      })
      // 3. Elastic bounce & settle into center
      .to(characterRef.current, {
        y: 0,
        rotation: 0,
        scale: 1,
        duration: 0.7,
        ease: 'elastic.out(1, 0.5)'
      })
      // 4. Pop up big Question Mark "?" above head
      .to(questionMarkRef.current, {
        scale: 1.3,
        rotation: 12,
        opacity: 1,
        duration: 0.4,
        ease: 'back.out(2)'
      }, '-=0.2')
      .to(questionMarkRef.current, {
        scale: 1,
        rotation: 0,
        duration: 0.3,
        ease: 'power1.out'
      })
      // 5. Unveil speech bubble
      .to(speechBubbleRef.current, {
        scale: 1,
        opacity: 1,
        y: 0,
        duration: 0.5,
        ease: 'back.out(1.5)'
      }, '-=0.1')
      // 6. Reveal the Link Submission Box
      .to(consoleBoxRef.current, {
        opacity: 1,
        y: 0,
        duration: 0.6,
        ease: 'power2.out'
      }, '-=0.2')
      // 7. Continuous hovering animation for character & question mark
      .to(characterRef.current, {
        y: -10,
        repeat: -1,
        yoyo: true,
        duration: 1.8,
        ease: 'sine.inOut'
      })
      .to(questionMarkRef.current, {
        y: -6,
        rotation: 8,
        repeat: -1,
        yoyo: true,
        duration: 1.4,
        ease: 'sine.inOut'
      }, '<');
    });

    return () => ctx.revert();
  }, []);

  const validateUrl = (value) => {
    if (!value.trim()) return false;
    try {
      const parsed = new URL(value.includes('://') ? value : `http://${value}`);
      return Boolean(parsed.hostname);
    } catch {
      return false;
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanUrl = url.trim();
    if (!cleanUrl || isLoading) return;

    if (!validateUrl(cleanUrl)) {
      setValidationError('Please enter a valid URL or hostname (e.g. https://domain.com/login)');
      return;
    }

    setValidationError('');
    onInvestigate(cleanUrl);
  };

  const handleSelectPreset = (presetUrl) => {
    setUrl(presetUrl);
    setValidationError('');
    onInvestigate(presetUrl);
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        setValidationError('');
      }
    } catch (err) {
      console.warn('Clipboard read failed:', err);
    }
  };

  return (
    <div className="relative w-full max-w-5xl mx-auto pt-4 pb-8 flex flex-col items-center">
      {/* Background ambient lighting */}
      <div className="absolute top-10 left-1/2 -translate-x-1/2 w-96 h-48 bg-sky-500/15 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute top-20 right-1/4 w-72 h-40 bg-purple-500/15 rounded-full blur-3xl pointer-events-none"></div>

      {/* 1. Animated Character With Rocket Booster & Question Mark */}
      <div className="relative flex flex-col items-center mb-6 z-10">
        <div ref={characterRef} className="relative flex flex-col items-center select-none cursor-pointer">
          {/* Question Mark Pop-up */}
          <div
            ref={questionMarkRef}
            className="absolute -top-12 sm:-top-14 bg-gradient-to-r from-amber-400 via-rose-500 to-amber-300 text-black font-black text-2xl sm:text-3xl px-3 py-1 rounded-2xl shadow-glow-amber border-2 border-white flex items-center justify-center animate-bounce"
          >
            ❓ WHAT?!
          </div>

          {/* CyberBot Character Avatar */}
          <div className="relative">
            {/* Rocket Thruster Fire Flame */}
            <div
              ref={thrusterRef}
              className="absolute -bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center animate-pulse"
            >
              <div className="w-4 h-7 bg-gradient-to-b from-sky-300 via-amber-400 to-rose-600 rounded-full blur-[1px] animate-pulse"></div>
              <div className="w-2 h-4 bg-yellow-200 rounded-full -mt-5 animate-ping opacity-75"></div>
            </div>

            {/* Jetpack Wings & Body */}
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-tr from-slate-900 via-surface to-sky-950 border-2 border-sky-400/60 shadow-glow-cyan flex items-center justify-center text-4xl sm:text-5xl backdrop-blur-xl group">
              <span className="filter drop-shadow-[0_0_10px_rgba(56,189,248,0.8)]">
                🤖
              </span>

              {/* Pilot Jetpack Badge */}
              <div className="absolute -bottom-2 -right-2 px-2 py-0.5 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 text-[10px] font-mono font-bold text-white border border-white/30 shadow-md">
                SCOUT
              </div>
            </div>
          </div>
        </div>

        {/* Floating Speech Bubble */}
        <div
          ref={speechBubbleRef}
          className="mt-6 max-w-md text-center bg-surface/90 border border-sky-500/30 rounded-2xl px-5 py-3 shadow-2xl backdrop-blur-xl relative"
        >
          <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-surface rotate-45 border-l border-t border-sky-500/30"></div>
          <p className="text-sm sm:text-base font-display font-semibold text-white">
            "Wait! What is this link?! <span className="text-sky-400">Paste it below</span> and my 9-agent office will tear it apart!"
          </p>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            Zero-Shot Autonomous CTI • Real-Time Playwright Screen Capture • Adversarial Debate
          </p>
        </div>
      </div>

      {/* 2. The Link Submission Box */}
      <div
        ref={consoleBoxRef}
        className="w-full bg-gradient-to-b from-surface/95 via-surface2/90 to-surface/95 rounded-3xl border border-sky-500/30 p-5 sm:p-7 shadow-2xl backdrop-blur-2xl relative z-10"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-white flex items-center gap-2">
                <span>Target Link Ingestion Terminal</span>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  ● READY FOR DISPATCH
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Paste <span className="text-sky-300 font-medium">any URL or domain</span> — benign, phishing, shortened, or raw IP.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePasteClipboard}
            className="self-start sm:self-center px-3 py-1.5 rounded-xl bg-surface hover:bg-surfaceHover border border-borderSubtle text-xs font-mono text-slate-300 hover:text-white flex items-center gap-1.5 transition active:scale-95"
          >
            <Copy className="w-3.5 h-3.5 text-sky-400" />
            <span>Paste from Clipboard</span>
          </button>
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-sky-400 transition-colors">
                <Search className="w-5 h-5" />
              </div>

              <input
                type="text"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (validationError) setValidationError('');
                }}
                disabled={isLoading}
                placeholder="Paste ANY link to inspect (e.g. https://onlinesbi.sbi, http://sbi-scam.xyz, https://github.com)..."
                className="w-full pl-12 pr-20 py-4 bg-background/90 text-white placeholder-slate-500 text-sm font-mono rounded-2xl border border-surfaceBorder focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none transition shadow-inner disabled:opacity-50"
              />

              {url && (
                <button
                  type="button"
                  onClick={() => setUrl('')}
                  className="absolute inset-y-0 right-3 my-auto text-xs font-mono text-slate-400 hover:text-white px-2.5 py-1 rounded-lg hover:bg-surface2 transition h-fit"
                >
                  Clear
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading || !url.trim()}
              className="px-8 py-4 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-glow-cyan transition-all disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98] shrink-0"
            >
              {isLoading ? (
                <>
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  <span>Dispatching Office...</span>
                </>
              ) : (
                <>
                  <Rocket className="w-5 h-5 text-amber-300 animate-pulse" />
                  <span>ANALYZE LINK</span>
                  <CornerDownLeft className="w-4 h-4 opacity-70 hidden sm:inline" />
                </>
              )}
            </button>
          </div>

          {validationError && (
            <p className="text-xs font-mono text-rose-400 flex items-center gap-1.5 pt-1">
              <AlertCircle className="w-4 h-4" />
              {validationError}
            </p>
          )}

          {/* Quick Preset Test Pills */}
          <div className="pt-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono mb-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Or click a sample link to test immediately:</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleSelectPreset(p.url)}
                  className="px-3 py-1.5 rounded-xl bg-surface2/80 hover:bg-sky-500/20 border border-borderSubtle hover:border-sky-500/40 text-xs font-mono text-slate-300 hover:text-white transition flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                >
                  <span>{p.label}</span>
                  <span className="text-[10px] text-slate-400 bg-background/60 px-1.5 py-0.5 rounded">
                    {p.tag}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
