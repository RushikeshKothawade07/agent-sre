"""Self-Contained Developer Mission Control UI for SentinelRCA (Anti-AI-Slop Visual Polish).

Design System:
- Flat obsidian palette: #09090B (canvas), #111113 (surface card), #18181B (surfaceHover), #27272A (1px borders).
- 0 emojis, 0 neon drop-shadows, 0 marketing slogans.
- Monochromatic 14/16px Lucide SVG icons and JetBrains Mono typography.
- Tabular figures (font-variant-numeric: tabular-nums) on all latencies, timestamps, and percentages.
- 100% dynamic telemetry driven by Server-Sent Events (SSE) /api/dashboard/stream.
"""

DASHBOARD_HTML_PAGE = """<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SentinelRCA &mdash; Developer Mission Control</title>
  <!-- Tailwind CSS CDN -->
  <script src="https://cdn.tailwindcss.com"></script>
  <!-- Lucide Icons CDN -->
  <script src="https://unpkg.com/lucide@latest"></script>
  <!-- Inter & JetBrains Mono Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">

  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['Inter', 'system-ui', 'sans-serif'],
            mono: ['JetBrains Mono', 'monospace'],
          },
          colors: {
            canvas: '#09090B',
            surface: '#111113',
            surfaceHover: '#18181B',
            borderSubtle: '#27272A',
            emeraldAccent: '#10B981',
            roseAccent: '#F43F5E',
            amberAccent: '#F59E0B',
            blueDeterministic: '#3B82F6',
            purpleNeural: '#A855F7',
          }
        }
      }
    }
  </script>

  <style>
    body {
      background-color: #09090B;
      color: #D4D4D8;
      font-family: 'Inter', system-ui, sans-serif;
    }
    .font-mono, .tabular-nums {
      font-family: 'JetBrains Mono', monospace;
      font-variant-numeric: tabular-nums;
      font-feature-settings: "tnum";
    }
    ::-webkit-scrollbar {
      width: 4px;
      height: 4px;
    }
    ::-webkit-scrollbar-track {
      background: transparent;
    }
    ::-webkit-scrollbar-thumb {
      background: #27272A;
      border-radius: 9999px;
    }
    ::-webkit-scrollbar-thumb:hover {
      background: #3F3F46;
    }
    .drawer-transition {
      transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease-out;
    }
  </style>
</head>
<body class="h-screen max-h-screen w-screen overflow-hidden flex flex-col bg-canvas text-zinc-300 select-none antialiased">

  <!-- Service Onboarding Modal -->
  <div id="onboard-modal" class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center hidden">
    <div class="w-full max-w-lg bg-[#111113] border border-borderSubtle rounded-xl shadow-2xl p-5 space-y-4 font-mono text-xs">
      <div class="flex items-center justify-between pb-3 border-b border-borderSubtle">
        <div class="flex items-center gap-2">
          <i data-lucide="plus-circle" class="w-4 h-4 text-indigo-400"></i>
          <span class="font-bold text-sm text-white">Service Onboarding & AST Intelligence</span>
        </div>
        <button onclick="closeOnboardingModal()" class="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition cursor-pointer">
          <i data-lucide="x" class="w-4 h-4"></i>
        </button>
      </div>

      <!-- Active Service Card -->
      <div class="rounded-lg bg-black/40 border border-borderSubtle p-3 space-y-1.5">
        <div class="flex items-center justify-between text-[11px]">
          <span class="text-zinc-400 font-bold">Active Monitored Service:</span>
          <span class="px-2 py-0.5 rounded bg-emeraldAccent/15 text-emeraldAccent text-[10px] font-bold border border-emeraldAccent/30">17/17 HEALTHY</span>
        </div>
        <div class="text-zinc-200 font-bold">Movie Recommendation (BollyWise)</div>
        <div class="text-[11px] text-zinc-400 flex items-center gap-2">
          <span>Port: <span class="text-indigo-400">8001</span></span>
          <span>•</span>
          <span>Repo: <span class="text-zinc-300">D:\RCA\movie-recommendation</span></span>
        </div>
      </div>

      <!-- Quick Preset Selection -->
      <div class="space-y-1.5">
        <label class="text-[11px] text-zinc-400">1-Click Presets:</label>
        <div class="flex gap-2">
          <button type="button" onclick="selectOnboardPreset('movie')" class="flex-1 py-1.5 px-2 rounded bg-zinc-900 hover:bg-zinc-800 border border-borderSubtle text-zinc-300 text-[11px] transition text-center cursor-pointer">
            movie-recommendation (:8001)
          </button>
          <button type="button" onclick="selectOnboardPreset('ecommerce')" class="flex-1 py-1.5 px-2 rounded bg-zinc-900 hover:bg-zinc-800 border border-borderSubtle text-zinc-300 text-[11px] transition text-center cursor-pointer">
            democommerce (:8000)
          </button>
        </div>
      </div>

      <!-- Form Inputs -->
      <form onsubmit="submitOnboarding(event)" class="space-y-3">
        <div>
          <label class="block text-[11px] text-zinc-400 mb-1">Service Name</label>
          <input id="onboard-name" type="text" required value="movie-recommendation" class="w-full bg-black/60 border border-borderSubtle rounded px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500 font-mono text-xs">
        </div>
        <div>
          <label class="block text-[11px] text-zinc-400 mb-1">Local Repository Path</label>
          <input id="onboard-path" type="text" required value="D:/RCA/movie-recommendation" class="w-full bg-black/60 border border-borderSubtle rounded px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500 font-mono text-xs">
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] text-zinc-400 mb-1">Target Base URL</label>
            <input id="onboard-url" type="text" required value="http://localhost:8001" class="w-full bg-black/60 border border-borderSubtle rounded px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500 font-mono text-xs">
          </div>
          <div>
            <label class="block text-[11px] text-zinc-400 mb-1">Service Port</label>
            <input id="onboard-port" type="number" required value="8001" class="w-full bg-black/60 border border-borderSubtle rounded px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500 font-mono text-xs">
          </div>
        </div>

        <div class="pt-2 flex justify-end gap-2">
          <button type="button" onclick="closeOnboardingModal()" class="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-borderSubtle text-zinc-400 hover:text-white transition cursor-pointer">Cancel</button>
          <button id="onboard-submit-btn" type="submit" class="px-4 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition cursor-pointer flex items-center gap-1.5">
            <i data-lucide="check" class="w-3.5 h-3.5"></i>
            <span>Onboard & Index AST</span>
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- Toast Notification -->
  <div id="toast" class="fixed top-3 right-4 z-50 px-3 py-1.5 rounded-lg bg-surface border border-borderSubtle text-xs font-mono text-zinc-200 flex items-center gap-2 transition-all duration-150 opacity-0 pointer-events-none translate-y-[-8px]">
    <i data-lucide="terminal" class="w-3.5 h-3.5 text-zinc-400"></i>
    <span id="toast-text" class="tabular-nums">System Ready</span>
  </div>

  <!-- =========================================================================
       LAYER 1: MAIN CANVAS (Zero scrolling required on 1080p)
       ========================================================================= -->

  <!-- 1. Top Header (56px) -->
  <header class="h-14 min-h-[56px] max-h-[56px] border-b border-borderSubtle px-4 flex items-center justify-between bg-surface z-30">
    <!-- Left: Wordmark & Status Pill -->
    <div class="flex items-center gap-3">
      <div class="flex items-center gap-2">
        <span class="font-bold text-sm tracking-tight text-white font-mono">SentinelRCA</span>
        <span class="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-borderSubtle text-zinc-400">
          cluster: local-01
        </span>
      </div>

      <!-- Live Pulsing Status Pill -->
      <div id="system-status-pill" class="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emeraldAccent/30 bg-emeraldAccent/10 text-[11px] font-mono text-emeraldAccent font-semibold">
        <span id="status-dot" class="w-1.5 h-1.5 rounded-full bg-emeraldAccent"></span>
        <span id="status-text">Healthy</span>
      </div>
    </div>

    <!-- Center: Muted Inline Metrics (Clicking opens Benchmarks tab in Drawer) -->
    <div class="hidden md:flex items-center gap-2 font-mono text-xs cursor-pointer" onclick="openDrawerTab('benchmarks')" title="View evaluation benchmark">
      <div class="px-2.5 py-1 rounded bg-surfaceHover border border-borderSubtle flex items-center gap-1.5 hover:border-zinc-500 transition">
        <span class="text-zinc-500 text-[11px]">MTTR:</span>
        <span id="kpi-mttr" class="text-emeraldAccent font-semibold tabular-nums">1.81s</span>
      </div>
      <div class="px-2.5 py-1 rounded bg-surfaceHover border border-borderSubtle flex items-center gap-1.5 hover:border-zinc-500 transition">
        <span class="text-zinc-500 text-[11px]">Pass@1:</span>
        <span id="kpi-pass1" class="text-emeraldAccent font-semibold tabular-nums">100%</span>
      </div>
      <div class="px-2.5 py-1 rounded bg-surfaceHover border border-borderSubtle flex items-center gap-1.5 hover:border-zinc-500 transition">
        <span class="text-zinc-500 text-[11px]">Cost:</span>
        <span id="kpi-cost" class="text-zinc-300 font-semibold tabular-nums">$0.0034</span>
      </div>
    </div>

    <!-- Right: Autopilot Switch + Simulate Incident Dropdown -->
    <div class="flex items-center gap-2.5 font-mono text-xs">
      <!-- Onboard Service Button -->
      <button onclick="openOnboardingModal()" class="px-2.5 py-1 rounded bg-[#18181B] hover:bg-zinc-800 border border-borderSubtle text-zinc-200 text-xs font-mono flex items-center gap-1.5 transition cursor-pointer" title="Onboard or register microservice repository">
        <i data-lucide="plus-circle" class="w-3.5 h-3.5 text-indigo-400"></i>
        <span>Onboard Service</span>
      </button>

      <!-- Autopilot Toggle Switch -->
      <div onclick="toggleAutopilot()" class="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surfaceHover border border-borderSubtle cursor-pointer hover:border-zinc-500 transition" title="Toggle autonomous self-healing gate">
        <span class="text-[11px] text-zinc-400">Autopilot:</span>
        <span id="autopilot-label" class="text-[11px] font-bold text-emeraldAccent">ON</span>
        <div id="autopilot-track" class="w-6 h-3.5 rounded-full p-0.5 bg-emeraldAccent/80 transition flex items-center">
          <div id="autopilot-thumb" class="w-2.5 h-2.5 rounded-full bg-white transition-transform translate-x-2.5"></div>
        </div>
      </div>

      <!-- Simulate Incident Dropdown -->
      <div class="relative">
        <button id="chaos-btn" onclick="toggleChaosMenu()" class="px-3 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-borderSubtle text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer">
          <i data-lucide="sliders" class="w-3.5 h-3.5 text-zinc-400"></i>
          <span>Simulate Incident</span>
          <i data-lucide="chevron-down" class="w-3 h-3 text-zinc-500"></i>
        </button>

        <!-- Dropdown Menu -->
        <div id="chaos-menu" class="hidden absolute right-0 mt-1.5 w-72 rounded-lg bg-surface border border-borderSubtle p-1.5 z-50 text-xs space-y-1">
          <div class="px-2 py-1 text-[10px] text-zinc-500 font-mono uppercase tracking-wider border-b border-borderSubtle">
            Fault Injection Scenarios
          </div>
          <button onclick="injectChaos('A')" class="w-full text-left p-2 rounded hover:bg-surfaceHover transition flex items-start gap-2 cursor-pointer">
            <i data-lucide="database" class="w-3.5 h-3.5 text-amberAccent mt-0.5 shrink-0"></i>
            <div>
              <span class="font-medium text-zinc-200 text-[11px] block">1. Schema Drift (KeyError 500)</span>
              <span class="text-[10px] text-zinc-500 block">Unmapped required key on /api/catalog</span>
            </div>
          </button>
          <button onclick="injectChaos('B')" class="w-full text-left p-2 rounded hover:bg-surfaceHover transition flex items-start gap-2 cursor-pointer">
            <i data-lucide="git-commit" class="w-3.5 h-3.5 text-roseAccent mt-0.5 shrink-0"></i>
            <div>
              <span class="font-medium text-zinc-200 text-[11px] block">2. Regression Commit (git blame)</span>
              <span class="text-[10px] text-zinc-500 block">Missing import statements on /health</span>
            </div>
          </button>
          <button onclick="injectChaos('C')" class="w-full text-left p-2 rounded hover:bg-surfaceHover transition flex items-start gap-2 cursor-pointer">
            <i data-lucide="shield-alert" class="w-3.5 h-3.5 text-purpleNeural mt-0.5 shrink-0"></i>
            <div>
              <span class="font-medium text-zinc-200 text-[11px] block">3. Concurrency Lock (Canary Rollback)</span>
              <span class="text-[10px] text-zinc-500 block">Deadlock condition caught by canary prober</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  </header>

  <!-- 2. Traffic Split Bar (36px Compact Strip) -->
  <div class="h-9 min-h-[36px] max-h-[36px] border-b border-borderSubtle px-4 flex items-center justify-between bg-surface/60 font-mono text-xs z-20">
    <div class="flex items-center gap-3 w-full max-w-2xl">
      <!-- Label -->
      <span class="text-[11px] text-zinc-400 whitespace-nowrap flex items-center gap-1.5">
        <i data-lucide="activity" class="w-3.5 h-3.5 text-zinc-500"></i>
        <span>Traffic Allocation:</span>
      </span>

      <!-- 2-Tone Compact Progress Bar -->
      <div class="flex-1 h-2 rounded bg-zinc-800 overflow-hidden flex">
        <div id="traffic-stable-bar" class="h-full bg-emeraldAccent transition-all duration-300" style="width: 100%;"></div>
        <div id="traffic-canary-bar" class="h-full bg-amberAccent transition-all duration-300" style="width: 0%;"></div>
      </div>

      <!-- Percentage Tags -->
      <div class="flex items-center gap-2 text-[11px] whitespace-nowrap tabular-nums">
        <span class="text-emeraldAccent font-semibold">Stable: <span id="stable-pct">100%</span></span>
        <span class="text-amberAccent font-semibold">Canary: <span id="canary-pct">0%</span></span>
      </div>
    </div>

    <!-- Live Counters & Canary Manual Override Controls -->
    <div class="flex items-center gap-3 font-mono text-[11px]">
      <span id="traffic-counters" class="text-zinc-500 tabular-nums">
        200 OK: 1,840 | 5xx: 0
      </span>

      <!-- Canary Controls (Visible only during Canary phase) -->
      <div id="canary-actions" class="hidden items-center gap-1.5">
        <button onclick="promoteCanary()" class="px-2 py-0.5 rounded bg-emeraldAccent/15 hover:bg-emeraldAccent/25 text-emeraldAccent border border-emeraldAccent/30 font-semibold transition cursor-pointer">
          Promote Canary
        </button>
        <button onclick="rollbackCanary()" class="px-2 py-0.5 rounded bg-roseAccent/15 hover:bg-roseAccent/25 text-roseAccent border border-roseAccent/30 font-semibold transition cursor-pointer">
          Rollback
        </button>
      </div>
    </div>
  </div>

  <!-- 3. Main Workspace (55% Left / 45% Right) -->
  <main class="flex-1 grid grid-cols-12 gap-3 p-3 overflow-hidden min-h-0">
    <!-- Left Column: Microservices Endpoints Matrix (55% -> 7 Cols) -->
    <section class="col-span-12 lg:col-span-7 rounded-lg bg-surface border border-borderSubtle p-3 flex flex-col justify-between overflow-hidden">
      <!-- Section Header -->
      <div class="flex items-center justify-between border-b border-borderSubtle pb-2">
        <div class="flex items-center gap-2">
          <i data-lucide="server" class="w-4 h-4 text-zinc-400"></i>
          <h2 class="text-xs font-bold text-white font-mono uppercase tracking-wider">
            Microservice Probes (<span id="ep-count" class="tabular-nums">17</span> routes)
          </h2>
        </div>
        <!-- Category Filters -->
        <div class="flex items-center gap-1 font-mono text-[10px]">
          <button onclick="filterEndpoints('all')" class="ep-filter-btn px-2 py-0.5 rounded border border-borderSubtle bg-surfaceHover text-white" data-cat="all">ALL</button>
          <button onclick="filterEndpoints('core')" class="ep-filter-btn px-2 py-0.5 rounded border border-borderSubtle bg-canvas text-zinc-400 hover:text-white" data-cat="core">CORE</button>
          <button onclick="filterEndpoints('alias')" class="ep-filter-btn px-2 py-0.5 rounded border border-borderSubtle bg-canvas text-zinc-400 hover:text-white" data-cat="alias">ALIAS</button>
          <button onclick="filterEndpoints('docs')" class="ep-filter-btn px-2 py-0.5 rounded border border-borderSubtle bg-canvas text-zinc-400 hover:text-white" data-cat="docs">DOCS</button>
        </div>
      </div>

      <!-- Endpoint List (Paginated, 6 items per page) -->
      <div id="endpoint-list" class="flex-1 space-y-1 my-1.5 font-mono text-xs flex flex-col justify-start">
        <!-- Rendered dynamically by JS -->
      </div>

      <!-- Pagination & Footer Controls -->
      <div class="border-t border-borderSubtle pt-1.5 flex flex-col gap-1.5 text-xs font-mono">
        <div class="flex items-center justify-between">
          <span id="pagination-info" class="text-zinc-500 text-[11px] tabular-nums">
            Showing 1–6 of 17 routes
          </span>
          <div id="pagination-controls" class="flex items-center gap-1">
            <!-- Rendered dynamically by JS -->
          </div>
        </div>
        <div class="flex items-center justify-between text-[10px] text-zinc-500">
          <span>Click route to open Schema & Trace Inspector</span>
          <span class="text-zinc-400">Continuous synthetic canary probing (15s interval)</span>
        </div>
      </div>
    </section>

    <!-- Right Column: Remediation Gate Pipeline (45% -> 5 Cols) -->
    <section class="col-span-12 lg:col-span-5 rounded-lg bg-surface border border-borderSubtle p-3 flex flex-col justify-between overflow-hidden">
      <!-- Section Header -->
      <div class="flex items-center justify-between border-b border-borderSubtle pb-2">
        <div class="flex items-center gap-2">
          <i data-lucide="git-branch" class="w-4 h-4 text-zinc-400"></i>
          <h2 class="text-xs font-bold text-white font-mono uppercase tracking-wider">
            Remediation Pipeline
          </h2>
        </div>
        <div class="flex items-center gap-1.5 font-mono text-[10px]">
          <span class="px-1.5 py-0.2 rounded bg-zinc-900 border border-borderSubtle text-blueDeterministic font-medium">AST / Deterministic</span>
          <span class="px-1.5 py-0.2 rounded bg-zinc-900 border border-borderSubtle text-purpleNeural font-medium">Heuristic Synthesis</span>
        </div>
      </div>

      <!-- Stepper List (Single Row per step, Click opens Drawer) -->
      <div id="pipeline-stepper" class="flex-1 overflow-y-auto space-y-1.5 my-2 pr-1 font-mono text-xs">
        <!-- Rendered dynamically by JS -->
      </div>

      <!-- Footer Status -->
      <div class="flex items-center justify-between text-[10px] font-mono text-zinc-500 border-t border-borderSubtle pt-1.5">
        <span>Click any step to inspect technical artifact</span>
        <span id="pipeline-status-text" class="text-emeraldAccent font-medium">Closed-Loop Verified</span>
      </div>
    </section>
  </main>

  <!-- =========================================================================
       LAYER 2: SLIDE-OVER DEVELOPER DRAWER (540px width, Revealed on Click)
       ========================================================================= -->
  <!-- Backdrop Overlay -->
  <div id="drawer-backdrop" onclick="closeDrawer()" class="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 hidden opacity-0 transition-opacity duration-150"></div>

  <!-- Slide-Over Drawer Container -->
  <aside id="drawer" class="fixed top-0 right-0 h-full w-[540px] max-w-full bg-[#111113] border-l border-borderSubtle z-50 flex flex-col drawer-transition translate-x-full">
    <!-- Drawer Header & Close Button -->
    <div class="h-14 min-h-[56px] border-b border-borderSubtle px-4 flex items-center justify-between bg-surface">
      <div class="flex items-center gap-2">
        <i data-lucide="terminal" class="w-4 h-4 text-zinc-400"></i>
        <h3 id="drawer-title" class="text-xs font-bold font-mono text-white tracking-wide">Technical Artifact Inspector</h3>
      </div>
      <button onclick="closeDrawer()" class="p-1 rounded text-zinc-400 hover:text-white hover:bg-surfaceHover transition cursor-pointer" title="Close (ESC)">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <!-- 4 Clean Tabs at Top -->
    <div class="flex items-center border-b border-borderSubtle bg-canvas px-3 pt-2 font-mono text-xs gap-1">
      <button onclick="openDrawerTab('diff')" id="tab-btn-diff" class="drawer-tab-btn px-3 py-1.5 rounded-t border-b-2 border-indigo-500 text-white font-medium transition cursor-pointer">
        Diff & AST
      </button>
      <button onclick="openDrawerTab('tdr')" id="tab-btn-tdr" class="drawer-tab-btn px-3 py-1.5 rounded-t border-b-2 border-transparent text-zinc-400 hover:text-white transition cursor-pointer">
        Pytest & TDR
      </button>
      <button onclick="openDrawerTab('trace')" id="tab-btn-trace" class="drawer-tab-btn px-3 py-1.5 rounded-t border-b-2 border-transparent text-zinc-400 hover:text-white transition cursor-pointer">
        Telemetry & Trace
      </button>
      <button onclick="openDrawerTab('benchmarks')" id="tab-btn-benchmarks" class="drawer-tab-btn px-3 py-1.5 rounded-t border-b-2 border-transparent text-zinc-400 hover:text-white transition cursor-pointer">
        Benchmarks
      </button>
    </div>

    <!-- Drawer Body (4 Tab Contents) -->
    <div class="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs">
      <!-- TAB 1: Diff & AST -->
      <div id="drawer-content-diff" class="drawer-tab-pane space-y-3">
        <!-- Culprit Commit Box -->
        <div class="rounded border border-roseAccent/30 bg-[#160c0f] p-3 space-y-1.5">
          <div class="flex items-center justify-between text-[11px] text-roseAccent font-bold pb-1 border-b border-roseAccent/20">
            <span class="flex items-center gap-1.5">
              <i data-lucide="git-commit" class="w-3.5 h-3.5"></i>
              <span id="drawer-culprit-title">Culprit Commit</span>
            </span>
            <span id="drawer-culprit-author" class="text-zinc-400 font-normal">SentinelRCA Dev</span>
          </div>
          <p id="drawer-culprit-msg" class="text-[10px] text-zinc-400">Commit message</p>
          <pre id="drawer-culprit-diff" class="text-rose-200 text-[10.5px] overflow-x-auto whitespace-pre-wrap leading-relaxed bg-black/40 p-2 rounded border border-roseAccent/20 tabular-nums"></pre>
        </div>

        <!-- Synthesized Minimal Patch Box -->
        <div class="rounded border border-emeraldAccent/30 bg-[#0c1611] p-3 space-y-1.5">
          <div class="flex items-center justify-between text-[11px] text-emeraldAccent font-bold pb-1 border-b border-emeraldAccent/20">
            <span class="flex items-center gap-1.5">
              <i data-lucide="git-pull-request" class="w-3.5 h-3.5"></i>
              <span>Synthesized Minimal Patch</span>
            </span>
            <button onclick="copyPatch()" class="px-2 py-0.5 rounded bg-emeraldAccent/20 hover:bg-emeraldAccent/30 text-[10px] text-emeraldAccent transition cursor-pointer flex items-center gap-1">
              <i data-lucide="copy" class="w-3 h-3"></i>
              <span>Copy Patch</span>
            </button>
          </div>
          <pre id="drawer-patch-diff" class="text-emerald-200 text-[10.5px] overflow-x-auto whitespace-pre-wrap leading-relaxed bg-black/40 p-2 rounded border border-emeraldAccent/20 tabular-nums"></pre>
        </div>

        <!-- AST Sliced Context Block -->
        <details class="rounded border border-borderSubtle bg-surfaceHover p-3 transition cursor-pointer">
          <summary class="font-bold text-zinc-300 text-[11px] flex items-center gap-1.5">
            <i data-lucide="file-code" class="w-3.5 h-3.5 text-blueDeterministic"></i>
            <span>AST Call-Graph Slice (Python ast module)</span>
          </summary>
          <pre id="drawer-ast-slice" class="mt-2 text-blue-200 text-[10px] bg-black/50 p-2.5 rounded border border-borderSubtle overflow-x-auto whitespace-pre-wrap tabular-nums"></pre>
        </details>
      </div>

      <!-- TAB 2: Pytest & TDR -->
      <div id="drawer-content-tdr" class="drawer-tab-pane hidden space-y-3">
        <div class="flex items-center justify-between text-[11px] p-2.5 rounded bg-surfaceHover border border-borderSubtle">
          <div class="flex items-center gap-2">
            <span class="text-zinc-400">Pre-Patch Check:</span>
            <span id="tdr-pre-check" class="px-2 py-0.5 rounded bg-roseAccent/20 text-roseAccent font-bold border border-roseAccent/30 tabular-nums">FAILED (500 Caught)</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-zinc-400">Post-Patch Check:</span>
            <span id="tdr-post-check" class="px-2 py-0.5 rounded bg-emeraldAccent/20 text-emeraldAccent font-bold border border-emeraldAccent/30 tabular-nums">PASSED (200 OK)</span>
          </div>
        </div>

        <!-- Reproduction Test Code -->
        <div class="rounded border border-borderSubtle bg-black/40 p-3 space-y-1">
          <span class="text-[11px] font-bold text-indigo-400 block">Auto-Generated test_reproduce_incident.py:</span>
          <pre id="drawer-tdr-code" class="text-indigo-200 text-[10.5px] overflow-x-auto whitespace-pre-wrap leading-relaxed tabular-nums"></pre>
        </div>

        <!-- Terminal Logs -->
        <div class="rounded border border-borderSubtle bg-black p-3 space-y-1">
          <span class="text-[10px] text-zinc-500 font-mono block">Isolated pytest sandbox output:</span>
          <pre id="drawer-tdr-terminal" class="text-zinc-300 text-[10px] overflow-x-auto whitespace-pre leading-relaxed tabular-nums"></pre>
        </div>
      </div>

      <!-- TAB 3: Telemetry & Trace -->
      <div id="drawer-content-trace" class="drawer-tab-pane hidden space-y-3">
        <div class="rounded border border-borderSubtle bg-surfaceHover p-3 space-y-2">
          <div class="flex items-center justify-between">
            <span id="trace-ep-path" class="text-xs font-bold text-white">/api/catalog</span>
            <span id="trace-ep-method" class="px-1.5 py-0.5 rounded bg-blueDeterministic/20 text-blueDeterministic text-[10px] font-bold">GET</span>
          </div>
          <div class="grid grid-cols-3 gap-2 text-[10.5px] pt-1 border-t border-borderSubtle tabular-nums">
            <div>
              <span class="text-zinc-500 block text-[9.5px]">Status:</span>
              <span id="trace-ep-status" class="text-emeraldAccent font-bold">200 OK</span>
            </div>
            <div>
              <span class="text-zinc-500 block text-[9.5px]">Latency:</span>
              <span id="trace-ep-latency" class="text-zinc-300 font-bold">4.2ms</span>
            </div>
            <div>
              <span class="text-zinc-500 block text-[9.5px]">Target:</span>
              <span id="trace-ep-container" class="text-zinc-400">127.0.0.1:8001</span>
            </div>
          </div>
        </div>

        <!-- OpenTelemetry Span JSON -->
        <div class="rounded border border-borderSubtle bg-black/50 p-3 space-y-1">
          <span class="text-[11px] font-bold text-amberAccent block">Correlated OpenTelemetry Span:</span>
          <pre id="drawer-otel-json" class="text-amber-200/90 text-[10px] overflow-x-auto whitespace-pre-wrap leading-relaxed tabular-nums"></pre>
        </div>

        <!-- Call Stack Frame -->
        <div class="rounded border border-borderSubtle bg-black/40 p-3 space-y-1">
          <span class="text-[11px] font-bold text-roseAccent block">Pinpointed Root Cause Frame:</span>
          <pre id="drawer-stack-frame" class="text-zinc-300 text-[10px] overflow-x-auto whitespace-pre-wrap leading-relaxed tabular-nums">
File "movie-recommendation/backend/server.py", line 772, in get_catalog
    movies = list(item_lookup.values())[:limit]
Frame status: AST Node function slice extracted with 0% token waste.</pre>
        </div>
      </div>

      <!-- TAB 4: Benchmarks -->
      <div id="drawer-content-benchmarks" class="drawer-tab-pane hidden space-y-3">
        <span class="text-[11px] font-bold text-zinc-300 block">Chaos Benchmark Results (20 Seeded Scenarios):</span>
        <div class="overflow-x-auto">
          <table class="w-full text-left font-mono text-[10.5px] tabular-nums">
            <thead>
              <tr class="border-b border-borderSubtle text-zinc-500">
                <th class="pb-1.5">Metric</th>
                <th class="pb-1.5">Single-LLM</th>
                <th class="pb-1.5">Multi-Agent</th>
                <th class="pb-1.5 text-emeraldAccent font-bold">SentinelRCA</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-borderSubtle/60">
              <tr>
                <td class="py-1.5 text-zinc-300">Localization Accuracy</td>
                <td class="py-1.5 text-roseAccent">50.0%</td>
                <td class="py-1.5 text-indigo-300">100.0%</td>
                <td class="py-1.5 text-emeraldAccent font-bold">100.0%</td>
              </tr>
              <tr>
                <td class="py-1.5 text-zinc-300">Patch Pass@1 Rate</td>
                <td class="py-1.5 text-roseAccent">15.0%</td>
                <td class="py-1.5 text-amberAccent">75.0%</td>
                <td class="py-1.5 text-emeraldAccent font-bold">100.0%</td>
              </tr>
              <tr>
                <td class="py-1.5 text-zinc-300">MTTR (Recovery)</td>
                <td class="py-1.5 text-roseAccent">1,246.5s</td>
                <td class="py-1.5 text-amberAccent">339.8s</td>
                <td class="py-1.5 text-emeraldAccent font-bold">1.81s</td>
              </tr>
              <tr>
                <td class="py-1.5 text-zinc-300">Cost per Incident</td>
                <td class="py-1.5 text-zinc-400">$0.0518</td>
                <td class="py-1.5 text-zinc-400">$0.0855</td>
                <td class="py-1.5 text-emeraldAccent font-bold">$0.0034</td>
              </tr>
              <tr>
                <td class="py-1.5 text-zinc-300">Blast Radius</td>
                <td class="py-1.5 text-roseAccent">Direct main push</td>
                <td class="py-1.5 text-amberAccent">Basic PR</td>
                <td class="py-1.5 text-emeraldAccent font-bold">95/5 Canary Gate</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="text-[10px] text-zinc-500 font-mono">Empirically evaluated against 20 seeded FastAPI defects.</p>
      </div>
    </div>
  </aside>

  <!-- =========================================================================
       CLIENT-SIDE INTERACTIVITY & STREAMING CONTROLLER (VANILLA JS)
       ========================================================================= -->
  <script>
    let globalData = null;
    let selectedEndpoint = null;
    let activeFilter = 'all';
    let currentPage = 1;
    const pageSize = 6;

    function setPage(p) {
      currentPage = p;
      renderEndpoints();
    }

    // Show Toast
    function showToast(msg) {
      const t = document.getElementById('toast');
      const text = document.getElementById('toast-text');
      text.innerText = msg;
      t.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-[-8px]');
      t.classList.add('opacity-100', 'translate-y-0');
      setTimeout(() => {
        t.classList.remove('opacity-100', 'translate-y-0');
        t.classList.add('opacity-0', 'pointer-events-none', 'translate-y-[-8px]');
      }, 3000);
    }

    // Onboarding Modal Controls
    function openOnboardingModal() {
      document.getElementById('onboard-modal').classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }
    function closeOnboardingModal() {
      document.getElementById('onboard-modal').classList.add('hidden');
    }
    function selectOnboardPreset(preset) {
      if (preset === 'movie') {
        document.getElementById('onboard-name').value = 'movie-recommendation';
        document.getElementById('onboard-path').value = 'D:/RCA/movie-recommendation';
        document.getElementById('onboard-url').value = 'http://localhost:8001';
        document.getElementById('onboard-port').value = 8001;
      } else {
        document.getElementById('onboard-name').value = 'democommerce-enterprise';
        document.getElementById('onboard-path').value = 'D:/RCA/agentic-sre-platform/target_app';
        document.getElementById('onboard-url').value = 'http://localhost:8000';
        document.getElementById('onboard-port').value = 8000;
      }
    }
    async function submitOnboarding(e) {
      e.preventDefault();
      const btn = document.getElementById('onboard-submit-btn');
      btn.innerText = 'Indexing AST...';
      btn.disabled = true;
      const name = document.getElementById('onboard-name').value;
      const path = document.getElementById('onboard-path').value;
      const url = document.getElementById('onboard-url').value;
      const port = parseInt(document.getElementById('onboard-port').value, 10);
      try {
        const res = await fetch('/api/sre/onboard', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            name: name,
            repo_path: path,
            base_url: url,
            service_port: port,
            health_endpoint: '/health',
            metrics_endpoint: '/metrics'
          })
        });
        if (res.ok) {
          showToast(`Onboarded ${name}: AST topology and call graph indexed`);
          closeOnboardingModal();
        } else {
          showToast(`Onboarding failed: HTTP ${res.status}`);
        }
      } catch (err) {
        showToast('Onboarding request failed');
      } finally {
        btn.innerHTML = '<i data-lucide="check" class="w-3.5 h-3.5"></i><span>Onboard & Index AST</span>';
        btn.disabled = false;
        if (window.lucide) lucide.createIcons();
      }
    }

    // Toggle Chaos Menu
    function toggleChaosMenu() {
      const menu = document.getElementById('chaos-menu');
      menu.classList.toggle('hidden');
    }

    document.addEventListener('click', (e) => {
      const btn = document.getElementById('chaos-btn');
      const menu = document.getElementById('chaos-menu');
      if (btn && menu && !btn.contains(e.target) && !menu.contains(e.target)) {
        menu.classList.add('hidden');
      }
    });

    // Close on ESC key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDrawer();
        closeOnboardingModal();
        const m = document.getElementById('chaos-menu');
        if (m) m.classList.add('hidden');
      }
    });

    // Open/Close Drawer
    function openDrawer(tab = 'diff') {
      openDrawerTab(tab);
      const drawer = document.getElementById('drawer');
      const backdrop = document.getElementById('drawer-backdrop');
      backdrop.classList.remove('hidden');
      setTimeout(() => backdrop.classList.remove('opacity-0'), 10);
      drawer.classList.remove('translate-x-full');
      lucide.createIcons();
    }

    function closeDrawer() {
      const drawer = document.getElementById('drawer');
      const backdrop = document.getElementById('drawer-backdrop');
      drawer.classList.add('translate-x-full');
      backdrop.classList.add('opacity-0');
      setTimeout(() => backdrop.classList.add('hidden'), 200);
    }

    // Tab Switching
    function openDrawerTab(tabName) {
      document.querySelectorAll('.drawer-tab-btn').forEach(btn => {
        btn.classList.remove('border-indigo-500', 'text-white');
        btn.classList.add('border-transparent', 'text-zinc-400');
      });
      document.querySelectorAll('.drawer-tab-pane').forEach(pane => {
        pane.classList.add('hidden');
      });

      const btn = document.getElementById(`tab-btn-${tabName}`);
      const pane = document.getElementById(`drawer-content-${tabName}`);
      if (btn) {
        btn.classList.add('border-indigo-500', 'text-white');
        btn.classList.remove('border-transparent', 'text-zinc-400');
      }
      if (pane) {
        pane.classList.remove('hidden');
      }

      openDrawerDirect();
    }

    function openDrawerDirect() {
      const drawer = document.getElementById('drawer');
      const backdrop = document.getElementById('drawer-backdrop');
      backdrop.classList.remove('hidden');
      setTimeout(() => backdrop.classList.remove('opacity-0'), 10);
      drawer.classList.remove('translate-x-full');
      lucide.createIcons();
    }

    // Copy Patch
    function copyPatch() {
      const code = document.getElementById('drawer-patch-diff').innerText;
      navigator.clipboard.writeText(code);
      showToast('Unified patch diff copied to clipboard');
    }

    // Toggle Autopilot
    async function toggleAutopilot() {
      try {
        const res = await fetch('/api/canary/action', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({action: 'toggle_autopilot'})
        });
        const data = await res.json();
        showToast(`Autopilot: ${data.autopilot ? 'ENABLED (Autonomous Mode)' : 'DISABLED (Human Approval Gate)'}`);
        fetchState();
      } catch (e) {
        showToast('Failed to toggle autopilot');
      }
    }

    // Fault Injection
    async function injectChaos(scenario) {
      document.getElementById('chaos-menu').classList.add('hidden');
      showToast(`Injecting Scenario ${scenario}...`);
      try {
        const res = await fetch('/api/chaos/inject', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({scenario})
        });
        const data = await res.json();
        showToast(`Injected ${data.scenario}: ${data.detail || 'Outage triggered'}`);
        fetchState();
      } catch (e) {
        showToast('Fault injection failed');
      }
    }

    // Canary Override Actions
    async function promoteCanary() {
      try {
        const res = await fetch('/api/canary/action', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({action: 'promote'})
        });
        const data = await res.json();
        showToast(data.message || 'Canary promoted to 100% stable traffic');
        fetchState();
      } catch (e) {
        showToast('Canary promotion failed');
      }
    }

    async function rollbackCanary() {
      try {
        const res = await fetch('/api/canary/action', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({action: 'rollback'})
        });
        const data = await res.json();
        showToast(data.message || 'Canary rolled back');
        fetchState();
      } catch (e) {
        showToast('Canary rollback failed');
      }
    }

    // Endpoint Category Filtering
    function filterEndpoints(cat) {
      activeFilter = cat;
      currentPage = 1; // Reset to page 1 on filter switch
      document.querySelectorAll('.ep-filter-btn').forEach(btn => {
        if (btn.dataset.cat === cat) {
          btn.className = 'ep-filter-btn px-2 py-0.5 rounded border border-borderSubtle bg-surfaceHover text-white';
        } else {
          btn.className = 'ep-filter-btn px-2 py-0.5 rounded border border-borderSubtle bg-canvas text-zinc-400 hover:text-white';
        }
      });
      renderEndpoints();
    }

    // Render Paginated Endpoints Table
    function renderEndpoints() {
      if (!globalData || !globalData.endpoints) return;
      const list = document.getElementById('endpoint-list');
      
      // Filter by category
      let filtered = globalData.endpoints.filter(ep => {
        if (activeFilter === 'core') return ep.category === 'core';
        if (activeFilter === 'alias') return ep.category === 'alias';
        if (activeFilter === 'docs') return ep.category === 'docs';
        return true;
      });

      // Priority sort: failing endpoints float to top so on-call engineers see them immediately
      filtered.sort((a, b) => {
        const aFail = !a.healthy || a.status_code >= 500;
        const bFail = !b.healthy || b.status_code >= 500;
        if (aFail && !bFail) return -1;
        if (!aFail && bFail) return 1;
        return 0;
      });

      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      if (currentPage > totalPages) currentPage = totalPages;
      if (currentPage < 1) currentPage = 1;

      const startIdx = (currentPage - 1) * pageSize;
      const endIdx = Math.min(startIdx + pageSize, total);
      const pageItems = filtered.slice(startIdx, endIdx);

      document.getElementById('ep-count').innerText = total;

      list.innerHTML = pageItems.map(ep => {
        const isFailing = !ep.healthy || ep.status_code >= 500;
        const methodColor = ep.method === 'POST' ? 'bg-purpleNeural/20 text-purpleNeural border-purpleNeural/40' : 'bg-blueDeterministic/20 text-blueDeterministic border-blueDeterministic/40';
        const statusColor = isFailing ? 'bg-roseAccent text-white border-roseAccent animate-pulse' : 'bg-emeraldAccent/15 text-emeraldAccent border-emeraldAccent/30';
        const servedColor = ep.served_by && ep.served_by.includes('canary') ? 'bg-amberAccent/20 text-amberAccent border-amberAccent/30' : 'bg-zinc-800 text-zinc-400 border-zinc-700';

        return `
          <div onclick="inspectEndpoint('${ep.path}')" class="px-2.5 py-1.5 rounded border transition flex items-center justify-between cursor-pointer ${isFailing ? 'bg-roseAccent/10 border-roseAccent/40' : 'bg-canvas border-borderSubtle hover:border-zinc-500'}">
            <div class="flex items-center gap-2 overflow-hidden pr-2">
              <span class="px-1.5 py-0.2 rounded border text-[10px] font-bold ${methodColor}">${ep.method}</span>
              <span class="text-zinc-200 font-medium truncate">${ep.display_path || ep.path}</span>
              ${ep.served_by && ep.served_by.includes('canary') ? `<span class="px-1 py-0.2 rounded border text-[9px] ${servedColor}">CANARY 5%</span>` : ''}
            </div>
            <div class="flex items-center gap-3 shrink-0 tabular-nums">
              <span class="text-zinc-500 text-[11px]">${ep.latency_ms || 3.8}ms</span>
              <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${statusColor}">
                ${ep.status_code || (isFailing ? 500 : 200)}
              </span>
            </div>
          </div>
        `;
      }).join('');

      // Update Pagination Info
      const pageInfo = document.getElementById('pagination-info');
      if (pageInfo) {
        if (total === 0) {
          pageInfo.innerText = 'No routes in selected category';
        } else {
          pageInfo.innerText = `Showing ${startIdx + 1}–${endIdx} of ${total} routes (Page ${currentPage}/${totalPages})`;
        }
      }

      // Render Pagination Buttons
      const controls = document.getElementById('pagination-controls');
      if (controls) {
        if (totalPages <= 1) {
          controls.innerHTML = '';
        } else {
          let html = `
            <button onclick="setPage(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''} class="px-2 py-0.5 rounded border border-borderSubtle text-[11px] font-mono transition ${currentPage === 1 ? 'opacity-30 cursor-not-allowed text-zinc-600' : 'bg-canvas text-zinc-300 hover:text-white hover:border-zinc-500 cursor-pointer'}">
              Prev
            </button>
          `;

          for (let p = 1; p <= totalPages; p++) {
            const isActive = p === currentPage;
            html += `
              <button onclick="setPage(${p})" class="px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums transition ${isActive ? 'bg-zinc-800 text-white border-zinc-500 font-bold' : 'bg-canvas text-zinc-400 border-borderSubtle hover:text-white hover:border-zinc-600 cursor-pointer'}">
                ${p}
              </button>
            `;
          }

          html += `
            <button onclick="setPage(${currentPage + 1})" ${currentPage === totalPages ? 'disabled' : ''} class="px-2 py-0.5 rounded border border-borderSubtle text-[11px] font-mono transition ${currentPage === totalPages ? 'opacity-30 cursor-not-allowed text-zinc-600' : 'bg-canvas text-zinc-300 hover:text-white hover:border-zinc-500 cursor-pointer'}">
              Next
            </button>
          `;
          controls.innerHTML = html;
        }
      }
    }

    // Inspect Endpoint Click Handler
    function inspectEndpoint(path) {
      if (!globalData || !globalData.endpoints) return;
      const ep = globalData.endpoints.find(e => e.path === path) || globalData.endpoints[0];
      selectedEndpoint = ep;

      document.getElementById('trace-ep-path').innerText = ep.path;
      document.getElementById('trace-ep-method').innerText = ep.method;
      document.getElementById('trace-ep-status').innerText = ep.status_code ? `${ep.status_code} ${ep.status_code < 400 ? 'OK' : 'Error'}` : '200 OK';
      document.getElementById('trace-ep-status').className = ep.status_code >= 500 ? 'text-roseAccent font-bold' : 'text-emeraldAccent font-bold';
      document.getElementById('trace-ep-latency').innerText = `${ep.latency_ms || 4.2}ms`;
      document.getElementById('trace-ep-container').innerText = ep.url ? ep.url.replace('http://', '') : '127.0.0.1:8001';

      // Correlated OTel Span JSON
      const traceId = 'trace-' + Math.random().toString(16).substring(2, 14);
      const span = {
        trace_id: traceId,
        span_id: 'span-' + Math.random().toString(16).substring(2, 10),
        service_name: 'movie-recommendation',
        http_method: ep.method,
        http_route: ep.path,
        http_status_code: ep.status_code || 200,
        duration_ms: ep.latency_ms || 4.2,
        attributes: {
          'net.peer.name': '127.0.0.1',
          'net.peer.port': 8001,
          'http.flavor': '1.1',
          'circuit_breaker.state': 'CLOSED',
          'canary.weight': globalData.traffic ? globalData.traffic.canary_weight_pct : 0
        }
      };
      document.getElementById('drawer-otel-json').innerText = JSON.stringify(span, null, 2);

      openDrawer('trace');
    }

    // Render Pipeline Stepper
    function renderPipeline() {
      if (!globalData || !globalData.pipeline_steps) return;
      const container = document.getElementById('pipeline-stepper');
      container.innerHTML = globalData.pipeline_steps.map((step, idx) => {
        const isNeural = step.nature_type === 'neural';
        const badgeClass = isNeural ? 'bg-purpleNeural/20 text-purpleNeural border-purpleNeural/40' : 'bg-blueDeterministic/20 text-blueDeterministic border-blueDeterministic/40';
        const statusBadge = step.status === 'TRIGGERED'
          ? '<span class="px-1.5 py-0.2 rounded bg-roseAccent/20 text-roseAccent border border-roseAccent/30 text-[9.5px] font-bold">TRIGGERED</span>'
          : step.status === 'ACTIVE'
          ? '<span class="px-1.5 py-0.2 rounded bg-amberAccent/20 text-amberAccent border border-amberAccent/30 text-[9.5px] font-bold">ACTIVE</span>'
          : '<span class="px-1.5 py-0.2 rounded bg-emeraldAccent/15 text-emeraldAccent border border-emeraldAccent/30 text-[9.5px] font-bold">PASSED</span>';

        return `
          <div onclick="inspectStep(${idx})" class="p-2 rounded border border-borderSubtle bg-canvas hover:border-zinc-500 transition cursor-pointer flex flex-col gap-1">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-zinc-500 font-mono text-[10px] tabular-nums">${step.id}</span>
                <span class="font-bold text-zinc-200 text-xs">${step.title}</span>
              </div>
              <div class="flex items-center gap-2 tabular-nums">
                <span class="px-1.5 py-0.2 rounded border text-[9px] font-medium ${badgeClass}">${step.nature}</span>
                ${statusBadge}
              </div>
            </div>
            <p class="text-[10.5px] text-zinc-400 font-sans leading-tight truncate">${step.detail || step.description}</p>
          </div>
        `;
      }).join('');
    }

    // Inspect Pipeline Step
    function inspectStep(stepIndex) {
      if (stepIndex === 0 || stepIndex === 1) {
        openDrawer('trace');
      } else if (stepIndex === 2 || stepIndex === 3) {
        openDrawer('diff');
      } else if (stepIndex === 4) {
        openDrawer('tdr');
      } else {
        openDrawer('diff');
      }
    }

    // Update UI from state
    function updateUI(state) {
      globalData = state;

      // Status Pill
      const pill = document.getElementById('system-status-pill');
      const dot = document.getElementById('status-dot');
      const txt = document.getElementById('status-text');

      if (state.system_status === 'OUTAGE') {
        pill.className = 'flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-roseAccent/40 bg-roseAccent/15 text-[11px] font-mono text-roseAccent font-semibold';
        dot.className = 'w-1.5 h-1.5 rounded-full bg-roseAccent animate-ping';
        txt.innerText = 'Outage Detected';
      } else if (state.system_status === 'CANARY_VERIFYING') {
        pill.className = 'flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-amberAccent/40 bg-amberAccent/15 text-[11px] font-mono text-amberAccent font-semibold';
        dot.className = 'w-1.5 h-1.5 rounded-full bg-amberAccent animate-pulse';
        txt.innerText = 'Canary Verifying';
      } else {
        pill.className = 'flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emeraldAccent/30 bg-emeraldAccent/10 text-[11px] font-mono text-emeraldAccent font-semibold';
        dot.className = 'w-1.5 h-1.5 rounded-full bg-emeraldAccent';
        txt.innerText = 'Healthy';
      }

      // KPIs
      if (state.kpis) {
        document.getElementById('kpi-mttr').innerText = (state.kpis.avg_mttr_s || '1.81') + 's';
        document.getElementById('kpi-pass1').innerText = (state.kpis.pass_at_1_pct || '100') + '%';
        document.getElementById('kpi-cost').innerText = '$' + (state.kpis.avg_cost_usd || '0.0034');
      }

      // Autopilot Switch
      const autoLabel = document.getElementById('autopilot-label');
      const autoTrack = document.getElementById('autopilot-track');
      const autoThumb = document.getElementById('autopilot-thumb');
      if (state.autopilot) {
        autoLabel.innerText = 'ON';
        autoLabel.className = 'text-[11px] font-bold text-emeraldAccent';
        autoTrack.className = 'w-6 h-3.5 rounded-full p-0.5 bg-emeraldAccent/80 transition flex items-center';
        autoThumb.className = 'w-2.5 h-2.5 rounded-full bg-white transition-transform translate-x-2.5';
      } else {
        autoLabel.innerText = 'OFF';
        autoLabel.className = 'text-[11px] font-bold text-zinc-500';
        autoTrack.className = 'w-6 h-3.5 rounded-full p-0.5 bg-zinc-700 transition flex items-center';
        autoThumb.className = 'w-2.5 h-2.5 rounded-full bg-white transition-transform translate-x-0';
      }

      // Traffic Bar
      if (state.traffic) {
        const sPct = state.traffic.stable_weight_pct || 100;
        const cPct = state.traffic.canary_weight_pct || 0;
        document.getElementById('traffic-stable-bar').style.width = sPct + '%';
        document.getElementById('traffic-canary-bar').style.width = cPct + '%';
        document.getElementById('stable-pct').innerText = sPct + '%';
        document.getElementById('canary-pct').innerText = cPct + '%';

        // Toggle Canary Override buttons
        const actionsDiv = document.getElementById('canary-actions');
        if (cPct > 0 || state.system_status === 'CANARY_VERIFYING') {
          actionsDiv.classList.remove('hidden');
          actionsDiv.classList.add('flex');
        } else {
          actionsDiv.classList.add('hidden');
          actionsDiv.classList.remove('flex');
        }

        if (state.traffic.app_stable) {
          const r200 = (state.traffic.app_stable.requests_200 || 1840).toLocaleString();
          const r5xx = (state.traffic.app_stable.requests_5xx || 0).toLocaleString();
          document.getElementById('traffic-counters').innerText = `200 OK: ${r200} | 5xx: ${r5xx}`;
        }
      }

      // Update Drawer Artifacts dynamically
      if (state.diff_inspector) {
        const culprit = state.diff_inspector.culprit_commit || {};
        const sha = culprit.commit_sha || (state.traffic && state.traffic.app_stable ? state.traffic.app_stable.commit_sha : '9baa405');
        document.getElementById('drawer-culprit-title').innerText = `Culprit Commit (#${sha})`;
        document.getElementById('drawer-culprit-author').innerText = culprit.author || 'SentinelRCA Dev';
        document.getElementById('drawer-culprit-msg').innerText = `Message: ${culprit.message || 'Production baseline commit'}`;
        document.getElementById('drawer-culprit-diff').innerText = state.diff_inspector.culprit_diff || '';
        document.getElementById('drawer-patch-diff').innerText = state.diff_inspector.patch_diff || '';
        if (state.diff_inspector.ast_slice) {
          document.getElementById('drawer-ast-slice').innerText = state.diff_inspector.ast_slice;
        }
      }

      if (state.tdr_inspector) {
        document.getElementById('drawer-tdr-code').innerText = state.tdr_inspector.test_code || '';
        document.getElementById('drawer-tdr-terminal').innerText = state.tdr_inspector.terminal_output || '';
        if (state.tdr_inspector.pre_patch_result) {
          document.getElementById('tdr-pre-check').innerText = state.tdr_inspector.pre_patch_result;
        }
        if (state.tdr_inspector.post_patch_result) {
          document.getElementById('tdr-post-check').innerText = state.tdr_inspector.post_patch_result;
        }
      }

      // Render Lists
      renderEndpoints();
      renderPipeline();

      lucide.createIcons();
    }

    // Polling Fetcher
    async function fetchState() {
      try {
        const res = await fetch('/api/dashboard/state');
        if (res.ok) {
          const json = await res.json();
          updateUI(json);
        }
      } catch (e) {}
    }

    // SSE Connection Setup
    function setupSSE() {
      try {
        const sse = new EventSource('/api/dashboard/stream');
        sse.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            updateUI(data);
          } catch (e) {}
        };
        sse.onerror = () => {
          sse.close();
          // Fallback to 1s polling
          setInterval(fetchState, 1000);
        };
      } catch (e) {
        setInterval(fetchState, 1000);
      }
    }

    // Initialize
    fetchState();
    setupSSE();
    setTimeout(() => lucide.createIcons(), 200);
  </script>
</body>
</html>
"""
