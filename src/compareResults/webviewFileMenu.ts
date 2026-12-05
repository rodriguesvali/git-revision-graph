import type { Localization } from '../localization';
import { createWebviewLocalizer } from '../webviewLocalization';

export function renderCompareResultsFileMenuScript(localization: Localization): string {
  const { script } = createWebviewLocalizer(localization);
  return `    function getMenuActions(items) {
      if (items.length > 1) {
        return [
          {
            label: ${script('Copy to Clipboard')},
            submenu: [
              { action: 'copyFileName', label: ${script('File Name')} },
              { action: 'copyFullPath', label: ${script('Full Path')} }
            ]
          }
        ];
      }

      const item = items[0];
      const actions = [{ action: 'base', label: ${script('Open Diff')} }, ...(item.fileOpenActions || [])];

      if (item.canRevert) {
        actions.push({ action: 'revert', label: ${script('Revert')} });
      }
      if (!item.worktreeRef && (item.leftRef || item.rightRef)) {
        actions.push({ action: 'worktree', label: ${script('Compare with Worktree')} });
      }

      actions.push({
        label: ${script('Copy to Clipboard')},
        submenu: [
          { action: 'copyFileName', label: ${script('File Name')} },
          { action: 'copyFullPath', label: ${script('Full Path')} }
        ]
      });

      return actions;
    }

`;
}
