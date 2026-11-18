import React, { useState } from 'react';
import { Plus, Trash2, ArrowRight, ArrowLeft, Search, Check, Loader2, Code2, Copy, CheckCheck, X } from 'lucide-react';

function getSnippetCode(serviceId, framework) {
  const sid = serviceId || 'my-service';
  if (framework === 'flask') {
    return `# Add to your Flask server.py / app.py:
import httpx, traceback
from flask import request

@app.errorhandler(Exception)
def report_to_agentsre(exc):
    try:
        httpx.post(
            "http://127.0.0.1:8002/api/ingest/${sid}",
            json={
                "status_code": 500,
                "method": request.method,
                "path": request.path,
                "error_type": type(exc).__name__,
                "error_message": str(exc),
                "traceback": traceback.format_exc(),
            },
            timeout=1.0,
        )
    except Exception:
        pass
    raise exc`;
  }
  if (framework === 'express') {
    return `// Add to your Express server.js / app.js:
app.use((err, req, res, next) => {
  fetch('http://127.0.0.1:8002/api/ingest/${sid}', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status_code: 500,
      method: req.method,
      path: req.path,
      error_type: err.name || 'Error',
      error_message: err.message,
      traceback: err.stack || '',
    }),
  }).catch(() => {});
  next(err);
});`;
  }
  return `# Add to your FastAPI app.py / server.py / main.py:
import httpx, traceback
from fastapi import Request

@app.middleware("http")
async def agentsre_telemetry(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as exc:
        try:
            async with httpx.AsyncClient(timeout=1.0) as client:
                await client.post(
                    "http://127.0.0.1:8002/api/ingest/${sid}",
                    json={
                        "status_code": 500,
                        "method": request.method,
                        "path": request.url.path,
                        "error_type": type(exc).__name__,
                        "error_message": str(exc),
                        "traceback": traceback.format_exc(),
                    },
                )
        except Exception:
            pass
        raise exc`;
}

export default function ServicesPage({
  services,
  selectedServiceId,
  onSelectService,
  onRefreshServices,
  onNavigate,
  devMode,
}) {
  const [showWizard, setShowWizard] = useState(false);
  const [step, setStep] = useState(1);

  const [sourceMode, setSourceMode] = useState('local'); // 'local' | 'github'
  const [name, setName] = useState('');
  const [githubRepo, setGithubRepo] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [repoPath, setRepoPath] = useState('');
  const [cloneLocally, setCloneLocally] = useState(false);

  const [baseUrl, setBaseUrl] = useState('');
  const [discovered, setDiscovered] = useState([]);
  const [discoverSource, setDiscoverSource] = useState(null);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [selectedEndpointIdx, setSelectedEndpointIdx] = useState(0);

  const [testCommand, setTestCommand] = useState('');
  const [traceLogPath, setTraceLogPath] = useState('');
  const [dockerContainer, setDockerContainer] = useState('');
  const [autoRcaOnError, setAutoRcaOnError] = useState(true);
  const [pollLiveUrl, setPollLiveUrl] = useState(false);
  const [upstreamUrls, setUpstreamUrls] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [detectedMeta, setDetectedMeta] = useState(null);
  const [onboardSuccess, setOnboardSuccess] = useState(null);
  const [snippetModalService, setSnippetModalService] = useState(null);
  const [snippetFramework, setSnippetFramework] = useState('fastapi');
  const [copied, setCopied] = useState(false);
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const derivedName =
    sourceMode === 'local'
      ? repoPath.trim().split(/[/\\]+/).filter(Boolean).pop() || ''
      : name.trim() || githubRepo.trim().replace(/\.git$/i, '').split('/').filter(Boolean).pop() || '';

  const slugId =
    derivedName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '') || 'my-service';

  const handleDiscover = async (overrideRepo = repoPath, overrideUrl = baseUrl) => {
    setIsDiscovering(true);
    setFormError(null);
    try {
      const resp = await fetch('/api/discover-endpoints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_url: overrideUrl,
          repo_path: sourceMode === 'local' ? overrideRepo : '',
        }),
      });
      const data = await resp.json();
      setDiscovered(data.endpoints || []);
      setDiscoverSource(data.source || 'none');
      setSelectedEndpointIdx(0);
      if (data.detected) {
        setDetectedMeta(data.detected);
        if (data.detected.test_command && !testCommand) {
          setTestCommand(data.detected.test_command);
        }
        if (data.detected.docker_container && !dockerContainer) {
          setDockerContainer(data.detected.docker_container);
        }
        if (data.detected.trace_log_path && !traceLogPath) {
          setTraceLogPath(data.detected.trace_log_path);
        }
      }
    } catch (err) {
      setFormError(err?.message || 'Discovery failed');
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleOnboard = async (e) => {
    e.preventDefault();
    setFormError(null);
    setOnboardSuccess(null);
    if (sourceMode === 'local' && !repoPath.trim()) {
      setFormError('Please provide the local repository folder path.');
      return;
    }
    if (sourceMode === 'github' && !githubRepo.trim()) {
      setFormError('Please provide the GitHub repository URL or owner/repo.');
      return;
    }
    setSubmitting(true);
    const chosen = discovered[selectedEndpointIdx] || { method: 'GET', path: '/health' };
    try {
      const resp = await fetch('/api/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: derivedName || undefined,
          base_url: baseUrl || null,
          health_path: '/health',
          probe_method: chosen.method,
          probe_path: chosen.path,
          discovered_endpoints: discovered,
          repo_path: sourceMode === 'local' ? repoPath.trim() : null,
          github_repo: sourceMode === 'github' ? githubRepo.trim() : null,
          github_token: sourceMode === 'github' ? githubToken.trim() || null : null,
          clone_locally: sourceMode === 'github' ? cloneLocally : false,
          test_command: testCommand || null,
          trace_log_path: traceLogPath || null,
          docker_container: dockerContainer || null,
          auto_rca_on_error: autoRcaOnError,
          poll_live_url: pollLiveUrl,
          upstream_health_urls: upstreamUrls
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setFormError(data.detail || 'Failed to onboard service');
        return;
      }
      setShowWizard(false);
      setStep(1);
      setOnboardSuccess({
        name: data.service?.name || derivedName,
        routesCount: discovered.length,
        testCommand: data.service?.test_command,
        dockerContainer: data.service?.docker_container,
      });
      await onRefreshServices();
      if (data.service?.service_id) {
        onSelectService(data.service.service_id);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (serviceId) => {
    await fetch(`/api/services/${serviceId}`, { method: 'DELETE' });
    if (selectedServiceId === serviceId) {
      onSelectService('checkout-service');
    }
    await onRefreshServices();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-white">Connected Services</h2>
        <button
          type="button"
          onClick={() => {
            setShowWizard((v) => !v);
            setStep(1);
          }}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-lg shadow-indigo-500/20"
        >
          <Plus className="w-3.5 h-3.5" />
          {showWizard ? 'Cancel' : 'Onboard Service'}
        </button>
      </div>

      {onboardSuccess && (
        <div className="glass-panel border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Successfully onboarded {onboardSuccess.name}</strong>
              {onboardSuccess.routesCount > 0 ? ` · ${onboardSuccess.routesCount} routes detected` : ''}
              {onboardSuccess.testCommand ? ` · test: ${onboardSuccess.testCommand}` : ''}
              {onboardSuccess.dockerContainer ? ` · container: ${onboardSuccess.dockerContainer}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOnboardSuccess(null)}
            className="text-emerald-300/70 hover:text-emerald-100 text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {showWizard && (
        <form onSubmit={handleOnboard} className="glass-panel p-6 space-y-5 text-xs">
          <div className="flex items-center gap-2 border-b border-white/10 pb-3">
            {[
              { n: 1, label: '1. Repository' },
              { n: 2, label: '2. Routes & Confirm' },
            ].map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => setStep(s.n)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  step === s.n
                    ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/30'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {formError && (
            <div className="text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3.5 py-2.5">
              {formError}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="inline-flex rounded-xl bg-white/[0.04] p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setSourceMode('local')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    sourceMode === 'local'
                      ? 'bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Local Repo Path
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('github')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    sourceMode === 'github'
                      ? 'bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  GitHub URL
                </button>
              </div>

              {sourceMode === 'local' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-zinc-400 mb-1.5">Local Repo Path *</label>
                    <input
                      required
                      value={repoPath}
                      onChange={(e) => setRepoPath(e.target.value)}
                      placeholder="D:\projects\my-service"
                      className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                  {derivedName && (
                    <div className="text-[11px] text-zinc-400">
                      Service name: <span className="font-mono text-indigo-300">{derivedName}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-zinc-400 mb-1.5">Service Name *</label>
                      <input
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="orders-microservice"
                        className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-white focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1.5">GitHub URL or owner/repo *</label>
                      <input
                        required
                        value={githubRepo}
                        onChange={(e) => setGithubRepo(e.target.value)}
                        placeholder="https://github.com/owner/repo"
                        className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-zinc-400 mb-1.5">Fine-Grained Token (optional — private repos only)</label>
                      <input
                        type="password"
                        value={githubToken}
                        onChange={(e) => setGithubToken(e.target.value)}
                        placeholder="github_pat_..."
                        className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                  </div>

                  {githubRepo && (
                    <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cloneLocally}
                        onChange={(e) => setCloneLocally(e.target.checked)}
                        className="accent-indigo-500"
                      />
                      Clone locally into <code className="font-mono text-indigo-300">workspaces/{slugId}</code>
                    </label>
                  )}
                </div>
              )}

              <div>
                <label className="block text-zinc-400 mb-1.5">Running Service URL (optional — for live health monitoring)</label>
                <input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8000"
                  className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-400"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-zinc-300 font-medium">
                  {isDiscovering
                    ? 'Scanning app.py / main.py / server.py & repo config...'
                    : discovered.length > 0
                      ? `Found ${discovered.length} routes via ${discoverSource}`
                      : 'No route decorators found yet — you can still onboard or re-scan'}
                </div>
                <button
                  type="button"
                  disabled={isDiscovering}
                  onClick={() => handleDiscover()}
                  className="px-3.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-zinc-100 font-medium inline-flex items-center gap-1.5"
                >
                  {isDiscovering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  Re-scan
                </button>
              </div>

              {discovered.length > 0 && (
                <div className="glass-sub p-3.5 space-y-2">
                  <div className="text-[11px] text-zinc-400">Select primary endpoint to monitor / probe</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                    {discovered.map((ep, idx) => (
                      <label
                        key={`${ep.method}-${ep.path}`}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer font-mono text-[11px] ${
                          selectedEndpointIdx === idx
                            ? 'bg-indigo-500/20 border-indigo-400/50 text-white'
                            : 'bg-white/[0.02] border-white/10 text-zinc-400'
                        }`}
                      >
                        <input
                          type="radio"
                          checked={selectedEndpointIdx === idx}
                          onChange={() => setSelectedEndpointIdx(idx)}
                          className="accent-indigo-500"
                        />
                        <span className="font-semibold text-indigo-300">{ep.method}</span>
                        <span className="truncate">{ep.path}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="glass-sub p-3.5 space-y-2">
                <div className="text-xs font-medium text-white">Local Demo Defaults Applied</div>
                <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                  <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-zinc-300 border border-white/10">
                    Logs: {traceLogPath || `logs/ingested_${slugId}.jsonl`}
                  </span>
                  {testCommand && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                      Test: {testCommand}
                    </span>
                  )}
                  {dockerContainer && (
                    <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-400/25">
                      Container: {dockerContainer}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/10 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-indigo-200">
                    Option B: Passive Telemetry Hook (Zero Polling Overhead)
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    Active
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  AgentSRE makes <strong className="text-white">0 outbound calls</strong> to your application during normal operations (0 cost, 0 load). When an exception or HTTP 500 occurs in your code, it pushes directly to AgentSRE:
                </p>
                <div className="font-mono text-[11px] bg-black/40 border border-white/10 px-3 py-1.5 rounded-lg text-emerald-300 flex items-center justify-between">
                  <span>POST http://127.0.0.1:8002/api/ingest/{slugId}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSnippetModalService({ service_id: slugId, name: derivedName });
                    }}
                    className="text-xs text-indigo-300 hover:text-white underline underline-offset-2 inline-flex items-center gap-1 font-sans"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    View 5-line code hook
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRcaOnError}
                  onChange={(e) => setAutoRcaOnError(e.target.checked)}
                  className="accent-indigo-500"
                />
                Auto-trigger RCA when ≥ 3 error events arrive within 30s
              </label>

              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="text-[11px] font-medium text-zinc-400 hover:text-zinc-200 underline underline-offset-4"
                >
                  {showAdvanced ? 'Hide advanced overrides' : 'Advanced overrides (optional)'}
                </button>
              </div>

              {showAdvanced && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pollLiveUrl}
                          onChange={(e) => setPollLiveUrl(e.target.checked)}
                          className="accent-indigo-500"
                        />
                        <span>Enable active 15s URL poller (Optional — sends synthetic GETs every 15s)</span>
                      </label>
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1.5">Docker Container Name</label>
                      <input
                        value={dockerContainer}
                        onChange={(e) => setDockerContainer(e.target.value)}
                        className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1.5">Custom Log File Path</label>
                      <input
                        value={traceLogPath}
                        onChange={(e) => setTraceLogPath(e.target.value)}
                        className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1.5">Test Command Override</label>
                      <input
                        value={testCommand}
                        onChange={(e) => setTestCommand(e.target.value)}
                        className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1.5">Upstream Health URLs</label>
                      <input
                        value={upstreamUrls}
                        onChange={(e) => setUpstreamUrls(e.target.value)}
                        className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-white/10">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep(1)}
              className="px-3.5 py-1.5 rounded-lg bg-white/[0.05] disabled:opacity-30 text-zinc-300 inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>

            {step === 1 ? (
              <button
                type="button"
                onClick={() => {
                  handleDiscover();
                  setStep(2);
                }}
                className="px-4 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-medium inline-flex items-center gap-1"
              >
                Scan &amp; Continue
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                {submitting ? 'Onboarding...' : 'Complete Onboarding'}
              </button>
            )}
          </div>
        </form>
      )}

      {/* Bento Service List */}
      <div className="grid grid-cols-1 gap-3">
        {services.map((svc) => {
          const isSelected = svc.service_id === selectedServiceId;
          return (
            <div
              key={svc.service_id}
              className={`glass-panel p-4 flex flex-wrap items-center justify-between gap-4 transition-all ${
                isSelected ? 'ring-1 ring-indigo-400/50 bg-white/[0.055]' : 'hover:bg-white/[0.045]'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-sm font-semibold text-white">{svc.name}</span>
                  {svc.base_url ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                        svc.live_healthy
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                          : 'bg-rose-500/15 text-rose-300 border border-rose-400/25'
                      }`}
                    >
                      {svc.live_healthy ? `Online · ${svc.live_http_status}` : 'Offline'}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/15 text-amber-300 border border-amber-400/25">
                      {svc.repo_path ? 'Cloned Repo' : 'Read-Only GitHub'}
                    </span>
                  )}
                  {svc.poller?.running ? (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-400/25">
                      Monitoring · {svc.poller.interval_s}s
                    </span>
                  ) : !svc.is_builtin_sandbox ? (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                      Passive Hook · 0 Overhead
                    </span>
                  ) : null}
                </div>
                <div className="text-[11px] font-mono text-zinc-400 flex flex-wrap gap-3">
                  {svc.base_url && <span>{svc.base_url}{svc.probe_path}</span>}
                  {svc.github_repo && <span>{svc.github_repo}</span>}
                  {svc.docker_container && <span>docker:{svc.docker_container}</span>}
                  {devMode && svc.repo_path && <span>{svc.repo_path}</span>}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!svc.is_builtin_sandbox && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSnippetModalService(svc);
                        setCopied(false);
                      }}
                      className="px-2.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-indigo-300 hover:text-white border border-white/10 text-xs font-medium inline-flex items-center gap-1.5"
                      title="View Ingestion Hook Code"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      Code Hook
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(svc.service_id)}
                      className="p-2 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 text-zinc-400 hover:text-rose-300 border border-white/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSelectService(svc.service_id);
                    onNavigate(svc.base_url ? 'chaos' : 'investigate');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5"
                >
                  {svc.base_url ? 'Open Traffic' : 'Investigate'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {snippetModalService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-xl glass-panel p-6 space-y-4 shadow-2xl border border-white/15">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Telemetry Hook: {snippetModalService.name}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Option B: Report unhandled exceptions passively to AgentSRE (0 polling overhead).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSnippetModalService(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {['fastapi', 'flask', 'express'].map((fw) => (
                <button
                  key={fw}
                  type="button"
                  onClick={() => {
                    setSnippetFramework(fw);
                    setCopied(false);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                    snippetFramework === fw
                      ? 'bg-indigo-500 text-white'
                      : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {fw === 'fastapi' ? 'FastAPI / Starlette' : fw === 'flask' ? 'Flask' : 'Node.js Express'}
                </button>
              ))}
            </div>

            <div className="relative">
              <pre className="p-4 rounded-xl bg-black/60 border border-white/10 text-emerald-300 font-mono text-[11px] overflow-x-auto max-h-72 leading-relaxed">
                {getSnippetCode(snippetModalService.service_id, snippetFramework)}
              </pre>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(getSnippetCode(snippetModalService.service_id, snippetFramework));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-white/[0.12] hover:bg-white/[0.2] border border-white/15 text-white text-[11px] font-medium inline-flex items-center gap-1.5 backdrop-blur shadow"
              >
                {copied ? <CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied!' : 'Copy Code'}
              </button>
            </div>

            <div className="text-[11px] text-zinc-400 flex items-center justify-between pt-2">
              <span>Webhook: <code className="font-mono text-indigo-300">POST http://127.0.0.1:8002/api/ingest/{snippetModalService.service_id}</code></span>
              <button
                type="button"
                onClick={() => setSnippetModalService(null)}
                className="px-4 py-1.5 rounded-lg bg-white/[0.08] text-white hover:bg-white/[0.12] text-xs font-medium"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
