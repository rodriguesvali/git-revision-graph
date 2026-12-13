import { toOperationError } from '../errorDetail';
import { isAbortError } from '../errors';
import { Repository } from '../git';
import { execGitWithResult, GIT_EXEC_REMOTE_PROFILE } from '../gitExec';
import { getCurrentBranch } from '../gitState';
import { validateGitBranchName } from './branchValidation';
import { ensureWorkspaceReadyForMutation, prepareFullRebuildRefresh, runWithRefActionProgress,
  shouldRevealSourceControlAfterWorkspaceConflict } from './shared';
import { RefActionServices } from './types';

type Request = RevisionGraphProtocol.MessageOf<'advanced-pull'>;

export async function advancedPull(repository: Repository, services: RefActionServices, request: Request): Promise<boolean> {
  try {
    await repository.status();
    const head = getCurrentBranch(repository);
    if (!head || head.name !== request.localBranch || head.commit !== request.commitHash) {
      throw new Error('The current branch changed. Reopen Advanced Pull.');
    }
    if (!repository.state.remotes.some(remote => remote.name === request.remote) || request.remote.startsWith('-')) {
      throw new Error('Choose a configured remote.');
    }
    const error = validateGitBranchName(request.remoteBranch);
    if (error || request.remoteBranch === 'HEAD') throw new Error(error ?? 'Enter a remote branch name.');
    if (!await ensureWorkspaceReadyForMutation(repository, 'pulling the selected branch', services, { allowWorkspaceChanges: true })) return false;
    const refresh = prepareFullRebuildRefresh(repository, services, { loadingMode: 'subtle' });
    try {
      await runWithRefActionProgress(services, `Pulling ${request.remote}/${request.remoteBranch}...`, 'subtle',
        () => executePull(repository, services, request));
    } catch (error) {
      refresh.cancel();
      await refreshRepositoryStatus(repository);
      services.refreshController.refresh(refresh.request);
      throw error;
    }
    services.refreshController.refresh(refresh.request);
    void services.ui.showInformationMessage(`Pulled ${request.remote}/${request.remoteBranch} into ${request.localBranch}.`);
    return true;
  } catch (error) {
    if (isAbortError(error)) throw error;
    const pending = services.ui.showErrorMessage(toOperationError('Could not pull the selected branch.', error));
    if (shouldRevealSourceControlAfterWorkspaceConflict(error, repository)) void pending.then(() => services.ui.showSourceControl());
    else void pending.catch(() => undefined);
    return false;
  }
}

async function executePull(repository: Repository, services: RefActionServices, request: Request): Promise<void> {
  const args = ['pull', '--no-prune'];
  if (request.tags === 'all') args.push('--tags');
  if (request.tags === 'none') args.push('--no-tags');
  const options = { ...GIT_EXEC_REMOTE_PROFILE, signal: services.mutationSignal };
  if (request.prune) {
    const fetchArgs = ['fetch', '--prune'];
    if (request.tags === 'all') fetchArgs.push('--tags');
    if (request.tags === 'none') fetchArgs.push('--no-tags');
    await execGitWithResult(repository.rootUri.fsPath, [...fetchArgs, '--', request.remote], options);
  }
  await execGitWithResult(repository.rootUri.fsPath, [...args, '--', request.remote, `refs/heads/${request.remoteBranch}`], options);
}

async function refreshRepositoryStatus(repository: Repository): Promise<void> {
  try { await repository.status(); }
  catch (error) { if (isAbortError(error)) throw error; }
}
