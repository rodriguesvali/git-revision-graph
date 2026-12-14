import { ForcePushMode, Repository } from '../git';
import { CurrentBranchPushMode } from './types';

export type CurrentBranchAheadReader = (repository: Repository) => Promise<number | undefined>;

export async function pushCurrentBranchNormally(
  repository: Repository,
  remoteName: string,
  branchName: string,
  getCurrentBranchAhead: CurrentBranchAheadReader
): Promise<boolean> {
  const beforeAhead = await getCurrentBranchAhead(repository);
  await repository.push(remoteName, branchName, false);
  const afterAhead = await getCurrentBranchAhead(repository);
  if (beforeAhead === undefined || afterAhead === undefined) return true;
  return afterAhead < beforeAhead;
}

export function getForcePushMode(mode: CurrentBranchPushMode): ForcePushMode | undefined {
  switch (mode) {
    case 'force-with-lease':
      return ForcePushMode.ForceWithLease;
    case 'force':
      return ForcePushMode.Force;
    case 'normal':
      return undefined;
  }
}
