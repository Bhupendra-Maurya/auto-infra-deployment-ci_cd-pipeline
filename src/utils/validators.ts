import { ChangeSetEntry, IamPermissionItem } from '../types/pipeline';

export interface TemplateValidationResult {
  valid: boolean;
  errors: Array<{ line: number; message: string; snippet: string }>;
  warnings: string[];
  hasBucketPolicyConflict: boolean;
  conflictDetail?: string;
}

export interface OidcCheckResult {
  authorized: boolean;
  errorCode?: string;
  reason?: string;
  tokenSub: string;
  policySubPattern?: string;
  hasIdTokenPermission: boolean;
  remediation?: string;
}

/**
 * Lightweight structural validator for the CloudFormation YAML template.
 * Checks tabs, malformed colons, missing required sections, bad resource types,
 * and conflicting bucket policy properties that pass syntax validation but fail mid-deploy.
 */
export function validateCloudFormationTemplate(yaml: string): TemplateValidationResult {
  const lines = yaml.split('\n');
  const errors: Array<{ line: number; message: string; snippet: string }> = [];
  const warnings: string[] = [];

  if (!yaml.includes('AWSTemplateFormatVersion:')) {
    errors.push({
      line: 1,
      message: 'Missing required top-level key AWSTemplateFormatVersion.',
      snippet: lines[0] ?? '',
    });
  }

  if (!yaml.includes('Resources:')) {
    errors.push({
      line: Math.max(1, lines.findIndex((l) => l.trim().length > 0) + 1),
      message: 'Template must define a top-level Resources section.',
      snippet: 'Resources:',
    });
  }

  const validTypes = [
    'AWS::S3::Bucket',
    'AWS::S3::BucketPolicy',
    'AWS::Logs::LogGroup',
    'AWS::CloudFront::Distribution',
  ];

  lines.forEach((rawLine, index) => {
    const lineNum = index + 1;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) return;

    if (rawLine.includes('\t')) {
      errors.push({
        line: lineNum,
        message: 'YAML parsing error: tab character found where indentation spaces are required.',
        snippet: rawLine.replace(/\t/g, '→   '),
      });
    }

    if (/\b(?:Typ|Tpye|Propertis|Resourcs|Outpts)\s*:/.test(rawLine)) {
      errors.push({
        line: lineNum,
        message: `Unknown CloudFormation property keyword in "${trimmed}". Check spelling.`,
        snippet: rawLine.trim(),
      });
    }

    if (/^\s*Type:\s*AWS::/.test(rawLine)) {
      const typeVal = trimmed.replace(/^Type:\s*/, '').trim();
      if (!validTypes.includes(typeVal)) {
        errors.push({
          line: lineNum,
          message: `Unrecognized resource type "${typeVal}". Expected a valid AWS resource type.`,
          snippet: trimmed,
        });
      }
    }

    if (/:\s*[^\s#'"]+:\s+/.test(rawLine) && !trimmed.startsWith('Arn') && !trimmed.startsWith('Description') && !trimmed.startsWith('Resource')) {
      if (!rawLine.includes('http://') && !rawLine.includes('https://') && !rawLine.includes('!Sub')) {
        errors.push({
          line: lineNum,
          message: 'Mapping values are not allowed in this context (check quoting or missing newline).',
          snippet: trimmed,
        });
      }
    }

    if (trimmed.includes('INVALID_') || trimmed.includes('???')) {
      errors.push({
        line: lineNum,
        message: `Template validation failed on invalid token "${trimmed}".`,
        snippet: trimmed,
      });
    }
  });

  // Detect mid-deploy conflict scenarios that are syntactically valid YAML/CFN
  // but fail during CloudFormation resource update against AWS S3 APIs.
  let hasBucketPolicyConflict = false;
  let conflictDetail: string | undefined;

  const hasBlockPublicPolicyTrue = /BlockPublicPolicy:\s*true/i.test(yaml);
  const hasPublicReadPrincipal = /Principal:\s*['"]?\*['"]?/.test(yaml);
  const hasDenyAllOnSame = /Effect:\s*Deny/.test(yaml) && /PublicReadGetObject/.test(yaml);
  const hasConflictingAction = /Action:\s*s3:InvalidAction/i.test(yaml) || /Principal:\s*['"]?arn:aws:iam::000000000000:root['"]?/.test(yaml);

  if (hasBlockPublicPolicyTrue && hasPublicReadPrincipal) {
    hasBucketPolicyConflict = true;
    conflictDetail =
      'API: s3:PutBucketPolicy Access Denied — PublicAccessBlockConfiguration has BlockPublicPolicy: true, which conflicts with the public Principal "*" bucket policy statement.';
  } else if (hasConflictingAction) {
    hasBucketPolicyConflict = true;
    conflictDetail =
      'API: s3:PutBucketPolicy MalformedPolicy — Bucket policy contains an invalid principal or unsupported S3 action.';
  } else if (hasDenyAllOnSame) {
    hasBucketPolicyConflict = true;
    conflictDetail =
      'API: s3:PutBucketPolicy PolicyConflict — Conflicting Deny statement on PublicReadGetObject would lock out static website reads.';
  }

  if (/RetentionInDays:\s*([1-9]\d{3,})/.test(yaml)) {
    warnings.push('CloudWatch log retention exceeds 365 days; verify dev cost budget.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    hasBucketPolicyConflict,
    conflictDetail,
  };
}

/**
 * Evaluates GitHub Actions workflow permissions + IAM trust policy JSON
 * to simulate AWS STS AssumeRoleWithWebIdentity.
 */
export function checkOidcTrustPolicy(
  trustPolicyJson: string,
  workflowYaml: string,
  repoFullName: string,
  branch: string
): OidcCheckResult {
  const tokenSub = `repo:${repoFullName}:ref:refs/heads/${branch}`;
  const hasIdTokenPermission = /id-token:\s*write/.test(workflowYaml);

  if (!hasIdTokenPermission) {
    return {
      authorized: false,
      errorCode: 'MissingIdTokenPermission',
      reason: 'Workflow is missing "permissions: id-token: write". GitHub cannot mint an OIDC JWT.',
      tokenSub,
      hasIdTokenPermission: false,
      remediation: 'Add `permissions:\\n  id-token: write\\n  contents: read` to .github/workflows/deploy.yml.',
    };
  }

  let parsed: {
    Statement?: Array<{
      Effect?: string;
      Action?: string | string[];
      Principal?: { Federated?: string };
      Condition?: {
        StringEquals?: Record<string, string>;
        StringLike?: Record<string, string>;
      };
    }>;
  };

  try {
    parsed = JSON.parse(trustPolicyJson);
  } catch {
    return {
      authorized: false,
      errorCode: 'MalformedPolicyDocument',
      reason: 'IAM Trust Policy JSON could not be parsed.',
      tokenSub,
      hasIdTokenPermission: true,
      remediation: 'Fix the JSON syntax error in the IAM Trust Policy editor.',
    };
  }

  const stmt = parsed.Statement?.[0];
  if (!stmt || stmt.Effect !== 'Allow') {
    return {
      authorized: false,
      errorCode: 'AccessDenied',
      reason: 'Trust policy does not contain an Allow statement for sts:AssumeRoleWithWebIdentity.',
      tokenSub,
      hasIdTokenPermission: true,
      remediation: 'Restore an Allow statement with Principal.Federated pointing to the GitHub OIDC provider.',
    };
  }

  const federated = stmt.Principal?.Federated ?? '';
  if (!federated.includes('token.actions.githubusercontent.com')) {
    return {
      authorized: false,
      errorCode: 'InvalidIdentityToken',
      reason: 'Federated principal does not match token.actions.githubusercontent.com.',
      tokenSub,
      hasIdTokenPermission: true,
      remediation: 'Set Principal.Federated to arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com.',
    };
  }

  const subEquals = stmt.Condition?.StringEquals?.['token.actions.githubusercontent.com:sub'];
  const subLike = stmt.Condition?.StringLike?.['token.actions.githubusercontent.com:sub'];
  const policySubPattern = subEquals ?? subLike;

  if (!policySubPattern) {
    return {
      authorized: false,
      errorCode: 'AccessDenied',
      reason: 'Missing token.actions.githubusercontent.com:sub condition in trust policy.',
      tokenSub,
      hasIdTokenPermission: true,
      remediation: `Restrict the sub claim to repo:${repoFullName}:ref:refs/heads/main.`,
    };
  }

  let matched = false;
  if (subEquals) {
    matched = subEquals === tokenSub;
  } else if (subLike) {
    const escaped = subLike.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    matched = new RegExp(`^${escaped}$`).test(tokenSub);
  }

  if (!matched) {
    return {
      authorized: false,
      errorCode: 'AccessDenied',
      reason: `Not authorized to perform sts:AssumeRoleWithWebIdentity. Token sub "${tokenSub}" does not match trust condition "${policySubPattern}".`,
      tokenSub,
      policySubPattern,
      hasIdTokenPermission: true,
      remediation: `Update trust policy sub condition to "${tokenSub}" or push from the authorized branch.`,
    };
  }

  return {
    authorized: true,
    tokenSub,
    policySubPattern,
    hasIdTokenPermission: true,
  };
}

export function findMissingPermission(
  permissions: IamPermissionItem[],
  actionName: string
): IamPermissionItem | null {
  const perm = permissions.find((p) => p.action === actionName);
  if (perm && !perm.enabled) {
    return perm;
  }
  return null;
}

export function computeChangeSet(
  prevTemplate: string,
  nextTemplate: string,
  hasConflict: boolean
): ChangeSetEntry[] {
  const entries: ChangeSetEntry[] = [];

  const extractSection = (src: string, key: string) => {
    const match = src.match(new RegExp(`  ${key}:[\\s\\S]*?(?=\\n  [A-Z]|\\nOutputs:|$)`));
    return match ? match[0].trim() : '';
  };

  const resources: Array<{ id: string; type: string }> = [
    { id: 'StaticSiteBucket', type: 'AWS::S3::Bucket' },
    { id: 'StaticSiteBucketPolicy', type: 'AWS::S3::BucketPolicy' },
    { id: 'PipelineLogGroup', type: 'AWS::Logs::LogGroup' },
  ];

  resources.forEach(({ id, type }) => {
    const prevBlock = extractSection(prevTemplate, id);
    const nextBlock = extractSection(nextTemplate, id);
    if (prevBlock === nextBlock) {
      entries.push({
        action: 'No change',
        logicalId: id,
        resourceType: type,
        replacement: '—',
        detail: 'Matches deployed stack template',
      });
    } else if (!prevBlock && nextBlock) {
      entries.push({
        action: 'Add',
        logicalId: id,
        resourceType: type,
        replacement: '—',
        detail: 'New resource declared in template',
      });
    } else if (prevBlock && !nextBlock) {
      entries.push({
        action: 'Remove',
        logicalId: id,
        resourceType: type,
        replacement: 'True',
        detail: 'Resource removed from template',
      });
    } else {
      entries.push({
        action: 'Modify',
        logicalId: id,
        resourceType: type,
        replacement: 'False',
        detail:
          id === 'StaticSiteBucketPolicy' && hasConflict
            ? 'Policy document modified (conflicts with PublicAccessBlockConfiguration)'
            : id === 'StaticSiteBucket' && hasConflict
              ? 'PublicAccessBlockConfiguration changed (BlockPublicPolicy enabled)'
              : 'In-place property update detected',
      });
    }
  });

  return entries;
}

export function generateCommitSha(seed: number): string {
  const hash = Math.abs(Math.sin(seed * 9301 + 49297) * 233280);
  return Math.floor(hash * 0xffffff)
    .toString(16)
    .padStart(7, '0')
    .slice(0, 7);
}

export function generateEtag(content: string): string {
  let h = 2166136261;
  for (let i = 0; i < content.length; i++) {
    h ^= content.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hex = (h >>> 0).toString(16).padStart(8, '0');
  return `"${hex}${content.length.toString(16).padStart(6, '0')}e9a4c21088f2"`;
}

export function formatRelativeTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}
