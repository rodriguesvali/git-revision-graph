import {
  RemoteTagPublicationState,
  RevisionGraphCommitShortStat,
  RevisionGraphFlowAiTextField,
  RevisionGraphFlowAiTextSurface,
  RevisionGraphRepositoryStatusUpdate,
  RevisionGraphViewHostMessage,
  RevisionGraphViewState
} from '../revisionGraphTypes';

export type RevisionGraphLoadingMode = Extract<
  RevisionGraphViewHostMessage,
  { readonly type: 'set-loading' }
>['mode'];

export function createRevisionGraphInitStateMessage(
  state: RevisionGraphViewState
): RevisionGraphViewHostMessage {
  return {
    type: 'init-state',
    state
  };
}

export function createRevisionGraphUpdateStateMessage(
  state: RevisionGraphViewState
): RevisionGraphViewHostMessage {
  return {
    type: 'update-state',
    state
  };
}

export function createRevisionGraphRepositoryStatusUpdateMessage(
  repositoryPath: string,
  state: RevisionGraphViewState
): RevisionGraphViewHostMessage {
  const status: RevisionGraphRepositoryStatusUpdate = {
    repositoryPath,
    sceneLayoutKey: state.sceneLayoutKey,
    currentHeadName: state.currentHeadName,
    currentHeadUpstreamName: state.currentHeadUpstreamName,
    ...(state.currentHeadUpstreamRemote === undefined ? {} : { currentHeadUpstreamRemote: state.currentHeadUpstreamRemote }),
    publishedLocalBranchNames: state.publishedLocalBranchNames,
    isWorkspaceDirty: state.isWorkspaceDirty,
    hasMergeConflicts: state.hasMergeConflicts,
    hasConflictedMerge: state.hasConflictedMerge
  };
  return {
    type: 'update-repository-status',
    status
  };
}

export function createRevisionGraphRemoteTagStateMessage(
  tagName: string,
  state: RemoteTagPublicationState
): RevisionGraphViewHostMessage {
  return {
    type: 'set-remote-tag-state',
    tagName,
    state
  };
}

export function createRevisionGraphCommitShortStatMessage(
  commitHash: string,
  shortStat: RevisionGraphCommitShortStat | undefined
): RevisionGraphViewHostMessage {
  return {
    type: 'set-commit-short-stat',
    commitHash,
    shortStat: shortStat ?? null
  };
}

export function createRevisionGraphShowFlowBranchFormMessage(
  branchKind: Extract<RevisionGraphViewHostMessage, { readonly type: 'show-flow-branch-form' }>['branchKind'],
  sourceRefName: string
): RevisionGraphViewHostMessage {
  return {
    type: 'show-flow-branch-form',
    branchKind,
    sourceRefName
  };
}

export function createRevisionGraphFlowAiTextResultMessage(
  requestId: number,
  surface: RevisionGraphFlowAiTextSurface,
  field: RevisionGraphFlowAiTextField,
  status: 'ready' | 'unavailable',
  content?: string
): RevisionGraphViewHostMessage {
  return {
    type: 'set-flow-ai-text-result',
    requestId,
    surface,
    field,
    status,
    ...(content === undefined ? {} : { content })
  };
}

export function createRevisionGraphLoadingMessage(
  label: string,
  mode?: RevisionGraphLoadingMode
): RevisionGraphViewHostMessage {
  return {
    type: 'set-loading',
    label,
    mode
  };
}

export function createRevisionGraphErrorMessage(
  message: string
): RevisionGraphViewHostMessage {
  return {
    type: 'set-error',
    message
  };
}

export function createFlowFormResultMessage(
  request: RevisionGraphProtocol.MessageOf<'submit-flow-form'>,
  status: RevisionGraphProtocol.FlowFormStatus,
  message: string
): RevisionGraphProtocol.FlowFormResult {
  return { type: 'flow-form-result', requestId: request.requestId, repositoryPath: request.repositoryPath, status, message };
}

export function createFlowFormPreviewMessage(
  request: RevisionGraphProtocol.MessageOf<'preview-flow-form'>,
  preview: Pick<RevisionGraphProtocol.FlowFormPreview, 'status' | 'text' | 'summary'>
): RevisionGraphProtocol.FlowFormPreview {
  return { type: 'flow-form-preview', requestId: request.requestId, repositoryPath: request.repositoryPath, ...preview };
}
