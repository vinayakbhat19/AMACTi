import React, { useState } from 'react';
import { ThumbsUp, ThumbsDown, Send, CheckCircle2, AlertCircle, Sparkles, MessageSquare } from 'lucide-react';
import { submitAnalystFeedback } from '../api/client';

export default function FeedbackPanel({ investigationId, currentVerdict }) {
  const [actualVerdict, setActualVerdict] = useState(currentVerdict || 'MALICIOUS');
  const [isFalsePositive, setIsFalsePositive] = useState(false);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const TEMPLATES = [
    'Confirmed fraudulent banking clone with credential harvesting inputs.',
    'Verified unauthorized brand logo impersonation without legitimate MX records.',
    'Benign internal organizational portal mistakenly flagged.',
    'Fast-flux disposable TLD with high Shannon entropy.'
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!investigationId || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await submitAnalystFeedback(investigationId, actualVerdict, notes, isFalsePositive);
      setSubmitted(true);
    } catch (err) {
      alert('Error submitting feedback: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-subtle relative overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-borderSubtle">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-display font-bold text-white tracking-tight">
              SOC Analyst Triage & Feedback Loop
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-semibold uppercase">
              Continuous Learning
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Analyst annotations trigger XGBoost model re-calibration and index verified ground-truth nodes in Neo4j episodic graph memory.
          </p>
        </div>
      </div>

      {submitted ? (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-3 text-emerald-300 animate-slide-up">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <div className="text-xs space-y-0.5">
            <strong className="block text-emerald-200">Incident Feedback Successfully Committed:</strong>
            <span>
              The ML feature weights and episodic memory graph have logged this analyst calibration for investigation #{investigationId?.substring(0, 8)}.
            </span>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Verdict Selection */}
            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1.5 uppercase font-semibold">
                Analyst Verified Verdict
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActualVerdict('MALICIOUS');
                    setIsFalsePositive(currentVerdict === 'BENIGN');
                  }}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition active:scale-[0.98] ${
                    actualVerdict === 'MALICIOUS'
                      ? 'bg-rose-500/20 border-rose-500 text-rose-300 shadow-glow-rose'
                      : 'bg-background border-surfaceBorder text-slate-400 hover:text-white hover:bg-surface2'
                  }`}
                >
                  <ThumbsDown className="w-4 h-4" />
                  <span>MALICIOUS</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActualVerdict('BENIGN');
                    setIsFalsePositive(currentVerdict === 'MALICIOUS');
                  }}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition active:scale-[0.98] ${
                    actualVerdict === 'BENIGN'
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 shadow-glow-emerald'
                      : 'bg-background border-surfaceBorder text-slate-400 hover:text-white hover:bg-surface2'
                  }`}
                >
                  <ThumbsUp className="w-4 h-4" />
                  <span>BENIGN</span>
                </button>
              </div>
            </div>

            {/* False Positive Toggle */}
            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1.5 uppercase font-semibold">
                Alert Classification
              </label>
              <label className="flex items-center gap-3 p-2.5 rounded-xl border border-surfaceBorder bg-background cursor-pointer hover:bg-surface2 transition">
                <input
                  type="checkbox"
                  checked={isFalsePositive}
                  onChange={(e) => setIsFalsePositive(e.target.checked)}
                  className="rounded border-slate-700 text-sky-500 focus:ring-sky-500 w-4 h-4"
                />
                <div className="text-xs">
                  <span className="font-mono text-white block">Flag as False Positive / Negative</span>
                  <span className="text-slate-400 text-[11px]">
                    Corrects adversarial tribunal & adjusts consensus heuristics.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Analyst Notes */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-mono text-slate-400 uppercase font-semibold">
                Analyst Forensic Notes & Remediation Rationale
              </label>
              <span className="text-[10px] font-mono text-slate-500">Optional annotation</span>
            </div>

            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document specific observed TTPs, actor indicators, or reasons for override..."
              className="w-full p-3 bg-background rounded-xl border border-surfaceBorder text-slate-200 placeholder-slate-500 text-xs font-sans focus:border-sky-500/60 focus:ring-1 focus:ring-sky-500/20 focus:outline-none transition"
            />

            {/* Template shortcuts */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {TEMPLATES.map((tmpl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setNotes(tmpl)}
                  className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface2 border border-borderSubtle text-slate-400 hover:text-white hover:border-sky-500/40 transition"
                >
                  {tmpl.substring(0, 32)}...
                </button>
              ))}
            </div>
          </div>

          {/* Submit */}
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-medium text-xs font-mono flex items-center gap-2 shadow-glow-cyan transition active:scale-[0.98] disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Recording Feedback...' : 'Commit Analyst Annotation'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
