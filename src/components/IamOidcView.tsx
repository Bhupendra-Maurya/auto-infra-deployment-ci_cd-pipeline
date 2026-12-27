import { useState } from 'react';
import { AlertCircle, CheckCircle2, Play, RotateCcw, Shield } from 'lucide-react';
import { INITIAL_TRUST_POLICY_JSON } from '../data/initialState';
import { SimulationState } from '../types/pipeline';
import { checkOidcTrustPolicy } from '../utils/validators';
import { StatusText } from './StatusText';

interface IamOidcViewProps {
  state: SimulationState;
  isPipelineRunning: boolean;
  onUpdateTrustPolicy: (json: string) => void;
  onTogglePermission: (id: string) => void;
  onChangeBranch: (branch: string) => void;
  onRunPipeline: () => void;
}

export function IamOidcView({
  state,
  isPipelineRunning,
  onUpdateTrustPolicy,
  onTogglePermission,
  onChangeBranch,
  onRunPipeline,
}: IamOidcViewProps) {
  const [policyDraft, setPolicyDraft] = useState(state.trustPolicyJson);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const oidcResult = checkOidcTrustPolicy(
    state.trustPolicyJson,
    state.files['.github/workflows/deploy.yml'],
    state.repoFullName,
    state.branch
  );

  const handleSaveTrustPolicy = () => {
    onUpdateTrustPolicy(policyDraft);
    setSavedNotice('Trust policy updated. Re-run the pipeline to test STS role assumption.');
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleInjectMismatch = () => {
    const mismatched = JSON.stringify(
      {
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'GitHubActionsOIDCTrust',
            Effect: 'Allow',
            Principal: {
              Federated: `arn:aws:iam::${state.accountId}:oidc-provider/${state.oidcProviderUrl}`,
            },
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringEquals: {
                [`${state.oidcProviderUrl}:aud`]: 'sts.amazonaws.com',
                [`${state.oidcProviderUrl}:sub`]: `repo:${state.repoFullName}:ref:refs/heads/release-only`,
              },
            },
          },
        ],
      },
      null,
      2
    );
    setPolicyDraft(mismatched);
    onUpdateTrustPolicy(mismatched);
    setSavedNotice('Injected sub condition mismatch (expects branch release-only).');
  };

  const handleRestoreTrust = () => {
    setPolicyDraft(INITIAL_TRUST_POLICY_JSON);
    onUpdateTrustPolicy(INITIAL_TRUST_POLICY_JSON);
    onChangeBranch('main');
    setSavedNotice('Restored exact main-branch OIDC trust condition.');
  };

  const enabledCount = state.permissions.filter((p) => p.enabled).length;

  return (
    <div className="mx-auto max-w-[1160px] space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            IAM Identity Provider &amp; Deployment Role
          </h1>
          <p className="text-sm text-slate-600">
            Keyless OIDC federation — zero long-lived AWS access keys stored in GitHub Secrets.
          </p>
        </div>
        <button
          type="button"
          disabled={isPipelineRunning}
          onClick={onRunPipeline}
          className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Test via pipeline run
        </button>
      </div>

      {/* Role Summary Strip */}
      <div className="grid grid-cols-1 gap-6 rounded-lg border border-slate-200 bg-white p-5 sm:grid-cols-3">
        <div className="space-y-1">
          <p className="text-xs text-slate-500">OIDC Provider</p>
          <p className="font-mono text-xs font-semibold text-slate-900 break-all">
            {state.oidcProviderUrl}
          </p>
          <p className="text-xs text-slate-500">Audience: sts.amazonaws.com</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Assumed Role ARN</p>
          <p className="font-mono text-xs font-semibold text-slate-900 break-all">
            {state.roleArn}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">Max session duration: 3600s</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Live STS Trust Check</p>
          <StatusText status={oidcResult.authorized ? 'Allow' : 'AccessDenied'} />
          <p className="text-xs text-slate-500 tabular-nums">
            {enabledCount} of {state.permissions.length} permissions enabled
          </p>
        </div>
      </div>

      {/* Interactive Trust Policy & Token Simulation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-xs font-semibold text-slate-800">
              Trust Policy JSON (sts:AssumeRoleWithWebIdentity)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleInjectMismatch}
                className="text-xs font-medium text-amber-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                Simulate sub mismatch
              </button>
              <button
                type="button"
                onClick={handleRestoreTrust}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Restore
              </button>
            </div>
          </div>

          <textarea
            aria-label="IAM Trust Policy JSON editor"
            value={policyDraft}
            onChange={(e) => setPolicyDraft(e.target.value)}
            spellCheck={false}
            className="min-h-[300px] w-full flex-1 resize-y bg-white p-4 font-mono text-xs leading-6 text-slate-800 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-xs text-slate-600">
              {savedNotice ?? 'Changes apply immediately to subsequent STS exchanges.'}
            </span>
            <button
              type="button"
              onClick={handleSaveTrustPolicy}
              className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              Save trust policy
            </button>
          </div>
        </div>

        {/* Decoded GitHub JWT Claim Comparison */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Shield className="h-4 w-4 text-slate-500" />
              Simulated JWT Exchange
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="space-y-0.5">
                <span className="text-slate-500">Incoming GitHub JWT sub claim</span>
                <p className="rounded bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 break-all">
                  {oidcResult.tokenSub}
                </p>
              </div>
              <div className="space-y-0.5">
                <span className="text-slate-500">IAM Trust Policy sub condition</span>
                <p className="rounded bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 break-all">
                  {oidcResult.policySubPattern ?? '(missing)'}
                </p>
              </div>
              <div className="space-y-0.5">
                <span className="text-slate-500">Workflow id-token: write permission</span>
                <p className="font-mono text-xs font-medium text-slate-900">
                  {oidcResult.hasIdTokenPermission ? 'Present in deploy.yml' : 'Missing from deploy.yml'}
                </p>
              </div>
            </div>

            <div
              className={`flex items-start gap-2.5 rounded-md border p-3 text-xs ${
                oidcResult.authorized
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-red-200 bg-red-50/70 text-red-900'
              }`}
            >
              {oidcResult.authorized ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div className="space-y-1">
                <p className="font-semibold">
                  {oidcResult.authorized
                    ? 'STS AssumeRoleWithWebIdentity authorized'
                    : oidcResult.errorCode ?? 'Authorization failed'}
                </p>
                <p className="leading-relaxed">
                  {oidcResult.authorized
                    ? 'Temporary credentials will be issued for this repository and branch.'
                    : oidcResult.reason}
                </p>
                {oidcResult.remediation && (
                  <p className="pt-1 font-medium">Fix: {oidcResult.remediation}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Inline Permissions Policy Table */}
      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900">
            Least-Privilege Permissions Policy
          </h2>
          <p className="text-sm text-slate-600">
            Toggle individual IAM actions off to test real <code className="font-mono text-xs">AccessDenied</code> failures inside the pipeline (for example, disable <code className="font-mono text-xs">s3:PutObject</code>).
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Resource Scope</th>
                <th className="px-4 py-3">Required By</th>
                <th className="px-4 py-3 text-right">Policy State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.permissions.map((perm) => (
                <tr key={perm.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 align-top">
                    <p className="font-mono text-xs font-semibold text-slate-900">
                      {perm.action}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{perm.description}</p>
                  </td>
                  <td className="px-4 py-3 align-top font-mono text-[11px] text-slate-600 break-all max-w-[260px]">
                    {perm.resource}
                  </td>
                  <td className="px-4 py-3 align-top text-xs text-slate-600 whitespace-nowrap">
                    {perm.requiredForStep}
                  </td>
                  <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onTogglePermission(perm.id)}
                      className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        perm.enabled
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                      }`}
                    >
                      {perm.enabled ? 'Allowed' : 'Denied'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
