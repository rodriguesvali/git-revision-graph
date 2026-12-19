# Changelog

All notable changes to this project will be documented in this file.

## 1.9.1

Publication confirmed by the maintainer on 2026-12-19.

- Route **Advance Push...** with **Include Tags**, **Advanced Pull...** (`Default` and `All` tags), **Fetch...** (`All` tags), and Flow Governance's remote branch publication preflight through VS Code's built-in Git integration (`vscode.git`) so authenticated HTTPS remotes work without terminal credential prompts. Force-push flags stay scoped to the branch, and partial tag push failures are reported clearly after refreshing the graph.

## 1.9.0

Publication confirmed by the maintainer on 2026-12-19.

**Release notes in other languages**

[Čeština](docs/i18n/cs/1.9.0.md) ·
[Deutsch](docs/i18n/de/1.9.0.md) ·
[Español](docs/i18n/es/1.9.0.md) ·
[Français](docs/i18n/fr/1.9.0.md) ·
[Magyar](docs/i18n/hu/1.9.0.md) ·
[Italiano](docs/i18n/it/1.9.0.md) ·
[日本語](docs/i18n/ja/1.9.0.md) ·
[한국어](docs/i18n/ko/1.9.0.md) ·
[Polski](docs/i18n/pl/1.9.0.md) ·
[Português (Brasil)](docs/i18n/pt-br/1.9.0.md) ·
[Русский](docs/i18n/ru/1.9.0.md) ·
[Türkçe](docs/i18n/tr/1.9.0.md) ·
[简体中文](docs/i18n/zh-cn/1.9.0.md) ·
[繁體中文](docs/i18n/zh-tw/1.9.0.md)

- Added **Advance Push...**, **Advanced Pull...**, and **Fetch...** dialogs from the graph's Push, Pull, and Fetch controls. Choose remotes, branches, tag and prune options, confirm consolidated force-push choices, and review destination and tracking before publishing a branch without an upstream or pushing when the upstream branch name differs.

- Redesigned the Flow Governance branch creation and equalization dialogs with native VS Code theming, structured header and footer sections, side-by-side ID and short-name fields for structured branches, aligned descriptions with an inline **Improve with AI** button, and a compact semantic operation preview.

- Isolated the d3-dag layout worker from parent Extension Host debug flags (such as `--inspect-brk`) to prevent 30-second startup timeouts, and restored the asynchronous layout fallback when a worker fails or times out.

## 1.8.0

**Release notes in other languages**

[Čeština](docs/i18n/cs/1.8.0.md) ·
[Deutsch](docs/i18n/de/1.8.0.md) ·
[Español](docs/i18n/es/1.8.0.md) ·
[Français](docs/i18n/fr/1.8.0.md) ·
[Magyar](docs/i18n/hu/1.8.0.md) ·
[Italiano](docs/i18n/it/1.8.0.md) ·
[日本語](docs/i18n/ja/1.8.0.md) ·
[한국어](docs/i18n/ko/1.8.0.md) ·
[Polski](docs/i18n/pl/1.8.0.md) ·
[Português (Brasil)](docs/i18n/pt-br/1.8.0.md) ·
[Русский](docs/i18n/ru/1.8.0.md) ·
[Türkçe](docs/i18n/tr/1.8.0.md) ·
[简体中文](docs/i18n/zh-cn/1.8.0.md) ·
[繁體中文](docs/i18n/zh-tw/1.8.0.md)

- Localize the extension description in the installed manifest, command titles, settings descriptions, and the main graph, Compare Results, Show Log, and Flow Governance interfaces in the 15 display languages listed by VS Code. Use English as the fallback.

- Request AI briefings in the VS Code display language.

- Render Markdown formatting in Compare Results AI briefings.

- Link to translated quick-start guides and release notes from the Marketplace documentation.

## 1.7.9

Publication confirmed by the maintainer on 2026-12-04 and verified in the Marketplace listing.

- Keep internal agent checkpoint commits out of the revision graph and Show All Branches when they are reachable only through checkpoint refs.

## 1.7.8

Publication confirmed by the maintainer on 2026-11-06; the publication timestamp was not supplied.

- Clarify that Save Patch exports the full comparison regardless of filters or selection.

- Clear a Show Log search directly from the no-results message.

- Add accessible Show Log search help with examples and search limits.

- Guide selection of two revisions and offer a direct Compare action in the graph.

- Show clearer progress, commit context and blocking errors in the compact Find Bug controls.

- Explain why Apply Patch is unavailable and how to resolve each reported blocker.

- Minimize the Find Bug dialog when starting a search so the graph remains accessible while testing.

## 1.7.7

Publication confirmed by the maintainer on 2026-11-01; the publication timestamp was not supplied.

### Show Log

- Open the selected branch, tag or remote even when references share a name.
- Keep the selected all-branches history boundary stable if refs change while loading.
- Keep loaded history pages consistent when a branch advances between pages.
- Avoid misleading ancestry lines in filtered Show Log results; clear the filter to restore the graph.
- Include commits from merged branches in the selected branch's history. Enable
  **Show All Branches** to include histories that have not been merged.
- Connect merged branch lines to their common ancestor in the Show Log graph.
- Start **Show All Branches** at the selected reference, hiding entries above it.

## 1.7.6

Publication confirmed by the maintainer on 2026-10-28; the publication timestamp was not supplied.

### Comparisons

- Compare the two selected revision endpoints consistently in the file list,
  individual diffs, Unified Diff and Save Patch. Independently committed branches
  with identical contents no longer list changes from their common ancestor.
- Expand root commits against the correct empty tree in SHA-1 and SHA-256 repositories.
- Compare the selected branch, tag or remote even when references share a name.

### Git Safety

- Require a clean workspace before and after confirmation when overwriting the
  checked-out branch from a remote, preventing a hard reset from discarding local changes.
- Create branches and tags from the selected reference even when another reference
  has the same name.

### Patches

- Suggest readable comparison patch filenames using reference labels, short hashes
  and an incremental suffix; worktree targets are explicit and cancelled saves keep the number.
- Explain how to preserve an exported empty commit when its mailbox is selected in Apply Patch.
- Preserve worktree patch export when a staged new file has subsequently been removed.
- Export non-merge Show Log commits with **Format Patch…**, including multi-selection
  with one numbered `.patch` file per commit in a chosen folder.
- Save every file change in Compare Results with **Save Patch…** beside Unified
  Diff, including binary content and ignoring active filters or row selection.
- Apply one patch from the checked-out branch's graph menu with a clean workspace
  and no unsaved editors. Check applicability and confirm before changing files;
  changes remain unstaged and no commit is created.

### File Opening

- Open a file directly from a graph reference or commit with **Open File at
  Revision…**, using a searchable snapshot file list and a read-only editor.
- Keep the selected commit fixed during browsing and cancel obsolete pickers
  when changing repositories or closing the graph.
- Open current worktree files directly from Compare Results and expanded Show Log
  files, preserving unsaved edits and the existing double-click diff workflow.
- Open explicitly labeled historical versions read-only, with the original path
  for renamed source files and the parent version for deleted Show Log files.
- Disable absent historical sides for additions/deletions and report missing local
  files without creating or restoring them.
- Pin comparison revisions before loading changes so later branch movement does
  not change the historical content opened from the comparison.

## 1.7.5

Publication confirmed by the maintainer on 2026-10-26; the publication date was not supplied.

### Compatibility

- Require VS Code 1.100.0 or newer for the Git API's separate untracked-file state
  and checkout events. VS Code 1.90–1.99 are no longer supported by new updates.

### File Restore

- Show **Revert** in Compare Results for comparisons with the worktree, including
  historical tags; hide and reject restores from comparisons between references.
- Validate the complete restore plan before changing worktree files in Compare
  Results and Show Log, using one resolved commit and exact file paths.
- Recover previous file contents after a failed restore; retain recovery copies
  and report their location if automatic recovery cannot finish.

### Webview Actions

- Reject actions from an earlier repository, graph render, comparison or log source
  before resolving files and references. Deferred graph actions retain their original context.
- Close stale action menus when replacing graph/log state and keep compare file
  identities separate across repositories.

### Graph Refresh

- Remove **Show Merge Commits** from View and use one compact automatic projection,
  preserving referenced commits and structural connections without a separate toggle.
- Load graphs while detached at a tag, keeping tag names separate from current
  branch identity. Show detached/tag context in the title and allow checkout of
  a branch that shares the tag's name.
- Discard late render results and errors after cancellation, including loads that
  ignore the abort signal. Subsequent refreshes can still complete normally.

### Bug Search

- Resolve the selected branch, tag, remote or stash in its own namespace, keeping
  namesake references from changing the search endpoint.
- Recover classifications already applied by Git after an interrupted state save,
  resuming or restoring without recording the same answer twice.
- Verify the native bisect instance as well as its log before changing revisions
  or ending a search, preserving external replacements with identical history.
- Keep recovery context for older saved searches without a verifiable identity;
  offer detaching controls for manual recovery instead of adopting native state.

### Flow Governance

- Remove the redundant enabled-status sentence below the Flow Governance checkbox.

### Maintenance

- Exercise repository isolation, stale actions, restore recovery and panel lifecycle
  through real Extension Host webviews in the minimum/stable test matrix.
- Preserve native webview message delivery in Compare Results and Show Log, and
  support Git API states without the newer separate untracked-files field.

## 1.7.4 - 2026-10-11

### Tooltips

- Wait 1 second before showing custom tooltips in the graph and Show Log.

### Flow Governance

- Start Package branches from main using the existing exact-sync preflight and
  governed creation form.
- Start Feature and Bug branches from a classified package branch, using the
  existing creation forms and source synchronization checks.

### Bug Search

- Revalidate cancelled controls and native bisect ownership before commands and
  checkouts, preserving external Git sessions changed during persistence.
- Use **Minimize** / **Expand** to answer Bug absent or Bug present from the compact
  graph banner during active testing, with progress/error feedback and one-time
  result expansion.
- Refresh visible graph nodes after automatic centering and anchor repeated
  layout updates to Bisect Commit so a step does not require a manual scroll
  gesture to appear.
- Keep the current test revision visible and highlighted as **Bisect Commit**,
  center it on each step and remove the visual marker when the search ends.
- Start a guided Git bisect from any graph reference or single Show Log commit
  against HEAD. Test revisions with Bug absent, Bug present or Cannot test; minimize
  and expand the dialog, undo answers, inspect candidates and return to the
  original branch or detached commit. Require a clean chosen repository, retain
  sessions across reloads and safely detect external Git state changes.

### Show Log

- Search expanded commit files with `change:` to identify files containing matching
  added or removed text. Automatically apply the active commit change search when
  expanding a result; edit or clear the inherited file filter as needed.

## 1.7.3 - 2026-10-04

### Revision Graph

- Size reference context menus to their content and available panel width; wrap
  long names completely so action targets remain readable in narrow editor panes.
- Open reference actions with Shift+F10 or the Menu key; navigate with arrows and
  Home/End, close submenus with Esc, and retain focus through remote-tag updates.

### Compare Results

- Keep search/status filters and valid file selections during briefing updates and
  worktree refreshes within the same comparison; reset them for a new comparison.
- Keep an active status filter visible when its count reaches zero.

### Show Log

- Search changed files with `file:` and added/removed text with `change:`; combine
  literal filters with existing metadata search, within the 2,000-commit scan limit.
- Explain malformed search filters without also showing a misleading no-match message.
- Show one vertically centered loading indicator in the header during initial loads and searches;
  keep pagination feedback at the end of the existing commit list.

### Maintenance

- Open the 1.7.3 development cycle and align package and build metadata.
- Upgrade the development-only `@vscode/vsce` packaging tool to 4.0.0, removing
  the vulnerable `braces` dependency chain.

## 1.7.2 - 2026-09-22

### Revision Graph

- Publish the current branch directly from the toolbar when it has no matching upstream.
  Show a cloud-upload icon, switch to Push after publication, and hide force-push options
  while publication is needed.
- Remember Focus Descendants per repository when reopening the graph or reloading the window.
  Clearing the focus, changing scope or selecting Focus Range removes the saved focus.
- Disable Center on HEAD with an explanatory tooltip when filters exclude HEAD from the graph.
  Restore the action when HEAD returns, including when its node is outside the rendered viewport.

### Maintenance

- Update the development-only `js-yaml` lockfile entry to 4.3.2.

## 1.7.1 - 2026-09-07

### Flow Governance

- Preview branch creation and equalization with a highlighted branch name, source/base, checkout,
  merge direction and publication behavior. Expand details to read full names and validation scope.
- Check names against configured patterns and known local/remote-tracking branches before submission,
  including case-only conflicts. Show compatible examples and offer Retry preview after temporary failures.
- Keep previews stable during typing, improve name alignment, widen forms, and let descriptions use
  the full width when the AI action is hidden.
- Preserve form input during processing and after recoverable failures. Prevent duplicate submissions
  and recreation after partial completion; finish forms correctly after optional publication cancellation
  and repository refreshes. Confirm upstream state before reporting successful publication.
- Keep keyboard focus within forms, skip hidden/disabled controls, and restore a usable control on close.
- Reflect toggle activation only after saving the repository configuration. Show saving feedback,
  recover after write failures, and retain completion across same-repository refreshes.
- Show configuration status and diagnostics in View, with repository-scoped Open Configuration that
  remains reliable during refreshes.

### Maintenance

- Update development dependency lockfile entries for `fast-uri` to 3.1.7 and `qs` to 6.16.0.

## 1.7.0 - 2026-09-04

### Revision Graph

- Show operation-specific processing feedback after confirmation while publishing, pulling, pushing,
  synchronizing, checking out, creating or overwriting branches, merging, resetting, managing
  workspace-affecting stashes, and deleting remote branches. Fast local-only deletions and stash
  drops remain immediate without a processing overlay.
- Use the same host-owned processing lifecycle for remote tag actions, repository Fetch, Flow
  Governance remote checks, and equalization preparation, replacing their separate legacy adapters.
  Keep that feedback owned by the latest visible operation so a stale completion cannot dismiss a
  newer action or graph refresh; equalization prompts now finish before its mutation overlay begins.

### Show Log

- Show processing feedback while checkout, branch creation or overwrite, reset, merge, and
  cherry-pick operations run, and always clear it after success or failure.
- Vertically center commit text in compact rows by reserving the secondary grid track only for
  expanded file details, while keeping expanded graph lines continuous through the final file row.
- Lead commit rows directly with the message by removing the short-hash prefix; hash details and
  copy actions remain available from the tooltip and context actions.

## 1.6.9 - 2026-08-25

### Revision Graph

- Show subtle progress while `Push Tag to Remote` and `Delete Remote Tag` run, including native
  confirmation and error dialogs, without reloading the graph or hiding the local tag.
- Keep repository actions and zoom controls as independent responsive groups. Align the graph,
  floating search, and subtle progress surfaces with the toolbar's measured height as its rows wrap,
  and render the reset-zoom glyph with the active workbench theme color.
- Keep reference context-menu actions reachable in short editor panels through contained scrolling.
  Group clipboard and creation actions under focused `Copy` and `Create` submenus, and show
  `Clear Selection` only for an active two-reference comparison.

## 1.6.8 - 2026-08-23

### Marketplace

- Redesign the Marketplace Overview around a concise product narrative, an inline VP8/WebM demo,
  branded poster, and focused screenshots for Revision Graph, Compare Results, and Show Log. Move
  contributor setup and verification guidance to `CONTRIBUTING.md`.

### Revision Graph

- Keep the graph interactive while Fetch, Pull, and Push run and refresh repository state. Fetch
  avoids a competing rebuild, while Push reuses the loaded graph snapshot when safe and retains
  the existing full-refresh fallback.

### Show Log

- Open Show Log on the exact branch selected in the revision graph instead of initially mixing in
  other branch histories. `Show All Branches` remains available as an explicit option.
- Reveal complete long branch, tag, and remote-reference names in the commit tooltip while keeping
  reference badges compact in the commit list.
- Use compact single-line rows for commits without references. File, insertion, and deletion totals
  remain available in the commit tooltip.

## 1.6.7 - 2026-08-15

- Marketplace publication was confirmed complete by the maintainer on 2026-08-15. Exact
  publication timestamp, VSIX inspection, clean-profile installation, and installed-version
  evidence were not supplied.

### Flow Governance

- Keep the `Flow Governance` option visible and derive its state exclusively from the configured
  repository file. A missing file now means disabled; enabling creates the default configuration
  and opens it in the editor for review.
- Preserve supported and future configuration fields when updating an existing file, while
  retaining path-escape, symbolic-link, hard-link, replacement-race, size, and JSON safeguards.
- Remove `Promotion PR Context`, its review dialog, generated Pull Request content, provider browser
  handoff, and Pull Request-only AI context. Branch creation, descriptions, equalization, hosted
  commit links, and repository-native Pull Request workflows remain available.

### Revision Graph

- Add a `Layout` selector with `Automatic`, `Balanced`, `Faster`, and `Wide Graph` strategies.
  Automatic mode identifies its selected adaptive profile, while manual changes reuse the loaded
  Git snapshot and maintain separate layout-cache identities.
- Replace the persistent Find field with a compact, floating search panel opened from the toolbar
  or with `Ctrl+F`/`Cmd+F`. Active queries and result position remain available when the panel is
  closed, reducing toolbar wrapping in narrow editors.

### Show Log

- Refine commit markers so the first outgoing commit is hollow at rest, regular commits gain a
  centered outer ring on hover, and merge commits use a centered highlighted core with symmetric
  hover expansion.

## 1.6.6 - 2026-08-10

### Flow Governance

- Keep Pull Request remote validation before opening the form and avoid repeating it when opening
  the browser handoff.
- Clarify that Azure DevOps preselects branches only, and provide explicit copying of the generated
  Pull Request title and description.
- Centralize delayed hover actions used by reference tooltips and Flow Governance submenus while
  retaining their established opening and closing delays.

### Compare Results

- Remove the redundant Actions column and per-row action button; all item operations remain
  available through the existing keyboard-accessible context menu.

## 1.6.5 - 2026-08-09

### Flow Governance

- Add GitLab.com SSH alias support, CodeCommit GovCloud browser destinations, and safe guidance for
  regionless `codecommit://` helper remotes.
- Allow package and task branches to start from a classified release and return through a guarded
  Pull Request to that exact persisted release target.
- Require synchronized remote targets for every package promotion.
- Improve Pull Request handoff with destination-neutral wording, readiness labels, provider-aware
  instructions, manual-provider source/target copying, and duplicate-open protection.

## 1.6.4 - 2026-08-08

### Performance

- Load merge analysis, Flow Governance state, and local branch descriptions concurrently while
  assembling the ready revision-graph state.
- Skip branch-target and Pull Request readiness Git queries when Flow Governance is disabled.
- Reuse one idle layout worker across sequential cache misses while preserving parallel workers,
  per-request ownership, cancellation, timeout recovery, and extension-host disposal.
- Deliver repository status-only changes as a small scene-bound delta so worktree, conflict, pull,
  and push state refresh without resending or rebuilding the graph scene.
- Count visible nodes for adaptive history limits without constructing and discarding a complete
  projected graph with filtered node payloads, compressed edges, and hidden-path routes.
- Reuse one runtime-protected canonical layout snapshot across cache hits instead of repeatedly
  cloning every position, route, and route point, while retaining a defensive copy when restoring
  persisted cache data.

### Flow Governance

- Fix Azure DevOps Services Pull Request handoff to use short source and target branch names so the
  portal preselects the intended branches, and show guidance when VS Code cannot open the browser.

### Maintenance

- Update `d3-dag` from `1.2.1` to `1.2.2` for upstream graph and layout correctness fixes while
  preserving the existing Sugiyama operators, adaptive profiles, worker bootstrap, and layout cache
  identity.

## 1.6.3 - 2026-08-01

### Flow Governance

- Start a new package from an exactly synchronized feature branch, retain that feature as the
  promotion target, and prepare one guarded package-to-feature Pull Request after consolidated
  validation.

### AI Assistance

- Guide branch descriptions, Pull Request titles and descriptions, and Compare Results briefings
  toward simple language, cohesive ideas, and logical organization while retaining existing factual
  and safety guardrails.

### Show Log

- Enable `Show All Branches` by default when opening a target history while keeping the scope toggle
  available.
- Create and check out an editable, suggested local branch from an exact loaded commit, or create a
  validated local tag from it, through the single-commit context menu, and show the new reference
  immediately in the existing Show Log panel.
- Keep expanded changed-file rows compact and consistently spaced for commits with any number of
  artifacts, without intrinsic SVG height creating proportional blank areas.

### Revision Graph

- Delay custom reference and Show Log commit tooltips by 500 ms, cancel pending tooltips when the
  pointer leaves, and dismiss them before opening a context menu.
- Keep `Focus Descendants` responsive on non-root revisions in large, merge-heavy histories by
  bounding projected-edge traversal to the focused scope and reusing shared ancestry results.
- Avoid rebuilding graph-wide topology caches during virtual scrolling and zooming; rebuild them
  only when a new scene state arrives.
- Avoid regenerating full minimap markup and reapplying search highlights during virtual viewport
  commits; scrolling retains the lightweight minimap viewport update.
- Collect rendered DOM element caches once during the first ready scene render, after the virtual
  commit, without repeating the scan in the outer scene lifecycle.
- Index virtual nodes and edges by balanced vertical intervals so long edges are stored once instead
  of being copied into every intermediate viewport bucket.

## 1.6.2 - 2026-08-01

### Flow Governance

- Start a new feature from a classified release branch with the same guarded source
  synchronization and creation workflow used for existing Flow Governance starts.
- Let ordered ASCII case pairs in Flow patterns recognize both spellings while the first letter
  defines the canonical spelling used by governed branch creation, configured equalization names,
  and legacy sync-target inference.
- Block exact and case-only local or remote-tracking branch collisions before governed creation for
  consistent behavior on case-sensitive and case-insensitive filesystems.

## 1.6.1 - 2026-07-29

### Release Preparation

- Prepared the `1.6.1` patch for reliability, security hardening, and user-experience corrections
  identified during the post-`1.6.0` system review.
- Aligned package and lockfile version metadata to the published `1.6.1` version.

### Flow Governance

- Bound repository flow-file reads, JSON depth, configuration collections, paths, branch names, and
  classification-pattern lengths before applying repository-controlled input.
- Reject backreferences, excessive or oversized repetitions, adjacent potentially overlapping
  repetitions, and nested or ambiguous repeated regex groups through one shared validation boundary
  used by normalization, classification, and governed branch naming.
- Bind repository-config updates to the validated file descriptor, reject symbolic-link, hard-link,
  ancestor, and replacement races, and leave replacement or external targets unchanged when
  persistence cannot be proven safe.

### Compare Results

- Keep asynchronous comparisons owned by the latest repository-bound request so stale completions,
  empty states, loading cleanup, and errors cannot replace a newer comparison or cross repository
  boundaries.
- Aggregate large untracked worktree diffs through a private alternate Git index with bounded input,
  output, temporary-state cleanup, cancellation, real-index isolation, and a batched fallback for
  older Git versions.

### AI Assistance

- Match the compact Compare Results AI action to the theme-adaptive, borderless Flow Governance form
  styling.
- Turn active Compare Results and Flow Governance AI actions into accessible stop controls so users
  can cancel the exact in-flight request; cancelled briefing regeneration restores the previous
  ready result and late provider output remains ignored. Compare Results explicitly reflects SVG
  `hidden` attributes so the sparkle reliably changes to stop while generation is active.
- Enable the description AI action in `Start New Feature`, `Start New Task`, `Start New Bug`, and
  `Start New Hot Fix` after their required fields are complete, with kind-specific prompts,
  governed-source authorization, and exact cancellation/result routing.

### Show Log

- Identify filtered searches that stop at the 2,000-commit scan ceiling and clearly label partial
  results or scoped empty results instead of implying that older unsearched commits do not match.

### Git Execution

- Escalate timed-out or cancelled Unix Git process groups from graceful termination to forced
  cleanup after a bounded grace period when the original process remains unresponsive.

## 1.6.0 - 2026-07-27

### Notifications

- Present every error as a native modal dialog, including generic Git, Revision Graph, Compare
  Results, and Show Log failures that previously used transient toasts.
- Present description-persistence warnings modally before equalization or governed branch creation
  continues.
- Keep Flow Governance submenu actions open while the pointer crosses from the parent context menu,
  including left-opening menus near the viewport edge.
- Show the existing blocking `Fetching remotes...` loading dialog during automatic Flow Governance
  remote probes and fetches, including feature targets cached as `not-ahead` or inconclusive, and
  clear it before subsequent confirmations, failures, or forms.

### Remote Hosting

- Added Azure DevOps Services support for opening commits and Flow Governance Pull Request creation
  pages from current HTTPS and SSH remotes, including recognized legacy `visualstudio.com` URLs.
- Consolidated GitHub and Azure DevOps remote parsing behind a credential-free shared resolver and
  changed commit and Pull Request webview actions to provider-neutral labels.
- Replaced provider conditionals with an ordered hosted-Git adapter registry and added GitLab.com,
  AWS CodeCommit, and Google Secure Source Manager remote recognition without adding credentials,
  provider APIs, settings, or runtime dependencies.
- Added exact GitLab.com and CodeCommit commit destinations, prefilled GitLab Merge Request handoff,
  and conservative CodeCommit/Secure Source Manager Pull Request navigation where official portal
  documentation does not expose stable branch-prefill routes.
- Preserved the existing GitHub URL handoff and Flow Governance publication, divergence,
  synchronization, and ancestry guards without adding provider authentication or API dependencies.

### Flow Governance

- Added an optional Flow Governance metadata overlay for branch classification and branch-kind
  badges in the revision graph webview.
- Replaced textual branch-kind abbreviations with compact Codicon glyphs using quiet,
  theme-adaptive tonal badges in graph cards and reference tooltips, with full accessible
  branch-kind labels.
- Added repository flow-file resolution with fallback VS Code settings, invalid-config diagnostics,
  and safe handling that does not alter Git history, refs, projection edges, or existing workflows.
- Added `Create Flow Governance Config` to create the repository `.git-revision-graph-flow.json`
  template after confirmation, with repository-relative path validation and existing-file
  protection.
- Added tests for Flow Governance config normalization, classification, view-state serialization,
  message validation/authorization, webview rendering, and config-file creation.
- Added release promotion ancestry validation, GitHub/Azure DevOps Pull Request context/URL handoff, and a confirmed
  local `sync/*` equalization assistant that never pushes automatically.
- Added a first-position `Flow Governance` submenu on classified refs. `Start New Release` and
  `Start New Feature` now share a name/description form and create local branches from `main`
  using the configured release or feature pattern.
- Added a host-side synchronization gate before the `Start New Release` form. A current `main`
  that is ahead, behind, or divergent must be synchronized after explicit confirmation; canceling
  or failing synchronization leaves the form closed and prevents release creation from stale code.
- Extended the synchronization gate to `Start New Feature` and made both workflows fetch the
  tracked upstream before evaluating ahead/behind; fetch failures now fail closed before the form.
- Extended fetch-first source preflight to hotfix, task, and bug creation. Main-based workflows
  require exact synchronization; task and bug allow ahead-only sources without pushing, confirm
  behind-only synchronization, and block divergent sources for manual reconciliation.
- Task branches created through Flow Governance now retain their source feature and expose
  `Promotion PR Context` only for that mapped target. The handoff fetches and verifies the feature,
  checks task commits ahead, and reuses confirmed publish/push with post-push revalidation.
- Bug branches now retain their source feature or release and expose `Promotion PR Context` only
  for that mapped target, using the same guarded target and source-publication preflight.
- Governed branch creation now checks untracked source branches on a configured remote. Missing
  sources offer `Publish and Continue`, establish upstream tracking through a normal push, and are
  revalidated before the branch form opens; repositories without remotes retain local-only creation.
- Added a fetch-first target preflight for `feature -> release` Pull Request handoff. The selected
  local release must match its remote tip before commits-ahead and source-publication checks; stale
  or divergent targets fail closed without pull, merge, equalization, or target push.
- Feature promotion context now always requires an explicit target release selection, even when
  only one release is active; the selection triggers the remote fetch and opening the form does not.
- Equalization sync branches now persist the release or feature from which they were created and
  expose `Promotion PR Context` only for that target after the merge is completed. The host blocks
  alternate targets and merge-in-progress handoff, including after conflicts are resolved but
  before the merge commit. Existing sync branches without metadata recover the submenu only when
  their deterministic name identifies one unambiguous release or feature.
- Equalization now fetches and verifies both its target and selected origin before creating the
  local `sync/*` branch. Ahead-only local work is preserved without an automatic push, behind-only
  branches can be fast-forwarded after confirmation, and divergence or fetch failure blocks the
  operation before branch creation or merge.
- Changed the blocking Flow Governance unavailable warning to a native modal dialog, including
  when the repository flow file is deleted while previously loaded graph metadata is still visible.
- Changed concurrent-operation feedback in Flow Governance branch, equalization, and Pull Request
  workflows from transient toasts to the shared awaited modal warning.
- Made `Description` mandatory when starting release, feature, task, bug, or hotfix branches,
  with matching validation in the webview and extension host.
- Added optional, field-level AI improvement for editable Pull Request and new-release text.
  Delivery and release PRs use bounded project-document changes; bug, hotfix, and synchronization
  PRs use bounded code diffs after sensitive paths are excluded. Context-specific prompts retain
  explicit user control and adapt optional context to the available model token window.
- Simplified `Promotion PR Context` by removing the per-field copy actions and widening its
  responsive dialog from 560 px to 728 px while preserving editable fields and AI actions.
- Expanded reference cards using their branch-name length plus reserved badge space, keeping
  longer governed branch names visible while retaining ellipsis for exceptional names.
- Added `Start New Task` to the Flow Governance submenu for feature branches. Its shared form
  combines the required Dev Task number and short name, applies `patterns.task`, and creates the
  local task branch from the selected feature without pushing.
- Extended the interactive reference tooltip with Flow Governance badges while preserving the
  full ref name, optional Git branch description, commit details, on-demand change statistics,
  hash copying, and supported GitHub or Azure DevOps commit opening.

## 1.5.9

### Release Preparation

- Opened the `1.5.9` cosmetic-improvement cycle on top of the published `1.5.8` baseline.
- Version metadata is `1.5.9` in `package.json` and `package-lock.json`.
- Automated verification passed with `npm run build`, 533 tests through `npm test`, and
  `git diff --check`.
- VSIX packaging and Marketplace publication were confirmed by the maintainer on 2026-07-09.

### UX Improvements

- Replaced the browser-native multi-reference tooltip with a compact tooltip for the hovered or
  focused reference, including its neutral reference kind, full name, optional local Git branch
  description, commit subject, short hash, author, and date.
- Kept Flow Governance branch-kind badges out of the `1.5.9` tooltip while reusing the cosmetic
  presentation established by baseline `6f3342a90618586b429bc41114231c3bfc0fd9c6`.
- Added keyboard focus and selection support to individual references in graph cards.
- Made reference details interactive with delayed dismissal, on-demand cached change statistics,
  commit-hash copying, and GitHub commit opening when a supported remote is configured.
- Aligned Show Log reference badges and commit tooltips with the graph card visual language,
  including kind icons, matching mixed graph-card colors, compact hash actions, and the same
  tooltip date formatting.
- Corrected slash-containing local branch decorations such as `feature/teste03` and
  `task/1-new-task` so they render with branch styling rather than remote styling.
- Fixed Show Log incremental paging so toolbar controls such as `Show All Branches` are re-enabled
  after the next page finishes loading.

### Code Quality

- Extracted shared webview display helpers for tooltip dates and copy-hash icon actions.
- Made lazy tooltip change-stat loading abort-aware across repository and view lifecycle changes.
- Extracted the reference-tooltip runtime into a dedicated webview script segment and tightened
  related coverage.

## 1.5.8

### Release Preparation

- Opened the `1.5.8` development cycle on top of the published `1.5.7` baseline to improve the
  visibility of messages that explain why a requested Git operation was blocked.
- Version metadata is `1.5.8` in `package.json` and `package-lock.json`.
- Automated verification passed with `npm run build`, 526 tests through `npm test`, and
  `git diff --check`.
- VSIX packaging and Marketplace publication were confirmed by the maintainer on 2026-07-03.

### UX Improvements

- Present operation-blocking precondition warnings as modal messages so conflict, dirty-workspace,
  missing-current-branch, invalid-target, and concurrent-operation guards cannot disappear as
  transient toasts.
- Preserve existing modal destructive confirmations and keep success feedback and benign no-op
  states non-modal.
- Centralized the concurrent-repository-operation warning so the revision graph, Show Log, Compare
  Results, and command entrypoints consistently present and await the same modal message.
- Replaced the hidden toolbar long-press affordances with explicit split buttons: `Push` keeps a
  normal-push primary action with force options in the menu, and `Reload` keeps a normal reload
  primary action with the empty-cache reload in the menu.
- Exposed `Reset to this` from visible non-HEAD graph references while still resetting by the
  selected commit hash after confirmation.
- Improved Show Log and Compare Results hover contrast for dark themes, including clearer row
  feedback and a shared rounded context-menu item highlight across graph, Show Log, and Compare
  Results menus.
- Replaced the ambiguous reset-zoom glyph with a compact `1:1` actual-size icon while preserving
  its behavior, tooltip, accessible label, and `Alt+0` shortcut.

### Code Clean

- Removed the unreachable workspace-reset protocol, workflow, Git implementation, and tests left
  behind after the graph menu actions were removed in `1.5.7`; commit-level reset remains intact.
- Removed the legacy side-bar revision graph provider and unused reference-presentation and message-
  validation helpers.
- Excluded internal scripts and Graphify configuration from the packaged extension.
- Removed the legacy `context-menu-button` hook from production webviews so `context-menu-item` is
  the single menu-item class.

## 1.5.7

### Release Preparation

- Closed the `1.5.7` development scope with three focused revision graph UX improvements.
- Version metadata is `1.5.7` in `package.json` and `package-lock.json`.
- Automated verification passed with `npm run build`, 528 tests through `npm test`, and
  `git diff --check`.
- VSIX packaging and Marketplace publication were confirmed by the maintainer on 2026-07-03.

### UX Improvements

- Removed `Reset Workspace to HEAD` and `Reset Workspace and Remove Untracked Files` from the
  graph context menu while preserving commit-level `Reset to this` workflows.
- Changed the graph toolbar `Push` action so a short click performs a normal push and a 500 ms
  press opens force-with-lease and force push options below the button.
- Replaced the ambiguous reset-zoom glyph with a compact `1:1` actual-size icon while preserving
  its behavior, tooltip, accessible label, and `Alt+0` shortcut.

## 1.5.6

### Release Preparation

- Prepared an architecture risk-reduction patch after the published `1.5.5` package.
- Version metadata is `1.5.6` in `package.json` and `package-lock.json`.
- Automated verification passed with `npm run build`, 528 tests through `npm test`, and
  `git diff --check`.
- Manual Extension Development Host validation was confirmed complete by the maintainer on
  2026-07-01.
- VSIX packaging and Marketplace publication were confirmed complete by the maintainer on
  2026-07-01.

### Reliability & Maintainability

- Split native workbench reference-action services into smaller adapter modules while preserving
  the existing factory, commands, prompts, confirmations, and user-facing Git workflows.
- Narrowed selected reference-action workflow dependencies so tests and future changes can target
  only the service capabilities each workflow uses.
- Separated revision graph webview payload validation from state and current-repository
  authorization rules, keeping malformed and stale webview messages bounded.
- Extracted revision graph repository lifecycle and refresh coordination from the controller so
  repository selection, repository-state signatures, follow-up refresh suppression, and
  current-repository refresh requests are covered in a focused module.
- Extracted revision graph type boundaries for graph-domain, revision-log, scene/layout, and
  serializable webview contracts, removing the graph parsing and webview/shared import cycles.

### Quality

- Added targeted regression coverage for revision graph repository lifecycle behavior, type
  boundary import cycles, and mixed branch/merge/tag/remote/stash projection continuity.
- Added a fixed Extension Development Host smoke matrix for future release-candidate validation.

## 1.5.5

### Release Preparation

- Opened the `1.5.5` development cycle after maintainer confirmation that `1.5.4` was launched.
- Version metadata is `1.5.5` in `package.json` and `package-lock.json`.
- Opening verification passed with `npm run build`, 514 tests through `npm test`, and
  `git diff --check`.
- Implementation verification passed with `npm run build` and 522 tests through `npm test`.
- Manual Extension Development Host validation was confirmed complete by the maintainer on
  2026-06-30.

### Added

- Added `Focus Descendants` to let users select one visible revision and temporarily narrow the
  graph to that anchor and every loaded reference and structural path that descends from it.
- Reused the loaded graph snapshot, existing major-operations projection, layout pipeline, and
  virtualized webview while providing a removable active-focus indicator.
- Kept Focus Descendants and Focus Range mutually exclusive, clear either focus on main scope
  changes, and preserve the current valid scene when a requested descendant anchor is stale.

## 1.5.4

### Release Preparation

- Closed the `1.5.4` scope after the published `1.5.3` package with one graph-navigation
  feature and one remote-error UX safety correction.
- Version metadata is `1.5.4` in `package.json` and `package-lock.json`; Marketplace publication
  was confirmed by the maintainer on 2026-06-30 while opening `1.5.5`.
- Final local verification passed with `npm run build`, 514 tests through `npm test`, and
  `git diff --check`.

### Added

- Added `Focus Range` to the two-revision graph context menu so users can temporarily narrow
  the graph to a selected `base..compare` path and clear the range from the graph toolbar.
- Added a state-aware Focus Range indicator and context action: active endpoints remain visible
  at the end of the toolbar, a different pair reads `Update Focus Range`, and the redundant
  action is omitted for the already-active pair.

### UX Fixes

- Show remote permission and protected-branch failures as modal errors instead of transient
  toasts when they block current-branch sync, current-branch push, branch publish, tag push,
  remote tag delete, or remote branch delete.
- Close revision graph processing feedback before displaying those blocking error dialogs.
- Preserve nonblocking notification behavior for ordinary sync and pull failures so graph
  action/loading state still clears quickly.

## 1.5.3

### Release Preparation

- Prepared a UX patch after the published `1.5.2` package.
- Version metadata is `1.5.3` in `package.json` and `package-lock.json` after maintainer approval.
- Local verification passed with `npm run build`, `npm test`, and `git diff --check`; VSIX packaging and Marketplace publication remain pending explicit maintainer approval.

### UX Fixes

- Open Compare Results immediately with a centered `Loading results...` dialog while large ref-to-ref or ref-to-worktree comparisons are still loading.
- Restore the previous Compare Results state, or close the panel when there was no previous state, if compare loading ends with no differences or a blocking error.
- Show `Generating Diff...` feedback and disable duplicate clicks while Compare Results `Unified Diff` generation is in flight.
- Show blocking compare and unified diff failures, including output-limit errors, as modal dialogs instead of transient toasts.

## 1.5.2

### Release Preparation

- Closed a narrow CI hotfix after the published `1.5.1` package exposed a Windows-only test command failure.
- Version metadata is `1.5.2` in `package.json` and `package-lock.json`; the Node 20 GitHub Actions matrix passed on Ubuntu, Windows, and macOS before closure.
- Marketplace publication was confirmed by the maintainer on 2026-06-28.

### CI Fixes

- Replaced the shell-expanded `out-test/test/*.test.js` argument with a dependency-free Node runner that enumerates compiled `.test.js` entrypoints consistently on Linux, Windows, and macOS.
- Added manifest regression coverage that keeps the full test script on the cross-platform runner and rejects reintroduction of the shell glob.
- Hardened Windows test portability by normalizing repository-relative Git paths, using shell-free Node fake Git fixtures, awaiting Windows process-tree termination, and disabling fixture-local `core.autocrlf` where content is asserted.

## 1.5.1

### Release Preparation

- Prepared a documentation-only patch so the Marketplace package includes the complete `1.5.0` reliability, safety, and merge-conflict release notes.
- Runtime behavior is unchanged from `1.5.0`; package metadata is `1.5.1` and Marketplace publication was confirmed by the maintainer on 2026-06-28.

## 1.5.0

### Release Preparation

- Opened the `1.5.0` cycle as a reliability and safety release after maintainer confirmation that `1.4.0` was published to the Marketplace.
- Version metadata is `1.5.0` in `package.json` and `package-lock.json`; automated verification and the final Extension Development Host smoke test completed before publication.
- Marketplace publication was confirmed by the maintainer on 2026-06-28.

### Reliability & Safety

- Added per-repository mutation coordination with stale-operation invalidation and post-prompt Git revalidation across graph, command, Compare Results, and Show Log mutations.
- Contained asynchronous webview handler failures and invalidated repository-dependent Compare Results and Show Log panels when repositories close.
- Reworked file restore around targeted `git restore`, constrained direct removal, and symlink-ancestor validation so tracked type and executable metadata are preserved.
- Added bounded Git execution profiles, process-tree termination, NUL-safe history parsing, bounded layout-worker recovery, and explicit ref-content failures.
- Added deterministic Git fixtures and graph benchmarks plus a read-only Node.js 20 verification matrix for Ubuntu, Windows, and macOS.
- Replaced the easy-to-miss merge-conflict error notification with a native modal dialog, refreshed conflict state before waiting for dismissal, and kept the per-repository mutation guard active until the user acknowledges the conflict.

## 1.4.0

### Release Preparation

- Opened the `1.4.0` cycle as the next minor release after the published `1.3.0` release.
- Version metadata is `1.4.0` in the published release; release scope was frozen to the implemented Compare Results unified diff improvement.
- Extension Development Host validation, VSIX packaging, clean-profile installation, and Marketplace publication were confirmed complete by the maintainer on 2026-06-27.

### Improvements

- Added a `Unified Diff` button to the `Compare Results` editor panel for ref-to-ref and ref-to-worktree comparisons, including staged, unstaged, and untracked worktree changes.
- Refresh the active ref-to-worktree comparison before generating its unified diff so newly added or removed untracked files do not use stale panel state.

## 1.3.0

### Release Preparation

- Opened the `1.3.0` cycle as a graph layout performance and readability release after the `1.2.0` implementation baseline.
- Version metadata is bumped to `1.3.0` in `package.json` and `package-lock.json`; VSIX packaging and Marketplace publication remain pending explicit maintainer approval.

### Performance & Readability

- Added adaptive d3-dag Sugiyama layout profiles so normal graphs keep the balanced layout while large or very wide projected graphs use faster decross strategies.
- Preserved d3-dag Sugiyama edge route points through layout, worker, cache, scene, and webview rendering paths so merge-heavy and fan-out graph edges can render with clearer routed geometry.
- Kept endpoint-based edge fallback for missing, invalid, stale, or manually drag-adjusted route data.
- Bumped the layout cache namespace to `d3-dag-sugiyama-v4` for the new adaptive and route-preserving layout result shape.

## 1.2.0

### Release Preparation

- Opened the `1.2.0` cycle as a performance-focused minor release after the `1.1.0` implementation baseline.
- Version metadata is bumped to `1.2.0` in `package.json` and `package-lock.json`; implementation, VSIX packaging, and Marketplace publication remain pending explicit maintainer approval.
- Established initial performance priorities around activation cost, VSIX composition, graph refresh/loading work, viewport rendering, Git process fan-out, and Show Log updates.
- Approved the next runtime performance backlog: projection-only refresh with snapshot reuse, request-scoped ref reuse, reduced Git ancestry process fan-out, indexed graph virtualization, and incremental Show Log updates.

### Performance

- Removed unconditional `onStartupFinished` activation so the extension remains dormant until one of its contributed commands is invoked.
- Removed the obsolete side-bar graph visibility context reset from activation.
- Made production builds deterministic by clearing `out/` before TypeScript compilation.
- Excluded source maps recursively from the packaged VSIX while keeping them available in local builds.
- Added regression coverage that rejects compiled JavaScript without a matching TypeScript source.
- Added projection-only revision graph refreshes that reuse the last applied snapshot for compatible projection option changes and fall back to full rebuilds when Git history inputs change.
- Reused repository refs within a single revision graph load so snapshot decoration parsing and repository overlay construction no longer issue duplicate ref reads.
- Reduced Git process fan-out for merge-blocked analysis by replacing per-ref unresolved ancestry checks with batched merged-ref discovery.
- Indexed virtual graph rendering by scene ranges so scroll and zoom frames inspect nearby node and edge candidates instead of scanning the full scene.
- Let failed current-branch sync actions clear their loading state without waiting for the user to close the Git error notification.
- Added incremental Show Log append updates so repeated `loadMore` paging sends and inserts only the newly loaded commits.

### Polish

- Added `Copy Hash` to the Show Log single-commit context menu and shortened graph/Show Log copy labels such as `Copy Hash` and `Copy Ref Name`.

## 1.1.0

### Release Preparation

- Opened the `1.1.0` cycle as the next minor release after the completed `1.0.1` release.
- Version bump to `1.1.0` has been applied in `package.json` and `package-lock.json`; launch items, VSIX packaging, and Marketplace publication remain pending maintainer approval.
- Removed an unused runtime dependency and pinned VS Code API types to the `1.90.0` engine baseline for release hygiene.

### Fixes

- Restored the Show Log `Compare` context action when exactly two commits are selected, while keeping larger multi-selections focused on `Cherry Pick`.
- Hardened revision graph dragging so pan mode clears when mouse release is missed or the webview loses focus.
- Stopped ordinary workspace changes from repeatedly triggering full revision graph reloads while the graph panel is open.

### Improvements

- Allowed `Create New Branch` to match VS Code Source Control by creating and checking out a new branch with ordinary workspace changes, while still blocking unresolved conflicts.
- Allowed checkout and current-branch pull to match VS Code Source Control by running with ordinary workspace changes, while still blocking unresolved conflicts.
- Added a long-press `Reload Revision Graph` option to reload with an empty layout cache.

## 1.0.1

### Release Preparation

- Opened the `1.0.1` cycle as a narrow hotfix release after the published `1.0.0` release.
- Version bump to `1.0.1` has been applied in `package.json` and `package-lock.json`; release artifacts are ready for maintainer VSIX packaging and Marketplace publication.

### Fixes

- Fixed current-branch force push and force-with-lease push so they use the built-in VS Code Git API force parameter instead of a direct non-interactive Git CLI push that can fail with credential prompts disabled.
- Fixed current-branch pull failures so the revision graph clears `Pulling current branch...` loading feedback as soon as the pull action returns, without waiting for the user to close the error message.

## 1.0.0

### Release Preparation

- Opened the `1.0.0` cycle as a small polish release after the published `0.0.39` hardening release.
- Version bump to `1.0.0` has been applied in `package.json` and `package-lock.json`; VSIX packaging and Marketplace publication are complete.

### Polish

- Prevented the current-branch `Push` toolbar action from blocking the graph with loading feedback before the user chooses a push mode.
- Prevented a canceled current-branch push from showing success feedback or reloading the graph when no remote update occurred.
- Added a default-off `Show Merge Commits` view option so the graph can hide unreferenced merge commits for a cleaner default presentation.
- Added a destructive confirmation before remote checkout can overwrite an existing local branch via `Override branch if exists`.
- Extended the Show Log compact graph line for expanded commits with references or stats so changed-file rows do not leave a visual gap.
- Improved Show Log comparison selection styling with matching full-row emphasis, a single `Base` role badge, and `Ctrl` + left-click-only selection so plain clicks only expand commits.
- Added a Show Log commit context action to copy loaded reference names from commits that have refs.
- Added Show Log multi-select cherry-pick support with a Cherry Pick-only context menu whenever multiple selected commits are targeted, plus guarded skip/abort paths when Git stops on an empty or already-running cherry-pick.

## 0.0.39

### Reliability & Maintainability

- Refined revision graph orchestration, fetch handling, current `HEAD` actions, reference workflows, and repository selection into smaller behavior-preserving units.
- Split revision graph backend responsibilities across narrower log, diff/detail, merge-analysis, snapshot, and cache boundaries.
- Reduced Compare Results and Show Log presenter coupling by moving message dispatch, state mapping, clipboard, restore, reset, remote-commit, compare, file-action, and refresh policies into focused helpers.
- Hardened webview host boundaries with explicit script-only options, denied local resource roots, and shared nonce/CSP construction.
- Centralized shared helpers for abort errors, Git error details, Git exit-code checks, remote-name normalization, short commit hash labels, renamed-file target paths, and clipboard writing.

### Quality

- Expanded focused regression coverage around the extracted controller, ref action, backend, webview, Show Log, Compare Results, error, and test fixture boundaries.
- Shared repeated test fixtures for revision log entries, compare result items, Git-like errors, and package manifest loading.
- Version bump to `0.0.39` has been applied in `package.json` and `package-lock.json`; VSIX packaging, manual smoke validation, and Marketplace publication are complete.

## 0.0.38

### Performance & Reliability

- Removed incremental revision graph update paths so repository changes, graph actions, scope changes, and manual reloads all use the full graph load path.
- Removed host and webview metadata/workspace patch message handling in favor of complete graph state reloads.
- Prepared repository event suppression before explicit Git mutations so graph actions avoid scheduling an early event-driven load followed by a later explicit load.
- Kept prepared repository event suppression active through the suppression window so repeated repository `state` or `checkout` events from one operation do not schedule extra graph loads.

### Quality

- Added refresh controller coverage for load-only refresh behavior and repeated follow-up event suppression.
- Added ref action coverage to assert explicit Git mutations prepare refresh suppression before push/pull-style operations and refresh only after the mutation completes.
- Added webview shell coverage that locks the absence of incremental revision graph patch handlers.
- Version bump to `0.0.38` has been applied in `package.json` and `package-lock.json`; VSIX packaging, manual smoke validation, and Marketplace publication remain with the maintainer.

## 0.0.37

### Workflow & UX

- Moved `Compare Results` and `Show Log` from left-side Activity Bar review views into on-demand editor panels, matching the central placement of the main revision graph.
- Harmonized the revision graph toolbar so search, repository actions, and main zoom controls use consistent grouped toolbar styling.
- Replaced search navigation, clear, and main zoom text glyphs with consistent SVG toolbar icons.
- Distinguished merge commits in the Show Log compact graph with a larger double-ring marker, made simple commit markers solid, and stopped the first visible lane at the top commit.
- Added a Source Control-style hover tooltip for Show Log commits with author, refs, message, stats, co-author, short-hash details, copy-hash, and GitHub commit actions.
- Redesigned Compare Results as a compact review queue with directional comparison context, status filters, explicit counts, rename paths, and centered row action menus.
- Removed the revision graph toolbar workspace-status LED and its redundant shortcut to open Source Control.
- Extended remote branch checkout with an explicit `Override branch if exists` option so existing local branches, including the currently checked-out branch, are only reset when that option is selected.

### Quality

- Updated manifest coverage to assert that Compare Results and Show Log are no longer contributed as Activity Bar webviews.
- Added webview shell coverage for the new toolbar grouping and icons.
- Added Show Log state and webview coverage for merge-commit metadata, merge markers, and top-row lane endpoint rendering.
- Added Show Log state, webview shell, message validation, and GitHub remote URL coverage for commit hover tooltip rendering and actions.
- Added Compare Results webview coverage for the dense review layout, status filters, single-result selection, rename presentation, and visible actions.
- Removed the obsolete graph webview `open-source-control` message contract and added coverage that keeps the workspace-status LED out of the toolbar.
- Added remote checkout regression coverage for the `Override branch if exists` option across existing and currently checked-out local branches.
- Version bump to `0.0.37` has been applied in `package.json` and `package-lock.json`; VSIX packaging, manual smoke validation, and Marketplace publication remain with the maintainer.

## 0.0.36

### Highlights

- Replaced the experimental Git-aware layout path with a `d3-dag` Sugiyama layout over the major-operations projection, improving graph ordering consistency while keeping merge, fork, root, tip, and referenced commits visible.
- Added virtualized graph rendering so large revision graphs render only the visible node and edge window instead of pushing the entire scene into the DOM at once.
- Moved cache-miss `d3-dag` layout calculation to a Node worker thread so expensive layout work no longer blocks the VS Code extension host thread.

### Performance & Reliability

- Tuned the `d3-dag` decrossing phase with fewer default two-layer passes and a faster DFS decross path for very wide layers.
- Added render request stale guards so obsolete async refresh results are discarded before they can apply stale state or snapshot side effects.
- Propagated refresh cancellation through graph scene layout so superseded renders can terminate layout worker work.
- Updated layout cache keys for the new `d3-dag` strategy so older persisted positions are not reused.

### Quality

- Added regression coverage for the `d3-dag` layout path, worker-thread layout execution, wide fan-out graphs, cache identity, render coordination, and virtualized webview rendering.
- `npm run build`, `npm test`, `git diff --check`, and VSIX packaging verification for the `0.0.36` release candidate are recorded in `project-context/3.deliver/release.md`.
- Version bump to `0.0.36` has been applied in `package.json` and `package-lock.json`.
- Manual smoke validation and Marketplace publication remain with the maintainer.

## 0.0.35

### Fixes

- Fixed Git-aware revision graph row ordering so projected descendants always render above their visible parents.
- Prevented shared structural ancestors from appearing between descendants in contradictory vertical positions.

### Quality

- Added regression coverage for structural ancestor row monotonicity.
- Layout cache keys now use `git-aware-v3` so older persisted positions are not reused for the corrected strategy.
- Version bump, VSIX packaging, and Marketplace publication remain with the maintainer.

## 0.0.34

### Release Preparation

- Version bump to `0.0.34` has been applied in `package.json` and `package-lock.json`.
- Release readiness artifacts have been updated for `0.0.34`.
- Marketplace publication remains with the maintainer.

## 0.0.33

### Highlights

- Replaced the generic ELK layout path with a deterministic Git-aware graph layout that keeps the primary trunk stable, balances side branches around it, and centers cards with different widths on their lane coordinates.
- Improved large-repository performance by removing the `elkjs` runtime dependency, replacing quadratic primary-ancestor path state with compact next pointers, and reducing initial webview render work.
- Added `Reset to this` to Show Log commits so a clean current local branch can be reset to a selected commit after confirmation.
- Added explicit `Remote` actions for the current tracked local `HEAD`: pull, push, and sync.

### Workflow & UX

- Replaced the old graph coordinate mutation workflow with `Center HEAD`, preserving graph layout while letting users quickly return to the current branch tip.
- Added reset zoom controls between zoom-out and zoom-in in both the graph toolbar and minimap.
- Added Show Log commit `Compare with Worktree` for single-commit actions, while two-commit selections now show only the unambiguous `Compare` action.
- Added normal, force-with-lease, and force push choices for tracked local branches, with destructive confirmation for force modes.
- Restoring Source Control after closing secondary review views no longer forces a graph reload when the graph state can be preserved.

### Quality

- Marketplace README now explicitly explains that, since `0.0.31`, the graph is launched from VS Code Source Control instead of a dedicated primary Activity Bar icon.
- Added regression coverage for Git-aware trunk placement, side descendant layers, oversized graph layout, centered cards, zoom reset controls, Show Log reset/compare actions, and tracked-branch remote operations.
- `npm run build`, `npm test`, `git diff --check`, and VSIX packaging verification for `0.0.33` are recorded in `project-context/3.deliver/release.md`.
- Version bump to `0.0.33` has been applied in `package.json` and `package-lock.json`.
- Marketplace publication remains with the maintainer.

## 0.0.32

### Workflow & UX

- Restored `Reload` inside the editor graph toolbar so users can manually refresh the revision graph after the move to the Source Control-launched editor panel.

### Quality

- Webview coverage now locks the restored `Reload` button markup, message wiring, and busy-state handling.
- `npm run build`, `npm test`, and `git diff --check` verification for the editor panel `Reload` action is recorded in `project-context/3.deliver/release.md`.
- Version bump to `0.0.32` has been applied in `package.json` and `package-lock.json`.
- VSIX packaging and Marketplace publication remain with the maintainer.

## 0.0.31

### Highlights

- Repositioned Git Revision Graph around VS Code Source Control: `View Git Revision Graph` now opens or reveals the full-size revision graph in an editor panel.
- Removed the primary graph Activity Bar view and the temporary Source Control companion graph view so there is one clear graph workspace.
- Kept Compare Results and Show Logs as on-demand secondary review views with explicit Activity Bar labels: `Git Revision Graph - Compare` and `Git Revision Graph - Show Logs`.
- Added light and dark Source Control toolbar icons for the graph entry point.

### Workflow & UX

- Closing the editor graph panel now closes Compare Results and Show Log review views instead of leaving stale dependent surfaces open.
- Closing the last secondary review view now returns the workbench to Source Control rather than falling back to Explorer.
- Compare Results file rows now support double-clicking to open the primary file diff.
- Show Log changed-file rows now support double-clicking to open file diffs from the compact history view.
- Compare Results file actions now use `Compare` as the primary action and show `Compare with Worktree` only when it adds a distinct workflow.
- The graph `View` menu now includes a persisted `Show Minimap` option for hiding or restoring the minimap without resetting graph layout.

### Quality

- Graph layout state now checks the saved scene layout key before reuse, reducing stale layout restoration after graph structure changes.
- Manifest coverage now locks the Source Control toolbar entry, editor graph command, secondary review view labels, and removed side-bar graph contributions.
- Webview coverage now locks Compare Results double-click behavior, Show Log double-click behavior, and minimap preference persistence.
- `npm run build` and `npm test` verification for the final `0.0.31` documentation pass is recorded in `project-context/3.deliver/release.md`.
- Version bump to `0.0.31`, VSIX packaging, and Marketplace publication remain with the maintainer.

## 0.0.30

### Highlights

- Added Show Log text filtering across commit metadata, hashes, authors, messages, and references.
- Added Show Log commit comparison through the existing Compare Results view.
- Added Show Log commit-to-worktree comparison from selected commits.
- Added kind-aware Show Log reference badges for `HEAD`, branches, remotes, tags, and stash refs.

### Refresh & Layout

- Local branch deletion now uses a full revision graph rebuild so destructive ref mutations do not leave stale graph topology behind.
- Pull-based sync now uses a full graph rebuild so `HEAD`, visible refs, and topology can advance beyond the current snapshot.
- Push-only sync keeps the lighter metadata-patch refresh path.
- Graph, Show Log, and Compare Results view focus is coordinated so secondary views can take focus while the graph is temporarily hidden.

### Quality

- Normal Show Log commit clicks now update the commit comparison selection while preserving expand/collapse behavior.
- Debounced Show Log filter messages are scoped to the active Show Log source, preventing stale filter text from applying after switching sources.
- `npm run build` passed after the 0.0.30 version bump.
- `npm test` passed with 269 tests after the 0.0.30 version bump.
- Manual Extension Development Host smoke testing is still recommended before Marketplace publication.
- Version bump to `0.0.30` has been applied in `package.json` and `package-lock.json`.
- Marketplace publication remains with the maintainer.

## 0.0.29

### Highlights

- Added an `origin/HEAD` graph scope for focusing on the default remote trunk and its descendant refs.
- Made descendant refs part of the core `Current Branch` scope behavior and removed the former descendant view option.
- Added current-branch workspace reset actions, with a separate confirmed option to remove untracked files.

### Workflow & UX

- Merge conflicts now keep the user in the graph surface: the conflict LED and `Abort Merge` action appear without automatically opening Source Control.
- Local current-branch tips that descend from `origin/HEAD`, such as `master-copy`, are now visible in the `origin/HEAD` scope.

### Quality

- `npm run build` passed for the 0.0.29 release candidate.
- `npm test` passed with 253 tests for the 0.0.29 release candidate.
- Manual Extension Development Host smoke testing is still recommended before Marketplace publication.
- Version bump to `0.0.29` has been applied in `package.json` and `package-lock.json`.

## 0.0.28

### Highlights

- Added conflicted-merge recovery from the graph toolbar, with `Abort Merge` shown only while a real conflicted merge is in progress.
- Added `Copy ref name to clipboard` to graph reference context menus.
- Added optional descendant reference visibility for `Current Branch` scope.
- Removed the low-value `Show Branchings & Merges` graph view option to keep the default graph path simpler and more stable.

### Performance & Refresh

- Improved local checkout refreshes by patching visible ref metadata without rebuilding graph topology when the target commit is already loaded.
- Improved local branch deletion responsiveness by removing the deleted branch line from the existing card through a direct reference patch.
- Updated merge-conflict and successful abort flows to patch workspace state without rerendering the graph.
- Expanded graph cache architecture for safer snapshot reuse and metadata freshness.
- Added five more main graph zoom-out levels for large graph navigation.

### Quality

- `npm run build` passed for the 0.0.28 release candidate.
- `npm test` passed with 246 tests for the 0.0.28 release candidate.
- Manual Extension Development Host smoke testing is still recommended before packaging or Marketplace publication.
- Version bump to `0.0.28` has been applied in `package.json` and `package-lock.json`.

## 0.0.27

### Highlights

- Focused the release on stabilization, hardening, and graph readability instead of broad new feature scope.
- The revision graph now starts in `Current Branch` scope by default, while switching scope or view options reloads the graph snapshot when needed so `All Refs` and other filters reflect the selected data set.
- Improved refs-only graph readability after merges by hiding unreferenced merge connector cards while preserving the lines that show which visible branches were merged.
- Stabilized graph layout identity so refreshed graphs discard stale node offsets when topology or layout rules change.

### Stability & Security

- Hardened targeted Git CLI calls with safer revision argument handling for unusual or option-like ref names.
- Added timeout and output-budget safeguards around expensive Git command paths, including graph loading, logs, diffs, commit details, fetch-with-tags, ref content, and compare restore.
- Guarded compare restore writes and deletes so file operations stay inside the selected repository.
- Tightened graph, compare results, and Show Log webview message validation with shared payload size budgets.
- Preserved the current graph viewport when zooming from toolbar buttons instead of recentering the graph.

### Performance & Cache

- Added graph snapshot cache tracing for hits, misses, and bypasses.
- Reused completed graph snapshot cache entries for cancelable refreshes without sharing cancelable in-flight Git work.
- Avoided redundant persisted layout-cache writes when the serialized cache payload is unchanged.
- Bounded Show Log expanded-change caching with recency refresh behavior.

### Quality

- Added regression coverage for Git command timeouts and output caps, option-like revisions, compare restore containment, oversized webview messages, graph zoom viewport preservation, snapshot cache reuse, Show Log cache bounding, topology-aware layout keys, refs-only merge simplification, default `Current Branch` graph loading, and snapshot reloads after projection option changes.
- `npm run build` passed.
- `npm test` passed with 232 tests.
- Production dependency audit reported 0 vulnerabilities; dev-tooling audit still reports moderate transitive findings through `@vscode/vsce -> @azure/msal-node -> uuid`.

## 0.0.26

### Highlights

- Improved revision graph readability with single-bend edge routing that approaches cards diagonally and closes connections vertically near the target.
- Added dynamic vertical spacing for real fan-out areas, including upward fan-outs, while keeping near-linear history chains compact.
- Added same-row card overlap protection for initial graph layout and client-side `Reorganize`.

### Workflow & UX

- Empty graph viewport space now uses the normal cursor instead of the open-hand drag cursor.
- Existing saved node offsets are invalidated when corrected card positions or widths change, preventing stale persisted layouts from reintroducing card overlaps.

### Quality

- Added regression coverage for single-bend edge paths, parent-to-descendant visual edge direction, fan-out vertical clearance, same-row overlap prevention, reorganize spacing, layout-key invalidation, and viewport cursor behavior.

## 0.0.25

### Stability

- Hardened large-repository graph loading by bounding persisted layout-cache payloads and clearing oversized cache entries from VS Code workspace state.
- Added a deterministic iterative lane-layout fallback for cases where ELK reports `Maximum call stack exceeded`, so the graph can still render instead of failing the load.

### Quality

- Added regression coverage for oversized persisted layout-cache rejection.

## 0.0.24

### Highlights

- Improved revision graph organization by preserving ELK layered vertical placement, producing a layout that is closer to dedicated Git graph tools for complex repositories.
- Added persisted ELK layout caching so repeated loads of the same graph topology can reuse previously calculated positions instead of recalculating the expensive layout.
- Added 10 more minimap zoom levels for finer navigation in large revision graphs.

### Performance & Refresh

- Metadata-only checkout updates now avoid full graph reloads when off-snapshot non-HEAD refs are not visible in the current graph.
- `Sync with...` now uses metadata patches after push-only and pull-only syncs, while keeping full rebuilds for diverged histories.
- Initial graph snapshot loading now starts repository ref loading and the graph `git log` command concurrently.
- Minimap viewport movement now avoids unnecessary full SVG rebuilds and batches minimap synchronization through animation frames.
- Added opt-in graph load timing diagnostics through `gitRevisionGraph.traceLoading`, writing phase timings to the `Git Revision Graph` output channel when enabled.

### Workflow & UX

- Removed the redundant internal `Fetch` button from the graph toolbar; the external VS Code view title action remains available for fetching the current repository.
- Kept graph loading diagnostics disabled by default so regular users do not see diagnostic output unless they explicitly enable it.

### Quality

- Added regression coverage for layout row reuse, independent-chain layering, checkout metadata patch fallback behavior, sync refresh intents, minimap sync throttling, webview toolbar cleanup, graph load tracing, and ELK layout cache restoration.
- Updated release readiness artifacts for `0.0.24` with verification, rollback, and Marketplace-readiness notes.

## 0.0.23

### Workflow & UX

- Remote branch checkout now offers an explicit confirmation path to overwrite an existing non-current local branch name before checking it out and configuring upstream tracking.
- Remote branch deletion, remote tag deletion, remote-name discovery, and graph fetch without tag fetching now use the `vscode.git` API instead of direct Git CLI calls.
- Graph fetch with `Tags` and remote tag publication checks remain targeted Git CLI fallbacks because the public `vscode.git` API does not expose equivalent operations.
- The minimap now preserves graph proportions for small repositories instead of stretching narrow graphs to fill the overview.
- Webview-to-extension-host messages are now validated before dispatch, and graph actions are checked against the current graph state before running host-side Git workflows.
- Branch creation now applies Git-style branch-name validation before calling Git, and webview CSP nonces are generated with cryptographic randomness.
- The revision graph title now uses `Git Revision Graph` casing and shows the real-case repository name before the real-case branch name.

### Quality

- Added regression coverage for confirmed overwrite, canceled overwrite, current-branch protection, remote delete refspecs, remote-name discovery, fetch API routing, proportional minimap scaling, branch-name validation, webview message validation, cryptographic nonce generation, title casing, and the existing remote tracking branch creation path.

## 0.0.22

### Highlights

- Polished the Revision Graph experience with cleaner grouped context menus, destructive-action separation, and reduced visual density in the toolbar.
- Added a real graph minimap for larger repositories, including proportional rendering, viewport bounds, click/drag navigation, internal scrolling, and dedicated minimap zoom controls.
- Moved lower-frequency graph visibility toggles into a compact `View` options menu while keeping scope, search, fetch, layout, and zoom actions available from the toolbar.

### Workflow & UX

- Copying a commit hash now shows native VS Code feedback.
- Empty repository states now provide an actionable `Choose Repository` path when a workspace has available repositories.
- Mouse-opened context menus no longer show a misleading initial focus highlight.
- The minimap is tuned for tall repositories, avoids the graph scrollbars, and keeps the graph viewport scrollbars aligned with the map edges.
- Published tags now resolve remote tag state on demand so the graph offers remote deletion instead of a misleading `Push Tag to Remote` action.

### Quality

- Added and updated webview coverage for grouped menus, compact view options, minimap navigation, minimap zoom controls, remote tag action resolution, empty-state recovery, and viewport preservation.

## 0.0.21

### Highlights

- Added `Publish Branch to Remote` to the Revision Graph context menu for local branches.
- Publishing a local branch now lets users choose a remote, confirms the push, and configures upstream tracking through the VS Code Git API.
- Branches with inherited or mismatched upstream tracking can be published to their matching remote branch, with confirmation text explaining the tracking update.

### Workflow & UX

- The publish action is hidden once a local branch already tracks its matching remote branch.
- `Sync` is only offered when the current branch tracks the matching remote branch, preventing accidental sync with an inherited upstream from the source branch.
- Local branches created from local refs or commits continue to clear inherited upstream tracking, while local branches created from remote refs keep intentional tracking.

### Quality

- Added regression coverage for local branch publish, inherited upstream handling, publish action visibility, sync action visibility, and graph state metadata.

## 0.0.18

### Highlights

- Improved revision graph refresh efficiency by reusing clean graph snapshots for projection-only changes instead of reloading Git history unnecessarily.
- Added a snapshot reload semaphore so repository state and checkout events can patch metadata first, falling back to a full rebuild only when the graph snapshot is stale.
- Strengthened the Activity Bar icon by scaling the contributed SVG artwork by about 30% inside its existing 24px icon box.

### Quality

- Added regression coverage for snapshot reload gating and metadata patch fallback when refs point to commits missing from the current snapshot.
- Fixed the `npm test` script to match the repository's flat compiled test layout without relying on shell-specific glob expansion.

## 0.0.17

### Highlights

- Added an on-demand `Show Log` view so selected refs, commits, and `base..compare` pairs can be reviewed in a denser history surface without leaving the extension.
- Added automatic paging to `Show Log`, replacing the manual `Load More` step with end-of-scroll loading for longer histories.
- Expanded `Show Log` file review actions with context-menu support, including `Open Diff`, `Compare with Worktree`, and clipboard helpers for file name and full path.

### Workflow & UX

- `Show Log` now supports both single-target history and explicit `base -> compare` range review, with clearer summaries that identify the comparison base directly in the header.
- The `Show Log` graph column now behaves like a real lane column: it can be widened by the user, hides overflowed lanes instead of scaling them, and keeps lane continuity during inline file expansion.
- Graph selection feedback is stronger, including more visible dual-selection highlighting and a larger external `(Base)` badge shared by referenced and unreferenced nodes.
- The revision graph loading overlay no longer leaves stale status text blurred underneath while a blocking refresh is in progress.

## 0.0.16

### Highlights

- Started the next graph-focused release after the recent compare, commit-action, and selection UX refinements.
- Reworked `Compare Results` into a dedicated webview so the file list now has a fixed inline filter box above the results, along with context-menu compare and restore actions.
- `Compare Results` now stays hidden until a compare produces results, and the title action now closes the view instead of clearing the file list explicitly.
- Moved file actions inside `Compare Results` from inline buttons to a right-click context menu, reducing visual noise in large compare lists.
- Replaced the static `Graph` title with a dynamic `Branch: <name>` header that follows the active `HEAD` branch.
- Added `Copy Commit Hash` to the graph context menu for any commit node, whether it carries a visible ref or not.
- Updated `Fetch` so each run can opt into `Prune` and `Tags` before contacting the remote.

### Workflow & UX

- Continue improving graph interaction quality, especially around commit selection, visual clarity, and low-friction daily review workflows.

## 0.0.15

### Highlights

- Refreshed the extension artwork by adding a new SVG source asset and updating the packaged PNG icon.
- Added context actions for compare result files to reopen the base diff, compare a result against the worktree, and restore worktree files to the selected revision.
- Added graph actions for visible unreferenced commits so they can be compared directly and used as branch starting points without creating a temporary ref first.

### Workflow & UX

- Defined the release around graph navigation, release workflows, and daily-driver UX polish.

## 0.0.14

### Highlights

- Added richer graph filtering so remote branches and stash refs can be shown or hidden directly from the toolbar alongside the existing scope, tags, and branch/merge controls.
- Added a persistent `Compare Results` view so branch-to-branch and branch-to-worktree comparisons stay available while reviewing multiple files.
- Added `Fetch` for the active repository directly from the graph view so remote refs can be refreshed without leaving the extension.

### Workflow & UX

- Compare result entries now prioritize the full repository-relative path, making large compare lists easier to scan when many files share the same name.
- The primary graph view is now labeled `Graph`, reducing title repetition inside the `Git Revision Graph` container.
- The graph refresh flow now preserves viewport and selection more predictably after rebuilds when the effective layout is unchanged.
- Initial graph organization and manual `Reorganize` now use the same layout routine, keeping the graph presentation consistent.

### Stability

- Tightened refresh policy around mutating Git operations so `fetch`, `sync`, `merge`, and delete flows rebuild the graph safely instead of relying on optimistic metadata-only patches.
- Unified metadata patch fingerprinting with the same complete ref source used by the applied patch, preventing missing tag or remote decorations after lighter updates.
- Restored burst suppression for follow-up repository events while keeping abort handling explicit, improving refresh consistency during activation and repository churn.

### Quality

- Expanded regression coverage for compare presentation, refresh coordination, metadata patch correctness, loading modes, and graph layout behavior.

## 0.0.13

### Highlights

- Improved Revision Graph loading so the webview shell appears immediately with explicit feedback instead of staying blank during heavier graph rebuilds.
- Hardened graph refresh behavior during activation and checkout so the view no longer shows stale intermediate states or repeated loading cycles.
- Continued the TortoiseGit-inspired refinement pass with flatter cards, straighter edges, stash-aware refs, and a smarter `Reorganize` layout.

### UX & Visual

- Local branch refs now use a vivid green treatment so they stand apart more clearly from remote branches.
- Checkout actions now show the destination reference name directly in the UI, including the graph context menu and confirmation button label.
- The checkout action is hidden for the current local `HEAD` branch so the context menu no longer offers a no-op branch switch.
- Added explicit loading feedback while reorganizing the graph layout, and improved client-side layout responsiveness for larger graphs.
- Tightened ref grouping so `HEAD` no longer duplicates the same local branch line, and stash refs render as first-class graph labels.

### Stability

- Fixed checkout refresh sequencing so branch switches no longer render a graph based on the previous snapshot before the rebuilt graph is ready.
- Reduced redundant graph rebuilds when the view opens, when the active repository set changes, and when repository events race explicit refresh requests.
- Hardened controller-side follow-up refresh suppression so canceled or failed renders do not accidentally suppress legitimate repository events.

### Quality

- Added regression coverage around refresh coordination, reorganize behavior, checkout flows, stash-aware refs, and release-path UI updates.

## 0.0.12

### New Feature

- **Reference Location Search (Toolbar)**  
  Users can now define a reference location directly from the toolbar search box, making navigation faster and more intuitive. This enhancement streamlines workflows by allowing quick access to location-based context without leaving the main interface.

### Improvements

- Enhanced layout and organization of cards for better visual clarity and usability
- Minor UI refinements to improve overall user experience

### Fixes & Stability

- General bug fixes to improve system stability
- Performance optimizations across key components

## 0.0.11

This release focuses on stability and release readiness for the Revision Graph experience.

### Highlights

- Replaced fixed-buffer Git process execution with a streaming implementation so large diffs and commit views are more reliable in bigger repositories.
- Fixed revision graph repository selection so canceling the picker in multi-repository workspaces keeps the current state without unexpectedly reopening the prompt.
- Hardened local branch creation from existing branches and tags so the flow no longer fails when Git reports that the new branch has no upstream configured.
- Updated the revision graph refresh pipeline to cancel stale renders and obsolete background Git work, improving responsiveness during rapid refreshes.
- Added output bounds and extra safeguards around graph snapshot loading to reduce extension-host memory pressure in heavier repositories.

### Quality

- Added regression coverage for large Git output handling, Git error propagation, revision graph render cancelation, multi-repository open behavior, and branch creation edge cases.

### Result

- `0.0.11` delivers a more predictable and resilient Revision Graph experience, especially in larger repositories and multi-repository workspaces.

## 0.0.9

- Repositioned the workspace status LED 30px to the left for a cleaner top-right layout in the revision graph.
- Replaced deprecated Git refs access with `repository.getRefs()` to align the extension with the current VS Code Git API and reduce extension host deprecation warnings.

## 0.0.8

- Improved delete actions for branches and tags by showing clearer, ref-specific labels such as `Delete Branch: <name>` and `Delete Tag: <name>`.
- Added a workspace status LED to the top-right corner of the revision graph to indicate whether the repository is clean or has pending changes.
- When the workspace has pending changes, the red status LED now opens Source Control Changes directly.
- Added descriptive tooltips to the workspace status indicator for both clean and dirty states.
- Refined the workspace status LED visuals with brighter colors and updated sizing for better visibility.

## 0.0.7

- Improved branch lifecycle workflows by preventing local branch creation from inheriting unintended upstream tracking, which also avoids surprising delete behavior later.
- Refined deletion of tracked local branches with clearer confirmations, better error details, and a guided `Force Delete` fallback when the branch is not fully merged into its upstream.
- Unified error reporting across the extension so Git and shell failures now surface richer details such as stderr output, Git error codes, and exit codes.
- Added conflict-aware workspace protections that block workspace-changing actions while conflicts or pending changes remain unresolved.
- When merge or sync operations stop on conflicts, the extension now directs the user to Source Control automatically without opening files on their behalf.
- Updated the board context menu shortcut labels for zoom actions to better match the intended keyboard hints.

## 0.0.6

- Refined selection highlighting to follow the primary ancestor and descendant path instead of emphasizing every reachable side branch.
- Reduced visual noise in larger repositories by isolating the main stack related to the selected reference.
- Improved graph inspection around the selected reference by keeping connector and card highlights focused on the path that most directly impacts the current result.

## 0.0.5

- Added relationship highlighting from the first selected reference, emphasizing ancestor and descendant connectors and adding related card borders for easier graph inspection.
- Improved selection behavior by allowing a second click on the same reference to clear the active selection.
- Added a loading overlay during ancestor filtering and clarified context menu labels when a filter is already active.
- Updated the board to automatically reorganize the graph whenever its data is refreshed, keeping the layout cleaner after load, filter, and repository updates.

## 0.0.4

- Refined automatic graph organization to favor a more compact, vertical reading flow in larger repositories instead of spreading cards aggressively across the horizontal axis.
- Updated overlap resolution so horizontal spacing is handled more locally by row, improving readability in dense graphs.
- Removed the minified overview area to simplify the board and free more space for the main graph.
- Preserved `HEAD`-anchored centering while keeping the board focused on the primary graph interaction area.

## 0.0.3

- Updated graph centering so the current `HEAD` becomes the primary anchor point for board positioning and initial viewport focus.
- Improved the revision graph presentation around the active branch by preferring the checked out reference over the geometric center of the graph when centering.

## 0.0.2

- Improved revision graph readability with curved connectors, compacted vertical spacing, and centered graph presentation inside the board.
- Added horizontal drag handles for reference cards so users can manually rearrange the graph during a session.
- Added a board context menu with `Reorganize`, `Zoom Out`, and `Zoom In` actions for graph layout control.
- Refined automatic graph organization for repositories with sparse or denser reference layouts.
- Improved drag interaction feedback and minimap behavior to better match the rendered graph.

## 0.0.1

- Initial public release of Git Revision Graph.
- Dedicated revision graph webview for Git references.
- Compare between references and against the worktree.
- Checkout, merge, delete, unified diff, and revision log workflows.
- Automatic refresh on repository state changes.
