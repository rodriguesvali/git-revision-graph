import test from 'node:test';
import assert from 'node:assert/strict';

import { advancePush } from '../src/refActions/advancePush';
import { createSharedGitFixture } from './gitFixture';
import { execGit } from '../src/gitExec';
import { ForcePushMode, RefType, Status } from '../src/git';
import {
  normalizeRefreshRequest,
  RevisionGraphRefreshIntent,
  RevisionGraphRefreshRequest
} from '../src/revisionGraphRefresh';
import {
  abortCurrentMerge,
  createBranchFromResolvedReference,
  createTagFromResolvedReference,
  checkoutResolvedReference,
  compareResolvedRefs,
  compareResolvedRefWithWorktree,
  deleteResolvedReference,
  deleteRemoteTagResolvedReference,
  applyStashResolvedReference,
  dropStashResolvedReference,
  mergeResolvedReference,
  popStashResolvedReference,
  pullCurrentBranchFromUpstream,
  publishLocalBranchResolvedReference,
  pushCurrentBranchToUpstream,
  pushTagResolvedReference,
  RefActionMessageOptions,
  RefActionServices,
  resetCurrentBranchToCommit,
  saveCurrentWorkspaceToStash,
  syncCurrentHeadWithUpstream
} from '../src/refActions';
import {
  buildRemoteBranchDeleteRefspec,
  buildRemoteTagDeleteRefspec,
  getRepositoryRemoteNames,
  isMissingUpstreamConfigurationError
} from '../src/refActions/shared';
import { getForcePushMode, pushCurrentBranchWithMode } from '../src/refActions/currentBranchPushAdapter';
import { createChange, createGitError, createHead, createRef, createRepository } from './fakes';

function createServices(overrides: Partial<RefActionServices['ui']> = {}): {
  readonly services: RefActionServices;
  readonly infoMessages: string[];
  readonly warningMessages: string[];
  readonly warningMessageRequests: Array<{
    readonly message: string;
    readonly options: RefActionMessageOptions | undefined;
  }>;
  readonly errorMessages: string[];
  readonly errorMessageRequests: Array<{
    readonly message: string;
    readonly options: RefActionMessageOptions | undefined;
  }>;
  readonly sourceControlOpens: number;
  readonly confirmRequests: Array<{ readonly message: string; readonly confirmLabel: string }>;
  readonly remoteCheckoutInputRequests: Array<{
    readonly prompt: string;
    readonly value: string;
    readonly startPointRefName: string;
    readonly upstreamRefName: string | undefined;
  }>;
  readonly diffCalls: Array<{ readonly kind: 'between' | 'worktree'; readonly refA: string; readonly refB?: string }>;
  readonly compareResultsLoadingCalls: Array<{ readonly kind: 'between' | 'worktree' | 'hide'; readonly refA?: string; readonly refB?: string }>;
  readonly compareResultsCalls: Array<{ readonly kind: 'between' | 'worktree'; readonly refA: string; readonly refB?: string; readonly changeCount: number }>;
  readonly createdTags: Array<{ readonly tagName: string; readonly refName: string }>;
  readonly resetBranches: Array<{ readonly branchName: string; readonly refName: string }>;
  readonly resetCurrentBranchRefs: string[];
  readonly currentBranchPushes: Array<{ readonly remoteName: string; readonly branchName: string; readonly mode: string }>;
  readonly pushedTags: Array<{ readonly remoteName: string; readonly tagName: string }>;
  readonly deletedRemoteTags: Array<{ readonly remoteName: string; readonly tagName: string }>;
  readonly deletedRemoteBranches: Array<{ readonly remoteName: string; readonly branchName: string }>;
  readonly abortedMerges: number;
  readonly stashSaves: number;
  readonly stashApplies: string[];
  readonly stashPops: string[];
  readonly stashDrops: string[];
  readonly upstreamClears: string[];
  readonly prepareRequests: readonly RevisionGraphRefreshRequest[];
  readonly canceledPrepareRequests: readonly RevisionGraphRefreshRequest[];
  readonly progressEvents: Array<{
    readonly phase: 'start' | 'stop';
    readonly label: string;
    readonly mode: 'blocking' | 'subtle';
  }>;
  readonly refreshCalls: number;
  readonly refreshIntents: readonly RevisionGraphRefreshIntent[];
  readonly refreshRequests: readonly RevisionGraphRefreshRequest[];
} {
  const infoMessages: string[] = [];
  const warningMessages: string[] = [];
  const warningMessageRequests: Array<{
    readonly message: string;
    readonly options: RefActionMessageOptions | undefined;
  }> = [];
  const errorMessages: string[] = [];
  const errorMessageRequests: Array<{
    readonly message: string;
    readonly options: RefActionMessageOptions | undefined;
  }> = [];
  const confirmRequests: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
  const remoteCheckoutInputRequests: Array<{
    readonly prompt: string;
    readonly value: string;
    readonly startPointRefName: string;
    readonly upstreamRefName: string | undefined;
  }> = [];
  const diffCalls: Array<{ readonly kind: 'between' | 'worktree'; readonly refA: string; readonly refB?: string }> = [];
  const compareResultsLoadingCalls: Array<{ readonly kind: 'between' | 'worktree' | 'hide'; readonly refA?: string; readonly refB?: string }> = [];
  const compareResultsCalls: Array<{ readonly kind: 'between' | 'worktree'; readonly refA: string; readonly refB?: string; readonly changeCount: number }> = [];
  const createdTags: Array<{ readonly tagName: string; readonly refName: string }> = [];
  const resetBranches: Array<{ readonly branchName: string; readonly refName: string }> = [];
  const resetCurrentBranchRefs: string[] = [];
  const currentBranchPushes: Array<{ readonly remoteName: string; readonly branchName: string; readonly mode: string }> = [];
  const pushedTags: Array<{ readonly remoteName: string; readonly tagName: string }> = [];
  const deletedRemoteTags: Array<{ readonly remoteName: string; readonly tagName: string }> = [];
  const deletedRemoteBranches: Array<{ readonly remoteName: string; readonly branchName: string }> = [];
  let stashSaves = 0;
  const stashApplies: string[] = [];
  const stashPops: string[] = [];
  const stashDrops: string[] = [];
  const upstreamClears: string[] = [];
  let abortedMerges = 0;
  const prepareRequests: RevisionGraphRefreshRequest[] = [];
  const canceledPrepareRequests: RevisionGraphRefreshRequest[] = [];
  const refreshRequests: RevisionGraphRefreshRequest[] = [];
  const progressEvents: Array<{
    phase: 'start' | 'stop';
    label: string;
    mode: 'blocking' | 'subtle';
  }> = [];
  let sourceControlOpens = 0;
  const overrideConfirm = overrides.confirm;

  const services: RefActionServices = {
    loadComparisonChanges: (repository, left, right) => repository.diffBetween(left, right),
    progress: {
      async run(label, mode, operation) {
        progressEvents.push({ phase: 'start', label, mode });
        try {
          return await operation();
        } finally {
          progressEvents.push({ phase: 'stop', label, mode });
        }
      }
    },
    ui: {
      async pickChange(items) {
        return items[0];
      },
      async pickRemoteName(items) {
        return items[0];
      },
      async promptBranchName(options) {
        return options.value;
      },
      async promptTagName() {
        return 'v1.0.0';
      },
      async promptRemoteBranchCheckout(options) {
        remoteCheckoutInputRequests.push(options);
        return { branchName: options.value, overrideBranchIfExists: false };
      },
      async pickCurrentBranchPushMode() {
        return 'normal';
      },
      async confirm(options) {
        confirmRequests.push(options);
        if (overrideConfirm) {
          return overrideConfirm(options);
        }
        return true;
      },
      showInformationMessage(message) {
        infoMessages.push(message);
      },
      showWarningMessage(message, options) {
        warningMessages.push(message);
        warningMessageRequests.push({ message, options });
      },
      async showErrorMessage(message, options) {
        errorMessages.push(message);
        errorMessageRequests.push({ message, options });
      },
      async showSourceControl() {
        sourceControlOpens += 1;
      },
      ...overrides
    },
    diffPresenter: {
      async openBetweenRefs(_repository, _change, leftRef, rightRef) {
        diffCalls.push({ kind: 'between', refA: leftRef, refB: rightRef });
      },
      async openWithWorktree(_repository, _change, ref) {
        diffCalls.push({ kind: 'worktree', refA: ref });
      }
    },
    compareResultsPresenter: {
      async showLoadingBetweenRefs(_repository, left, right) {
        compareResultsLoadingCalls.push({
          kind: 'between',
          refA: left.refName,
          refB: right.refName
        });
      },
      async showBetweenRefs(_repository, left, right, changes) {
        compareResultsCalls.push({
          kind: 'between',
          refA: left.refName,
          refB: right.refName,
          changeCount: changes.length
        });
      },
      async showLoadingWithWorktree(_repository, target) {
        compareResultsLoadingCalls.push({
          kind: 'worktree',
          refA: target.refName
        });
      },
      async showWithWorktree(_repository, target, changes) {
        compareResultsCalls.push({
          kind: 'worktree',
          refA: target.refName,
          changeCount: changes.length
        });
      },
      async hideLoading() {
        compareResultsLoadingCalls.push({ kind: 'hide' });
      }
    },
    refreshController: {
      prepare(request) {
        const normalizedRequest = normalizeRefreshRequest(request);
        prepareRequests.push(normalizedRequest);
        return {
          cancel() {
            canceledPrepareRequests.push(normalizedRequest);
          }
        };
      },
      refresh(request) {
        refreshRequests.push(normalizeRefreshRequest(request));
      }
    },
    referenceManager: {
      async createTag(_repository, tagName, refName) {
        createdTags.push({ tagName, refName });
      },
      async resetBranch(_repository, branchName, refName) {
        resetBranches.push({ branchName, refName });
      },
      async resetCurrentBranch(_repository, refName) {
        resetCurrentBranchRefs.push(refName);
      },
      async getRemoteNames() {
        return ['origin'];
      },
      async pushCurrentBranch(_repository, remoteName, branchName, mode) {
        currentBranchPushes.push({ remoteName, branchName, mode });
        return true;
      },
      async pushTag(_repository, remoteName, tagName) {
        pushedTags.push({ remoteName, tagName });
      },
      async deleteRemoteTag(_repository, remoteName, tagName) {
        deletedRemoteTags.push({ remoteName, tagName });
      },
      async deleteRemoteBranch(_repository, remoteName, branchName) {
        deletedRemoteBranches.push({ remoteName, branchName });
      },
      async unsetBranchUpstream(_repository, branchName) {
        upstreamClears.push(branchName);
      },
      async abortMerge() {
        abortedMerges += 1;
      },
      async stashSave() {
        stashSaves += 1;
      },
      async stashApply(_repository, stashRefName) {
        stashApplies.push(stashRefName);
      },
      async stashPop(_repository, stashRefName) {
        stashPops.push(stashRefName);
      },
      async stashDrop(_repository, stashRefName) {
        stashDrops.push(stashRefName);
      }
    },
    ancestryInspector: {
      async isRefAncestorOfHead() {
        return false;
      }
    },
    formatPath(fsPath) {
      return fsPath.replace('/workspace/repo/', '');
    }
  };

  return {
    services,
    infoMessages,
    warningMessages,
    warningMessageRequests,
    errorMessages,
    errorMessageRequests,
    get sourceControlOpens() {
      return sourceControlOpens;
    },
    confirmRequests,
    remoteCheckoutInputRequests,
    diffCalls,
    compareResultsLoadingCalls,
    compareResultsCalls,
    createdTags,
    resetBranches,
    resetCurrentBranchRefs,
    currentBranchPushes,
    pushedTags,
    deletedRemoteTags,
    deletedRemoteBranches,
    get abortedMerges() {
      return abortedMerges;
    },
    get stashSaves() {
      return stashSaves;
    },
    stashApplies,
    stashPops,
    stashDrops,
    upstreamClears,
    prepareRequests,
    canceledPrepareRequests,
    progressEvents,
    refreshRequests,
    get refreshIntents() {
      return refreshRequests.map((request) => request.intent);
    },
    get refreshCalls() {
      return refreshRequests.length;
    }
  };
}

function completedProgress(label: string, mode: 'blocking' | 'subtle') {
  return [
    { phase: 'start', label, mode },
    { phase: 'stop', label, mode }
  ];
}

test('compareResolvedRefs uses the shared compare workflow and labels', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    diffBetween: [createChange({ uriPath: '/workspace/repo/src/file.ts', status: Status.MODIFIED })]
  });
  const harness = createServices();

  await compareResolvedRefs(
    repository,
    { refName: 'main', label: 'main' },
    { refName: 'release/2026', label: 'release/2026' },
    harness.services
  );

  assert.deepEqual(harness.diffCalls, []);
  assert.deepEqual(harness.compareResultsLoadingCalls, [
    { kind: 'between', refA: 'main', refB: 'release/2026' }
  ]);
  assert.deepEqual(harness.compareResultsCalls, [
    { kind: 'between', refA: 'main', refB: 'release/2026', changeCount: 1 }
  ]);
});

test('compareResolvedRefWithWorktree uses the persistent compare results view', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    diffWith: [createChange({ uriPath: '/workspace/repo/src/file.ts', status: Status.MODIFIED })]
  });
  const harness = createServices();

  await compareResolvedRefWithWorktree(
    repository,
    { refName: 'main', label: 'main' },
    harness.services
  );

  assert.deepEqual(harness.diffCalls, []);
  assert.deepEqual(harness.compareResultsLoadingCalls, [
    { kind: 'worktree', refA: 'main' }
  ]);
  assert.deepEqual(harness.compareResultsCalls, [
    { kind: 'worktree', refA: 'main', changeCount: 1 }
  ]);
});

test('compareResolvedRefs hides loading when no differences are found', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    diffBetween: []
  });
  const harness = createServices();

  await compareResolvedRefs(
    repository,
    { refName: 'main', label: 'main' },
    { refName: 'release/2026', label: 'release/2026' },
    harness.services
  );

  assert.deepEqual(harness.compareResultsLoadingCalls, [
    { kind: 'between', refA: 'main', refB: 'release/2026' },
    { kind: 'hide' }
  ]);
  assert.deepEqual(harness.compareResultsCalls, []);
  assert.deepEqual(harness.infoMessages, [
    'No differences found between main and release/2026.'
  ]);
});

test('compareResolvedRefs hides loading and reports blocking diff errors as modal', async () => {
  const repository = createRepository({
    root: '/workspace/repo'
  });
  repository.diffBetween = async () => {
    throw new Error('The compare output exceeded the maximum captured output.');
  };
  const harness = createServices();

  await compareResolvedRefs(
    repository,
    { refName: 'main', label: 'main' },
    { refName: 'release/2026', label: 'release/2026' },
    harness.services
  );

  assert.deepEqual(harness.compareResultsLoadingCalls, [
    { kind: 'between', refA: 'main', refB: 'release/2026' },
    { kind: 'hide' }
  ]);
  assert.equal(harness.errorMessageRequests.length, 1);
  assert.match(harness.errorMessageRequests[0].message, /Could not compare references\./);
  assert.deepEqual(harness.errorMessageRequests[0].options, { modal: true });
});

test('checkoutResolvedReference keeps current branch behavior consistent across entrypoints', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'main' })]
  });
  const harness = createServices();

  await checkoutResolvedReference(
    repository,
    { refName: 'main', label: 'main', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(repository.calls.checkout, []);
  assert.equal(harness.infoMessages[0], 'main is already checked out.');
  assert.equal(harness.refreshCalls, 0);
});

test('checkoutResolvedReference attaches a branch even when detached at an identically named tag', async () => {
  const repository = createRepository({
    root: '/workspace/repo', head: { type: RefType.Tag, name: 'release', commit: 'tag-tip' },
    refs: [createRef({ type: RefType.Head, name: 'release', commit: 'branch-tip' })]
  });
  const harness = createServices();
  await checkoutResolvedReference(repository, { refName: 'release', label: 'release', kind: 'branch' }, harness.services);
  assert.deepEqual(repository.calls.checkout, ['release']);
});

test('checkoutResolvedReference uses the destination branch name in the confirmation action label', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'release/2026' })]
  });
  const harness = createServices();

  await checkoutResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(harness.confirmRequests[0], {
    message: 'Check out release/2026?',
    confirmLabel: 'Checkout to: release/2026'
  });
});

test('checkoutResolvedReference checks out an unreferenced commit after confirmation', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();

  await checkoutResolvedReference(
    repository,
    { refName: 'abcdef123456', label: 'abc123', kind: 'commit' },
    harness.services
  );

  assert.deepEqual(harness.confirmRequests[0], {
    message: 'Check out abc123?',
    confirmLabel: 'Checkout to: abc123'
  });
  assert.deepEqual(repository.calls.checkout, ['abcdef123456']);
  assert.equal(harness.infoMessages[0], 'Checkout completed for abc123.');
});

test('checkoutResolvedReference resolves remote HEAD to a concrete upstream branch', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('develop'),
    refs: [
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/HEAD', commit: 'abc123' }),
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/main', commit: 'abc123' })
    ]
  });
  const harness = createServices();

  await checkoutResolvedReference(
    repository,
    { refName: 'origin/HEAD', label: 'origin/HEAD', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(repository.calls.createBranch, [
    { name: 'main', checkout: true, ref: 'refs/remotes/origin/main' }
  ]);
  assert.deepEqual(repository.calls.setBranchUpstream, [
    { name: 'main', upstream: 'origin/main' }
  ]);
  assert.equal(harness.infoMessages[0], 'Branch main was created and checked out from origin/main.');
  assert.deepEqual(harness.prepareRequests, []);
  assert.equal(harness.refreshCalls, 0);
});

test('checkoutResolvedReference creates a branch from tags instead of checking them out directly', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Tag, name: 'v1.2.3' })]
  });
  const harness = createServices();

  await checkoutResolvedReference(
    repository,
    { refName: 'v1.2.3', label: 'v1.2.3', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(repository.calls.checkout, []);
  assert.deepEqual(repository.calls.createBranch, [
    { name: 'v1.2.3', checkout: true, ref: 'refs/tags/v1.2.3' }
  ]);
  assert.equal(harness.infoMessages[0], 'Branch v1.2.3 was created and checked out from v1.2.3.');
  assert.deepEqual(harness.prepareRequests, []);
  assert.equal(harness.refreshCalls, 0);
});

test('deleteResolvedReference uses the tag name in the delete confirmation label', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    refs: [createRef({ type: RefType.Tag, name: 'v1.2.3' })]
  });
  const harness = createServices();

  await deleteResolvedReference(
    repository,
    { refName: 'v1.2.3', label: 'v1.2.3', kind: 'tag' },
    harness.services
  );

  assert.equal(harness.confirmRequests[0]?.message, 'Delete the Tag v1.2.3?');
  assert.equal(harness.confirmRequests[0]?.confirmLabel, 'Delete Tag: v1.2.3');
  assert.deepEqual(repository.calls.deleteTag, ['v1.2.3']);
  assert.equal(harness.infoMessages[0], 'Tag v1.2.3 was deleted.');
  assert.deepEqual(harness.refreshIntents, ['full-rebuild']);
});

test('recognizes the git error raised when clearing a missing upstream', () => {
  assert.equal(
    isMissingUpstreamConfigurationError({
      stderr: "fatal: branch 'release/2026-copy' has no upstream information"
    }),
    true
  );
  assert.equal(
    isMissingUpstreamConfigurationError({
      stderr: 'fatal: some other git error'
    }),
    false
  );
});

test('builds remote delete refspecs for Git API push calls', () => {
  assert.equal(buildRemoteBranchDeleteRefspec('feature/demo'), ':refs/heads/feature/demo');
  assert.equal(buildRemoteTagDeleteRefspec('v1.2.3'), ':refs/tags/v1.2.3');
});

test('gets remote names from Git API repository state before falling back to remote refs', () => {
  const repositoryWithRemotes = createRepository({
    root: '/workspace/repo',
    remotes: [
      { name: ' upstream ', isReadOnly: false },
      { name: '', isReadOnly: false },
      { name: 'origin', isReadOnly: false },
      { name: '  ', isReadOnly: false },
      { name: 'origin', isReadOnly: false }
    ],
    refs: [createRef({ type: RefType.RemoteHead, remote: 'fallback', name: 'fallback/main' })]
  });
  const repositoryWithRemoteRefs = createRepository({
    root: '/workspace/repo',
    refs: [
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/main' }),
      createRef({ type: RefType.RemoteHead, remote: ' upstream ', name: 'upstream/main' }),
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/feature' }),
      createRef({ type: RefType.RemoteHead, remote: '', name: 'blank/main' }),
      createRef({ type: RefType.RemoteHead, name: 'missing/main' }),
      createRef({ type: RefType.Head, remote: 'ignored', name: 'ignored' })
    ]
  });

  assert.deepEqual(getRepositoryRemoteNames(repositoryWithRemotes), ['origin', 'upstream']);
  assert.deepEqual(getRepositoryRemoteNames(repositoryWithRemoteRefs), ['origin', 'upstream']);
});

test('checkoutResolvedReference blocks workspace-changing operations while conflicts are unresolved', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'release/2026' })],
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();

  await checkoutResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(repository.calls.checkout, []);
  assert.equal(harness.warningMessages[0], 'Resolve the current conflicts in Source Control before checking out another reference.');
  assert.deepEqual(harness.warningMessageRequests[0]?.options, { modal: true });
  assert.equal(harness.sourceControlOpens, 1);
});

test('checkoutResolvedReference allows checkout with workspace changes', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'release/2026' })],
    workingTreeChanges: [createChange({ uriPath: '/workspace/repo/src/app.ts', status: Status.MODIFIED })]
  });
  const harness = createServices();

  await checkoutResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(harness.warningMessages, []);
  assert.deepEqual(repository.calls.checkout, ['release/2026']);
  assert.equal(harness.infoMessages[0], 'Checkout completed for release/2026.');
});

test('checkoutResolvedReference relies on repository listeners instead of issuing an explicit graph refresh', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'release/2026' })]
  });
  const harness = createServices();

  repository.checkout = async (treeish: string) => {
    repository.calls.checkout.push(treeish);
    assert.equal(harness.prepareRequests.length, 0);
  };

  await checkoutResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(repository.calls.checkout, ['release/2026']);
  assert.deepEqual(harness.prepareRequests, []);
  assert.deepEqual(harness.canceledPrepareRequests, []);
  assert.equal(harness.refreshCalls, 0);
});

test('checkoutResolvedReference cancels a prepared refresh when checkout fails', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'release/2026' })]
  });
  const harness = createServices();
  repository.checkout = async () => {
    throw new Error('boom');
  };

  await checkoutResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.equal(harness.refreshCalls, 0);
  assert.deepEqual(harness.canceledPrepareRequests, []);
  assert.match(harness.errorMessages[0] ?? '', /Could not check out the reference/);
});

test('createBranchFromResolvedReference creates a new branch from a local branch reference', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'release/2026' })]
  });
  const harness = createServices();

  await createBranchFromResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(repository.calls.checkout, []);
  assert.deepEqual(repository.calls.createBranch, [
    { name: 'release/2026-copy', checkout: true, ref: 'refs/heads/release/2026' }
  ]);
  assert.deepEqual(harness.upstreamClears, ['release/2026-copy']);
  assert.deepEqual(repository.calls.setBranchUpstream, []);
  assert.equal(harness.infoMessages[0], 'Branch release/2026-copy was created and checked out from release/2026.');
  assert.deepEqual(harness.prepareRequests, []);
  assert.equal(harness.refreshCalls, 0);
});

test('createBranchFromResolvedReference allows creating and checking out a branch with workspace changes', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'main' })],
    workingTreeChanges: [createChange({ uriPath: '/workspace/repo/src/app.ts', status: Status.MODIFIED })]
  });
  const harness = createServices({
    async promptBranchName() {
      return 'feature/wip';
    }
  });

  await createBranchFromResolvedReference(
    repository,
    { refName: 'main', label: 'main', kind: 'head' },
    harness.services
  );

  assert.deepEqual(harness.warningMessages, []);
  assert.deepEqual(repository.calls.createBranch, [
    { name: 'feature/wip', checkout: true, ref: 'refs/heads/main' }
  ]);
  assert.deepEqual(harness.upstreamClears, ['feature/wip']);
  assert.equal(harness.infoMessages[0], 'Branch feature/wip was created and checked out from main.');
});

test('createBranchFromResolvedReference still blocks branch creation while conflicts are unresolved', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'main' })],
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();

  await createBranchFromResolvedReference(
    repository,
    { refName: 'main', label: 'main', kind: 'head' },
    harness.services
  );

  assert.deepEqual(repository.calls.createBranch, []);
  assert.equal(harness.warningMessages[0], 'Resolve the current conflicts in Source Control before creating a new branch.');
  assert.equal(harness.sourceControlOpens, 1);
});

test('createBranchFromResolvedReference creates a new branch from an unreferenced commit hash', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();

  await createBranchFromResolvedReference(
    repository,
    { refName: '1234567890abcdef', label: '12345678', kind: 'commit' },
    harness.services
  );

  assert.deepEqual(repository.calls.createBranch, [
    { name: 'commit-12345678', checkout: true, ref: '1234567890abcdef' }
  ]);
  assert.deepEqual(repository.calls.setBranchUpstream, []);
  assert.deepEqual(harness.upstreamClears, ['commit-12345678']);
  assert.equal(harness.infoMessages[0], 'Branch commit-12345678 was created and checked out from 12345678.');
});

test('createBranchFromResolvedReference rejects invalid branch names before Git is called', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'release/2026' })]
  });
  const harness = createServices({
    async promptBranchName() {
      return '-bad';
    }
  });

  await createBranchFromResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(repository.calls.createBranch, []);
  assert.deepEqual(harness.resetBranches, []);
  assert.match(harness.errorMessages[0] ?? '', /Branch names cannot start with a dash/);
});

test('createBranchFromResolvedReference keeps tracking information for remote refs', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/feature/demo' })]
  });
  const harness = createServices();

  await createBranchFromResolvedReference(
    repository,
    { refName: 'origin/feature/demo', label: 'origin/feature/demo', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(repository.calls.createBranch, [
    { name: 'feature/demo', checkout: true, ref: 'refs/remotes/origin/feature/demo' }
  ]);
  assert.deepEqual(harness.upstreamClears, []);
  assert.deepEqual(repository.calls.setBranchUpstream, [
    { name: 'feature/demo', upstream: 'origin/feature/demo' }
  ]);
  assert.equal(harness.infoMessages[0], 'Branch feature/demo was created and checked out from origin/feature/demo.');
  assert.deepEqual(harness.prepareRequests, []);
  assert.equal(harness.refreshCalls, 0);
});

test('createBranchFromResolvedReference overwrites an existing local branch for remote refs when override is selected', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('develop'),
    refs: [
      createRef({ type: RefType.Head, name: 'feature/demo' }),
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/feature/demo' })
    ]
  });
  const harness = createServices({
    async promptRemoteBranchCheckout(options) {
      assert.deepEqual(options, {
        prompt: 'Create a New Local Branch Tracking origin/feature/demo',
        value: 'feature/demo',
        startPointRefName: 'origin/feature/demo',
        upstreamRefName: 'origin/feature/demo'
      });
      return { branchName: options.value, overrideBranchIfExists: true };
    }
  });

  await createBranchFromResolvedReference(
    repository,
    { refName: 'origin/feature/demo', label: 'origin/feature/demo', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Overwrite local branch feature/demo with origin/feature/demo? Local commits that are not reachable from another ref may be lost.',
      confirmLabel: 'Overwrite Branch'
    }
  ]);
  assert.deepEqual(harness.resetBranches, [
    { branchName: 'feature/demo', refName: 'refs/remotes/origin/feature/demo' }
  ]);
  assert.deepEqual(repository.calls.createBranch, []);
  assert.deepEqual(repository.calls.checkout, ['feature/demo']);
  assert.deepEqual(repository.calls.setBranchUpstream, [
    { name: 'feature/demo', upstream: 'origin/feature/demo' }
  ]);
  assert.equal(harness.infoMessages[0], 'Branch feature/demo was overwritten, checked out, and set to track origin/feature/demo.');
});

test('createBranchFromResolvedReference cancels existing local branch overwrite when destructive confirmation is dismissed', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('develop'),
    refs: [
      createRef({ type: RefType.Head, name: 'feature/demo' }),
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/feature/demo' })
    ]
  });
  const confirmRequests: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
  const harness = createServices({
    async promptRemoteBranchCheckout(options) {
      return { branchName: options.value, overrideBranchIfExists: true };
    },
    async confirm(options) {
      confirmRequests.push(options);
      return false;
    }
  });

  await createBranchFromResolvedReference(
    repository,
    { refName: 'origin/feature/demo', label: 'origin/feature/demo', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(confirmRequests, [
    {
      message: 'Overwrite local branch feature/demo with origin/feature/demo? Local commits that are not reachable from another ref may be lost.',
      confirmLabel: 'Overwrite Branch'
    }
  ]);
  assert.deepEqual(harness.resetBranches, []);
  assert.deepEqual(harness.resetCurrentBranchRefs, []);
  assert.deepEqual(repository.calls.createBranch, []);
  assert.deepEqual(repository.calls.checkout, []);
  assert.deepEqual(repository.calls.setBranchUpstream, []);
  assert.deepEqual(harness.infoMessages, []);
});

test('createBranchFromResolvedReference checks out an existing local branch when override is not selected', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('develop'),
    refs: [
      createRef({ type: RefType.Head, name: 'feature/demo' }),
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/feature/demo' })
    ]
  });
  const harness = createServices();

  await createBranchFromResolvedReference(
    repository,
    { refName: 'origin/feature/demo', label: 'origin/feature/demo', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(harness.resetBranches, []);
  assert.deepEqual(repository.calls.createBranch, []);
  assert.deepEqual(repository.calls.checkout, ['feature/demo']);
  assert.deepEqual(repository.calls.setBranchUpstream, []);
  assert.deepEqual(harness.infoMessages, ['Branch feature/demo was checked out without overwriting it.']);
});

test('createBranchFromResolvedReference cancels existing branch checkout options without mutation', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('develop'),
    refs: [
      createRef({ type: RefType.Head, name: 'feature/demo' }),
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/feature/demo' })
    ]
  });
  const harness = createServices({
    async promptRemoteBranchCheckout() {
      return undefined;
    }
  });

  await createBranchFromResolvedReference(
    repository,
    { refName: 'origin/feature/demo', label: 'origin/feature/demo', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(harness.resetBranches, []);
  assert.deepEqual(repository.calls.createBranch, []);
  assert.deepEqual(repository.calls.checkout, []);
  assert.deepEqual(repository.calls.setBranchUpstream, []);
  assert.deepEqual(harness.infoMessages, []);
});

test('checkoutResolvedReference overwrites the current local branch from a remote ref when override is selected', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo'),
    refs: [
      createRef({ type: RefType.Head, name: 'feature/demo' }),
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/feature/demo' })
    ]
  });
  const harness = createServices({
    async promptRemoteBranchCheckout(options) {
      assert.deepEqual(options, {
        prompt: 'Create a New Local Branch Tracking origin/feature/demo',
        value: 'feature/demo',
        startPointRefName: 'origin/feature/demo',
        upstreamRefName: 'origin/feature/demo'
      });
      return { branchName: options.value, overrideBranchIfExists: true };
    }
  });

  await checkoutResolvedReference(
    repository,
    { refName: 'origin/feature/demo', label: 'origin/feature/demo', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Overwrite current branch feature/demo with origin/feature/demo? Local commits that are not reachable from another ref may be lost.',
      confirmLabel: 'Overwrite Current Branch'
    }
  ]);
  assert.deepEqual(harness.resetBranches, []);
  assert.deepEqual(harness.resetCurrentBranchRefs, ['refs/remotes/origin/feature/demo']);
  assert.deepEqual(repository.calls.createBranch, []);
  assert.deepEqual(repository.calls.checkout, []);
  assert.deepEqual(repository.calls.setBranchUpstream, [
    { name: 'feature/demo', upstream: 'origin/feature/demo' }
  ]);
  assert.deepEqual(harness.warningMessages, []);
  assert.equal(
    harness.infoMessages[0],
    'Current branch feature/demo was overwritten and set to track origin/feature/demo.'
  );
});

for (const phase of ['before confirmation', 'during confirmation'] as const) {
  for (const area of ['workingTreeChanges', 'indexChanges', 'untrackedChanges'] as const) {
    test(`current branch overwrite refuses ${area} ${phase}`, async () => {
      const changes = phase === 'before confirmation' ? [createChange({ uriPath: '/workspace/repo/file.txt' })] : [];
      const repository = createRepository({
        root: '/workspace/repo', head: createHead('main'), [area]: changes,
        refs: [createRef({ type: RefType.Head, name: 'main' }),
          createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/main' })]
      });
      const harness = createServices({
        async promptRemoteBranchCheckout() { return { branchName: 'main', overrideBranchIfExists: true }; },
        async confirm() {
          if (phase === 'during confirmation') changes.push(createChange({ uriPath: '/workspace/repo/file.txt' }));
          return true;
        }
      });

      await checkoutResolvedReference(repository, { refName: 'origin/main', label: 'origin/main', kind: 'remote' }, harness.services);

      assert.deepEqual(harness.resetCurrentBranchRefs, []);
      assert.deepEqual(repository.calls.setBranchUpstream, []);
      assert.match(harness.warningMessages[0], /workspace must be clean/i);
    });
  }
}

test('checkoutResolvedReference cancels current local branch overwrite when destructive confirmation is dismissed', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [
      createRef({ type: RefType.Head, name: 'main' }),
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/main' })
    ]
  });
  const confirmRequests: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
  const harness = createServices({
    async promptRemoteBranchCheckout(options) {
      return { branchName: options.value, overrideBranchIfExists: true };
    },
    async confirm(options) {
      confirmRequests.push(options);
      return false;
    }
  });

  await checkoutResolvedReference(
    repository,
    { refName: 'origin/main', label: 'origin/main', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(confirmRequests, [
    {
      message: 'Overwrite current branch main with origin/main? Local commits that are not reachable from another ref may be lost.',
      confirmLabel: 'Overwrite Current Branch'
    }
  ]);
  assert.deepEqual(harness.resetBranches, []);
  assert.deepEqual(harness.resetCurrentBranchRefs, []);
  assert.deepEqual(repository.calls.createBranch, []);
  assert.deepEqual(repository.calls.checkout, []);
  assert.deepEqual(repository.calls.setBranchUpstream, []);
  assert.deepEqual(harness.infoMessages, []);
});

test('checkoutResolvedReference leaves current local branch untouched when override is not selected', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [
      createRef({ type: RefType.Head, name: 'main' }),
      createRef({ type: RefType.RemoteHead, remote: 'origin', name: 'origin/main' })
    ]
  });
  const harness = createServices();

  await checkoutResolvedReference(
    repository,
    { refName: 'origin/main', label: 'origin/main', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(harness.resetBranches, []);
  assert.deepEqual(harness.resetCurrentBranchRefs, []);
  assert.deepEqual(repository.calls.createBranch, []);
  assert.deepEqual(repository.calls.checkout, []);
  assert.deepEqual(repository.calls.setBranchUpstream, []);
  assert.deepEqual(harness.infoMessages, ['main is already checked out. Branch was not overwritten.']);
});

test('createBranchFromResolvedReference cancels a prepared refresh when branch creation fails', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Head, name: 'release/2026' })]
  });
  const harness = createServices();
  repository.createBranch = async () => {
    throw new Error('boom');
  };

  await createBranchFromResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.equal(harness.refreshCalls, 0);
  assert.deepEqual(harness.canceledPrepareRequests, []);
  assert.match(harness.errorMessages[0] ?? '', /Could not create the branch/);
});

test('createTagFromResolvedReference creates a local tag from a branch reference', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Tag, name: 'v1.1.0' })]
  });
  const harness = createServices({
    async promptTagName(options) {
      assert.equal(options.prompt, 'Create a New Tag from release/2026');
      assert.deepEqual(options.existingTagNames, ['v1.1.0']);
      return 'v1.2.0';
    }
  });

  await createTagFromResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(harness.createdTags, [
    { tagName: 'v1.2.0', refName: 'refs/heads/release/2026' }
  ]);
  assert.equal(harness.infoMessages[0], 'Tag v1.2.0 was created from release/2026.');
  assert.equal(harness.refreshCalls, 1);
  assert.deepEqual(harness.refreshIntents, ['full-rebuild']);
});

test('createTagFromResolvedReference creates a local tag from an unreferenced commit hash', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices({
    async promptTagName() {
      return 'v1.2.1';
    }
  });

  await createTagFromResolvedReference(
    repository,
    { refName: '1234567890abcdef', label: '12345678', kind: 'commit' },
    harness.services
  );

  assert.deepEqual(harness.createdTags, [
    { tagName: 'v1.2.1', refName: '1234567890abcdef' }
  ]);
  assert.equal(harness.infoMessages[0], 'Tag v1.2.1 was created from 12345678.');
  assert.equal(harness.refreshCalls, 1);
});

test('createTagFromResolvedReference rejects duplicate local tag names before creating a tag', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    refs: [createRef({ type: RefType.Tag, name: 'v1.2.0' })]
  });
  const harness = createServices({
    async promptTagName() {
      return 'v1.2.0';
    }
  });

  await createTagFromResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(harness.createdTags, []);
  assert.equal(harness.refreshCalls, 0);
  assert.equal(harness.errorMessages[0], 'Could not create the tag. Tag v1.2.0 already exists.');
});

test('createTagFromResolvedReference rejects invalid tag names before creating a tag', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices({
    async promptTagName() {
      return 'release candidate';
    }
  });

  await createTagFromResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(harness.createdTags, []);
  assert.equal(harness.refreshCalls, 0);
  assert.equal(harness.errorMessages[0], 'Could not create the tag. Tag names cannot contain spaces, control characters, or Git ref separators.');
});

test('createTagFromResolvedReference does nothing when tag name entry is canceled', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices({
    async promptTagName() {
      return undefined;
    }
  });

  await createTagFromResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(harness.createdTags, []);
  assert.deepEqual(harness.infoMessages, []);
  assert.equal(harness.refreshCalls, 0);
});

test('createTagFromResolvedReference blocks tag creation while conflicts are unresolved', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();

  await createTagFromResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(harness.createdTags, []);
  assert.equal(harness.warningMessages[0], 'Resolve the current conflicts in Source Control before creating a new tag.');
  assert.deepEqual(harness.warningMessageRequests[0]?.options, { modal: true });
  assert.equal(harness.sourceControlOpens, 1);
});

test('createTagFromResolvedReference surfaces tag creation failures', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  harness.services.referenceManager.createTag = async () => {
    throw createGitError({
      stderr: "fatal: tag 'v1.0.0' already exists"
    });
  };

  await createTagFromResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(harness.createdTags, []);
  assert.equal(harness.refreshCalls, 0);
  assert.equal(harness.errorMessages[0], "Could not create the tag. fatal: tag 'v1.0.0' already exists");
});

test('pushTagResolvedReference pushes a local tag to the only configured remote', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  await pushTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.confirmRequests, [
    { message: 'Push tag v1.2.0 to origin?', confirmLabel: 'Push Tag: v1.2.0' }
  ]);
  assert.deepEqual(harness.pushedTags, [
    { remoteName: 'origin', tagName: 'v1.2.0' }
  ]);
  assert.equal(harness.infoMessages[0], 'Tag v1.2.0 was pushed to origin.');
  assert.deepEqual(harness.progressEvents, completedProgress('Pushing tag v1.2.0...', 'subtle'));
  assert.deepEqual(harness.refreshRequests, []);
});

test('pushTagResolvedReference lets users choose when multiple remotes exist', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices({
    async pickRemoteName(items, placeHolder) {
      assert.deepEqual(items, ['origin', 'upstream']);
      assert.equal(placeHolder, 'Choose a remote for the tag push');
      return 'upstream';
    }
  });
  harness.services.referenceManager.getRemoteNames = async () => ['origin', 'upstream'];

  await pushTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.pushedTags, [
    { remoteName: 'upstream', tagName: 'v1.2.0' }
  ]);
  assert.equal(harness.infoMessages[0], 'Tag v1.2.0 was pushed to upstream.');
  assert.deepEqual(harness.refreshRequests, []);
});

test('pushTagResolvedReference does nothing when remote selection is canceled', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices({
    async pickRemoteName() {
      return undefined;
    }
  });
  harness.services.referenceManager.getRemoteNames = async () => ['origin', 'upstream'];

  await pushTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.pushedTags, []);
  assert.deepEqual(harness.confirmRequests, []);
  assert.deepEqual(harness.infoMessages, []);
});

test('pushTagResolvedReference reports when no remotes are configured', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  harness.services.referenceManager.getRemoteNames = async () => [];

  await pushTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.pushedTags, []);
  assert.equal(harness.infoMessages[0], 'No Git remote is configured for this repository.');
});

test('pushTagResolvedReference does nothing when confirmation is canceled', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices({
    async confirm() {
      return false;
    }
  });

  await pushTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.pushedTags, []);
  assert.deepEqual(harness.infoMessages, []);
});

test('pushTagResolvedReference blocks tag push while conflicts are unresolved', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();

  await pushTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.pushedTags, []);
  assert.equal(harness.warningMessages[0], 'Resolve the current conflicts in Source Control before pushing a tag.');
  assert.equal(harness.sourceControlOpens, 1);
});

test('pushTagResolvedReference surfaces push failures', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  harness.services.referenceManager.pushTag = async () => {
    throw createGitError({
      stderr: 'remote rejected'
    });
  };

  await pushTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.pushedTags, []);
  assert.deepEqual(harness.progressEvents, completedProgress('Pushing tag v1.2.0...', 'subtle'));
  assert.deepEqual(harness.refreshRequests, []);
  assert.equal(harness.errorMessages[0], 'Could not push the tag. remote rejected');
});

test('pushTagResolvedReference shows remote permission failures as modal errors', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  harness.services.referenceManager.pushTag = async () => {
    throw createGitError({
      stderr: 'remote: Write access to repository not granted.'
    });
  };

  await pushTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.pushedTags, []);
  assert.equal(harness.errorMessageRequests[0]?.options?.modal, true);
  assert.equal(harness.errorMessages[0], 'Could not push the tag. remote: Write access to repository not granted.');
});

test('pushTagResolvedReference opens Source Control when Git authentication needs an interactive prompt', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  harness.services.referenceManager.pushTag = async () => {
    throw createGitError({
      stderr: "fatal: could not read Username for 'https://github.com': terminal prompts disabled",
      exitCode: 128
    });
  };

  await pushTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.pushedTags, []);
  assert.equal(harness.sourceControlOpens, 1);
  assert.match(
    harness.errorMessages[0],
    /Git authentication is unavailable for this operation/
  );
  assert.match(
    harness.errorMessages[0],
    /Git: Push Tags/
  );
});

test('deleteRemoteTagResolvedReference deletes a tag from the only configured remote', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();

  await deleteRemoteTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Delete tag v1.2.0 from origin?\n\nThis removes the tag from the remote repository for everyone. The local tag will remain unchanged.',
      confirmLabel: 'Delete Remote Tag: v1.2.0'
    }
  ]);
  assert.deepEqual(harness.deletedRemoteTags, [
    { remoteName: 'origin', tagName: 'v1.2.0' }
  ]);
  assert.equal(harness.infoMessages[0], 'Tag v1.2.0 was deleted from origin.');
  assert.deepEqual(
    harness.progressEvents,
    completedProgress('Deleting remote tag v1.2.0...', 'subtle')
  );
  assert.deepEqual(harness.refreshRequests, []);
});

test('deleteRemoteTagResolvedReference lets users choose when multiple remotes exist', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices({
    async pickRemoteName(items, placeHolder) {
      assert.deepEqual(items, ['origin', 'upstream']);
      assert.equal(placeHolder, 'Choose a remote to delete the tag from');
      return 'upstream';
    }
  });
  harness.services.referenceManager.getRemoteNames = async () => ['origin', 'upstream'];

  await deleteRemoteTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteTags, [
    { remoteName: 'upstream', tagName: 'v1.2.0' }
  ]);
  assert.equal(harness.infoMessages[0], 'Tag v1.2.0 was deleted from upstream.');
});

test('deleteRemoteTagResolvedReference does nothing when remote selection is canceled', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices({
    async pickRemoteName() {
      return undefined;
    }
  });
  harness.services.referenceManager.getRemoteNames = async () => ['origin', 'upstream'];

  await deleteRemoteTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteTags, []);
  assert.deepEqual(harness.confirmRequests, []);
  assert.deepEqual(harness.infoMessages, []);
});

test('deleteRemoteTagResolvedReference reports when no remotes are configured', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  harness.services.referenceManager.getRemoteNames = async () => [];

  await deleteRemoteTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteTags, []);
  assert.equal(harness.infoMessages[0], 'No Git remote is configured for this repository.');
});

test('deleteRemoteTagResolvedReference does nothing when confirmation is canceled', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices({
    async confirm() {
      return false;
    }
  });

  await deleteRemoteTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteTags, []);
  assert.deepEqual(harness.infoMessages, []);
});

test('deleteRemoteTagResolvedReference blocks remote tag deletion while conflicts are unresolved', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();

  await deleteRemoteTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteTags, []);
  assert.equal(harness.warningMessages[0], 'Resolve the current conflicts in Source Control before deleting a remote tag.');
  assert.equal(harness.sourceControlOpens, 1);
});

test('deleteRemoteTagResolvedReference surfaces remote tag deletion failures', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  harness.services.referenceManager.deleteRemoteTag = async () => {
    throw createGitError({
      stderr: 'remote ref does not exist'
    });
  };

  await deleteRemoteTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteTags, []);
  assert.deepEqual(
    harness.progressEvents,
    completedProgress('Deleting remote tag v1.2.0...', 'subtle')
  );
  assert.deepEqual(harness.refreshRequests, []);
  assert.equal(harness.errorMessages[0], 'Could not delete the remote tag. remote ref does not exist');
});

test('deleteRemoteTagResolvedReference shows remote permission failures as modal errors', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  harness.services.referenceManager.deleteRemoteTag = async () => {
    throw createGitError({
      stderr: 'ERROR: Permission to owner/project.git denied to user.'
    });
  };

  await deleteRemoteTagResolvedReference(
    repository,
    { refName: 'v1.2.0', label: 'v1.2.0', kind: 'tag' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteTags, []);
  assert.equal(harness.errorMessageRequests[0]?.options?.modal, true);
  assert.equal(harness.errorMessages[0], 'Could not delete the remote tag. ERROR: Permission to owner/project.git denied to user.');
});

test('publishLocalBranchResolvedReference publishes the current branch and sets upstream', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo')
  });
  const harness = createServices();

  await publishLocalBranchResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'head' },
    harness.services
  );

  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Publish branch feature/demo to origin?',
      confirmLabel: 'Publish Branch: feature/demo'
    }
  ]);
  assert.deepEqual(repository.calls.push, [
    { remoteName: 'origin', branchName: 'feature/demo', setUpstream: true }
  ]);
  assert.equal(harness.infoMessages[0], 'Branch feature/demo was published to origin/feature/demo.');
  assert.deepEqual(harness.progressEvents, completedProgress('Publishing branch feature/demo...', 'subtle'));
  assert.deepEqual(harness.refreshIntents, ['full-rebuild']);
});

test('publishLocalBranchResolvedReference lets users choose when multiple remotes exist', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    refs: [createRef({ type: RefType.Head, name: 'feature/demo' })]
  });
  const harness = createServices({
    async pickRemoteName(items, placeHolder) {
      assert.deepEqual(items, ['origin', 'upstream']);
      assert.equal(placeHolder, 'Choose a remote for the branch publish');
      return 'upstream';
    }
  });
  harness.services.referenceManager.getRemoteNames = async () => ['origin', 'upstream'];

  await publishLocalBranchResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(repository.calls.push, [
    { remoteName: 'upstream', branchName: 'feature/demo', setUpstream: true }
  ]);
  assert.equal(harness.infoMessages[0], 'Branch feature/demo was published to upstream/feature/demo.');
});

test('publishLocalBranchResolvedReference reports when the branch already tracks a remote', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo', 1, 0, { remote: 'origin', name: 'feature/demo' })
  });
  const harness = createServices();

  await publishLocalBranchResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'head' },
    harness.services
  );

  assert.deepEqual(repository.calls.push, []);
  assert.deepEqual(harness.confirmRequests, []);
  assert.equal(
    harness.infoMessages[0],
    'feature/demo already tracks origin/feature/demo. Use Sync to update the remote branch.'
  );
});

test('publishLocalBranchResolvedReference publishes a branch with inherited upstream tracking', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('teste01', 0, 0, { remote: 'origin', name: 'auth_version' })
  });
  const harness = createServices();

  await publishLocalBranchResolvedReference(
    repository,
    { refName: 'teste01', label: 'teste01', kind: 'head' },
    harness.services
  );

  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Publish branch teste01 to origin?\n\nIt currently tracks origin/auth_version. Publishing will update upstream tracking to origin/teste01.',
      confirmLabel: 'Publish Branch: teste01'
    }
  ]);
  assert.deepEqual(repository.calls.push, [
    { remoteName: 'origin', branchName: 'teste01', setUpstream: true }
  ]);
  assert.equal(harness.infoMessages[0], 'Branch teste01 was published to origin/teste01.');
  assert.deepEqual(harness.refreshIntents, ['full-rebuild']);
});

test('publishLocalBranchResolvedReference does nothing when remote selection is canceled', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo')
  });
  const harness = createServices({
    async pickRemoteName() {
      return undefined;
    }
  });
  harness.services.referenceManager.getRemoteNames = async () => ['origin', 'upstream'];

  await publishLocalBranchResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'head' },
    harness.services
  );

  assert.deepEqual(repository.calls.push, []);
  assert.deepEqual(harness.confirmRequests, []);
  assert.deepEqual(harness.infoMessages, []);
});

test('publishLocalBranchResolvedReference reports when no remotes are configured', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo')
  });
  const harness = createServices();
  harness.services.referenceManager.getRemoteNames = async () => [];

  await publishLocalBranchResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'head' },
    harness.services
  );

  assert.deepEqual(repository.calls.push, []);
  assert.equal(harness.infoMessages[0], 'No Git remote is configured for this repository.');
});

test('publishLocalBranchResolvedReference blocks branch publish while conflicts are unresolved', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo'),
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();

  await publishLocalBranchResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'head' },
    harness.services
  );

  assert.deepEqual(repository.calls.push, []);
  assert.equal(harness.warningMessages[0], 'Resolve the current conflicts in Source Control before publishing a branch.');
  assert.equal(harness.sourceControlOpens, 1);
});

test('publishLocalBranchResolvedReference opens Source Control when Git authentication needs an interactive prompt', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo')
  });
  const harness = createServices();
  repository.push = async () => {
    throw createGitError({
      stderr: "fatal: could not read Username for 'https://github.com': terminal prompts disabled",
      exitCode: 128
    });
  };

  await publishLocalBranchResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'head' },
    harness.services
  );

  assert.equal(harness.sourceControlOpens, 1);
  assert.match(
    harness.errorMessages[0],
    /Git authentication is unavailable for this operation/
  );
  assert.match(
    harness.errorMessages[0],
    /Git: Publish Branch/
  );
});

test('publishLocalBranchResolvedReference shows remote permission failures as modal errors', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo')
  });
  const harness = createServices();
  repository.push = async () => {
    throw createGitError({
      stderr: 'remote: Write access to repository not granted.'
    });
  };

  await publishLocalBranchResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'head' },
    harness.services
  );

  assert.equal(harness.errorMessageRequests[0]?.options?.modal, true);
  assert.equal(harness.errorMessages[0], 'Could not publish the branch. remote: Write access to repository not granted.');
});

test('syncCurrentHeadWithUpstream pulls and pushes when the current branch is diverged from upstream', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 2, 1, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();

  const didSync = await syncCurrentHeadWithUpstream(repository, harness.services);

  assert.equal(didSync, true);
  assert.deepEqual(repository.calls.pull, [true]);
  assert.deepEqual(repository.calls.push, [
    { remoteName: undefined, branchName: undefined, setUpstream: undefined }
  ]);
  assert.equal(harness.infoMessages[0], 'main was synchronized with origin/main.');
  assert.deepEqual(harness.progressEvents, completedProgress('Synchronizing branch main...', 'blocking'));
  assert.equal(harness.refreshCalls, 1);
  assert.deepEqual(harness.refreshIntents, ['full-rebuild']);
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('syncCurrentHeadWithUpstream uses a full rebuild after push-only sync', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 2, 0, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();
  repository.push = async (remoteName?: string, branchName?: string, setUpstream?: boolean) => {
    assert.equal(harness.prepareRequests.length, 1);
    assert.equal(harness.refreshCalls, 0);
    repository.calls.push.push({ remoteName, branchName, setUpstream });
  };

  const didSync = await syncCurrentHeadWithUpstream(repository, harness.services);

  assert.equal(didSync, true);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.push, [
    { remoteName: undefined, branchName: undefined, setUpstream: undefined }
  ]);
  assert.equal(harness.infoMessages[0], 'main was pushed to origin/main.');
  assert.equal(harness.refreshCalls, 1);
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('syncCurrentHeadWithUpstream uses a full rebuild after pull-only sync', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 2, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();

  const didSync = await syncCurrentHeadWithUpstream(repository, harness.services);

  assert.equal(didSync, true);
  assert.deepEqual(repository.calls.pull, [true]);
  assert.deepEqual(repository.calls.push, []);
  assert.equal(harness.infoMessages[0], 'main was updated from origin/main.');
  assert.equal(harness.refreshCalls, 1);
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('syncCurrentHeadWithUpstream reports when the current branch is already synchronized', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 0, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();

  const didSync = await syncCurrentHeadWithUpstream(repository, harness.services);

  assert.equal(didSync, false);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.push, []);
  assert.equal(harness.infoMessages[0], 'main is already synchronized with origin/main.');
  assert.equal(harness.refreshCalls, 0);
});

test('syncCurrentHeadWithUpstream refuses when the current branch has no upstream', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();

  const didSync = await syncCurrentHeadWithUpstream(repository, harness.services);

  assert.equal(didSync, false);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.push, []);
  assert.equal(harness.infoMessages[0], 'The current branch is not tracking a remote branch.');
});

test('syncCurrentHeadWithUpstream refuses inherited upstream tracking for a newly branched HEAD', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('teste01', 1, 0, { remote: 'origin', name: 'auth_version_copy' })
  });
  const harness = createServices();

  const didSync = await syncCurrentHeadWithUpstream(repository, harness.services);

  assert.equal(didSync, false);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.push, []);
  assert.equal(
    harness.infoMessages[0],
    'teste01 is tracking origin/auth_version_copy. Publish the branch to update upstream tracking before synchronizing.'
  );
});

test('syncCurrentHeadWithUpstream blocks pull-based sync while the workspace is dirty', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 1, { remote: 'origin', name: 'main' }),
    workingTreeChanges: [createChange({ uriPath: '/workspace/repo/src/app.ts', status: Status.MODIFIED })]
  });
  const harness = createServices();

  const didSync = await syncCurrentHeadWithUpstream(repository, harness.services);

  assert.equal(didSync, false);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.push, []);
  assert.equal(
    harness.warningMessages[0],
    'The workspace must be clean before synchronizing the current branch. Review, stash, or commit the current changes first.'
  );
  assert.equal(harness.sourceControlOpens, 0);
});

test('syncCurrentHeadWithUpstream opens Source Control when pull leaves conflicts to resolve', async () => {
  const mergeChanges = [] as ReturnType<typeof createChange>[];
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 1, { remote: 'origin', name: 'main' }),
    mergeChanges
  });
  repository.pull = async () => {
    mergeChanges.push(createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED }));
    throw createGitError({
      gitErrorCode: 'Conflict',
      stderr: 'Pull stopped because there are merge conflicts.'
    });
  };
  const harness = createServices();

  const didSync = await syncCurrentHeadWithUpstream(repository, harness.services);

  assert.equal(didSync, false);
  assert.equal(
    harness.errorMessages[0],
    'Could not synchronize the current branch. Pull stopped because there are merge conflicts. [Conflict]'
  );
  assert.equal(harness.sourceControlOpens, 1);
});

test('syncCurrentHeadWithUpstream does not wait for the error message to close after sync fails', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 0, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();
  let errorMessageShown: string | undefined;
  let closeErrorMessage: (() => void) | undefined;
  repository.push = async () => {
    throw createGitError({
      stderr: "fatal: could not read Username for 'https://github.com': terminal prompts disabled",
      exitCode: 128
    });
  };
  harness.services.ui.showErrorMessage = async (message) => {
    errorMessageShown = message;
    await new Promise<void>((resolve) => {
      closeErrorMessage = resolve;
    });
  };

  const didSyncPromise = syncCurrentHeadWithUpstream(repository, harness.services);
  const didSync = await Promise.race([
    didSyncPromise,
    new Promise<'pending'>((resolve) => setImmediate(() => resolve('pending')))
  ]);

  assert.equal(didSync, false);
  assert.equal(
    errorMessageShown,
    "Could not synchronize the current branch. fatal: could not read Username for 'https://github.com': terminal prompts disabled (exit code: 128)"
  );
  assert.deepEqual(harness.canceledPrepareRequests, harness.prepareRequests);

  closeErrorMessage?.();
  assert.equal(await didSyncPromise, false);
});

test('syncCurrentHeadWithUpstream waits for modal remote permission failures', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 0, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();
  let errorMessageShown: string | undefined;
  let errorMessageModal: boolean | undefined;
  let closeErrorMessage: (() => void) | undefined;
  repository.push = async () => {
    throw createGitError({
      stderr: 'remote: Write access to repository not granted.'
    });
  };
  harness.services.ui.showErrorMessage = async (message, options) => {
    errorMessageShown = message;
    errorMessageModal = options?.modal;
    await new Promise<void>((resolve) => {
      closeErrorMessage = resolve;
    });
  };

  const didSyncPromise = syncCurrentHeadWithUpstream(repository, harness.services);
  const didSync = await Promise.race([
    didSyncPromise,
    new Promise<'pending'>((resolve) => setImmediate(() => resolve('pending')))
  ]);

  assert.equal(didSync, 'pending');
  assert.equal(errorMessageModal, true);
  assert.equal(
    errorMessageShown,
    'Could not synchronize the current branch. remote: Write access to repository not granted.'
  );
  assert.deepEqual(harness.canceledPrepareRequests, harness.prepareRequests);

  closeErrorMessage?.();
  assert.equal(await didSyncPromise, false);
});

test('mergeResolvedReference preserves the self-merge guard', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();

  await mergeResolvedReference(
    repository,
    { refName: 'main', label: 'main', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(repository.calls.merge, []);
  assert.equal(harness.infoMessages[0], 'The current branch cannot be merged into itself.');
});

test('mergeResolvedReference fully qualifies a branch when a tag can share its short name', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();

  await mergeResolvedReference(
    repository,
    { refName: 'collision', label: 'collision', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(repository.calls.merge, ['refs/heads/collision']);
});

test('mergeResolvedReference prevents merges that are already ancestors of HEAD', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();
  harness.services.ancestryInspector.isRefAncestorOfHead = async () => true;

  await mergeResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.deepEqual(repository.calls.merge, []);
  assert.equal(harness.infoMessages[0], 'release/2026 is already contained in main.');
});

test('mergeResolvedReference shows a modal error and updates graph state when the merge leaves conflicts to resolve', async () => {
  const mergeChanges = [] as ReturnType<typeof createChange>[];
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    mergeChanges
  });
  repository.merge = async () => {
    mergeChanges.push(createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED }));
    throw createGitError({
      gitErrorCode: 'Conflict',
      stderr: 'Automatic merge failed; fix conflicts and then commit the result.'
    });
  };
  const harness = createServices();

  await mergeResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.equal(
    harness.errorMessages[0],
    'Merge did not complete. If there were conflicts, finish it in the VS Code Source Control experience. Automatic merge failed; fix conflicts and then commit the result. [Conflict]'
  );
  assert.deepEqual(harness.errorMessageRequests[0]?.options, {
    modal: true,
    detail: 'Resolve the conflicts in Source Control or abort the merge from the HEAD reference before continuing.'
  });
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
  assert.equal(harness.sourceControlOpens, 0);
});

test('mergeResolvedReference refreshes conflict state before waiting for the modal error to close', async () => {
  const mergeChanges = [] as ReturnType<typeof createChange>[];
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    mergeChanges
  });
  repository.merge = async () => {
    mergeChanges.push(createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED }));
    throw createGitError({ gitErrorCode: 'Conflict' });
  };
  let closeErrorMessage: (() => void) | undefined;
  let errorOptions: RefActionMessageOptions | undefined;
  const harness = createServices({
    async showErrorMessage(_message, options) {
      errorOptions = options;
      await new Promise<void>((resolve) => {
        closeErrorMessage = resolve;
      });
    }
  });

  const mergePromise = mergeResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );
  const resultBeforeDismissal = await Promise.race([
    mergePromise.then(() => 'completed' as const),
    new Promise<'pending'>((resolve) => setImmediate(() => resolve('pending')))
  ]);

  assert.equal(resultBeforeDismissal, 'pending');
  assert.equal(errorOptions?.modal, true);
  assert.equal(harness.refreshCalls, 1);

  closeErrorMessage?.();
  await mergePromise;
});

test('mergeResolvedReference omits conflict-only detail from generic merge errors', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  repository.merge = async () => {
    throw createGitError({ stderr: 'merge failed before changing the workspace' });
  };
  const harness = createServices();

  await mergeResolvedReference(
    repository,
    { refName: 'release/2026', label: 'release/2026', kind: 'branch' },
    harness.services
  );

  assert.equal(harness.errorMessageRequests[0]?.options, undefined);
  assert.equal(harness.refreshCalls, 0);
});

test('abortCurrentMerge aborts conflicted merges after confirmation', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();

  await abortCurrentMerge(repository, harness.services);

  assert.equal(harness.abortedMerges, 1);
  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Abort the current merge?\n\nConflict resolutions and staged merge changes from this merge may be discarded.',
      confirmLabel: 'Abort Merge'
    }
  ]);
  assert.equal(harness.infoMessages[0], 'Merge aborted. Workspace restored to the pre-merge state.');
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('abortCurrentMerge does nothing when there is no conflicted merge', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const harness = createServices();

  await abortCurrentMerge(repository, harness.services);

  assert.equal(harness.abortedMerges, 0);
  assert.deepEqual(harness.confirmRequests, []);
  assert.equal(harness.infoMessages[0], 'There is no conflicted merge to abort.');
});

test('abortCurrentMerge keeps conflicts visible when abort fails', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();
  harness.services.referenceManager.abortMerge = async () => {
    throw createGitError({
      stderr: 'fatal: There is no merge to abort'
    });
  };

  await abortCurrentMerge(repository, harness.services);

  assert.equal(harness.errorMessages[0], 'Could not abort the current merge. fatal: There is no merge to abort');
  assert.equal(harness.sourceControlOpens, 1);
});

test('saveCurrentWorkspaceToStash saves dirty workspace changes and refreshes the graph', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    workingTreeChanges: [createChange({ uriPath: '/workspace/repo/src/app.ts' })]
  });
  const harness = createServices();

  await saveCurrentWorkspaceToStash(repository, harness.services);

  assert.equal(harness.stashSaves, 1);
  assert.equal(harness.infoMessages[0], 'Workspace changes were saved to stash.');
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('saveCurrentWorkspaceToStash does nothing when the workspace is clean', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const harness = createServices();

  await saveCurrentWorkspaceToStash(repository, harness.services);

  assert.equal(harness.stashSaves, 0);
  assert.equal(harness.infoMessages[0], 'There are no workspace changes to stash.');
  assert.equal(harness.refreshCalls, 0);
});

test('saveCurrentWorkspaceToStash opens Source Control when conflicts are present', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();

  await saveCurrentWorkspaceToStash(repository, harness.services);

  assert.equal(harness.stashSaves, 0);
  assert.equal(
    harness.warningMessages[0],
    'Resolve the current conflicts in Source Control before saving workspace changes to a stash.'
  );
  assert.equal(harness.sourceControlOpens, 1);
});

test('applyStashResolvedReference applies a stash after confirmation', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const harness = createServices();

  await applyStashResolvedReference(
    repository,
    { refName: 'stash', label: 'stash', kind: 'stash' },
    harness.services
  );

  assert.deepEqual(harness.stashApplies, ['stash']);
  assert.deepEqual(harness.confirmRequests, [
    { message: 'Apply stash to the workspace?', confirmLabel: 'Stash Apply' }
  ]);
  assert.equal(harness.infoMessages[0], 'stash was applied to the workspace.');
  assert.deepEqual(harness.progressEvents, completedProgress('Applying stash...', 'blocking'));
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('applyStashResolvedReference requires a clean workspace', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    workingTreeChanges: [createChange({ uriPath: '/workspace/repo/src/app.ts' })]
  });
  const harness = createServices();

  await applyStashResolvedReference(
    repository,
    { refName: 'stash', label: 'stash', kind: 'stash' },
    harness.services
  );

  assert.deepEqual(harness.stashApplies, []);
  assert.equal(
    harness.warningMessages[0],
    'The workspace must be clean before applying a stash. Review, stash, or commit the current changes first.'
  );
});

test('applyStashResolvedReference refreshes and opens Source Control when conflicts are left behind', async () => {
  const mergeChanges = [] as ReturnType<typeof createChange>[];
  const repository = createRepository({
    root: '/workspace/repo',
    mergeChanges
  });
  const harness = createServices();
  harness.services.referenceManager.stashApply = async () => {
    mergeChanges.push(createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED }));
    throw createGitError({
      gitErrorCode: 'Conflict',
      stderr: 'CONFLICT (content): Merge conflict in src/conflict.ts'
    });
  };

  await applyStashResolvedReference(
    repository,
    { refName: 'stash', label: 'stash', kind: 'stash' },
    harness.services
  );

  assert.equal(
    harness.errorMessages[0],
    'Could not apply the stash. CONFLICT (content): Merge conflict in src/conflict.ts [Conflict]'
  );
  assert.equal(harness.sourceControlOpens, 1);
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('popStashResolvedReference pops a stash after confirmation', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const harness = createServices();

  await popStashResolvedReference(
    repository,
    { refName: 'stash', label: 'stash', kind: 'stash' },
    harness.services
  );

  assert.deepEqual(harness.stashPops, ['stash']);
  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Pop stash into the workspace?\n\nThe stash entry is removed if it applies cleanly.',
      confirmLabel: 'Stash Pop'
    }
  ]);
  assert.equal(harness.infoMessages[0], 'stash was popped into the workspace.');
  assert.deepEqual(harness.progressEvents, completedProgress('Popping stash...', 'blocking'));
});

test('dropStashResolvedReference removes a stash even when the workspace is dirty', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    workingTreeChanges: [createChange({ uriPath: '/workspace/repo/src/app.ts' })]
  });
  const harness = createServices();

  await dropStashResolvedReference(
    repository,
    { refName: 'stash', label: 'stash', kind: 'stash' },
    harness.services
  );

  assert.deepEqual(harness.stashDrops, ['stash']);
  assert.deepEqual(harness.progressEvents, []);
  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Remove stash?\n\nThis deletes the stash entry from the repository.',
      confirmLabel: 'Remove Stash'
    }
  ]);
  assert.equal(harness.infoMessages[0], 'stash was removed.');
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('resetCurrentBranchToCommit resets a clean current branch and refreshes the graph', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 2, 0, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();

  const didReset = await resetCurrentBranchToCommit(repository, 'abc123', 'abc123', harness.services);

  assert.equal(didReset, true);
  assert.deepEqual(harness.resetCurrentBranchRefs, ['abc123']);
  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Reset local branch main to abc123?\n\nThis runs git reset --hard abc123. Local commits after abc123 may be lost if they are not reachable from another ref.',
      confirmLabel: 'Reset to abc123'
    }
  ]);
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
  assert.equal(harness.infoMessages[0], 'main was reset to abc123.');
  assert.deepEqual(harness.progressEvents, completedProgress('Resetting main to abc123...', 'blocking'));
});

test('resetCurrentBranchToCommit requires a clean workspace', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main'),
    workingTreeChanges: [createChange({ uriPath: '/workspace/repo/src/app.ts', status: Status.MODIFIED })]
  });
  const harness = createServices();

  const didReset = await resetCurrentBranchToCommit(repository, 'abc123', 'abc123', harness.services);

  assert.equal(didReset, false);
  assert.deepEqual(harness.resetCurrentBranchRefs, []);
  assert.deepEqual(harness.confirmRequests, []);
  assert.equal(harness.warningMessages[0], 'The workspace must be clean before resetting main to abc123. Review, stash, or commit the current changes first.');
  assert.deepEqual(harness.warningMessageRequests[0]?.options, { modal: true });
});

test('pushCurrentBranchToUpstream pushes the current branch to its upstream', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 0, { remote: 'origin', name: 'main' })
  });
  const harness = createServices({
    async pickCurrentBranchPushMode() {
      throw new Error('The toolbar-selected push mode should bypass the mode picker.');
    }
  });

  const didPush = await pushCurrentBranchToUpstream(repository, harness.services, 'normal');

  assert.equal(didPush, true);
  assert.deepEqual(harness.currentBranchPushes, [{ remoteName: 'origin', branchName: 'main', mode: 'normal' }]);
  assert.deepEqual(harness.confirmRequests, []);
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'projection-only',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state'],
    clearSnapshotCache: false,
    loadingMode: 'subtle'
  });
  assert.equal(harness.infoMessages[0], 'main was pushed to origin/main.');
});

test('pushCurrentBranchToUpstream does not refresh when push is canceled outside the extension', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 0, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();
  let pushAttempts = 0;
  Object.assign(harness.services.referenceManager, {
    async pushCurrentBranch() {
      pushAttempts += 1;
      return false;
    }
  });

  const didPush = await pushCurrentBranchToUpstream(repository, harness.services);

  assert.equal(didPush, false);
  assert.equal(pushAttempts, 1);
  assert.equal(harness.refreshCalls, 0);
  assert.equal(harness.prepareRequests.length, 1);
  assert.deepEqual(harness.canceledPrepareRequests, harness.prepareRequests);
  assert.deepEqual(harness.infoMessages, []);
});

test('pushCurrentBranchToUpstream can force push with lease', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 1, { remote: 'origin', name: 'origin/main' })
  });
  const harness = createServices({
    async pickCurrentBranchPushMode() {
      return 'force-with-lease';
    }
  });

  const didPush = await pushCurrentBranchToUpstream(repository, harness.services);

  assert.equal(didPush, true);
  assert.deepEqual(harness.currentBranchPushes, [{ remoteName: 'origin', branchName: 'main', mode: 'force-with-lease' }]);
  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Force push main to origin/main?\n\nThis rewrites the remote branch only if it has not changed since your last fetch. Use this only when you intentionally moved the local branch history.',
      confirmLabel: 'Force Push With Lease'
    }
  ]);
  assert.equal(harness.infoMessages[0], 'main was force pushed to origin/main.');
});

test('pushCurrentBranchToUpstream can force push without lease', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 1, { remote: 'origin', name: 'origin/main' })
  });
  const harness = createServices({
    async pickCurrentBranchPushMode() {
      return 'force';
    }
  });

  const didPush = await pushCurrentBranchToUpstream(repository, harness.services);

  assert.equal(didPush, true);
  assert.deepEqual(harness.currentBranchPushes, [{ remoteName: 'origin', branchName: 'main', mode: 'force' }]);
  assert.deepEqual(harness.confirmRequests, [
    {
      message: 'Force push main to origin/main?\n\nThis rewrites the remote branch without checking whether someone else updated it. Use this only when you intentionally moved the local branch history.',
      confirmLabel: 'Force Push'
    }
  ]);
  assert.equal(harness.infoMessages[0], 'main was force pushed to origin/main.');
});

test('getForcePushMode maps both force options to VS Code Git API force modes', () => {
  assert.equal(getForcePushMode('normal'), undefined);
  assert.equal(getForcePushMode('force-with-lease'), ForcePushMode.ForceWithLease);
  assert.equal(getForcePushMode('force'), ForcePushMode.Force);
});

test('pushCurrentBranchWithMode passes force-with-lease through the VS Code Git API force parameter', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 1, { remote: 'origin', name: 'origin/main' })
  });

  const didPush = await pushCurrentBranchWithMode(
    repository,
    'origin',
    'main',
    'force-with-lease',
    async () => undefined
  );

  assert.equal(didPush, true);
  assert.deepEqual(repository.calls.push, [
    { remoteName: 'origin', branchName: 'main', setUpstream: false, force: ForcePushMode.ForceWithLease }
  ]);
});

test('pushCurrentBranchWithMode passes force through the VS Code Git API force parameter', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 1, { remote: 'origin', name: 'origin/main' })
  });

  const didPush = await pushCurrentBranchWithMode(
    repository,
    'origin',
    'main',
    'force',
    async () => undefined
  );

  assert.equal(didPush, true);
  assert.deepEqual(repository.calls.push, [
    { remoteName: 'origin', branchName: 'main', setUpstream: false, force: ForcePushMode.Force }
  ]);
});

test('pushCurrentBranchToUpstream handles upstream names that include the remote prefix', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 0, { remote: 'origin', name: 'origin/main' })
  });
  const harness = createServices();

  await pushCurrentBranchToUpstream(repository, harness.services);

  assert.deepEqual(harness.currentBranchPushes, [{ remoteName: 'origin', branchName: 'main', mode: 'normal' }]);
});

test('pushCurrentBranchToUpstream requires upstream tracking', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main')
  });
  const harness = createServices();

  const didPush = await pushCurrentBranchToUpstream(repository, harness.services);

  assert.equal(didPush, false);
  assert.deepEqual(harness.currentBranchPushes, []);
  assert.equal(harness.infoMessages[0], 'main has no upstream branch configured for push.');
});

test('pushCurrentBranchToUpstream shows remote permission failures as modal errors', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 1, 0, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();
  harness.services.referenceManager.pushCurrentBranch = async () => {
    throw createGitError({
      stderr: 'fatal: unable to access https://example.test/project.git: The requested URL returned error: 403'
    });
  };

  const didPush = await pushCurrentBranchToUpstream(repository, harness.services);

  assert.equal(didPush, false);
  assert.equal(harness.errorMessageRequests[0]?.options?.modal, true);
  assert.equal(
    harness.errorMessages[0],
    'Could not push the current branch. fatal: unable to access https://example.test/project.git: The requested URL returned error: 403'
  );
});

test('pullCurrentBranchFromUpstream pulls the current branch from its upstream', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 1, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();

  const didPull = await pullCurrentBranchFromUpstream(repository, harness.services);

  assert.equal(didPull, true);
  assert.deepEqual(repository.calls.pull, [true]);
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true,
    loadingMode: 'subtle'
  });
  assert.equal(harness.infoMessages[0], 'main was pulled from origin/main.');
});

test('pullCurrentBranchFromUpstream allows pull with workspace changes', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 1, { remote: 'origin', name: 'main' }),
    workingTreeChanges: [createChange({ uriPath: '/workspace/repo/src/app.ts' })]
  });
  const harness = createServices();

  const didPull = await pullCurrentBranchFromUpstream(repository, harness.services);

  assert.equal(didPull, true);
  assert.deepEqual(harness.warningMessages, []);
  assert.deepEqual(repository.calls.pull, [true]);
  assert.equal(harness.infoMessages[0], 'main was pulled from origin/main.');
});

test('pullCurrentBranchFromUpstream still blocks pull while conflicts are unresolved', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 1, { remote: 'origin', name: 'main' }),
    mergeChanges: [createChange({ uriPath: '/workspace/repo/src/conflict.ts', status: Status.BOTH_MODIFIED })]
  });
  const harness = createServices();

  const didPull = await pullCurrentBranchFromUpstream(repository, harness.services);

  assert.equal(didPull, false);
  assert.deepEqual(repository.calls.pull, []);
  assert.equal(harness.warningMessages[0], 'Resolve the current conflicts in Source Control before pulling origin/main into main.');
  assert.equal(harness.sourceControlOpens, 1);
});

test('pullCurrentBranchFromUpstream does not wait for the error message to close after pull fails', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 1, { remote: 'origin', name: 'main' })
  });
  const harness = createServices();
  let errorMessageShown: string | undefined;
  let closeErrorMessage: (() => void) | undefined;
  repository.pull = async () => {
    throw createGitError({ stderr: 'remote rejected pull' });
  };
  harness.services.ui.showErrorMessage = async (message) => {
    errorMessageShown = message;
    await new Promise<void>((resolve) => {
      closeErrorMessage = resolve;
    });
  };

  const didPullPromise = pullCurrentBranchFromUpstream(repository, harness.services);
  const didPull = await Promise.race([
    didPullPromise,
    new Promise<'pending'>((resolve) => setImmediate(() => resolve('pending')))
  ]);

  assert.equal(didPull, false);
  assert.equal(errorMessageShown, 'Could not pull the current branch. remote rejected pull');
  assert.deepEqual(harness.canceledPrepareRequests, harness.prepareRequests);

  closeErrorMessage?.();
  assert.equal(await didPullPromise, false);
});

test('deleteResolvedReference deletes remote branches through the shared reference manager', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const harness = createServices();

  await deleteResolvedReference(
    repository,
    { refName: 'origin/feature/demo', label: 'origin/feature/demo', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteBranches, [
    { remoteName: 'origin', branchName: 'feature/demo' }
  ]);
  assert.equal(harness.infoMessages[0], 'Remote branch origin/feature/demo was deleted from origin.');
  assert.deepEqual(
    harness.progressEvents,
    completedProgress('Deleting remote branch origin/feature/demo...', 'subtle')
  );
  assert.equal(harness.refreshCalls, 1);
  assert.deepEqual(harness.refreshIntents, ['full-rebuild']);
});

test('deleteResolvedReference shows remote branch permission failures as modal errors', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const harness = createServices();
  harness.services.referenceManager.deleteRemoteBranch = async () => {
    throw createGitError({
      stderr: 'remote: error: GH006: Protected branch update failed for refs/heads/feature/demo.'
    });
  };

  await deleteResolvedReference(
    repository,
    { refName: 'origin/feature/demo', label: 'origin/feature/demo', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteBranches, []);
  assert.equal(harness.errorMessageRequests[0]?.options?.modal, true);
  assert.equal(
    harness.errorMessages[0],
    'Could not delete the reference. remote: error: GH006: Protected branch update failed for refs/heads/feature/demo.'
  );
});

test('deleteResolvedReference refuses to delete remote HEAD aliases', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const harness = createServices();

  await deleteResolvedReference(
    repository,
    { refName: 'origin/HEAD', label: 'origin/HEAD', kind: 'remote' },
    harness.services
  );

  assert.deepEqual(harness.deletedRemoteBranches, []);
  assert.equal(harness.infoMessages[0], 'The remote reference origin/HEAD cannot be deleted from this view.');
});

test('deleteResolvedReference explains that deleting a tracked local branch leaves the remote branch untouched', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    refs: [
      createHead('feature/demo', 0, 0, { remote: 'origin', name: 'feature/demo' })
    ]
  });
  const harness = createServices();

  await deleteResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'branch' },
    harness.services
  );

  assert.equal(
    harness.confirmRequests[0]?.message,
    'Delete the Local Branch feature/demo?\n\nThis removes only the local branch. The tracked remote branch origin/feature/demo will remain unchanged.'
  );
  assert.equal(harness.confirmRequests[0]?.confirmLabel, 'Delete Branch: feature/demo');
  assert.deepEqual(repository.calls.deleteBranch, [{ name: 'feature/demo', force: false }]);
  assert.equal(harness.infoMessages[0], 'Branch feature/demo was deleted.');
  assert.deepEqual(harness.progressEvents, []);
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('deleteResolvedReference offers force delete when a tracked branch is not fully merged into its upstream', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    refs: [
      createHead('feature/demo', 0, 0, { remote: 'origin', name: 'feature/demo' })
    ]
  });
  repository.deleteBranch = async (name: string, force?: boolean): Promise<void> => {
    repository.calls.deleteBranch.push({ name, force });
    if (!force) {
      throw createGitError({
        gitErrorCode: 'BranchNotFullyMerged',
        stderr: "error: the branch 'feature/demo' is not fully merged"
      });
    }
  };
  const harness = createServices();

  await deleteResolvedReference(
    repository,
    { refName: 'feature/demo', label: 'feature/demo', kind: 'branch' },
    harness.services
  );

  assert.equal(harness.confirmRequests[1]?.confirmLabel, 'Force Delete');
  assert.equal(
    harness.confirmRequests[1]?.message,
    'feature/demo is not fully merged into origin/feature/demo.\n\nForce delete the local branch anyway? The tracked remote branch origin/feature/demo will remain unchanged.'
  );
  assert.deepEqual(repository.calls.deleteBranch, [
    { name: 'feature/demo', force: false },
    { name: 'feature/demo', force: true }
  ]);
  assert.equal(harness.infoMessages[0], 'Branch feature/demo was force deleted.');
  assert.equal(harness.refreshCalls, 1);
  assert.deepEqual(harness.refreshRequests[0], {
    intent: 'full-rebuild',
    repositoryPath: '/workspace/repo',
    followUpEvents: ['state', 'checkout'],
    clearSnapshotCache: true
  });
});

test('deleteResolvedReference surfaces git stderr details for local branch failures', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  repository.deleteBranch = async () => {
    throw createGitError({
      stderr: "error: Cannot delete branch 'teste01' checked out at '/tmp/worktree'",
      gitErrorCode: 'WorktreeBranchAlreadyUsed',
      exitCode: 1
    });
  };
  const harness = createServices();

  await deleteResolvedReference(
    repository,
    { refName: 'teste01', label: 'teste01', kind: 'branch' },
    harness.services
  );

  assert.equal(
    harness.errorMessages[0],
    "Could not delete the reference. error: Cannot delete branch 'teste01' checked out at '/tmp/worktree' [WorktreeBranchAlreadyUsed] (exit code: 1)"
  );
});

test('comparison pins refs before reading changes and retains the displayed labels', async () => {
  const harness = createServices();
  const repository = createRepository({ root: '/workspace/repo' });
  const source = 'a'.repeat(40), target = 'b'.repeat(40);
  const compared: string[][] = [];
  repository.diffBetween = async (left, right) => {
    compared.push([left, right]);
    return [createChange({ uriPath: '/workspace/repo/file.ts' })];
  };
  const services = Object.assign({}, harness.services, {
    async resolveComparisonRevision(_repository: unknown, ref: string) { return ref === 'main' ? source : target; }
  });
  await compareResolvedRefs(repository, { refName: 'main', label: 'Main' }, { refName: 'feature', label: 'Feature' }, services);
  assert.deepEqual(compared, [[source, target]]);
});

test('comparison resolves same-named branch and tag in their own namespaces', async () => {
  const harness = createServices();
  const repository = createRepository({ root: '/workspace/repo' });
  const lookedUp: string[] = [];
  const services = Object.assign({}, harness.services, {
    async resolveComparisonRevision(_repository: unknown, ref: string) {
      lookedUp.push(ref);
      return (ref.startsWith('refs/heads/') ? 'a' : 'b').repeat(40);
    }
  });
  await compareResolvedRefs(repository,
    { refName: 'release', label: 'branch', kind: 'branch' },
    { refName: 'release', label: 'tag', kind: 'tag' }, services);
  assert.deepEqual(lookedUp, ['refs/heads/release', 'refs/tags/release']);
});

const advanceRequest: RevisionGraphProtocol.MessageOf<'advance-push'> = {
  type: 'advance-push', localBranch: 'main', commitHash: 'a'.repeat(40), remote: 'lab',
  remoteBranch: 'review/main', mode: 'normal', includeTags: false, setUpstream: true
};

function createAdvanceRepository() {
  return createRepository({
    root: '/repo', remotes: [{ name: 'lab', isReadOnly: false }],
    head: { ...createHead('main', 0, 0, { remote: 'origin', name: 'base' }), commit: advanceRequest.commitHash }
  });
}

test('Advance Push sends the exact branch refspec and reports the upstream read after push', async () => {
  for (const mode of ['normal', 'force-with-lease', 'force'] as const) {
    const repo = createAdvanceRepository();
    const harness = createServices();
    const force = getForcePushMode(mode);
    assert.ok(await advancePush(repo, harness.services, { ...advanceRequest, mode, setUpstream: false }));
    assert.deepEqual(repo.calls.push, [{ remoteName: 'lab', branchName: 'refs/heads/main:refs/heads/review/main',
      setUpstream: false, ...(force !== undefined ? { force } : {}) }]);
    assert.equal(harness.confirmRequests.length, mode === 'normal' ? 0 : 1);
    assert.match(harness.infoMessages[0], /lab\/review\/main.*origin\/base/);
    assert.equal(harness.refreshCalls, 1);
  }
  const repo = createAdvanceRepository();
  const harness = createServices();
  assert.ok(await advancePush(repo, harness.services, advanceRequest));
  assert.equal(repo.calls.push[0].setUpstream, true);
  assert.match(harness.warningMessages[0], /Expected upstream lab\/review\/main, found origin\/base/);
});

test('Advance Push rejects invalid targets, conflicts, canceled force and stale HEAD after confirmation', async () => {
  const repo = createAdvanceRepository();
  const harness = createServices();
  for (const change of [{ remote: 'url' }, { localBranch: 'other' }, { commitHash: 'b'.repeat(40) },
    { remoteBranch: 'a:b' }, { remoteBranch: '--tags' }, { remoteBranch: '' }, { remoteBranch: 'HEAD' }]) {
    assert.equal(await advancePush(repo, harness.services, { ...advanceRequest, ...change }), false);
  }
  const forced = { ...advanceRequest, mode: 'force' as const };
  assert.equal(await advancePush(repo, createServices({ async confirm() { return false; } }).services, forced), false);
  repo.state.mergeChanges.push(createChange({ uriPath: '/repo/file' }));
  assert.equal(await advancePush(repo, harness.services, advanceRequest), false);
  assert.equal(harness.sourceControlOpens, 1);
  repo.state.mergeChanges.pop();
  assert.equal(await advancePush(repo, createServices({ async confirm() {
    Object.assign(repo.state.HEAD!, { commit: 'c'.repeat(40) });
    return true;
  } }).services, forced), false);
  assert.deepEqual(repo.calls.push, []);
  assert.equal(harness.refreshCalls, 0);
});

test('Advance Push with tags changes tracking only on success, even when only a tag is rejected', async t => {
  const fixture = await createSharedGitFixture();
  t.after(() => fixture.dispose());
  const root = fixture.repositoryPath;
  const git = (...args: string[]) => execGit(root, args).then(output => output.trim());
  await git('branch', '-M', 'main');
  await git('init', '--bare', 'lab.git');
  await git('remote', 'add', 'lab', './lab.git');
  await git('push', '-u', 'lab', 'main:base');
  await git('tag', 'v1');
  const repo = createRepository({ root, head: { ...createHead('main'), commit: fixture.renameCommit },
    remotes: [{ name: 'lab', isReadOnly: false }] });
  repo.setBranchUpstream = async (name, upstream) => { await git('branch', '--set-upstream-to', upstream, name); };
  const upstream = () => git('rev-parse', '--abbrev-ref', '@{upstream}');
  repo.getBranch = async () => createHead('main', 0, 0, { remote: 'lab', name: (await upstream()).slice(4) });
  const request = { ...advanceRequest, commitHash: fixture.renameCommit, includeTags: true };
  const harness = createServices();
  assert.equal(await advancePush(repo, harness.services, request), true);
  assert.equal(await upstream(), 'lab/review/main');
  assert.equal(await git('--git-dir=lab.git', 'rev-parse', 'refs/tags/v1'), fixture.renameCommit);
  assert.match(harness.infoMessages[0], /Upstream: lab\/review\/main/);
  await git('tag', '-f', 'v1', fixture.initialCommit);
  for (const mode of ['normal', 'force-with-lease', 'force'] as const) {
    assert.equal(await advancePush(repo, harness.services, { ...request, remoteBranch: 'base', mode }), false);
    assert.equal(await upstream(), 'lab/review/main');
    assert.equal(await git('--git-dir=lab.git', 'rev-parse', 'refs/tags/v1'), fixture.renameCommit);
  }
  assert.equal(harness.refreshCalls, 1);
  assert.equal(harness.canceledPrepareRequests.length, 3);
});

test('Advanced Pull fetches the specified branch and applies tag and prune options', async t => {
  const { advancedPull } = await import('../src/refActions/advancedPull');
  const fixture = await createSharedGitFixture();
  t.after(() => fixture.dispose());
  const root = fixture.repositoryPath;
  const git = (...args: string[]) => execGit(root, args).then(output => output.trim());
  await git('branch', '-M', 'main');
  await git('init', '--bare', 'remote.git');
  await git('remote', 'add', 'origin', './remote.git');
  await git('push', 'origin', 'main:base');
  await git('tag', 'v1');
  await git('push', 'origin', 'v1');
  await git('tag', '-d', 'v1');
  await git('update-ref', 'refs/remotes/origin/stale', fixture.initialCommit);
  const repo = createRepository({ root, head: { ...createHead('main'), commit: fixture.renameCommit },
    remotes: [{ name: 'origin', isReadOnly: false }] });
  const request: RevisionGraphProtocol.MessageOf<'advanced-pull'> = { type: 'advanced-pull',
    localBranch: 'main', commitHash: fixture.renameCommit, remote: 'origin', remoteBranch: 'base', tags: 'all', prune: true };
  const harness = createServices();
  assert.equal(await advancedPull(repo, harness.services, request), true);
  assert.equal(await git('rev-parse', 'refs/tags/v1'), fixture.renameCommit);
  assert.equal((await git('for-each-ref', '--format=%(refname)', 'refs/remotes/origin/stale')), '');
  assert.equal(harness.refreshCalls, 1);
  assert.equal(await advancedPull(repo, harness.services, { ...request, remoteBranch: '--upload-pack=bad' }), false);
  assert.equal(await advancedPull(repo, harness.services, { ...request, commitHash: 'b'.repeat(40) }), false);
  assert.equal(harness.refreshCalls, 1);
});
