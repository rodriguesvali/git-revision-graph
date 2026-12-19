interface RevisionGraphFlowPreviewParts {
  nameBox: HTMLElement; name: HTMLElement; context: HTMLElement; effects: HTMLElement; status: HTMLElement;
  toggle: HTMLButtonElement; details: HTMLElement; retry: HTMLButtonElement; hideContext: boolean;
}
interface RevisionGraphFlowPreviewElementOptions {
  readonly hideContext?: boolean;
}
interface RevisionGraphFlowDialogHeaderElements {
  readonly header: HTMLElement;
  readonly title: HTMLElement;
  readonly context: HTMLElement;
  readonly contextText: HTMLElement;
  readonly closeButton: HTMLButtonElement;
}
interface RevisionGraphFlowDialogFooterElements {
  readonly footer: HTMLElement;
  readonly cancelButton: HTMLButtonElement;
  readonly submitButton: HTMLButtonElement;
}
const revisionGraphFlowPreviewParts = new WeakMap<HTMLElement, RevisionGraphFlowPreviewParts>();

function getRevisionGraphFlowBranchIconMarkup(className?: string): string {
  const classAttr = className ? ` class="${className}"` : '';
  return `<svg${classAttr} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5 3.25a2.25 2.25 0 1 1 1.5 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 5 3.25Zm6 0a2.25 2.25 0 1 1 1.5 2.122v.878A2.25 2.25 0 0 1 10.25 8.5H6.5V7h3.75a.75.75 0 0 0 .75-.75v-.878A2.25 2.25 0 0 1 11 3.25Zm-6.75 0a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Zm6 0a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0ZM4.25 12.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z"></path></svg>`;
}

function createRevisionGraphFlowDialogHeader(
  titleId: string,
  contextId: string,
  onClose: () => void
): RevisionGraphFlowDialogHeaderElements {
  const header = document.createElement('header');
  header.className = 'flow-dialog-header';
  const heading = document.createElement('div');
  heading.className = 'flow-dialog-heading';
  const title = document.createElement('h2');
  title.id = titleId;
  title.className = 'flow-dialog-title';
  const context = document.createElement('div');
  context.id = contextId;
  context.className = 'flow-dialog-context';
  context.hidden = true;
  const contextIcon = document.createElement('span');
  contextIcon.innerHTML = getRevisionGraphFlowBranchIconMarkup();
  const contextText = document.createElement('span');
  contextText.className = 'flow-dialog-context-text';
  context.append(contextIcon, contextText);
  heading.append(title, context);

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'flow-dialog-close';
  closeButton.textContent = '×';
  const closeLabel = graphText('Close');
  closeButton.title = closeLabel;
  closeButton.setAttribute('aria-label', closeLabel);
  closeButton.addEventListener('click', onClose);

  header.append(heading, closeButton);
  return { header, title, context, contextText, closeButton };
}

function createRevisionGraphFlowDialogFooter(
  submitLabel: string,
  onCancel: () => void
): RevisionGraphFlowDialogFooterElements {
  const footer = document.createElement('footer');
  footer.className = 'flow-dialog-actions';
  const cancelButton = document.createElement('button');
  cancelButton.className = 'flow-dialog-button';
  cancelButton.type = 'button';
  cancelButton.textContent = graphText('Cancel');
  cancelButton.addEventListener('click', onCancel);
  const submitButton = document.createElement('button');
  submitButton.className = 'flow-dialog-button primary';
  submitButton.type = 'submit';
  submitButton.textContent = submitLabel;
  footer.append(cancelButton, submitButton);
  return { footer, cancelButton, submitButton };
}

function createRevisionGraphFlowPreviewElement(
  id: string,
  options?: RevisionGraphFlowPreviewElementOptions
): HTMLElement {
  const root = document.createElement('section');
  root.id = id;
  root.className = 'flow-form-preview';
  root.dataset.state = 'neutral';
  root.setAttribute('aria-label', graphText('Operation preview'));

  const header = document.createElement('div');
  header.className = 'flow-preview-header';
  const label = document.createElement('span');
  label.className = 'flow-preview-label';
  label.textContent = graphText('New branch');
  const status = document.createElement('span');
  status.className = 'flow-preview-status';
  status.dataset.state = 'neutral';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  header.append(label, status);

  const nameRow = document.createElement('div');
  nameRow.className = 'flow-preview-name-row';
  const branchIcon = document.createElement('span');
  branchIcon.innerHTML = getRevisionGraphFlowBranchIconMarkup('flow-preview-branch-icon');
  const nameBox = document.createElement('code');
  nameBox.className = 'flow-preview-name';
  nameBox.dataset.empty = 'true';
  const name = document.createElement('span');
  name.className = 'flow-preview-name-text';
  nameBox.appendChild(name);
  nameRow.append(branchIcon, nameBox);

  const meta = document.createElement('div');
  meta.className = 'flow-preview-meta';
  const context = document.createElement('div');
  context.className = 'flow-preview-context';
  const effects = document.createElement('div');
  effects.className = 'flow-preview-effects';
  meta.append(context, effects);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'flow-preview-toggle';
  const chevron = document.createElement('span');
  chevron.className = 'flow-preview-toggle-chevron';
  chevron.textContent = '▸';
  chevron.setAttribute('aria-hidden', 'true');
  const toggleText = document.createElement('span');
  toggleText.textContent = graphText('Validation details and full name');
  toggle.append(chevron, toggleText);
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', id + 'Details');

  const details = document.createElement('div');
  details.id = id + 'Details';
  details.className = 'flow-preview-details';
  details.tabIndex = 0;
  details.hidden = true;
  toggle.addEventListener('click', () => {
    details.hidden = !details.hidden;
    toggle.setAttribute('aria-expanded', String(!details.hidden));
  });

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'flow-preview-toggle';
  retry.textContent = graphText('Retry preview');
  retry.hidden = true;

  root.append(header, nameRow, meta, toggle, details, retry);
  revisionGraphFlowPreviewParts.set(root, {
    nameBox, name, context, effects, status, toggle, details, retry,
    hideContext: options?.hideContext === true
  });
  return root;
}

function setRevisionGraphFlowPreviewPending(root: HTMLElement, retain: boolean): void {
  const parts = revisionGraphFlowPreviewParts.get(root);
  if (!parts) { if (!retain) root.textContent = graphText('Loading operation preview…'); return; }
  if (!retain) {
    parts.name.textContent = graphText('Preparing preview…');
    parts.nameBox.dataset.empty = 'true';
    parts.context.textContent = '';
    parts.effects.textContent = '';
    parts.details.textContent = '';
    parts.details.hidden = true;
    parts.toggle.setAttribute('aria-expanded', 'false');
  }
  root.dataset.state = 'neutral';
  parts.status.textContent = retain ? graphText('Checking updated name…') : graphText('Loading operation preview…');
  parts.status.dataset.state = 'neutral';
  parts.status.setAttribute('aria-busy', 'true');
}

function renderRevisionGraphFlowPreview(root: HTMLElement, message: Pick<RevisionGraphProtocol.FlowFormPreview, 'status' | 'text' | 'summary'>): void {
  const parts = revisionGraphFlowPreviewParts.get(root);
  if (!parts) { root.textContent = message.text; return; }
  const summary = message.summary;
  if (summary) {
    const isEmptyName = summary.branchName === graphText('Enter a branch name')
      || summary.branchName === graphText('Name unavailable');
    parts.name.textContent = summary.branchName;
    parts.nameBox.dataset.empty = String(isEmptyName);
    parts.context.textContent = parts.hideContext ? '' : formatRevisionGraphFlowPreviewLine(summary.context);
    parts.effects.textContent = formatRevisionGraphFlowPreviewLine(summary.effects);
    parts.status.textContent = summary.validation;
    parts.status.dataset.state = summary.validationState;
    root.dataset.state = summary.validationState;
    parts.details.textContent = `${summary.branchName}\n${summary.context}\n${summary.effects}\n\n${summary.validation}\n${summary.details}`;
  } else {
    parts.name.textContent = graphText('Preview unavailable');
    parts.nameBox.dataset.empty = 'true';
    parts.context.textContent = '';
    parts.effects.textContent = '';
    parts.status.textContent = message.text;
    parts.status.dataset.state = 'neutral';
    root.dataset.state = 'neutral';
    parts.details.textContent = message.text;
  }
  parts.status.setAttribute('aria-busy', 'false');
}

function formatRevisionGraphFlowPreviewLine(value: string): string {
  return value.replace(/\s*\n+\s*/g, ' · ').trim();
}

function setRevisionGraphFlowPreviewRetry(root: HTMLElement, callback?: () => void): void {
  const parts = revisionGraphFlowPreviewParts.get(root);
  if (!parts) return;
  if (!callback && document.activeElement === parts.retry) {
    parts.status.tabIndex = -1;
    parts.status.focus();
  }
  parts.retry.hidden = !callback;
  parts.retry.onclick = callback ?? null;
}
