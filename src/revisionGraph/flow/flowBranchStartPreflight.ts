import { toOperationError } from '../../errorDetail';
import type { Branch, Repository } from '../../git';
import { formatUpstreamLabel, getCurrentBranch } from '../../gitState';
import { translateEnglish, type Translate } from '../../localization';
import { syncCurrentHeadWithUpstream } from '../../refActions/currentBranch';
import { prepareFullRebuildRefresh, runWithRefActionProgress } from '../../refActions/shared';
import type { RefActionServices } from '../../refActions/types';
import {
  checkFlowBranchPublication,
  type FlowBranchPublication
} from './flowBranchPublicationPreflight';
import type { FlowStartBranchKind } from './flowTypes';

export type FlowBranchStartSyncPolicy = 'exact-sync' | 'not-behind';

export interface PrepareFlowBranchStartOptions {
  readonly kind: FlowStartBranchKind;
  readonly sourceBranch: string;
}

export interface PrepareFlowBranchSourceOptions {
  readonly sourceBranch: string;
  readonly syncPolicy: FlowBranchStartSyncPolicy;
  readonly actionLabel: string;
  readonly failureMessage: string;
}

export interface FlowBranchStartPreflightDependencies {
  runWithRemoteFetchLoading<T>(operation: () => Promise<T>): Promise<T>;
  readonly checkSourcePublication?: typeof checkFlowBranchPublication;
}

const DEFAULT_DEPENDENCIES: FlowBranchStartPreflightDependencies = {
  runWithRemoteFetchLoading: (operation) => operation(),
  checkSourcePublication: checkFlowBranchPublication
};

export function getFlowBranchStartSyncPolicy(kind: FlowStartBranchKind): FlowBranchStartSyncPolicy {
  return kind === 'release' || kind === 'package' || kind === 'feature' || kind === 'hotfix'
    ? 'exact-sync'
    : 'not-behind';
}

export async function prepareFlowBranchStart(
  repository: Repository,
  options: PrepareFlowBranchStartOptions,
  services: RefActionServices,
  dependencies: FlowBranchStartPreflightDependencies = DEFAULT_DEPENDENCIES
): Promise<boolean> {
  const { translate: t = translateEnglish } = services;
  return prepareFlowBranchSource(repository, {
    sourceBranch: options.sourceBranch,
    syncPolicy: getFlowBranchStartSyncPolicy(options.kind),
    actionLabel: t('starting a new {0}', t(options.kind)),
    failureMessage: t('The new {0} form was not opened.', t(options.kind))
  }, services, dependencies);
}

export async function prepareFlowBranchSource(
  repository: Repository,
  options: PrepareFlowBranchSourceOptions,
  services: RefActionServices,
  dependencies: FlowBranchStartPreflightDependencies = DEFAULT_DEPENDENCIES
): Promise<boolean> {
  const { translate: t = translateEnglish } = services;
  const branchBeforeFetch = await getLocalBranch(repository, options.sourceBranch);
  if (!branchBeforeFetch) {
    await services.ui.showErrorMessage(
      t('Could not verify the local {0} branch before {1}.', options.sourceBranch, options.actionLabel),
      { modal: true }
    );
    return false;
  }
  if (!branchBeforeFetch.upstream) {
    return prepareUntrackedFlowBranchSource(repository, options, services, dependencies);
  }

  if (!await fetchFlowBranchUpstream(
    repository,
    options.sourceBranch,
    branchBeforeFetch,
    services,
    dependencies
  )) {
    return false;
  }

  const sourceBranch = await getLocalBranch(repository, options.sourceBranch);
  if (!sourceBranch?.upstream) {
    await services.ui.showErrorMessage(
      t('Could not verify whether {0} is synchronized after fetching its upstream.', options.sourceBranch),
      { modal: true }
    );
    return false;
  }

  const ahead = sourceBranch.ahead ?? 0;
  const behind = sourceBranch.behind ?? 0;
  const policy = options.syncPolicy;
  if (behind <= 0 && (policy === 'not-behind' || ahead <= 0)) {
    return true;
  }

  const upstreamLabel = formatUpstreamLabel(sourceBranch.upstream.remote, sourceBranch.upstream.name);
  const syncState = formatFlowBranchSyncState(ahead, behind, t);
  if (policy === 'not-behind' && ahead > 0) {
    await services.ui.showWarningMessage(
      t('{0} has diverged from {1} ({2}). Reconcile the branch manually before {3}.',
        options.sourceBranch, upstreamLabel, syncState, options.actionLabel),
      { modal: true }
    );
    return false;
  }

  const confirmed = await services.ui.confirm({
    message: t('{0} is not synchronized with {1} ({2}). Synchronize it before {3}?',
      options.sourceBranch, upstreamLabel, syncState, options.actionLabel),
    confirmLabel: t('Synchronize and Continue')
  });
  if (!confirmed) {
    return false;
  }

  if (getCurrentBranch(repository)?.name === options.sourceBranch) {
    return syncCurrentHeadWithUpstream(repository, services);
  }

  if (ahead > 0) {
    await services.ui.showWarningMessage(
      t('{0} cannot be synchronized safely while another branch is checked out ({1}). Check it out and synchronize it before {2}.',
        options.sourceBranch, syncState, options.actionLabel),
      { modal: true }
    );
    return false;
  }

  return fastForwardNonCurrentFlowBranch(
    repository,
    options.sourceBranch,
    sourceBranch.upstream.remote,
    sourceBranch.upstream.name,
    upstreamLabel,
    services,
    dependencies
  );
}

async function prepareUntrackedFlowBranchSource(
  repository: Repository,
  options: PrepareFlowBranchSourceOptions,
  services: RefActionServices,
  dependencies: FlowBranchStartPreflightDependencies
): Promise<boolean> {
  const { translate: t = translateEnglish } = services;
  try {
    const remoteNames = await services.referenceManager.getRemoteNames(repository);
    if (remoteNames.length === 0) {
      return true;
    }

    const remoteName = remoteNames.length === 1
      ? remoteNames[0]
      : await services.ui.pickRemoteName(
        remoteNames,
        t('Choose a remote to verify {0} before {1}', options.sourceBranch, options.actionLabel)
      );
    if (!remoteName) {
      return false;
    }

    const checkSourcePublication = dependencies.checkSourcePublication ?? checkFlowBranchPublication;
    let publication = await dependencies.runWithRemoteFetchLoading(() => checkSourcePublication(
      repository,
      remoteName,
      options.sourceBranch
    ));
    const policy = options.syncPolicy;
    if (publication.status === 'ready' || (publication.status === 'unpushed' && policy === 'not-behind')) {
      return true;
    }
    if (!await canPublishUntrackedFlowBranch(publication, repository, options, services)) {
      return false;
    }

    const isPublish = publication.status === 'unpublished';
    const confirmed = await services.ui.confirm({
      message: isPublish
        ? t('{0} is not available on {1}. Publish it before {2}?', options.sourceBranch, remoteName, options.actionLabel)
        : t('{0} has commits that are not available on {1}. Push them before {2}?', options.sourceBranch, remoteName, options.actionLabel),
      confirmLabel: isPublish ? t('Publish and Continue') : t('Push and Continue')
    });
    if (!confirmed) {
      return false;
    }

    await runWithRefActionProgress(
      services,
      isPublish ? t('Publishing branch {0}...', options.sourceBranch) : t('Pushing branch {0}...', options.sourceBranch),
      'subtle',
      () => repository.push(remoteName, options.sourceBranch, true)
    );
    publication = await dependencies.runWithRemoteFetchLoading(() => checkSourcePublication(
      repository,
      remoteName,
      options.sourceBranch
    ));
    if (publication.status !== 'ready') {
      await services.ui.showWarningMessage(
        t('{0} was pushed, but could not be confirmed as synchronized with {1}. {2}',
          options.sourceBranch, `${remoteName}/${options.sourceBranch}`, options.failureMessage),
        { modal: true }
      );
      return false;
    }

    services.refreshController.refresh();
    return true;
  } catch (error) {
    await services.ui.showErrorMessage(
      toOperationError(t('Could not verify or publish {0} before {1}.', options.sourceBranch, options.actionLabel), error),
      { modal: true }
    );
    return false;
  }
}

async function canPublishUntrackedFlowBranch(
  publication: FlowBranchPublication,
  repository: Repository,
  options: PrepareFlowBranchSourceOptions,
  services: RefActionServices
): Promise<boolean> {
  const { translate: t = translateEnglish } = services;
  const remoteBranch = `${publication.remoteName}/${options.sourceBranch}`;
  if (publication.status === 'remote-ahead') {
    await services.ui.showWarningMessage(
      t('{0} contains commits that are not present locally. Configure and synchronize the upstream before {1}.',
        remoteBranch, options.actionLabel),
      { modal: true }
    );
    return false;
  }
  if (publication.status === 'diverged') {
    await services.ui.showWarningMessage(
      t('{0} has diverged from {1}. Resolve the divergence before {2}.', options.sourceBranch, remoteBranch, options.actionLabel),
      { modal: true }
    );
    return false;
  }
  if (publication.status === 'unknown') {
    await services.ui.showWarningMessage(
      t('Could not verify {0} on {1}. {2}', options.sourceBranch, publication.remoteName, options.failureMessage)
        + ' ' + (publication.detail ?? ''),
      { modal: true }
    );
    return false;
  }

  const remote = repository.state.remotes.find((candidate) => candidate.name === publication.remoteName);
  if (remote?.isReadOnly) {
    await services.ui.showWarningMessage(
      t('{0} is read-only and {1} cannot be published or updated before {2}.',
        publication.remoteName, options.sourceBranch, options.actionLabel),
      { modal: true }
    );
    return false;
  }
  return publication.status === 'unpublished' || publication.status === 'unpushed';
}

async function fetchFlowBranchUpstream(
  repository: Repository,
  branchName: string,
  branch: Branch,
  services: RefActionServices,
  dependencies: FlowBranchStartPreflightDependencies
): Promise<boolean> {
  const upstream = branch.upstream;
  if (!upstream) {
    return true;
  }

  const upstreamLabel = formatUpstreamLabel(upstream.remote, upstream.name);
  const upstreamBranchName = getUpstreamBranchName(upstream.remote, upstream.name);
  try {
    await dependencies.runWithRemoteFetchLoading(() => repository.fetch({
      remote: upstream.remote,
      ref: `refs/heads/${upstreamBranchName}:refs/remotes/${upstream.remote}/${upstreamBranchName}`
    }));
    return true;
  } catch (error) {
    const { translate: t = translateEnglish } = services;
    await services.ui.showErrorMessage(
      toOperationError(t('Could not fetch {0} before checking {1} synchronization.', upstreamLabel, branchName), error),
      { modal: true }
    );
    return false;
  }
}

async function fastForwardNonCurrentFlowBranch(
  repository: Repository,
  branchName: string,
  remoteName: string,
  upstreamName: string,
  upstreamLabel: string,
  services: RefActionServices,
  dependencies: FlowBranchStartPreflightDependencies
): Promise<boolean> {
  const { translate: t = translateEnglish } = services;
  const remoteBranchName = getUpstreamBranchName(remoteName, upstreamName);
  const preparedRefresh = prepareFullRebuildRefresh(repository, services);
  try {
    await dependencies.runWithRemoteFetchLoading(() => repository.fetch({
      remote: remoteName,
      ref: `refs/heads/${remoteBranchName}:refs/heads/${branchName}`
    }));
  } catch (error) {
    preparedRefresh.cancel();
    await services.ui.showErrorMessage(
      toOperationError(t('Could not synchronize {0} with {1}.', branchName, upstreamLabel), error),
      { modal: true }
    );
    return false;
  }

  services.refreshController.refresh(preparedRefresh.request);
  services.ui.showInformationMessage(t('{0} was updated from {1}.', branchName, upstreamLabel));
  return true;
}

async function getLocalBranch(repository: Repository, branchName: string): Promise<Branch | undefined> {
  try {
    return await repository.getBranch(branchName);
  } catch {
    return undefined;
  }
}

function formatFlowBranchSyncState(ahead: number, behind: number, t: Translate): string {
  if (ahead > 0 && behind > 0) {
    return t('{0} ahead, {1} behind', ahead, behind);
  }
  if (behind > 0) {
    return t('{0} behind', behind);
  }
  return t('{0} ahead', ahead);
}

function getUpstreamBranchName(remoteName: string, upstreamName: string): string {
  const remotePrefix = `${remoteName}/`;
  const fullRemotePrefix = `refs/remotes/${remoteName}/`;
  if (upstreamName.startsWith(fullRemotePrefix)) {
    return upstreamName.slice(fullRemotePrefix.length);
  }
  return upstreamName.startsWith(remotePrefix) ? upstreamName.slice(remotePrefix.length) : upstreamName;
}
