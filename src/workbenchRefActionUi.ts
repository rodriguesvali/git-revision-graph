import { translate } from './workbenchLocalization';
import * as vscode from 'vscode';

import { RefActionUi, RemoteCheckoutInput } from './refActions';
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
