import type { Localization } from '../localization';
import { createWebviewLocalizer } from '../webviewLocalization';

export function renderShowLogFileMenuScript(localization: Localization): string {
  const { scriptHtml } = createWebviewLocalizer(localization);
  return `    function openFileContextMenu(commitHash, changeId, clientX, clientY) {
      contextMenuState = { kind: 'file', commitHash, changeId };
      if (!contextMenu) {
        return;
      }
      const commit = currentState.commits.find(item => item.hash === commitHash);
      const file = commit?.changes.find(item => item.id === changeId);
      contextMenu.innerHTML = (file?.fileOpenActions || []).map(renderFileOpenButton).join('')
        + '<button class="context-menu-item" type="button" data-menu-action="openFile">${scriptHtml('Compare')}</button>'
        + '<button class="context-menu-item" type="button" data-menu-action="compareWithWorktree">${scriptHtml('Compare with Worktree')}</button>'
        + '<button class="context-menu-item" type="button" data-menu-action="revertFileToCommit">${scriptHtml('Revert to this')}</button>'
        + '<div class="context-menu-group">'
        + '  <div class="context-menu-parent context-menu-item" tabindex="0" role="button" aria-haspopup="menu" aria-label="${scriptHtml('Copy to Clipboard')}">'
        + '    <span>${scriptHtml('Copy to Clipboard')}</span>'
        + '    <span class="context-menu-chevron">›</span>'
        + '  </div>'
        + '  <div class="context-submenu" role="menu" aria-label="${scriptHtml('Copy to Clipboard')}">'
        + '    <button class="context-menu-item" type="button" data-menu-action="copyFileName">${scriptHtml('File Name')}</button>'
        + '    <button class="context-menu-item" type="button" data-menu-action="copyFullPath">${scriptHtml('Full Path')}</button>'
        + '  </div>'
        + '</div>';
      showContextMenuAt(clientX, clientY);
    }

`;
}
