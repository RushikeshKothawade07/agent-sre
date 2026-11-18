import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export default function LiveTrafficTerminal({ logs }) {
  const scrollRef = useRef(null);
  const [expandedIdx, setExpandedIdx] = useState(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  const errorCount = logs.filter((l) => Number(l.status_code) >= 500).length;

  return (
    <div className="glass-panel flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <div className="text-xs font-semibold text-white">Live Telemetry Stream</div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300">{logs.length} reqs</span>
          {errorCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/30">
              {errorCount} failed
            </span>
          )}
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto divide-y divide-white/[0.06] font-mono text-[11.5px]">
        {logs.length === 0 ? (
          <div className="h-full flex items-center justify-center text-zinc-500 text-xs font-sans p-8">
            Waiting for traffic or container logs...
          </div>
        ) : (
          logs.map((entry, idx) => {
            const isErr = Number(entry.status_code) >= 500;
            const hasTb = Boolean(entry.traceback);
            const isOpen = expandedIdx === idx || (isErr && idx === logs.length - 1 && expandedIdx === null);
            const timeLabel = entry.timestamp
              ? new Date(entry.timestamp).toLocaleTimeString([], { hour12: false })
              : '--:--:--';

            return (
              <div key={`${entry.trace_id || idx}-${idx}`} className={isErr ? 'bg-rose-500/[0.06]' : ''}>
                <div
                  onClick={() => hasTb && setExpandedIdx(isOpen ? -1 : idx)}
                  className={`px-4 py-2 flex items-start justify-between gap-2 ${
                    hasTb ? 'cursor-pointer hover:bg-white/[0.03]' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-zinc-500">{timeLabel}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          isErr
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {entry.status_code}
                      </span>
                      <span className="text-zinc-200">
                        {entry.method || 'POST'} {entry.path || '/checkout'}
                      </span>
                      <span className="text-zinc-500">{entry.duration_ms}ms</span>
                    </div>
                    {isErr && (
                      <div className="text-rose-300/90 text-[11px] truncate">
                        {entry.error_type}: {entry.error_message}
                      </div>
                    )}
                  </div>
                  {hasTb && (
                    <span className="text-zinc-500 shrink-0 mt-0.5">
                      {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </span>
                  )}
                </div>

                {hasTb && isOpen && (
                  <pre className="mx-4 mb-3 p-3 rounded-xl bg-black/50 border border-white/10 text-rose-200/90 text-[10.5px] leading-relaxed overflow-x-auto whitespace-pre-wrap">
                    {entry.traceback}
                  </pre>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
