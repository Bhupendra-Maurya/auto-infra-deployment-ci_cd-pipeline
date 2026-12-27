import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Search } from 'lucide-react';
import { LogLevel, SimulationState } from '../types/pipeline';
import { formatRelativeTime } from '../utils/validators';
import { StatusText } from './StatusText';

interface CloudWatchViewProps {
  state: SimulationState;
}

export function CloudWatchView({ state }: CloudWatchViewProps) {
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'ALL' | LogLevel>('ALL');
  const [runFilter, setRunFilter] = useState<string>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const runNumbers = useMemo(() => {
    const nums = Array.from(new Set(state.logs.map((l) => l.runNumber)));
    return nums.sort((a, b) => b - a);
  }, [state.logs]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.logs.filter((entry) => {
      if (levelFilter !== 'ALL' && entry.level !== levelFilter) return false;
      if (runFilter !== 'ALL' && String(entry.runNumber) !== runFilter) return false;
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.source.toLowerCase().includes(q) ||
        entry.logStream.toLowerCase().includes(q) ||
        JSON.stringify(entry.payload).toLowerCase().includes(q)
      );
    });
  }, [state.logs, query, levelFilter, runFilter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cloudwatch-logs-${state.stackName}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            CloudWatch Logs
          </h1>
          <p className="font-mono text-xs text-slate-600">
            Log group: {state.logGroupName} · Retention: 14 days · {state.logs.length} stored events
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Export JSON
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            aria-label="Filter CloudWatch log events"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search messages, sources, streams, or payloads…"
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by pipeline run"
            value={runFilter}
            onChange={(e) => setRunFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">All runs</option>
            {runNumbers.map((num) => (
              <option key={num} value={String(num)}>
                Stream deploy-{num}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1">
            {(['ALL', 'INFO', 'WARN', 'ERROR'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  levelFilter === lvl
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lvl === 'ALL' ? 'All' : lvl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Log Events Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900">No log events match your filters</p>
            <p className="text-xs text-slate-500">
              Clear the search query or switch level filter to view retained audit logs.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredLogs.map((entry) => {
              const isOpen = !!expandedIds[entry.id];
              return (
                <div key={entry.id} className="bg-white">
                  <button
                    type="button"
                    onClick={() => toggleExpand(entry.id)}
                    className="grid w-full grid-cols-1 gap-2 px-4 py-3 text-left transition-colors hover:bg-slate-50 md:grid-cols-12 md:items-start md:gap-4 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 md:col-span-3">
                      {isOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      )}
                      <span className="font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                        {formatRelativeTime(entry.timestamp)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 md:col-span-2">
                      <StatusText status={entry.level} compact />
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 md:col-span-2 whitespace-nowrap">
                      {entry.source} · {entry.logStream}
                    </div>
                    <div className="text-xs leading-relaxed text-slate-800 md:col-span-5">
                      {entry.message}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-100 bg-slate-50 px-10 py-3">
                      <pre className="overflow-x-auto font-mono text-[11px] leading-5 text-slate-700">
                        {JSON.stringify(entry.payload, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
