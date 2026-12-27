import { IamPermissionItem, RepoFilePath, SimulationState } from '../types/pipeline';

export const ACCOUNT_ID = '482910348821';
export const REGION = 'us-east-1';
export const REPO_FULL_NAME = 'bhupendra-dev/aws-cicd-static-site';
export const STACK_NAME = 'static-site-stack';
export const BUCKET_NAME = `static-site-prod-${ACCOUNT_ID}-${REGION}`;
export const LOG_GROUP_NAME = '/aws/cicd/static-site-pipeline';
export const ROLE_NAME = 'github-actions-static-site-role';
export const ROLE_ARN = `arn:aws:iam::${ACCOUNT_ID}:role/${ROLE_NAME}`;
export const OIDC_PROVIDER_URL = 'token.actions.githubusercontent.com';
export const WEBSITE_URL = `http://${BUCKET_NAME}.s3-website-${REGION}.amazonaws.com`;

export const INITIAL_INDEX_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Northstar Cloud Docs — v1.0.0</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <main class="shell">
    <p class="kicker">Served via Amazon S3 Static Website Hosting</p>
    <h1>Northstar Status &amp; Release Portal</h1>
    <p class="lead">
      Automated deployment managed through GitHub Actions, IAM OIDC federation,
      and AWS CloudFormation with zero static access keys.
    </p>

    <div class="meta-grid">
      <div class="meta-item">
        <span class="label">Release Version</span>
        <span class="value">v1.0.0 (baseline)</span>
      </div>
      <div class="meta-item">
        <span class="label">Stack Region</span>
        <span class="value">us-east-1</span>
      </div>
      <div class="meta-item">
        <span class="label">Auth Method</span>
        <span class="value">IAM OIDC / STS</span>
      </div>
      <div class="meta-item">
        <span class="label">Rollback Mode</span>
        <span class="value">Automatic</span>
      </div>
    </div>

    <div class="notice">
      Edit <code>site/index.html</code> in the GitHub &amp; Actions view, commit,
      and push to <code>main</code> to watch this live S3 website update automatically.
    </div>
  </main>
</body>
</html>
`;

export const INITIAL_STYLES_CSS = `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #f8fafc;
  color: #0f172a;
  padding: 36px 24px;
  line-height: 1.55;
}

.shell {
  max-width: 680px;
  margin: 0 auto;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 32px;
}

.kicker {
  font-size: 12px;
  font-weight: 600;
  color: #1d4ed8;
  margin-bottom: 10px;
}

h1 {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #0f172a;
  margin-bottom: 12px;
}

.lead {
  font-size: 14px;
  color: #475569;
  margin-bottom: 24px;
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 16px 0;
  border-top: 1px solid #e2e8f0;
  border-bottom: 1px solid #e2e8f0;
  margin-bottom: 20px;
}

.meta-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.label {
  font-size: 11px;
  color: #64748b;
}

.value {
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.notice {
  font-size: 13px;
  color: #334155;
  background: #f1f5f9;
  padding: 12px 14px;
  border-radius: 6px;
}

code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  background: #e2e8f0;
  padding: 1px 5px;
  border-radius: 4px;
}
`;

export const INITIAL_CFN_TEMPLATE = `AWSTemplateFormatVersion: '2010-09-09'
Description: Static website hosting stack with S3 and CloudWatch Logs

Parameters:
  EnvironmentName:
    Type: String
    Default: prod
    AllowedValues: [dev, staging, prod]
  LogRetentionDays:
    Type: Number
    Default: 14

Resources:
  StaticSiteBucket:
    Type: AWS::S3::Bucket
    Properties:
      BucketName: static-site-prod-482910348821-us-east-1
      VersioningConfiguration:
        Status: Enabled
      WebsiteConfiguration:
        IndexDocument: index.html
        ErrorDocument: index.html
      PublicAccessBlockConfiguration:
        BlockPublicAcls: false
        BlockPublicPolicy: false
        IgnorePublicAcls: false
        RestrictPublicBuckets: false

  StaticSiteBucketPolicy:
    Type: AWS::S3::BucketPolicy
    Properties:
      Bucket: !Ref StaticSiteBucket
      PolicyDocument:
        Version: '2012-10-17'
        Statement:
          - Sid: PublicReadGetObject
            Effect: Allow
            Principal: '*'
            Action: s3:GetObject
            Resource: !Sub '\${StaticSiteBucket.Arn}/*'

  PipelineLogGroup:
    Type: AWS::Logs::LogGroup
    Properties:
      LogGroupName: /aws/cicd/static-site-pipeline
      RetentionInDays: !Ref LogRetentionDays

Outputs:
  BucketName:
    Description: Name of the S3 static website bucket
    Value: !Ref StaticSiteBucket
  WebsiteURL:
    Description: Public S3 static website endpoint
    Value: !GetAtt StaticSiteBucket.WebsiteURL
  LogGroupName:
    Description: CloudWatch Logs group for deployment audit trail
    Value: !Ref PipelineLogGroup
`;

export const INITIAL_WORKFLOW_YML = `name: Deploy Static Site to AWS

on:
  push:
    branches:
      - main

permissions:
  id-token: write
  contents: read

env:
  AWS_REGION: us-east-1
  STACK_NAME: static-site-stack
  LOG_GROUP: /aws/cicd/static-site-pipeline

jobs:
  validate-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Validate CloudFormation template
        run: |
          aws cloudformation validate-template \\
            --template-body file://infrastructure/static-site.yaml

      - name: Configure AWS credentials (OIDC)
        uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::482910348821:role/github-actions-static-site-role
          aws-region: \${{ env.AWS_REGION }}

      - name: Deploy CloudFormation stack
        run: |
          aws cloudformation deploy \\
            --stack-name \${{ env.STACK_NAME }} \\
            --template-file infrastructure/static-site.yaml \\
            --capabilities CAPABILITY_IAM \\
            --no-fail-on-empty-changeset

      - name: Sync static website assets to S3
        run: |
          BUCKET=\$(aws cloudformation describe-stacks \\
            --stack-name \${{ env.STACK_NAME }} \\
            --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" \\
            --output text)
          aws s3 sync ./site s3://\$BUCKET/ --delete

      - name: Write deployment audit log to CloudWatch
        if: always()
        run: |
          aws logs put-log-events \\
            --log-group-name \${{ env.LOG_GROUP }} \\
            --log-stream-name deploy-\${{ github.run_number }}
`;

export const INITIAL_TERRAFORM_TF = `# Documented Alternative: Terraform Implementation
# Equivalent infrastructure for teams standardizing on multi-cloud state workflows.

terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.40"
    }
  }
  backend "s3" {
    bucket         = "tfstate-cicd-482910348821-us-east-1"
    key            = "static-site/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "terraform-state-locks"
    encrypt        = true
  }
}

provider "aws" {
  region = "us-east-1"
}

resource "aws_s3_bucket" "static_site" {
  bucket = "static-site-prod-482910348821-us-east-1"
}

resource "aws_s3_bucket_versioning" "static_site" {
  bucket = aws_s3_bucket.static_site.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_website_configuration" "static_site" {
  bucket = aws_s3_bucket.static_site.id
  index_document { suffix = "index.html" }
  error_document { key = "index.html" }
}

resource "aws_cloudwatch_log_group" "pipeline" {
  name              = "/aws/cicd/static-site-pipeline"
  retention_in_days = 14
}

output "website_url" {
  value = aws_s3_bucket_website_configuration.static_site.website_endpoint
}
`;

export const INITIAL_TRUST_POLICY_JSON = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'GitHubActionsOIDCTrust',
        Effect: 'Allow',
        Principal: {
          Federated: `arn:aws:iam::${ACCOUNT_ID}:oidc-provider/${OIDC_PROVIDER_URL}`,
        },
        Action: 'sts:AssumeRoleWithWebIdentity',
        Condition: {
          StringEquals: {
            [`${OIDC_PROVIDER_URL}:aud`]: 'sts.amazonaws.com',
            [`${OIDC_PROVIDER_URL}:sub`]: `repo:${REPO_FULL_NAME}:ref:refs/heads/main`,
          },
        },
      },
    ],
  },
  null,
  2
);

export const INITIAL_PERMISSIONS: IamPermissionItem[] = [
  {
    id: 'cfn-validate',
    sid: 'CloudFormationValidate',
    action: 'cloudformation:ValidateTemplate',
    resource: '*',
    description: 'Allows CI pre-flight syntax checks against AWS CloudFormation parser.',
    enabled: true,
    requiredForStep: 'Validate CloudFormation template',
  },
  {
    id: 'cfn-deploy',
    sid: 'CloudFormationStackLifecycle',
    action: 'cloudformation:CreateChangeSet',
    resource: `arn:aws:cloudformation:${REGION}:${ACCOUNT_ID}:stack/${STACK_NAME}/*`,
    description: 'Creates, executes, and rolls back the static-site-stack deployment.',
    enabled: true,
    requiredForStep: 'Deploy CloudFormation stack',
  },
  {
    id: 's3-list',
    sid: 'S3ListWebsiteBucket',
    action: 's3:ListBucket',
    resource: `arn:aws:s3:::${BUCKET_NAME}`,
    description: 'Lists existing keys during aws s3 sync --delete diff calculation.',
    enabled: true,
    requiredForStep: 'Sync static website assets to S3',
  },
  {
    id: 's3-put',
    sid: 'S3WriteStaticObjects',
    action: 's3:PutObject',
    resource: `arn:aws:s3:::${BUCKET_NAME}/*`,
    description: 'Uploads updated HTML, CSS, and JS files to the S3 website bucket.',
    enabled: true,
    requiredForStep: 'Sync static website assets to S3',
  },
  {
    id: 's3-delete',
    sid: 'S3DeleteStaleObjects',
    action: 's3:DeleteObject',
    resource: `arn:aws:s3:::${BUCKET_NAME}/*`,
    description: 'Removes stale files when syncing with the --delete flag.',
    enabled: true,
    requiredForStep: 'Sync static website assets to S3',
  },
  {
    id: 'cw-logs',
    sid: 'CloudWatchAuditLogging',
    action: 'logs:PutLogEvents',
    resource: `arn:aws:logs:${REGION}:${ACCOUNT_ID}:log-group:${LOG_GROUP_NAME}:*`,
    description: 'Appends deployment status and error telemetry to CloudWatch Logs.',
    enabled: true,
    requiredForStep: 'Write deployment audit log to CloudWatch',
  },
];

export const INITIAL_BUCKET_POLICY_JSON = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'PublicReadGetObject',
        Effect: 'Allow',
        Principal: '*',
        Action: 's3:GetObject',
        Resource: `arn:aws:s3:::${BUCKET_NAME}/*`,
      },
    ],
  },
  null,
  2
);

export const INITIAL_FILES: Record<RepoFilePath, string> = {
  'site/index.html': INITIAL_INDEX_HTML,
  'site/styles.css': INITIAL_STYLES_CSS,
  'infrastructure/static-site.yaml': INITIAL_CFN_TEMPLATE,
  '.github/workflows/deploy.yml': INITIAL_WORKFLOW_YML,
  'terraform/main.tf': INITIAL_TERRAFORM_TF,
};

export function createInitialState(): SimulationState {
  const baselineTime = '2026-12-27T05:14:22.000Z';
  const baselineSha = '8f3c21a';

  return {
    accountId: ACCOUNT_ID,
    region: REGION,
    repoFullName: REPO_FULL_NAME,
    branch: 'main',
    bucketName: BUCKET_NAME,
    stackName: STACK_NAME,
    logGroupName: LOG_GROUP_NAME,
    roleArn: ROLE_ARN,
    oidcProviderUrl: OIDC_PROVIDER_URL,
    files: { ...INITIAL_FILES },
    deployedTemplate: INITIAL_CFN_TEMPLATE,
    deployedSiteHtml: INITIAL_INDEX_HTML,
    deployedSiteCss: INITIAL_STYLES_CSS,
    deployedBucketPolicy: INITIAL_BUCKET_POLICY_JSON,
    trustPolicyJson: INITIAL_TRUST_POLICY_JSON,
    permissions: INITIAL_PERMISSIONS.map((p) => ({ ...p })),
    stackStatus: 'CREATE_COMPLETE',
    lastGoodStackStatus: 'CREATE_COMPLETE',
    stackEvents: [
      {
        id: 'evt-init-6',
        timestamp: '2026-12-27T05:14:48.000Z',
        logicalResourceId: STACK_NAME,
        resourceType: 'AWS::CloudFormation::Stack',
        status: 'CREATE_COMPLETE',
        reason: 'All stack resources created cleanly.',
        runNumber: 1,
      },
      {
        id: 'evt-init-5',
        timestamp: '2026-12-27T05:14:44.000Z',
        logicalResourceId: 'StaticSiteBucketPolicy',
        resourceType: 'AWS::S3::BucketPolicy',
        status: 'CREATE_COMPLETE',
        reason: 'Bucket policy applied (PublicReadGetObject).',
        runNumber: 1,
      },
      {
        id: 'evt-init-4',
        timestamp: '2026-12-27T05:14:38.000Z',
        logicalResourceId: 'StaticSiteBucketPolicy',
        resourceType: 'AWS::S3::BucketPolicy',
        status: 'CREATE_IN_PROGRESS',
        reason: 'Resource creation initiated.',
        runNumber: 1,
      },
      {
        id: 'evt-init-3',
        timestamp: '2026-12-27T05:14:35.000Z',
        logicalResourceId: 'PipelineLogGroup',
        resourceType: 'AWS::Logs::LogGroup',
        status: 'CREATE_COMPLETE',
        reason: 'Retention set to 14 days.',
        runNumber: 1,
      },
      {
        id: 'evt-init-2',
        timestamp: '2026-12-27T05:14:31.000Z',
        logicalResourceId: 'StaticSiteBucket',
        resourceType: 'AWS::S3::Bucket',
        status: 'CREATE_COMPLETE',
        reason: 'Versioning and static website hosting enabled.',
        runNumber: 1,
      },
      {
        id: 'evt-init-1',
        timestamp: '2026-12-27T05:14:22.000Z',
        logicalResourceId: STACK_NAME,
        resourceType: 'AWS::CloudFormation::Stack',
        status: 'CREATE_IN_PROGRESS',
        reason: 'User initiated via GitHub Actions OIDC role.',
        runNumber: 1,
      },
    ],
    stackResources: [
      {
        logicalId: 'StaticSiteBucket',
        physicalId: BUCKET_NAME,
        type: 'AWS::S3::Bucket',
        status: 'CREATE_COMPLETE',
        lastUpdated: '2026-12-27T05:14:31.000Z',
      },
      {
        logicalId: 'StaticSiteBucketPolicy',
        physicalId: `${BUCKET_NAME}-policy`,
        type: 'AWS::S3::BucketPolicy',
        status: 'CREATE_COMPLETE',
        lastUpdated: '2026-12-27T05:14:44.000Z',
      },
      {
        logicalId: 'PipelineLogGroup',
        physicalId: LOG_GROUP_NAME,
        type: 'AWS::Logs::LogGroup',
        status: 'CREATE_COMPLETE',
        lastUpdated: '2026-12-27T05:14:35.000Z',
      },
    ],
    stackOutputs: [
      {
        key: 'BucketName',
        value: BUCKET_NAME,
        description: 'Name of the S3 static website bucket',
        exportName: `${STACK_NAME}-BucketName`,
      },
      {
        key: 'WebsiteURL',
        value: WEBSITE_URL,
        description: 'Public S3 static website endpoint',
        exportName: `${STACK_NAME}-WebsiteURL`,
      },
      {
        key: 'LogGroupName',
        value: LOG_GROUP_NAME,
        description: 'CloudWatch Logs group for deployment audit trail',
        exportName: `${STACK_NAME}-LogGroupName`,
      },
    ],
    latestChangeSet: [
      {
        action: 'Add',
        logicalId: 'StaticSiteBucket',
        resourceType: 'AWS::S3::Bucket',
        replacement: '—',
        detail: 'Initial bucket provisioning with versioning enabled',
      },
      {
        action: 'Add',
        logicalId: 'StaticSiteBucketPolicy',
        resourceType: 'AWS::S3::BucketPolicy',
        replacement: '—',
        detail: 'Allow public s3:GetObject on website objects',
      },
      {
        action: 'Add',
        logicalId: 'PipelineLogGroup',
        resourceType: 'AWS::Logs::LogGroup',
        replacement: '—',
        detail: 'Create log group with 14-day retention policy',
      },
    ],
    s3Objects: [
      {
        key: 'index.html',
        contentType: 'text/html',
        sizeBytes: INITIAL_INDEX_HTML.length,
        etag: '"d41d8cd98f00b204e9800998ecf8427e"',
        lastModified: '2026-12-27T05:14:52.000Z',
        versions: [
          {
            versionId: 'vId-9f4a2b1c-0001',
            content: INITIAL_INDEX_HTML,
            sizeBytes: INITIAL_INDEX_HTML.length,
            etag: '"d41d8cd98f00b204e9800998ecf8427e"',
            lastModified: '2026-12-27T05:14:52.000Z',
            commitSha: baselineSha,
            isLatest: true,
          },
        ],
      },
      {
        key: 'styles.css',
        contentType: 'text/css',
        sizeBytes: INITIAL_STYLES_CSS.length,
        etag: '"7e82a10bc9823d04f1e28a112349bc01"',
        lastModified: '2026-12-27T05:14:53.000Z',
        versions: [
          {
            versionId: 'vId-9f4a2b1c-0002',
            content: INITIAL_STYLES_CSS,
            sizeBytes: INITIAL_STYLES_CSS.length,
            etag: '"7e82a10bc9823d04f1e28a112349bc01"',
            lastModified: '2026-12-27T05:14:53.000Z',
            commitSha: baselineSha,
            isLatest: true,
          },
        ],
      },
    ],
    logs: [
      {
        id: 'log-init-4',
        timestamp: '2026-12-27T05:14:55.000Z',
        logStream: 'deploy-1',
        runNumber: 1,
        level: 'INFO',
        source: 'PipelineAudit',
        message: 'Deployment #1 completed. Stack static-site-stack is CREATE_COMPLETE and S3 website is live.',
        payload: {
          runNumber: 1,
          commitSha: baselineSha,
          branch: 'main',
          stackStatus: 'CREATE_COMPLETE',
          websiteUrl: WEBSITE_URL,
          objectsSynced: 2,
        },
      },
      {
        id: 'log-init-3',
        timestamp: '2026-12-27T05:14:53.000Z',
        logStream: 'deploy-1',
        runNumber: 1,
        level: 'INFO',
        source: 'S3Sync',
        message: `Synced 2 files (index.html, styles.css) to s3://${BUCKET_NAME}/`,
        payload: {
          command: `aws s3 sync ./site s3://${BUCKET_NAME}/ --delete`,
          uploadedBytes: INITIAL_INDEX_HTML.length + INITIAL_STYLES_CSS.length,
          deletedObjects: 0,
        },
      },
      {
        id: 'log-init-2',
        timestamp: '2026-12-27T05:14:48.000Z',
        logStream: 'deploy-1',
        runNumber: 1,
        level: 'INFO',
        source: 'CloudFormation',
        message: 'Stack static-site-stack transitioned from CREATE_IN_PROGRESS to CREATE_COMPLETE.',
        payload: {
          stackName: STACK_NAME,
          resourcesCreated: 3,
          durationSeconds: 26,
        },
      },
      {
        id: 'log-init-1',
        timestamp: '2026-12-27T05:14:21.000Z',
        logStream: 'deploy-1',
        runNumber: 1,
        level: 'INFO',
        source: 'STS-OIDC',
        message: `Assumed role ${ROLE_NAME} via GitHub OIDC web identity token (TTL 3600s).`,
        payload: {
          sub: `repo:${REPO_FULL_NAME}:ref:refs/heads/main`,
          aud: 'sts.amazonaws.com',
          assumedRoleArn: ROLE_ARN,
        },
      },
    ],
    runs: [
      {
        id: 'run-1',
        number: 1,
        commitSha: baselineSha,
        commitMessage: 'feat: initial static site stack and OIDC pipeline',
        branch: 'main',
        actor: 'bhupendra-dev',
        startedAt: baselineTime,
        durationMs: 34200,
        status: 'success',
        summary: 'Validated template, created 3 stack resources, synced 2 S3 objects.',
        changedFiles: [
          'infrastructure/static-site.yaml',
          '.github/workflows/deploy.yml',
          'site/index.html',
          'site/styles.css',
        ],
        steps: [
          {
            id: 'checkout',
            name: 'Checkout repository',
            command: 'actions/checkout@v4',
            status: 'success',
            durationMs: 1400,
            logs: [
              `Fetching ${REPO_FULL_NAME} (refs/heads/main)`,
              `Checked out commit ${baselineSha}: feat: initial static site stack and OIDC pipeline`,
            ],
          },
          {
            id: 'validate',
            name: 'Validate CloudFormation template',
            command: 'aws cloudformation validate-template --template-body file://infrastructure/static-site.yaml',
            status: 'success',
            durationMs: 2800,
            logs: [
              'Parsing YAML syntax and CloudFormation intrinsic functions...',
              'Parameters detected: EnvironmentName, LogRetentionDays',
              'Validation succeeded: 0 errors, 0 warnings.',
            ],
          },
          {
            id: 'oidc',
            name: 'Configure AWS credentials (OIDC)',
            command: 'sts:AssumeRoleWithWebIdentity',
            status: 'success',
            durationMs: 1900,
            logs: [
              'Detected permissions: id-token: write',
              `Requesting JWT from ${OIDC_PROVIDER_URL} (aud: sts.amazonaws.com)`,
              `Claim sub matched trust policy: repo:${REPO_FULL_NAME}:ref:refs/heads/main`,
              `Issued temporary STS credentials for ${ROLE_ARN} (expires in 3600s)`,
            ],
          },
          {
            id: 'cfn',
            name: 'Deploy CloudFormation stack',
            command: `aws cloudformation deploy --stack-name ${STACK_NAME}`,
            status: 'success',
            durationMs: 24100,
            logs: [
              'Creating change set for static-site-stack...',
              'Adding AWS::S3::Bucket (StaticSiteBucket)',
              'Adding AWS::Logs::LogGroup (PipelineLogGroup)',
              'Adding AWS::S3::BucketPolicy (StaticSiteBucketPolicy)',
              'Stack status: CREATE_COMPLETE',
            ],
          },
          {
            id: 's3sync',
            name: 'Sync static website assets to S3',
            command: `aws s3 sync ./site s3://${BUCKET_NAME}/ --delete`,
            status: 'success',
            durationMs: 2900,
            logs: [
              `Resolved Output BucketName = ${BUCKET_NAME}`,
              `upload: site/index.html to s3://${BUCKET_NAME}/index.html`,
              `upload: site/styles.css to s3://${BUCKET_NAME}/styles.css`,
              `Website live at ${WEBSITE_URL}`,
            ],
          },
          {
            id: 'cwlogs',
            name: 'Write deployment audit log to CloudWatch',
            command: `aws logs put-log-events --log-group-name ${LOG_GROUP_NAME}`,
            status: 'success',
            durationMs: 1100,
            logs: [
              `Appended audit payload to stream deploy-1 in ${LOG_GROUP_NAME}`,
              'Retention policy: 14 days',
            ],
          },
        ],
      },
    ],
    scenarioObservations: {},
    nextRunNumber: 2,
  };
}
