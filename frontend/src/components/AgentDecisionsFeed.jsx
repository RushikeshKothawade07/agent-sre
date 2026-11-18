import React, { useState } from 'react';
import {
  Activity,
  GitBranch,
  Cpu,
  ShieldCheck,
  Wrench,
  Search,
  ChevronDown,
  ChevronRight,
  Terminal,
  ExternalLink,
  Layers,
} from 'lucide-react';

const AGENT_META = {
  SupervisorAgent: {
    label: 'Supervisor',
    badge: 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300',
    icon: Layers,
  },
  TelemetryAgent: {
    label: 'Telemetry Specialist',
    badge: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300',
    icon: Activity,
  },
  CodeAgent: {
    label: 'Code Specialist',
    badge: 'bg-amber-500/15 border-amber-500/30 text-amber-300',
    icon: GitBranch,
  },
  DependencyAgent: {
    label: 'Dependency Specialist',
    badge: 'bg-rose-500/15 border-rose-500/30 text-rose-300',
    icon: ExternalLink,
  },
  PerformanceAgent: {
    label: 'Performance Specialist',
    badge: 'bg-violet-500/15 border-violet-500/30 text-violet-300',
    icon: Cpu,
  },
  CriticAgent: {
    label: 'Critic & Guardrail',
    badge: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
    icon: ShieldCheck,
  },
  RemediationAgent: {
    label: 'Remediation Specialist',
    badge: 'bg-teal-500/15 border-teal-500/30 text-teal-300',
    icon: Wrench,
  },
};

export default function AgentDecisionsFeed({ decisionRecords = [] }) {
  const [filterAgent, setFilterAgent] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);

  const filtered = filterAgent === 'ALL'
    ? decisionRecords
    : decisionRecords.filter((d) => d.agent_name === filterAgent);

  return (
    <div className="glass-panel overflow-hidden flex flex-col h-full text-xs">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-indigo-400" />
          <span className="font-semibold text-white">Agent Decisions & Tool Execution Feed</span>
          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono bg-white/[0.06] text-zinc-300">
            {decisionRecords.length} decisions
          </span>
        </div>

        {/* Filter */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setFilterAgent('ALL')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
              filterAgent === 'ALL'
                ? 'bg-indigo-500 text-white shadow-sm'
                : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All
          </button>
          {Object.keys(AGENT_META).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterAgent(key)}
              className={`px-2 py-1 rounded-lg text-[10.5px] font-medium transition ${
                filterAgent === key
                  ? 'bg-white/15 text-white'
                  : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {AGENT_META[key].label.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Feed List */}
      <div className="p-4 space-y-3 flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="text-center text-zinc-500 py-12">
            No agent decisions recorded yet. Run an investigation to stream real-time agent reasoning.
          </div>
        ) : (
          filtered.map((dec, idx) => {
            const meta = AGENT_META[dec.agent_name] || {
              label: dec.agent_name,
              badge: 'bg-zinc-500/15 border-zinc-500/30 text-zinc-300',
              icon: Search,
            };
            const Icon = meta.icon;
            const isExpanded = expandedId === (dec.decision_id || idx);

            return (
              <div
                key={dec.decision_id || idx}
                className="glass-sub border border-white/[0.08] rounded-xl p-3.5 space-y-2.5 transition hover:border-white/15"
              >
                {/* Agent & Tool Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold flex items-center gap-1.5 ${meta.badge}`}
                    >
                      <Icon className="w-3 h-3" />
                      {meta.label}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-white bg-white/[0.06] px-2 py-0.5 rounded">
                      tool: {dec.tool_selected}
                    </span>
                    {dec.tool_result_reference && (
                      <span className="font-mono text-[10px] text-zinc-400 bg-black/30 px-1.5 py-0.5 rounded">
                        ref: {dec.tool_result_reference}
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                    {dec.timestamp ? new Date(dec.timestamp).toLocaleTimeString() : ''}
                  </span>
                </div>

                {/* Reason & Result Summary */}
                <div className="text-zinc-200 leading-relaxed font-sans">
                  <span className="text-zinc-400 font-medium">Reason: </span>
                  {dec.reason_for_selection}
                </div>

                {dec.tool_result_summary && (
                  <div className="rounded-lg bg-black/40 border border-white/[0.04] p-2 text-[11px] font-mono text-zinc-300">
                    <span className="text-emerald-400 font-semibold">Result: </span>
                    {dec.tool_result_summary}
                  </div>
                )}

                {/* Next Action */}
                <div className="flex items-center gap-2 text-[11px] text-indigo-300">
                  <span className="text-zinc-500 font-medium">Next Action:</span>
                  <span>{dec.next_action}</span>
                </div>

                {/* Collapsible Details */}
                <div>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : dec.decision_id || idx)}
                    className="flex items-center gap-1 text-[10.5px] text-zinc-400 hover:text-zinc-200 font-medium pt-1"
                  >
                    {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    {isExpanded ? 'Hide Observations & Arguments' : 'View Observations & Tool Arguments'}
                  </button>

                  {isExpanded && (
                    <div className="mt-2 space-y-2 pt-2 border-t border-white/[0.06] text-[10.5px]">
                      {dec.current_observations && dec.current_observations.length > 0 && (
                        <div>
                          <div className="font-semibold text-zinc-400 mb-0.5">Observations:</div>
                          <ul className="list-disc list-inside space-y-0.5 text-zinc-300">
                            {dec.current_observations.map((obs, i) => (
                              <li key={i}>{obs}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {dec.hypotheses_considered && dec.hypotheses_considered.length > 0 && (
                        <div>
                          <div className="font-semibold text-zinc-400 mb-0.5">Hypotheses Considered:</div>
                          <div className="flex flex-wrap gap-1.5">
                            {dec.hypotheses_considered.map((h, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded bg-white/[0.05] text-zinc-300 text-[10px]"
                              >
                                {h}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {dec.tool_arguments && Object.keys(dec.tool_arguments).length > 0 && (
                        <div>
                          <div className="font-semibold text-zinc-400 mb-0.5">Arguments:</div>
                          <pre className="p-2 rounded bg-black/50 text-indigo-200 font-mono text-[10px] overflow-x-auto">
                            {JSON.stringify(dec.tool_arguments, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
