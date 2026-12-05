import * as path from 'node:path';

import { RefType, type Repository } from '../git';
import { getCurrentBranch } from '../gitState';
import { translateEnglish, type Translate } from '../localization';

export function getRevisionGraphViewTitle(repository: Repository | undefined, t: Translate = translateEnglish): string {
  if (!repository) {
    return t('No Repository');
  }

  const repositoryName = path.basename(repository.rootUri.fsPath) || repository.rootUri.fsPath;
  const branchName = getCurrentBranch(repository)?.name?.trim();
  if (branchName) return t('{0}: Branch: {1}', repositoryName, branchName);
  const head = repository.state.HEAD;
  return head?.type === RefType.Tag && head.name
    ? t('{0}: Detached HEAD (Tag: {1})', repositoryName, head.name)
    : t('{0}: Detached HEAD', repositoryName);
}
