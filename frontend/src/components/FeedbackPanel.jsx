import React, { useState } from 'react';
import { ThumbsUp, ThumbsDown, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { submitAnalystFeedback } from '../api/client';

export default function FeedbackPanel({ investigationId, currentVerdict }) {
  const [actualVerdict, setActualVerdict] = useState(currentVerdict || 'MALICIOUS');
  const [isFalsePositive, setIsFalsePositive] = useState(false);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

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
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-xl mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <div>
          <h3 className="text-base font-display font-bold text-white">
            SOC Analyst Feedback & Continuous Learning Loop
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Analyst annotations trigger model re-weighting and update the episodic memory graph with verified ground truth.
          </p>
        </div>
      </div>

      {submitted ? (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-3 text-emerald-300">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <div className="text-xs">
            <strong>Feedback Recorded:</strong> The ML classifier feature weights and episodic memory graph have logged this incident calibration.
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono text-slate-400 mb-1.5">
                Analyst Verified Verdict
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActualVerdict('MALICIOUS');
                    setIsFalsePositive(currentVerdict === 'BENIGN');
                  }}
                  className={`py-2 px-3 rounded-lg border text-xs font-mono font-semibold flex items-center justify-center gap-2 transition ${
                    actualVerdict === 'MALICIOUS'
                      ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                      : 'bg-background border-borderSubtle text-slate-400 hover:text-white'
                  }`}
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                  <span>MALICIOUS</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActualVerdict('BENIGN');
                    setIsFalsePositive(currentVerdict === 'MALICIOUS');
                  }}
                  className={`py-2 px-3 rounded-lg border text-xs font-mono font-semibold flex items-center justify-center gap-2 transition ${
                    actualVerdict === 'BENIGN'
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-background border-borderSubtle text-slate-400 hover:text-white'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>BENIGN</span>
                </button>
              </div>
            </div>

            <div className="flex items-center sm:pt-6">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-mono text-slate-300">
                <input
                  type="checkbox"
                  checked={isFalsePositive}
                  onChange={(e) => setIsFalsePositive(e.target.checked)}
                  className="rounded bg-background border-borderSubtle text-blue-600 focus:ring-0"
                />
                <span>Flag as False Positive / Calibration Error</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono text-slate-400 mb-1.5">
              Analyst Notes & Context
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Validated with bank CERT; spoofed login form matches newly registered campaign..."
              className="w-full bg-background border border-borderSubtle rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium transition flex items-center gap-2 shadow-lg shadow-blue-600/20"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Recording...' : 'Submit Annotation'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
