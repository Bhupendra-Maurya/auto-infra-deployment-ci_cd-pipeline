export type NavView =
  | 'overview'
  | 'github'
  | 'iam'
  | 'cloudformation'
  | 's3'
  | 'cloudwatch'
  | 'scenarios';

export type RepoFilePath =
  | 'site/index.html'
  | 'site/styles.css'
  | 'infrastructure/static-site.yaml'
  | '.github/workflows/deploy.yml'
  | 'terraform/main.tf';

export type StackStatus =
  | 'CREATE_COMPLETE'
  | 'UPDATE_IN_PROGRESS'
  | 'UPDATE_COMPLETE'
  | 'UPDATE_ROLLBACK_IN_PROGRESS'
  | 'UPDATE_ROLLBACK_COMPLETE';

export type StepStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped';

export interface PipelineStep {
  id: string;
  name: string;
  command: string;
  status: StepStatus;
  durationMs: number;
  logs: string[];
}

export interface PipelineRun {
  id: string;
  number: number;
  commitSha: string;
  commitMessage: string;
  branch: string;
  actor: string;
  startedAt: string;
  durationMs: number;
  status: 'running' | 'success' | 'failed' | 'rolled_back';
  scenarioTag?: ScenarioId;
  summary: string;
  steps: PipelineStep[];
  changedFiles: RepoFilePath[];
}

export interface StackEvent {
  id: string;
  timestamp: string;
  logicalResourceId: string;
  resourceType: string;
  status:
    | 'CREATE_IN_PROGRESS'
    | 'CREATE_COMPLETE'
    | 'UPDATE_IN_PROGRESS'
    | 'UPDATE_COMPLETE'
    | 'UPDATE_FAILED'
    | 'UPDATE_ROLLBACK_IN_PROGRESS'
    | 'UPDATE_ROLLBACK_COMPLETE_CLEANUP_IN_PROGRESS'
    | 'UPDATE_ROLLBACK_COMPLETE';
  reason: string;
  runNumber: number;
  isRootCause?: boolean;
}

export interface StackResource {
  logicalId: string;
  physicalId: string;
  type: string;
  status: 'CREATE_COMPLETE' | 'UPDATE_COMPLETE' | 'UPDATE_ROLLBACK_COMPLETE';
  lastUpdated: string;
}

export interface StackOutput {
  key: string;
  value: string;
  description: string;
  exportName: string;
}

export interface ChangeSetEntry {
  action: 'Modify' | 'Add' | 'Remove' | 'No change';
  logicalId: string;
  resourceType: string;
  replacement: 'False' | 'True' | 'Conditional' | '—';
  detail: string;
}

export interface S3ObjectVersion {
  versionId: string;
  content: string;
  sizeBytes: number;
  etag: string;
  lastModified: string;
  commitSha: string;
  isLatest: boolean;
}

export interface S3Object {
  key: string;
  contentType: string;
  sizeBytes: number;
  etag: string;
  lastModified: string;
  versions: S3ObjectVersion[];
}

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface CloudWatchLogEvent {
  id: string;
  timestamp: string;
  logStream: string;
  runNumber: number;
  level: LogLevel;
  source: 'GitHubActions' | 'STS-OIDC' | 'CloudFormation' | 'S3Sync' | 'PipelineAudit';
  message: string;
  payload: Record<string, string | number | boolean | null>;
}

export interface IamPermissionItem {
  id: string;
  sid: string;
  action: string;
  resource: string;
  description: string;
  enabled: boolean;
  requiredForStep: string;
}

export type ScenarioId =
  | 'normal-deploy'
  | 'invalid-template'
  | 'rollback-conflict'
  | 'iam-denied'
  | 'oidc-failed';

export interface ScenarioObservation {
  scenarioId: ScenarioId;
  lastTestedAt: string;
  runNumber: number;
  observedOutcome: string;
  passedExpectation: boolean;
}

export interface SimulationState {
  accountId: string;
  region: string;
  repoFullName: string;
  branch: string;
  bucketName: string;
  stackName: string;
  logGroupName: string;
  roleArn: string;
  oidcProviderUrl: string;
  files: Record<RepoFilePath, string>;
  deployedTemplate: string;
  deployedSiteHtml: string;
  deployedSiteCss: string;
  deployedBucketPolicy: string;
  trustPolicyJson: string;
  permissions: IamPermissionItem[];
  stackStatus: StackStatus;
  lastGoodStackStatus: 'CREATE_COMPLETE' | 'UPDATE_COMPLETE';
  stackEvents: StackEvent[];
  stackResources: StackResource[];
  stackOutputs: StackOutput[];
  latestChangeSet: ChangeSetEntry[];
  s3Objects: S3Object[];
  logs: CloudWatchLogEvent[];
  runs: PipelineRun[];
  scenarioObservations: Partial<Record<ScenarioId, ScenarioObservation>>;
  nextRunNumber: number;
}
