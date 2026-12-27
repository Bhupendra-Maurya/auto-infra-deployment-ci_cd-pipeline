/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  FlaskConical,
  GitBranch,
  Globe,
  Layers,
  LayoutDashboard,
  Menu,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CloudFormationView } from './components/CloudFormationView';
import { CloudWatchView } from './components/CloudWatchView';
import { GitHubActionsView } from './components/GitHubActionsView';
import { IamOidcView } from './components/IamOidcView';
import { OverviewView } from './components/OverviewView';
import { S3ConsoleView } from './components/S3ConsoleView';
import { TestScenariosView } from './components/TestScenariosView';
import {
  INITIAL_CFN_TEMPLATE,
  INITIAL_INDEX_HTML,
  INITIAL_TRUST_POLICY_JSON,
  INITIAL_WORKFLOW_YML,
  WEBSITE_URL,
} from './data/initialState';
import {
  CloudWatchLogEvent,
  NavView,
  PipelineRun,
  PipelineStep,
  RepoFilePath,
  ScenarioId,
  SimulationState,
  StackEvent,
} from './types/pipeline';
import {
  clearSimulationState,
  loadSimulationState,
  saveSimulationState,
} from './utils/persistence';
import {
  checkOidcTrustPolicy,
  computeChangeSet,
  findMissingPermission,
  generateCommitSha,
  generateEtag,
  validateCloudFormationTemplate,
} from './utils/validators';

const NAV_ITEMS: Array<{
  id: NavView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'github', label: 'GitHub & Actions', icon: GitBranch },
  { id: 'iam', label: 'IAM (OIDC)', icon: ShieldCheck },
  { id: 'cloudformation', label: 'CloudFormation', icon: Layers },
  { id: 's3', label: 'Amazon S3', icon: Globe },
  { id: 'cloudwatch', label: 'CloudWatch Logs', icon: Activity },
  { id: 'scenarios', label: 'Test Scenarios', icon: FlaskConical },
];

const VIEW_LABELS: Record<NavView, string> = {
  overview: 'Overview',
  github: 'GitHub & Actions',
  iam: 'IAM (OIDC)',
  cloudformation: 'CloudFormation',
  s3: 'Amazon S3',
  cloudwatch: 'CloudWatch Logs',
  scenarios: 'Test Scenarios',
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function App() {
  const [state, setState] = useState<SimulationState>(() => loadSimulationState());
  const [activeView, setActiveView] = useState<NavView>('overview');
  const [githubTab, setGithubTab] = useState<'code' | 'actions'>('code');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
    saveSimulationState(state);
  }, [state]);

  const navigate = (view: NavView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const handleUpdateFile = (path: RepoFilePath, content: string) => {
    setState((prev) => ({
      ...prev,
      files: {
        ...prev.files,
        [path]: content,
      },
    }));
  };

  const handleChangeBranch = (branch: string) => {
    setState((prev) => ({ ...prev, branch }));
  };

  const handleUpdateTrustPolicy = (json: string) => {
    setState((prev) => ({ ...prev, trustPolicyJson: json }));
  };

  const handleTogglePermission = (id: string) => {
    setState((prev) => ({
      ...prev,
      permissions: prev.permissions.map((p) =>
        p.id === id ? { ...p, enabled: !p.enabled } : p
      ),
    }));
  };

  const handleResetLab = () => {
    if (isPipelineRunning) return;
    const fresh = clearSimulationState();
    setState(fresh);
    setSelectedRunId(fresh.runs[0]?.id ?? null);
    setActiveView('overview');
  };

  const executePipeline = async (
    commitMessage: string,
    overrideState?: Partial<SimulationState>,
    scenarioTag?: ScenarioId
  ) => {
    if (isPipelineRunning) return;
    setIsPipelineRunning(true);
    setGithubTab('actions');

    const base: SimulationState = {
      ...stateRef.current,
      ...overrideState,
      files: {
        ...stateRef.current.files,
        ...(overrideState?.files ?? {}),
      },
      permissions: overrideState?.permissions ?? stateRef.current.permissions,
    };

    const runNumber = base.nextRunNumber;
    const runId = `run-${runNumber}`;
    const commitSha = generateCommitSha(runNumber + commitMessage.length);
    const startedAt = new Date().toISOString();
    const logStream = `deploy-${runNumber}`;

    const initialSteps: PipelineStep[] = [
      {
        id: 'checkout',
        name: 'Checkout repository',
        command: 'actions/checkout@v4',
        status: 'running',
        durationMs: 0,
        logs: [],
      },
      {
        id: 'validate',
        name: 'Validate CloudFormation template',
        command: 'aws cloudformation validate-template --template-body file://infrastructure/static-site.yaml',
        status: 'pending',
        durationMs: 0,
        logs: [],
      },
      {
        id: 'oidc',
        name: 'Configure AWS credentials (OIDC)',
        command: 'sts:AssumeRoleWithWebIdentity',
        status: 'pending',
        durationMs: 0,
        logs: [],
      },
      {
        id: 'cfn',
        name: 'Deploy CloudFormation stack',
        command: `aws cloudformation deploy --stack-name ${base.stackName}`,
        status: 'pending',
        durationMs: 0,
        logs: [],
      },
      {
        id: 's3sync',
        name: 'Sync static website assets to S3',
        command: `aws s3 sync ./site s3://${base.bucketName}/ --delete`,
        status: 'pending',
        durationMs: 0,
        logs: [],
      },
      {
        id: 'cwlogs',
        name: 'Write deployment audit log to CloudWatch',
        command: `aws logs put-log-events --log-group-name ${base.logGroupName}`,
        status: 'pending',
        durationMs: 0,
        logs: [],
      },
    ];

    const newRun: PipelineRun = {
      id: runId,
      number: runNumber,
      commitSha,
      commitMessage,
      branch: base.branch,
      actor: 'bhupendra-dev',
      startedAt,
      durationMs: 0,
      status: 'running',
      scenarioTag,
      summary: 'Executing automated CI/CD pipeline stages…',
      changedFiles: ['infrastructure/static-site.yaml', 'site/index.html'],
      steps: initialSteps,
    };

    setSelectedRunId(runId);
    setState((prev) => ({
      ...prev,
      ...overrideState,
      files: base.files,
      permissions: base.permissions,
      nextRunNumber: runNumber + 1,
      runs: [newRun, ...prev.runs],
    }));

    const patchRun = (updater: (r: PipelineRun) => PipelineRun) => {
      setState((prev) => ({
        ...prev,
        runs: prev.runs.map((r) => (r.id === runId ? updater(r) : r)),
      }));
    };

    const appendLog = (evt: Omit<CloudWatchLogEvent, 'id' | 'timestamp' | 'logStream' | 'runNumber'>) => {
      const logEntry: CloudWatchLogEvent = {
        ...evt,
        id: `log-${runNumber}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        logStream,
        runNumber,
      };
      setState((prev) => ({
        ...prev,
        logs: [logEntry, ...prev.logs],
      }));
    };

    const appendStackEvents = (events: Array<Omit<StackEvent, 'id' | 'timestamp' | 'runNumber'>>) => {
      const now = Date.now();
      const created: StackEvent[] = events.map((ev, i) => ({
        ...ev,
        id: `evt-${runNumber}-${now}-${i}`,
        timestamp: new Date(now + i * 1000).toISOString(),
        runNumber,
      }));
      setState((prev) => ({
        ...prev,
        stackEvents: [...created, ...prev.stackEvents],
      }));
    };

    const markRestSkipped = (steps: PipelineStep[], afterId: string) => {
      let skip = false;
      return steps.map((s) => {
        if (s.id === afterId) {
          skip = true;
          return s;
        }
        if (skip && s.id !== 'cwlogs') {
          return { ...s, status: 'skipped' as const, logs: ['Skipped due to earlier failure.'] };
        }
        return s;
      });
    };

    const recordObservation = (id: ScenarioId | undefined, outcome: string, passed: boolean) => {
      if (!id) return;
      setState((prev) => ({
        ...prev,
        scenarioObservations: {
          ...prev.scenarioObservations,
          [id]: {
            scenarioId: id,
            lastTestedAt: new Date().toISOString(),
            runNumber,
            observedOutcome: outcome,
            passedExpectation: passed,
          },
        },
      }));
    };

    let elapsed = 0;

    // Step 1: Checkout
    await sleep(360);
    elapsed += 1200;
    patchRun((r) => ({
      ...r,
      steps: r.steps.map((s) =>
        s.id === 'checkout'
          ? {
              ...s,
              status: 'success',
              durationMs: 1200,
              logs: [
                `Fetching ${base.repoFullName} (refs/heads/${base.branch})`,
                `Checked out commit ${commitSha}: ${commitMessage}`,
              ],
            }
          : s.id === 'validate'
            ? { ...s, status: 'running' }
            : s
      ),
    }));

    // Step 2: Validate CloudFormation template
    await sleep(500);
    const valRes = validateCloudFormationTemplate(base.files['infrastructure/static-site.yaml']);
    elapsed += 2100;

    if (!valRes.valid) {
      const errLogs = [
        'Parsing YAML structure and intrinsic functions...',
        ...valRes.errors.map((e) => `ERROR line ${e.line}: ${e.message}\n  > ${e.snippet}`),
        'Pipeline halted before contacting AWS CloudFormation update APIs.',
      ];

      patchRun((r) => ({
        ...r,
        status: 'failed',
        durationMs: elapsed + 900,
        summary: `Failed at validate-template (line ${valRes.errors[0].line}). AWS stack untouched.`,
        steps: markRestSkipped(
          r.steps.map((s) =>
            s.id === 'validate'
              ? { ...s, status: 'failed', durationMs: 2100, logs: errLogs }
              : s.id === 'cwlogs'
                ? {
                    ...s,
                    status: 'success',
                    durationMs: 900,
                    logs: [
                      `Recorded validation failure metadata in ${base.logGroupName} (${logStream})`,
                    ],
                  }
                : s
          ),
          'validate'
        ),
      }));

      appendLog({
        level: 'ERROR',
        source: 'GitHubActions',
        message: `Template validation failed on line ${valRes.errors[0].line}: ${valRes.errors[0].message}`,
        payload: {
          step: 'validate-template',
          line: valRes.errors[0].line,
          errorCount: valRes.errors.length,
          stackUntouched: true,
        },
      });

      recordObservation(
        scenarioTag,
        `Halted at validate-template (line ${valRes.errors[0].line}). Stack remained unchanged.`,
        true
      );
      setIsPipelineRunning(false);
      return;
    }

    patchRun((r) => ({
      ...r,
      steps: r.steps.map((s) =>
        s.id === 'validate'
          ? {
              ...s,
              status: 'success',
              durationMs: 2100,
              logs: [
                'Parsing YAML syntax and CloudFormation intrinsic functions...',
                'Validation succeeded: 0 syntax errors.',
                ...(valRes.warnings.map((w) => `WARNING: ${w}`)),
              ],
            }
          : s.id === 'oidc'
            ? { ...s, status: 'running' }
            : s
      ),
    }));

    // Step 3: IAM OIDC Authentication
    await sleep(480);
    const oidcRes = checkOidcTrustPolicy(
      base.trustPolicyJson,
      base.files['.github/workflows/deploy.yml'],
      base.repoFullName,
      base.branch
    );
    elapsed += 1700;

    if (!oidcRes.authorized) {
      patchRun((r) => ({
        ...r,
        status: 'failed',
        durationMs: elapsed + 900,
        summary: `OIDC role assumption denied (${oidcRes.errorCode}). No AWS stack changes made.`,
        steps: markRestSkipped(
          r.steps.map((s) =>
            s.id === 'oidc'
              ? {
                  ...s,
                  status: 'failed',
                  durationMs: 1700,
                  logs: [
                    `ERROR ${oidcRes.errorCode}: ${oidcRes.reason}`,
                    `Remediation: ${oidcRes.remediation ?? 'Check trust policy and id-token permission.'}`,
                  ],
                }
              : s.id === 'cwlogs'
                ? {
                    ...s,
                    status: 'success',
                    durationMs: 900,
                    logs: ['Recorded OIDC authentication failure summary in run log.'],
                  }
                : s
          ),
          'oidc'
        ),
      }));

      appendLog({
        level: 'ERROR',
        source: 'STS-OIDC',
        message: `sts:AssumeRoleWithWebIdentity failed: ${oidcRes.reason}`,
        payload: {
          errorCode: oidcRes.errorCode ?? 'AccessDenied',
          tokenSub: oidcRes.tokenSub,
          policySub: oidcRes.policySubPattern ?? null,
          hasIdTokenWrite: oidcRes.hasIdTokenPermission,
        },
      });

      recordObservation(
        scenarioTag,
        `STS denied role assumption (${oidcRes.errorCode}). Zero mutating API calls ran.`,
        true
      );
      setIsPipelineRunning(false);
      return;
    }

    appendLog({
      level: 'INFO',
      source: 'STS-OIDC',
      message: `Assumed ${base.roleArn} via GitHub OIDC JWT (TTL 3600s).`,
      payload: {
        sub: oidcRes.tokenSub,
        aud: 'sts.amazonaws.com',
        ttlSeconds: 3600,
      },
    });

    patchRun((r) => ({
      ...r,
      steps: r.steps.map((s) =>
        s.id === 'oidc'
          ? {
              ...s,
              status: 'success',
              durationMs: 1700,
              logs: [
                'Detected permissions: id-token: write',
                `Claim sub matched trust condition: ${oidcRes.tokenSub}`,
                `Issued temporary STS credentials for ${base.roleArn}`,
              ],
            }
          : s.id === 'cfn'
            ? { ...s, status: 'running' }
            : s
      ),
    }));

    // Step 4: CloudFormation Deploy
    const changeSet = computeChangeSet(
      base.deployedTemplate,
      base.files['infrastructure/static-site.yaml'],
      valRes.hasBucketPolicyConflict
    );

    const missingCfnPerm = findMissingPermission(base.permissions, 'cloudformation:CreateChangeSet');
    if (missingCfnPerm) {
      await sleep(450);
      elapsed += 1200;
      patchRun((r) => ({
        ...r,
        status: 'failed',
        durationMs: elapsed + 800,
        summary: `CloudFormation deploy denied: missing ${missingCfnPerm.action}.`,
        steps: markRestSkipped(
          r.steps.map((s) =>
            s.id === 'cfn'
              ? {
                  ...s,
                  status: 'failed',
                  durationMs: 1200,
                  logs: [
                    `An error occurred (AccessDenied) when calling CreateChangeSet: Role is not authorized to perform ${missingCfnPerm.action}.`,
                  ],
                }
              : s.id === 'cwlogs'
                ? {
                    ...s,
                    status: 'success',
                    durationMs: 800,
                    logs: [`Logged AccessDenied event to ${base.logGroupName}`],
                  }
                : s
          ),
          'cfn'
        ),
      }));
      appendLog({
        level: 'ERROR',
        source: 'CloudFormation',
        message: `AccessDenied calling CreateChangeSet: missing ${missingCfnPerm.action}.`,
        payload: { missingAction: missingCfnPerm.action, stackName: base.stackName },
      });
      setIsPipelineRunning(false);
      return;
    }

    setState((prev) => ({
      ...prev,
      stackStatus: 'UPDATE_IN_PROGRESS',
      latestChangeSet: changeSet,
    }));

    appendStackEvents([
      {
        logicalResourceId: base.stackName,
        resourceType: 'AWS::CloudFormation::Stack',
        status: 'UPDATE_IN_PROGRESS',
        reason: `Change set initiated by workflow run #${runNumber}.`,
      },
    ]);

    await sleep(600);

    if (valRes.hasBucketPolicyConflict) {
      // Mid-deploy failure & automatic rollback!
      const failureReason =
        valRes.conflictDetail ??
        'Bucket policy property conflict prevented update.';

      setState((prev) => ({
        ...prev,
        stackStatus: 'UPDATE_ROLLBACK_IN_PROGRESS',
      }));

      appendStackEvents([
        {
          logicalResourceId: base.stackName,
          resourceType: 'AWS::CloudFormation::Stack',
          status: 'UPDATE_ROLLBACK_IN_PROGRESS',
          reason: `The following resource(s) failed to update: [StaticSiteBucketPolicy].`,
        },
        {
          logicalResourceId: 'StaticSiteBucketPolicy',
          resourceType: 'AWS::S3::BucketPolicy',
          status: 'UPDATE_FAILED',
          reason: failureReason,
          isRootCause: true,
        },
      ]);

      appendLog({
        level: 'ERROR',
        source: 'CloudFormation',
        message: `StaticSiteBucketPolicy entered UPDATE_FAILED: ${failureReason}`,
        payload: {
          stackName: base.stackName,
          logicalResourceId: 'StaticSiteBucketPolicy',
          action: 'ROLLBACK_TRIGGERED',
        },
      });

      await sleep(650);

      setState((prev) => ({
        ...prev,
        stackStatus: 'UPDATE_ROLLBACK_COMPLETE',
      }));

      appendStackEvents([
        {
          logicalResourceId: base.stackName,
          resourceType: 'AWS::CloudFormation::Stack',
          status: 'UPDATE_ROLLBACK_COMPLETE',
          reason: 'Stack reverted cleanly to previous known good state. S3 website remains online.',
        },
      ]);

      appendLog({
        level: 'WARN',
        source: 'CloudFormation',
        message: `Stack ${base.stackName} finished UPDATE_ROLLBACK_COMPLETE. Production site remains online.`,
        payload: {
          stackStatus: 'UPDATE_ROLLBACK_COMPLETE',
          sitePreserved: true,
        },
      });

      elapsed += 12400;
      patchRun((r) => ({
        ...r,
        status: 'rolled_back',
        durationMs: elapsed + 900,
        summary: 'Bucket policy update failed mid-deploy; CloudFormation rolled back cleanly to previous good state.',
        steps: markRestSkipped(
          r.steps.map((s) =>
            s.id === 'cfn'
              ? {
                  ...s,
                  status: 'failed',
                  durationMs: 12400,
                  logs: [
                    'Creating change set for static-site-stack...',
                    'UPDATE_IN_PROGRESS: StaticSiteBucketPolicy',
                    `UPDATE_FAILED: StaticSiteBucketPolicy — ${failureReason}`,
                    'UPDATE_ROLLBACK_IN_PROGRESS: Reverting stack to previous template...',
                    'UPDATE_ROLLBACK_COMPLETE: Live S3 website remains online.',
                  ],
                }
              : s.id === 'cwlogs'
                ? {
                    ...s,
                    status: 'success',
                    durationMs: 900,
                    logs: [
                      `Recorded UPDATE_ROLLBACK_COMPLETE audit event in ${base.logGroupName} (${logStream})`,
                    ],
                  }
                : s
          ),
          'cfn'
        ),
      }));

      recordObservation(
        scenarioTag,
        'Entered UPDATE_ROLLBACK_COMPLETE automatically; live S3 site stayed online.',
        true
      );
      setIsPipelineRunning(false);
      return;
    }

    // Successful CloudFormation rollout
    elapsed += 8400;
    setState((prev) => ({
      ...prev,
      stackStatus: 'UPDATE_COMPLETE',
      lastGoodStackStatus: 'UPDATE_COMPLETE',
      deployedTemplate: base.files['infrastructure/static-site.yaml'],
      stackResources: prev.stackResources.map((res) => ({
        ...res,
        status: 'UPDATE_COMPLETE',
        lastUpdated: new Date().toISOString(),
      })),
    }));

    appendStackEvents([
      {
        logicalResourceId: base.stackName,
        resourceType: 'AWS::CloudFormation::Stack',
        status: 'UPDATE_COMPLETE',
        reason: `Stack updated cleanly (${changeSet.filter((c) => c.action !== 'No change').length} resource change(s)).`,
      },
    ]);

    appendLog({
      level: 'INFO',
      source: 'CloudFormation',
      message: `Stack ${base.stackName} transitioned to UPDATE_COMPLETE.`,
      payload: {
        stackName: base.stackName,
        changes: changeSet.filter((c) => c.action !== 'No change').length,
      },
    });

    patchRun((r) => ({
      ...r,
      steps: r.steps.map((s) =>
        s.id === 'cfn'
          ? {
              ...s,
              status: 'success',
              durationMs: 8400,
              logs: [
                'Change set evaluated cleanly.',
                ...changeSet.map((c) => `${c.action}: ${c.logicalId} (${c.resourceType})`),
                'Stack status: UPDATE_COMPLETE',
              ],
            }
          : s.id === 's3sync'
            ? { ...s, status: 'running' }
            : s
      ),
    }));

    // Step 5: S3 Sync
    await sleep(520);
    const missingPut = findMissingPermission(base.permissions, 's3:PutObject');
    const missingList = findMissingPermission(base.permissions, 's3:ListBucket');
    const missingDel = findMissingPermission(base.permissions, 's3:DeleteObject');
    const missingS3 = missingList ?? missingPut ?? missingDel;

    if (missingS3) {
      elapsed += 1500;
      patchRun((r) => ({
        ...r,
        status: 'failed',
        durationMs: elapsed + 800,
        summary: `S3 sync failed with AccessDenied — missing ${missingS3.action} on deployment role.`,
        steps: markRestSkipped(
          r.steps.map((s) =>
            s.id === 's3sync'
              ? {
                  ...s,
                  status: 'failed',
                  durationMs: 1500,
                  logs: [
                    `Resolved Output BucketName = ${base.bucketName}`,
                    `upload failed: site/index.html to s3://${base.bucketName}/index.html`,
                    `An error occurred (AccessDenied) when calling the ${missingS3.action.split(':')[1]} operation: User ${base.roleArn} is not authorized to perform: ${missingS3.action} on resource: ${missingS3.resource}`,
                  ],
                }
              : s.id === 'cwlogs'
                ? {
                    ...s,
                    status: 'success',
                    durationMs: 800,
                    logs: [
                      `Recorded S3 AccessDenied (${missingS3.action}) in ${base.logGroupName}`,
                    ],
                  }
                : s
          ),
          's3sync'
        ),
      }));

      appendLog({
        level: 'ERROR',
        source: 'S3Sync',
        message: `AccessDenied during aws s3 sync: missing IAM action ${missingS3.action}.`,
        payload: {
          missingAction: missingS3.action,
          resource: missingS3.resource,
          roleArn: base.roleArn,
        },
      });

      recordObservation(
        scenarioTag,
        `Sync failed with AccessDenied identifying missing ${missingS3.action}.`,
        true
      );
      setIsPipelineRunning(false);
      return;
    }

    // Successful S3 upload with real versioning
    const nextHtml = base.files['site/index.html'];
    const nextCss = base.files['site/styles.css'];
    const nowIso = new Date().toISOString();
    const versionSuffix = String(runNumber).padStart(4, '0');

    setState((prev) => ({
      ...prev,
      deployedSiteHtml: nextHtml,
      deployedSiteCss: nextCss,
      s3Objects: prev.s3Objects.map((obj) => {
        const content = obj.key === 'index.html' ? nextHtml : nextCss;
        const etag = generateEtag(content);
        const newVer = {
          versionId: `vId-9f4a2b1c-${versionSuffix}${obj.key === 'index.html' ? 'h' : 'c'}`,
          content,
          sizeBytes: content.length,
          etag,
          lastModified: nowIso,
          commitSha,
          isLatest: true,
        };
        return {
          ...obj,
          sizeBytes: content.length,
          etag,
          lastModified: nowIso,
          versions: [
            newVer,
            ...obj.versions.map((v) => ({ ...v, isLatest: false })),
          ],
        };
      }),
    }));

    elapsed += 2800;
    appendLog({
      level: 'INFO',
      source: 'S3Sync',
      message: `Synced 2 objects (index.html, styles.css) to s3://${base.bucketName}/`,
      payload: {
        bucket: base.bucketName,
        commitSha,
        uploadedBytes: nextHtml.length + nextCss.length,
        websiteUrl: WEBSITE_URL,
      },
    });

    patchRun((r) => ({
      ...r,
      steps: r.steps.map((s) =>
        s.id === 's3sync'
          ? {
              ...s,
              status: 'success',
              durationMs: 2800,
              logs: [
                `Resolved Output BucketName = ${base.bucketName}`,
                `upload: site/index.html to s3://${base.bucketName}/index.html`,
                `upload: site/styles.css to s3://${base.bucketName}/styles.css`,
                `Live S3 endpoint updated: ${WEBSITE_URL}`,
              ],
            }
          : s.id === 'cwlogs'
            ? { ...s, status: 'running' }
            : s
      ),
    }));

    // Step 6: CloudWatch Audit Log
    await sleep(360);
    const missingCw = findMissingPermission(base.permissions, 'logs:PutLogEvents');
    elapsed += 950;

    if (missingCw) {
      patchRun((r) => ({
        ...r,
        status: 'success',
        durationMs: elapsed,
        summary: 'Site deployed cleanly, though CloudWatch log write was denied (missing logs:PutLogEvents).',
        steps: r.steps.map((s) =>
          s.id === 'cwlogs'
            ? {
                ...s,
                status: 'failed',
                durationMs: 950,
                logs: [`WARNING AccessDenied: missing ${missingCw.action}. Deployment succeeded.`],
              }
            : s
        ),
      }));
    } else {
      appendLog({
        level: 'INFO',
        source: 'PipelineAudit',
        message: `Deployment #${runNumber} completed cleanly. S3 website serves commit ${commitSha}.`,
        payload: {
          runNumber,
          commitSha,
          branch: base.branch,
          stackStatus: 'UPDATE_COMPLETE',
          websiteUrl: WEBSITE_URL,
        },
      });

      patchRun((r) => ({
        ...r,
        status: 'success',
        durationMs: elapsed,
        summary: `Validated template, updated stack, and synced S3 website (commit ${commitSha}).`,
        steps: r.steps.map((s) =>
          s.id === 'cwlogs'
            ? {
                ...s,
                status: 'success',
                durationMs: 950,
                logs: [
                  `Appended audit payload to ${base.logGroupName} (${logStream})`,
                  'Retention policy: 14 days',
                ],
              }
            : s
        ),
      }));
    }

    recordObservation(
      scenarioTag,
      `Stack UPDATE_COMPLETE & live S3 website updated to commit ${commitSha}.`,
      true
    );
    setIsPipelineRunning(false);
  };

  const handleRunScenario = (scenarioId: ScenarioId) => {
    if (isPipelineRunning) return;
    setActiveView('github');

    const cleanPermissions = stateRef.current.permissions.map((p) => ({
      ...p,
      enabled: true,
    }));

    if (scenarioId === 'normal-deploy') {
      const nextVer = `v1.${stateRef.current.nextRunNumber}.0`;
      const updatedHtml = INITIAL_INDEX_HTML
        .replace('v1.0.0 (baseline)', `${nextVer} (live run #${stateRef.current.nextRunNumber})`)
        .replace('Northstar Cloud Docs — v1.0.0', `Northstar Cloud Docs — ${nextVer}`)
        .replace(
          'Northstar Status &amp; Release Portal',
          `Northstar Release ${nextVer} Live on S3`
        );

      executePipeline(
        `feat(site): publish release ${nextVer}`,
        {
          branch: 'main',
          trustPolicyJson: INITIAL_TRUST_POLICY_JSON,
          permissions: cleanPermissions,
          files: {
            ...stateRef.current.files,
            'infrastructure/static-site.yaml': INITIAL_CFN_TEMPLATE,
            '.github/workflows/deploy.yml': INITIAL_WORKFLOW_YML,
            'site/index.html': updatedHtml,
          },
        },
        scenarioId
      );
    } else if (scenarioId === 'invalid-template') {
      const brokenYaml = INITIAL_CFN_TEMPLATE.replace(
        'Type: AWS::S3::Bucket\n',
        'Typ: AWS::S3::Bucket\n'
      );
      executePipeline(
        'test: invalid CloudFormation syntax typo',
        {
          branch: 'main',
          trustPolicyJson: INITIAL_TRUST_POLICY_JSON,
          permissions: cleanPermissions,
          files: {
            ...stateRef.current.files,
            'infrastructure/static-site.yaml': brokenYaml,
            '.github/workflows/deploy.yml': INITIAL_WORKFLOW_YML,
          },
        },
        scenarioId
      );
    } else if (scenarioId === 'rollback-conflict') {
      const conflictYaml = INITIAL_CFN_TEMPLATE.replace(
        'BlockPublicPolicy: false',
        'BlockPublicPolicy: true'
      );
      executePipeline(
        'test: conflicting BlockPublicPolicy triggers rollback',
        {
          branch: 'main',
          trustPolicyJson: INITIAL_TRUST_POLICY_JSON,
          permissions: cleanPermissions,
          files: {
            ...stateRef.current.files,
            'infrastructure/static-site.yaml': conflictYaml,
            '.github/workflows/deploy.yml': INITIAL_WORKFLOW_YML,
          },
        },
        scenarioId
      );
    } else if (scenarioId === 'iam-denied') {
      const deniedPermissions = stateRef.current.permissions.map((p) => ({
        ...p,
        enabled: p.action === 's3:PutObject' ? false : true,
      }));
      executePipeline(
        'test: sync site without s3:PutObject permission',
        {
          branch: 'main',
          trustPolicyJson: INITIAL_TRUST_POLICY_JSON,
          permissions: deniedPermissions,
          files: {
            ...stateRef.current.files,
            'infrastructure/static-site.yaml': INITIAL_CFN_TEMPLATE,
            '.github/workflows/deploy.yml': INITIAL_WORKFLOW_YML,
          },
        },
        scenarioId
      );
    } else if (scenarioId === 'oidc-failed') {
      const mismatchedTrust = JSON.stringify(
        {
          Version: '2012-10-17',
          Statement: [
            {
              Sid: 'GitHubActionsOIDCTrust',
              Effect: 'Allow',
              Principal: {
                Federated: `arn:aws:iam::${stateRef.current.accountId}:oidc-provider/${stateRef.current.oidcProviderUrl}`,
              },
              Action: 'sts:AssumeRoleWithWebIdentity',
              Condition: {
                StringEquals: {
                  [`${stateRef.current.oidcProviderUrl}:aud`]: 'sts.amazonaws.com',
                  [`${stateRef.current.oidcProviderUrl}:sub`]: `repo:${stateRef.current.repoFullName}:ref:refs/heads/release-only`,
                },
              },
            },
          ],
        },
        null,
        2
      );
      executePipeline(
        'test: OIDC trust sub condition mismatch',
        {
          branch: 'main',
          trustPolicyJson: mismatchedTrust,
          permissions: cleanPermissions,
          files: {
            ...stateRef.current.files,
            'infrastructure/static-site.yaml': INITIAL_CFN_TEMPLATE,
            '.github/workflows/deploy.yml': INITIAL_WORKFLOW_YML,
          },
        },
        scenarioId
      );
    }
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6 p-4">
        <button
          type="button"
          onClick={() => navigate('overview')}
          className="flex w-full items-center gap-2.5 px-2 text-left cursor-pointer"
        >
          <span className="font-display text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
            CI/CD Pipeline
          </span>
        </button>

        <nav aria-label="Primary AWS console navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-blue-700' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-slate-200 p-4">
        <div className="space-y-1 px-2 text-[11px] text-slate-500">
          <p className="font-mono text-slate-700 tabular-nums">Account {state.accountId}</p>
          <p className="font-mono">Region {state.region}</p>
        </div>
        <button
          type="button"
          disabled={isPipelineRunning}
          onClick={handleResetLab}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset lab to baseline
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F8FA] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[248px] shrink-0 border-r border-slate-200 bg-white lg:block lg:sticky lg:top-0 lg:h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-[264px] bg-white shadow-xl">
            <div className="flex items-center justify-end border-b border-slate-200 p-2">
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="h-[calc(100%-49px)] overflow-y-auto">
              {renderSidebarContent()}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0 truncate">
              <span className="hidden sm:inline whitespace-nowrap">AWS Console</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <span className="hidden md:inline font-mono whitespace-nowrap">
                {state.stackName}
              </span>
              <span className="hidden md:inline text-slate-300" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate whitespace-nowrap">
                {VIEW_LABELS[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden font-mono text-xs text-slate-500 sm:inline whitespace-nowrap tabular-nums">
              {state.region} · {state.branch}
            </span>
            <button
              type="button"
              disabled={isPipelineRunning}
              onClick={() => {
                setActiveView('github');
                executePipeline('chore: push changes to trigger CI/CD pipeline');
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" />
              {isPipelineRunning ? 'Running…' : 'Push & deploy'}
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          {activeView === 'overview' && (
            <OverviewView
              state={state}
              isPipelineRunning={isPipelineRunning}
              onNavigate={navigate}
              onRunScenario={handleRunScenario}
            />
          )}

          {activeView === 'github' && (
            <GitHubActionsView
              state={state}
              isPipelineRunning={isPipelineRunning}
              activeTab={githubTab}
              onChangeTab={setGithubTab}
              onUpdateFile={handleUpdateFile}
              onChangeBranch={handleChangeBranch}
              onCommitAndPush={(msg, tag) => executePipeline(msg, undefined, tag)}
              onNavigate={navigate}
              selectedRunId={selectedRunId}
              onSelectRun={setSelectedRunId}
            />
          )}

          {activeView === 'iam' && (
            <IamOidcView
              state={state}
              isPipelineRunning={isPipelineRunning}
              onUpdateTrustPolicy={handleUpdateTrustPolicy}
              onTogglePermission={handleTogglePermission}
              onChangeBranch={handleChangeBranch}
              onRunPipeline={() => {
                setActiveView('github');
                executePipeline('test: verify IAM OIDC role policy');
              }}
            />
          )}

          {activeView === 'cloudformation' && (
            <CloudFormationView state={state} onNavigate={navigate} />
          )}

          {activeView === 's3' && <S3ConsoleView state={state} />}

          {activeView === 'cloudwatch' && <CloudWatchView state={state} />}

          {activeView === 'scenarios' && (
            <TestScenariosView
              state={state}
              isPipelineRunning={isPipelineRunning}
              onRunScenario={handleRunScenario}
              onNavigate={navigate}
            />
          )}
        </main>
      </div>
    </div>
  );
}
