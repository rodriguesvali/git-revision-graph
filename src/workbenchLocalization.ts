import * as vscode from 'vscode';
import { translateEnglish, type Localization, type Translate } from './localization';

export const translate: Translate = (message, ...args) =>
  vscode.l10n?.t(message, ...args) ?? translateEnglish(message, ...args);

export function getWorkbenchLocalization(): Localization {
  const bundle = vscode.l10n?.bundle;
  return {
    language: bundle ? vscode.env.language : 'en',
    translate,
    bundle
  };
}
