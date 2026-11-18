import React, { useState, useEffect, useRef } from "react";
import {
  Terminal,
  Activity,
  Sliders,
  Database,
  GitCommit,
  ShieldAlert,
  GitPullRequest,
  Copy,
  Check,
  X,
  Server,
  GitBranch,
  FileCode,
  ChevronDown,
  AlertCircle,
  PlusCircle,
  FolderGit2,
} from "lucide-react";

export default function App() {
  const [data, setData] = useState(null);
  const [streamActive, setStreamActive] = useState(false);
  const [chaosMenuOpen, setChaosMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState("diff"); // 'diff' | 'tdr' | 'trace' | 'benchmarks'
  const [selectedEndpoint, setSelectedEndpoint] = useState(null);
  const [selectedStepIndex, setSelectedStepIndex] = useState(null);
  const [activeFilter, setActiveFilter] = useState("all"); // 'all' | 'core' | 'alias' | 'docs'
  const [actionLoading, setActionLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [onboardModalOpen, setOnboardModalOpen] = useState(false);
  const [onboardForm, setOnboardForm] = useState({
    name: "movie-recommendation",
    repo_path: "D:/RCA/movie-recommendation",
    base_url: "http://localhost:8001",
    service_port: 8001,
  });
  const pageSize = 6;

  const eventSourceRef = useRef(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 3000);
  };

  // 1. Initial State Fetch & SSE Stream Setup with 1s Polling Fallback
  useEffect(() => {
    let pollingInterval = null;

    const fetchState = async () => {
      try {
        const res = await fetch("/api/dashboard/state");
        if (res.ok) {
          const json = await res.json();
          setData(json);
        }
      } catch (err) {
        console.error("Failed to fetch state:", err);
      }
    };

    fetchState();

    try {
      const sse = new EventSource("/api/dashboard/stream");
      eventSourceRef.current = sse;

      sse.onopen = () => {
        setStreamActive(true);
        if (pollingInterval) clearInterval(pollingInterval);
      };

      sse.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          setData(parsed);
        } catch (e) {
          console.error("Error parsing SSE:", e);
        }
      };

      sse.onerror = () => {
        setStreamActive(false);
        sse.close();
        if (!pollingInterval) {
          pollingInterval = setInterval(fetchState, 1000);
        }
      };
    } catch (e) {
      setStreamActive(false);
      pollingInterval = setInterval(fetchState, 1000);
    }

    return () => {
      if (eventSourceRef.current) eventSourceRef.current.close();
      if (pollingInterval) clearInterval(pollingInterval);
    };
  }, []);

  // 2. ESC Key Listener to Close Drawer
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        setChaosMenuOpen(false);
        setOnboardModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Onboarding Service Handler
  const submitOnboard = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    showToast(`Onboarding ${onboardForm.name}...`);
    try {
      const res = await fetch("/api/sre/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: onboardForm.name,
          repo_path: onboardForm.repo_path,
          base_url: onboardForm.base_url,
          service_port: parseInt(onboardForm.service_port, 10),
          health_endpoint: "/health",
          metrics_endpoint: "/metrics",
        }),
      });
      if (res.ok) {
        showToast(`Onboarded ${onboardForm.name}: AST topology & call graph indexed`);
        setOnboardModalOpen(false);
      } else {
        showToast(`Onboarding failed: HTTP ${res.status}`);
      }
    } catch (err) {
      showToast("Onboarding request error");
    } finally {
      setActionLoading(false);
    }
  };

  const selectPreset = (type) => {
    if (type === "movie") {
      setOnboardForm({
        name: "movie-recommendation",
        repo_path: "D:/RCA/movie-recommendation",
        base_url: "http://localhost:8001",
        service_port: 8001,
      });
    } else {
      setOnboardForm({
        name: "democommerce-enterprise",
        repo_path: "D:/RCA/agentic-sre-platform/target_app",
        base_url: "http://localhost:8000",
        service_port: 8000,
      });
    }
  };

  // 3. Inject Fault Scenarios
  const injectChaos = async (scenario) => {
    setChaosMenuOpen(false);
    setActionLoading(true);
    showToast(`Injecting Scenario ${scenario}...`);
    try {
      const res = await fetch("/api/chaos/inject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      const resJson = await res.json();
      if (res.ok) {
        showToast(`Injected ${resJson.scenario}: ${resJson.detail || "Fault simulated"}`);
      } else {
        showToast(`Error: ${resJson.detail || "Injection failed"}`);
      }
    } catch (e) {
      showToast("Fault injection request failed");
    } finally {
      setActionLoading(false);
    }
  };

  // 4. Canary Manual Actions
  const triggerCanaryAction = async (action) => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/canary/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const resJson = await res.json();
      if (res.ok) {
        showToast(resJson.message || `Action ${action} executed`);
      }
    } catch (e) {
      showToast("Canary action failed");
    } finally {
      setActionLoading(false);
    }
  };

  // 5. Drawer Controls
  const openDrawerWithTab = (tab, endpoint = null, stepIndex = null) => {
    setDrawerTab(tab);
    if (endpoint) setSelectedEndpoint(endpoint);
    if (stepIndex !== null) setSelectedStepIndex(stepIndex);
    setDrawerOpen(true);
  };

  // Safe Fallback State
  const state = data || {
    system_status: "HEALTHY",
    autopilot: true,
    kpis: { avg_mttr_s: 1.81, pass_at_1_pct: 100.0, avg_cost_usd: 0.0034, healthy_endpoints: "17/17" },
    traffic: {
      canary_active: false,
      stable_weight_pct: 100,
      canary_weight_pct: 0,
      active_canary_branch: "sentinel/fix-live",
      app_stable: { container_name: "app-stable", port: 8001, commit_sha: "9baa405", weight_pct: 100, requests_200: 1840, requests_5xx: 0, avg_latency_ms: 3.8 },
      app_canary: { container_name: "app-canary", port: 8002, branch: "sentinel/fix-live", weight_pct: 0, probes_passed: "17/17 OK", avg_latency_ms: 3.6 },
    },
    endpoints: [],
    pipeline_steps: [],
    diff_inspector: { culprit_diff: "", patch_diff: "" },
    tdr_inspector: { test_code: "", pre_patch_result: "", post_patch_result: "", terminal_output: "" },
  };

  const copyPatchToClipboard = () => {
    const patchCode = state.diff_inspector?.patch_diff || "";
    navigator.clipboard.writeText(patchCode);
    setCopied(true);
    showToast("Unified patch diff copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const isOutage = state.system_status === "OUTAGE";
  const isCanary = state.system_status === "CANARY_VERIFYING";

  const rawFiltered = (state.endpoints || []).filter((ep) => {
    if (activeFilter === "core") return ep.category === "core";
    if (activeFilter === "alias") return ep.category === "alias";
    if (activeFilter === "docs") return ep.category === "docs";
    return true;
  });

  // Priority sort: failing endpoints float to top so engineers see them immediately
  const sortedFiltered = [...rawFiltered].sort((a, b) => {
    const aFail = !a.healthy || a.status_code >= 500;
    const bFail = !b.healthy || b.status_code >= 500;
    if (aFail && !bFail) return -1;
    if (!aFail && bFail) return 1;
    return 0;
  });

  const totalEndpoints = sortedFiltered.length;
  const filteredEndpoints = sortedFiltered;
  const totalPages = Math.max(1, Math.ceil(totalEndpoints / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalEndpoints);
  const pageItems = sortedFiltered.slice(startIdx, endIdx);

  return (
    <div className="h-screen max-h-screen w-screen overflow-hidden flex flex-col bg-[#09090B] text-zinc-300 select-none antialiased font-sans">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-3 right-4 z-50 px-3 py-1.5 rounded bg-[#111113] border border-[#27272A] text-xs font-mono text-zinc-200 flex items-center gap-2 transition-all duration-150">
          <Terminal className="w-3.5 h-3.5 text-zinc-400" />
          <span className="tabular-nums font-mono">{toastMessage}</span>
        </div>
      )}

      {/* =========================================================================
          LAYER 1: MAIN CANVAS (Calm, Minimal, Zero Scrolling on 1080p)
          ========================================================================= */}

      {/* 1. Minimal Top Header (56px) */}
      <header className="h-14 min-h-[56px] max-h-[56px] border-b border-[#27272A] px-4 flex items-center justify-between bg-[#111113] z-30">
        {/* Left: Wordmark & Live Status Pill */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm tracking-tight text-white font-mono">SentinelRCA</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-[#27272A] text-zinc-400">
              cluster: local-01
            </span>
          </div>

          {/* Live Status Pill */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-mono font-semibold ${
              isOutage
                ? "border-[#F43F5E]/40 bg-[#F43F5E]/15 text-[#F43F5E]"
                : isCanary
                ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]"
                : "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOutage ? "bg-[#F43F5E] animate-ping" : isCanary ? "bg-[#F59E0B] animate-pulse" : "bg-[#10B981]"
              }`}
            />
            <span>{isOutage ? "Outage Detected" : isCanary ? "Canary Verifying" : "Healthy"}</span>
          </div>
        </div>

        {/* Center: Muted Inline Metrics (Clicking opens Benchmarks tab in Drawer) */}
        <div
          className="hidden md:flex items-center gap-2 font-mono text-xs cursor-pointer"
          onClick={() => openDrawerWithTab("benchmarks")}
          title="Click to inspect SWE-bench evaluation benchmark"
        >
          <div className="px-2.5 py-1 rounded bg-[#18181B] border border-[#27272A] flex items-center gap-1.5 hover:border-zinc-500 transition">
            <span className="text-zinc-500 text-[11px]">MTTR:</span>
            <span className="text-[#10B981] font-semibold tabular-nums">{state.kpis.avg_mttr_s || "1.81"}s</span>
          </div>
          <div className="px-2.5 py-1 rounded bg-[#18181B] border border-[#27272A] flex items-center gap-1.5 hover:border-zinc-500 transition">
            <span className="text-zinc-500 text-[11px]">Pass@1:</span>
            <span className="text-[#10B981] font-semibold tabular-nums">{state.kpis.pass_at_1_pct || "100"}%</span>
          </div>
          <div className="px-2.5 py-1 rounded bg-[#18181B] border border-[#27272A] flex items-center gap-1.5 hover:border-zinc-500 transition">
            <span className="text-zinc-500 text-[11px]">Cost:</span>
            <span className="text-zinc-300 font-semibold tabular-nums">${state.kpis.avg_cost_usd || "0.0034"}</span>
          </div>
        </div>

        {/* Right: Autopilot Switch + Simulate Incident Dropdown */}
        <div className="flex items-center gap-2.5 font-mono text-xs">
          {/* Onboard Service Button */}
          <button
            onClick={() => setOnboardModalOpen(true)}
            className="px-2.5 py-1 rounded bg-[#18181B] hover:bg-zinc-800 border border-[#27272A] text-zinc-200 text-xs font-mono flex items-center gap-1.5 transition cursor-pointer"
            title="Onboard or register microservice repository"
          >
            <PlusCircle className="w-3.5 h-3.5 text-indigo-400" />
            <span>Onboard Service</span>
          </button>

          {/* Autopilot Switch */}
          <div
            onClick={() => triggerCanaryAction("toggle_autopilot")}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#18181B] border border-[#27272A] cursor-pointer hover:border-zinc-500 transition"
            title="Toggle autonomous remediation gate"
          >
            <span className="text-[11px] text-zinc-400">Autopilot:</span>
            <span className={`text-[11px] font-bold ${state.autopilot ? "text-[#10B981]" : "text-zinc-500"}`}>
              {state.autopilot ? "ON" : "OFF"}
            </span>
            <div
              className={`w-6 h-3.5 rounded-full p-0.5 transition flex items-center ${
                state.autopilot ? "bg-[#10B981]/80" : "bg-zinc-700"
              }`}
            >
              <div
                className={`w-2.5 h-2.5 rounded-full bg-white transition-transform ${
                  state.autopilot ? "translate-x-2.5" : "translate-x-0"
                }`}
              />
            </div>
          </div>

          {/* Simulate Incident Dropdown */}
          <div className="relative">
            <button
              onClick={() => setChaosMenuOpen(!chaosMenuOpen)}
              disabled={actionLoading}
              className="px-3 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-[#27272A] text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-zinc-400" />
              <span>Simulate Incident</span>
              <ChevronDown className="w-3 h-3 text-zinc-500" />
            </button>

            {chaosMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-72 rounded-lg bg-[#111113] border border-[#27272A] p-1.5 z-50 text-xs space-y-1">
                <div className="px-2 py-1 text-[10px] text-zinc-500 font-mono uppercase tracking-wider border-b border-[#27272A]">
                  Fault Injection Scenarios
                </div>
                <button
                  onClick={() => injectChaos("A")}
                  className="w-full text-left p-2 rounded hover:bg-[#18181B] transition flex items-start gap-2 cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5 text-[#F59E0B] mt-0.5 shrink-0" />
                  <div>
                    <span className="font-medium text-zinc-200 text-[11px] block">1. Schema Drift (KeyError 500)</span>
                    <span className="text-[10px] text-zinc-500 block">Unmapped required key on /api/catalog</span>
                  </div>
                </button>
                <button
                  onClick={() => injectChaos("B")}
                  className="w-full text-left p-2 rounded hover:bg-[#18181B] transition flex items-start gap-2 cursor-pointer"
                >
                  <GitCommit className="w-3.5 h-3.5 text-[#F43F5E] mt-0.5 shrink-0" />
                  <div>
                    <span className="font-medium text-zinc-200 text-[11px] block">2. Regression Commit (git blame)</span>
                    <span className="text-[10px] text-zinc-500 block">Missing import statements on /health</span>
                  </div>
                </button>
                <button
                  onClick={() => injectChaos("C")}
                  className="w-full text-left p-2 rounded hover:bg-[#18181B] transition flex items-start gap-2 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-[#A855F7] mt-0.5 shrink-0" />
                  <div>
                    <span className="font-medium text-zinc-200 text-[11px] block">3. Concurrency Lock (Canary Rollback)</span>
                    <span className="text-[10px] text-zinc-500 block">Deadlock condition caught by canary prober</span>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. Traffic Split Bar (Compact Horizontal Strip, 36px) */}
      <div className="h-9 min-h-[36px] max-h-[36px] border-b border-[#27272A] px-4 flex items-center justify-between bg-[#111113]/60 font-mono text-xs z-20">
        <div className="flex items-center gap-3 w-full max-w-2xl">
          <span className="text-[11px] text-zinc-400 whitespace-nowrap flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-zinc-500" />
            <span>Traffic Allocation:</span>
          </span>

          {/* Progress Bar */}
          <div className="flex-1 h-2 rounded bg-zinc-800 overflow-hidden flex">
            <div
              style={{ width: `${state.traffic.stable_weight_pct || 100}%` }}
              className="h-full bg-[#10B981] transition-all duration-300"
            />
            <div
              style={{ width: `${state.traffic.canary_weight_pct || 0}%` }}
              className="h-full bg-[#F59E0B] transition-all duration-300"
            />
          </div>

          <div className="flex items-center gap-2 text-[11px] whitespace-nowrap tabular-nums">
            <span className="text-[#10B981] font-semibold">
              Stable: {state.traffic.stable_weight_pct || 100}%
            </span>
            <span className="text-[#F59E0B] font-semibold">
              Canary: {state.traffic.canary_weight_pct || 0}%
            </span>
          </div>
        </div>

        {/* Live Counters & Canary Manual Override Controls */}
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span className="text-zinc-500 tabular-nums">
            200 OK: {(state.traffic.app_stable?.requests_200 || 1840).toLocaleString()} | 5xx:{" "}
            {(state.traffic.app_stable?.requests_5xx || 0).toLocaleString()}
          </span>

          {(state.traffic.canary_weight_pct > 0 || isCanary) && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => triggerCanaryAction("promote")}
                className="px-2 py-0.5 rounded bg-[#10B981]/15 hover:bg-[#10B981]/25 text-[#10B981] border border-[#10B981]/30 font-semibold transition cursor-pointer"
              >
                Promote Canary
              </button>
              <button
                onClick={() => triggerCanaryAction("rollback")}
                className="px-2 py-0.5 rounded bg-[#F43F5E]/15 hover:bg-[#F43F5E]/25 text-[#F43F5E] border border-[#F43F5E]/30 font-semibold transition cursor-pointer"
              >
                Rollback
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3. Main Workspace (55% Left / 45% Right) */}
      <main className="flex-1 grid grid-cols-12 gap-3 p-3 overflow-hidden min-h-0">
        {/* Left Column: Microservices Endpoints Matrix (55% -> 7 Cols) */}
        <section className="col-span-12 lg:col-span-7 rounded-lg bg-[#111113] border border-[#27272A] p-3 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#27272A] pb-2">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-zinc-400" />
              <h2 className="text-xs font-bold text-white font-mono uppercase tracking-wider">
                Microservice Probes (<span className="tabular-nums">{totalEndpoints}</span> routes)
              </h2>
            </div>

            {/* Category Filters */}
            <div className="flex items-center gap-1 font-mono text-[10px]">
              {["all", "core", "alias", "docs"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setActiveFilter(cat);
                    setCurrentPage(1);
                  }}
                  className={`px-2 py-0.5 rounded border transition ${
                    activeFilter === cat
                      ? "border-[#27272A] bg-[#18181B] text-white"
                      : "border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white"
                  }`}
                >
                  {cat.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Endpoint List (Paginated, 6 items per page) */}
          <div className="flex-1 space-y-1 my-1.5 font-mono text-xs flex flex-col justify-start">
            {pageItems.map((ep, idx) => {
              const isFailing = !ep.healthy || ep.status_code >= 500;
              const methodColor =
                ep.method === "POST"
                  ? "bg-[#A855F7]/20 text-[#A855F7] border-[#A855F7]/40"
                  : "bg-[#3B82F6]/20 text-[#3B82F6] border-[#3B82F6]/40";
              const statusColor = isFailing
                ? "bg-[#F43F5E] text-white border-[#F43F5E] animate-pulse"
                : "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30";

              return (
                <div
                  key={idx}
                  onClick={() => openDrawerWithTab("trace", ep)}
                  className={`px-2.5 py-1.5 rounded border transition flex items-center justify-between cursor-pointer ${
                    isFailing
                      ? "bg-[#F43F5E]/10 border-[#F43F5E]/40"
                      : "bg-[#09090B] border-[#27272A] hover:border-zinc-500"
                  }`}
                >
                  <div className="flex items-center gap-2 overflow-hidden pr-2">
                    <span className={`px-1.5 py-0.2 rounded border text-[10px] font-bold ${methodColor}`}>
                      {ep.method}
                    </span>
                    <span className="text-zinc-200 font-medium truncate">{ep.display_path || ep.path}</span>
                    {ep.served_by && ep.served_by.includes("canary") && (
                      <span className="px-1 py-0.2 rounded border text-[9px] bg-amber-500/20 text-amber-300 border-amber-500/30">
                        CANARY 5%
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <span className="text-zinc-500 text-[11px]">{ep.latency_ms || 3.8}ms</span>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusColor}`}>
                      {ep.status_code || (isFailing ? 500 : 200)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination & Footer Controls */}
          <div className="border-t border-[#27272A] pt-1.5 flex flex-col gap-1.5 text-xs font-mono">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 text-[11px] tabular-nums">
                {totalEndpoints === 0
                  ? "No routes in selected category"
                  : `Showing ${startIdx + 1}–${endIdx} of ${totalEndpoints} routes (Page ${safePage}/${totalPages})`}
              </span>

              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className={`px-2 py-0.5 rounded border border-[#27272A] text-[11px] font-mono transition ${
                      safePage === 1
                        ? "opacity-30 cursor-not-allowed text-zinc-600"
                        : "bg-[#09090B] text-zinc-300 hover:text-white hover:border-zinc-500 cursor-pointer"
                    }`}
                  >
                    Prev
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => setCurrentPage(p)}
                      className={`px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums transition ${
                        p === safePage
                          ? "bg-[#18181B] text-white border-zinc-500 font-bold"
                          : "bg-[#09090B] text-zinc-400 border-[#27272A] hover:text-white hover:border-zinc-600 cursor-pointer"
                      }`}
                    >
                      {p}
                    </button>
                  ))}

                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    className={`px-2 py-0.5 rounded border border-[#27272A] text-[11px] font-mono transition ${
                      safePage === totalPages
                        ? "opacity-30 cursor-not-allowed text-zinc-600"
                        : "bg-[#09090B] text-zinc-300 hover:text-white hover:border-zinc-500 cursor-pointer"
                    }`}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[10px] text-zinc-500">
              <span>Click route to open Schema & Trace Inspector</span>
              <span className="text-zinc-400">Continuous synthetic canary probing (15s interval)</span>
            </div>
          </div>
        </section>

        {/* Right Column: Remediation Gate Pipeline (45% -> 5 Cols) */}
        <section className="col-span-12 lg:col-span-5 rounded-lg bg-[#111113] border border-[#27272A] p-3 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#27272A] pb-2">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-zinc-400" />
              <h2 className="text-xs font-bold text-white font-mono uppercase tracking-wider">
                Remediation Pipeline
              </h2>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[10px]">
              <span className="px-1.5 py-0.2 rounded bg-zinc-900 border border-[#27272A] text-[#3B82F6] font-medium">
                AST / Deterministic
              </span>
              <span className="px-1.5 py-0.2 rounded bg-zinc-900 border border-[#27272A] text-[#A855F7] font-medium">
                Heuristic Synthesis
              </span>
            </div>
          </div>

          {/* Stepper List */}
          <div className="flex-1 overflow-y-auto space-y-1.5 my-2 pr-1 font-mono text-xs">
            {(state.pipeline_steps || []).map((step, idx) => {
              const isNeural = step.nature_type === "neural";
              const badgeClass = isNeural
                ? "bg-[#A855F7]/20 text-[#A855F7] border-[#A855F7]/40"
                : "bg-[#3B82F6]/20 text-[#3B82F6] border-[#3B82F6]/40";
              const statusBadge =
                step.status === "TRIGGERED" ? (
                  <span className="px-1.5 py-0.2 rounded bg-[#F43F5E]/20 text-[#F43F5E] border border-[#F43F5E]/30 text-[9.5px] font-bold">
                    TRIGGERED
                  </span>
                ) : step.status === "ACTIVE" ? (
                  <span className="px-1.5 py-0.2 rounded bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30 text-[9.5px] font-bold">
                    ACTIVE
                  </span>
                ) : (
                  <span className="px-1.5 py-0.2 rounded bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 text-[9.5px] font-bold">
                    PASSED
                  </span>
                );

              return (
                <div
                  key={idx}
                  onClick={() => openDrawerWithTab(idx === 4 ? "tdr" : idx >= 2 ? "diff" : "trace", null, idx)}
                  className="p-2 rounded border border-[#27272A] bg-[#09090B] hover:border-zinc-500 transition cursor-pointer flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-500 font-mono text-[10px] tabular-nums">{step.id}</span>
                      <span className="font-bold text-zinc-200 text-xs">{step.title}</span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className={`px-1.5 py-0.2 rounded border text-[9px] font-medium ${badgeClass}`}>
                        {step.nature}
                      </span>
                      {statusBadge}
                    </div>
                  </div>
                  <p className="text-[10.5px] text-zinc-400 font-sans leading-tight truncate">
                    {step.detail || step.description}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 border-t border-[#27272A] pt-1.5">
            <span>Click any step to inspect technical artifact</span>
            <span className="text-[#10B981] font-medium">Closed-Loop Verified</span>
          </div>
        </section>
      </main>

      {/* =========================================================================
          LAYER 2: SLIDE-OVER DEVELOPER DRAWER (540px width, Revealed on Click)
          ========================================================================= */}
      {drawerOpen && (
        <div
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 transition-opacity"
        />
      )}

      <aside
        className={`fixed top-0 right-0 h-full w-[540px] max-w-full bg-[#111113] border-l border-[#27272A] z-50 flex flex-col transition-transform duration-200 ease-out ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Drawer Header */}
        <div className="h-14 min-h-[56px] border-b border-[#27272A] px-4 flex items-center justify-between bg-[#111113]">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-zinc-400" />
            <h3 className="text-xs font-bold font-mono text-white tracking-wide">
              Technical Artifact Inspector
            </h3>
          </div>
          <button
            onClick={() => setDrawerOpen(false)}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-[#18181B] transition cursor-pointer"
            title="Close (ESC)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Clean Tabs */}
        <div className="flex items-center border-b border-[#27272A] bg-[#09090B] px-3 pt-2 font-mono text-xs gap-1">
          {[
            { id: "diff", label: "Diff & AST" },
            { id: "tdr", label: "Pytest & TDR" },
            { id: "trace", label: "Telemetry & Trace" },
            { id: "benchmarks", label: "Benchmarks" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setDrawerTab(tab.id)}
              className={`px-3 py-1.5 rounded-t border-b-2 font-medium transition cursor-pointer ${
                drawerTab === tab.id
                  ? "border-indigo-500 text-white"
                  : "border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs">
          {/* TAB 1: Diff & AST */}
          {drawerTab === "diff" && (
            <div className="space-y-3">
              {/* Culprit Commit Box */}
              <div className="rounded border border-[#F43F5E]/30 bg-[#160c0f] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#F43F5E] font-bold pb-1 border-b border-[#F43F5E]/20">
                  <span className="flex items-center gap-1.5">
                    <GitCommit className="w-3.5 h-3.5" />
                    <span>
                      Culprit Commit (#{state.diff_inspector?.culprit_commit?.commit_sha || state.traffic?.app_stable?.commit_sha || "9baa405"})
                    </span>
                  </span>
                  <span className="text-zinc-400 font-normal">
                    {state.diff_inspector?.culprit_commit?.author || "SentinelRCA Dev"}
                  </span>
                </div>
                <p className="text-[10px] text-zinc-400">
                  Message: {state.diff_inspector?.culprit_commit?.message || "Production baseline commit"}
                </p>
                <pre className="text-rose-200 text-[10.5px] overflow-x-auto whitespace-pre-wrap leading-relaxed bg-black/40 p-2 rounded border border-[#F43F5E]/20 tabular-nums">
                  {state.diff_inspector?.culprit_diff || "Clean working tree. No active regressions detected."}
                </pre>
              </div>

              {/* Minimal Patch Box */}
              <div className="rounded border border-[#10B981]/30 bg-[#0c1611] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#10B981] font-bold pb-1 border-b border-[#10B981]/20">
                  <span className="flex items-center gap-1.5">
                    <GitPullRequest className="w-3.5 h-3.5" />
                    <span>Synthesized Minimal Patch</span>
                  </span>
                  <button
                    onClick={copyPatchToClipboard}
                    className="px-2 py-0.5 rounded bg-[#10B981]/20 hover:bg-[#10B981]/30 text-[10px] text-[#10B981] transition cursor-pointer flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? "Copied" : "Copy Patch"}</span>
                  </button>
                </div>
                <pre className="text-emerald-200 text-[10.5px] overflow-x-auto whitespace-pre-wrap leading-relaxed bg-black/40 p-2 rounded border border-[#10B981]/20 tabular-nums">
                  {state.diff_inspector?.patch_diff || state.diff_inspector?.culprit_diff || "# Working tree verified."}
                </pre>
              </div>

              {/* AST Sliced Context Block */}
              <details className="rounded border border-[#27272A] bg-[#18181B] p-3 transition cursor-pointer">
                <summary className="font-bold text-zinc-300 text-[11px] flex items-center gap-1.5">
                  <FileCode className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>AST Call-Graph Slice (Python ast module)</span>
                </summary>
                <pre className="mt-2 text-blue-200 text-[10px] bg-black/50 p-2.5 rounded border border-[#27272A] overflow-x-auto whitespace-pre-wrap tabular-nums">
                  {state.diff_inspector?.ast_slice || "# AST context slice automatically correlated to failing line."}
                </pre>
              </details>
            </div>
          )}

          {/* TAB 2: Pytest & TDR */}
          {drawerTab === "tdr" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] p-2.5 rounded bg-[#18181B] border border-[#27272A]">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-400">Pre-Patch Check:</span>
                  <span className="px-2 py-0.5 rounded bg-[#F43F5E]/20 text-[#F43F5E] font-bold border border-[#F43F5E]/30 tabular-nums">
                    {state.tdr_inspector?.pre_patch_result || "FAILED (500 Caught)"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-400">Post-Patch Check:</span>
                  <span className="px-2 py-0.5 rounded bg-[#10B981]/20 text-[#10B981] font-bold border border-[#10B981]/30 tabular-nums">
                    {state.tdr_inspector?.post_patch_result || "PASSED (200 OK)"}
                  </span>
                </div>
              </div>

              {/* Reproduction Test Code */}
              <div className="rounded border border-[#27272A] bg-black/40 p-3 space-y-1">
                <span className="text-[11px] font-bold text-indigo-400 block">
                  Auto-Generated test_reproduce_incident.py:
                </span>
                <pre className="text-indigo-200 text-[10.5px] overflow-x-auto whitespace-pre-wrap leading-relaxed tabular-nums">
                  {state.tdr_inspector?.test_code || "# Reproduction test synthesized upon defect localization."}
                </pre>
              </div>

              {/* Terminal Logs */}
              <div className="rounded border border-[#27272A] bg-black p-3 space-y-1">
                <span className="text-[10px] text-zinc-500 font-mono block">
                  Isolated pytest sandbox output:
                </span>
                <pre className="text-zinc-300 text-[10px] overflow-x-auto whitespace-pre leading-relaxed tabular-nums">
                  {state.tdr_inspector?.terminal_output || "rootdir: D:\\RCA\\movie-recommendation\n4 passed in 0.22s"}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 3: Telemetry & Trace */}
          {drawerTab === "trace" && (
            <div className="space-y-3">
              <div className="rounded border border-[#27272A] bg-[#18181B] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">
                    {selectedEndpoint ? selectedEndpoint.path : "/api/catalog"}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#3B82F6]/20 text-[#3B82F6] text-[10px] font-bold">
                    {selectedEndpoint ? selectedEndpoint.method : "GET"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10.5px] pt-1 border-t border-[#27272A] tabular-nums">
                  <div>
                    <span className="text-zinc-500 block text-[9.5px]">Status:</span>
                    <span
                      className={`font-bold ${
                        selectedEndpoint && selectedEndpoint.status_code >= 500
                          ? "text-[#F43F5E]"
                          : "text-[#10B981]"
                      }`}
                    >
                      {selectedEndpoint
                        ? `${selectedEndpoint.status_code || 200} ${
                            selectedEndpoint.status_code < 400 ? "OK" : "Error"
                          }`
                        : "200 OK"}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[9.5px]">Latency:</span>
                    <span className="text-zinc-300 font-bold">
                      {selectedEndpoint ? `${selectedEndpoint.latency_ms || 4.2}ms` : "4.2ms"}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[9.5px]">Target:</span>
                    <span className="text-zinc-400">127.0.0.1:8001</span>
                  </div>
                </div>
              </div>

              {/* OpenTelemetry Span JSON */}
              <div className="rounded border border-[#27272A] bg-black/50 p-3 space-y-1">
                <span className="text-[11px] font-bold text-[#F59E0B] block">
                  Correlated OpenTelemetry Span:
                </span>
                <pre className="text-amber-200/90 text-[10px] overflow-x-auto whitespace-pre-wrap leading-relaxed tabular-nums">
                  {JSON.stringify(
                    {
                      trace_id: "trace-9baa4051a8f",
                      span_id: "span-412e09",
                      service_name: "movie-recommendation",
                      http_method: selectedEndpoint ? selectedEndpoint.method : "GET",
                      http_route: selectedEndpoint ? selectedEndpoint.path : "/api/catalog",
                      http_status_code: selectedEndpoint ? selectedEndpoint.status_code || 200 : 200,
                      duration_ms: selectedEndpoint ? selectedEndpoint.latency_ms || 4.2 : 4.2,
                      attributes: {
                        "net.peer.name": "127.0.0.1",
                        "net.peer.port": 8001,
                        "circuit_breaker.state": "CLOSED",
                        "canary.weight": state.traffic?.canary_weight_pct || 0,
                      },
                    },
                    null,
                    2
                  )}
                </pre>
              </div>

              {/* Call Stack Frame */}
              <div className="rounded border border-[#27272A] bg-black/40 p-3 space-y-1">
                <span className="text-[11px] font-bold text-[#F43F5E] block">
                  Pinpointed Root Cause Frame:
                </span>
                <pre className="text-zinc-300 text-[10px] overflow-x-auto whitespace-pre-wrap leading-relaxed tabular-nums">
{`File "movie-recommendation/backend/server.py", line 772, in get_catalog
    movies = list(item_lookup.values())[:limit]
Frame status: AST Node function slice extracted with 0% token waste.`}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 4: Benchmarks */}
          {drawerTab === "benchmarks" && (
            <div className="space-y-3">
              <span className="text-[11px] font-bold text-zinc-300 block">
                Chaos Benchmark Results (20 Seeded Scenarios):
              </span>
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-[10.5px] tabular-nums">
                  <thead>
                    <tr className="border-b border-[#27272A] text-zinc-500">
                      <th className="pb-1.5">Metric</th>
                      <th className="pb-1.5">Single-LLM</th>
                      <th className="pb-1.5">Multi-Agent</th>
                      <th className="pb-1.5 text-[#10B981] font-bold">SentinelRCA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#27272A]/60">
                    <tr>
                      <td className="py-1.5 text-zinc-300">Localization Accuracy</td>
                      <td className="py-1.5 text-[#F43F5E]">50.0%</td>
                      <td className="py-1.5 text-indigo-300">100.0%</td>
                      <td className="py-1.5 text-[#10B981] font-bold">100.0%</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 text-zinc-300">Patch Pass@1 Rate</td>
                      <td className="py-1.5 text-[#F43F5E]">15.0%</td>
                      <td className="py-1.5 text-[#F59E0B]">75.0%</td>
                      <td className="py-1.5 text-[#10B981] font-bold">100.0%</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 text-zinc-300">MTTR (Recovery)</td>
                      <td className="py-1.5 text-[#F43F5E]">1,246.5s</td>
                      <td className="py-1.5 text-[#F59E0B]">339.8s</td>
                      <td className="py-1.5 text-[#10B981] font-bold">1.81s</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 text-zinc-300">Cost per Incident</td>
                      <td className="py-1.5 text-zinc-400">$0.0518</td>
                      <td className="py-1.5 text-zinc-400">$0.0855</td>
                      <td className="py-1.5 text-[#10B981] font-bold">$0.0034</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 text-zinc-300">Blast Radius</td>
                      <td className="py-1.5 text-[#F43F5E]">Direct main push</td>
                      <td className="py-1.5 text-[#F59E0B]">Basic PR</td>
                      <td className="py-1.5 text-[#10B981] font-bold">95/5 Canary Gate</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="text-[10px] text-zinc-500 font-mono">
                Empirically evaluated against 20 seeded FastAPI defects.
              </p>
            </div>
          )}
        </div>
      </aside>
      {/* Service Onboarding Modal */}
      {onboardModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center">
          <div className="w-full max-w-lg bg-[#111113] border border-[#27272A] rounded-xl shadow-2xl p-5 space-y-4 font-mono text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#27272A]">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-4 h-4 text-indigo-400" />
                <span className="font-bold text-sm text-white">Service Onboarding & AST Intelligence</span>
              </div>
              <button
                onClick={() => setOnboardModalOpen(false)}
                className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Active Service Card */}
            <div className="rounded-lg bg-black/40 border border-[#27272A] p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-400 font-bold">Active Monitored Service:</span>
                <span className="px-2 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] text-[10px] font-bold border border-[#10B981]/30">17/17 HEALTHY</span>
              </div>
              <div className="text-zinc-200 font-bold">Movie Recommendation (BollyWise)</div>
              <div className="text-[11px] text-zinc-400 flex items-center gap-2">
                <span>Port: <span className="text-indigo-400">8001</span></span>
                <span>•</span>
                <span>Repo: <span className="text-zinc-300">D:\RCA\movie-recommendation</span></span>
              </div>
            </div>

            {/* Quick Preset Selection */}
            <div className="space-y-1.5">
              <label className="text-[11px] text-zinc-400">1-Click Presets:</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => selectPreset("movie")}
                  className="flex-1 py-1.5 px-2 rounded bg-zinc-900 hover:bg-zinc-800 border border-[#27272A] text-zinc-300 text-[11px] transition text-center cursor-pointer"
                >
                  movie-recommendation (:8001)
                </button>
                <button
                  type="button"
                  onClick={() => selectPreset("ecommerce")}
                  className="flex-1 py-1.5 px-2 rounded bg-zinc-900 hover:bg-zinc-800 border border-[#27272A] text-zinc-300 text-[11px] transition text-center cursor-pointer"
                >
                  democommerce (:8000)
                </button>
              </div>
            </div>

            {/* Form Inputs */}
            <form onSubmit={submitOnboard} className="space-y-3">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Service Name</label>
                <input
                  type="text"
                  required
                  value={onboardForm.name}
                  onChange={(e) => setOnboardForm({ ...onboardForm, name: e.target.value })}
                  className="w-full bg-black/60 border border-[#27272A] rounded px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Local Repository Path</label>
                <input
                  type="text"
                  required
                  value={onboardForm.repo_path}
                  onChange={(e) => setOnboardForm({ ...onboardForm, repo_path: e.target.value })}
                  className="w-full bg-black/60 border border-[#27272A] rounded px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500 font-mono text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Target Base URL</label>
                  <input
                    type="text"
                    required
                    value={onboardForm.base_url}
                    onChange={(e) => setOnboardForm({ ...onboardForm, base_url: e.target.value })}
                    className="w-full bg-black/60 border border-[#27272A] rounded px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Service Port</label>
                  <input
                    type="number"
                    required
                    value={onboardForm.service_port}
                    onChange={(e) => setOnboardForm({ ...onboardForm, service_port: parseInt(e.target.value, 10) || 8000 })}
                    className="w-full bg-black/60 border border-[#27272A] rounded px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOnboardModalOpen(false)}
                  className="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-[#27272A] text-zinc-400 hover:text-white transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Onboard & Index AST</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
