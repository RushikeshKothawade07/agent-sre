import React, { useState } from 'react';
import { GitCommit, Send, RotateCcw, ArrowRight, Loader2 } from 'lucide-react';
import LiveTrafficTerminal from '../components/LiveTrafficTerminal';

const CHAOS_SCENARIOS = [
  { id: 'scenario_a', label: 'Scenario A: Direct Code Bug', desc: 'Commits KeyError in checkout/app.py' },
  { id: 'scenario_b', label: 'Scenario B: Transitive Dependency Bug', desc: 'Commits ZeroDivisionError in discount.py' },
  { id: 'scenario_c', label: 'Scenario C: Config Regression', desc: 'Sets db_pool_timeout_ms: 2 in config.yaml' },
  { id: 'scenario_d', label: 'Scenario D: Upstream 503 Outage', desc: 'Payment 503 outage + innocent README commit' },
  { id: 'scenario_e', label: 'Scenario E: Cascading Failure', desc: 'High latency payment triggers timeout queue collapse' },
  { id: 'scenario_f', label: 'Scenario F: Misleading Commits', desc: 'Deceptive commit messages vs actual fault' },
  { id: 'scenario_g', label: 'Scenario G: Missing Telemetry', desc: 'Log dropped, OTel trace spans preserved' },
  { id: 'scenario_h', label: 'Scenario H: Intermittent Noise', desc: 'Transient flaky spikes below alert threshold' },
  { id: 'scenario_i', label: 'Scenario I: Concurrent Incidents', desc: 'Simultaneous inventory and payment disruptions' },
  { id: 'scenario_j', label: 'Scenario J: Insufficient Evidence', desc: 'Ambiguous opaque error returning INCONCLUSIVE' },
];

export default function ChaosLabPage({
  selectedService,
  logs,
  onClearLogs,
  onRefreshStatus,
  onNavigate,
  devMode,
}) {
  const [scenario, setScenario] = useState('scenario_a');
  const [isDeploying, setIsDeploying] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [deployedInfo, setDeployedInfo] = useState(null);
  const [trafficInfo, setTrafficInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  const isBuiltin = selectedService?.is_builtin_sandbox !== false;
  const discoveredList = selectedService?.discovered_endpoints?.length
    ? selectedService.discovered_endpoints
    : [{ method: selectedService?.probe_method || 'GET', path: selectedService?.probe_path || '/health' }];
  const [selectedEndpointIdx, setSelectedEndpointIdx] = useState(0);

  const handleDeployFault = async () => {
    setIsDeploying(true);
    setErrorMsg(null);
    setTrafficInfo(null);
    try {
      const resp = await fetch(`/api/chaos/inject/${scenario}`, { method: 'POST' });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(data.detail || `Deploy failed (HTTP ${resp.status})`);
        return;
      }
      setDeployedInfo(data);
      await onRefreshStatus();
    } catch (err) {
      setErrorMsg(err?.message || 'Network error');
    } finally {
      setIsDeploying(false);
    }
  };

  const handleSendTraffic = async () => {
    setIsProbing(true);
    setErrorMsg(null);
    try {
      const chosen = discoveredList[selectedEndpointIdx] || {
        method: selectedService?.probe_method || 'GET',
        path: selectedService?.probe_path || '/health',
      };
      const url = isBuiltin
        ? '/api/victim/traffic?count=25'
        : `/api/services/${selectedService.service_id}/probe?count=15`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: isBuiltin ? undefined : JSON.stringify(chosen),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(data.detail || `Traffic probe failed (HTTP ${resp.status})`);
        return;
      }
      setTrafficInfo(data.traffic_burst);
      await onRefreshStatus();
    } catch (err) {
      setErrorMsg(err?.message || 'Network error');
    } finally {
      setIsProbing(false);
    }
  };

  const handleReset = async () => {
    setDeployedInfo(null);
    setTrafficInfo(null);
    setErrorMsg(null);
    onClearLogs();
    await fetch('/api/reset', { method: 'POST' });
    await onRefreshStatus();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Traffic &amp; Fault Injection</h2>
          <p className="text-xs text-zinc-400 font-mono">{selectedService?.name}</p>
        </div>
        {isBuiltin && (
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs text-zinc-300 inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Baseline
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded-xl px-4 py-2.5 text-xs">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-4">
          {isBuiltin ? (
            <div className="glass-panel p-5 space-y-3.5">
              <div className="text-xs font-semibold text-zinc-200">1. Deploy Fault Commit</div>

              <div className="space-y-1.5">
                {CHAOS_SCENARIOS.map((sc) => (
                  <label
                    key={sc.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all ${
                      scenario === sc.id
                        ? 'bg-indigo-500/15 border-indigo-400/40 text-white'
                        : 'bg-white/[0.02] border-white/[0.07] text-zinc-400 hover:bg-white/[0.04]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="scenario"
                      checked={scenario === sc.id}
                      onChange={() => setScenario(sc.id)}
                      className="mt-0.5 accent-indigo-500"
                    />
                    <div>
                      <div className="font-medium text-zinc-100">{sc.label}</div>
                      <div className="text-zinc-400 text-[11px]">{sc.desc}</div>
                    </div>
                  </label>
                ))}
              </div>

              <button
                type="button"
                disabled={isDeploying}
                onClick={handleDeployFault}
                className="w-full py-2.5 px-3 rounded-xl bg-rose-500/90 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20"
              >
                {isDeploying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GitCommit className="w-3.5 h-3.5" />}
                Deploy Buggy Commit
              </button>

              {deployedInfo?.injection && (
                <div className="glass-sub p-3 space-y-1.5">
                  <div className="text-xs font-mono text-rose-300">
                    Committed {deployedInfo.injection.commit_sha} ({deployedInfo.injection.changed_file})
                  </div>
                  {devMode && deployedInfo.diff_preview && (
                    <pre className="text-[10.5px] font-mono bg-black/40 text-zinc-300 p-2.5 rounded-lg overflow-x-auto max-h-36">
                      {deployedInfo.diff_preview}
                    </pre>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="glass-panel p-5 text-xs text-zinc-300">
              Commit changes in <code className="font-mono text-indigo-300">{selectedService?.repo_path || selectedService?.github_repo}</code>, then send traffic below.
            </div>
          )}

          <div className="glass-panel p-5 space-y-3">
            <div className="text-xs font-semibold text-zinc-200">2. Send Live Traffic</div>
            {!isBuiltin && discoveredList.length > 0 && (
              <select
                value={selectedEndpointIdx}
                onChange={(e) => setSelectedEndpointIdx(Number(e.target.value))}
                className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-xs font-mono text-white"
              >
                {discoveredList.map((ep, i) => (
                  <option key={`${ep.method}-${ep.path}`} value={i} className="bg-[#12151d]">
                    {ep.method} {ep.path}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={isProbing}
              onClick={handleSendTraffic}
              className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20"
            >
              {isProbing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {isBuiltin ? 'Send 25 Requests' : `Probe ${discoveredList[selectedEndpointIdx]?.path || '/health'}`}
            </button>

            {trafficInfo && (
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${
                  trafficInfo.error_count > 0
                    ? 'border-rose-400/30 bg-rose-500/10 text-rose-200'
                    : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                }`}
              >
                <div className="font-medium">
                  {trafficInfo.error_count}/{trafficInfo.total_requests} failed ({Math.round((trafficInfo.error_rate || 0) * 100)}%)
                </div>
                {trafficInfo.error_count > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('investigate')}
                    className="w-full py-2 px-3 rounded-lg bg-white text-zinc-950 font-semibold flex items-center justify-center gap-1.5"
                  >
                    Diagnose Issue
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 h-[580px]">
          <LiveTrafficTerminal logs={logs} />
        </div>
      </div>
    </div>
  );
}
