import { translateEnglish, type Translate } from '../localization';

export function validateGitBranchName(value: string, t: Translate = translateEnglish): string | undefined {
  const branchName = value.trim();
  if (branchName.length === 0) {
    return t('Enter a branch name.');
  }

  if (branchName !== value) {
    return t('Branch names cannot start or end with whitespace.');
  }

  if (branchName.startsWith('refs/heads/')) {
    return t('Enter the branch name without the refs/heads/ prefix.');
  }

  if (branchName.startsWith('-')) {
    return t('Branch names cannot start with a dash.');
  }

  if (branchName === '@') {
    return t('Branch names cannot be @.');
  }

  if (branchName.startsWith('/') || branchName.endsWith('/') || branchName.includes('//')) {
    return t('Branch names cannot start, end, or contain consecutive slashes.');
  }

  if (branchName.includes('..')) {
    return t('Branch names cannot contain two consecutive dots.');
  }

  if (branchName.includes('@{')) {
    return t('Branch names cannot contain @{.');
  }

  if (branchName.endsWith('.')) {
    return t('Branch names cannot end with a dot.');
  }

  if (branchName.split('/').some((part) => part.startsWith('.') || part.toLowerCase().endsWith('.lock'))) {
    return t('Branch path segments cannot start with a dot or end with .lock.');
  }

  if (/[\x00-\x20\x7f~^:?*[\\]/.test(branchName)) {
    return t('Branch names cannot contain spaces, control characters, or Git ref separators.');
  }

  return undefined;
}
