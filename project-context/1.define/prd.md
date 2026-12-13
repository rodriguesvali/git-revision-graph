# Product Requirements Document

Status: Active
Last consolidated: 2026-10-27

## Product

`Git Revision Graph` is a published VS Code extension for browsing Git revision graphs from Source Control and running compare, checkout, branch, merge, sync, delete, diff, reset, stash, tag, and log workflows.

Read the current package version from `package.json` and the published baseline and
readiness evidence from `project-context/3.deliver/release.md`.

Starting with the 1.7.5 cycle, the supported minimum is VS Code `1.100.0` with the
built-in Git extension and Git installed. The maintainer approved retiring
1.90–1.99 support to standardize on separate untracked-file state and checkout
events. The Git API version remains `getAPI(1)`.

## Users

- VS Code users who want graph-based Git history navigation without leaving the editor.
- Users working in branch-heavy or merge-heavy repositories who need fast compare, review, focus, and mutation workflows.
- Maintainers and contributors evolving a published extension with regression control and Marketplace readiness.
- AI agents implementing scoped changes under AAMAD without replacing the existing extension architecture.

## Current Product Shape

- The primary launch point is `View Git Revision Graph` from VS Code Source Control or the Command Palette.
- Guided bug search starts from graph references or single Show Log commits against
  the selected repository's pinned HEAD. A recoverable graph dialog controls manual
  good/bad/skip testing and undo; finishing restores the original revision. Cleanliness
  applies only to that repository, including unsaved editor files. External state
  mismatches pause the search and never reset an unowned native bisect session.
  A temporary visual reference named **Bisect Commit** keeps the current checkout
  visible through graph filters, highlights it and centers each new test step.
  Minimize keeps the graph available with good/bad controls for a ready test
  commit; Expand exposes full controls and recovery. Completion opens the result
  once, while intermediate steps retain compact presentation.
- The revision graph opens as a singleton editor `WebviewPanel`.
- Compare Results and Show Log open as on-demand editor panels while those workflows are active.
- Reference/commit comparisons use the two final revision contents, consistently
  across lists, individual diffs, Unified Diff and patch export. Independent commits
  with equal trees report no differences; merge-base review is not an implicit mode.
- Patch workflows export selected non-merge commits from Show Log, one file per
  commit (native Save dialog for one; folder picker for multiple), or every change in
  Compare Results, regardless of filters/selection. Apply Patch is available only
  on the checked-out local branch's graph menu with a clean chosen repository,
  including unsaved editors; application changes the worktree without staging or
  creating commits. Series imports and detached HEAD application are outside scope.
- Compare Results offers **Revert** for reference-to-worktree comparisons,
  restoring the selected revision's file into the workspace. Comparisons between
  references omit this action; Show Log retains commit-specific file restoration.
- The graph supports scopes for all refs, current branch, `origin/HEAD`, and local branches.
  The `origin/HEAD` scope combines the available `origin/HEAD`, `origin/main`, and
  `origin/master` histories and relevant descendant branches.
- The graph uses one compact automatic projection preserving references and
  structural connectors in loaded history. View does not offer a merge-visibility
  switch; merge/abort workflows and Show Log remain available.
- The graph supports range focus and descendant focus over the currently loaded snapshot. Descendant focus is remembered per repository in the workspace across panel and window reloads, until cleared or replaced by a scope/range choice.
- The graph toolbar offers Advanced Pull with a remote, an editable branch, three tag modes and Prune.
- The graph's Push menu offers Advance Push for the current local branch, including
  branches without an upstream. Users can review the configured remote, edit the
  destination branch, include all tags, and choose whether to update tracking.
  Force is optional, mutually exclusive and confirmed separately.
- Users can compare refs, compare with worktree, open unified diffs, inspect logs, checkout, create branches and tags, publish branches, push/delete tags, pull/push/sync the current branch, merge refs, abort conflicted merges, stash/apply/pop/drop, reset the current branch, restore worktree files, and delete local or supported remote refs.
- The extension preserves native VS Code ergonomics for picks, confirmations, diff editors, Source Control handoff, notifications, and theming.
- Flow Governance can start Feature and Bug branches from a classified package
  source, reusing governed forms and existing source synchronization policies.
  Package creation accepts main, feature or release sources.
- AI assistance is optional and explicitly invoked: Compare Results can generate a bounded review briefing,
  while Flow Governance can improve branch descriptions without replacing normal defaults.

## Product Principles

- Preserve the Source Control-launched editor graph as the single primary graph workspace.
- Prefer the built-in `vscode.git` API for repository state and mutations.
- Keep targeted Git CLI calls for graph/history/textual data that the public API does not expose.
- Preserve multi-repository behavior, empty states, cancellation, and conflict guards.
- Keep user-visible workflows native where VS Code already has strong primitives.
- Keep AI features user-controlled, bounded, cancellable, and advisory; they must not initiate Git mutations.
- Select assisted-authoring prompts and bounded evidence from host-derived workflow context: delivery
  documentation for feature/release work and sensitive-path-filtered code diffs for defects and hotfixes.
- Keep feature slices small enough to verify with deterministic tests plus focused manual smoke paths.
- Promote durable product or architecture learning into `prd.md` or `sad.md`; archive completed feature and release artifacts.

## Published File Opening

The 1.7.6 cycle implements Open File in Compare Results and expanded Show Log
files: current-worktree editing and explicit read-only historical opening.
Additions and deletions expose only existing historical sides; local availability
is checked independently. Comparisons pin revisions before loading their changes.
Graph references/commits additionally offer Open File at Revision… with a
searchable file list pinned to the displayed commit, without checkout. Repository
switching and graph disposal cancel obsolete requests. This behavior was included in the
published 1.7.6 release. See the [build artifact](../2.build/features/1.7.6-open-file.md).

## Scope For Future Evolution

Future work should strengthen the current product rather than introduce a second product shape. Preferred areas are:

- Graph fidelity: commit-centric modeling, projection correctness, layout stability, and better branch/merge readability.
- Review workflows: faster compare, unified diff, Show Log, and file-level inspection flows.
- Assisted authoring: optional improvements to review and governance text while preserving user approval.
- Git workflow safety: clearer confirmations, conflict handling, remote-permission errors, and mutation coordination.
- Performance: activation cost, bounded Git I/O, projection-only refreshes, layout caching, viewport work, and large-repository validation.
- Release quality: deterministic packaging, manual smoke matrices, Marketplace copy, and rollback notes.

## Non-Goals

- Do not replace the extension with a generic AAMAD or multi-agent scaffold.
- Do not reintroduce the removed primary Activity Bar graph or Source Control companion graph view without explicit product approval.
- Do not add dependencies, commands, contribution points, settings, publication steps, or version bumps without explicit approval where required.
- Do not weaken native Git integration, conflict guards, multi-repository behavior, or empty-state handling.
- Do not treat archived feature notes as current requirements.

## Acceptance Criteria For New Work

- User-visible work has a focused artifact in `project-context/2.build/features/` while active.
- Scope, non-goals, acceptance criteria, risks, verification, and manual validation are explicit.
- Changes to commands, menus, views, activation, settings, README, and tests stay aligned.
- Git mutations preserve confirmations, cancellation, conflict guards, and repository selection.
- Graph/webview changes preserve theming, search, minimap, virtualization, focus modes, refresh, repository switching, and empty states unless a scoped change says otherwise.
- Release-bound work updates `project-context/3.deliver/release.md`.
- Completed work is archived or summarized into the active PRD/SAD instead of accumulating as active context.

## Documentation Model

- Active truth: `project-context/1.define/prd.md`, `project-context/1.define/sad.md`, `project-context/1.define/open-questions.md`, `project-context/2.build/features/README.md`, and `project-context/3.deliver/release.md`.
- Evolution roadmap: `project-context/docs/product-evolution-roadmap.md`.
- Historical material: `project-context/archive/`.
- Detailed historical parity analysis remains available in `project-context/docs/revision-graph-parity-plan.md` as a reference, not as an automatically approved implementation scope.

## Sources

- `package.json`
- `README.md`
- `.codex/skills/vscode-extension-developer/SKILL.md`
- `.codex/skills/vscode-extension-developer/references/project-map.md`
- `project-context/docs/product-evolution-roadmap.md`
- `project-context/docs/revision-graph-parity-plan.md`
