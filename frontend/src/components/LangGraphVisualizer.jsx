import React, { useState } from 'react';
import { Check, Loader2, AlertCircle, ChevronDown, ChevronRight } from 'lucide-react';

const STEPS = [
  { key: 'supervisor', title: 'Supervisor Triage', desc: 'Alert parse & parallel fan-out' },
  { key: 'trace_log_agent', title: 'Trace & OTel Agent', desc: 'Stack frames & latency' },
  { key: 'code_ast_agent', title: 'Code & AST Agent', desc: 'Git diff, AST & YAML/ENV' },
  { key: 'vendor_status_agent', title: 'Vendor Probe Agent', desc: 'Upstream dependency health' },
  { key: 'synthesizer', title: 'RCA Synthesizer', desc: 'Gemini 4-signal fusion' },
  { key: 'critic_verifier', title: 'Critic Guardrail', desc: 'SHA, AST & vendor verification' },
];

export default function LangGraphVisualizer({
  nodeStatuses,
  nodeTimings,
  nodeDetails,
  sseEvents,
  criticRejectedBanner,
  retryCount,
  incidentState,
}) {
  const [showJson, setShowJson] = useState(false);

  return (
    <div className="glass-panel overflow-hidden flex flex-col h-full">
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <div className="text-xs font-semibold text-white">LangGraph Pipeline</div>
        {retryCount > 0 && (
          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/20 text-amber-300 border border-amber-400/30">
            Self-Corrections: {retryCount}
          </span>
        )}
      </div>

      <div className="p-4 space-y-3 flex-1 overflow-y-auto">
        {criticRejectedBanner && (
          <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
            <div className="font-semibold">Critic Rejected Draft → Re-synthesizing</div>
            <div className="text-[11px] mt-0.5 opacity-90">{criticRejectedBanner}</div>
          </div>
        )}

        <div className="divide-y divide-white/[0.06] glass-sub overflow-hidden">
          {STEPS.map((st) => {
            const status = nodeStatuses[st.key] || 'idle';
            const ms = nodeTimings[st.key];
            const detail = nodeDetails[st.key];

            return (
              <div key={st.key} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5 shrink-0">
                    {status === 'running' && <Loader2 className="w-4 h-4 text-indigo-400 animate-spin" />}
                    {(status === 'completed' || status === 'verified') && (
                      <span className="w-4 h-4 rounded-full bg-emerald-500 text-zinc-950 flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                    {status === 'rejected' && <AlertCircle className="w-4 h-4 text-rose-400" />}
                    {status === 'idle' && <span className="block w-4 h-4 rounded-full border border-white/20" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white">{st.title}</div>
                    <div className="text-[11px] text-zinc-400 truncate">{detail || st.desc}</div>
                  </div>
                </div>
                {ms !== undefined && (
                  <span className="text-[11px] font-mono text-zinc-400 shrink-0">{ms}ms</span>
                )}
              </div>
            );
          })}
        </div>

        <div className="glass-sub p-3">
          <div className="text-[10.5px] font-semibold text-zinc-400 mb-1.5">
            SSE Stream ({sseEvents.length})
          </div>
          <div className="max-h-32 overflow-y-auto space-y-1 font-mono text-[11px] text-zinc-300">
            {sseEvents.length === 0 ? (
              <div className="text-zinc-500">Waiting to run...</div>
            ) : (
              sseEvents.map((ev, i) => (
                <div key={i} className={ev.event === 'critic_rejected' ? 'text-rose-300' : ''}>
                  <span className="text-zinc-500">[{ev.event}]</span>{' '}
                  {ev.node ? `${ev.node}: ` : ''}
                  {ev.summary ||
                    (ev.reasons ? ev.reasons.join('; ') : '') ||
                    (ev.checks_passed ? ev.checks_passed.join(' | ') : '') ||
                    (ev.duration_ms !== undefined ? `${ev.duration_ms}ms` : 'started')}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-sub overflow-hidden">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="w-full px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.04] flex items-center justify-between"
          >
            <span>Inspect IncidentState JSON</span>
            {showJson ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          {showJson && (
            <pre className="p-3 bg-black/50 text-indigo-200 text-[10.5px] font-mono overflow-x-auto max-h-60">
              {incidentState ? JSON.stringify(incidentState, null, 2) : '// No completed state yet.'}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
