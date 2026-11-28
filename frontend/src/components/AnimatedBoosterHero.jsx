import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Rocket,
  Search,
  Upload,
  Sparkles,
  ArrowDown,
  FastForward,
  AlertTriangle,
  CheckCircle,
  HelpCircle,
  Globe,
  ClipboardPaste,
  ShieldAlert
} from 'lucide-react';

const SAMPLES = [
  { label: 'PayPal Phish', url: 'https://secure-login.update-paypal.com/verify', tag: 'Banking Clone' },
  { label: 'Amazon Scam', url: 'https://claim-amazon-voucher.tk/win', tag: 'Voucher Fraud' },
  { label: 'Admin Shell', url: 'http://192.168.1.105/shell.php?cmd=whoami', tag: 'Web Shell C2' },
  { label: 'Google Docs', url: 'https://docs.google.com/document/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit', tag: 'Benign Doc' }
];

export default function AnimatedBoosterHero({ onAnalyze, onDismiss, isAnalyzing = false }) {
  const [stage, setStage] = useState('flying'); // 'flying' | 'looping' | 'landed' | 'ready'
  const [url, setUrl] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef(null);

  // Sequence:
  // 0s: Flies from left
  // 1.2s: 360-degree loop in the middle
  // 2.2s: Lands with spring bounce
  // 2.8s: Input card springs up
  useEffect(() => {
    const t1 = setTimeout(() => setStage('looping'), 1000);
    const t2 = setTimeout(() => setStage('landed'), 2000);
    const t3 = setTimeout(() => setStage('ready'), 2600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  const handleSkip = () => {
    setStage('ready');
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    const target = url.trim();
    if (!target) return;
    onAnalyze(target);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      if (typeof text === 'string') {
        const match = text.match(/https?:\/\/[^\s"',]+/i);
        const extracted = match ? match[0] : text.trim().split('\n')[0].trim();
        if (extracted) {
          setUrl(extracted);
          onAnalyze(extracted);
        }
      }
    };
    reader.readAsText(file);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrl(text.trim());
    } catch {
      // fallback
    }
  };

  const isQuickReady = stage === 'ready' || stage === 'landed';

  return (
    <div className="relative min-h-[92vh] flex flex-col items-center justify-center px-4 py-8 overflow-hidden bg-gradient-to-b from-[#181a20] via-[#20242c] to-[#16181e] text-white">
      {/* Ambient background glow & grid lines */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(35,123,132,0.22),transparent)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_40%_at_50%_90%,rgba(169,91,74,0.18),transparent)] pointer-events-none" />
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
          backgroundSize: '40px 40px'
        }}
      />

      {/* Top action bar: Skip Intro Button */}
      <div className="absolute top-4 right-4 z-50 flex items-center gap-2">
        {stage !== 'ready' && (
          <motion.button
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={handleSkip}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-xs font-bold border border-white/20 backdrop-blur-md transition-all shadow-lg hover:scale-105"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>Skip Animation</span>
          </motion.button>
        )}
        <button
          onClick={onDismiss}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#237B84]/20 hover:bg-[#237B84]/30 text-[#4fd1c5] text-xs font-bold border border-[#237B84]/40 backdrop-blur-md transition-all"
        >
          <span>Enter Office Relay</span>
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Center Character Stage */}
      <div className="relative z-20 flex flex-col items-center max-w-4xl w-full">
        {/* Animated Booster Character */}
        <div className="relative h-44 sm:h-52 w-full flex items-center justify-center">
          <motion.div
            className="relative flex flex-col items-center select-none"
            initial={{ x: -700, y: 40, rotate: 25, scale: 0.7 }}
            animate={
              stage === 'flying'
                ? { x: -80, y: 10, rotate: 12, scale: 0.95 }
                : stage === 'looping'
                ? {
                    x: [0, 60, 0, -60, 0],
                    y: [-10, -50, -80, -20, 0],
                    rotate: [0, 180, 360, 540, 720],
                    scale: [1, 1.2, 1.1, 1.05, 1]
                  }
                : {
                    x: 0,
                    y: [0, -8, 0],
                    rotate: [0, -2, 0, 2, 0],
                    scale: 1
                  }
            }
            transition={
              stage === 'flying'
                ? { duration: 1.0, ease: 'easeOut' }
                : stage === 'looping'
                ? { duration: 1.1, ease: 'easeInOut' }
                : { y: { repeat: Infinity, duration: 2.2, ease: 'easeInOut' }, rotate: { repeat: Infinity, duration: 4, ease: 'easeInOut' } }
            }
          >
            {/* Pop-up Question Mark badge */}
            <AnimatePresence>
              {isQuickReady && (
                <motion.div
                  initial={{ scale: 0, y: 20, opacity: 0 }}
                  animate={{ scale: 1, y: 0, opacity: 1 }}
                  exit={{ scale: 0 }}
                  transition={{ type: 'spring', damping: 12, stiffness: 220 }}
                  className="absolute -top-12 sm:-top-14 z-30 px-4 py-1.5 rounded-2xl bg-gradient-to-r from-amber-400 via-rose-500 to-amber-300 text-black font-black text-xs sm:text-sm border-2 border-white shadow-[0_8px_25px_rgba(245,158,11,0.5)] flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="text-base">❓</span>
                  <span>WHAT IS THIS LINK?!</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Booster Thruster Flames */}
            <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
              <motion.div
                animate={{
                  scaleY: [1, 1.6, 1.1, 1.8, 1],
                  scaleX: [1, 0.9, 1.1, 0.85, 1],
                  opacity: [0.9, 1, 0.85, 1, 0.9]
                }}
                transition={{ repeat: Infinity, duration: 0.35, ease: 'linear' }}
                className="w-5 h-10 rounded-full bg-gradient-to-b from-cyan-300 via-amber-400 to-rose-600 blur-[2px] shadow-[0_0_20px_rgba(56,189,248,0.8)]"
              />
              <motion.div
                animate={{ scale: [1, 1.8, 1], opacity: [0.8, 0.2, 0.8] }}
                transition={{ repeat: Infinity, duration: 0.25 }}
                className="w-3 h-4 bg-yellow-200 rounded-full -mt-7 blur-[1px]"
              />
            </div>

            {/* Robot Pilot Body */}
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-gradient-to-tr from-[#17202A] via-[#233544] to-[#1A4C54] border-2 border-[#4fd1c5] shadow-[0_0_35px_rgba(35,123,132,0.6)] flex items-center justify-center text-5xl sm:text-6xl backdrop-blur-xl">
              <span className="filter drop-shadow-[0_0_12px_rgba(79,209,197,0.9)] animate-pulse">
                🤖
              </span>
              {/* Jetpack Wings */}
              <div className="absolute -left-3 top-8 w-4 h-10 rounded-l-lg bg-[#A95B4A] border border-white/20 shadow-md" />
              <div className="absolute -right-3 top-8 w-4 h-10 rounded-r-lg bg-[#A95B4A] border border-white/20 shadow-md" />
              {/* Pilot Role Badge */}
              <div className="absolute -bottom-2 px-2.5 py-0.5 rounded-full bg-[#237B84] text-[10px] font-black tracking-wider text-white border border-white/30 shadow-lg">
                NEXUS SCOUT
              </div>
            </div>
          </motion.div>
        </div>

        {/* Speech Bubble: "Wait! What is this link?!" */}
        <AnimatePresence>
          {isQuickReady && (
            <motion.div
              initial={{ opacity: 0, y: 15, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              className="mt-3 text-center max-w-xl px-5 py-3 rounded-2xl bg-white/5 border border-white/15 backdrop-blur-xl shadow-2xl"
            >
              <p className="text-base sm:text-lg font-bold text-white tracking-tight">
                "Wait! What is this link?! <span className="text-[#4fd1c5] underline decoration-[#237B84] underline-offset-4">Paste or upload it below</span> and our 8 specialist agents will investigate every hop!"
              </p>
              <p className="text-xs text-slate-300 font-mono mt-1">
                Domain Recon • Port Scan • SSL Audit • Brand Spoof • Malware Heuristics • Local LLM Thinking
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* The Big URL Upload / Input Terminal Box */}
        <AnimatePresence>
          {isQuickReady && (
            <motion.div
              initial={{ opacity: 0, y: 35, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', damping: 20, stiffness: 200, delay: 0.1 }}
              className="mt-6 w-full max-w-3xl rounded-3xl bg-slate-900/80 border-2 border-white/15 p-5 sm:p-7 shadow-[0_20px_60px_rgba(0,0,0,0.6)] backdrop-blur-2xl relative"
            >
              {/* Terminal header line */}
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#237B84]/30 border border-[#237B84] text-[#4fd1c5] flex items-center justify-center">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2 m-0">
                      Target URL Threat Ingestion
                    </h2>
                    <span className="text-xs text-slate-400 font-mono">
                      Type URL, Paste clipboard, or Drag & Drop file (.txt, .csv, .json)
                    </span>
                  </div>
                </div>
                <div className="hidden sm:flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    8 AGENTS READY
                  </span>
                </div>
              </div>

              {/* Main Input Form with Big Bar */}
              <form onSubmit={handleSubmit} className="space-y-3">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (event) => {
                        const text = event.target?.result;
                        if (typeof text === 'string') {
                          const match = text.match(/https?:\/\/[^\s"',]+/i);
                          const extracted = match ? match[0] : text.trim().split('\n')[0].trim();
                          if (extracted) {
                            setUrl(extracted);
                            onAnalyze(extracted);
                          }
                        }
                      };
                      reader.readAsText(file);
                    }
                  }}
                  className={`flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-2 rounded-2xl bg-black/40 border-2 transition-all ${
                    isDragOver
                      ? 'border-[#4fd1c5] bg-[#237B84]/15 ring-4 ring-[#237B84]/30'
                      : 'border-white/20 focus-within:border-[#4fd1c5] focus-within:ring-2 focus-within:ring-[#237B84]/40'
                  }`}
                >
                  <div className="flex items-center gap-2 flex-1 px-3">
                    <Search className="w-5 h-5 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="Enter suspicious URL (e.g. https://secure-login.update-paypal.com/verify)"
                      className="w-full h-12 bg-transparent text-white font-mono text-sm sm:text-base placeholder-slate-400 focus:outline-none"
                    />
                    {url && (
                      <button
                        type="button"
                        onClick={() => setUrl('')}
                        className="text-xs text-slate-400 hover:text-white px-1.5 py-0.5 rounded bg-white/10"
                      >
                        ✕
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handlePaste}
                      title="Paste from clipboard"
                      className="p-2 text-slate-300 hover:text-[#4fd1c5] rounded-xl hover:bg-white/10 transition-colors"
                    >
                      <ClipboardPaste className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Buttons group */}
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      accept=".txt,.csv,.json"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 h-12 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-black border border-white/35 flex items-center gap-1.5 transition-all active:scale-95 shadow-md whitespace-nowrap"
                      title="Upload .txt, .csv, or .json file containing URLs"
                    >
                      <Upload className="w-4 h-4 text-white" />
                      <span>Upload File</span>
                    </button>

                    <button
                      type="submit"
                      disabled={isAnalyzing || !url.trim()}
                      className="px-6 h-12 rounded-xl bg-gradient-to-r from-[#A95B4A] via-[#B86856] to-[#8C4738] hover:brightness-110 text-white font-black text-sm tracking-wide border-2 border-white/40 shadow-[0_4px_20px_rgba(169,91,74,0.6)] flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <Rocket className="w-4 h-4 text-white" />
                      <span>{isAnalyzing ? 'Analyzing…' : 'Analyze URL'}</span>
                    </button>
                  </div>
                </div>

                {/* Quick sample chips */}
                <div className="flex items-center gap-2 flex-wrap pt-2">
                  <span className="text-xs font-bold text-slate-400">Quick Test Samples:</span>
                  {SAMPLES.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => {
                        setUrl(s.url);
                        onAnalyze(s.url);
                      }}
                      className="text-xs font-semibold px-3 py-1 rounded-full bg-white/10 hover:bg-[#237B84]/30 hover:text-[#4fd1c5] text-slate-200 border border-white/15 transition-all hover:scale-105"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scroll indicator */}
        <AnimatePresence>
          {isQuickReady && (
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, y: [0, 6, 0] }}
              transition={{ y: { repeat: Infinity, duration: 1.8 } }}
              onClick={onDismiss}
              className="mt-8 flex flex-col items-center gap-1 text-slate-400 hover:text-[#4fd1c5] transition-colors cursor-pointer group"
            >
              <span className="text-xs font-bold tracking-wider uppercase group-hover:underline">
                Scroll to Agent Office Relay
              </span>
              <ArrowDown className="w-4 h-4 text-[#4fd1c5]" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
