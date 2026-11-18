import React, { useState } from 'react';
import { BrainCircuit, Loader2, ArrowRight, ShieldCheck, Check, Wrench, Terminal } from 'lucide-react';
import LangGraphVisualizer from '../components/LangGraphVisualizer';
import AgentDecisionsFeed from '../components/AgentDecisionsFeed';

export default function InvestigatePage({
  selectedService,
  activeIncidentId,
  activeLogDir,
  isRunningRca,
  nodeStatuses,
  nodeTimings,
  nodeDetails,
  sseEvents,
  decisionRecords = [],
  criticRejectedBanner,
  retryCount,
  incidentState,
  draftRca,
  isVerified,
  verificationResult,
  isVerifyingFix,
  onVerifyFix,
  appliedFixResult,
  isApplyingFix,
  onApplyFix,
  onRunRca,
  onNavigate,
  devMode,
}) {
  const [activeView, setActiveView] = useState('rca');
  const isReadOnlyRepo = !selectedService?.repo_path;
  const possibleFixes = draftRca
    ? isReadOnlyRepo
      ? [
          {
            id: 'advisory',
            title: 'Advisory Fix & Remedy (Read-Only Repo)',
            detail: draftRca.recommended_action,
            actionLabel: 'View Report',
            type: 'advisory',
          },
        ]
      : draftRca.culprit_commit_sha
      ? [
          {
            id: 'revert',
            title: `Revert Commit ${draftRca.culprit_commit_sha}`,
            detail: draftRca.recommended_action,
            actionLabel: appliedFixResult?.applied ? 'Applied' : 'Fix Now',
            type: 'apply',
          },
          {
            id: 'simulate',
            title: 'Simulate in Isolated Worktree',
            detail: `Verify fix on ${selectedService?.name} before committing`,
            actionLabel: 'Simulate',
            type: 'simulate',
          },
        ]
      : [
          {
            id: 'circuit_breaker',
            title: 'Enable Upstream Fallback',
            detail: draftRca.recommended_action,
            actionLabel: appliedFixResult?.applied ? 'Applied' : 'Fix Now',
            type: 'apply',
          },
          {
            id: 'simulate',
            title: 'Simulate Fallback',
            detail: 'Verify 200 OK in isolated sandbox',
            actionLabel: 'Simulate',
            type: 'simulate',
          },
        ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">RCA Report</h2>
          <p className="text-xs text-zinc-400 font-mono">{selectedService?.name}</p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={isRunningRca}
            onClick={onRunRca}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-indigo-500/20"
          >
            {isRunningRca ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BrainCircuit className="w-3.5 h-3.5" />}
            {isRunningRca ? 'Analyzing...' : 'Generate RCA'}
          </button>

          {draftRca && (
            <button
              type="button"
              onClick={() => onNavigate('approve')}
              className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-zinc-200 text-xs font-medium flex items-center gap-1.5"
            >
              Approval Page
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className={`grid grid-cols-1 ${devMode ? 'lg:grid-cols-12' : ''} gap-5`}>
        {devMode && (
          <div className="lg:col-span-5 min-h-[520px]">
            <LangGraphVisualizer
              nodeStatuses={nodeStatuses}
              nodeTimings={nodeTimings}
              nodeDetails={nodeDetails}
              sseEvents={sseEvents}
              criticRejectedBanner={criticRejectedBanner}
              retryCount={retryCount}
              incidentState={incidentState}
            />
          </div>
        )}

        <div className={`${devMode ? 'lg:col-span-7' : ''} flex flex-col space-y-3`}>
          <div className="flex items-center gap-2 border-b border-white/10 pb-2">
            <button
              type="button"
              onClick={() => setActiveView('rca')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeView === 'rca'
                  ? 'bg-indigo-500 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200 bg-white/[0.04]'
              }`}
            >
              Structured RCA Report
            </button>
            <button
              type="button"
              onClick={() => setActiveView('decisions')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeView === 'decisions'
                  ? 'bg-indigo-500 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200 bg-white/[0.04]'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Agent Decisions & Tools
              {decisionRecords.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white">
                  {decisionRecords.length}
                </span>
              )}
            </button>
          </div>

          {activeView === 'decisions' ? (
            <div className="min-h-[520px]">
              <AgentDecisionsFeed decisionRecords={decisionRecords} />
            </div>
          ) : (
            <div className="glass-panel p-6 space-y-5">
          {!draftRca ? (
            <div className="text-center text-xs text-zinc-500 py-20">
              {isRunningRca ? 'Diagnosing root cause...' : 'Click "Generate RCA" to diagnose the active outage.'}
            </div>
          ) : (
            <div className="space-y-5 text-xs">
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 font-mono text-[10.5px] font-semibold">
                      {draftRca.root_cause_category}
                    </span>
                    {isVerified && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10.5px] font-medium">
                        Verified
                      </span>
                    )}
                  </div>
                  <div className="text-base font-semibold text-white">{draftRca.summary}</div>
                  <div className="font-mono text-[11px] text-zinc-400 flex flex-wrap gap-4">
                    <span>Commit: <strong className="text-zinc-200">{draftRca.culprit_commit_sha || 'External'}</strong></span>
                    {draftRca.changed_file && (
                      <span>
                        File: <strong className="text-zinc-200">{draftRca.changed_file}{draftRca.culprit_function ? `:${draftRca.culprit_function}()` : ''}</strong>
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-400/20 px-2.5 py-1 rounded-lg">
                  {Math.round((draftRca.confidence || 0) * 100)}%
                </span>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                  How AgentSRE Figured It Out
                </div>
                <p className="text-zinc-300 leading-relaxed text-[13px]">{draftRca.detailed_reasoning}</p>
                {draftRca.ast_call_path?.length > 0 && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 px-3.5 py-2 font-mono text-[11px] text-amber-200">
                    {draftRca.ast_call_path.join(' → ')}
                  </div>
                )}
              </div>

              {devMode && (
                <div className="space-y-1.5 border-t border-white/10 pt-3">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Evidence Signals (Dev Trace)
                  </div>
                  {(draftRca.evidence || []).map((ev, i) => (
                    <div key={i} className="glass-sub px-3 py-2">
                      <span className="font-mono text-[10.5px] font-semibold text-indigo-300">
                        [{ev.signal_type}] {ev.source}:{' '}
                      </span>
                      <span className="text-zinc-300">{ev.summary}</span>
                    </div>
                  ))}
                  {activeLogDir && (
                    <div className="text-[11px] font-mono text-zinc-500 break-all pt-1">
                      {activeIncidentId} · {activeLogDir}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2.5 pt-3 border-t border-white/10">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5" />
                  Possible Fixes
                </div>
                <div className="space-y-2">
                  {possibleFixes.map((fix) => (
                    <div
                      key={fix.id}
                      className="glass-sub px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white">{fix.title}</div>
                        <div className="text-zinc-400 text-[11px] mt-0.5">{fix.detail}</div>
                      </div>
                      {fix.type === 'advisory' ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('logs')}
                          className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white font-medium shrink-0"
                        >
                          {fix.actionLabel}
                        </button>
                      ) : fix.type === 'simulate' ? (
                        <button
                          type="button"
                          disabled={isVerifyingFix}
                          onClick={onVerifyFix}
                          className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 font-medium inline-flex items-center gap-1.5 shrink-0"
                        >
                          {isVerifyingFix ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                          {fix.actionLabel}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isApplyingFix || Boolean(appliedFixResult?.applied)}
                          onClick={() => onApplyFix(false)}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-semibold inline-flex items-center gap-1.5 shrink-0"
                        >
                          {isApplyingFix ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          {fix.actionLabel}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {verificationResult && (
                  <div
                    className={`rounded-xl border p-3 ${
                      verificationResult.verified
                        ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                        : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    <strong>Simulation {verificationResult.verified ? 'Passed' : 'Failed'}:</strong>{' '}
                    HTTP {verificationResult.http_status} — {verificationResult.message}
                  </div>
                )}

                {appliedFixResult && (
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-emerald-200">
                    <strong>Recovered:</strong>{' '}
                    {appliedFixResult.recovery_burst.total_requests - appliedFixResult.recovery_burst.error_count}/{appliedFixResult.recovery_burst.total_requests} returned 200 OK ({appliedFixResult.action_taken})
                  </div>
                )}
              </div>
            </div>
          )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
