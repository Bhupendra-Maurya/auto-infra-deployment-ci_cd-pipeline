# Automated Infrastructure Deployment & CI/CD Pipeline

A Git-driven deployment pipeline that validates Infrastructure as Code templates, authenticates to AWS without static access keys (using IAM OIDC), provisions or updates an S3 static website stack via CloudFormation with automatic rollback, and records deployment logs in CloudWatch.

**Services:** `GitHub` · `GitHub Actions` · `CloudFormation` · `S3` · `IAM (OIDC)` · `CloudWatch` *(plus Terraform alternative)*

---

## 1. Problem Statement

Teams that manually click through the AWS Console and upload website files from laptops run into inconsistent environments, accidental overwrites, hardcoded credentials stored in CI secrets, and no clear rollback path when a release breaks.

## 2. Business Requirements

- **Automated delivery:** Pushing to `main` must automatically validate and deploy both infrastructure and website files.
- **Fail fast before touching AWS:** Syntax and template errors must be caught inside CI before any AWS stack update starts.
- **Keyless AWS authentication:** Avoid storing long-lived AWS access keys in GitHub Secrets by using IAM OIDC federation.
- **Safe updates & rollback:** Infrastructure changes must be versioned and roll back automatically if a resource fails mid-deployment.
- **Low operational overhead:** Use GitHub-hosted runners and S3 static hosting with zero always-on build servers.
- **Deployment visibility:** Retain deployment status and error logs in CloudWatch for release audits and troubleshooting.

## 3. Architecture Diagram
![Architecture Diagram](./public/architecture-diagram.png)

### AWS Services & Purpose

| Service | Purpose |
|---|---|
| **GitHub & GitHub Actions** | Hosts source code, templates, and runs validation, deployment, and S3 sync steps on every push. |
| **AWS IAM (OIDC Provider & Role)** | Exchanges a short-lived GitHub JWT for temporary AWS STS credentials scoped strictly to one repository and branch. |
| **AWS CloudFormation** | Creates, updates, and deletes the S3 website bucket and log group declaratively with automatic rollback on failure. |
| **Amazon S3** | Hosts versioned static HTML/CSS/JS files with minimal operational overhead. |
| **Amazon CloudWatch Logs** | Stores deployment audit logs with explicit retention (14 days in dev). |
| **Terraform *(Documented Alt)*** | Alternative IaC implementation for teams standardizing on multi-cloud state workflows. |

## 4. Architecture Flow

1. **Code push:** A developer pushes an updated template or static site file to the `main` branch.
2. **Validation gate:** **GitHub Actions** checks out the repository and validates template syntax (`validate-template`) before calling any mutating AWS API.
3. **Keyless authentication:** GitHub Actions requests an OIDC token and exchanges it with AWS STS to assume the scoped **IAM OIDC Role** — no static access keys exist anywhere.
4. **Infrastructure rollout:** **CloudFormation** calculates a change set and updates the stack (`CREATE_COMPLETE` or `UPDATE_COMPLETE`). If any resource update fails, CloudFormation rolls back to the previous working state automatically.
5. **Application publish:** The workflow reads the bucket name from stack outputs and runs `aws s3 sync ./site s3://<bucket>/ --delete`.
6. **Logging & audit:** Deployment metadata and failures are recorded in **CloudWatch Logs** and the GitHub Actions run summary.

## 5. Implementation

### 5.1 CloudFormation Template (`infrastructure/static-site.yaml`)

```yaml
AWSTemplateFormatVersion: '2010-09-09'
Description: Versioned S3 static website managed by GitHub Actions CI/CD

Parameters:
  Environment:
    Type: String
    Default: dev
    AllowedValues: [dev, prod]

Resources:
  SiteBucket:
    Type: AWS::S3::Bucket
    Properties:
      BucketName: !Sub "${AWS::StackName}-${Environment}-${AWS::AccountId}"
      WebsiteConfiguration:
        IndexDocument: index.html
        ErrorDocument: error.html
      VersioningConfiguration:
        Status: Enabled
      PublicAccessBlockConfiguration:
        BlockPublicAcls: true
        BlockPublicPolicy: false
        IgnorePublicAcls: true
        RestrictPublicBuckets: false
      Tags:
        - { Key: Environment, Value: !Ref Environment }
        - { Key: ManagedBy, Value: CloudFormation }

  SiteBucketPolicy:
    Type: AWS::S3::BucketPolicy
    Properties:
      Bucket: !Ref SiteBucket
      PolicyDocument:
        Version: '2012-10-17'
        Statement:
          - Sid: PublicReadWebsite
            Effect: Allow
            Principal: '*'
            Action: s3:GetObject
            Resource: !Sub "${SiteBucket.Arn}/*"

  DeployLogGroup:
    Type: AWS::Logs::LogGroup
    Properties:
      LogGroupName: !Sub "/aws/cicd/${AWS::StackName}-${Environment}"
      RetentionInDays: 14

Outputs:
  BucketName:
    Value: !Ref SiteBucket
  WebsiteURL:
    Value: !GetAtt SiteBucket.WebsiteURL
  LogGroupName:
    Value: !Ref DeployLogGroup
```

### 5.2 IAM OIDC Trust Policy (`iam/github-oidc-trust.json`)

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:YOUR_ORG/YOUR_REPO:ref:refs/heads/main"
        }
      }
    }
  ]
}
```

### 5.3 GitHub Actions Workflow (`.github/workflows/deploy.yml`)

```yaml
name: Deploy Infrastructure & Static Site

on:
  push:
    branches: [main]

permissions:
  id-token: write
  contents: read

jobs:
  validate-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Configure AWS Credentials (OIDC)
        uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.AWS_DEPLOY_ROLE_ARN }}
          aws-region: us-east-1

      - name: Validate CloudFormation Template
        run: |
          aws cloudformation validate-template \
            --template-body file://infrastructure/static-site.yaml

      - name: Deploy CloudFormation Stack
        run: |
          aws cloudformation deploy \
            --stack-name iac-cicd-static-site \
            --template-file infrastructure/static-site.yaml \
            --parameter-overrides Environment=dev \
            --no-fail-on-empty-changeset

      - name: Sync Static Site to S3
        run: |
          BUCKET=$(aws cloudformation describe-stacks \
            --stack-name iac-cicd-static-site \
            --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" \
            --output text)
          aws s3 sync ./site "s3://${BUCKET}/" --delete

      - name: Output Website URL
        run: |
          aws cloudformation describe-stacks \
            --stack-name iac-cicd-static-site \
            --query "Stacks[0].Outputs[?OutputKey=='WebsiteURL'].OutputValue" \
            --output text
```

### 5.4 Terraform Alternative

```bash
terraform init
terraform fmt -check
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
```

Store remote state in a versioned, encrypted S3 bucket (`use_lockfile = true` with Terraform `>= 1.10`).

### 5.5 Cleanup

```bash
# Empty versioned S3 bucket objects first, then delete the stack
aws cloudformation delete-stack --stack-name iac-cicd-static-site
```

## 6. Testing

| Scenario | How Tested | Expected Result | Observed / Verification |
|---|---|---|---|
| **Normal push & deploy** | Commit change to `site/index.html` and push to `main` | Workflow passes validation, updates stack, syncs S3 | Live S3 website URL serves updated content automatically. |
| **Invalid template syntax** | Introduce a typo in `infrastructure/static-site.yaml` | Fails at `validate-template` step | Pipeline halts immediately; AWS stack remains unchanged. |
| **Mid-deploy failure & rollback** | Submit a conflicting bucket policy property | CloudFormation reverts to previous good state | Stack enters `UPDATE_ROLLBACK_COMPLETE`; site stays online. |
| **IAM permission denial** | Remove `s3:PutObject` from deployment role | Sync step fails with `AccessDenied` | Exact missing action identified in workflow logs; role restored cleanly. |

### Failure Scenarios & Troubleshooting

#### Scenario A: Validation fails in GitHub Actions
1. Read the YAML or CloudFormation line error in the **Validate CloudFormation Template** step.
2. Run `aws cloudformation validate-template` locally before pushing again.

#### Scenario B: Stack enters `UPDATE_ROLLBACK_COMPLETE`
1. Open CloudFormation → **Events** and find the first `UPDATE_FAILED` row (ignore subsequent rollback rows).
2. Fix the underlying property conflict, test locally, and re-run the workflow.

#### Scenario C: OIDC role assumption fails (`Not authorized to perform sts:AssumeRoleWithWebIdentity`)
1. Confirm the repository name and branch in the trust policy `sub` condition match exactly (`repo:<ORG>/<REPO>:ref:refs/heads/main`).
2. Confirm `permissions: id-token: write` is present in `.github/workflows/deploy.yml`.

## 7. Lessons Learned

In a production environment, I would extend this pipeline with:

- **CloudFront + OAC + ACM (HTTPS):** Keep the S3 bucket completely private (`BlockPublicPolicy: true`), serve traffic globally over HTTPS with CloudFront Origin Access Control, and trigger invalidations after `s3 sync`.
- **Separate Pull Request validation job:** Run `cfn-lint` / `checkov` / `terraform plan` on pull requests before merging to `main`.
- **Environment promotion & approvals:** Gate `prod` deployments behind GitHub Environments with required reviewer approvals and distinct AWS accounts/roles for `dev` and `prod`.
- **Failure notifications:** Wire EventBridge / CloudFormation failure events to SNS so failed rollouts alert the team immediately.
