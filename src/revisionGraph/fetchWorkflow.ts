import * as vscode from 'vscode';

import { toErrorDetail } from '../errorDetail';
import { execGitWithResult } from '../gitExec';
import { Repository } from '../git';
import { RefActionProgress, RefActionUi } from '../refActions/types';
import { RevisionGraphRefreshRequestLike } from '../revisionGraphRefresh';
import { isAbortError } from '../errors';
import { validateGitBranchName } from '../refActions/branchValidation';
import {
  buildRevisionGraphFetchArgs,
  buildRevisionGraphFetchOptions,
  createRevisionGraphFetchOptionItems,
  formatRevisionGraphFetchSuccessMessage,
  RevisionGraphFetchOption,
  shouldUseGitCliForRevisionGraphFetch
} from './fetchOptions';

const ALL_LOCAL_TAGS_REFSPEC = 'refs/tags/*:refs/tags/*';
const FETCH_WITH_TAGS_MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const FETCH_WITH_TAGS_TIMEOUT_MS = 120000;

export interface RevisionGraphFetchWorkflowHost {
  readonly ui: Pick<RefActionUi, 'showInformationMessage' | 'showErrorMessage'>;
  readonly progress: RefActionProgress;
  postCurrentState(): void;
  refresh(request?: RevisionGraphRefreshRequestLike): Promise<void>;
  prepareRefresh(request?: RevisionGraphRefreshRequestLike): { cancel(): void } | undefined;
  createCurrentRepositoryRefreshRequest(): RevisionGraphRefreshRequestLike;
  getCurrentRepositoryLabel(): string;
  assertMutationCurrent?(): void;
  readonly signal?: AbortSignal;
}

export async function runRevisionGraphFetchWorkflow(
  repository: Repository | undefined,
  host: RevisionGraphFetchWorkflowHost,
  request?: RevisionGraphProtocol.MessageOf<'fetch-selected'>
): Promise<void> {
  if (!repository) {
    host.ui.showInformationMessage('Choose a repository before fetching from the revision graph.');
    host.postCurrentState();
    return;
  }

  if (request && (!repository.state.remotes.some(remote => remote.name === request.remote)
    || request.remote.startsWith('-') || (request.remoteBranch && (request.remoteBranch === 'HEAD' || validateGitBranchName(request.remoteBranch))))) {
    await host.ui.showErrorMessage('Choose a configured remote and a valid remote branch.');
    return;
  }
  const selectedOptions = request ? [ ...(request.prune ? ['prune' as const] : []), ...(request.tags === 'all' ? ['tags' as const] : []) ] : await pickFetchOptions();
  if (!selectedOptions) {
    host.postCurrentState();
    return;
  }

  host.assertMutationCurrent?.();

  const refreshRequest = host.createCurrentRepositoryRefreshRequest();
  const preparedRefresh = host.prepareRefresh(refreshRequest);

  try {
    await host.progress.run('Fetching remotes...', 'subtle', async () => {
      await executeRevisionGraphFetch(repository, selectedOptions, request, host.signal);
    });
    host.ui.showInformationMessage(
      formatRevisionGraphFetchSuccessMessage(host.getCurrentRepositoryLabel(), selectedOptions)
    );
    await host.refresh(refreshRequest);
  } catch (error) {
    preparedRefresh?.cancel();
    if (isAbortError(error)) {
      throw error;
    }
    await host.ui.showErrorMessage(`Could not fetch the current repository. ${toErrorDetail(error)}`);
  }
}

async function executeRevisionGraphFetch(
  repository: Repository,
  selectedOptions: readonly RevisionGraphFetchOption[],
  request: RevisionGraphProtocol.MessageOf<'fetch-selected'> | undefined,
  signal: AbortSignal | undefined
): Promise<void> {
  if (request) {
    if (request.tags === 'none') {
      const args = ['fetch', request.prune ? '--prune' : '--no-prune', '--no-tags', '--', request.remote];
      if (request.remoteBranch) args.push(`refs/heads/${request.remoteBranch}`);
      await execGitWithResult(repository.rootUri.fsPath, args, {
        maxOutputBytes: FETCH_WITH_TAGS_MAX_OUTPUT_BYTES,
        timeoutMs: FETCH_WITH_TAGS_TIMEOUT_MS,
        signal
      });
      return;
    }
    await repository.fetch({
      remote: request.remote,
      ref: request.remoteBranch ? `refs/heads/${request.remoteBranch}` : undefined,
      prune: request.prune
    });
    if (request.tags === 'all') {
      await repository.fetch({ remote: request.remote, ref: ALL_LOCAL_TAGS_REFSPEC, prune: false });
    }
    return;
  }

  if (shouldUseGitCliForRevisionGraphFetch(selectedOptions)) {
    const remotes = repository.state.remotes.map((remote) => remote.name).filter((name) => name && !name.startsWith('-'));
    if (remotes.length > 0) {
      await repository.fetch(buildRevisionGraphFetchOptions(selectedOptions));
      for (const remote of remotes) {
        await repository.fetch({ remote, ref: ALL_LOCAL_TAGS_REFSPEC, prune: false });
      }
      return;
    }
    await execGitWithResult(
      repository.rootUri.fsPath,
      buildRevisionGraphFetchArgs(selectedOptions),
      {
        maxOutputBytes: FETCH_WITH_TAGS_MAX_OUTPUT_BYTES,
        timeoutMs: FETCH_WITH_TAGS_TIMEOUT_MS,
        signal
      }
    );
    return;
  }

  await repository.fetch(buildRevisionGraphFetchOptions(selectedOptions));
}

async function pickFetchOptions(): Promise<RevisionGraphFetchOption[] | undefined> {
  const pickedOptions = await vscode.window.showQuickPick(createRevisionGraphFetchOptionItems(), {
    canPickMany: true,
    title: 'Fetch Options',
    placeHolder: 'Choose optional flags for the current repository fetch',
    ignoreFocusOut: true
  });

  return pickedOptions?.map((option) => option.id);
}
