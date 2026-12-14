# Advance Push... · 1.9.0

The maintainer clarified that the screenshot describes **Push**. Keep the
one-click toolbar actions and add a single modal in the graph's Push menu.
Jev assessed the grouped modal as a likely layout match (0.85) and was
uncertain about the shortcut (0.77). The existing split button and the
maintainer's clarification determine placement.

- Show Ref (attached local HEAD, editable destination branch), Destination
  (configured remote names only), and Options, with OK and Cancel.
- Start with the local name as destination, tracking on, tags off and normal
  push. Show current and proposed tracking, including mismatched upstreams.
  Allow clearing either mutually exclusive force choice. Require an explicit
  host confirmation before rewriting the destination branch.
- Reject stale or malformed submissions and conflicts. Use the selected
  repository's mutation coordinator. Review the effective upstream after
  success. Cancel and rejection must preserve tracking.
- No additional contributed command, URL entry, all-branch publishing, Pull
  change, dependency, or deployment.

## Integration and verification · 2026-12-13

- The graph state and repository signature include configured remote names.
  The split menu and dialog live under `revisionGraph/webview`. The shared
  protocol, validation and authorization check the rendered HEAD, origin and
  selected remote before `currentHeadWorkflow` runs the guarded action in
  `refActions/advancePush.ts`. The host refreshes Git status before writing.
- The installed VS Code 1.100.0 Git extension confirmed the API signatures
  missing from Context7's VS Code result. Branch-only pushes use
  `Repository.push` with an explicit refspec. [Git push](https://git-scm.com/docs/git-push)
  supports sending all tags with an explicit branch, with force scoped to that
  branch. Context7 supplied current Git docs. Verified locally with Git 2.56.0.
- A disposable bare remote reproduced an upstream change on a rejected atomic
  push with `-u` when the branch was up to date and a tag conflicted. The tag
  path now calls `setBranchUpstream` only after successful atomic publication.
  Rejection leaves tracking intact. A separate Git probe confirmed that a stale
  lease blocked an unseen update and an explicitly forced branch update succeeded.
- Tests in `refActions`, `revisionGraphMessageDispatcher` and
  `revisionGraphWebview` cover branch mapping, invalid or stale submissions,
  force cancellation and mode selection, conflicts, tag rejection, repository
  changes and the upstream preview.
- Codex exercised the graph in VS Code 1.100.0 on Linux under Xvfb with two
  disposable local remotes. Verified light and dark themes, exclusive radios,
  cancellation, a mismatched upstream, a different remote branch name,
  tracking enabled and disabled, successful tag publication and tag rejection.
  Verified the native force-with-lease warning in a separate development window.
  VS Code suppresses native dialogs in its automated test mode. Verified
  rejection by checking refs, the upstream and the host log.
- Before shipping, repeat in a multi-root workspace and check authentication
  against a test server. Servers without atomic push support will reject
  Include Tags. The extension does not retry a partial push.

Build, quality, unit and platform checks are recorded in
[release readiness](../../3.deliver/release.md#development-cycle--190).
The Extension Host runner passed the empty, repository and safety scenarios
using the installed baseline under Xvfb. The safety scenario exercises
cross-repository protection separately from the new dialog.

## Dialog localization

The dialog, its Push menu entry and its upstream preview use the existing
webview localization catalogs for all 14 supported translated locales.
Catalog and webview tests cover the visible labels and dynamic preview.

## Remote branch combobox

Push and Pull share the same editable combobox and the same registered remote
references, including branches hidden by graph filters. Changing the remote
updates the list. Selecting or typing a branch updates the upstream preview.


## Push menu consolidation

The toolbar menu offers only Advance Push. Force and force-with-lease are
selected and confirmed within that dialog. The normal one-click push protocol
rejects force modes. Existing force confirmation and Git adapters remain shared
with Advance Push.

The obsolete push-mode picker and its dedicated translations were removed.
Normal Push retains its cancellation detection. Both force modes remain in the
advanced workflow and continue to require confirmation.

## Review mismatched tracking

When the checked-out branch tracks a configured remote branch with a different
name, the primary Push opens Advance Push with a warning instead of sending a
push. The upstream remote remains selected, the destination branch defaults to
the local name, and the tracking preview shows the proposed change. Users can
choose the original remote branch or cancel. Matching names, including branch
names with slashes, keep the normal Push. The Git API's upstream remote identifies the remote
even when remote names share a prefix. Tracking changes only after success.

Manual Extension Development Host verification remains open: exercise matching
and mismatched names, cancellation, the original destination, a remote name with
slashes, and a successful push to a disposable remote.

## First publication

The primary Publish Branch action opens Advance Push when the current branch
has no upstream and the repository has a configured remote. It proposes the
local branch name and tracking, and cancellation sends no mutation. Without a
configured remote, the existing publication workflow reports that a remote is
required. Manual Extension Development Host verification remains open.
