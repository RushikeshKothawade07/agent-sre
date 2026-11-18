import React from 'react';
import { Play, Loader2, Check, X } from 'lucide-react';

const SYSTEM_LABELS = {
  single_llm: 'Single-LLM Baseline',
  multi_agent_no_critic: 'Multi-Agent (No Critic)',
  sentinel_rca_critic: 'AgentSRE (+Critic)',
};

export default function BenchmarkTab({ report, isRunning, onRunBenchmark }) {
  const summary = report?.summary || {};
  const scenarios = report?.scenarios || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-white">30-Scenario Benchmark</h2>
        <button
          type="button"
          onClick={onRunBenchmark}
          disabled={isRunning}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2"
        >
          {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          {isRunning ? 'Running...' : 'Re-Run Benchmark'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Object.entries(SYSTEM_LABELS).map(([key, label]) => {
          const stats = summary[key];
          const isBest = key === 'sentinel_rca_critic';
          return (
            <div
              key={key}
              className={`glass-panel p-5 space-y-3 ${isBest ? 'ring-1 ring-indigo-400/50' : ''}`}
            >
              <div className="text-xs font-semibold text-white">{label}</div>
              {stats ? (
                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-zinc-400">Accuracy</span>
                      <span className="font-mono font-semibold text-emerald-300">{stats.accuracy_pct}%</span>
                    </div>
                    <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${stats.accuracy_pct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-zinc-400">Hallucination Rate</span>
                      <span className="font-mono font-semibold text-rose-300">{stats.hallucination_rate_pct}%</span>
                    </div>
                    <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div className="h-full bg-rose-400 rounded-full" style={{ width: `${stats.hallucination_rate_pct}%` }} />
                    </div>
                  </div>
                  <div className="pt-2 border-t border-white/10 flex justify-between text-zinc-400 font-mono text-[11px]">
                    <span>Mean MTTR</span>
                    <span className="text-white">{stats.avg_mttr_ms} ms</span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-zinc-500">Loading...</div>
              )}
            </div>
          );
        })}
      </div>

      {summary.sentinel_rca_critic?.by_category && (
        <div className="glass-panel overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-white">
            Category Breakdown
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-zinc-400 border-b border-white/10">
              <tr>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Single-LLM</th>
                <th className="px-4 py-2.5 font-medium">No Critic</th>
                <th className="px-4 py-2.5 font-medium text-indigo-300">AgentSRE (+Critic)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] font-mono">
              {Object.keys(summary.sentinel_rca_critic.by_category).map((cat) => (
                <tr key={cat}>
                  <td className="px-4 py-2.5 font-sans text-zinc-200 font-medium">{cat}</td>
                  <td className="px-4 py-2.5 text-zinc-400">{summary.single_llm?.by_category?.[cat]?.accuracy_pct ?? 0}%</td>
                  <td className="px-4 py-2.5 text-zinc-300">{summary.multi_agent_no_critic?.by_category?.[cat]?.accuracy_pct ?? 0}%</td>
                  <td className="px-4 py-2.5 text-emerald-300 font-semibold">{summary.sentinel_rca_critic?.by_category?.[cat]?.accuracy_pct ?? 0}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {scenarios.length > 0 && (
        <div className="glass-panel overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-white">
            Scenario Matrix ({scenarios.length})
          </div>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#12151d] text-zinc-400 border-b border-white/10 sticky top-0">
                <tr>
                  <th className="px-3 py-2 font-medium">ID</th>
                  <th className="px-3 py-2 font-medium">Category</th>
                  <th className="px-3 py-2 font-medium">Scenario</th>
                  <th className="px-3 py-2 text-center font-medium">Single</th>
                  <th className="px-3 py-2 text-center font-medium">No Critic</th>
                  <th className="px-3 py-2 text-center font-medium">AgentSRE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {scenarios.map((row) => (
                  <tr key={row.case_id}>
                    <td className="px-3 py-2 font-mono text-indigo-300">{row.case_id}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-zinc-400">{row.category}</td>
                    <td className="px-3 py-2 text-zinc-200">{row.title}</td>
                    {['single_llm', 'multi_agent_no_critic', 'sentinel_rca_critic'].map((k) => (
                      <td key={k} className="px-3 py-2 text-center">
                        {row.results?.[k]?.accurate ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400 inline" />
                        ) : (
                          <X className="w-3.5 h-3.5 text-rose-400 inline" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
