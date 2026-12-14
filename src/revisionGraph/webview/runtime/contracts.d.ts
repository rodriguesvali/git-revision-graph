/// <reference path="../../protocol.d.ts" />

type RevisionGraphWebviewRefKind = RevisionGraphProtocol.RefKind;
type RevisionGraphWebviewMergeRefKind = RevisionGraphProtocol.MergeRefKind;
type RevisionGraphWebviewTargetKind = RevisionGraphProtocol.TargetKind;
type RevisionGraphWebviewFlowBranchKind = 'release' | 'package' | 'feature' | 'hotfix' | 'task' | 'bug';

interface RevisionGraphWebviewTarget {
  readonly id?: string;
  readonly hash: string;
  readonly revision: string;
  readonly label: string;
  readonly name: string;
  readonly kind: RevisionGraphWebviewTargetKind;
}

type RevisionGraphWebviewProjectionOptions = RevisionGraphProtocol.ProjectionOptionsUpdate;
type RevisionGraphWebviewFlowGovernanceOptions = RevisionGraphProtocol.FlowGovernanceOptionsUpdate;

interface RevisionGraphWebviewHostReference extends Record<string, unknown> {
  readonly id: string;
  readonly hash: string;
  readonly name: string;
  readonly kind: RevisionGraphWebviewRefKind;
}

interface RevisionGraphWebviewHostScene extends Record<string, unknown> {
  readonly nodes: readonly Record<string, unknown>[];
  readonly edges: readonly Record<string, unknown>[];
}

interface RevisionGraphWebviewHostState extends Record<string, unknown> {
  readonly messageOrigin?: RevisionGraphProtocol.MessageOrigin;
  readonly viewMode: 'ready' | 'empty';
  readonly hasRepositories: boolean;
  readonly repositoryPath?: string;
  readonly currentHeadName?: string;
  readonly currentHeadUpstreamName?: string;
  readonly currentHeadUpstreamRemote?: string;
  readonly remoteNames?: readonly string[];
  readonly remoteBranches?: readonly string[];
  readonly publishedLocalBranchNames: readonly string[];
  readonly isWorkspaceDirty: boolean;
  readonly hasUnsavedChanges?: boolean;
  readonly hasMergeConflicts: boolean;
  readonly hasConflictedMerge: boolean;
  readonly projectionOptions: RevisionGraphWebviewProjectionOptions;
  readonly automaticLayoutProfile?: Exclude<NonNullable<RevisionGraphWebviewProjectionOptions['layoutPreference']>, 'auto'>;
  readonly mergeBlockedTargets: readonly string[];
  readonly primaryAncestorNextByHash: Readonly<Record<string, string>>;
  readonly scene: RevisionGraphWebviewHostScene;
  readonly nodeLayouts: readonly Record<string, unknown>[];
  readonly references: readonly RevisionGraphWebviewHostReference[];
  readonly flowGovernance?: Record<string, unknown>;
  readonly sceneLayoutKey: string;
  readonly baseCanvasWidth: number;
  readonly baseCanvasHeight: number;
  readonly emptyMessage?: string;
  readonly loading: boolean;
  readonly loadingLabel?: string;
  readonly errorMessage?: string;
}

interface RevisionGraphWebviewRepositoryStatusUpdate extends Record<string, unknown> {
  readonly repositoryPath: string;
  readonly sceneLayoutKey: string;
  readonly currentHeadName?: string;
  readonly currentHeadUpstreamName?: string;
  readonly currentHeadUpstreamRemote?: string;
  readonly publishedLocalBranchNames: readonly string[];
  readonly isWorkspaceDirty: boolean;
  readonly hasUnsavedChanges?: boolean;
  readonly hasMergeConflicts: boolean;
  readonly hasConflictedMerge: boolean;
}

type RevisionGraphWebviewMessage = RevisionGraphProtocol.Message;

type RevisionGraphWebviewMessageOf<
  Type extends RevisionGraphWebviewMessage['type']
> = RevisionGraphProtocol.MessageOf<Type>;

type RevisionGraphWebviewHostMessage =
  | RevisionGraphProtocol.BisectStateMessage
  | RevisionGraphProtocol.FlowFormPreview
  | RevisionGraphProtocol.FlowFormResult
  | { readonly type: 'init-state' | 'update-state'; readonly state: RevisionGraphWebviewHostState; readonly trace?: Record<string, unknown> }
  | { readonly type: 'update-repository-status'; readonly status: RevisionGraphWebviewRepositoryStatusUpdate; readonly trace?: Record<string, unknown> }
  | { readonly type: 'set-remote-tag-state'; readonly tagName: string; readonly state: string }
  | { readonly type: 'set-commit-short-stat'; readonly commitHash: string; readonly shortStat: Record<string, unknown> | null }
  | { readonly type: 'show-flow-branch-form'; readonly branchKind: RevisionGraphWebviewFlowBranchKind; readonly sourceRefName: string }
  | {
    readonly type: 'set-flow-ai-text-result';
    readonly requestId: number;
    readonly surface: 'release' | 'feature' | 'task' | 'bug' | 'hotfix';
    readonly field: 'description';
    readonly status: 'ready' | 'unavailable';
    readonly content?: string;
  }
  | { readonly type: 'set-loading'; readonly label: string; readonly mode?: 'blocking' | 'subtle' }
  | { readonly type: 'set-error'; readonly message: string };

interface RevisionGraphWebviewMenuItemOptions {
  readonly primary?: boolean;
  readonly destructive?: boolean;
  readonly disabled?: boolean;
  readonly disabledReason?: string;
  readonly action?: string;
}
