type RevisionGraphWebviewFlowBranchInputName =
  | 'taskDevInput'
  | 'shortNameInput'
  | 'nameInput'
  | 'descriptionInput';

type RevisionGraphWebviewFlowAiBranchKind = Extract<
  RevisionGraphWebviewFlowBranchKind,
  'release' | 'feature' | 'task' | 'bug' | 'hotfix'
>;

interface RevisionGraphWebviewFlowBranchValidationError {
  readonly message: string;
  readonly input: RevisionGraphWebviewFlowBranchInputName;
}

interface RevisionGraphWebviewFlowBranchDialogCopy {
  readonly title: string;
  readonly submitLabel: string;
}

interface RevisionGraphWebviewFlowBranchDialogElements {
  readonly backdrop: HTMLElement;
  readonly title: HTMLElement;
  readonly preview: HTMLElement;
  readonly submitButton: HTMLButtonElement;
  readonly nameLabel: HTMLLabelElement;
  readonly nameInput: HTMLInputElement;
  readonly taskDevLabel: HTMLLabelElement;
  readonly taskDevText: HTMLElement;
  readonly taskDevInput: HTMLInputElement;
  readonly shortNameLabel: HTMLLabelElement;
  readonly shortNameInput: HTMLInputElement;
  readonly descriptionInput: HTMLTextAreaElement;
  readonly descriptionAiButton: HTMLButtonElement;
  readonly error: HTMLElement;
}

interface RevisionGraphWebviewFlowBranchDialogController {
  readonly show: (
    target: RevisionGraphWebviewTarget,
    branchKind: RevisionGraphWebviewFlowBranchKind
  ) => void;
  readonly close: () => void;
  readonly reset: () => void;
  readonly showImprovementResult: (
    result: Extract<RevisionGraphWebviewHostMessage, { readonly type: 'set-flow-ai-text-result' }>
  ) => void;
}

interface RevisionGraphWebviewFlowBranchDialogDependencies {
  readonly preview: RevisionGraphFlowPreviewController;
  readonly closeContextMenu: () => void;
  readonly submit: (
    target: RevisionGraphWebviewTarget,
    branchKind: RevisionGraphWebviewFlowBranchKind,
    name: string,
    description: string
  ) => Promise<RevisionGraphFlowFormResponse>;
  readonly improveBranchText: (
    sourceRefName: string,
    branchKind: RevisionGraphWebviewFlowAiBranchKind,
    branchName: string,
    text: string
  ) => number;
  readonly cancelImprovement: (
    requestId: number,
    branchKind: RevisionGraphWebviewFlowAiBranchKind
  ) => void;
}

function showRevisionGraphWebviewFlowBranchForm(
  message: Extract<RevisionGraphWebviewHostMessage, { readonly type: 'show-flow-branch-form' }>,
  targets: readonly RevisionGraphWebviewTarget[],
  showForm: (target: RevisionGraphWebviewTarget, branchKind: RevisionGraphWebviewFlowBranchKind) => void
): void {
  const target = targets.find((candidate) => candidate.kind !== 'commit' && candidate.name === message.sourceRefName);
  if (target) {
    showForm(target, message.branchKind);
  }
}

function getRevisionGraphWebviewFlowBranchValidationError(
  branchKind: RevisionGraphWebviewFlowBranchKind,
  taskDev: string,
  shortName: string,
  name: string,
  description: string
): RevisionGraphWebviewFlowBranchValidationError | null {
  const usesStructuredName = isRevisionGraphWebviewStructuredFlowBranchKind(branchKind);
  if (branchKind === 'task' && !/^[0-9]+$/.test(taskDev)) {
    return { message: graphText('Dev Task must be a number.'), input: 'taskDevInput' };
  }
  if ((branchKind === 'hotfix' || branchKind === 'bug') && !taskDev) {
    const label = branchKind === 'hotfix' ? graphText('Hotfix ID') : graphText('Bug ID');
    return { message: graphText('{0} is required.', label), input: 'taskDevInput' };
  }
  if (usesStructuredName && !shortName) {
    return { message: graphText('Short name is required.'), input: 'shortNameInput' };
  }
  if (usesStructuredName && !isRevisionGraphWebviewValidFlowBranchNameSuffix(name)) {
    return {
      message: graphText('Short name must be valid in a Git branch name and cannot contain spaces or Git ref characters.'),
      input: 'shortNameInput'
    };
  }
  if (!usesStructuredName && !name) {
    return { message: graphText('Name is required.'), input: 'nameInput' };
  }
  if (!description) {
    return { message: graphText('Description is required.'), input: 'descriptionInput' };
  }
  return null;
}

function createRevisionGraphWebviewFlowBranchDialogController(
  dependencies: RevisionGraphWebviewFlowBranchDialogDependencies
): RevisionGraphWebviewFlowBranchDialogController {
  let elements: RevisionGraphWebviewFlowBranchDialogElements | null = null;
  let target: RevisionGraphWebviewTarget | null = null;
  let branchKind: RevisionGraphWebviewFlowBranchKind | null = null;
  let pendingRequestId: number | undefined;
  const focus = createRevisionGraphFlowDialogFocus(close);
  const submission = createRevisionGraphFlowSubmissionUi(ensureDialog, close, focus.focus);

  function show(nextTarget: RevisionGraphWebviewTarget, nextBranchKind: RevisionGraphWebviewFlowBranchKind): void {
    if (submission.isPending()) return;
    focus.capture();
    dependencies.closeContextMenu();
    submission.reset();
    cancelPendingImprovement();
    const dialog = ensureDialog();
    const copy = getRevisionGraphWebviewFlowBranchDialogCopy(nextBranchKind);
    const usesStructuredName = isRevisionGraphWebviewStructuredFlowBranchKind(nextBranchKind);
    target = nextTarget;
    branchKind = nextBranchKind;
    dialog.title.textContent = copy.title;
    dialog.submitButton.textContent = copy.submitLabel;
    dialog.nameLabel.hidden = usesStructuredName;
    dialog.nameInput.required = !usesStructuredName;
    dialog.nameInput.setAttribute('aria-required', String(!usesStructuredName));
    dialog.taskDevLabel.hidden = !usesStructuredName;
    dialog.taskDevInput.required = usesStructuredName;
    dialog.taskDevInput.setAttribute('aria-required', String(usesStructuredName));
    dialog.taskDevText.textContent = nextBranchKind === 'bug'
      ? graphText('Bug ID *')
      : nextBranchKind === 'hotfix' ? graphText('Hotfix ID *') : graphText('Dev Task *');
    dialog.taskDevInput.inputMode = nextBranchKind === 'task' ? 'numeric' : 'text';
    dialog.shortNameLabel.hidden = !usesStructuredName;
    dialog.shortNameInput.required = usesStructuredName;
    dialog.shortNameInput.setAttribute('aria-required', String(usesStructuredName));
    dialog.nameInput.value = '';
    dialog.taskDevInput.value = '';
    dialog.shortNameInput.value = '';
    dialog.descriptionInput.value = '';
    dialog.descriptionAiButton.hidden = !isRevisionGraphWebviewFlowAiBranchKind(nextBranchKind);
    syncAiAction();
    setError('');
    dialog.backdrop.hidden = false;
    syncPreview();
    document.body.classList.add('flow-dialog-open');
    focus.open(dialog.backdrop, usesStructuredName ? dialog.taskDevInput : dialog.nameInput);
  }

  function close(): void {
    if (submission.isPending()) return;
    if (!elements) {
      return;
    }
    cancelPendingImprovement();
    dependencies.preview.reset();
    elements.backdrop.hidden = true;
    target = null;
    branchKind = null;
    document.body.classList.remove('flow-dialog-open');
    focus.close();
  }

  function showImprovementResult(
    result: Extract<RevisionGraphWebviewHostMessage, { readonly type: 'set-flow-ai-text-result' }>
  ): void {
    if (result.surface !== branchKind || result.field !== 'description'
      || result.requestId !== pendingRequestId) return;
    pendingRequestId = undefined;
    syncAiAction();
    if (result.status === 'ready' && typeof result.content === 'string') {
      ensureDialog().descriptionInput.value = result.content;
      syncAiAction();
    }
  }

  function improveBranchText(): void {
    const dialog = ensureDialog();
    if (!target || !isRevisionGraphWebviewFlowAiBranchKind(branchKind)) return;
    const branchName = getRevisionGraphWebviewFlowAiBranchName(dialog, branchKind);
    const text = dialog.descriptionInput.value.trim();
    if (!branchName || !text) return;
    cancelPendingImprovement();
    pendingRequestId = dependencies.improveBranchText(target.name, branchKind, branchName, text);
    syncAiAction();
  }

  function toggleBranchTextImprovement(): void {
    if (pendingRequestId !== undefined) {
      cancelPendingImprovement();
      syncAiAction();
      return;
    }
    improveBranchText();
  }

  function cancelPendingImprovement(): void {
    if (pendingRequestId === undefined) return;
    const requestId = pendingRequestId;
    pendingRequestId = undefined;
    if (isRevisionGraphWebviewFlowAiBranchKind(branchKind)) {
      dependencies.cancelImprovement(requestId, branchKind);
    }
  }

  function handleBranchInput(): void {
    cancelPendingImprovement();
    syncAiAction();
    syncPreview();
  }

  function syncPreview(): void {
    if (!target || !branchKind || !elements) return;
    const id = elements.taskDevInput.value.trim();
    const shortName = elements.shortNameInput.value.trim();
    const name = isRevisionGraphWebviewStructuredFlowBranchKind(branchKind)
      ? (id && shortName ? id + '-' + shortName : '') : elements.nameInput.value.trim();
    dependencies.preview.update({ type: 'start-flow-branch', branchKind, sourceRefName: target.name, name }, elements.preview);
  }

  function syncAiAction(): void {
    if (!elements) return;
    const enabled = isRevisionGraphWebviewFlowAiBranchKind(branchKind)
      && !!target
      && !!getRevisionGraphWebviewFlowAiBranchName(elements, branchKind)
      && !!elements.descriptionInput.value.trim();
    setRevisionGraphWebviewFlowAiTextButtonState(
      elements.descriptionAiButton,
      enabled,
      pendingRequestId !== undefined
    );
  }

  function submit(event: Event): void {
    event.preventDefault();
    if (submission.isPending()) return;
    const dialog = ensureDialog();
    if (!target || !branchKind) {
      close();
      return;
    }
    const taskDev = dialog.taskDevInput.value.trim();
    const shortName = dialog.shortNameInput.value.trim();
    const name = isRevisionGraphWebviewStructuredFlowBranchKind(branchKind)
      ? taskDev + '-' + shortName
      : dialog.nameInput.value.trim();
    const description = dialog.descriptionInput.value.trim();
    const validationError = getRevisionGraphWebviewFlowBranchValidationError(
      branchKind,
      taskDev,
      shortName,
      name,
      description
    );
    if (validationError) {
      setError(validationError.message);
      dialog[validationError.input].focus();
      return;
    }
    const submittedTarget = target;
    const submittedKind = branchKind;
    cancelPendingImprovement();
    syncAiAction();
    void submission.run(() => dependencies.submit(submittedTarget, submittedKind, name, description));
  }

  function setError(message: string): void {
    const error = ensureDialog().error;
    error.textContent = message;
    error.hidden = !message;
  }

  function ensureDialog(): RevisionGraphWebviewFlowBranchDialogElements {
    if (elements) {
      return elements;
    }
    const backdrop = document.createElement('div');
    backdrop.id = 'flowBranchDialog';
    backdrop.className = 'flow-dialog-backdrop';
    backdrop.hidden = true;

    const form = document.createElement('form');
    form.className = 'flow-dialog';
    form.setAttribute('role', 'dialog');
    form.setAttribute('aria-modal', 'true');
    form.setAttribute('aria-labelledby', 'flowBranchDialogTitle');

    const title = document.createElement('h2');
    title.id = 'flowBranchDialogTitle';
    title.className = 'flow-dialog-title';
    form.appendChild(title);
    const preview = createRevisionGraphFlowPreviewElement('flowBranchPreview');
    form.appendChild(preview);

    const name = createRevisionGraphWebviewFlowBranchTextField('flowBranchNameInput', graphText('Name *'), 240);
    name.label.id = 'flowBranchNameLabel';
    form.appendChild(name.label);

    const taskDev = createRevisionGraphWebviewFlowBranchTextField('flowBranchTaskDevInput', graphText('Dev Task *'), 40);
    taskDev.label.id = 'flowBranchTaskDevLabel';
    taskDev.label.hidden = true;
    taskDev.input.inputMode = 'numeric';
    form.appendChild(taskDev.label);

    const shortName = createRevisionGraphWebviewFlowBranchTextField('flowBranchShortNameInput', graphText('Short name *'), 199);
    shortName.label.id = 'flowBranchShortNameLabel';
    shortName.label.hidden = true;
    form.appendChild(shortName.label);

    const descriptionLabel = document.createElement('label');
    descriptionLabel.className = 'flow-form-field';
    descriptionLabel.setAttribute('for', 'flowBranchDescriptionInput');
    const descriptionText = document.createElement('span');
    descriptionText.className = 'flow-form-label';
    descriptionText.textContent = graphText('Description *');
    const descriptionInput = document.createElement('textarea');
    descriptionInput.id = 'flowBranchDescriptionInput';
    descriptionInput.className = 'flow-form-input flow-form-textarea';
    descriptionInput.required = true;
    descriptionInput.setAttribute('aria-required', 'true');
    descriptionInput.maxLength = 2048;
    const descriptionRow = document.createElement('div');
    descriptionRow.className = 'flow-ai-field-row';
    const descriptionAiButton = createRevisionGraphWebviewFlowAiTextButton(graphText('Improve with AI'));
    descriptionAiButton.hidden = true;
    descriptionRow.append(descriptionInput, descriptionAiButton);
    descriptionLabel.append(descriptionText, descriptionRow);
    form.appendChild(descriptionLabel);

    const error = document.createElement('div');
    error.className = 'flow-form-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;
    form.appendChild(error);

    const actions = document.createElement('div');
    actions.className = 'flow-dialog-actions';
    const cancelButton = document.createElement('button');
    cancelButton.className = 'flow-dialog-button';
    cancelButton.type = 'button';
    cancelButton.textContent = graphText('Cancel');
    const submitButton = document.createElement('button');
    submitButton.className = 'flow-dialog-button primary';
    submitButton.type = 'submit';
    submitButton.textContent = graphText('Create Release');
    actions.append(cancelButton, submitButton);
    form.appendChild(actions);
    backdrop.appendChild(form);
    document.body.appendChild(backdrop);

    elements = {
      backdrop,
      title,
      preview,
      submitButton,
      nameLabel: name.label,
      nameInput: name.input,
      taskDevLabel: taskDev.label,
      taskDevText: taskDev.text,
      taskDevInput: taskDev.input,
      shortNameLabel: shortName.label,
      shortNameInput: shortName.input,
      descriptionInput,
      descriptionAiButton,
      error
    };
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        close();
      }
    });
    cancelButton.addEventListener('click', close);
    descriptionAiButton.addEventListener('click', toggleBranchTextImprovement);
    name.input.addEventListener('input', handleBranchInput);
    taskDev.input.addEventListener('input', handleBranchInput);
    shortName.input.addEventListener('input', handleBranchInput);
    descriptionInput.addEventListener('input', handleBranchInput);
    form.addEventListener('keydown', focus.keydown);
    form.addEventListener('submit', submit);
    return elements;
  }

  return { show, close, reset: () => { focus.discard(); submission.reset(); close(); }, showImprovementResult };
}

function createRevisionGraphWebviewFlowBranchTextField(
  inputId: string,
  labelText: string,
  maxLength: number
): { readonly label: HTMLLabelElement; readonly text: HTMLElement; readonly input: HTMLInputElement } {
  const label = document.createElement('label');
  label.className = 'flow-form-field';
  label.setAttribute('for', inputId);
  const text = document.createElement('span');
  text.className = 'flow-form-label';
  text.textContent = labelText;
  const input = document.createElement('input');
  input.id = inputId;
  input.className = 'flow-form-input';
  input.type = 'text';
  input.required = true;
  input.setAttribute('aria-required', 'true');
  input.maxLength = maxLength;
  input.autocomplete = 'off';
  label.append(text, input);
  return { label, text, input };
}

function isRevisionGraphWebviewStructuredFlowBranchKind(branchKind: RevisionGraphWebviewFlowBranchKind): boolean {
  return branchKind === 'task' || branchKind === 'bug' || branchKind === 'hotfix';
}

function isRevisionGraphWebviewValidFlowBranchNameSuffix(name: string): boolean {
  return !name.startsWith('-')
    && name !== '@'
    && !name.startsWith('/')
    && !name.endsWith('/')
    && !name.includes('//')
    && !name.includes('..')
    && !name.includes('@{')
    && !name.endsWith('.')
    && !name.split('/').some((part) => part.startsWith('.') || part.toLowerCase().endsWith('.lock'))
    && !/[\x00-\x20\x7f~^:?*[\\]/.test(name);
}

function isRevisionGraphWebviewFlowAiBranchKind(
  branchKind: RevisionGraphWebviewFlowBranchKind | null
): branchKind is RevisionGraphWebviewFlowAiBranchKind {
  return branchKind === 'release' || branchKind === 'feature'
    || branchKind === 'task' || branchKind === 'bug' || branchKind === 'hotfix';
}

function getRevisionGraphWebviewFlowAiBranchName(
  elements: RevisionGraphWebviewFlowBranchDialogElements,
  branchKind: RevisionGraphWebviewFlowAiBranchKind
): string {
  if (branchKind === 'release' || branchKind === 'feature') {
    return elements.nameInput.value.trim();
  }
  const id = elements.taskDevInput.value.trim();
  const shortName = elements.shortNameInput.value.trim();
  if (branchKind === 'task' && !/^[0-9]+$/.test(id)) return '';
  return id && shortName ? `${id}-${shortName}` : '';
}

function getRevisionGraphWebviewFlowBranchDialogCopy(
  branchKind: RevisionGraphWebviewFlowBranchKind
): RevisionGraphWebviewFlowBranchDialogCopy {
  if (branchKind === 'task') {
    return { title: graphText('Start New Task'), submitLabel: graphText('Create Task') };
  }
  if (branchKind === 'feature') {
    return { title: graphText('Start New Feature'), submitLabel: graphText('Create Feature') };
  }
  if (branchKind === 'package') {
    return { title: graphText('Start New Package'), submitLabel: graphText('Create Package') };
  }
  if (branchKind === 'hotfix') {
    return { title: graphText('Start New Hot Fix'), submitLabel: graphText('Create Hot Fix') };
  }
  if (branchKind === 'bug') {
    return { title: graphText('Start New Bug'), submitLabel: graphText('Create Bug') };
  }
  return { title: graphText('Start New Release'), submitLabel: graphText('Create Release') };
}
