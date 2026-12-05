type RevisionGraphWebviewContextMenuAction =
  | 'apply-patch'
  | 'open-file-at-revision'
  | 'find-bug'
  | 'abort-merge'
  | 'checkout'
  | 'clear-selection'
  | 'compare-selected'
  | 'compare-with-worktree'
  | 'copy-hash'
  | 'copy-ref-name'
  | 'create-branch'
  | 'create-tag'
  | 'delete-ref'
  | 'delete-remote-tag'
  | 'focus-descendants'
  | 'focus-range'
  | 'merge'
  | 'publish-branch'
  | 'push-tag'
  | 'remote-tag-loading'
  | 'reset-to-commit'
  | 'retry-remote-tag-state'
  | 'show-log-range'
  | 'show-log-target'
  | 'stash-apply'
  | 'stash-drop'
  | 'stash-pop'
  | 'stash-save'
  | 'unified-diff';

interface RevisionGraphWebviewContextMenuItem {
  readonly section: string;
  readonly label: string;
  readonly action: RevisionGraphWebviewContextMenuAction;
  readonly submenu?: 'Copy' | 'Create';
  readonly primary?: boolean;
  readonly destructive?: boolean;
  readonly disabled?: boolean;
  readonly disabledReason?: string;
}

interface RevisionGraphWebviewContextMenuComparisonTargets {
  readonly base: RevisionGraphWebviewTarget;
  readonly compare: RevisionGraphWebviewTarget;
}

interface RevisionGraphWebviewContextMenuPlanInput {
  readonly target: RevisionGraphWebviewTarget;
  readonly comparisonTargets: RevisionGraphWebviewContextMenuComparisonTargets | null;
  readonly currentHeadName: string | null;
  readonly publishedLocalBranchNames: ReadonlySet<string>;
  readonly isWorkspaceDirty: boolean;
  readonly hasUnsavedChanges?: boolean;
  readonly hasMergeConflicts: boolean;
  readonly hasConflictedMerge: boolean;
  readonly mergeBlockedTargets: ReadonlySet<string>;
  readonly remoteTagState?: string;
  readonly focusRangeActionLabel: string | null;
  readonly focusDescendantsActionLabel: string | null;
}

interface RevisionGraphWebviewContextMenuPlan {
  readonly items: readonly RevisionGraphWebviewContextMenuItem[];
  readonly shouldRequestRemoteTagState: boolean;
}

function appendRevisionGraphMenuDisabledReason(button: HTMLButtonElement, reasonText: string): void {
  const reason = document.createElement('span');
  reason.className = 'context-menu-disabled-reason';
  reason.textContent = reasonText;
  button.appendChild(reason);
}

interface RevisionGraphWebviewContextSubmenuPlacementInput {
  readonly anchorLeft: number;
  readonly anchorRight: number;
  readonly anchorTop: number;
  readonly submenuWidth: number;
  readonly submenuHeight: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly margin?: number;
  readonly overlap?: number;
}

interface RevisionGraphWebviewContextSubmenuPlacement {
  readonly left: number;
  readonly top: number;
}

interface RevisionGraphWebviewContextSubmenuCloseScheduler {
  schedule(group: HTMLElement, close: () => void): void;
  cancel(group?: HTMLElement | null): void;
}

interface RevisionGraphWebviewDelayedActionScheduler<T> {
  schedule(target: T, action: () => void): void;
  cancel(target?: T | null): void;
}

function createRevisionGraphWebviewDelayedActionScheduler<T>(
  timer: Pick<Window, 'setTimeout' | 'clearTimeout'> = window,
  delayMs = 0
): RevisionGraphWebviewDelayedActionScheduler<T> {
  let timerId = 0;
  let pendingTarget: T | null = null;
  const cancel = (target: T | null = null) => {
    if (target && pendingTarget !== target) return;
    if (timerId) timer.clearTimeout(timerId);
    timerId = 0;
    pendingTarget = null;
  };
  return {
    schedule(target, action) {
      cancel();
      pendingTarget = target;
      timerId = timer.setTimeout(() => {
        timerId = 0;
        pendingTarget = null;
        action();
      }, delayMs);
    },
    cancel
  };
}

function calculateRevisionGraphWebviewContextSubmenuPlacement(
  input: RevisionGraphWebviewContextSubmenuPlacementInput
): RevisionGraphWebviewContextSubmenuPlacement {
  const margin = input.margin ?? 8;
  const overlap = input.overlap ?? 1;
  let left = input.anchorRight - overlap;
  if (left + input.submenuWidth > input.viewportWidth - margin) {
    left = input.anchorLeft - input.submenuWidth + overlap;
  }
  let top = input.anchorTop - 6;
  if (top + input.submenuHeight > input.viewportHeight - margin) {
    top = input.viewportHeight - input.submenuHeight - margin;
  }
  if (top < margin) {
    top = margin;
  }
  return {
    left: Math.max(margin, left),
    top
  };
}

function createRevisionGraphWebviewContextSubmenuCloseScheduler(
  timer: Pick<Window, 'setTimeout' | 'clearTimeout'> = window,
  delayMs = 120
): RevisionGraphWebviewContextSubmenuCloseScheduler {
  return createRevisionGraphWebviewDelayedActionScheduler(timer, delayMs);
}

function getRevisionGraphWebviewContextMenuComparisonTargets(
  selectedTargets: readonly RevisionGraphWebviewTarget[],
  target: RevisionGraphWebviewTarget
): RevisionGraphWebviewContextMenuComparisonTargets | null {
  if (selectedTargets.length !== 2) {
    return null;
  }
  const [base, compare] = selectedTargets;
  if (!base || !compare || !isRevisionGraphWebviewContextMenuSelectedTarget(base, compare, target)) {
    return null;
  }
  return { base, compare };
}

function createRevisionGraphWebviewContextMenuPlan(
  input: RevisionGraphWebviewContextMenuPlanInput
): RevisionGraphWebviewContextMenuPlan {
  if (input.comparisonTargets) {
    return {
      items: createRevisionGraphWebviewComparisonContextMenuItems(input),
      shouldRequestRemoteTagState: false
    };
  }
  return createRevisionGraphWebviewTargetContextMenuPlan(input);
}

function createRevisionGraphWebviewComparisonContextMenuItems(
  input: RevisionGraphWebviewContextMenuPlanInput
): RevisionGraphWebviewContextMenuItem[] {
  const items: RevisionGraphWebviewContextMenuItem[] = [];
  addRevisionGraphWebviewContextMenuItem(items, 'Compare', graphText('Compare'), 'compare-selected', { primary: true });
  addRevisionGraphWebviewContextMenuItem(items, 'Compare', graphText('Show Log'), 'show-log-range');
  addRevisionGraphWebviewContextMenuItem(items, 'Compare', graphText('Unified Diff'), 'unified-diff');
  if (input.focusRangeActionLabel) {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Compare',
      input.focusRangeActionLabel,
      'focus-range'
    );
  }
  addRevisionGraphWebviewInspectionItems(items, input.target, false);
  addRevisionGraphWebviewWorkspaceMutationItems(items, input);
  addRevisionGraphWebviewContextMenuItem(items, 'Selection', graphText('Clear Selection'), 'clear-selection');
  return items;
}

function createRevisionGraphWebviewTargetContextMenuPlan(
  input: RevisionGraphWebviewContextMenuPlanInput
): RevisionGraphWebviewContextMenuPlan {
  const items: RevisionGraphWebviewContextMenuItem[] = [];
  addRevisionGraphWebviewInspectionItems(items, input.target, true);
  if (input.target.kind === 'head' && input.target.name === input.currentHeadName) {
    const reasons: string[] = [];
    if (input.hasConflictedMerge) reasons.push(graphText('Resolve conflicts and complete or abort the merge.'));
    else if (input.hasMergeConflicts) reasons.push(graphText('Resolve conflicts in Source Control.'));
    if (input.isWorkspaceDirty) reasons.push(graphText('Clear workspace changes, including untracked files.'));
    if (input.hasUnsavedChanges) reasons.push(graphText('Save open files in this repository.'));
    addRevisionGraphWebviewContextMenuItem(items, 'Workspace', graphText('Apply Patch…'), 'apply-patch', {
      disabled: reasons.length > 0,
      ...(reasons.length ? { disabledReason: reasons.join(' ') } : {})
    });
  }
  addRevisionGraphWebviewContextMenuItem(
    items,
    'Compare',
    graphText('Compare With Worktree'),
    'compare-with-worktree'
  );
  addRevisionGraphWebviewNavigationItems(items, input);
  addRevisionGraphWebviewWorkspaceMutationItems(items, input);
  addRevisionGraphWebviewStashItems(items, input.target);
  addRevisionGraphWebviewCreationItems(items, input);
  const shouldRequestRemoteTagState = addRevisionGraphWebviewRemoteTagItems(items, input);
  addRevisionGraphWebviewReferenceMutationItems(items, input);
  return { items, shouldRequestRemoteTagState };
}

function addRevisionGraphWebviewInspectionItems(
  items: RevisionGraphWebviewContextMenuItem[],
  target: RevisionGraphWebviewTarget,
  includeTargetLog: boolean
): void {
  if (includeTargetLog) {
    addRevisionGraphWebviewContextMenuItem(items, 'Inspect', graphText('Show Log'), 'show-log-target');
    addRevisionGraphWebviewContextMenuItem(items, 'Inspect', graphText('Open File at Revision…'), 'open-file-at-revision');
  }
  addRevisionGraphWebviewContextMenuItem(items, 'Inspect', graphText('Find Bug Against HEAD…'), 'find-bug');
  addRevisionGraphWebviewContextMenuItem(
    items,
    'Inspect',
    graphText('Copy Hash'),
    'copy-hash',
    target.kind === 'commit' ? {} : { submenu: 'Copy' }
  );
  if (target.kind !== 'commit') {
    addRevisionGraphWebviewContextMenuItem(items, 'Inspect', graphText('Copy Ref Name'), 'copy-ref-name', {
      submenu: 'Copy'
    });
  }
}

function addRevisionGraphWebviewNavigationItems(
  items: RevisionGraphWebviewContextMenuItem[],
  input: RevisionGraphWebviewContextMenuPlanInput
): void {
  if (input.focusDescendantsActionLabel) {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Navigate',
      input.focusDescendantsActionLabel,
      'focus-descendants'
    );
  }
  if (canCheckoutRevisionGraphWebviewContextMenuTarget(input.target, input.currentHeadName)) {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Branch Operations',
      graphText('Checkout to: {0}', input.target.label || input.target.name),
      'checkout'
    );
  }
}

function addRevisionGraphWebviewWorkspaceMutationItems(
  items: RevisionGraphWebviewContextMenuItem[],
  input: RevisionGraphWebviewContextMenuPlanInput
): void {
  const isCurrentHead = isRevisionGraphWebviewContextMenuCurrentHead(
    input.target,
    input.currentHeadName
  );
  if (input.target.kind === 'head' && input.hasConflictedMerge) {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Destructive',
      graphText('Abort Merge'),
      'abort-merge',
      { destructive: true }
    );
  }
  if (input.target.kind !== 'head' && input.target.kind !== 'stash' && !isCurrentHead) {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Destructive',
      graphText('Reset to this'),
      'reset-to-commit',
      { destructive: true }
    );
  }
  if (
    input.target.kind === 'head'
    && input.isWorkspaceDirty
    && !input.hasMergeConflicts
  ) {
    addRevisionGraphWebviewContextMenuItem(items, 'Stash', graphText('Stash Save'), 'stash-save');
  }
}

function addRevisionGraphWebviewStashItems(
  items: RevisionGraphWebviewContextMenuItem[],
  target: RevisionGraphWebviewTarget
): void {
  if (target.kind !== 'stash') {
    return;
  }
  addRevisionGraphWebviewContextMenuItem(items, 'Stash', graphText('Stash Apply'), 'stash-apply');
  addRevisionGraphWebviewContextMenuItem(items, 'Stash', graphText('Stash Pop'), 'stash-pop');
  addRevisionGraphWebviewContextMenuItem(
    items,
    'Destructive',
    graphText('Remove Stash'),
    'stash-drop',
    { destructive: true }
  );
}

function addRevisionGraphWebviewCreationItems(
  items: RevisionGraphWebviewContextMenuItem[],
  input: RevisionGraphWebviewContextMenuPlanInput
): void {
  const target = input.target;
  if (
    (target.kind === 'head' || target.kind === 'branch')
    && !input.publishedLocalBranchNames.has(target.name)
  ) {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Create And Publish',
      graphText('Publish Branch to Remote'),
      'publish-branch'
    );
  }
  if (target.kind !== 'stash') {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Create And Publish',
      graphText('Create New Branch'),
      'create-branch',
      { submenu: 'Create' }
    );
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Create And Publish',
      graphText('Create Tag'),
      'create-tag',
      { submenu: 'Create' }
    );
  }
}

function addRevisionGraphWebviewRemoteTagItems(
  items: RevisionGraphWebviewContextMenuItem[],
  input: RevisionGraphWebviewContextMenuPlanInput
): boolean {
  if (input.target.kind !== 'tag') {
    return false;
  }
  if (input.remoteTagState === 'published') {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Destructive',
      graphText('Delete Remote Tag'),
      'delete-remote-tag',
      { destructive: true }
    );
    return false;
  }
  if (input.remoteTagState === 'unpublished') {
    addRevisionGraphWebviewContextMenuItem(items, 'Create And Publish', graphText('Push Tag to Remote'), 'push-tag');
    return false;
  }
  if (input.remoteTagState === 'unknown') {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Create And Publish',
      graphText('Retry Remote Tag Check'),
      'retry-remote-tag-state'
    );
    return false;
  }
  addRevisionGraphWebviewContextMenuItem(
    items,
    'Create And Publish',
    graphText('Checking Remote Tag...'),
    'remote-tag-loading',
    { disabled: true }
  );
  return true;
}

function addRevisionGraphWebviewReferenceMutationItems(
  items: RevisionGraphWebviewContextMenuItem[],
  input: RevisionGraphWebviewContextMenuPlanInput
): void {
  const target = input.target;
  if (
    target.kind === 'commit'
    || target.kind === 'stash'
    || isRevisionGraphWebviewContextMenuCurrentHead(target, input.currentHeadName)
  ) {
    return;
  }
  if (!(target.kind === 'remote' && target.name.endsWith('/HEAD'))) {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Destructive',
      getRevisionGraphWebviewContextMenuDeleteLabel(target),
      'delete-ref',
      { destructive: true }
    );
  }
  if (!input.mergeBlockedTargets.has(target.kind + '::' + target.name)) {
    addRevisionGraphWebviewContextMenuItem(
      items,
      'Branch Operations',
      graphText('Merge Into {0}', input.currentHeadName || graphText('Current HEAD')),
      'merge'
    );
  }
}

function addRevisionGraphWebviewContextMenuItem(
  items: RevisionGraphWebviewContextMenuItem[],
  section: string,
  label: string,
  action: RevisionGraphWebviewContextMenuAction,
  options: Pick<
    RevisionGraphWebviewContextMenuItem,
    'primary' | 'destructive' | 'disabled' | 'disabledReason' | 'submenu'
  > = {}
): void {
  items.push({ section, label, action, ...options });
}

function isRevisionGraphWebviewContextMenuSelectedTarget(
  base: RevisionGraphWebviewTarget,
  compare: RevisionGraphWebviewTarget,
  target: RevisionGraphWebviewTarget
): boolean {
  return base.id === target.id
    || compare.id === target.id
    || base.hash === target.hash
    || compare.hash === target.hash;
}

function isRevisionGraphWebviewContextMenuCurrentHead(
  target: RevisionGraphWebviewTarget,
  currentHeadName: string | null
): boolean {
  return target.kind === 'head'
    || (target.kind === 'branch' && !!currentHeadName && target.name === currentHeadName);
}

function canCheckoutRevisionGraphWebviewContextMenuTarget(
  target: RevisionGraphWebviewTarget,
  currentHeadName: string | null
): boolean {
  return target.kind !== 'commit'
    && target.kind !== 'tag'
    && target.kind !== 'stash'
    && !isRevisionGraphWebviewContextMenuCurrentHead(target, currentHeadName);
}

function getRevisionGraphWebviewContextMenuDeleteLabel(
  target: RevisionGraphWebviewTarget
): string {
  const targetLabel = target.label || target.name;
  if (target.kind === 'tag') {
    return graphText('Delete Tag: {0}', targetLabel);
  }
  if (target.kind === 'remote') {
    return graphText('Delete Remote Branch: {0}', targetLabel);
  }
  return graphText('Delete Branch: {0}', targetLabel);
}
