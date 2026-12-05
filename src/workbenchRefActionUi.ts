import { translate } from './workbenchLocalization';
import * as vscode from 'vscode';

import { CurrentBranchPushMode, RefActionUi, RemoteCheckoutInput } from './refActions';
import { validateGitBranchName } from './refActions/branchValidation';
import { validateGitTagName } from './refActions/tagValidation';
import { showModalErrorMessage } from './workbenchMessages';

export function createWorkbenchRefActionUi(): RefActionUi {
  return {
    async pickChange(items, placeHolder) {
      return vscode.window.showQuickPick(items, {
        placeHolder,
        matchOnDescription: true,
        matchOnDetail: true
      });
    },
    async pickRemoteName(items, placeHolder) {
      return vscode.window.showQuickPick(items, {
        placeHolder,
        matchOnDescription: true
      });
    },
    async promptBranchName(options) {
      return vscode.window.showInputBox({
        prompt: options.prompt,
        value: options.value,
        validateInput: validateGitBranchName
      });
    },
    async promptTagName(options) {
      return vscode.window.showInputBox({
        prompt: options.prompt,
        value: options.value,
        validateInput: (value) => validateGitTagName(value, options.existingTagNames)
      });
    },
    async promptRemoteBranchCheckout(options) {
      type RemoteCheckoutQuickPickItem = vscode.QuickPickItem & {
        readonly option: 'overrideBranchIfExists';
      };
      const overrideItem: RemoteCheckoutQuickPickItem = {
        label: translate('Override branch if exists'),
        description: translate('reset local branch'),
        detail: translate('Reset the local branch to {0}. Local commits that are not reachable from another ref may be lost.', options.startPointRefName),
        option: 'overrideBranchIfExists',
        alwaysShow: true
      };
      const quickPick = vscode.window.createQuickPick<RemoteCheckoutQuickPickItem>();
      quickPick.title = options.prompt;
      quickPick.placeholder = translate('Enter a local branch name');
      quickPick.value = options.value;
      quickPick.canSelectMany = true;
      quickPick.matchOnDescription = true;
      quickPick.matchOnDetail = true;
      quickPick.items = [overrideItem];

      return await new Promise<RemoteCheckoutInput | undefined>((resolve) => {
        let isDone = false;
        const finish = (value: RemoteCheckoutInput | undefined) => {
          if (isDone) {
            return;
          }

          isDone = true;
          quickPick.hide();
          quickPick.dispose();
          resolve(value);
        };

        quickPick.onDidChangeValue(() => {
          quickPick.placeholder = translate('Enter a local branch name');
        });
        quickPick.onDidAccept(() => {
          const branchName = quickPick.value;
          const validationMessage = validateGitBranchName(branchName);
          if (validationMessage) {
            quickPick.placeholder = validationMessage;
            return;
          }

          finish({
            branchName: branchName.trim(),
            overrideBranchIfExists: quickPick.selectedItems.some((item) => item.option === 'overrideBranchIfExists')
          });
        });
        quickPick.onDidHide(() => {
          finish(undefined);
        });
        quickPick.show();
      });
    },
    async pickCurrentBranchPushMode(options) {
      const items: Array<vscode.QuickPickItem & { readonly mode: CurrentBranchPushMode }> = [
        {
          label: translate('Push'),
          description: 'normal',
          detail: translate('Push {0} to {1}.', options.branchName, options.upstreamLabel),
          mode: 'normal'
        },
        {
          label: translate('Push with Force With Lease'),
          description: translate('recommended force option'),
          detail: translate('Rewrite the remote branch only if it has not changed since your last fetch.'),
          mode: 'force-with-lease'
        },
        {
          label: translate('Push with Force'),
          description: translate('unsafe'),
          detail: translate('Rewrite the remote branch without checking whether someone else updated it.'),
          mode: 'force'
        }
      ];
      return (await vscode.window.showQuickPick(items, {
        placeHolder: translate('Choose how to push {0} to {1}', options.branchName, options.upstreamLabel),
        matchOnDescription: true,
        matchOnDetail: true
      }))?.mode;
    },
    async confirm(options) {
      const confirmation = await vscode.window.showWarningMessage(
        options.message,
        { modal: true },
        options.confirmLabel
      );
      return confirmation === options.confirmLabel;
    },
    async showInformationMessage(message, options) {
      if (options) {
        await vscode.window.showInformationMessage(message, options);
        return;
      }

      await vscode.window.showInformationMessage(message);
    },
    async showWarningMessage(message, options) {
      if (options) {
        await vscode.window.showWarningMessage(message, options);
        return;
      }

      await vscode.window.showWarningMessage(message);
    },
    async showErrorMessage(message, options) {
      await showModalErrorMessage(message, options);
    },
    async showSourceControl() {
      await vscode.commands.executeCommand('workbench.view.scm');
    }
  };
}
