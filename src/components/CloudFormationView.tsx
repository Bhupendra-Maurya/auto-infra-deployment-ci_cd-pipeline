import { useState } from 'react';
import { Check, Copy, ExternalLink, RotateCcw } from 'lucide-react';
import { NavView, SimulationState } from '../types/pipeline';
import { formatRelativeTime } from '../utils/validators';
import { StatusText } from './StatusText';

interface CloudFormationViewProps {
  state: SimulationState;
  onNavigate: (view: NavView) => void;
}

type CfnTab = 'events' | 'resources' | 'outputs' | 'changeset' | 'template';

export function CloudFormationView({ state, onNavigate }: CloudFormationViewProps) {
  const [activeTab, setActiveTab] = useState<CfnTab>('events');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const rootCauseEvent = state.stackEvents.find((e) => e.isRootCause);

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            CloudFormation Stack: <span className="font-mono">{state.stackName}</span>
          </h1>
          <p className="text-sm text-slate-600">
            Declarative infrastructure with automatic rollback on resource failure.
          </p>
        </div>
        <StatusText status={state.stackStatus} />
      </div>

      {/* Rollback Notice (only when stack last rolled back) */}
      {state.stackStatus === 'UPDATE_ROLLBACK_COMPLETE' && rootCauseEvent && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
          <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="space-y-1">
            <p className="font-semibold">
              Stack rolled back automatically — website remains online on last known good state
            </p>
            <p className="text-xs leading-relaxed text-amber-900">
              First root-cause failure (Run #{rootCauseEvent.runNumber}):{' '}
              <span className="font-mono font-medium">
                {rootCauseEvent.logicalResourceId} ({rootCauseEvent.status})
              </span>{' '}
              — {rootCauseEvent.reason}
            </p>
          </div>
        </div>
      )}

      {/* Stack Summary Row */}
      <div className="grid grid-cols-1 gap-6 rounded-lg border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Stack Name</p>
          <p className="font-mono text-xs font-semibold text-slate-900">{state.stackName}</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Region</p>
          <p className="font-mono text-xs font-semibold text-slate-900">{state.region}</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Managed Resources</p>
          <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
            {state.stackResources.length} active
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">On Failure Behavior</p>
          <p className="font-mono text-xs font-semibold text-slate-900">ROLLBACK (automatic)</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {(
          [
            { id: 'events', label: `Events (${state.stackEvents.length})` },
            { id: 'resources', label: `Resources (${state.stackResources.length})` },
            { id: 'outputs', label: `Outputs (${state.stackOutputs.length})` },
            { id: 'changeset', label: 'Latest Change Set' },
            { id: 'template', label: 'Deployed Template' },
          ] as Array<{ id: CfnTab; label: string }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 px-4 py-2.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'border-blue-700 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'events' && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Logical ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Status Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.stackEvents.map((evt) => (
                <tr
                  key={evt.id}
                  className={
                    evt.isRootCause
                      ? 'bg-red-50/60 hover:bg-red-50'
                      : 'hover:bg-slate-50/70'
                  }
                >
                  <td className="px-4 py-3 align-top font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                    {formatRelativeTime(evt.timestamp)}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="font-mono text-xs font-semibold text-slate-900">
                      {evt.logicalResourceId}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">{evt.resourceType}</p>
                  </td>
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <StatusText status={evt.status} compact />
                    {evt.isRootCause && (
                      <p className="mt-1 text-[11px] font-semibold text-red-700">
                        Root cause event
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top text-xs leading-relaxed text-slate-700">
                    {evt.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'resources' && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Logical ID</th>
                <th className="px-4 py-3">Physical ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.stackResources.map((res) => {
                const target: NavView = res.type.includes('S3') ? 's3' : 'cloudwatch';
                return (
                  <tr key={res.logicalId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {res.logicalId}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 break-all">
                      {res.physicalId}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {res.type}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusText status={res.status} compact />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onNavigate(target)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        Inspect
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'outputs' && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3 text-right">Copy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.stackOutputs.map((out) => (
                <tr key={out.key} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                    {out.key}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-blue-700 break-all">
                    {out.value}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{out.description}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleCopy(out.key, out.value)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                    >
                      {copiedKey === out.key ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'changeset' && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Logical ID</th>
                <th className="px-4 py-3">Resource Type</th>
                <th className="px-4 py-3">Replacement</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.latestChangeSet.map((entry) => (
                <tr key={entry.logicalId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <StatusText status={entry.action} compact />
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {entry.logicalId}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {entry.resourceType}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {entry.replacement}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{entry.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'template' && (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
            <span className="font-mono font-semibold text-slate-800">
              Currently deployed template (live stack state)
            </span>
            <button
              type="button"
              onClick={() => onNavigate('github')}
              className="font-medium text-blue-700 hover:underline cursor-pointer"
            >
              Edit in repository
            </button>
          </div>
          <pre className="max-h-[540px] overflow-auto bg-white p-4 font-mono text-xs leading-6 text-slate-800">
            {state.deployedTemplate}
          </pre>
        </div>
      )}
    </div>
  );
}
