import React, { useState, useEffect } from 'react';
import {
  FolderCode,
  Layers,
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  RefreshCw,
  Play,
  ArrowRight,
  ArrowLeft,
  Server,
  GitBranch,
  Box,
  FileCode,
  Cpu,
  ShieldCheck,
  Send,
  Zap,
  Info,
  Terminal,
} from 'lucide-react';

const STEPS = [
  { id: 1, name: 'Application Details', icon: FolderCode },
  { id: 2, name: 'Project Discovery', icon: Layers },
  { id: 3, name: 'Services & Topology', icon: Server },
  { id: 4, name: 'Observability & Probe', icon: Activity },
  { id: 5, name: 'Readiness & Capabilities', icon: ShieldCheck },
];

export default function OnboardingPage({ onComplete, initialApp = null }) {
  const [currentStep, setCurrentStep] = useState(initialApp ? 5 : 1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Step 1 Form State
  const [formData, setFormData] = useState({
    name: initialApp?.name || '',
    description: initialApp?.description || '',
    environment: initialApp?.environment || 'local',
    project_path: initialApp?.project_path || 'D:\\RCA\\victim_services',
    git_enabled: true,
    docker_compose_path: initialApp?.compose_file_path || '',
  });

  // Registered App State
  const [app, setApp] = useState(initialApp);
  const [topology, setTopology] = useState(null);
  const [probeResult, setProbeResult] = useState(null);
  const [probing, setProbing] = useState(false);
  const [revalidatingDim, setRevalidatingDim] = useState(null);

  // Fetch application details if app exists
  const refreshAppData = async (appId) => {
    try {
      const res = await fetch(`/api/applications/${appId}`);
      if (res.ok) {
        const data = await res.json();
        setApp(data);
      }
    } catch (err) {
      console.error('Failed to fetch app data:', err);
    }
  };

  // Step 1: Submit Application Registration
  const handleRegisterApp = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name.trim(),
          description: formData.description.trim(),
          environment: formData.environment,
          project_path: formData.project_path.trim(),
          git_enabled: formData.git_enabled,
          docker_compose_path: formData.docker_compose_path.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to register application');
      }

      setApp(data);
      setCurrentStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Step 2 -> 3: Fetch Topology
  const handleLoadTopology = async () => {
    if (!app) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/applications/${app.id}/topology`);
      if (res.ok) {
        const topData = await res.json();
        setTopology(topData);
      }
      setCurrentStep(3);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Step 4: Run Telemetry Test Probe
  const handleRunTelemetryTest = async () => {
    if (!app) return;
    setProbing(true);
    setProbeResult(null);
    try {
      const res = await fetch(`/api/applications/${app.id}/telemetry-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timeout_seconds: 2.5,
        }),
      });
      const data = await res.json();
      setProbeResult(data);
      // Refresh app data to reflect verified trace integration
      await refreshAppData(app.id);
    } catch (err) {
      setProbeResult({ test_passed: false, diagnostics: `Probe request failed: ${err.message}` });
    } finally {
      setProbing(false);
    }
  };

  // Step 5: Revalidate Single Dimension
  const handleRevalidateDimension = async (dim) => {
    if (!app) return;
    setRevalidatingDim(dim);
    try {
      const res = await fetch(`/api/applications/${app.id}/integrations/${dim}/revalidate`, {
        method: 'POST',
      });
      if (res.ok) {
        await refreshAppData(app.id);
      }
    } catch (err) {
      console.error(`Revalidation of ${dim} failed:`, err);
    } finally {
      setRevalidatingDim(null);
    }
  };

  // Step 5: Full Revalidation
  const handleValidateAll = async () => {
    if (!app) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/applications/${app.id}/validate`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setApp(data.application || data);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'CONNECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Connected
          </span>
        );
      case 'PARTIALLY_CONNECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <AlertTriangle className="w-3 h-3 text-amber-400" /> Partially Connected
          </span>
        );
      case 'NEEDS_CONFIGURATION':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/30">
            <HelpCircle className="w-3 h-3 text-blue-400" /> Needs Setup
          </span>
        );
      case 'DISCONNECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/30">
            <XCircle className="w-3 h-3 text-rose-400" /> Disconnected
          </span>
        );
      case 'UNSUPPORTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-500/10 text-zinc-400 border border-zinc-500/30">
            Unsupported
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-700/50 text-zinc-300">
            {status || 'Unknown'}
          </span>
        );
    }
  };

  const getScoreColor = (score) => {
    if (score >= 80) return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
    if (score >= 50) return 'text-amber-400 border-amber-500/30 bg-amber-500/10';
    return 'text-rose-400 border-rose-500/30 bg-rose-500/10';
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Top Banner / Wizard Header */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl backdrop-blur-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
              <FolderCode className="w-7 h-7 text-indigo-400" />
              Application Onboarding & Verification
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Connect your local microservices, discover architecture, and verify OpenTelemetry observability.
            </p>
          </div>
          {app && (
            <div className="flex items-center gap-3 bg-slate-950/70 border border-slate-800 px-4 py-2 rounded-lg">
              <div className="text-right">
                <div className="text-xs text-slate-400">Current App</div>
                <div className="text-sm font-semibold text-white">{app.name}</div>
              </div>
              <div
                className={`text-lg font-bold px-3 py-1 rounded-md border ${getScoreColor(
                  app.readiness_score || 0
                )}`}
              >
                {app.readiness_score || 0}%
              </div>
            </div>
          )}
        </div>

        {/* Step Progress Bar */}
        <div className="mt-8 border-t border-slate-800/80 pt-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            {STEPS.map((s) => {
              const Icon = s.icon;
              const isActive = currentStep === s.id;
              const isPast = currentStep > s.id;

              return (
                <button
                  key={s.id}
                  disabled={!app && s.id > 1}
                  onClick={() => setCurrentStep(s.id)}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-left transition-all text-xs font-medium ${
                    isActive
                      ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 shadow-sm'
                      : isPast
                      ? 'bg-slate-800/60 text-emerald-400 border border-emerald-500/20 hover:bg-slate-800'
                      : 'bg-slate-950/40 text-slate-500 border border-slate-900 cursor-not-allowed'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : isPast
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    {isPast ? <CheckCircle2 className="w-3.5 h-3.5" /> : s.id}
                  </div>
                  <span className="truncate">{s.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div className="bg-rose-950/30 border border-rose-500/30 rounded-xl p-4 flex items-start gap-3 text-rose-300 text-sm">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold text-rose-200">Onboarding Error</div>
            <div className="mt-0.5">{error}</div>
          </div>
          <button
            onClick={() => setError(null)}
            className="text-xs text-rose-400 hover:text-rose-200 uppercase font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* STEP 1: Application Details */}
      {currentStep === 1 && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
            <FolderCode className="w-5 h-5 text-indigo-400" />
            Step 1 — Register Local Application
          </h2>
          <p className="text-sm text-slate-400 mb-6">
            Enter the local absolute directory path containing your services. SentinelRCA enforces strict path
            traversal protection and never executes arbitrary shell commands.
          </p>

          <form onSubmit={handleRegisterApp} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Application Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. DemoCommerce"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Environment Target
                </label>
                <select
                  value={formData.environment}
                  onChange={(e) => setFormData({ ...formData, environment: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="local">Local (Windows / Docker Desktop)</option>
                  <option value="development">Development</option>
                  <option value="staging">Staging</option>
                  <option value="production">Production</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Absolute Project Directory Path <span className="text-rose-400">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="D:\projects\my-app or D:\RCA\victim_services"
                  value={formData.project_path}
                  onChange={(e) => setFormData({ ...formData, project_path: e.target.value })}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      name: 'DemoCommerce',
                      project_path: 'D:\\RCA\\victim_services',
                    })
                  }
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-indigo-300 rounded-lg shrink-0 border border-slate-700"
                >
                  Autofill Victim App
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                Must be an existing directory on your machine containing application source code, Dockerfiles, or
                manifests.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Optional: Docker Compose File Path
              </label>
              <input
                type="text"
                placeholder="Leave blank for auto-detection (e.g. docker-compose.yml)"
                value={formData.docker_compose_path}
                onChange={(e) => setFormData({ ...formData, docker_compose_path: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Application Description
              </label>
              <textarea
                rows={2}
                placeholder="Brief summary of what this application does..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="pt-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.git_enabled}
                  onChange={(e) => setFormData({ ...formData, git_enabled: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-700 text-indigo-600 focus:ring-0 bg-slate-950"
                />
                <span className="text-xs text-slate-300">
                  Enable Safe Git Integration (read-only commit log & diff inspection, zero pushes, zero commits to
                  your branches)
                </span>
              </label>
            </div>

            <div className="pt-4 border-t border-slate-800 flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold shadow-lg transition-all disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Validating Directory...
                  </>
                ) : (
                  <>
                    Validate & Run Discovery <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STEP 2: Project Discovery Results */}
      {currentStep === 2 && app && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-indigo-400" />
                Step 2 — Discovered Project Structure
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Static discovery scanned repository manifests, frameworks, entrypoints, and container files.
              </p>
            </div>
            <button
              onClick={() => handleRegisterApp({ preventDefault: () => {} })}
              disabled={loading}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-lg border border-slate-700 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Re-scan
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl">
              <div className="text-xs text-slate-400 font-medium mb-2 flex items-center gap-1.5">
                <FileCode className="w-4 h-4 text-cyan-400" /> Detected Technology Stack
              </div>
              <div className="flex flex-wrap gap-1.5">
                {app.technology_stack?.length > 0 ? (
                  app.technology_stack.map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-1 bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 rounded-md text-xs font-semibold"
                    >
                      {t}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">No technology tags detected</span>
                )}
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl">
              <div className="text-xs text-slate-400 font-medium mb-2 flex items-center gap-1.5">
                <GitBranch className="w-4 h-4 text-purple-400" /> Git Repository Root
              </div>
              <div className="text-xs font-mono text-slate-300 truncate">
                {app.repository_root || 'No Git root found'}
              </div>
              <div className="mt-2 text-xs text-slate-400">
                Integration status: {getStatusBadge(app.integrations?.git?.status || 'DISCONNECTED')}
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl">
              <div className="text-xs text-slate-400 font-medium mb-2 flex items-center gap-1.5">
                <Box className="w-4 h-4 text-amber-400" /> Docker Compose Target
              </div>
              <div className="text-xs font-mono text-slate-300 truncate">
                {app.compose_file_path || 'Auto-detected / Directory based'}
              </div>
              <div className="mt-2 text-xs text-slate-400">
                Docker CLI: {getStatusBadge(app.integrations?.docker?.status || 'DISCONNECTED')}
              </div>
            </div>
          </div>

          <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
            <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-3">
              Discovered Services Preview ({app.services?.length || 0})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {app.services?.map((svc) => (
                <div
                  key={svc.id}
                  className="p-3 bg-slate-900 border border-slate-800 rounded-lg flex items-center justify-between"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{svc.service_name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Port: <span className="font-mono text-slate-300">{svc.port || 'N/A'}</span> • {svc.technology}
                    </div>
                  </div>
                  <span className="text-xs font-mono px-2 py-0.5 bg-slate-800 text-slate-300 rounded">
                    {svc.service_type}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-between pt-4 border-t border-slate-800">
            <button
              onClick={() => setCurrentStep(1)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-medium"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={handleLoadTopology}
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold"
            >
              View Service Topology <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Services & Topology */}
      {currentStep === 3 && app && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Server className="w-5 h-5 text-indigo-400" />
                Step 3 — Service Map & Dependency Topology
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                SentinelRCA classifies dependencies as declared, runtime observed, or inferred.
              </p>
            </div>
            <div className="text-xs text-slate-400">
              Total Services: <span className="font-semibold text-white">{app.services?.length || 0}</span>
            </div>
          </div>

          {/* Service Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {app.services?.map((svc) => (
              <div
                key={svc.id}
                className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold text-white flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-indigo-400" />
                      {svc.service_name}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-indigo-950/50 text-indigo-300 border border-indigo-800/40 font-mono">
                      {svc.technology}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-400">
                    <div className="flex justify-between">
                      <span>HTTP Port:</span>
                      <span className="font-mono text-slate-200">{svc.port || 'None'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Health Check:</span>
                      <span className="font-mono text-slate-200">{svc.health_path}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Container Name:</span>
                      <span className="font-mono text-slate-300 truncate max-w-[140px]">
                        {svc.container_name || 'Host process'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Discovery Source:</span>
                      <span className="text-slate-300">{svc.discovery_source}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-850 flex items-center justify-between">
                  <span className="text-xs text-slate-500">Status</span>
                  <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Discovered
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Topology Dependencies Box */}
          {topology && topology.edges?.length > 0 && (
            <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-3 flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-indigo-400" /> Discovered Dependency Graph (
                {topology.edges.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {topology.edges.map((edge) => (
                  <div
                    key={edge.id}
                    className="p-3 bg-slate-900 border border-slate-800/80 rounded-lg flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 text-slate-300">
                      <span className="font-semibold text-indigo-300">{edge.source}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                      <span className="font-semibold text-indigo-300">{edge.target}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono text-[10px]">
                        {edge.dependency_type}
                      </span>
                      {edge.is_verified ? (
                        <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                          Runtime Verified
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                          Declared ({Math.round(edge.confidence * 100)}%)
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-between pt-4 border-t border-slate-800">
            <button
              onClick={() => setCurrentStep(2)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-medium"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={() => setCurrentStep(4)}
              className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold"
            >
              Telemetry & Test Probe <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Observability & Test Probe */}
      {currentStep === 4 && app && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-indigo-400" />
              Step 4 — Observability Setup & Live Test Probe
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              SentinelRCA adheres to standard OpenTelemetry contracts. To enable automated root-cause analysis, verify
              that traces and logs are actively received.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Option A: OTLP */}
            <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl">
              <div className="text-xs font-semibold text-indigo-300 flex items-center gap-2 mb-2">
                <Zap className="w-4 h-4" /> Option A: Standard OTLP Exporter
              </div>
              <p className="text-xs text-slate-400 mb-3">
                Export traces and metrics directly from your application to SentinelRCA local collector:
              </p>
              <div className="space-y-1.5 font-mono text-xs bg-slate-900 p-3 rounded-lg border border-slate-800 text-slate-300">
                <div>OTEL_EXPORTER_OTLP_ENDPOINT="http://127.0.0.1:4318"</div>
                <div>OTEL_SERVICE_NAME="{app.services?.[0]?.service_name || 'my-service'}"</div>
              </div>
            </div>

            {/* Option B: Local Log File */}
            <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl">
              <div className="text-xs font-semibold text-emerald-300 flex items-center gap-2 mb-2">
                <FileCode className="w-4 h-4" /> Option B: File-Based JSONL Ingestion
              </div>
              <p className="text-xs text-slate-400 mb-3">
                Zero external dependencies: emit OpenTelemetry spans or logs directly to:
              </p>
              <div className="space-y-1 font-mono text-xs bg-slate-900 p-3 rounded-lg border border-slate-800 text-emerald-400">
                <div>{app.project_path}\live_traces.jsonl</div>
              </div>
            </div>
          </div>

          {/* Test Probe Execution Box */}
          <div className="bg-slate-950/80 border border-indigo-500/30 rounded-xl p-5 shadow-inner">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Play className="w-4 h-4 text-indigo-400" />
                  Live HTTP Telemetry Verification Probe
                </h3>
                <p className="text-xs text-slate-400 mt-1 max-w-xl">
                  SentinelRCA sends an HTTP probe request containing a W3C traceparent header to your service and verifies
                  that an OpenTelemetry trace span is recorded.
                </p>
              </div>
              <button
                onClick={handleRunTelemetryTest}
                disabled={probing}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold shadow-md transition-all disabled:opacity-50 shrink-0"
              >
                {probing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Probing Service...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" /> Send Test Probe
                  </>
                )}
              </button>
            </div>

            {/* Probe Results Feedback */}
            {probeResult && (
              <div
                className={`mt-4 p-4 rounded-xl border text-xs ${
                  probeResult.trace_received
                    ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-950/20 border-amber-500/30 text-amber-300'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {probeResult.trace_received ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                  )}
                  {probeResult.trace_received
                    ? 'Trace Verified Successfully!'
                    : 'Probe Sent — Telemetry Trace Not Received'}
                </div>
                <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2 font-mono text-[11px] bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                  <div>
                    Trace ID: <span className="text-white">{probeResult.trace_id?.slice(0, 10)}...</span>
                  </div>
                  <div>
                    Spans Captured: <span className="text-white">{probeResult.span_count || 0}</span>
                  </div>
                  <div>
                    Latency: <span className="text-white">{probeResult.duration_ms || probeResult.latency_ms || 0} ms</span>
                  </div>
                  <div>
                    HTTP Status: <span className="text-white">{probeResult.http_status || 200}</span>
                  </div>
                </div>
                <div className="mt-2 text-slate-400">{probeResult.diagnostics}</div>
              </div>
            )}
          </div>

          <div className="flex justify-between pt-4 border-t border-slate-800">
            <button
              onClick={() => setCurrentStep(3)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-medium"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={() => setCurrentStep(5)}
              className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold"
            >
              View Readiness Assessment <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: Empirical Readiness Assessment & Capability Matrix */}
      {currentStep === 5 && app && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-400" />
                Step 5 — Empirical Application Readiness Score & Capability Matrix
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                SentinelRCA never displays a successful connection merely because a configuration value exists.
                Readiness is calculated strictly from verified connections.
              </p>
            </div>
            <button
              onClick={handleValidateAll}
              disabled={loading}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg flex items-center gap-2 shadow-md shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Re-validate All Dimensions
            </button>
          </div>

          {/* Readiness Score Hero Card */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-6 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div
                className={`text-4xl font-extrabold px-6 py-4 rounded-2xl border ${getScoreColor(
                  app.readiness_score || 0
                )}`}
              >
                {Math.round(app.readiness_score || 0)}%
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  Empirical Readiness Score
                </div>
                <div className="text-xl font-bold text-white mt-0.5">
                  {(app.readiness_score || 0) >= 80
                    ? 'Fully Ready for Investigation & Self-Healing'
                    : (app.readiness_score || 0) >= 50
                    ? 'Partially Ready — Investigation Active with Guardrails'
                    : 'Observability Required for Dynamic Investigation'}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Status: <span className="text-indigo-300 font-semibold">{app.onboarding_status}</span> • Environment:{' '}
                  <span className="text-slate-300 font-medium capitalize">{app.environment}</span>
                </p>
              </div>
            </div>
            {onComplete && (
              <button
                onClick={() => onComplete(app)}
                className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-xl shadow-lg transition-all"
              >
                Go to Investigation Console
              </button>
            )}
          </div>

          {/* 7 Dimensions Cards Grid */}
          <div>
            <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-3">
              7 Integration Dimensions (Weight-Verified)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                { key: 'source_code', label: 'Source Code Directory', weight: '15%' },
                { key: 'services', label: 'Discovered Services', weight: '15%' },
                { key: 'git', label: 'Git Repository', weight: '15%' },
                { key: 'docker', label: 'Docker / Runtime', weight: '15%' },
                { key: 'logs', label: 'Application Logs', weight: '15%' },
                { key: 'metrics', label: 'Metrics Stream', weight: '10%' },
                { key: 'traces', label: 'OpenTelemetry Traces', weight: '15%' },
              ].map((dim) => {
                const integ = app.integrations?.[dim.key] || { status: 'NEEDS_CONFIGURATION' };
                const isRevalidating = revalidatingDim === dim.key;

                return (
                  <div
                    key={dim.key}
                    className="bg-slate-950/70 border border-slate-800/90 rounded-xl p-3.5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-white truncate">{dim.label}</span>
                        <span className="text-[10px] text-slate-500 font-mono">{dim.weight}</span>
                      </div>
                      <div className="mb-2">{getStatusBadge(integ.status)}</div>
                      {integ.details?.message && (
                        <p className="text-[11px] text-slate-400 line-clamp-2 mt-1">{integ.details.message}</p>
                      )}
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-850 flex items-center justify-between">
                      <span className="text-[10px] text-slate-500 truncate max-w-[120px]">
                        {integ.endpoint ? integ.endpoint.slice(-20) : 'Local'}
                      </span>
                      <button
                        onClick={() => handleRevalidateDimension(dim.key)}
                        disabled={isRevalidating}
                        className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3 h-3 ${isRevalidating ? 'animate-spin' : ''}`} />
                        Revalidate
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Capabilities Matrix Table */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
            <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-3">
              Verified Capability Matrix (Gated by Telemetry & Integrations)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Capability</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold">Required Integration</th>
                    <th className="py-2.5 px-3 font-semibold">Operational State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {[
                    {
                      name: 'Source Investigation & AST Analysis',
                      cap: 'source_investigation',
                      req: 'source_code (15%)',
                      desc: 'Inspects Python code AST, decorators, and call graphs',
                    },
                    {
                      name: 'Service Topology Mapping',
                      cap: 'service_topology',
                      req: 'services (15%)',
                      desc: 'Maps upstream and downstream service dependencies',
                    },
                    {
                      name: 'Git Change & Commit Analysis',
                      cap: 'git_change_analysis',
                      req: 'git (15%)',
                      desc: 'Inspects commit diffs and blame around incident windows',
                    },
                    {
                      name: 'Runtime Process & Container Inspection',
                      cap: 'runtime_inspection',
                      req: 'docker (15%)',
                      desc: 'Docker Desktop container health and log streaming',
                    },
                    {
                      name: 'Structured Log Stream Analysis',
                      cap: 'log_investigation',
                      req: 'logs (15%)',
                      desc: 'Correlates exceptions with request trace identifiers',
                    },
                    {
                      name: 'Latency & Error Rate Metrics',
                      cap: 'metrics_investigation',
                      req: 'metrics (10%)',
                      desc: 'Calculates p50/p95 response latency and breach ratios',
                    },
                    {
                      name: 'OpenTelemetry Trace Investigation',
                      cap: 'trace_investigation',
                      req: 'traces (15%)',
                      desc: 'Supervisor delegates to slow trace query and spans',
                    },
                    {
                      name: 'Automated Remediation Sandbox',
                      cap: 'automated_remediation',
                      req: 'git + source (30%)',
                      desc: 'Isolated branch patch execution and recovery verification',
                    },
                  ].map((row) => {
                    const statusVal = app.capabilities?.[row.cap] || 'Unavailable';
                    const isAvailable =
                      statusVal === 'Available' || statusVal === 'Ready' || statusVal === 'Supported';

                    return (
                      <tr key={row.cap} className="hover:bg-slate-900/40">
                        <td className="py-2.5 px-3 font-medium text-white">{row.name}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                              isAvailable
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                : 'bg-slate-800 text-slate-400 border-slate-700'
                            }`}
                          >
                            {statusVal}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">{row.req}</td>
                        <td className="py-2.5 px-3 text-slate-400">{row.desc}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-between pt-4 border-t border-slate-800">
            <button
              onClick={() => setCurrentStep(4)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-sm font-medium"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Probe
            </button>
            {onComplete && (
              <button
                onClick={() => onComplete(app)}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-bold shadow-lg"
              >
                Complete Onboarding & Start Monitoring <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
