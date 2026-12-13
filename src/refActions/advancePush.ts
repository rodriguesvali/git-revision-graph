import { toOperationError } from '../errorDetail';
import { isAbortError } from '../errors';
import { Repository } from '../git';
import { execGitWithResult, GIT_EXEC_REMOTE_PROFILE } from '../gitExec';
import { getCurrentBranch, hasMergeConflicts } from '../gitState';
import { validateGitBranchName } from './branchValidation';
import { buildForcePushConfirmationMessage } from './currentBranch';
import { getForcePushMode } from './currentBranchPushAdapter';
import { prepareFullRebuildRefresh, runWithRefActionProgress } from './shared';
import { RefActionServices } from './types';

type AdvancePush = RevisionGraphProtocol.MessageOf<'advance-push'>;
type PushServices = Pick<RefActionServices, 'ui' | 'refreshController' | 'progress' | 'mutationSignal'>;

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

async function pushBranch(repository: Repository, request: AdvancePush, signal?: AbortSignal): Promise<void> {
  const destination = `refs/heads/${request.remoteBranch}`;
  const refspec = `refs/heads/${request.localBranch}:${destination}`;
  if (!request.includeTags) {
    await repository.push(request.remote, refspec, request.setUpstream, getForcePushMode(request.mode));
    return;
  }

  // vscode.git cannot send all tags with a branch. Keep force scoped to the branch.
  const args = ['push', '--atomic', '--tags'];
  if (request.mode === 'force-with-lease') args.push(`--force-with-lease=${destination}`);
  args.push('--', request.remote, request.mode === 'force' ? '+' + refspec : refspec);
  await execGitWithResult(repository.rootUri.fsPath, args, { ...GIT_EXEC_REMOTE_PROFILE, signal });
}

async function reportUpstream(repository: Repository, services: PushServices, request: AdvancePush): Promise<void> {
  const destination = `${request.remote}/${request.remoteBranch}`;
  const result = `Pushed ${request.localBranch} to ${destination}.`;
  try {
    if (request.includeTags) {
      // Even an atomic push with -u can change tracking for an up-to-date branch
      // when a tag is rejected. Set it only after the whole push succeeds.
      await repository.status();
      if (request.setUpstream) {
        await repository.setBranchUpstream(request.localBranch, `refs/remotes/${destination}`);
      }
    }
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
    try {
      await runWithRefActionProgress(services, `Pushing to ${destination}...`, 'subtle',
        () => pushBranch(repository, request, services.mutationSignal));
    } catch (error) {
      refresh.cancel();
      throw error;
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
