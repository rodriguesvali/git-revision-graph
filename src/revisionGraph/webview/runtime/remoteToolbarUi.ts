interface RevisionGraphWebviewRemoteToolbarControls {
  readonly pullButton: HTMLButtonElement | null;
  readonly pushButton: HTMLButtonElement | null;
  readonly pushMenuButton: HTMLButtonElement | null;
  readonly syncButton: HTMLButtonElement | null;
}

function syncRevisionGraphWebviewRemoteToolbarUi(
  controls: RevisionGraphWebviewRemoteToolbarControls,
  toolbarBusy: boolean,
  canUseCurrentHeadRemote: boolean,
  upstreamLabel: string,
  canPublishCurrentHead = false,
  canAdvancePush = false
): void {
  syncRevisionGraphWebviewRemoteToolbarButton(
    controls.pullButton,
    toolbarBusy || !canUseCurrentHeadRemote,
    graphText('Pull from {0}', upstreamLabel)
  );
  syncRevisionGraphWebviewRemoteToolbarButton(
    controls.pushButton,
    toolbarBusy || !(canUseCurrentHeadRemote || canPublishCurrentHead),
    canPublishCurrentHead ? graphText('Publish Branch to Remote') : graphText('Push to {0}', upstreamLabel)
  );
  syncRevisionGraphWebviewRemoteToolbarButton(
    controls.pushMenuButton,
    toolbarBusy || !(canUseCurrentHeadRemote || canAdvancePush),
    canUseCurrentHeadRemote ? graphText('More push options for {0}', upstreamLabel) : graphText('More push options')
  );
  controls.pushButton?.setAttribute('data-push-action', canPublishCurrentHead ? 'publish' : 'push');
  if (controls.pushMenuButton) {
    controls.pushMenuButton.hidden = canPublishCurrentHead && !canAdvancePush;
  }
  syncRevisionGraphWebviewRemoteToolbarButton(
    controls.syncButton,
    toolbarBusy || !canUseCurrentHeadRemote,
    graphText('Sync with {0}', upstreamLabel)
  );
}

function syncRevisionGraphWebviewRemoteToolbarButton(
  button: HTMLButtonElement | null,
  disabled: boolean,
  title: string
): void {
  if (button === null) {
    return;
  }
  button.disabled = disabled;
  button.title = title;
  button.setAttribute('aria-label', title);
}

function getRevisionGraphWebviewRemoteActionState(
  ready: boolean,
  references: readonly RevisionGraphWebviewHostReference[],
  headName: string | null,
  upstreamName: string | null,
  publishedNames: ReadonlySet<string>,
  remoteNames?: readonly string[]
) {
  const head = ready ? references.find((ref) => ref.kind === 'head' && ref.name === headName) : undefined;
  const published = !!headName && publishedNames.has(headName);
  return {
    canAdvancePush: !!head && !!remoteNames?.length,
    canUseCurrentHeadRemote: !!head && !!upstreamName && published,
    publishTarget: head && !published ? { ...head, kind: 'head' as const, revision: head.name, label: head.name } : undefined,
    upstreamLabel: upstreamName || graphText('upstream')
  };
}

function runRevisionGraphWebviewPrimaryPushAction(
  action: ReturnType<typeof getRevisionGraphWebviewRemoteActionState>,
  disabled: boolean,
  publish: (target: RevisionGraphWebviewTarget) => void,
  push: (mode: 'normal') => void
): void {
  if (disabled) {
    return;
  }
  if (action.publishTarget) {
    publish(action.publishTarget);
  } else if (action.canUseCurrentHeadRemote) {
    push('normal');
  }
}
