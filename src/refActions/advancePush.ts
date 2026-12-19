import { toOperationError } from '../errorDetail';
import { isAbortError, throwIfAborted } from '../errors';
import { Repository } from '../git';
import { getCurrentBranch, hasMergeConflicts } from '../gitState';
import { validateGitBranchName } from './branchValidation';
import { buildForcePushConfirmationMessage } from './currentBranch';
import { getForcePushMode } from './currentBranchPushAdapter';
import { prepareFullRebuildRefresh, runWithRefActionProgress } from './shared';
import { RefActionServices } from './types';

type AdvancePush = RevisionGraphProtocol.MessageOf<'advance-push'>;
type PushServices = Pick<RefActionServices, 'ui' | 'refreshController' | 'progress' | 'mutationSignal'>;

const ALL_LOCAL_TAGS_REFSPEC = 'refs/tags/*:refs/tags/*';

interface PushBranchResult {
  readonly tagsError?: unknown;
}

function validateTarget(repository: Repository, request: AdvancePush): void {
  const head = getCurrentBranch(repository);
  const remote = repository.state.remotes.find(candidate => candidate.name === request.remote);
  if (!head || head.name !== request.localBranch || head.commit !== request.commitHash) {
    throw new Error('The current branch changed. Reopen Advance Push.');
  }
  if (!remote || remote.isReadOnly || remote.name.startsWith('-')) {
    throw new Error('Choose a configured, writable remote.');
  }
  const error = validateGitBranchName(request.remoteBranch);
  if (error || request.remoteBranch === 'HEAD') throw new Error(error ?? 'HEAD is not a branch name.');
}

async function pushBranch(
  repository: Repository,
  request: AdvancePush,
  signal?: AbortSignal
): Promise<PushBranchResult> {
  const destination = `refs/heads/${request.remoteBranch}`;
  const refspec = `refs/heads/${request.localBranch}:${destination}`;
  await repository.push(request.remote, refspec, request.setUpstream, getForcePushMode(request.mode));
  if (!request.includeTags) {
    return {};
  }

  throwIfAborted(signal, 'The push operation was aborted.');
  try {
    // Route tag push through vscode.git so VS Code authentication applies while keeping force scoped to the branch.
    await repository.push(request.remote, ALL_LOCAL_TAGS_REFSPEC, false);
    return {};
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return { tagsError: error };
  }
}

async function reportUpstream(repository: Repository, services: PushServices, request: AdvancePush): Promise<void> {
  const destination = `${request.remote}/${request.remoteBranch}`;
  const result = `Pushed ${request.localBranch} to ${destination}.`;
  try {
    const { upstream } = await repository.getBranch(request.localBranch);
    const actual = upstream ? `${upstream.remote}/${upstream.name}` : 'none';
    if (request.setUpstream && actual !== destination) {
      await services.ui.showWarningMessage(`${result} Expected upstream ${destination}, found ${actual}.`, { modal: true });
    } else {
      void services.ui.showInformationMessage(`${result} Upstream: ${actual}.`);
    }
  } catch (error) {
    if (isAbortError(error)) throw error;
    await services.ui.showWarningMessage(`${result} Could not confirm upstream tracking. Check the local branch settings.`, { modal: true });
  }
}

export async function advancePush(repository: Repository, services: PushServices, request: AdvancePush): Promise<boolean> {
  const destination = `${request.remote}/${request.remoteBranch}`;
  try {
    validateTarget(repository, request);
    if (request.mode !== 'normal' && !await services.ui.confirm({
      message: buildForcePushConfirmationMessage(request.localBranch, destination, request.mode)
        + (request.includeTags ? '\nAll local tags will also be included.' : ''),
      confirmLabel: request.mode === 'force-with-lease' ? 'Force Push With Lease' : 'Force Push'
    })) return false;

    await repository.status();
    validateTarget(repository, request);
    if (hasMergeConflicts(repository)) {
      await services.ui.showWarningMessage('Resolve the current conflicts in Source Control before pushing.', { modal: true });
      await services.ui.showSourceControl();
      return false;
    }
    const refresh = prepareFullRebuildRefresh(repository, services, { loadingMode: 'subtle' });
    let pushResult: PushBranchResult;
    try {
      pushResult = await runWithRefActionProgress(services, `Pushing to ${destination}...`, 'subtle',
        () => pushBranch(repository, request, services.mutationSignal));
    } catch (error) {
      refresh.cancel();
      throw error;
    }
    if (pushResult.tagsError !== undefined) {
      try { await repository.status(); }
      catch (statusError) { if (isAbortError(statusError)) throw statusError; }
      services.refreshController.refresh(refresh.request);
      await services.ui.showErrorMessage(
        toOperationError(`Pushed ${request.localBranch} to ${destination}, but could not push local tags.`, pushResult.tagsError),
        { modal: true }
      );
      return false;
    }
    await reportUpstream(repository, services, request);
    services.refreshController.refresh(refresh.request);
    return true;
  } catch (error) {
    if (isAbortError(error)) throw error;
    await services.ui.showErrorMessage(toOperationError('Could not push the current branch.', error), { modal: true });
    return false;
  }
}
