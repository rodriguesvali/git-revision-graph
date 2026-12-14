function createAdvancePushDialog(post: (message: RevisionGraphProtocol.MessageOf<'advance-push'>) => void) {
  const dialog = requireRevisionGraphElement<HTMLDialogElement>('advancePush');
  const form = requireRevisionGraphElement<HTMLFormElement>('advancePushForm');
  const local = requireRevisionGraphElement<HTMLInputElement>('pushLocal');
  const branch = requireRevisionGraphElement<HTMLInputElement>('pushBranch');
  const branches = requireRevisionGraphElement<HTMLDivElement>('pushBranches');
  const toggle = requireRevisionGraphElement<HTMLButtonElement>('pushBranchToggle');
  const remote = requireRevisionGraphElement<HTMLSelectElement>('pushRemote');
  const known = requireRevisionGraphElement<HTMLInputElement>('pushKnown');
  const unknown = requireRevisionGraphElement<HTMLInputElement>('pushUnknown');
  const clear = requireRevisionGraphElement<HTMLButtonElement>('pushClear');
  const tags = requireRevisionGraphElement<HTMLInputElement>('pushTags');
  const track = requireRevisionGraphElement<HTMLInputElement>('pushTrack');
  const preview = requireRevisionGraphElement<HTMLOutputElement>('pushPreview');
  const warning = requireRevisionGraphElement<HTMLParagraphElement>('pushUpstreamWarning');
  let source: RevisionGraphWebviewHostReference | undefined;
  let upstream: string | undefined;
  let references: readonly string[] = [];
  const combobox = createRemoteBranchCombobox(branch, branches, toggle, updatePreview);

  function option(name: string): HTMLOptionElement {
    const element = document.createElement('option');
    element.value = name;
    element.textContent = name;
    return element;
  }

  function updatePreview(): void {
    clear.hidden = !known.checked && !unknown.checked;
    const current = upstream ?? graphText('none');
    const destination = remote.value + '/' + branch.value;
    preview.textContent = track.checked && destination !== current
      ? graphText('Upstream: {0} → {1}', current, destination)
      : graphText('Upstream: {0}', current);
  }

  function updateBranches(): void {
    combobox.setOptions(remote.value, references);
    updatePreview();
  }

  function show(state: RevisionGraphWebviewHostState | null, reviewUpstream = false): void {
    if (!state?.remoteNames?.length || state.loading || dialog.open) return;
    source = state.references.find(ref => ref.kind === 'head' && ref.name === state.currentHeadName);
    if (!source) return;
    references = state.remoteBranches ?? state.references.filter(ref => ref.kind === 'remote').map(ref => ref.name);
    upstream = state.currentHeadUpstreamName;
    remote.replaceChildren(...state.remoteNames.map(option));
    remote.value = state.remoteNames.find(name => name === state.currentHeadUpstreamRemote)
      ?? state.remoteNames.find(name => upstream?.startsWith(name + '/'))
      ?? (state.remoteNames.includes('origin') ? 'origin' : state.remoteNames[0]);
    local.value = branch.value = source.name;
    known.checked = unknown.checked = tags.checked = false;
    track.checked = true;
    warning.hidden = !reviewUpstream;
    warning.textContent = reviewUpstream
      ? graphText('Local branch {0} tracks {1}. The branch names differ; review the destination before pushing.', source.name, upstream ?? '')
      : '';
    updateBranches();
    dialog.showModal();
    branch.focus();
    branch.select();
  }

  function close(): void {
    combobox.close();
    source = undefined;
    references = [];
    if (dialog.open) dialog.close();
  }

  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('cancel', close);
  requireRevisionGraphElement('advancePushClose').addEventListener('click', close);
  requireRevisionGraphElement('pushCancel').addEventListener('click', close);
  remote.addEventListener('change', updateBranches);
  form.addEventListener('input', updatePreview);
  clear.addEventListener('click', () => {
    known.checked = unknown.checked = false;
    updatePreview();
    known.focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || !source || !branch.value.trim() || !remote.value) return;
    post({
      type: 'advance-push', localBranch: source.name, commitHash: source.hash,
      remote: remote.value, remoteBranch: branch.value,
      mode: known.checked ? 'force-with-lease' : unknown.checked ? 'force' : 'normal',
      includeTags: tags.checked, setUpstream: track.checked
    });
    close();
  });
  return { show, close };
}

function populatePushModeMenu(menu: HTMLDivElement, showDialog: () => void): void {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'reload-cache-menu-button';
  button.textContent = graphText('Advance Push...');
  button.setAttribute('role', 'menuitem');
  button.addEventListener('click', event => { event.stopPropagation(); showDialog(); });
  menu.replaceChildren(button);
}
