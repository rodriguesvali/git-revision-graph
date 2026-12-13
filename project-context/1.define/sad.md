# Solution Architecture Document

Status: Active
Last consolidated: 2026-10-27

## Context

`Git Revision Graph` is a VS Code extension with an editor-area revision graph webview and native workbench workflows for Git review and mutation actions. AAMAD is documentation and release governance around this existing system; it is not runtime architecture.

## Active Architecture

- `src/compareResults/endpointChanges.ts` owns bounded endpoint change-list reads.
  Graph/ref actions inject it through `RefActionServices`; Show Log comparisons and
  parent/root expansion share it. The native Git API's merge-base `diffBetween`
  semantics are unsuitable for these endpoint review surfaces.

- `src/patches/` owns binary-safe commit/comparison export and guarded patch input/
  preflight workflows. Workbench adapters own native dialogs, dirty-editor readiness
  and built-in Git `Repository.apply()`; import runs under the shared mutation
  coordinator. Worktree export uses a private index and preserves the real staging
  area. Show Log sends an explicit bounded selected-hash list; host authorization
  requires every commit in the captured loaded context. Batch export prepares all
  payloads before exclusive file creation, with stale-context checks and owned-file
  cleanup. This adds no commit-import session, dependency or manifest contribution.

- `src/bugBisect/*` owns manual bug-search sessions independently of graph
  visibility. Native `git bisect --no-checkout` selects revisions; guarded built-in
  Git checkout applies them. Per-worktree workspace-state recovery retains pinned
  endpoints, the original attached/detached HEAD, an owned Git log, a native
  `BISECT_START` file-instance fingerprint and pending answers. Identity combines
  bounded content and filesystem creation/change metadata, is host-only and is
  revalidated at mutation/recovery boundaries; equal logs alone do not prove
  ownership. Legacy sessions without a fingerprint retain manual recovery context
  without adopting active native state. Pending answers persist their pre-command
  log; recovery reconciles only the exact intended classification on the verified
  native instance, then uses native selection without repeating the answer.
  Interrupted Undo replay similarly accepts only its next ordered history entry.
  Reconciliation is saved at control entry; later command/checkout/reset guards
  remain strict. Shared mutation-coordinator reservations exclude incompatible extension
  operations between user tests. Graph controls use the typed message pipeline;
  Named graph targets retain their required kind through host dispatch and exact
  Git ref lookup before peeling to a pinned commit. Short names are qualified
  within their own namespace; missing refs cannot fall back to namesake targets.
  Show Log hands off a validated full commit hash and its repository to the same graph.
  `src/revisionGraph/bugBisectMarker.ts` adds an ephemeral **Bisect Commit**
  reference after repository overlay, with a bounded read-only supplement for
  omitted commits. Projection pins it across configured scopes/focus; the browser
  maps its actions to the commit hash and centers changes without Git ref writes.
  Browser-local `bisectBanner.ts` owns compact eligibility, responsive presentation
  and one-time result reveal; `bisectDialog.ts` binds both presentations to the
  same validated session actions. No parallel session or persistence is added.
- `package.json` defines the published extension surface, contributed commands, Source Control toolbar entry, settings, extension dependency on `vscode.git`, and packaging scripts.
- `src/extension.ts` owns activation, Git API acquisition, command registration, document content providers, and shared presenter/service construction.
- `src/revisionGraphPanel.ts` exposes the revision graph editor panel entrypoints.
- `src/revisionGraph/controller.ts` coordinates the graph webview surface, render state, repository lifecycle integration, webview messages, and graph-side actions.
- `src/revisionGraph/repository/lifecycle.ts` owns repository attachment, repository-set changes, repository state signatures, active-repository transitions, and refresh request enrichment.
- `src/revisionGraph/renderCoordinator.ts` invalidates the request generation before
  aborting a cancelled render. It discards results and errors from stale or aborted
  work independently of producer cooperation; later requests and burst coalescing
  remain supported. Controller/loader identity and signal checks remain additional guards.
- `src/revisionGraph/backend.ts`, `src/revisionGraph/backendServices/*`, `src/revisionGraph/source/graphGit.ts`, and `src/revisionGraph/repository/snapshot.ts` load graph snapshots, revision logs, diffs, commit details, and merge-blocked metadata.
- `src/revisionGraph/projection/*`, `src/revisionGraph/layout/*`, and model/query modules shape commit graph data, projection options, focus modes, layout, and cache behavior.
- `src/revisionGraph/model/*`, `src/revisionGraph/revisionLogTypes.ts`, `src/revisionGraphData.ts`, and `src/revisionGraphTypes.ts` define graph domain types, serializable scene/view-state contracts, and compatibility re-exports across host and webview boundaries.
- `src/revisionGraphWebview.ts` and `src/revisionGraph/webview/script/*` generate and run the browser-side graph UI, including virtualization, minimap, search, selection, context menus, and message handling.
- `src/revisionGraph/messageValidation.ts`, `src/revisionGraph/messageAuthorization.ts`, `src/revisionGraph/messageDispatcher.ts`, and `src/revisionGraph/messageHandler.ts` split webview message parsing, state/current-repository authorization, dispatch, and action handling.
- Webview action envelopes carry `{ origin: { repositoryPath, contextId } }`.
  Dispatch validates that origin before resolving targets or entering workflows.
  Graph renders/surface replacement and repository invalidation rotate or retire
  the context; delayed frame sends capture the original context before waiting.
  Compare Results uses its comparison session (including same-session worktree
  refreshes); Show Log uses its source token (stable through paging/filtering).
  Empty/hidden states reject scoped actions. Global bootstrap/refresh/repository
  selection remains usable. Existing state, target and Git mutation guards still apply.
  The inline scoped emitter uses a lexical binding to preserve the browser's
  native `window.postMessage`, which VS Code uses for inbound host delivery.
- `src/compareResultsView.ts` and the Show Log presenter provide on-demand editor review panels.
- `src/refActions/*` contains testable Git workflows; `src/refActions.ts` re-exports
  their public functions and types as a compatibility facade.
- `src/workbenchRefActionServices.ts`, `src/workbenchRefActionUi.ts`, `src/workbenchDiffPresenter.ts`, `src/workbenchReferenceManager.ts`, and `src/workbenchCompareResultRestore.ts` adapt those workflows to VS Code UI, diff presentation, reference mutation, ancestry, refresh, and Compare Results restore helpers.
- `src/compareResultsShared.ts` owns worktree-destination Revert eligibility. The
  host projects `canRevert` from its own item context and checks that policy before
  inspection or restoration. Source kind and attached/detached HEAD do not gate
  this action; ref-to-ref comparisons cannot restore. Origin and mutation guards
  continue to reject stale actions.
- `src/compareResultRestoreExecutor.ts` preflights the complete file restore against
  one resolved commit and uses literal Git pathspecs. `src/compareResultRestoreBackup.ts`
  captures affected worktree files before mutation and recovers attempted targets
  after failure, preserving recovery copies when compensation is incomplete. This
  shared boundary serves Compare Results and Show Log without changing the index;
  it provides exception recovery, not atomicity against process termination or
  uncoordinated external writers.
- Major-operations visibility follows one compact policy: visible references,
  forks, roots and unreferenced tips are anchors; other commits are compressed
  through edge paths. There is no merge-visibility boolean in runtime/protocol
  defaults. Legacy message fields are ignored by option sanitization. Existing
  Git simplification and history limits remain independent of this UI removal.
- `src/git.ts` defines the minimal subset of the built-in Git API used by this project.
  The supported floor is VS Code 1.100.0, whose Git API exposes separate untracked
  state and checkout events through `getAPI(1)`. Optional field/event guards remain
  defensive; they do not promise continued support for older hosts. The local Git
  declarations remain a narrow, manually maintained contract separate from
  `@types/vscode`.
- `src/gitState.ts` identifies an attached current branch only when HEAD has
  `RefType.Head` and a name. The Git API may name a detached HEAD with a tag;
  that name remains tag context, never a synthesized local branch. Graph
  overlays/status/merge metadata and branch-specific workflows share this rule.
- `src/hostedGitRemote.ts` owns provider-neutral remote selection, fetch/push identity checks, and
  capability dispatch; `src/hostedGitProviders/*` owns trusted clone-host parsing and repository
  URL construction for GitHub, Azure DevOps, GitLab.com, AWS CodeCommit, and Google Secure Source
  Manager without provider authentication. Commit URLs are supported for the first four providers;
  the Google Secure Source Manager adapter does not provide a verified commit URL.

## File Opening from the Graph

`src/revisionGraph/revisionFilePicker.ts` owns one cancellable request per graph
controller. The typed graph action carries only a known displayed commit hash;
existing origin/state/repository gates authorize it. `source/revisionTreeFiles.ts`
loads the full Git tree with bounded, abortable reads and NUL-delimited paths.
`workbenchRevisionFilePicker.ts` composes that loader, a native searchable picker
and existing read-only file opening. Only returned tree paths may be selected.
Controller repository transitions and view disposal cancel requests, including
A→B→A. The current-repository guard uses path identity: vscode.git returns fresh
API wrapper objects from its repositories getter. Same-repository refreshes do
not change the pinned commit or cancel a valid selection.

## File Opening in Review Panels

Current-file effects live in `src/workbenchFileOpen.ts`; explicit target selection
and guarded dispatch live in `src/fileOpen.ts`, `src/compareResults/fileOpen.ts`
and `src/showLog/fileOpen.ts`. Webviews emit bounded file identities and three
known opening intents; existing origin/session gates remain authoritative.
Production comparison services resolve named refs to immutable commits before
reading diffs and retain human labels. Show Log uses its loaded commit hashes.
The shared `src/refDocumentUri.ts` preserves repository/path identity and gives
single-file historical editors a revision label. The existing textual provider
owns read-only content, path containment and bounded Git reads; its single-file
mode rejects NUL-containing binary content. Opening never restores files or
changes Git state. Dedicated browser menu renderers preserve the inline CSP model.

## Product Surfaces

- Primary command: `gitRefs.openRevisionGraphEditor`.
- Compatibility command: `gitRefs.openRevisionGraph`.
- Primary graph view type: `gitRefs.revisionGraphEditorPanel`.
- Compare Results view type: `gitRefs.compareResultsView`.
- Show Log view type: `gitRefs.showLogView`.
- Contributed command palette actions include compare refs, compare with worktree, checkout, merge, and open graph.
- The primary Activity Bar graph and Source Control companion graph view are historical and should not be treated as active product surfaces.

## Data Flow

1. VS Code activates the extension through contributed commands.
2. The extension obtains the built-in Git API and reads workspace repositories.
3. The revision graph resolves an active repository or asks the user to choose one.
4. Graph/history data is loaded with the Git API plus targeted `git log`, `git diff`, and `git show` calls where the public API is insufficient.
5. The extension builds graph snapshots, projections, layout, and webview state.
6. The editor webview renders the graph and posts validated action messages back to the extension.
7. Native VS Code UI handles picks, confirmations, diffs, Source Control reveal, notifications, and editor panels.
8. Repository changes and completed mutations refresh or reproject visible state according to the current snapshot and invalidation boundary.

## Flow Governance Phase 1 Architecture

Phase 1 of Flow Governance adds a non-mutating semantic overlay for branch classification, a single Flow Governance toggle, branch-kind badges, and unknown-branch feedback. It does not add branch visibility filters, production trunk highlighting, hidden `sync/*` treatment, PR automation, branch creation forms, governed merge policy, release promotion checks, cleanup actions, provider authentication, or Git mutations other than explicit creation/update of the repository-versioned flow configuration file after confirmation.

### Phase 1 Modules

Phase 1 should use a small `src/revisionGraph/flow/` module set. Later-phase modules must not be introduced until their owning phase enters active scope.

- `flowTypes.ts`: serializable Phase 1 contracts for branch kinds, normalized config, branch metadata, diagnostics, and view-state payloads.
- `flowDefaults.ts`: default branch kinds, main branch names, regex patterns, and default enablement.
- `flowConfig.ts`: repository flow-file loading, VS Code settings fallback, source precedence, validation, normalization, and default file content generation.
- `flowPatternSafety.ts`: bounded regex compilation shared by config normalization, branch
  classification, and governed branch-name validation.
- `flowBranchClassifier.ts`: deterministic branch classification from normalized config, including main-branch precedence and `unknown` fallback.
- `flowDiagnostics.ts`: Phase 1 diagnostics only, limited to invalid configuration reporting and unknown-branch metadata.
- `flowDecorations.ts`: mapping from branch metadata to compact view-model decorations consumed by the existing webview.
- `flowState.ts`: host-side Flow Governance enable/disable state transitions.

Phase 1 must not add `flowBranchCreation.ts`, `flowTransitionPolicy.ts`, `flowPromotionChecks.ts`, `flowGithubPullRequests.ts`, `flowCleanupCandidates.ts`, or `flowSyncPlan.ts` unless the focused feature artifact explicitly expands scope with maintainer approval.

### Configuration Boundary

- Repository-versioned `.git-revision-graph-flow.json` is the authoritative source when present and valid.
- Workspace settings and user settings are fallback inputs only. A repository flow file is not deep-merged with settings.
- Configuration is resolved per active repository and must follow repository switching, repository closure, zero-repository state, and multi-root semantics owned by `RevisionGraphRepositoryLifecycle`.
- Invalid repository configuration disables Flow Governance for that repository and reports a recoverable validation result without breaking normal graph loading.
- Repository flow-file reads are bounded to 64 KiB and JSON nesting depth 32 before parsing.
- Normalization accepts at most 64 top-level fields, 32 main branch names of 256 characters each, and
  classification patterns of 256 characters. Config paths are bounded to 1,024 characters.
- Regex execution is allowed only after centralized syntax and safety validation. Backreferences,
  more than 16 quantifiers, repeat counts above 1,000, adjacent repetitions whose atoms may overlap,
  and repeated groups containing alternation or another quantifier are rejected; simple
  alternatives, literal-separated repetitions, and the existing default patterns remain supported.
- Governed branch creation interprets only deterministic, start-anchored literal prefixes. A simple
  ASCII case pair such as `[fF]` recognizes both members while its first member defines canonical
  output. Classification still evaluates the complete configured regex, and unsupported template-like
  constructs are never expanded or guessed. Equalization naming and legacy sync-target inference use
  the same configured canonical-prefix analyzer.
- Governed creation checks loaded local and remote-tracking refs with normalized case folding before
  mutation so case-only branch conflicts fail consistently on case-sensitive and case-insensitive
  filesystems.
- Phase 1 generated flow files contain only supported Phase 1 fields.
- Future-phase fields may be parsed for preservation/reporting, but they are inert and cannot affect classification, visibility, actions, provider authentication, or Git mutation paths.

Expected Phase 1 settings, if contributed, are:

- `gitRevisionGraph.flowGovernance.enabled`
- `gitRevisionGraph.flowGovernance.configPath`

Any contributed settings, schema files, commands, menus, activation events, README text, and tests must be listed in the focused Phase 1 build artifact before coding starts.

### Data Flow

1. The revision graph resolves the active repository through the existing repository lifecycle.
2. Flow configuration is loaded for that repository from the selected source and normalized against Phase 1 defaults.
3. Graph snapshot loading remains owned by the existing backend and projection pipeline.
4. Branch refs in the ready graph state are classified by host/shared model code using the normalized Flow Governance config.
5. Flow metadata and Phase 1 diagnostics are attached to serializable graph view-state data without changing commit ancestry, ref identity, projection edges, compressed `through` paths, or layout ownership.
6. The existing webview renders the Flow Governance toggle and branch-kind badges from supplied metadata.
7. Webview messages express user intent only: toggle Flow Governance on or off.
8. Host-side message validation and authorization accept only well-formed Flow View messages for the current repository/state and ignore or reject stale or malformed payloads.

Flow metadata is an overlay. It must not be modeled as a Git ref mutation or as a substitute for the existing projection/focus modes.

### Integration Boundaries

- `RevisionGraphController` remains the public owner of the graph webview surface and should orchestrate Flow Governance only by calling focused flow helpers. It must not absorb classification, config validation, or decoration rules inline.
- `RevisionGraphRepositoryLifecycle` remains the only repository lifecycle coordinator. Flow Governance must subscribe through controller/lifecycle integration points and must not add an independent repository tracker.
- `RevisionGraphBackend` and `backendServices/*` remain responsible for Git data loading. Phase 1 Flow Governance must not add Git CLI calls for classification.
- `src/revisionGraph/model/*` and serializable view-state contracts own host/webview type boundaries. Flow metadata types must be JSON-serializable and must not import Git parsing modules into webview shared contracts.
- `messageValidation.ts` remains responsible for payload shape, while `messageAuthorization.ts` remains responsible for state/current-repository authorization. New Flow View messages must be covered in both places.
- `src/revisionGraph/webview/script/*` may render metadata and maintain UI-local presentation state, but it must not infer branch governance from names, evaluate policy, read config, authenticate providers, or perform Git mutations.
- `workbenchRefActionServices` and `refActions` are unchanged in Phase 1 except for regression coverage. Governance-specific branch creation, PR, merge, sync, and cleanup workflows are later-phase concerns.

### View State And Messages

Phase 1 view-state additions should be grouped under a single optional Flow Governance property on the ready graph state, for example:

```ts
type FlowGovernanceViewState = {
  enabled: boolean;
  configSource: 'repository' | 'workspace' | 'user' | 'defaults' | 'invalid' | 'disabled';
  diagnostics: readonly FlowDiagnostic[];
  branchKinds: readonly FlowBranchKind[];
  references: readonly FlowReferenceMetadata[];
};
```

The exact type names are implementation details, but the contract must remain:

- serializable;
- scoped to the current repository;
- absent or disabled when Flow Governance is off;
- deterministic for tests;
- independent from Git mutation services;
- compatible with disabled behavior that preserves the current graph output.

New messages should be limited to Flow View state changes. They must not carry arbitrary regex strings, raw config file contents, provider tokens, or Git operation requests.

### Phase 1 Non-Goals

- No new Activity Bar view, diagnostics panel, or diagnostics editor.
- No PR creation, provider authentication, release promotion validation, transition policy enforcement, equalization assistant, cleanup assistant, or governed branch creation forms.
- No direct governed merge blocking or warning behavior in Phase 1.
- No automatic push, pull, checkout, branch, tag, stash, reset, merge, delete, or remote mutation.
- No unbounded graph loading or full-history claim.
- No runtime dependency addition without explicit approval.

### Phase 1 Verification

Required automated gates:

- `npm run build`
- `npm test`
- `git diff --check`

Focused verification must cover:

- config validation and normalization for defaults, repository file, workspace fallback, user fallback, invalid schema version, invalid regex, inert future fields, and generated default file content;
- branch classification for every Phase 1 branch kind, main precedence, deterministic pattern order, custom patterns, and unknown fallback;
- repository lifecycle compatibility for zero repositories, repository switching, repository close/open, multi-root independence, and refresh after active repository changes;
- message validation and authorization for all new Flow View messages, malformed payloads, stale repository state, loading state, and disabled Flow Governance;
- type-boundary/import-cycle regression across graph Git parsing, graph model, view-state contracts, and webview shared code;
- graph fidelity fixtures proving Flow metadata does not alter ancestry, visible branch/remote/tag/stash anchors, hidden merge continuity, or compressed edge `through` paths;
- webview rendering or shell checks for badges, no control overlap, theme compatibility, and accessible labels/tooltips.

Manual Extension Development Host smoke for Phase 1 must cover graph load, repository switching, Flow Governance on/off, refresh, invalid config, empty repository state, disabled behavior, all branch refs remaining visible, and existing compare/diff/log/context-menu basics.

## Flow Governance 1.6.0 Architecture Direction

Flow Governance builds on the completed Phase 1 metadata overlay and keeps classification, policy, diagnostics, branch-start preflight, and sync planning in focused flow modules while preserving the existing revision graph controller, repository lifecycle, backend, and native workbench action boundaries. The former Promotion PR Context workflow, provider handoff, and Pull Request-specific AI context are not part of the active architecture.

1.6.0 must not reintroduce branch visibility filters, branch-type visibility checkboxes, hidden `sync/*` treatment, or webview-side branch governance inference. All branch refs included by the current graph projection remain visible. Flow Governance adds classification, diagnostics, readiness results, and guided actions over the graph.

### 1.6.0 Candidate Modules

- `flowTransitionPolicy.ts`: pure governed source/target transition matching and direct-merge policy outcomes.
- `flowPromotionChecks.ts`: release promotion ancestry validation with `ready`, `blocked`, and `inconclusive` results.
- `flowDiagnostics.ts`: expanded governance diagnostics built from host-side classification, transition policy, and readiness results.
- `flowBranchStartPreflight.ts`: remote-source existence, publication, and synchronization checks
  required before a governed branch-start or equalization action; failures remain fail-closed.
- `flowSyncPlan.ts`: production-to-release equalization planning, sync branch naming, precondition checks, and no-push handoff metadata.
- `aiTextAssistant.ts`, `aiPrompts/*`, `aiTextPromptFitting.ts`, and `aiTextWorkflow.ts`: bounded
  branch-description prompt/output policy, per-model token fitting, explicit request lifecycle,
  cancellation, and stale-response rejection.

Provider API PR creation, cleanup candidates, provider authentication, and persistent diagnostics
panels remain outside the initial 1.6.0 architecture unless a focused feature artifact explicitly
expands them.

### 1.6.0 Integration Boundaries

- Transition policy and release readiness must be deterministic host-side logic with unit coverage before webview wiring.
- The webview may display diagnostics and dispatch explicit user intents, but it must not evaluate branch policy, read configuration, call provider APIs, or perform Git operations.
- Release readiness may use targeted Git ancestry checks where the public Git API is insufficient, and must report missing refs or command errors as inconclusive rather than ready or blocked.
- Optional AI text improvement must start only from a field-level user action. The webview sends the
  bounded visible branch description, and only the matching current branch form may accept the result.
- Branch-start preflight may publish an untracked source only after explicit confirmation. Remote-ahead
  and divergent sources fail closed, and force push is never offered.
- Equalization may create a local `sync/*` branch and merge production only after explicit confirmation and only when existing clean-worktree/conflict guards pass. It must never push automatically and must never perform the final governed merge into `release/*`.

## Architectural Constraints

- Prefer `vscode.git` for repository state, refs, checkout, merge, pull, push, and file content.
- Keep Git CLI usage targeted to graph/history/textual data or workflows not exposed by the public Git API.
- Keep activation lightweight and command-driven.
- Preserve multi-repository behavior and zero-repository handling.
- Preserve conflict guards before workspace-changing operations.
- Preserve bounded graph loading rather than claiming unbounded full-history coverage.
- Preserve the current split between graph backend, projection/layout, controller orchestration, webview presentation, workbench adapters, and testable ref actions.
- Preserve the extracted repository lifecycle, backend service, message authorization, and graph model/type boundaries introduced in the `1.5.6` architecture baseline.
- Require explicit approval for runtime dependency changes, contribution-surface changes, publishing, or version bumps.

## Current Decisions

- Advanced Pull executes a guarded Git CLI pull with an explicit remote and branch. Prune fetches the remote first.
- Advance Push uses the graph's current repository and commit, a guarded ref action
  and an explicit branch refspec. The Git API handles branch-only pushes. A bounded
  atomic Git push handles all tags together with the branch. Only the branch may
  be forced. For that path, set upstream through the Git API after success.
- The Source Control-launched editor graph is the single primary graph workspace.
- Compare Results and Show Log remain on-demand editor panels, not persistent Activity Bar views.
- Focus Range and Focus Descendants are mutually exclusive projection modes over the loaded snapshot.
- Persist descendant anchor hashes and labels in versioned, repository-keyed workspace state; restore on initial repository attachment and switching, and remove the saved focus on explicit clear or scope/range replacement. Validate restored data and isolate storage failures from rendering.
- Descendant focus is based on Git ancestry in the loaded DAG, not visual row, timestamp, or screen position.
- Projection-only refresh is acceptable only when the loaded snapshot remains compatible and mutable refs/HEAD metadata are reapplied before delivery.
- Layout and viewport optimizations must retain complete in-memory scene data for minimap, search, selection, navigation, and context menus while mounting only the visible DOM window.
- Flow Governance Phase 1 is a metadata overlay over the loaded graph. It must not hide branch refs or change Git data, commit ancestry, projection edge semantics, or existing Git workflows.
- Flow Governance retains PR-required diagnostics as policy guidance, plus branch-start preflight and
  safe equalization; it does not provide Pull Request authoring or provider handoff.
- AI-assisted branch-description authoring is advisory and transient: deterministic user input remains
  available, model output never performs Git operations, and closing/changing forms or repositories
  cancels it.
- Governed branch creation may offer immediate publication only after the local branch and its metadata are successfully created. Publication requires explicit confirmation, uses a normal Git API push with upstream tracking, and must leave the local branch intact when declined, canceled, unavailable, or failed.
- Governed package creation starts from an exactly synchronized main, feature or release.
  Feature and Bug creation also accepts known sources classified as package; the
  existing feature exact-sync and bug not-behind preflights apply. Host authorization
  checks source eligibility for preparation, preview, submission and AI text assistance.
  Pull Request target
  metadata and package-to-feature handoff are no longer part of the active architecture.
- Release and feature history should be archived once completed; durable conclusions should be promoted into this SAD or the PRD.

## Quality Attributes

- Native VS Code ergonomics and theme compatibility.
- Predictable cancellation and stale-response guards.
- Safe Git mutation UX with confirmations and conflict handling.
- Deterministic tests for pure logic, graph state shaping, message validation, and workflow boundaries.
- Manual Extension Development Host validation for real VS Code/Git integration paths.
- Marketplace readiness tracked separately from implementation completion.

## Security And Privacy

- Do not store tokens, Marketplace credentials, private repository data, or user-specific Git data in project artifacts.
- Treat remote and destructive Git operations as high-friction actions requiring clear confirmation and recoverable failure behavior.
- Keep webview message validation strict and local-resource roots constrained.

## Verification Strategy

- Required after meaningful changes: `npm run build`.
- Required for behavior, command, controller, graph, Git workflow, or webview changes: `npm test`.
- Recommended before release: Extension Development Host smoke testing against a real Git repository, including graph load, repository switching, focus modes, compare, diff, checkout, branch/tag, sync, merge/conflict, delete, reset/stash, Show Log, and Compare Results.
- Packaging and publication commands require explicit maintainer approval.

## Sources

- `package.json`
- `README.md`
- `.codex/skills/vscode-extension-developer/references/project-map.md`
- `project-context/1.define/prd.md`
- `project-context/docs/git-revision-graph-flow-governance-frd.md` (historical requirements;
  Pull Request authoring and handoff superseded by the 1.6.7 removal artifact)
- `project-context/2.build/features/1.5.6-architecture-risk-reduction.md`
- `project-context/docs/product-evolution-roadmap.md`
- `project-context/docs/revision-graph-parity-plan.md`
