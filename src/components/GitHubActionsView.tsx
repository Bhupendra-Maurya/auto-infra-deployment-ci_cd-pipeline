import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  INITIAL_CFN_TEMPLATE,
  INITIAL_INDEX_HTML,
  INITIAL_WORKFLOW_YML,
} from '../data/initialState';
import {
  NavView,
  RepoFilePath,
  ScenarioId,
  SimulationState,
} from '../types/pipeline';
import {
  formatRelativeTime,
  validateCloudFormationTemplate,
} from '../utils/validators';
import { StatusText } from './StatusText';

interface GitHubActionsViewProps {
  state: SimulationState;
  isPipelineRunning: boolean;
  activeTab: 'code' | 'actions';
  onChangeTab: (tab: 'code' | 'actions') => void;
  onUpdateFile: (path: RepoFilePath, content: string) => void;
  onChangeBranch: (branch: string) => void;
  onCommitAndPush: (message: string, scenarioTag?: ScenarioId) => void;
  onNavigate: (view: NavView) => void;
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
}

const FILE_META: Array<{ path: RepoFilePath; label: string; kind: string }> = [
  { path: 'site/index.html', label: 'site/index.html', kind: 'Static Site' },
  { path: 'site/styles.css', label: 'site/styles.css', kind: 'Stylesheet' },
  { path: 'infrastructure/static-site.yaml', label: 'infrastructure/static-site.yaml', kind: 'CloudFormation' },
  { path: '.github/workflows/deploy.yml', label: '.github/workflows/deploy.yml', kind: 'Actions Workflow' },
  { path: 'terraform/main.tf', label: 'terraform/main.tf', kind: 'Terraform Alt' },
];

export function GitHubActionsView({
  state,
  isPipelineRunning,
  activeTab,
  onChangeTab,
  onUpdateFile,
  onChangeBranch,
  onCommitAndPush,
  onNavigate,
  selectedRunId,
  onSelectRun,
}: GitHubActionsViewProps) {
  const [selectedFile, setSelectedFile] = useState<RepoFilePath>('site/index.html');
  const [commitMessage, setCommitMessage] = useState('chore: update static site release copy');
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [localValidationMsg, setLocalValidationMsg] = useState<{
    valid: boolean;
    text: string;
  } | null>(null);

  const activeRun =
    state.runs.find((r) => r.id === selectedRunId) ?? state.runs[0];

  const fileContent = state.files[selectedFile] ?? '';
  const lineCount = fileContent.split('\n').length;

  const toggleStep = (stepId: string) => {
    setExpandedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const handleRunPrecheck = () => {
    const res = validateCloudFormationTemplate(state.files['infrastructure/static-site.yaml']);
    if (res.valid) {
      setLocalValidationMsg({
        valid: true,
        text: res.hasBucketPolicyConflict
          ? 'Syntax valid — note: a bucket policy conflict exists that will fail mid-deploy and trigger rollback.'
          : 'aws cloudformation validate-template passed with 0 syntax errors.',
      });
    } else {
      const first = res.errors[0];
      setLocalValidationMsg({
        valid: false,
        text: `Line ${first.line}: ${first.message}`,
      });
    }
  };

  const applySnippet = (type: 'bump-site' | 'yaml-typo' | 'policy-conflict' | 'remove-id-token' | 'restore-valid') => {
    setLocalValidationMsg(null);
    if (type === 'bump-site') {
      const updated = INITIAL_INDEX_HTML.replace(
        'v1.0.0 (baseline)',
        `v1.${state.nextRunNumber}.0 (run #${state.nextRunNumber})`
      )
        .replace(
          'Northstar Cloud Docs — v1.0.0',
          `Northstar Cloud Docs — v1.${state.nextRunNumber}.0`
        )
        .replace(
          'Northstar Status &amp; Release Portal',
          `Northstar Release v1.${state.nextRunNumber}.0 Deployed`
        );
      onUpdateFile('site/index.html', updated);
      setSelectedFile('site/index.html');
      setCommitMessage(`feat(site): publish release v1.${state.nextRunNumber}.0`);
    } else if (type === 'yaml-typo') {
      const broken = INITIAL_CFN_TEMPLATE.replace(
        'Type: AWS::S3::Bucket\n',
        'Typ: AWS::S3::Bucket\n'
      );
      onUpdateFile('infrastructure/static-site.yaml', broken);
      setSelectedFile('infrastructure/static-site.yaml');
      setCommitMessage('test: introduce invalid template keyword typo');
    } else if (type === 'policy-conflict') {
      const conflicted = INITIAL_CFN_TEMPLATE.replace(
        'BlockPublicPolicy: false',
        'BlockPublicPolicy: true'
      );
      onUpdateFile('infrastructure/static-site.yaml', conflicted);
      setSelectedFile('infrastructure/static-site.yaml');
      setCommitMessage('test: enable BlockPublicPolicy conflicting with public bucket policy');
    } else if (type === 'remove-id-token') {
      const brokenWf = INITIAL_WORKFLOW_YML.replace('  id-token: write\n', '');
      onUpdateFile('.github/workflows/deploy.yml', brokenWf);
      setSelectedFile('.github/workflows/deploy.yml');
      setCommitMessage('test: remove id-token: write permission from workflow');
    } else if (type === 'restore-valid') {
      onUpdateFile('infrastructure/static-site.yaml', INITIAL_CFN_TEMPLATE);
      onUpdateFile('.github/workflows/deploy.yml', INITIAL_WORKFLOW_YML);
      onChangeBranch('main');
      setCommitMessage('fix: restore valid template and OIDC workflow permissions');
    }
  };

  const handlePush = () => {
    const trimmed = commitMessage.trim() || 'chore: manual pipeline run';
    onChangeTab('actions');
    onCommitAndPush(trimmed);
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 pb-12">
      {/* Header & Mode Switch */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            GitHub &amp; GitHub Actions
          </h1>
          <p className="text-sm text-slate-600">
            <span className="font-mono text-xs text-slate-700">{state.repoFullName}</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            Edit repository files, commit changes, and watch the automated validation and deployment workflow execute.
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 shrink-0">
          <button
            type="button"
            onClick={() => onChangeTab('code')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'code'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Repository Files
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('actions')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'actions'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Workflow Runs ({state.runs.length})
          </button>
        </div>
      </div>

      {activeTab === 'code' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* File Explorer & Quick Actions */}
          <div className="space-y-5 lg:col-span-4">
            <div className="rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <span className="text-xs font-semibold text-slate-700">Repository Tree</span>
                <div className="flex items-center gap-1.5 text-xs text-slate-600">
                  <GitBranch className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    aria-label="Active git branch"
                    value={state.branch}
                    onChange={(e) => onChangeBranch(e.target.value)}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="main">main</option>
                    <option value="feature/test-oidc">feature/test-oidc</option>
                  </select>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {FILE_META.map((file) => {
                  const isActive = selectedFile === file.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedFile(file.path)}
                      className={`flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-50/70 text-blue-900'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <FileCode2
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-blue-600' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate font-mono text-xs font-medium">
                          {file.label}
                        </span>
                      </span>
                      <span className="ml-2 text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                        {file.kind}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Commit & Push Panel */}
            <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <GitCommitHorizontal className="h-4 w-4 text-slate-500" />
                Commit &amp; Trigger Pipeline
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="commit-msg"
                  className="block text-xs text-slate-500"
                >
                  Commit message (pushing to <code className="font-mono text-slate-700">{state.branch}</code>)
                </label>
                <input
                  id="commit-msg"
                  type="text"
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  placeholder="Describe your infrastructure or site change"
                />
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  disabled={isPipelineRunning}
                  onClick={handlePush}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {isPipelineRunning ? 'Pipeline running…' : `Commit & push to ${state.branch}`}
                </button>
                <button
                  type="button"
                  onClick={handleRunPrecheck}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Run local validate-template check
                </button>
              </div>

              {localValidationMsg && (
                <div
                  className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
                    localValidationMsg.valid
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                      : 'border-red-200 bg-red-50/70 text-red-800'
                  }`}
                >
                  {localValidationMsg.valid ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="font-mono leading-relaxed">{localValidationMsg.text}</span>
                </div>
              )}
            </div>

            {/* Quick Edit Injectors */}
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-800">Quick Change Presets</p>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => applySnippet('bump-site')}
                  className="rounded-md px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Bump <code className="font-mono text-[11px]">site/index.html</code> to next release
                </button>
                <button
                  type="button"
                  onClick={() => applySnippet('yaml-typo')}
                  className="rounded-md px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Inject syntax typo in CloudFormation YAML
                </button>
                <button
                  type="button"
                  onClick={() => applySnippet('policy-conflict')}
                  className="rounded-md px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Enable conflicting <code className="font-mono text-[11px]">BlockPublicPolicy</code>
                </button>
                <button
                  type="button"
                  onClick={() => applySnippet('remove-id-token')}
                  className="rounded-md px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Remove <code className="font-mono text-[11px]">id-token: write</code> from workflow
                </button>
                <button
                  type="button"
                  onClick={() => applySnippet('restore-valid')}
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-blue-700 hover:bg-blue-50 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restore clean template &amp; workflow
                </button>
              </div>
            </div>
          </div>

          {/* Code Editor Pane */}
          <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-8">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                  {selectedFile}
                </span>
                {selectedFile === 'terraform/main.tf' && (
                  <span className="text-[11px] text-slate-500 whitespace-nowrap">
                    · Documented read-only reference alternative
                  </span>
                )}
              </div>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                {lineCount} lines
              </span>
            </div>

            <div className="relative flex flex-1 bg-white">
              <div
                aria-hidden="true"
                className="select-none border-r border-slate-100 bg-slate-50/70 px-3 py-4 text-right font-mono text-xs leading-6 text-slate-400 tabular-nums"
              >
                {Array.from({ length: lineCount }).map((_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>
              <textarea
                aria-label={`Editor for ${selectedFile}`}
                value={fileContent}
                onChange={(e) => onUpdateFile(selectedFile, e.target.value)}
                spellCheck={false}
                className="min-h-[520px] w-full flex-1 resize-y bg-white p-4 font-mono text-xs leading-6 text-slate-800 focus:outline-none whitespace-pre overflow-x-auto"
              />
            </div>

            {selectedFile === 'terraform/main.tf' && (
              <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                This file documents the Terraform equivalent (S3 website bucket, versioning, public website config, CloudWatch log group with 14-day retention, and S3+DynamoDB remote backend). The live pipeline in this environment executes the CloudFormation template.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Actions Workflow Runner & History */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Runs History Sidebar */}
          <div className="rounded-lg border border-slate-200 bg-white lg:col-span-4 self-start">
            <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-700">
              Workflow Run History
            </div>
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {state.runs.map((run) => {
                const isSelected = activeRun?.id === run.id;
                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => onSelectRun(run.id)}
                    className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        Run #{run.number}
                      </span>
                      <StatusText status={run.status} compact />
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-slate-700">
                      {run.commitMessage}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                      {run.branch} · {run.commitSha} · {(run.durationMs / 1000).toFixed(1)}s
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Run Detail */}
          <div className="space-y-4 lg:col-span-8">
            {activeRun ? (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <div className="space-y-2 border-b border-slate-200 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums">Run #{activeRun.number}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{activeRun.branch}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{activeRun.commitSha}</span>
                      </div>
                      <h2 className="font-display text-base font-semibold text-slate-900">
                        {activeRun.commitMessage}
                      </h2>
                    </div>
                    <StatusText status={activeRun.status} />
                  </div>
                  <p className="text-[13px] text-slate-600">{activeRun.summary}</p>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                    <span className="tabular-nums">
                      Started {formatRelativeTime(activeRun.startedAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('cloudformation')}
                      className="font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      Inspect CloudFormation events
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('s3')}
                      className="font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      Open live S3 preview
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('cloudwatch')}
                      className="font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      View CloudWatch logs
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-200">
                  {activeRun.steps.map((step) => {
                    const isOpen =
                      expandedSteps[step.id] ??
                      (step.status === 'failed' || step.status === 'running');
                    return (
                      <div key={step.id} className="bg-white">
                        <button
                          type="button"
                          onClick={() => toggleStep(step.id)}
                          className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-slate-50/80 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                            )}
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {step.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-4 shrink-0">
                            <span className="hidden font-mono text-[11px] text-slate-500 tabular-nums sm:inline">
                              {step.status === 'pending' || step.status === 'skipped'
                                ? '—'
                                : `${(step.durationMs / 1000).toFixed(1)}s`}
                            </span>
                            <StatusText status={step.status} compact />
                          </div>
                        </button>

                        {isOpen && (
                          <div className="border-t border-slate-100 bg-slate-950 px-5 py-3.5 font-mono text-xs leading-relaxed text-slate-200">
                            <p className="mb-2 text-slate-400">$ {step.command}</p>
                            {step.logs.length > 0 ? (
                              <div className="space-y-1">
                                {step.logs.map((line, i) => {
                                  const isErr =
                                    /error|failed|denied|not authorized|typo|malformed|conflict/i.test(
                                      line
                                    );
                                  const isWarn = /rollback|warning|reverting/i.test(line);
                                  return (
                                    <div
                                      key={i}
                                      className={`whitespace-pre-wrap break-words ${
                                        isErr
                                          ? 'text-red-400'
                                          : isWarn
                                            ? 'text-amber-300'
                                            : 'text-slate-200'
                                      }`}
                                    >
                                      {line}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-slate-500">Waiting for output…</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No workflow runs recorded yet. Commit &amp; push from the Repository Files tab to start a deployment.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
