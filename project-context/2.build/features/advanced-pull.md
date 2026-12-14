# Advanced Pull

The Pull split-button arrow opens a menu containing **Advanced Pull...**,
matching Push. Selecting the menu item opens the dialog; the main button
continues to run the normal Pull. Menus close on dismissal, state changes or
when the action becomes unavailable. Verify both split buttons and menu
dismissal in the Extension Development Host.

The graph toolbar offers Advanced Pull beside the existing Pull action. The
selected repository and checked-out branch remain the operation's target.
The dialog lists configured remotes and known remote branches, and accepts a
branch name that has not been fetched yet.

Tags has three states. The default follows the Git configuration. The other
states select all tags or disable automatic tag following. Prune explicitly
removes stale remote-tracking references when selected. It defaults off.

The host validates the repository, remote, local HEAD and branch name, checks
for conflicts, and runs the operation through the repository mutation guard.
When pruning is selected, a fetch of the selected remote applies pruning before
pulling the selected branch. A failed pull may therefore still have fetched or
pruned remote references. The graph refreshes after failures as well as success.
The Git CLI is needed because the Git API does not expose these pull options.
A failed merge retains conflicts for Source Control resolution.

Verification covers UI state, message validation, stale HEAD, and real Git
fetch, tags and prune behavior. Manual multi-root, authentication and conflict
checks remain for Extension Host smoke testing.

On 2026-12-13 the dialog was exercised in VS Code 1.100.0 on Linux with
a disposable local remote. The three tag states, cancellation and a pull with
Prune completed successfully. Automated tests passed for the whole extension
and a real Git fixture confirmed pruning and fetching all tags.

The remote branch field is an editable combobox with a visible dropdown arrow.
It defaults to the tracked branch, lists registered branches for the selected
remote, filters while typing and supports arrow keys, Enter and Escape. Tag
mode text appears beside the checkbox.
