declare namespace RevisionGraphProtocol {
  interface MessageOrigin { readonly repositoryPath: string; readonly contextId: string }
  type GlobalMessage = Extract<Message, { type: 'webview-ready' | 'refresh' | 'refresh-with-empty-cache' | 'choose-repository' | 'load-trace' }>;
  type ClientMessage = GlobalMessage | (Exclude<Message, GlobalMessage> & { readonly origin: MessageOrigin });
  type BisectControl = 'start' | 'start-swapped' | 'good' | 'bad' | 'skip' | 'undo' | 'retry' | 'stop' | 'stop-detached' | 'abandon' | 'inspect' | 'copy' | 'scm';
  interface BisectCommit { readonly hash: string; readonly subject: string }
  interface BisectView {
    readonly id: string;
    readonly version: number;
    readonly repositoryPath: string;
    readonly status: 'preparing' | 'testing' | 'found' | 'inconclusive' | 'outside';
    readonly selected: BisectCommit;
    readonly original: BisectCommit;
    readonly branch?: string;
    readonly swapped: boolean;
    readonly current?: BisectCommit;
    readonly candidates: readonly BisectCommit[];
    readonly history: readonly { readonly commit: BisectCommit; readonly answer: 'good' | 'bad' | 'skip' }[];
    readonly mergeBaseCheck: boolean;
    readonly stepsRemaining?: number;
    readonly busy: boolean;
    readonly error?: string;
  }
  interface BisectStateMessage {
    readonly type: 'bisect-state';
    readonly repositoryPath: string;
    readonly state: BisectView | null;
    readonly reveal: boolean;
  }
  type RefKind = 'head' | 'branch' | 'remote' | 'tag' | 'stash' | 'bisect';
  type TargetKind = Exclude<RefKind, 'bisect'> | 'commit';
  type CheckoutRefKind = Extract<RefKind, 'head' | 'branch' | 'remote'>;
  type PublishBranchRefKind = Extract<RefKind, 'head' | 'branch'>;
  type DeletableRefKind = Extract<RefKind, 'branch' | 'remote' | 'tag'>;
  type MergeRefKind = Extract<RefKind, 'branch' | 'remote' | 'tag'>;

  interface RevisionRange {
    readonly baseRevision: string;
    readonly baseLabel: string;
    readonly compareRevision: string;
    readonly compareLabel: string;
  }

  interface DescendantFocus {
    readonly anchorRevision: string;
    readonly anchorLabel: string;
  }

  interface ProjectionOptionsUpdate {
    readonly refScope?: 'all' | 'current' | 'remoteHead' | 'local';
    readonly layoutPreference?: 'auto' | 'balanced' | 'fast-two-layer' | 'dfs-wide';
    readonly showTags?: boolean;
    readonly showRemoteBranches?: boolean;
    readonly showStashes?: boolean;
    readonly showCurrentBranchDescendants?: boolean;
    readonly revisionRange?: RevisionRange | null;
    readonly descendantFocus?: DescendantFocus | null;
  }

  interface FlowGovernanceOptionsUpdate {
    readonly enabled?: boolean;
  }

  type RevisionLogSource =
    | {
      readonly kind: 'target';
      readonly revision: string;
      readonly label: string;
      readonly refKind?: TargetKind;
    }
    | {
      readonly kind: 'range';
      readonly baseRevision: string;
      readonly baseLabel: string;
      readonly compareRevision: string;
      readonly compareLabel: string;
    };

  type FlowFormStatus = 'success' | 'retry' | 'partial';
  interface FlowFormResult {
    readonly type: 'flow-form-result';
    readonly requestId: number;
    readonly repositoryPath: string;
    readonly status: FlowFormStatus;
    readonly message: string;
  }
  type FlowFormAction =
    | {
      readonly type: 'start-flow-branch';
      readonly branchKind: 'release' | 'package' | 'feature' | 'task' | 'bug' | 'hotfix';
      readonly sourceRefName: string;
      readonly name: string;
      readonly description: string;
    }
    | {
      readonly type: 'prepare-flow-equalization';
      readonly targetRefName: string;
      readonly originRefName: string;
      readonly description: string;
    };

  type FlowFormPreviewAction =
    | Omit<Extract<FlowFormAction, { type: 'start-flow-branch' }>, 'description'>
    | Omit<Extract<FlowFormAction, { type: 'prepare-flow-equalization' }>, 'description'>;
  interface FlowPreviewSummary {
    readonly branchName: string;
    readonly context: string;
    readonly effects: string;
    readonly validation: string;
    readonly validationState: 'neutral' | 'valid' | 'invalid';
    readonly details: string;
  }
  interface FlowFormPreview {
    readonly type: 'flow-form-preview';
    readonly requestId: number;
    readonly repositoryPath: string;
    readonly status: 'ready' | 'unavailable';
    readonly text: string;
    readonly summary?: FlowPreviewSummary;
  }

  type Message =
    | { readonly type: 'apply-patch'; readonly refName: string; readonly commitHash: string }
    | { readonly type: 'open-file-at-revision'; readonly commitHash: string }
    | { readonly type: 'start-bug-bisect'; readonly revision: string; readonly refKind: TargetKind }
    | { readonly type: 'bisect-control'; readonly repositoryPath: string; readonly id: string; readonly version: number; readonly action: BisectControl; readonly commitHash?: string }
    | { readonly type: 'webview-ready' }
    | {
      readonly type: 'load-trace';
      readonly phase: string;
      readonly durationMs: number;
      readonly detail?: string;
      readonly requestId?: number;
    }
    | { readonly type: 'refresh' }
    | { readonly type: 'refresh-with-empty-cache' }
    | { readonly type: 'fetch-current-repository' }
    | { readonly type: 'fetch-selected'; readonly remote: string; readonly remoteBranch?: string; readonly tags: 'default' | 'all' | 'none'; readonly prune: boolean }
    | { readonly type: 'choose-repository' }
    | { readonly type: 'abort-merge' }
    | { readonly type: 'set-projection-options'; readonly options: ProjectionOptionsUpdate }
    | { readonly type: 'open-flow-config'; readonly repositoryPath: string }
    | { readonly type: 'set-flow-governance-options'; readonly options: FlowGovernanceOptionsUpdate }
    | {
      readonly type: 'start-flow-branch';
      readonly phase: 'prepare';
      readonly branchKind: 'release' | 'package' | 'feature' | 'task' | 'bug' | 'hotfix';
      readonly sourceRefName: string;
    }
    | FlowFormAction
    | { readonly type: 'preview-flow-form'; readonly requestId: number; readonly repositoryPath: string; readonly action: FlowFormPreviewAction }
    | { readonly type: 'submit-flow-form'; readonly requestId: number; readonly repositoryPath: string; readonly action: FlowFormAction }
    | {
      readonly type: 'improve-flow-branch-text';
      readonly requestId: number;
      readonly sourceRefName: string;
      readonly branchKind: 'release' | 'feature' | 'task' | 'bug' | 'hotfix';
      readonly branchName: string;
      readonly text: string;
    }
    | {
      readonly type: 'cancel-flow-ai-text';
      readonly requestId: number;
      readonly surface: 'release' | 'feature' | 'task' | 'bug' | 'hotfix';
      readonly field: 'description';
    }
    | {
      readonly type: 'compare-selected';
      readonly baseRevision: string;
      readonly baseLabel: string;
      readonly compareRevision: string;
      readonly compareLabel: string;
    }
    | { readonly type: 'show-log'; readonly source: RevisionLogSource }
    | { readonly type: 'open-unified-diff'; readonly baseRevision: string; readonly compareRevision: string }
    | { readonly type: 'compare-with-worktree'; readonly revision: string; readonly label: string }
    | { readonly type: 'copy-commit-hash'; readonly commitHash: string }
    | { readonly type: 'load-commit-short-stat'; readonly commitHash: string }
    | { readonly type: 'open-commit-on-remote'; readonly commitHash: string }
    | { readonly type: 'copy-ref-name'; readonly refName: string; readonly refKind: RefKind }
    | { readonly type: 'checkout'; readonly refName: string; readonly refKind: CheckoutRefKind }
    | {
      readonly type: 'reset-to-commit';
      readonly commitHash: string;
      readonly label: string;
      readonly targetKind: TargetKind;
      readonly targetName?: string;
    }
    | {
      readonly type: 'create-branch';
      readonly revision: string;
      readonly label: string;
      readonly refKind: TargetKind;
    }
    | {
      readonly type: 'create-tag';
      readonly revision: string;
      readonly label: string;
      readonly refKind: TargetKind;
    }
    | { readonly type: 'resolve-remote-tag-state'; readonly refName: string }
    | { readonly type: 'push-tag'; readonly refName: string; readonly label: string; readonly refKind: 'tag' }
    | { readonly type: 'delete-remote-tag'; readonly refName: string; readonly label: string; readonly refKind: 'tag' }
    | {
      readonly type: 'publish-branch';
      readonly refName: string;
      readonly label: string;
      readonly refKind: PublishBranchRefKind;
    }
    | { readonly type: 'sync-current-head' }
    | { readonly type: 'pull-current-head' }
    | { readonly type: 'advanced-pull'; readonly localBranch: string; readonly commitHash: string;
        readonly remote: string; readonly remoteBranch: string; readonly tags: 'default' | 'all' | 'none'; readonly prune: boolean }

    | {
      readonly type: 'advance-push';
      readonly localBranch: string;
      readonly commitHash: string;
      readonly remote: string;
      readonly remoteBranch: string;
      readonly mode: 'normal' | 'force-with-lease' | 'force';
      readonly includeTags: boolean;
      readonly setUpstream: boolean;
    }
    | { readonly type: 'push-current-head'; readonly mode: 'normal' }
    | { readonly type: 'stash-save' }
    | { readonly type: 'stash-apply'; readonly refName: string }
    | { readonly type: 'stash-pop'; readonly refName: string }
    | { readonly type: 'stash-drop'; readonly refName: string }
    | { readonly type: 'delete'; readonly refName: string; readonly refKind: DeletableRefKind }
    | {
      readonly type: 'merge';
      readonly refName: string;
      readonly refKind: MergeRefKind;
      readonly commitHash: string;
    };

  type MessageType = Message['type'];
  type MessageOf<Type extends MessageType> = Extract<Message, { readonly type: Type }>;
}
