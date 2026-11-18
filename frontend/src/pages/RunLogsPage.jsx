import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

export default function RunLogsPage() {
  const [runs, setRuns] = useState([]);
  const [selectedRun, setSelectedRun] = useState(null);
  const [detail, setDetail] = useState(null);

  const loadRuns = async () => {
    const resp = await fetch('/api/logs/runs');
    if (resp.ok) {
      const data = await resp.json();
      setRuns(data.runs || []);
      if (!selectedRun && data.runs?.length > 0) {
        loadDetail(data.runs[0]);
      }
    }
  };

  const loadDetail = async (folderName) => {
    setSelectedRun(folderName);
    const match = folderName.match(/INC-[A-Z0-9]+/);
    const incId = match ? match[0] : folderName;
    const resp = await fetch(`/api/logs/runs/${incId}`);
    if (resp.ok) {
      setDetail(await resp.json());
    }
  };

  useEffect(() => {
    loadRuns();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Audit Logs &amp; LLM Transcripts</h2>
        <button
          type="button"
          onClick={loadRuns}
          className="px-3.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs text-zinc-300 flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 glass-panel p-3 space-y-1.5 max-h-[640px] overflow-y-auto">
          {runs.length === 0 ? (
            <div className="text-xs text-zinc-500 text-center py-10">No runs recorded yet.</div>
          ) : (
            runs.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => loadDetail(name)}
                className={`w-full text-left px-3 py-2 rounded-xl text-[11px] font-mono break-all transition-colors ${
                  selectedRun === name
                    ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/30'
                    : 'hover:bg-white/[0.04] text-zinc-400'
                }`}
              >
                {name}
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-8 glass-panel p-5 space-y-3">
          <div className="text-xs font-mono text-zinc-400 border-b border-white/10 pb-2">
            {detail?.run_dir || 'Select a run to inspect prompts, context, raw outputs, and resolution.'}
          </div>
          {detail?.report_md && (
            <pre className="text-[11.5px] font-mono text-zinc-200 whitespace-pre-wrap overflow-y-auto max-h-[580px] leading-relaxed">
              {detail.report_md}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
