function createFetchDialog(post: (message: RevisionGraphProtocol.MessageOf<'fetch-selected'>) => void) {
  const dialog = requireRevisionGraphElement<HTMLDialogElement>('fetchDialog');
  const form = requireRevisionGraphElement<HTMLFormElement>('fetchForm');
  const remote = requireRevisionGraphElement<HTMLSelectElement>('fetchRemote');
  const all = requireRevisionGraphElement<HTMLInputElement>('fetchAllBranches');
  const branch = requireRevisionGraphElement<HTMLInputElement>('fetchBranch');
  const branches = requireRevisionGraphElement<HTMLDivElement>('fetchBranches');
  const toggle = requireRevisionGraphElement<HTMLButtonElement>('fetchBranchToggle');
  const tags = requireRevisionGraphElement<HTMLInputElement>('fetchTags');
  const status = requireRevisionGraphElement<HTMLOutputElement>('fetchTagsState');
  const prune = requireRevisionGraphElement<HTMLInputElement>('fetchPrune');
  const combobox = createRemoteBranchCombobox(branch, branches, toggle);
  let references: readonly string[] = [];
  let tagMode: 'default' | 'all' | 'none' = 'default';
  function updateTags(): void {
    tags.indeterminate = tagMode === 'default'; tags.checked = tagMode === 'all';
    status.textContent = '(' + graphText(tagMode === 'default' ? 'Default: Git configuration' : tagMode === 'all' ? 'All tags' : 'No tags') + ')';
  }
  function updateBranchMode(): void {
    branch.disabled = toggle.disabled = all.checked; branch.required = !all.checked;
    if (all.checked) combobox.close();
  }
  function show(state: RevisionGraphWebviewHostState | null): void {
    if (!state?.remoteNames?.length || state.loading || dialog.open) return;
    references = state.remoteBranches ?? state.references.filter(ref => ref.kind === 'remote').map(ref => ref.name);
    remote.replaceChildren(...state.remoteNames.map(name => { const item = document.createElement('option'); item.value = name; item.textContent = name; return item; }));
    remote.value = state.remoteNames.find(name => name === state.currentHeadUpstreamRemote)
      ?? (state.remoteNames.includes('origin') ? 'origin' : state.remoteNames[0]);
    all.checked = true; branch.value = ''; prune.checked = true; tagMode = 'default';
    combobox.setOptions(remote.value, references); updateBranchMode(); updateTags();
    dialog.showModal(); remote.focus();
  }
  function close(): void { combobox.close(); references = []; if (dialog.open) dialog.close(); }
  all.addEventListener('change', updateBranchMode);
  remote.addEventListener('change', () => combobox.setOptions(remote.value, references));
  tags.addEventListener('click', () => { tagMode = tagMode === 'default' ? 'all' : tagMode === 'all' ? 'none' : 'default'; updateTags(); });
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('cancel', close);
  requireRevisionGraphElement('fetchClose').addEventListener('click', close);
  requireRevisionGraphElement('fetchCancel').addEventListener('click', close);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || !remote.value || (!all.checked && !branch.value.trim())) return;
    post({ type: 'fetch-selected', remote: remote.value, remoteBranch: all.checked ? undefined : branch.value,
      tags: tagMode, prune: prune.checked });
    close();
  });
  return { show, close };
}
