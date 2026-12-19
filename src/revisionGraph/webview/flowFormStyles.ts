export function renderRevisionGraphFlowFormStyles(): string {
  return `
    .flow-config-status, .flow-config-details {
      max-width: 320px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      margin: 6px 0;
      font-size: 12px;
      line-height: 1.45;
      color: var(--vscode-descriptionForeground);
    }
    .flow-config-details {
      max-height: 160px;
      overflow-y: auto;
      padding: 6px 8px;
      border: 1px solid var(--vscode-widget-border, var(--border));
      border-radius: 4px;
      background: var(--vscode-editor-background);
      font-family: var(--vscode-editor-font-family);
      font-size: 11px;
    }
    .flow-config-status:empty, .flow-config-details:empty { display: none; }
    .flow-dialog-backdrop {
      position: fixed;
      inset: 0;
      z-index: 75;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(0, 0, 0, 0.48);
      backdrop-filter: blur(2px);
    }
    .flow-dialog-backdrop[hidden] {
      display: none;
    }
    .flow-dialog {
      width: min(468px, calc(100vw - 32px));
      max-height: calc(100vh - 32px);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      padding: 0;
      border: 1px solid var(--vscode-widget-border, var(--border));
      border-radius: 6px;
      background: var(--vscode-editorWidget-background, var(--panel));
      color: var(--vscode-editorWidget-foreground, var(--text));
      box-shadow: 0 18px 44px var(--vscode-widget-shadow, rgba(0, 0, 0, 0.44));
    }
    .flow-dialog:focus {
      outline: none;
    }
    .flow-dialog-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 14px 12px 18px;
      border-bottom: 1px solid color-mix(in srgb, var(--vscode-widget-border, var(--border)) 72%, transparent);
      background: color-mix(in srgb, var(--vscode-titleBar-activeBackground, var(--panel-strong)) 38%, transparent);
    }
    .flow-dialog-heading {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }
    .flow-dialog-title {
      margin: 0;
      color: var(--vscode-foreground, var(--text));
      font-size: 14px;
      font-weight: 600;
      line-height: 1.3;
      letter-spacing: 0;
    }
    .flow-dialog-context {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      align-self: flex-start;
      max-width: 100%;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--vscode-widget-border, var(--border)) 82%, transparent);
      background: color-mix(in srgb, var(--vscode-editor-background, var(--bg)) 72%, transparent);
      color: var(--vscode-descriptionForeground, var(--muted));
      font-size: 11.5px;
      line-height: 1.35;
    }
    .flow-dialog-context[hidden] {
      display: none;
    }
    .flow-dialog-context svg {
      flex: 0 0 auto;
      width: 12px;
      height: 12px;
      fill: currentColor;
      opacity: 0.8;
    }
    .flow-dialog-context-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--vscode-editor-font-family);
    }
    .flow-dialog-close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
      width: 26px;
      height: 26px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 4px;
      background: transparent;
      color: var(--vscode-descriptionForeground, var(--muted));
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
    }
    .flow-dialog-close:hover,
    .flow-dialog-close:focus-visible {
      outline: none;
      border-color: color-mix(in srgb, var(--vscode-focusBorder, var(--accent)) 45%, transparent);
      background: var(--vscode-toolbar-hoverBackground, color-mix(in srgb, var(--accent) 12%, transparent));
      color: var(--vscode-foreground, var(--text));
      box-shadow: none;
    }
    .flow-dialog-body {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 16px 18px;
      overflow-y: auto;
    }
    .flow-dialog-description {
      margin: 0;
      color: var(--vscode-descriptionForeground, var(--muted));
      font-size: 12px;
      line-height: 1.45;
    }
    .flow-form-row {
      display: grid;
      grid-template-columns: minmax(112px, 138px) minmax(0, 1fr);
      gap: 10px;
      align-items: start;
    }
    .flow-form-row[hidden] {
      display: none;
    }
    .flow-form-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
      margin: 0;
    }
    .flow-form-field[hidden] {
      display: none;
    }
    .flow-form-field-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 22px;
    }
    .flow-form-label {
      color: var(--vscode-foreground, var(--text));
      font-size: 12px;
      font-weight: 500;
      line-height: 1.3;
    }
    .flow-form-input {
      width: 100%;
      min-width: 0;
      border: 1px solid var(--vscode-input-border, var(--border));
      border-radius: 4px;
      background: var(--vscode-input-background, var(--bg));
      color: var(--vscode-input-foreground, var(--text));
      padding: 7px 10px;
      font: inherit;
      font-size: 13px;
      line-height: 1.4;
    }
    .flow-form-input::placeholder {
      color: var(--vscode-input-placeholderForeground, var(--muted));
      opacity: 0.85;
    }
    .flow-form-input:hover:not(:disabled) {
      border-color: color-mix(in srgb, var(--vscode-focusBorder, var(--accent)) 45%, var(--vscode-input-border, var(--border)));
      box-shadow: none;
    }
    .flow-form-input:focus {
      outline: none;
      border-color: var(--vscode-focusBorder, var(--accent));
      box-shadow: 0 0 0 1px var(--vscode-focusBorder, var(--accent));
    }
    .flow-form-textarea {
      min-height: 88px;
      resize: vertical;
      line-height: 1.45;
    }
    .flow-ai-text-action {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      min-height: 24px;
      padding: 2px 8px;
      border: 1px solid transparent;
      border-radius: 4px;
      background: transparent;
      color: var(--vscode-textLink-foreground, var(--accent));
      font: inherit;
      font-size: 11.5px;
      font-weight: 500;
      line-height: 1.2;
      white-space: nowrap;
      cursor: pointer;
    }
    .flow-ai-text-action:hover:not(:disabled),
    .flow-ai-text-action:focus-visible {
      outline: none;
      border-color: color-mix(in srgb, var(--vscode-textLink-foreground, var(--accent)) 35%, transparent);
      background: color-mix(in srgb, var(--vscode-textLink-foreground, var(--accent)) 14%, transparent);
      color: var(--vscode-textLink-activeForeground, var(--text));
      box-shadow: none;
    }
    .flow-ai-text-action[data-loading="true"] {
      border-color: color-mix(in srgb, var(--vscode-textLink-foreground, var(--accent)) 42%, transparent);
      background: color-mix(in srgb, var(--vscode-textLink-foreground, var(--accent)) 16%, transparent);
      color: var(--vscode-textLink-activeForeground, var(--text));
    }
    .flow-ai-text-action[hidden] { display: none; }
    .flow-ai-text-action svg {
      position: static;
      flex: 0 0 auto;
      width: 14px;
      height: 14px;
      fill: currentColor;
    }
    .flow-ai-text-action:disabled {
      opacity: 0.42;
      cursor: default;
    }
    .flow-form-preview {
      display: flex;
      flex-direction: column;
      gap: 7px;
      padding: 11px 12px;
      border: 1px solid color-mix(in srgb, var(--vscode-widget-border, var(--border)) 88%, transparent);
      border-left: 3px solid color-mix(in srgb, var(--vscode-descriptionForeground, var(--muted)) 55%, transparent);
      border-radius: 5px;
      color: var(--vscode-descriptionForeground, var(--muted));
      background: color-mix(in srgb, var(--vscode-editor-background, var(--bg)) 86%, var(--vscode-editorWidget-background, var(--panel)));
    }
    .flow-form-preview[data-state="valid"] {
      border-left-color: var(--vscode-testing-iconPassed, #3fb950);
    }
    .flow-form-preview[data-state="invalid"] {
      border-color: color-mix(in srgb, var(--vscode-errorForeground, #f85149) 42%, var(--vscode-widget-border, var(--border)));
      border-left-color: var(--vscode-errorForeground, #f85149);
      background: color-mix(in srgb, var(--vscode-errorForeground, #f85149) 7%, var(--vscode-editor-background, var(--bg)));
    }
    .flow-preview-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 4px 10px;
    }
    .flow-preview-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--vscode-descriptionForeground, var(--muted));
    }
    .flow-preview-name-row {
      display: flex;
      align-items: flex-start;
      gap: 7px;
      min-width: 0;
    }
    .flow-preview-branch-icon {
      flex: 0 0 auto;
      width: 14px;
      height: 14px;
      margin-top: 2px;
      fill: currentColor;
      opacity: 0.72;
    }
    .flow-preview-name {
      flex: 1;
      min-width: 0;
      padding: 0;
      color: var(--vscode-foreground, var(--text));
      font-family: var(--vscode-editor-font-family);
      font-size: 12.5px;
      font-weight: 600;
      line-height: 1.4;
      background: transparent;
    }
    .flow-preview-name[data-empty="true"] {
      color: var(--vscode-descriptionForeground, var(--muted));
      font-weight: 400;
      font-style: italic;
    }
    .flow-preview-name-text {
      display: block;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
    .flow-preview-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .flow-preview-context,
    .flow-preview-effects {
      font-size: 11.5px;
      line-height: 1.4;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
    .flow-preview-context:empty,
    .flow-preview-effects:empty {
      display: none;
    }
    .flow-preview-status {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11.5px;
      line-height: 1.35;
      overflow-wrap: anywhere;
      color: var(--vscode-descriptionForeground, var(--muted));
    }
    .flow-preview-status::before {
      content: '';
      flex: 0 0 auto;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
      opacity: 0.75;
    }
    .flow-preview-status[data-state="valid"] {
      color: var(--vscode-testing-iconPassed, #3fb950);
      font-weight: 500;
    }
    .flow-preview-status[data-state="invalid"] {
      color: var(--vscode-errorForeground, #f85149);
      font-weight: 500;
    }
    .flow-preview-toggle {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      gap: 5px;
      background: none;
      border: 0;
      border-radius: 3px;
      padding: 2px 4px;
      margin-left: -4px;
      color: var(--vscode-textLink-foreground);
      font: inherit;
      font-size: 11.5px;
      line-height: 1.3;
      cursor: pointer;
    }
    .flow-preview-toggle:hover:not(:disabled) {
      text-decoration: underline;
      background: transparent;
      border-color: transparent;
      box-shadow: none;
    }
    .flow-preview-toggle:focus-visible {
      outline: 1px solid var(--vscode-focusBorder);
      outline-offset: 2px;
    }
    .flow-preview-toggle[hidden] { display: none; }
    .flow-preview-toggle:disabled { opacity: 0.5; cursor: default; }
    .flow-preview-toggle-chevron {
      display: inline-block;
      font-size: 10px;
      transition: transform 120ms ease;
    }
    .flow-preview-toggle[aria-expanded="true"] .flow-preview-toggle-chevron {
      transform: rotate(90deg);
    }
    .flow-preview-details {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      padding: 8px 10px;
      border: 1px solid color-mix(in srgb, var(--vscode-widget-border, var(--border)) 72%, transparent);
      border-radius: 4px;
      background: var(--vscode-editor-background, var(--bg));
      color: var(--vscode-descriptionForeground, var(--muted));
      font-family: var(--vscode-editor-font-family);
      font-size: 11px;
      line-height: 1.45;
      max-height: 144px;
      overflow-y: auto;
    }
    .flow-preview-details[hidden] {
      display: none;
    }
    .flow-form-error {
      margin: 0;
      padding: 8px 10px;
      border: 1px solid var(--vscode-inputValidation-errorBorder, var(--vscode-errorForeground, #f85149));
      border-radius: 4px;
      background: var(--vscode-inputValidation-errorBackground, color-mix(in srgb, var(--vscode-errorForeground, #f85149) 12%, transparent));
      color: var(--vscode-errorForeground, #f85149);
      font-size: 12px;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }
    .flow-form-error[hidden] {
      display: none;
    }
    .flow-dialog-actions {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 8px;
      padding: 12px 18px;
      border-top: 1px solid color-mix(in srgb, var(--vscode-widget-border, var(--border)) 72%, transparent);
      background: color-mix(in srgb, var(--vscode-sideBar-background, var(--panel-strong)) 45%, transparent);
    }
    .flow-dialog-button {
      min-height: 30px;
      min-width: 78px;
      border: 1px solid color-mix(in srgb, var(--vscode-widget-border, var(--border)) 90%, transparent);
      border-radius: 4px;
      background: var(--vscode-button-secondaryBackground, transparent);
      color: var(--vscode-button-secondaryForeground, var(--text));
      padding: 5px 14px;
      font: inherit;
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
    }
    .flow-dialog-button:hover:not(:disabled),
    .flow-dialog-button:focus-visible {
      outline: none;
      background: var(--vscode-button-secondaryHoverBackground, color-mix(in srgb, var(--accent) 12%, transparent));
      border-color: color-mix(in srgb, var(--vscode-focusBorder, var(--accent)) 45%, var(--border));
      box-shadow: none;
    }
    .flow-dialog-button:focus-visible {
      outline: 1px solid var(--vscode-focusBorder, var(--accent));
      outline-offset: 2px;
    }
    .flow-dialog-button.primary {
      border-color: transparent;
      background: var(--vscode-button-background, var(--accent));
      color: var(--vscode-button-foreground, #ffffff);
    }
    .flow-dialog-button.primary:hover:not(:disabled),
    .flow-dialog-button.primary:focus-visible {
      background: var(--vscode-button-hoverBackground, color-mix(in srgb, var(--vscode-button-background, var(--accent)) 88%, white));
      border-color: transparent;
      color: var(--vscode-button-foreground, #ffffff);
    }
    @media (max-width: 420px) {
      .flow-form-row {
        grid-template-columns: 1fr;
      }
      .flow-dialog-header {
        padding: 12px 12px 10px 14px;
      }
      .flow-dialog-body {
        padding: 14px;
      }
      .flow-dialog-actions {
        padding: 10px 14px;
      }
    }
  `;
}
