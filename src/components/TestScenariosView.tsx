import { Play } from 'lucide-react';
import { NavView, ScenarioId, SimulationState } from '../types/pipeline';
import { StatusText } from './StatusText';

interface TestScenariosViewProps {
  state: SimulationState;
  isPipelineRunning: boolean;
  onRunScenario: (id: ScenarioId) => void;
  onNavigate: (view: NavView) => void;
}

const SCENARIO_ROWS: Array<{
  id: ScenarioId;
  scenario: string;
  howTested: string;
  expected: string;
  defaultTarget: NavView;
}> = [
  {
    id: 'normal-deploy',
    scenario: 'Normal push & deploy',
    howTested: 'Commit change to site/index.html and push to main',
    expected: 'Workflow passes validation, updates stack, syncs S3. Live URL serves updated content automatically.',
    defaultTarget: 's3',
  },
  {
    id: 'invalid-template',
    scenario: 'Invalid template syntax',
    howTested: 'Introduce a typo in infrastructure/static-site.yaml',
    expected: 'Fails at validate-template step. Pipeline halts immediately; AWS stack remains unchanged.',
    defaultTarget: 'github',
  },
  {
    id: 'rollback-conflict',
    scenario: 'Mid-deploy failure & rollback',
    howTested: 'Submit a conflicting bucket policy property (BlockPublicPolicy: true)',
    expected: 'CloudFormation reverts to previous good state (UPDATE_ROLLBACK_COMPLETE); site stays online.',
    defaultTarget: 'cloudformation',
  },
  {
    id: 'iam-denied',
    scenario: 'IAM permission denial',
    howTested: 'Remove s3:PutObject from deployment role',
    expected: 'Sync step fails with AccessDenied identifying exact missing action; role can be restored cleanly.',
    defaultTarget: 'iam',
  },
  {
    id: 'oidc-failed',
    scenario: 'OIDC role assumption failure',
    howTested: 'Mismatch trust policy sub condition or remove permissions: id-token: write',
    expected: 'STS denies AssumeRoleWithWebIdentity before any CloudFormation or S3 API call executes.',
    defaultTarget: 'iam',
  },
];

const PLAYBOOKS: Array<{
  title: string;
  steps: string[];
  linkLabel: string;
  target: NavView;
}> = [
  {
    title: 'Scenario A: Validation fails in GitHub Actions',
    steps: [
      'Read the YAML or CloudFormation line error in the Validate CloudFormation Template step.',
      'Run aws cloudformation validate-template locally before pushing again.',
    ],
    linkLabel: 'Open Repository Editor',
    target: 'github',
  },
  {
    title: 'Scenario B: Stack enters UPDATE_ROLLBACK_COMPLETE',
    steps: [
      'Open CloudFormation Events and locate the first UPDATE_FAILED row (ignore subsequent rollback rows).',
      'Fix the underlying property conflict, test locally, and re-run the workflow.',
    ],
    linkLabel: 'Inspect Stack Events',
    target: 'cloudformation',
  },
  {
    title: 'Scenario C: OIDC role assumption fails',
    steps: [
      'Confirm the repository name and branch in the trust policy sub condition match exactly (repo:<ORG>/<REPO>:ref:refs/heads/main).',
      'Confirm permissions: id-token: write is present in .github/workflows/deploy.yml.',
    ],
    linkLabel: 'Inspect IAM Trust Policy',
    target: 'iam',
  },
];

export function TestScenariosView({
  state,
  isPipelineRunning,
  onRunScenario,
  onNavigate,
}: TestScenariosViewProps) {
  return (
    <div className="mx-auto max-w-[1160px] space-y-10 pb-12">
      <div className="space-y-1 border-b border-slate-200 pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Testing Matrix &amp; Failure Troubleshooting
        </h1>
        <p className="text-sm text-slate-600">
          Execute any test scenario below to configure the real files or IAM policy, run the CI/CD pipeline, and record live verification results.
        </p>
      </div>

      {/* Testing Table */}
      <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[820px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <th className="px-4 py-3">Scenario</th>
              <th className="px-4 py-3">How Tested</th>
              <th className="px-4 py-3">Expected Result</th>
              <th className="px-4 py-3">Observed Verification</th>
              <th className="px-4 py-3 text-right">Execute</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {SCENARIO_ROWS.map((row) => {
              const obs = state.scenarioObservations[row.id];
              return (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-4 align-top font-medium text-slate-900 whitespace-nowrap">
                    {row.scenario}
                  </td>
                  <td className="px-4 py-4 align-top text-xs leading-relaxed text-slate-600">
                    {row.howTested}
                  </td>
                  <td className="px-4 py-4 align-top text-xs leading-relaxed text-slate-600">
                    {row.expected}
                  </td>
                  <td className="px-4 py-4 align-top text-xs">
                    {obs ? (
                      <div className="space-y-1">
                        <StatusText status={obs.passedExpectation ? 'Passed' : 'Failed'} compact />
                        <p className="leading-relaxed text-slate-600">{obs.observedOutcome}</p>
                        <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                          Run #{obs.runNumber}
                        </p>
                      </div>
                    ) : (
                      <span className="text-slate-400">Not run yet</span>
                    )}
                  </td>
                  <td className="px-4 py-4 align-top text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={isPipelineRunning}
                      onClick={() => onRunScenario(row.id)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-blue-400 hover:text-blue-700 disabled:opacity-50 cursor-pointer"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Run test
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Troubleshooting Playbooks */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900">
          Failure Scenarios &amp; Troubleshooting
        </h2>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {PLAYBOOKS.map((pb) => (
            <div
              key={pb.title}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 space-y-4"
            >
              <div className="space-y-3">
                <h3 className="font-display text-[15px] font-semibold text-slate-900">
                  {pb.title}
                </h3>
                <ol className="space-y-2 text-[13px] leading-relaxed text-slate-600 list-decimal pl-4">
                  {pb.steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(pb.target)}
                className="self-start text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                {pb.linkLabel} →
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
