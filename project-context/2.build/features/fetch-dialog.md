# Fetch dialog

## Scope and acceptance criteria

The Fetch toolbar action opens a dedicated dialog for a configured remote. It
reuses the remote branch combobox and Pull styling, with all branches and prune
selected by default, and Git's default tag behavior. Selecting a specific branch
restricts the fetch. Fetch is available with detached HEAD and does not merge or
require an upstream. Cancel sends no request. If no remotes are available the
existing workflow remains available and reports the Git error.

## Implementation and verification

The host validates the message, repository origin, configured remote and branch
name before the existing per-repository mutation coordinator runs a fetch. The
Git API handles default tags; the bounded Git CLI handles explicit tag modes.
The graph refreshes on success. Automated tests cover default and selected
branches, detached HEAD, cancellation, invalid remotes, and message validation.
A disposable local Git probe verified a specific branch with no tags and all
branches with all tags using the corresponding CLI arguments.
Manual Extension Development Host checks remain open: multiple repositories and
remotes, detached HEAD, tag modes, prune, authentication and graph refresh.
