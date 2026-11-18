import React, { useEffect, useState } from 'react';
import {
  Layers,
  PlusCircle,
  FolderCode,
  ShieldCheck,
  RefreshCw,
  Trash2,
  ExternalLink,
  Activity,
  Server,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from 'lucide-react';

export default function ApplicationsPage({ onSelectApp, onStartOnboard, activeAppId }) {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);

  const fetchApps = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/applications');
      if (res.ok) {
        const data = await res.json();
        setApplications(data.applications || []);
      }
    } catch (err) {
      console.error('Failed to fetch applications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApps();
  }, []);

  const handleDeleteApp = async (id, name, e) => {
    e.stopPropagation();
    if (!window.confirm(`Are you sure you want to remove '${name}' from SentinelRCA? (Your local source files will NOT be deleted).`)) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await fetch(`/api/applications/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchApps();
      }
    } catch (err) {
      console.error('Delete failed:', err);
    } finally {
      setDeletingId(null);
    }
  };

  const getScoreColor = (score) => {
    if (score >= 80) return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
    if (score >= 50) return 'text-amber-400 border-amber-500/30 bg-amber-500/10';
    return 'text-rose-400 border-rose-500/30 bg-rose-500/10';
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Layers className="w-7 h-7 text-indigo-400" />
            Registered Applications
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage your monitored local codebases, microservice topologies, and verified observability integrations.
          </p>
        </div>
        <button
          onClick={onStartOnboard}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold shadow-lg transition-all shrink-0"
        >
          <PlusCircle className="w-4 h-4" /> Onboard New Application
        </button>
      </div>

      {/* Applications List */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-slate-900/50 rounded-xl border border-slate-800 flex items-center justify-center gap-2 text-sm">
          <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" /> Loading applications...
        </div>
      ) : applications.length === 0 ? (
        <div className="p-12 text-center bg-slate-900/40 rounded-xl border border-dashed border-slate-800">
          <FolderCode className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-white">No Applications Onboarded Yet</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto mb-4">
            Register your first local project to discover microservices and enable verified root-cause analysis.
          </p>
          <button
            onClick={onStartOnboard}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow"
          >
            Start Onboarding Wizard
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {applications.map((app) => {
            const isActive = app.id === activeAppId;

            return (
              <div
                key={app.id}
                onClick={() => onSelectApp(app)}
                className={`bg-slate-900/80 border rounded-xl p-5 shadow-lg transition-all cursor-pointer flex flex-col justify-between ${
                  isActive
                    ? 'border-indigo-500/70 ring-1 ring-indigo-500/40 bg-slate-900'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-white">{app.name}</h2>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-600/30 text-indigo-300 border border-indigo-500/40">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1 font-mono truncate max-w-sm">
                        {app.project_path}
                      </p>
                    </div>

                    <div
                      className={`text-lg font-bold px-3 py-1 rounded-lg border shrink-0 ${getScoreColor(
                        app.readiness_score || 0
                      )}`}
                    >
                      {Math.round(app.readiness_score || 0)}%
                    </div>
                  </div>

                  {app.description && (
                    <p className="text-xs text-slate-400 line-clamp-2 mt-2">{app.description}</p>
                  )}

                  {/* Badges */}
                  <div className="flex flex-wrap items-center gap-2 mt-4 text-xs">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 capitalize font-medium">
                      {app.environment}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 font-mono">
                      {app.services?.length || 0} services
                    </span>
                    {app.technology_stack?.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded bg-cyan-950/40 text-cyan-300 border border-cyan-800/30"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="mt-5 pt-3.5 border-t border-slate-850 flex items-center justify-between text-xs">
                  <span className="text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1">
                    Manage Integrations <ArrowRight className="w-3.5 h-3.5" />
                  </span>

                  <button
                    onClick={(e) => handleDeleteApp(app.id, app.name, e)}
                    disabled={deletingId === app.id}
                    className="text-slate-500 hover:text-rose-400 p-1 rounded transition-colors"
                    title="Remove from SentinelRCA"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
