import React, { useState } from 'react';
import { Check, Loader2, ArrowLeft, RotateCcw } from 'lucide-react';

export default function ApprovalPage({
  selectedService,
  activeIncidentId,
  draftRca,
  verificationResult,
  isVerifyingFix,
  onVerifyFix,
  appliedFixResult,
  isApplyingFix,
  onApplyFix,
  onReset,
  onNavigate,
}) {
  const [pushToRemote, setPushToRemote] = useState(false);
  const isReadOnlyRepo = !selectedService?.repo_path;

  if (!draftRca) {
    return (
      <div className="max-w-2xl mx-auto glass-panel p-8 text-center space-y-3">
        <h2 className="text-base font-semibold text-white">Fix Simulation &amp; Approval</h2>
        <p className="text-xs text-zinc-400">Run an RCA diagnosis first to review a proposed fix.</p>
        <button
          type="button"
          onClick={() => onNavigate('investigate')}
          className="px-4 py-2 rounded-xl bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Go to RCA Report
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Fix Simulation &amp; Approval</h2>
          <p className="text-xs text-zinc-400 font-mono">{activeIncidentId}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('investigate')}
          className="px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-zinc-300 inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
      </div>

      <div className="glass-panel p-5 space-y-2 text-xs">
        <div className="text-zinc-400 font-medium">Proposed Change</div>
        <p className="text-white font-semibold text-sm">{draftRca.summary}</p>
        <div className="glass-sub font-mono px-3 py-2 text-indigo-200">{draftRca.recommended_action}</div>
      </div>

      {isReadOnlyRepo ? (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-5 space-y-2 text-xs text-amber-100">
          <div className="font-semibold text-sm">Read-Only External Repository</div>
          <p className="text-amber-200/80">
            No writable local clone is configured for <span className="font-mono">{selectedService?.github_repo || selectedService?.name}</span>, so AgentSRE will not modify or push code.
          </p>
        </div>
      ) : (
        <>
          <div className="glass-panel p-5 space-y-3 text-xs">
            <div className="font-semibold text-white text-sm">1. Simulate Fix</div>

            <button
              type="button"
              disabled={isVerifyingFix}
              onClick={onVerifyFix}
              className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-white font-medium inline-flex items-center gap-2"
            >
              {isVerifyingFix && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isVerifyingFix ? 'Simulating...' : 'Run Sandbox Simulation'}
            </button>

            {verificationResult && (
              <div
                className={`rounded-xl border p-3.5 space-y-1 ${
                  verificationResult.verified
                    ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
                }`}
              >
                <div className="font-semibold">
                  {verificationResult.verified
                    ? `Simulation passed: HTTP ${verificationResult.http_status} OK (${verificationResult.verification_ms}ms)`
                    : `Simulation failed: HTTP ${verificationResult.http_status}`}
                </div>
                <div className="opacity-90">{verificationResult.message}</div>
                {verificationResult.verified && (
                  <div className="font-semibold text-white pt-1">Should I commit and push this fix?</div>
                )}
              </div>
            )}
          </div>

          <div className="glass-panel p-5 space-y-4 text-xs">
            <div className="font-semibold text-white text-sm">2. Human Approval</div>

            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pushToRemote}
                onChange={(e) => setPushToRemote(e.target.checked)}
                className="accent-indigo-500"
              />
              Also run <code className="font-mono text-indigo-300">git push origin HEAD</code> if configured
            </label>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isApplyingFix || Boolean(appliedFixResult?.applied)}
                onClick={() => onApplyFix(pushToRemote)}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold inline-flex items-center gap-1.5"
              >
                {isApplyingFix ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                {appliedFixResult?.applied ? 'Approved & Committed' : 'Approve & Commit Fix'}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('investigate')}
                className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-zinc-300 font-medium"
              >
                Reject
              </button>
            </div>

            {appliedFixResult && (
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3.5 space-y-1.5 text-emerald-200">
                <div className="font-semibold">
                  Recovered: {appliedFixResult.recovery_burst.total_requests - appliedFixResult.recovery_burst.error_count}/{appliedFixResult.recovery_burst.total_requests} requests returned 200 OK
                </div>
                <div>{appliedFixResult.action_taken}</div>
                <div className="font-mono text-[11px] opacity-80">{appliedFixResult.push_note}</div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onReset}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.1] text-white font-medium inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Sandbox
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
