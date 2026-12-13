import { ChangeQuickPickItem } from '../changePresentation';
import { Repository } from '../git';
import type { CompareResultsRequest } from '../compareResults/requestOwnership';
import { RevisionGraphRefreshRequestLike } from '../revisionGraphRefresh';
import type { ComparisonChangesLoader } from '../compareResults/endpointChanges';
import type { Translate } from '../localization';

export type RefActionKind = 'head' | 'branch' | 'remote' | 'tag' | 'stash' | 'commit';
export type MergeRefActionKind = Extract<RefActionKind, 'branch' | 'remote' | 'tag'>;
export type CurrentBranchPushMode = 'normal' | 'force-with-lease' | 'force';

export interface RefSelection {
  readonly refName: string;
  readonly label: string;
  readonly kind?: RefActionKind;
}

export interface MergeRefSelection extends RefSelection {
  readonly kind: MergeRefActionKind;
}

export interface RefActionMessageOptions {
  readonly modal?: boolean;
  readonly detail?: string;
}

export interface CompareResultsRevealOptions {
  readonly source?: 'graph' | 'showLog';
  readonly request?: CompareResultsRequest;
}

export interface RefActionTarget extends RefSelection {
  readonly kind: RefActionKind;
}

export interface RemoteCheckoutOptions {
  readonly overrideBranchIfExists: boolean;
}

export interface RemoteCheckoutInput extends RemoteCheckoutOptions {
  readonly branchName: string;
}

export interface RefActionUi {
  pickChange(items: readonly ChangeQuickPickItem[], placeHolder: string): Promise<ChangeQuickPickItem | undefined>;
  pickRemoteName(items: readonly string[], placeHolder: string): Promise<string | undefined>;
  promptBranchName(options: { readonly prompt: string; readonly value: string }): Promise<string | undefined>;
  promptTagName(options: { readonly prompt: string; readonly value?: string; readonly existingTagNames?: readonly string[] }): Promise<string | undefined>;
  promptRemoteBranchCheckout(options: {
    readonly prompt: string;
    readonly value: string;
    readonly startPointRefName: string;
    readonly upstreamRefName: string | undefined;
  }): Promise<RemoteCheckoutInput | undefined>;
  pickCurrentBranchPushMode(options: {
    readonly branchName: string;
    readonly upstreamLabel: string;
  }): Promise<CurrentBranchPushMode | undefined>;
  confirm(options: { readonly message: string; readonly confirmLabel: string }): Promise<boolean>;
  showInformationMessage(message: string, options?: RefActionMessageOptions): Promise<void> | void;
  showWarningMessage(message: string, options?: RefActionMessageOptions): Promise<void> | void;
  showErrorMessage(message: string, options?: RefActionMessageOptions): Promise<void>;
  showSourceControl(): Promise<void>;
}

export interface DiffPresenter {
  openBetweenRefs(repository: Repository, change: ChangeQuickPickItem['change'], leftRef: string, rightRef: string): Promise<void>;
  openWithWorktree(repository: Repository, change: ChangeQuickPickItem['change'], ref: string): Promise<void>;
}

export interface CompareResultsPresenter {
  beginRequest?(repository: Repository): CompareResultsRequest;
  showLoadingBetweenRefs?(
    repository: Repository,
    left: RefSelection,
    right: RefSelection,
    options?: CompareResultsRevealOptions
  ): Promise<void>;
  showBetweenRefs(
    repository: Repository,
    left: RefSelection,
    right: RefSelection,
    changes: readonly ChangeQuickPickItem['change'][],
    options?: CompareResultsRevealOptions
  ): Promise<void>;
  showLoadingWithWorktree?(
    repository: Repository,
    target: RefSelection,
    options?: CompareResultsRevealOptions
  ): Promise<void>;
  showWithWorktree(
    repository: Repository,
    target: RefSelection,
    changes: readonly ChangeQuickPickItem['change'][],
    options?: CompareResultsRevealOptions
  ): Promise<void>;
  hideLoading?(request?: CompareResultsRequest): Promise<void>;
}

export interface PreparedRefreshHandle {
  cancel(): void;
}

export type RefActionProgressMode = 'blocking' | 'subtle';

export interface RefActionProgress {
  run<T>(
    label: string,
    mode: RefActionProgressMode,
    operation: () => Promise<T>
  ): Promise<T>;
}

export interface RefreshController {
  prepare(request?: RevisionGraphRefreshRequestLike): PreparedRefreshHandle | undefined;
  refresh(request?: RevisionGraphRefreshRequestLike): void;
}

export interface ReferenceManager {
  createTag(repository: Repository, tagName: string, refName: string): Promise<void>;
  resetBranch(repository: Repository, branchName: string, refName: string): Promise<void>;
  resetCurrentBranch(repository: Repository, refName: string): Promise<void>;
  getRemoteNames(repository: Repository): Promise<readonly string[]>;
  pushCurrentBranch(repository: Repository, remoteName: string, branchName: string, mode: CurrentBranchPushMode): Promise<boolean>;
  pushTag(repository: Repository, remoteName: string, tagName: string): Promise<void>;
  deleteRemoteTag(repository: Repository, remoteName: string, tagName: string): Promise<void>;
  deleteRemoteBranch(repository: Repository, remoteName: string, branchName: string): Promise<void>;
  unsetBranchUpstream(repository: Repository, branchName: string): Promise<void>;
  abortMerge(repository: Repository): Promise<void>;
  stashSave(repository: Repository): Promise<void>;
  stashApply(repository: Repository, stashRefName: string): Promise<void>;
  stashPop(repository: Repository, stashRefName: string): Promise<void>;
  stashDrop(repository: Repository, stashRefName: string): Promise<void>;
}

export interface AncestryInspector {
  isRefAncestorOfHead(repository: Repository, refName: string, headRefName: string): Promise<boolean>;
}

export interface RefActionServices {
  readonly loadComparisonChanges: ComparisonChangesLoader;
  readonly resolveComparisonRevision?: (repository: Repository, revision: string) => Promise<string>;
  readonly ui: RefActionUi;
  readonly translate?: Translate;
  readonly diffPresenter: DiffPresenter;
  readonly compareResultsPresenter: CompareResultsPresenter;
  readonly refreshController: RefreshController;
  readonly referenceManager: ReferenceManager;
  readonly ancestryInspector: AncestryInspector;
  readonly formatPath: (fsPath: string) => string;
  readonly mutationSignal?: AbortSignal;
  readonly progress?: RefActionProgress;
}

export interface HeadSyncState {
  readonly branchName: string;
  readonly upstreamLabel: string;
  readonly ahead: number;
  readonly behind: number;
}

export interface BranchCreationTarget {
  readonly startPointRefName: string;
  readonly upstreamRefName: string | undefined;
  readonly suggestedLocalName: string;
  readonly prompt: string;
}
