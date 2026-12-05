import { englishLocalization, type Localization } from '../localization';
import { createWebviewLocalizer } from '../webviewLocalization';

export function renderShowLogCommitMenuScript(localization: Localization = englishLocalization): string {
  const { scriptHtml } = createWebviewLocalizer(localization);
  return `    function handleContextMenu(commitHash, clientX, clientY) {
      const compareSelection = getCompareSelectionForCommit(commitHash);
      const commit = findCommitByHash(commitHash);
      const copyReferenceNameMenu = renderCopyReferenceNameMenu(commit);
      const cherryPickCommitHashes = getCherryPickCommitHashes(commitHash);
      const formatPatchMenu = '<button class="context-menu-item" type="button" data-menu-action="formatPatch"'
        + (cherryPickCommitHashes.some(hash => findCommitByHash(hash)?.isMerge)
          ? ' disabled title="${scriptHtml('Merge commits cannot be exported with Format Patch')}"' : '') + '>${scriptHtml('Format Patch…')}</button>';
      contextMenuState = {
        kind: 'commit',
        commitHash, sourceToken: getCurrentSourceToken(),
        commitHashes: cherryPickCommitHashes,
        baseCommitHash: compareSelection?.baseCommitHash,
        compareCommitHash: compareSelection?.compareCommitHash
      };
      if (!contextMenu) {
        return;
      }
      if (compareSelection) {
        contextMenu.innerHTML = ''
          + '<button class="context-menu-item" type="button" data-menu-action="compareCommits">${scriptHtml('Compare')}</button>'
          + '<button class="context-menu-item" type="button" data-menu-action="cherryPickCommits">${scriptHtml('Cherry Pick')}</button>'
          + formatPatchMenu
          + copyReferenceNameMenu;
        showContextMenuAt(clientX, clientY);
        return;
      }
      if (isMultiSelectedContext(commitHash)) {
        contextMenu.innerHTML = '<button class="context-menu-item" type="button" data-menu-action="cherryPickCommits">${scriptHtml('Cherry Pick')}</button>' + formatPatchMenu;
        showContextMenuAt(clientX, clientY);
        return;
      }
      contextMenu.innerHTML = ''
        + '<button class="context-menu-item" type="button" data-menu-action="compareCommitWithWorktree">${scriptHtml('Compare with Worktree')}</button>'
        + '<button class="context-menu-item" type="button" data-menu-action="openCommitDetails">${scriptHtml('Open Commit Details')}</button>'
        + formatPatchMenu
        + '<button class="context-menu-item" type="button" data-menu-action="startBugBisect">${scriptHtml('Find Bug Against HEAD…')}</button>'
        + '<button class="context-menu-item" type="button" data-menu-action="checkoutCommit">${scriptHtml('Checkout to this')}</button>'
        + '<button class="context-menu-item" type="button" data-menu-action="createTagFromCommit">${scriptHtml('Create Tag')}</button>'
        + '<button class="context-menu-item" type="button" data-menu-action="cherryPickCommits">${scriptHtml('Cherry Pick')}</button>'
        + '<button class="context-menu-item" type="button" data-menu-action="resetToCommit">${scriptHtml('Reset to this')}</button>'
        + '<button class="context-menu-item" type="button" data-menu-action="copyCommitHash">${scriptHtml('Copy Hash')}</button>'
        + copyReferenceNameMenu;
      showContextMenuAt(clientX, clientY);
    }

`;
}
