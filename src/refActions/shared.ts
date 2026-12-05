import { Branch, Repository, RefType } from '../git';
import { formatUpstreamLabel, getCurrentBranch, hasMergeConflicts, hasWorkspaceChanges } from '../gitState';
import { hasGitErrorCode as matchesGitErrorCode } from '../errorDetail';
import { formatShortCommitHash } from '../commitHash';
import { createActionRefreshRequest } from '../revisionGraphRefresh';
import { translateEnglish } from '../localization';
import {
  HeadSyncState,
  RefActionKind,
  RefActionProgressMode,
  RefActionServices
} from './types';

export { isMissingUpstreamConfigurationError } from '../errorDetail';

export type MutationReadinessServices = Pick<RefActionServices, 'ui' | 'translate'>;
export type RefreshPreparationServices = Pick<RefActionServices, 'refreshController'>;
export type RemotePickerServices = Pick<RefActionServices, 'ui' | 'referenceManager'>;

export async function runWithRefActionProgress<T>(
  services: Pick<RefActionServices, 'progress'>,
  label: string,
  mode: RefActionProgressMode,
  operation: () => Promise<T>
): Promise<T> {
  return services.progress
    ? services.progress.run(label, mode, operation)
    : operation();
}

export function parseRemoteReferenceTarget(refName: string): { remoteName: string; branchName: string } | undefined {
  const firstSlash = refName.indexOf('/');
  if (firstSlash <= 0 || firstSlash === refName.length - 1) {
    return undefined;
  }

  return {
    remoteName: refName.slice(0, firstSlash),
    branchName: refName.slice(firstSlash + 1)
  };
}

export function buildRemoteBranchDeleteRefspec(branchName: string): string {
  return `:refs/heads/${branchName}`;
}

export function buildRemoteTagDeleteRefspec(tagName: string): string {
  return `:refs/tags/${tagName}`;
}

export function getRepositoryRemoteNames(repository: Repository): readonly string[] {
  const remoteNames = getUniqueSortedNames(repository.state.remotes.map((remote) => remote.name));
  if (remoteNames.length > 0) {
    return remoteNames;
  }

  return getUniqueSortedNames(
    repository.state.refs
      .filter((ref) => ref.type === RefType.RemoteHead)
      .map((ref) => ref.remote)
  );
}

function getUniqueSortedNames(names: readonly (string | undefined)[]): string[] {
  return [
    ...new Set(
      names
        .map((name) => name?.trim() ?? '')
        .filter((name) => name.length > 0)
    )
  ].sort();
}

export function getSuggestedLocalBranchName(refName: string): string {
  const firstSlash = refName.indexOf('/');
  return firstSlash >= 0 ? refName.slice(firstSlash + 1) : refName;
}

export function getSuggestedNewBranchName(refName: string, kind: RefActionKind): string {
  if (kind === 'commit') {
    return `commit-${formatShortCommitHash(refName)}`;
  }

  if (kind === 'head' || kind === 'branch') {
    return `${refName}-copy`;
  }

  return refName;
}

export function getCurrentHeadSyncState(repository: Repository): HeadSyncState | undefined {
  const head = getCurrentBranch(repository);
  if (!head?.name || !head.upstream) {
    return undefined;
  }

  return {
    branchName: head.name,
    upstreamLabel: formatUpstreamLabel(head.upstream.remote, head.upstream.name),
    ahead: head.ahead ?? 0,
    behind: head.behind ?? 0
  };
}

export function buildSyncResultMessage(syncState: HeadSyncState): string {
  if (syncState.behind > 0 && syncState.ahead > 0) {
    return `${syncState.branchName} was synchronized with ${syncState.upstreamLabel}.`;
  }

  if (syncState.behind > 0) {
    return `${syncState.branchName} was updated from ${syncState.upstreamLabel}.`;
  }

  return `${syncState.branchName} was pushed to ${syncState.upstreamLabel}.`;
}

export async function ensureWorkspaceReadyForMutation(
  repository: Repository,
  operationDescription: string,
  services: MutationReadinessServices,
  options: { readonly allowWorkspaceChanges?: boolean } = {}
): Promise<boolean> {
  const t = services.translate ?? translateEnglish;
  if (hasMergeConflicts(repository)) {
    await services.ui.showWarningMessage(
      t('Resolve the current conflicts in Source Control before {0}.', operationDescription),
      { modal: true }
    );
    await services.ui.showSourceControl();
    return false;
  }

  if (!options.allowWorkspaceChanges && hasWorkspaceChanges(repository)) {
    await services.ui.showWarningMessage(
      t('The workspace must be clean before {0}. Review, stash, or commit the current changes first.', operationDescription),
      { modal: true }
    );
    return false;
  }

  return true;
}

export function shouldRevealSourceControlAfterWorkspaceConflict(error: unknown, repository: Repository): boolean {
  return (
    hasMergeConflicts(repository)
    || matchesGitErrorCode(error, 'Conflict')
    || matchesGitErrorCode(error, 'UnmergedChanges')
  );
}

export function prepareFullRebuildRefresh(
  repository: Repository,
  services: RefreshPreparationServices,
  options: { readonly loadingMode?: 'blocking' | 'subtle' } = {}
): {
  readonly request: ReturnType<typeof createActionRefreshRequest>;
  readonly cancel: () => void;
} {
  const request = createActionRefreshRequest('full-rebuild', repository.rootUri.toString(), options);
  const preparedRefresh = services.refreshController.prepare(request);

  return {
    request,
    cancel: () => preparedRefresh?.cancel()
  };
}

export function preparePushRefresh(
  repository: Repository,
  services: RefreshPreparationServices
): {
  readonly request: ReturnType<typeof createActionRefreshRequest>;
  readonly cancel: () => void;
} {
  const request = createActionRefreshRequest('projection-only', repository.rootUri.toString(), {
    followUpEvents: ['state'],
    clearSnapshotCache: false,
    loadingMode: 'subtle'
  });
  const preparedRefresh = services.refreshController.prepare(request);

  return {
    request,
    cancel: () => preparedRefresh?.cancel()
  };
}

export async function pickRemote(
  repository: Repository,
  services: RemotePickerServices,
  placeHolder: string
): Promise<string | undefined> {
  const remoteNames = await services.referenceManager.getRemoteNames(repository);
  if (remoteNames.length === 0) {
    services.ui.showInformationMessage('No Git remote is configured for this repository.');
    return undefined;
  }

  if (remoteNames.length === 1) {
    return remoteNames[0];
  }

  return services.ui.pickRemoteName(remoteNames, placeHolder);
}

export async function getLocalBranchForDeletion(repository: Repository, branchName: string): Promise<Branch | undefined> {
  try {
    return await repository.getBranch(branchName);
  } catch {
    return undefined;
  }
}

export function buildDeleteBranchConfirmationMessage(label: string, upstreamLabel: string | undefined): string {
  if (!upstreamLabel) {
    return `Delete the Branch ${label}?`;
  }

  return `Delete the Local Branch ${label}?\n\nThis removes only the local branch. The tracked remote branch ${upstreamLabel} will remain unchanged.`;
}

export function buildForceDeleteBranchMessage(label: string, upstreamLabel: string | undefined): string {
  const mergeBaseLabel = upstreamLabel ?? 'HEAD';
  const remoteNotice = upstreamLabel
    ? ` The tracked remote branch ${upstreamLabel} will remain unchanged.`
    : '';

  return `${label} is not fully merged into ${mergeBaseLabel}.\n\nForce delete the local branch anyway?${remoteNotice}`;
}

export async function resolveRemoteCheckoutTarget(
  repository: Repository,
  refName: string
): Promise<{
  startPointRefName: string;
  upstreamRefName: string | undefined;
  suggestedLocalName: string;
}> {
  const remoteTarget = parseRemoteReferenceTarget(refName);
  if (!remoteTarget || remoteTarget.branchName !== 'HEAD') {
    return {
      startPointRefName: refName,
      upstreamRefName: refName,
      suggestedLocalName: getSuggestedLocalBranchName(refName)
    };
  }

  const refs = await repository.getRefs();
  const symbolicRef = refs.find(
    (ref) => ref.type === RefType.RemoteHead && ref.name === refName
  );
  const candidates = refs.filter(
    (ref) =>
      ref.type === RefType.RemoteHead &&
      ref.name &&
      ref.name.startsWith(`${remoteTarget.remoteName}/`) &&
      ref.name !== refName
  );

  const upstreamRef =
    candidates.find((ref) => ref.commit && symbolicRef?.commit && ref.commit === symbolicRef.commit) ??
    candidates.find((ref) => ref.name === `${remoteTarget.remoteName}/${getCurrentBranch(repository)?.name}`) ??
    candidates.find((ref) => ref.name === `${remoteTarget.remoteName}/main`) ??
    candidates.find((ref) => ref.name === `${remoteTarget.remoteName}/master`) ??
    candidates[0];

  return {
    startPointRefName: upstreamRef?.name ?? refName,
    upstreamRefName: upstreamRef?.name,
    suggestedLocalName: upstreamRef?.name ? getSuggestedLocalBranchName(upstreamRef.name) : ''
  };
}
