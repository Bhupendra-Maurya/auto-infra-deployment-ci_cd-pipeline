import { useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { SimulationState } from '../types/pipeline';
import { formatBytes, formatRelativeTime } from '../utils/validators';

interface S3ConsoleViewProps {
  state: SimulationState;
}

export function S3ConsoleView({ state }: S3ConsoleViewProps) {
  const [activeTab, setActiveTab] = useState<'preview' | 'objects' | 'policy'>('preview');
  const [selectedObjectKey, setSelectedObjectKey] = useState('index.html');
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

  const indexObj = state.s3Objects.find((o) => o.key === 'index.html');
  const cssObj = state.s3Objects.find((o) => o.key === 'styles.css');

  const activeHtmlVersion = selectedVersionId
    ? indexObj?.versions.find((v) => v.versionId === selectedVersionId)
    : indexObj?.versions.find((v) => v.isLatest);

  const renderedHtml = (activeHtmlVersion?.content ?? state.deployedSiteHtml).replace(
    '<link rel="stylesheet" href="styles.css" />',
    `<style>${cssObj?.versions.find((v) => v.isLatest)?.content ?? state.deployedSiteCss}</style>`
  );

  const websiteUrl =
    state.stackOutputs.find((o) => o.key === 'WebsiteURL')?.value ??
    `http://${state.bucketName}.s3-website-${state.region}.amazonaws.com`;

  const selectedObj = state.s3Objects.find((o) => o.key === selectedObjectKey) ?? state.s3Objects[0];

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Amazon S3 Static Website Bucket
          </h1>
          <p className="font-mono text-xs text-slate-600 break-all">
            s3://{state.bucketName}/ · Versioning enabled · Static hosting active
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 shrink-0">
          {(
            [
              { id: 'preview', label: 'Live Website Preview' },
              { id: 'objects', label: `Objects & Versions (${state.s3Objects.length})` },
              { id: 'policy', label: 'Bucket Policy' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'preview' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs font-medium text-slate-500">Endpoint:</span>
              <code className="truncate font-mono text-xs text-slate-900">{websiteUrl}</code>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <span>Version</span>
                <select
                  aria-label="Preview S3 object version"
                  value={activeHtmlVersion?.versionId ?? ''}
                  onChange={(e) => setSelectedVersionId(e.target.value || null)}
                  className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 focus:border-blue-500 focus:outline-none"
                >
                  {indexObj?.versions.map((ver) => (
                    <option key={ver.versionId} value={ver.versionId}>
                      {ver.versionId} {ver.isLatest ? '(latest)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  aria-label="Desktop preview"
                  onClick={() => setViewportMode('desktop')}
                  className={`rounded p-1.5 cursor-pointer ${
                    viewportMode === 'desktop'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Mobile preview"
                  onClick={() => setViewportMode('mobile')}
                  className={`rounded p-1.5 cursor-pointer ${
                    viewportMode === 'mobile'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-center rounded-lg border border-slate-200 bg-slate-100/70 p-4 sm:p-6">
            <div
              className={`overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm transition-all ${
                viewportMode === 'mobile' ? 'w-[375px] max-w-full' : 'w-full'
              }`}
            >
              <iframe
                title="Live S3 Static Website Preview"
                sandbox="allow-same-origin"
                srcDoc={renderedHtml}
                className="h-[460px] w-full bg-white"
              />
            </div>
          </div>

          {activeHtmlVersion && (
            <p className="text-xs text-slate-500 tabular-nums">
              Serving <code className="font-mono text-slate-700">index.html</code> · Version{' '}
              <code className="font-mono text-slate-700">{activeHtmlVersion.versionId}</code> · Commit{' '}
              <code className="font-mono text-slate-700">{activeHtmlVersion.commitSha}</code> ·{' '}
              {formatBytes(activeHtmlVersion.sizeBytes)} · Modified{' '}
              {formatRelativeTime(activeHtmlVersion.lastModified)}
            </p>
          )}
        </div>
      )}

      {activeTab === 'objects' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-6 self-start">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
              Objects in s3://{state.bucketName}/
            </div>
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2.5">Key</th>
                  <th className="px-4 py-2.5">Size</th>
                  <th className="px-4 py-2.5 text-right">Versions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.s3Objects.map((obj) => (
                  <tr
                    key={obj.key}
                    onClick={() => setSelectedObjectKey(obj.key)}
                    className={`cursor-pointer ${
                      selectedObj?.key === obj.key
                        ? 'bg-blue-50/70'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {obj.key}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {formatBytes(obj.sizeBytes)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {obj.versions.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-6">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
              Version History: <span className="font-mono">{selectedObj?.key}</span>
            </div>
            <div className="divide-y divide-slate-100">
              {selectedObj?.versions.map((ver) => (
                <div key={ver.versionId} className="space-y-1 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {ver.versionId}
                    </span>
                    <span className="text-xs text-slate-500">
                      {ver.isLatest ? 'Latest version' : 'Previous version'}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                    Commit {ver.commitSha} · {formatBytes(ver.sizeBytes)} · ETag {ver.etag}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {formatRelativeTime(ver.lastModified)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'policy' && (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
            Active Bucket Policy (PublicReadGetObject)
          </div>
          <pre className="overflow-auto bg-white p-4 font-mono text-xs leading-6 text-slate-800">
            {state.deployedBucketPolicy}
          </pre>
        </div>
      )}
    </div>
  );
}
