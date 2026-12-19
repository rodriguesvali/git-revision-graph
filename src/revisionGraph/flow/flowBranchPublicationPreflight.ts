import { toErrorDetail } from '../../errorDetail';
import type { Repository } from '../../git';
import {
  execGitWithResult,
  GIT_EXEC_LOCAL_MUTATION_PROFILE,
  GIT_EXEC_REMOTE_PROFILE,
  GitExecOptions,
  GitExecResult
} from '../../gitExec';

export type FlowBranchPublicationStatus =
  | 'ready'
  | 'unpublished'
  | 'unpushed'
  | 'remote-ahead'
  | 'diverged'
  | 'unknown';

export interface FlowBranchPublication {
  readonly status: FlowBranchPublicationStatus;
  readonly remoteName: string;
  readonly sourceRefName: string;
  readonly localAhead?: number;
  readonly remoteAhead?: number;
  readonly detail?: string;
}

export type FlowBranchPublicationGitExecutor = (
  repositoryPath: string,
  args: readonly string[],
  options?: GitExecOptions
) => Promise<GitExecResult>;

export type FlowRemoteBranchCommit =
  | { readonly status: 'found'; readonly commit: string }
  | { readonly status: 'missing' }
  | { readonly status: 'unknown'; readonly detail: string };

export async function loadFlowRemoteBranchCommit(
  repository: Repository,
  remoteName: string,
  branchName: string,
  execGit: FlowBranchPublicationGitExecutor = execGitWithResult
): Promise<FlowRemoteBranchCommit> {
  try {
    await repository.fetch({ remote: remoteName, ref: `refs/heads/${branchName}` });
    const resolved = await execGit(
      repository.rootUri.fsPath,
      ['rev-parse', '--verify', 'FETCH_HEAD'],
      GIT_EXEC_LOCAL_MUTATION_PROFILE
    );
    const remoteCommit = resolved.stdout.trim();
    return remoteCommit ? { status: 'found', commit: remoteCommit } : { status: 'missing' };
  } catch (error) {
    const detail = toErrorDetail(error);
    if (/couldn't find remote ref/i.test(detail)) {
      return { status: 'missing' };
    }
    return { status: 'unknown', detail };
  }
}

export async function checkFlowBranchPublication(
  repository: Repository,
  remoteName: string,
  sourceRefName: string,
  execGit: FlowBranchPublicationGitExecutor = execGitWithResult
): Promise<FlowBranchPublication> {
  try {
    const remoteBranch = await loadFlowRemoteBranchCommit(repository, remoteName, sourceRefName, execGit);
    if (remoteBranch.status === 'missing') {
      return { status: 'unpublished', remoteName, sourceRefName };
    }
    if (remoteBranch.status === 'unknown') {
      return { status: 'unknown', remoteName, sourceRefName, detail: remoteBranch.detail };
    }
    const comparison = await execGit(
      repository.rootUri.fsPath,
      ['rev-list', '--left-right', '--count', '--end-of-options', `${sourceRefName}...${remoteBranch.commit}`],
      GIT_EXEC_REMOTE_PROFILE
    );
    const [localAhead, remoteAhead] = comparison.stdout.trim().split(/\s+/).map(Number);
    if (!Number.isFinite(localAhead) || !Number.isFinite(remoteAhead)) {
      return {
        status: 'unknown',
        remoteName,
        sourceRefName,
        detail: 'Git returned an invalid local/remote comparison.'
      };
    }
    return {
      status: classifyFlowBranchPublication(localAhead, remoteAhead),
      remoteName,
      sourceRefName,
      localAhead,
      remoteAhead
    };
  } catch (error) {
    return { status: 'unknown', remoteName, sourceRefName, detail: toErrorDetail(error) };
  }
}

export function classifyFlowBranchPublication(
  localAhead: number,
  remoteAhead: number
): Exclude<FlowBranchPublicationStatus, 'unpublished' | 'unknown'> {
  if (localAhead === 0 && remoteAhead === 0) return 'ready';
  if (localAhead > 0 && remoteAhead === 0) return 'unpushed';
  if (localAhead === 0 && remoteAhead > 0) return 'remote-ahead';
  return 'diverged';
}
