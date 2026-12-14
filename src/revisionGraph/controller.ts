import { resolveConfiguredGraphLimitPolicy } from './limitPolicy';
import { RevisionFilePicker } from './revisionFilePicker';
import { applyPatchFromGraph } from '../workbenchPatchApply';
import { withPatchEditorState, watchPatchEditors } from '../workbenchPatchFiles';
import { createRevisionGraphFetchHost } from './fetchHost';
import { RevisionGraphDescendantFocusPersistence } from './descendantFocusPersistence';
import * as vscode from 'vscode';
import { handleAsyncTaskSafely } from '../asyncTaskBoundary';
import { API, Repository } from '../git';
import { toErrorDetail, toOperationError } from '../errorDetail';
import { handleWebviewMessageSafely } from '../webviewMessageBoundary';
import { shouldPromptForGraphRepositoryOnOpen } from '../repositorySelection';
import type { BugBisectSessions } from '../bugBisect/session';
import { getBisectMarkerHash } from './bugBisectMarker';
import {
  CompareResultsPresenter,
  RefActionServices
} from '../refActions';
import { createLatestRefActionProgress } from '../refActions/progress';
import { createWorkbenchRefActionServices } from '../workbenchRefActionServices';
import { showModalErrorMessage } from '../workbenchMessages';
import { RevisionGraphBackend, RevisionGraphLimitPolicy } from './backend';
import { openUnifiedDiffDocument } from './repository/log';
import { pickRevisionGraphRepository } from './repository/picker';
import { RevisionGraphRepositoryLifecycle } from './repository/lifecycle';
import {
  buildEmptyRevisionGraphViewState,
  buildReadyRevisionGraphViewStateBundle,
  buildReadyRevisionGraphViewStateBundleFromSnapshot
} from './panel/state';
import type { RevisionGraphProjectionOptions } from './model/commitGraphTypes';
import type { RevisionGraphSnapshot } from './source/graphSnapshot';
import { RevisionGraphRenderCoordinator } from './renderCoordinator';
import {
  createDefaultRevisionGraphProjectionOptions,
  REVISION_GRAPH_VIEW_ID,
  RevisionGraphViewHostMessage,
  RevisionGraphViewState
} from '../revisionGraphTypes';
import { GRAPH_LIMIT_POLICY } from './panel/shared';
import { renderRevisionGraphShellHtml } from '../revisionGraphWebview';
import { getWorkbenchLocalization, translate } from '../workbenchLocalization';
import { getRevisionGraphViewTitle } from './viewTitle';
import { ShowLogPresenter } from '../showLogView';
import {
  RevisionGraphFetchWorkflowHost,
  runRevisionGraphFetchWorkflow
} from './fetchWorkflow';
import { RevisionGraphLoadTraceService } from './loadTraceService';
import { RevisionGraphMessageDispatcher } from './messageDispatcher';
import { RevisionGraphMessageHandler } from './messageHandler';
import { loadCommitShortStat } from './repository/commitShortStat';
import { openShowLogCommitOnRemote } from '../showLog/remoteCommitAction';
import {
  createRevisionGraphErrorMessage,
  createRevisionGraphInitStateMessage,
  createRevisionGraphLoadingMessage, createRevisionGraphRepositoryStatusUpdateMessage,
  createRevisionGraphUpdateStateMessage
} from './hostMessages';
import {
  getRefreshLoadingLabel,
  getRefreshLoadingMode,
  canReuseSnapshotForProjectionOptions,
  RevisionGraphRefreshIntent,
  RevisionGraphRefreshRequestLike,
  RevisionGraphRepositoryEventKind
} from '../revisionGraphRefresh';
import { createScriptOnlyWebviewOptions, createWebviewPanelSurface } from '../webviewOptions';
import {
  createMutationGuardedRepository,
  RepositoryMutationCoordinator,
  runGuardedRepositoryMutation
} from '../repositoryMutationCoordinator';
import { showConcurrentRepositoryMutationWarning } from '../repositoryMutationWarning';
import { RevisionGraphFlowGovernanceWorkflow, type FlowAiTextImprover } from './flow/governanceWorkflow';
import { RevisionGraphRemoteTagStatePublisher } from './remoteTagStatePublisher';
interface RevisionGraphWebviewSurface {
  readonly webview: vscode.Webview;
  onDidDispose(listener: () => void): vscode.Disposable;
  setTitle(title: string): void;
}
interface RevisionGraphRenderRequestContext {
  readonly requestId: number;
  readonly intent: RevisionGraphRefreshIntent;
}
interface RevisionGraphRenderResult {
  readonly state: RevisionGraphViewState;
  readonly repositoryPath?: string;
  readonly snapshot?: RevisionGraphSnapshot;
  readonly snapshotOptions?: RevisionGraphProjectionOptions;
}

interface ReusableRevisionGraphSnapshot {
  readonly repositoryPath: string;
  readonly snapshot: RevisionGraphSnapshot;
  readonly snapshotOptions: RevisionGraphProjectionOptions;
}

export class RevisionGraphController implements vscode.Disposable {
  private readonly revisionFilePicker = new RevisionFilePicker();
  private view: RevisionGraphWebviewSurface | undefined;
  private readonly viewDisposables: vscode.Disposable[] = [];
  private readonly repositoryLifecycle: RevisionGraphRepositoryLifecycle;
  private projectionOptions = createDefaultRevisionGraphProjectionOptions();
  private currentLoadingLabel: string | undefined;
  private currentLoadingMode: 'blocking' | 'subtle' | undefined;
  private currentErrorMessage: string | undefined;
  private readonly actionProgress = createLatestRefActionProgress(
    (label, mode) => this.postActionLoading(label, mode),
    () => this.postCurrentState()
  );
  private readonly actionServices: RefActionServices;
  private readonly messageDispatcher = new RevisionGraphMessageDispatcher();
  private readonly messageHandler: RevisionGraphMessageHandler;
  private readonly renderCoordinator = new RevisionGraphRenderCoordinator<RevisionGraphRenderResult>(
    (label) => {
      this.actionProgress.invalidate();
      const nextLoadingMode = this.currentLoadingMode ?? 'blocking';
      const shouldPostLoading =
        !this.currentState.loading
        || this.currentLoadingLabel !== label
        || this.currentLoadingMode !== nextLoadingMode;
      this.currentLoadingLabel = label;
      this.currentLoadingMode = nextLoadingMode;
      this.currentErrorMessage = undefined;
      this.currentState = {
        ...this.currentState,
        loading: true,
        loadingLabel: label,
        errorMessage: undefined
      };
      if (shouldPostLoading) {
        this.postHostMessage(createRevisionGraphLoadingMessage(label, this.currentLoadingMode));
      }
    },
    (result) => {
      this.actionProgress.invalidate(); this.currentLoadingLabel = undefined;
      this.currentLoadingMode = undefined;
      this.currentErrorMessage = undefined;
      this.currentState = this.messageDispatcher.bindState(result.state);
      this.reusableGraphSnapshot = result.snapshot && result.repositoryPath && result.snapshotOptions
        ? {
            repositoryPath: result.repositoryPath,
            snapshot: result.snapshot,
            snapshotOptions: result.snapshotOptions
          }
        : undefined;
      this.postHostMessage(createRevisionGraphUpdateStateMessage(this.currentState));
      if (this.currentRepository) this.postBugBisect(this.currentRepository.rootUri.fsPath, this.bugBisect?.state(this.currentRepository.rootUri.fsPath) ?? null);
    },
    (error) => {
      this.actionProgress.invalidate(); this.currentLoadingLabel = undefined;
      this.currentLoadingMode = undefined;
      this.currentErrorMessage = toErrorDetail(error);
      this.currentState = {
        ...this.currentState,
        loading: false,
        loadingLabel: undefined,
        errorMessage: this.currentErrorMessage
      };
      this.postHostMessage(createRevisionGraphErrorMessage(this.currentErrorMessage));
    }
  );
  private readonly loadTrace = new RevisionGraphLoadTraceService(() => this.renderCoordinator.getCurrentRequestId());
  private currentState: RevisionGraphViewState;
  private reusableGraphSnapshot: ReusableRevisionGraphSnapshot | undefined;
  private commitShortStatAbortController = new AbortController();
  private readonly mutationCoordinator: RepositoryMutationCoordinator;
  private readonly ownsMutationCoordinator: boolean;
  private readonly flowGovernanceWorkflow: RevisionGraphFlowGovernanceWorkflow;
  private readonly remoteTagStatePublisher: RevisionGraphRemoteTagStatePublisher;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly git: API,
    private readonly backend: RevisionGraphBackend,
    compareResultsPresenter: CompareResultsPresenter,
    showLogPresenter: ShowLogPresenter,
    private readonly viewId: string = REVISION_GRAPH_VIEW_ID,
    private readonly limitPolicy: RevisionGraphLimitPolicy = GRAPH_LIMIT_POLICY,
    private readonly clearLayoutCache: () => PromiseLike<void> | void = () => undefined,
    mutationCoordinator?: RepositoryMutationCoordinator, flowAiTextImprover?: FlowAiTextImprover,
    private readonly descendantFocusPersistence = new RevisionGraphDescendantFocusPersistence(),
    private readonly bugBisect?: BugBisectSessions
  ) {
    this.mutationCoordinator = mutationCoordinator ?? new RepositoryMutationCoordinator();
    this.ownsMutationCoordinator = !mutationCoordinator;
    this.currentState = buildEmptyRevisionGraphViewState(
      git.repositories.length > 0,
      this.projectionOptions
    );
    this.repositoryLifecycle = new RevisionGraphRepositoryLifecycle(git, {
      onCurrentRepositoryChanging: (repository) => {
        this.revisionFilePicker.cancel();
        this.messageDispatcher.invalidate(); this.actionProgress.invalidate(); this.mutationCoordinator.invalidate(repository.rootUri.fsPath);
        this.abortCommitShortStatRequests(); this.flowGovernanceWorkflow.resetAiText();
      },
      onCurrentRepositoryChanged: (repositoryChanged) => {
        if (repositoryChanged) {
          this.projectionOptions = { ...createDefaultRevisionGraphProjectionOptions(),
            descendantFocus: this.descendantFocusPersistence.restore(this.currentRepository?.rootUri.fsPath) };
          this.reusableGraphSnapshot = undefined;
        }
        this.syncViewTitle();
      },
      onRepositoryClosed: (repository) => {
        this.mutationCoordinator.invalidate(repository.rootUri.fsPath); this.flowGovernanceWorkflow.resetAiText();
      },
      onRepositorySetChanged: () => this.handleRepositorySetChanged(),
      onRepositoryStateChange: (repository, intent, eventKind) => {
        this.runControllerTask(
          () => this.handleRepositoryStateChange(repository, intent, eventKind),
          'Could not refresh the revision graph after the repository changed.'
        );
      }
    });
    this.projectionOptions = { ...this.projectionOptions,
      descendantFocus: this.descendantFocusPersistence.restore(this.currentRepository?.rootUri.fsPath) };
    const workbenchActionServices = createWorkbenchRefActionServices(
      (request) => {
        this.runControllerTask(
          () => this.refresh(request),
          'Could not refresh the revision graph after the Git operation.'
        );
      },
      (request) => {
        return this.prepareRefresh(request);
      },
      compareResultsPresenter
    );
    this.actionServices = {
      ...workbenchActionServices,
      progress: this.actionProgress.progress
    };
    this.flowGovernanceWorkflow = new RevisionGraphFlowGovernanceWorkflow({
      actionServices: { ...this.actionServices, translate },
      mutationCoordinator: this.mutationCoordinator,
      getCurrentRepository: () => this.currentRepository,
      getCurrentState: () => this.currentState,
      setCurrentState: (state) => { this.currentState = state; },
      postCurrentState: () => this.postCurrentState(),
      postHostMessage: (message) => this.postHostMessage(message)
    }, flowAiTextImprover);
    this.remoteTagStatePublisher = new RevisionGraphRemoteTagStatePublisher({
      getCurrentRepository: () => this.currentRepository,
      getCurrentState: () => this.currentState,
      postHostMessage: (message) => this.postHostMessage(message)
    });
    this.messageHandler = new RevisionGraphMessageHandler({
      actionServices: this.actionServices,
      showLogPresenter,
      prepareBugBisect: (repository, revision, refKind) => this.bugBisect?.prepare(repository, revision, refKind) ?? Promise.resolve(),
      controlBugBisect: (repository, message) => this.bugBisect?.control(repository, message) ?? Promise.resolve(),
      rehydrateWebview: () => this.rehydrateWebview(),
      writeClipboard: (text) => vscode.env.clipboard.writeText(text),
      pickRepository: () => pickRevisionGraphRepository(this.git, true),
      openUnifiedDiff: (repository, left, right) =>
        openUnifiedDiffDocument(repository, left, right, this.backend),
      openFileAtRevision: (repository, commit) => this.revisionFilePicker.open(repository, commit, () => this.currentRepository?.rootUri.fsPath === repository.rootUri.fsPath),
      applyPatch: (repository, branchName, commitHash) => {
        const view = this.view;
        return applyPatchFromGraph(repository, { branchName, commitHash }, this.mutationCoordinator,
          () => !!view && this.view === view && this.currentRepository?.rootUri.fsPath === repository.rootUri.fsPath,
          () => this.refresh('full-rebuild'));
      },
      loadCommitShortStat: (repository, commitHash) =>
        loadCommitShortStat(repository.rootUri.fsPath, commitHash, this.commitShortStatAbortController.signal),
      openCommitOnRemote: (repository, commitHash) =>
        openShowLogCommitOnRemote(repository, commitHash).then(() => undefined),
      getCurrentRepository: () => this.currentRepository,
      setCurrentRepository: (repository) => {
        this.repositoryLifecycle.setCurrentRepository(repository);
      },
      getCurrentState: () => this.currentState,
      getProjectionOptions: () => this.projectionOptions,
      setProjectionOptions: (options) => {
        this.projectionOptions = options;
        void this.descendantFocusPersistence.save(this.currentRepository?.rootUri.fsPath, options.descendantFocus);
      },
      refresh: (request) => this.refresh(request),
      runFetchCurrentRepository: request => this.runFetchCurrentRepository(request),
      postHostMessage: (message) => this.postHostMessage(message),
      postCurrentState: () => this.postCurrentState(),
      previewFlowForm: (message) => this.flowGovernanceWorkflow.previewForm(message),
      submitFlowForm: (message) => this.flowGovernanceWorkflow.submitForm(message),
      openFlowConfig: (repositoryPath) => this.flowGovernanceWorkflow.openConfig(repositoryPath),
      updateFlowGovernanceOptions: (options) =>
        this.flowGovernanceWorkflow.updateOptions(options),
      prepareFlowBranchStart: (branchKind, sourceRefName) => this.flowGovernanceWorkflow.prepareStartBranch(branchKind, sourceRefName),
      startFlowBranch: (branchKind, sourceRefName, name, description) =>
        this.flowGovernanceWorkflow.startBranch(branchKind, sourceRefName, name, description),
      prepareFlowEqualization: async (targetRefName, originRefName, description) => {
        await this.flowGovernanceWorkflow.prepareEqualization(targetRefName, originRefName, description);
      },
      improveFlowText: (requestId, input) => this.flowGovernanceWorkflow.improveText(requestId, input),
      cancelFlowAiText: (requestId, surface, field) =>
        this.flowGovernanceWorkflow.cancelTextImprovement(requestId, surface, field),
      clearLayoutCache: () => {
        return this.clearLayoutCache();
      },
      traceWebviewLoadEvent: (phase, durationMs, detail, requestId) => this.loadTrace.traceWebviewLoadEvent(phase, durationMs, detail, requestId),
      createRemoteTagPublicationRequestContext: (repository) =>
        this.remoteTagStatePublisher.createRequestContext(repository),
      postRemoteTagStateIfCurrent: (requestContext, tagName, state) => {
        this.remoteTagStatePublisher.postIfCurrent(requestContext, tagName, state);
      },
      runRepositoryMutation: async (repository, action) => {
        const outcome = await runGuardedRepositoryMutation(
          this.mutationCoordinator,
          repository,
          this.actionServices,
          action
        );
        if (outcome.status === 'rejected') {
          await showConcurrentRepositoryMutationWarning(vscode.window);
          return undefined;
        }

        return outcome.value;
      }
    });
  }
  private get currentRepository(): Repository | undefined { return this.repositoryLifecycle.getCurrentRepository(); }
  async showBugBisect(repository: Repository, revision: string, prepareSession = true): Promise<void> {
    if (this.currentRepository !== repository || this.currentState.repositoryPath !== repository.rootUri.fsPath) {
      this.repositoryLifecycle.setCurrentRepository(repository);
      await this.refresh();
    }
    if (prepareSession) await this.bugBisect?.prepare(repository, revision, 'commit');
  }

  postBugBisect(root: string, state: RevisionGraphProtocol.BisectView | null, reveal = false): void {
    const repository = this.currentRepository;
    if (repository && root === repository.rootUri.fsPath) {
      this.postHostMessage({ type: 'bisect-state', repositoryPath: root, state, reveal });
      if (!state?.busy && getBisectMarkerHash(repository, state) !== this.currentState.references.find(ref => ref.kind === 'bisect')?.hash) void this.refresh();
    }
  }

  dispose(): void {
    if (this.currentRepository) {
      this.mutationCoordinator.invalidate(this.currentRepository.rootUri.fsPath);
    }
    this.abortCommitShortStatRequests(); this.flowGovernanceWorkflow.dispose();
    if (this.ownsMutationCoordinator) {
      this.mutationCoordinator.dispose();
    }
    this.messageDispatcher.invalidate(); this.actionProgress.invalidate(); this.renderCoordinator.cancel();
    this.disposeViewDisposables();
    this.loadTrace.dispose();
    this.repositoryLifecycle.dispose();
  }

  async resolveWebviewPanel(panel: vscode.WebviewPanel): Promise<void> {
    await this.resolveWebviewSurface(createWebviewPanelSurface(panel));
  }

  private async resolveWebviewSurface(view: RevisionGraphWebviewSurface): Promise<void> {
    this.currentState = this.messageDispatcher.bindState(this.currentState); this.disposeViewDisposables();
    this.view = view;
    this.syncViewTitle();
    this.viewDisposables.push(
      watchPatchEditors(() => {
        if (this.currentRepository && !this.currentState.loading) this.postHostMessage(createRevisionGraphRepositoryStatusUpdateMessage(this.currentRepository.rootUri.fsPath, this.currentState));
      }),
      view.onDidDispose(() => {
        if (this.view === view) {
          this.messageDispatcher.invalidate(); this.actionProgress.invalidate(); this.renderCoordinator.cancel();
          this.abortCommitShortStatRequests(); this.flowGovernanceWorkflow.resetAiText();
          this.view = undefined;
        }
        this.disposeViewDisposables();
      }),
      view.webview.onDidReceiveMessage((message: unknown) => {
        void handleWebviewMessageSafely(
          () => this.messageDispatcher.dispatch(message, {
            currentState: this.currentState,
            currentRepositoryPath: this.currentRepository?.rootUri.fsPath,
            rejectMessage: (message) => this.flowGovernanceWorkflow.rejectForm(message),
            handleMessage: async (validatedMessage) => {
              await this.messageHandler.handleMessage(validatedMessage);
            }
          }),
          {
            onUnexpectedError: async (error) => {
              const detail = toOperationError(translate('Could not handle the revision graph action.'), error);
              console.error(detail); this.actionProgress.invalidate();
              this.currentLoadingLabel = undefined;
              this.currentLoadingMode = undefined;
              this.currentErrorMessage = detail;
              this.currentState = {
                ...this.currentState,
                loading: false,
                loadingLabel: undefined,
                errorMessage: detail
              };
              this.postHostMessage(createRevisionGraphErrorMessage(detail));
              await showModalErrorMessage(detail);
            },
            reportBoundaryFailure: (error) => {
              console.error('Revision graph error reporting failed.', error);
            }
          }
        );
      })
    );
    const runtimeRoot = vscode.Uri.joinPath(this.extensionUri, 'out', 'webview');
    const runtimeUri = view.webview.asWebviewUri(vscode.Uri.joinPath(runtimeRoot, 'revisionGraph.js'));
    view.webview.options = createScriptOnlyWebviewOptions([runtimeRoot]);
    view.webview.html = renderRevisionGraphShellHtml({
      runtimeUri: runtimeUri.toString(),
      scriptSource: view.webview.cspSource
    }, getWorkbenchLocalization());
    this.repositoryLifecycle.reconcileCurrentRepository();
    if (!this.currentRepository) {
      this.repositoryLifecycle.setCurrentRepository(await pickRevisionGraphRepository(this.git, false));
    }

    this.runControllerTask(
      () => this.refresh(this.createCurrentRepositoryRefreshRequest('full-rebuild')),
      'Could not load the revision graph.'
    );
  }

  async open(): Promise<void> {
    const hadResolvedView = !!this.view;
    await vscode.commands.executeCommand(`${this.viewId}.focus`);
    this.repositoryLifecycle.reconcileCurrentRepository();
    if (shouldPromptForGraphRepositoryOnOpen(this.git.repositories, this.currentRepository, hadResolvedView)) {
      this.repositoryLifecycle.setCurrentRepository(await pickRevisionGraphRepository(this.git, false));
    }

    if (!hadResolvedView && this.view) {
      return;
    }

    await this.refresh(this.createCurrentRepositoryRefreshRequest('full-rebuild'));
  }

  async refresh(requestLike: RevisionGraphRefreshRequestLike = 'full-rebuild'): Promise<void> {
    if (!this.view) {
      return;
    }

    const request = this.repositoryLifecycle.resolveRefreshRequest(requestLike);
    const preparedRefresh = this.prepareRefresh(request);
    if (request.clearSnapshotCache) {
      this.backend.clearGraphSnapshotCache?.();
      this.reusableGraphSnapshot = undefined;
    }
    const renderIntent = this.resolveEffectiveRefreshIntent(request.intent);
    this.currentLoadingMode = request.loadingMode ?? getRefreshLoadingMode(renderIntent);

    const outcome = await this.renderCoordinator.schedule(
      getRefreshLoadingLabel(renderIntent),
      async (requestId, signal) => this.buildNextState(
        {
          requestId,
          intent: renderIntent
        },
        signal
      )
    );
    if (outcome !== 'applied') {
      preparedRefresh?.cancel();
    }
  }

  prepareRefresh(requestLike: RevisionGraphRefreshRequestLike) {
    return this.repositoryLifecycle.prepareRefresh(requestLike);
  }

  private async buildNextState(
    renderRequest: RevisionGraphRenderRequestContext,
    signal: AbortSignal
  ): Promise<RevisionGraphRenderResult | undefined> {
    if (!this.view) {
      return undefined;
    }

    if (!this.currentRepository) {
      return {
        state: buildEmptyRevisionGraphViewState(this.git.repositories.length > 0, this.projectionOptions)
      };
    }

    const repositoryPath = this.currentRepository.rootUri.fsPath;
    const trace = this.loadTrace.createSink(repositoryPath, renderRequest.intent, renderRequest.requestId);
    const reusableSnapshot = this.resolveReusableGraphSnapshot(repositoryPath, renderRequest.intent);
    const flowGovernanceSettings = this.flowGovernanceWorkflow.resolveSettings(this.currentRepository);
    trace?.({
      phase: 'state.snapshotReuse',
      durationMs: 0,
      detail: reusableSnapshot ? 'result=hit' : `result=miss; intent=${renderRequest.intent}`
    });
    const bundle = reusableSnapshot
      ? await buildReadyRevisionGraphViewStateBundleFromSnapshot(
          this.currentRepository,
          this.projectionOptions,
          this.backend,
          reusableSnapshot,
          signal,
          trace,
          { flowGovernanceSettings, translate, bisect: this.bugBisect?.state(repositoryPath) }
        )
      : await buildReadyRevisionGraphViewStateBundle(
          this.currentRepository,
          this.projectionOptions,
          this.backend,
          this.resolveLimitPolicy(),
          signal,
          trace,
          { flowGovernanceSettings, translate, bisect: this.bugBisect?.state(repositoryPath) }
        );

    if (!this.isRenderRequestCurrent(renderRequest)) {
      return undefined;
    }

    this.repositoryLifecycle.recordRepositoryStateSignature(this.currentRepository);

    return {
      state: bundle.state,
      repositoryPath,
      snapshot: bundle.snapshot,
      snapshotOptions: this.projectionOptions
    };
  }

  private resolveReusableGraphSnapshot(
    repositoryPath: string,
    intent: RevisionGraphRefreshIntent
  ): RevisionGraphSnapshot | undefined {
    if (intent !== 'projection-only') {
      return undefined;
    }

    const reusableSnapshot = this.reusableGraphSnapshot;
    if (!reusableSnapshot || reusableSnapshot.repositoryPath !== repositoryPath) {
      return undefined;
    }

    return canReuseSnapshotForProjectionOptions(reusableSnapshot.snapshotOptions, this.projectionOptions)
      ? reusableSnapshot.snapshot
      : undefined;
  }

  private resolveEffectiveRefreshIntent(intent: RevisionGraphRefreshIntent): RevisionGraphRefreshIntent {
    if (intent !== 'projection-only' || !this.currentRepository) {
      return intent;
    }

    return this.resolveReusableGraphSnapshot(this.currentRepository.rootUri.fsPath, intent)
      ? 'projection-only'
      : 'full-rebuild';
  }

  private isRenderRequestCurrent(renderRequest: RevisionGraphRenderRequestContext): boolean {
    return renderRequest.requestId === this.renderCoordinator.getCurrentRequestId();
  }

  private resolveLimitPolicy(): RevisionGraphLimitPolicy {
    return resolveConfiguredGraphLimitPolicy(this.limitPolicy);
  }

  private async runFetchCurrentRepository(request?: RevisionGraphProtocol.MessageOf<'fetch-selected'>): Promise<void> {
    const repository = this.currentRepository;
    if (!repository) {
      await runRevisionGraphFetchWorkflow(undefined, this.createFetchWorkflowHost());
      return;
    }

    const outcome = await this.mutationCoordinator.run(repository.rootUri.fsPath, (lease) =>
      runRevisionGraphFetchWorkflow(
        createMutationGuardedRepository(repository, lease),
        this.createFetchWorkflowHost(() => lease.assertCurrent(), lease.signal), request
      )
    );
    if (outcome.status === 'rejected') {
      await showConcurrentRepositoryMutationWarning(vscode.window);
    }
  }

  private createFetchWorkflowHost(
    assertMutationCurrent?: () => void,
    signal?: AbortSignal
  ): RevisionGraphFetchWorkflowHost {
    return createRevisionGraphFetchHost(this.actionServices, {
      postCurrentState: () => this.postCurrentState(),
      refresh: (request) => this.refresh(request),
      prepareRefresh: (request) => this.prepareRefresh(request),
      createCurrentRepositoryRefreshRequest: () => this.repositoryLifecycle.createCurrentRepositoryActionRefreshRequest('full-rebuild', 'subtle')
    }, () => this.currentRepository, assertMutationCurrent, signal);
  }

  private handleRepositorySetChanged(): void {
    if (!this.repositoryLifecycle.shouldRefreshForRepositorySetChange(this.currentState.hasRepositories)) {
      return;
    }

    this.runControllerTask(
      () => this.refresh(this.createCurrentRepositoryRefreshRequest('full-rebuild')),
      'Could not refresh the revision graph after the repository list changed.'
    );
  }

  private runControllerTask(task: () => PromiseLike<void> | void, failureMessage: string): void {
    void handleAsyncTaskSafely(task, {
      onUnexpectedError: async (error) => {
        const detail = toOperationError(failureMessage, error);
        console.error(detail); this.actionProgress.invalidate();
        this.currentLoadingLabel = undefined;
        this.currentLoadingMode = undefined;
        this.currentErrorMessage = detail;
        this.currentState = {
          ...this.currentState,
          loading: false,
          loadingLabel: undefined,
          errorMessage: detail
        };
        this.postHostMessage(createRevisionGraphErrorMessage(detail));
        await showModalErrorMessage(detail);
      },
      reportBoundaryFailure: (error) => {
        console.error('Revision graph task error reporting failed.', error);
      }
    });
  }

  private async handleRepositoryStateChange(
    repository: Repository,
    intent: RevisionGraphRefreshIntent,
    eventKind: RevisionGraphRepositoryEventKind
  ): Promise<void> {
    const previousRepository = this.currentRepository;
    this.repositoryLifecycle.reconcileCurrentRepository();

    if (this.repositoryLifecycle.isRepositoryCurrentOrFirstResolution(repository, previousRepository)) {
      if (this.repositoryLifecycle.consumePendingFollowUpRefresh(repository, eventKind)) {
        return;
      }

      if (eventKind === 'state' && this.tryPostRepositoryStatusUpdate(repository)) {
        return;
      }

      await this.refresh(this.createCurrentRepositoryRefreshRequest(intent));
    }
  }

  private tryPostRepositoryStatusUpdate(repository: Repository): boolean {
    const result = this.repositoryLifecycle.tryApplyRepositoryStatusUpdate(repository, this.currentState);
    if (!result.handled) {
      return false;
    }

    if (result.state) {
      this.actionProgress.invalidate(); this.currentLoadingLabel = undefined;
      this.currentLoadingMode = undefined;
      this.currentErrorMessage = undefined;
      this.currentState = result.state;
      this.postHostMessage(createRevisionGraphRepositoryStatusUpdateMessage(repository.rootUri.fsPath, this.currentState));
    }
    return true;
  }

  private createCurrentRepositoryRefreshRequest(intent: RevisionGraphRefreshIntent) {
    return this.repositoryLifecycle.createCurrentRepositoryRefreshRequest(intent);
  }

  private postHostMessage(message: RevisionGraphViewHostMessage): void {
    void this.view?.webview.postMessage(this.loadTrace.withHostTraceContext(withPatchEditorState(message)));
  }

  private postCurrentState(): void {
    this.actionProgress.invalidate(); this.currentLoadingLabel = undefined;
    this.currentLoadingMode = undefined;
    this.currentErrorMessage = undefined;
    this.currentState = {
      ...this.currentState,
      loading: false,
      loadingLabel: undefined,
      errorMessage: undefined
    };
    this.postHostMessage(createRevisionGraphUpdateStateMessage(this.currentState));
  }

  private postActionLoading(label: string, mode: 'blocking' | 'subtle' = 'blocking'): void {
    this.currentLoadingLabel = label;
    this.currentLoadingMode = mode;
    this.currentErrorMessage = undefined;
    this.currentState = {
      ...this.currentState,
      loading: true,
      loadingLabel: label,
      errorMessage: undefined
    };
    this.postHostMessage(createRevisionGraphLoadingMessage(label, mode));
  }

  private rehydrateWebview(): void {
    this.postHostMessage(createRevisionGraphInitStateMessage(this.currentState));
    if (this.currentRepository) this.postBugBisect(this.currentRepository.rootUri.fsPath, this.bugBisect?.state(this.currentRepository.rootUri.fsPath) ?? null);

    if (this.currentLoadingLabel) {
      this.postHostMessage(createRevisionGraphLoadingMessage(this.currentLoadingLabel, this.currentLoadingMode));
      return;
    }

    if (this.currentErrorMessage) {
      this.postHostMessage(createRevisionGraphErrorMessage(this.currentErrorMessage));
    }
  }

  private disposeViewDisposables(): void {
    this.revisionFilePicker.cancel();
    while (this.viewDisposables.length > 0) {
      this.viewDisposables.pop()?.dispose();
    }
  }

  private abortCommitShortStatRequests(): void {
    this.commitShortStatAbortController.abort();
    this.commitShortStatAbortController = new AbortController();
  }

  private syncViewTitle(): void {
    if (!this.view) {
      return;
    }

    this.view.setTitle(getRevisionGraphViewTitle(this.currentRepository, translate));
  }

}
