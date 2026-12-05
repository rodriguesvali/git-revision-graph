import type { Localization } from './localization';
import { escapeHtml } from './revisionGraph/webview/shared';

export function createWebviewLocalizer(localization: Localization) {
  const { translate } = localization;
  return {
    language: escapeHtml(localization.language),
    html: (...args: Parameters<typeof translate>) => escapeHtml(translate(...args)),
    script: (...args: Parameters<typeof translate>) => JSON.stringify(translate(...args)).replaceAll('<', '\\u003c'),
    // HTML embedded in a JavaScript string literal needs both kinds of escaping.
    scriptHtml: (...args: Parameters<typeof translate>) => escapeHtml(translate(...args))
      .replace(/['\\\r\n\u2028\u2029]/g, character => `&#${character.charCodeAt(0)};`)
  };
}
