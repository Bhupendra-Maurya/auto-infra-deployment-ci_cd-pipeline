import { useRef, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Play,
  RotateCcw,
} from 'lucide-react';
import { NavView, ScenarioId, SimulationState } from '../types/pipeline';
import { StatusText } from './StatusText';

interface OverviewViewProps {
  state: SimulationState;
  isPipelineRunning: boolean;
  onNavigate: (view: NavView) => void;
  onRunScenario: (scenarioId: ScenarioId) => void;
}

const BUSINESS_REQUIREMENTS = [
  {
    title: 'Automated delivery',
    detail: 'Pushing to main automatically validates and deploys both CloudFormation infrastructure and S3 static site files.',
  },
  {
    title: 'Fail fast before touching AWS',
    detail: 'YAML syntax and template schema errors are caught inside GitHub Actions before any AWS stack update starts.',
  },
  {
    title: 'Keyless AWS authentication',
    detail: 'Eliminates long-lived AWS access keys in GitHub Secrets through short-lived IAM OIDC federation.',
  },
  {
    title: 'Safe updates and rollback',
    detail: 'Infrastructure is versioned and reverts automatically to the last working state if a resource fails mid-deploy.',
  },
  {
    title: 'Low operational overhead',
    detail: 'Uses GitHub-hosted runners and Amazon S3 static hosting with zero always-on build servers.',
  },
  {
    title: 'Deployment visibility',
    detail: 'Retains deployment metadata and failure logs in CloudWatch Logs for release audits and troubleshooting.',
  },
];

const SERVICES_TABLE = [
  {
    service: 'GitHub & GitHub Actions',
    purpose: 'Hosts source code, templates, and runs validation, deployment, and S3 sync steps on every push.',
    target: 'github' as NavView,
    actionLabel: 'Open Repo & Runs',
  },
  {
    service: 'AWS IAM (OIDC Provider & Role)',
    purpose: 'Exchanges a short-lived GitHub JWT for temporary AWS STS credentials scoped strictly to one repo and branch.',
    target: 'iam' as NavView,
    actionLabel: 'Inspect Role & Policy',
  },
  {
    service: 'AWS CloudFormation',
    purpose: 'Creates, updates, and rolls back the S3 website bucket and CloudWatch log group declaratively.',
    target: 'cloudformation' as NavView,
    actionLabel: 'Open Stack Console',
  },
  {
    service: 'Amazon S3',
    purpose: 'Hosts versioned static HTML/CSS/JS files with minimal operational overhead and public website endpoint.',
    target: 's3' as NavView,
    actionLabel: 'Browse Bucket & Live Site',
  },
  {
    service: 'Amazon CloudWatch Logs',
    purpose: 'Stores deployment audit logs with explicit retention (14 days in dev) for fast root-cause checks.',
    target: 'cloudwatch' as NavView,
    actionLabel: 'Query Log Streams',
  },
  {
    service: 'Terraform (Documented Alt)',
    purpose: 'Alternative IaC implementation for teams standardizing on multi-cloud remote state workflows.',
    target: 'github' as NavView,
    actionLabel: 'View terraform/main.tf',
  },
];

const ARCHITECTURE_STEPS: Array<{
  num: string;
  title: string;
  summary: string;
  view: NavView;
  viewLabel: string;
}> = [
  {
    num: '01',
    title: 'Code push',
    summary: 'A developer pushes an updated template or static site file to the main branch.',
    view: 'github',
    viewLabel: 'Repository',
  },
  {
    num: '02',
    title: 'Validation gate',
    summary: 'GitHub Actions validates template syntax (validate-template) before any mutating AWS API call.',
    view: 'github',
    viewLabel: 'Actions Step',
  },
  {
    num: '03',
    title: 'Keyless authentication',
    summary: 'Requests a GitHub OIDC token and exchanges it with AWS STS for the scoped IAM role.',
    view: 'iam',
    viewLabel: 'IAM OIDC',
  },
  {
    num: '04',
    title: 'Infrastructure rollout',
    summary: 'CloudFormation calculates a change set and updates the stack with automatic rollback on failure.',
    view: 'cloudformation',
    viewLabel: 'CloudFormation',
  },
  {
    num: '05',
    title: 'Application publish',
    summary: 'Reads the bucket output and runs aws s3 sync ./site s3://<bucket>/ --delete.',
    view: 's3',
    viewLabel: 'Amazon S3',
  },
  {
    num: '06',
    title: 'Logging & audit',
    summary: 'Records deployment metadata and failures in CloudWatch Logs and the run summary.',
    view: 'cloudwatch',
    viewLabel: 'CloudWatch',
  },
];

export function OverviewView({
  state,
  isPipelineRunning,
  onNavigate,
  onRunScenario,
}: OverviewViewProps) {
  const [imageError, setImageError] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const latestRun = state.runs[0];
  const publicDiagramPath = '/architecture-diagram.png';
  const activeDiagramSrc = previewUrl ?? publicDiagramPath;

  const handleLocalPreview = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewUrl(reader.result);
        setImageError(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const latestVersion =
    state.s3Objects.find((o) => o.key === 'index.html')?.versions.find((v) => v.isLatest);

  return (
    <div className="mx-auto max-w-[1160px] space-y-10 pb-14">
      {/* Intro & Live Environment Summary */}
      <section className="space-y-6 border-b border-slate-200 pb-8">
        <div className="max-w-3xl space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>GitHub</span>
            <span aria-hidden="true">·</span>
            <span>GitHub Actions</span>
            <span aria-hidden="true">·</span>
            <span>IAM (OIDC)</span>
            <span aria-hidden="true">·</span>
            <span>CloudFormation</span>
            <span aria-hidden="true">·</span>
            <span>Amazon S3</span>
            <span aria-hidden="true">·</span>
            <span>CloudWatch Logs</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance sm:text-[34px]">
            Automated Infrastructure Deployment &amp; CI/CD Pipeline
          </h1>
          <p className="text-[15px] leading-relaxed text-slate-600 max-w-2xl">
            Interact with a faithful client-side environment mirroring your AWS stack. Edit the
            CloudFormation YAML, toggle IAM OIDC trust conditions or S3 permissions, push commits,
            inspect rollback events, and verify the live S3 static website output.
          </p>
        </div>

        {/* Clean 4-column unboxed state strip */}
        <div className="grid grid-cols-1 gap-6 border-t border-slate-200 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">CloudFormation Stack</p>
            <StatusText status={state.stackStatus} />
            <p className="font-mono text-xs text-slate-500 tabular-nums">{state.stackName}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">Latest Pipeline Run</p>
            <StatusText status={latestRun ? latestRun.status : 'pending'} />
            <p className="font-mono text-xs text-slate-500 tabular-nums">
              Run #{latestRun?.number ?? 0} · {latestRun?.commitSha ?? '—'}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">Live S3 Object Version</p>
            <p className="font-mono text-[13px] font-medium text-slate-900 tabular-nums">
              {latestVersion?.versionId ?? '—'}
            </p>
            <p className="text-xs text-slate-500 tabular-nums">
              {state.s3Objects.length} objects hosted
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">CloudWatch Audit Trail</p>
            <p className="font-mono text-[13px] font-medium text-slate-900 tabular-nums">
              {state.logs.length} log events
            </p>
            <p className="text-xs text-slate-500">Retention · 14 days</p>
          </div>
        </div>
      </section>

      {/* Architecture Diagram Slot pointing to public/architecture-diagram.png */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900">
              Architecture Diagram
            </h2>
            
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          {!imageError ? (
            <div className="relative flex min-h-[260px] items-center justify-center bg-slate-50/60 p-4">
              <img
                src='/public/architecture-diagram.png'
                alt="Automated Infrastructure Deployment and CI/CD Pipeline Architecture Diagram"
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="max-h-[480px] w-auto max-w-full rounded object-contain"
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 bg-slate-50/70 px-6 py-16 text-center">
             <h3>Architecture Diagram is not available</h3>
            </div>
          )}
        </div>
      </section>

      {/* Problem Statement & Business Requirements */}
      <section className="grid grid-cols-1 gap-8 border-t border-slate-200 pt-8 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900">
            Problem Statement
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Teams that manually click through the AWS Console and upload website files from laptops
            run into inconsistent environments, accidental overwrites, hardcoded credentials stored
            in CI secrets, and no clear rollback path when a release breaks.
          </p>
        </div>

        <div className="space-y-4 lg:col-span-8">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900">
            Business Requirements
          </h2>
          <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
            {BUSINESS_REQUIREMENTS.map((req, idx) => (
              <div key={req.title} className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  <span className="mr-2 font-mono text-xs font-normal text-slate-400 tabular-nums">
                    0{idx + 1}.
                  </span>
                  {req.title}
                </p>
                <p className="text-[13px] leading-relaxed text-slate-600">{req.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive 6-Step Architecture Flow */}
      <section className="space-y-4 border-t border-slate-200 pt-8">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900">
              Architecture Flow
            </h2>
            <p className="text-sm text-slate-600">
              Select any stage below to inspect or modify that real AWS resource in this sandbox.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ARCHITECTURE_STEPS.map((step) => (
            <button
              key={step.num}
              type="button"
              onClick={() => onNavigate(step.view)}
              className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 cursor-pointer"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono tabular-nums">Step {step.num}</span>
                  <span>{step.viewLabel}</span>
                </div>
                <h3 className="font-display text-[15px] font-semibold text-slate-900">
                  {step.title}
                </h3>
                <p className="text-[13px] leading-relaxed text-slate-600">{step.summary}</p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                Inspect {step.viewLabel}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* AWS Services Table */}
      <section className="space-y-4 border-t border-slate-200 pt-8">
        <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900">
          AWS Services &amp; Purpose
        </h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3 text-right">Console</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {SERVICES_TABLE.map((row) => (
                <tr key={row.service} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                    {row.service}
                  </td>
                  <td className="px-4 py-3 text-[13px] text-slate-600">{row.purpose}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onNavigate(row.target)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline cursor-pointer"
                    >
                      {row.actionLabel}
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Quick Scenario Launcher */}
      <section className="space-y-4 border-t border-slate-200 pt-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900">
              Run a Failure or Deployment Scenario
            </h2>
            <p className="text-sm text-slate-600">
              Trigger real scenarios from the testing plan and watch GitHub Actions, CloudFormation, S3, and CloudWatch react.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('scenarios')}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View full test matrix &amp; playbooks
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              id: 'normal-deploy' as ScenarioId,
              label: 'Normal push & deploy',
              hint: 'Updates site/index.html to v1.1.0 & syncs S3',
            },
            {
              id: 'invalid-template' as ScenarioId,
              label: 'Invalid template syntax',
              hint: 'Injects YAML typo; fails validate-template gate',
            },
            {
              id: 'rollback-conflict' as ScenarioId,
              label: 'Mid-deploy rollback',
              hint: 'Triggers UPDATE_ROLLBACK_COMPLETE cleanly',
            },
            {
              id: 'iam-denied' as ScenarioId,
              label: 'IAM permission denial',
              hint: 'Removes s3:PutObject; sync returns AccessDenied',
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={isPipelineRunning}
              onClick={() => onRunScenario(item.id)}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-400 disabled:opacity-50 cursor-pointer"
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                <p className="text-xs leading-relaxed text-slate-600">{item.hint}</p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
                <Play className="h-3 w-3 fill-current" />
                Load &amp; run
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
