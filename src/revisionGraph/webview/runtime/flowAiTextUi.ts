function createRevisionGraphWebviewFlowAiTextButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'flow-ai-text-action';
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.innerHTML = renderRevisionGraphWebviewFlowAiTextButtonContent(false, label);
  return button;
}

function setRevisionGraphWebviewFlowAiTextButtonState(
  button: HTMLButtonElement,
  enabled: boolean,
  busy: boolean
): void {
  const label = busy ? graphText('Cancel AI text improvement') : graphText('Improve with AI');
  const visibleLabel = busy ? graphText('Cancel') : graphText('Improve with AI');
  button.disabled = !enabled && !busy;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-busy', busy ? 'true' : 'false');
  button.dataset.loading = busy ? 'true' : 'false';
  button.innerHTML = renderRevisionGraphWebviewFlowAiTextButtonContent(busy, visibleLabel);
}

function renderRevisionGraphWebviewFlowAiTextButtonContent(busy: boolean, visibleLabel: string): string {
  return `${getRevisionGraphWebviewFlowAiTextButtonIcon(busy)}<span class="flow-ai-text-action-label">${escapeFlowAiTextHtml(visibleLabel)}</span>`;
}

function escapeFlowAiTextHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function getRevisionGraphWebviewFlowAiTextButtonIcon(busy: boolean): string {
  return busy
    ? [
      '<svg class="flow-ai-text-stop-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">',
      '<rect x="4" y="4" width="8" height="8" rx="1"></rect>',
      '</svg>'
    ].join('')
    : [
      '<svg class="flow-ai-text-sparkle-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">',
      '<path d="M7.5 1 8.7 4.3 12 5.5 8.7 6.7 7.5 10 6.3 6.7 3 5.5 6.3 4.3 7.5 1Z"></path>',
      '<path d="M12.5 9.2 13.1 10.9 14.8 11.5 13.1 12.1 12.5 13.8 11.9 12.1 10.2 11.5 11.9 10.9 12.5 9.2Z"></path>',
      '</svg>'
    ].join('');
}
