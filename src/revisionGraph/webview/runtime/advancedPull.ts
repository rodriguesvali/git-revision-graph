function createAdvancedPullDialog(post: (message: RevisionGraphProtocol.MessageOf<'advanced-pull'>) => void) {
  const dialog = requireRevisionGraphElement<HTMLDialogElement>('advancedPull');
  const form = requireRevisionGraphElement<HTMLFormElement>('advancedPullForm');
  const remote = requireRevisionGraphElement<HTMLSelectElement>('pullRemote');
  const branch = requireRevisionGraphElement<HTMLInputElement>('pullBranch');
  const branches = requireRevisionGraphElement<HTMLDivElement>('pullBranches');
  const toggle = requireRevisionGraphElement<HTMLButtonElement>('pullBranchToggle');
  const tags = requireRevisionGraphElement<HTMLInputElement>('pullTags');
  const status = requireRevisionGraphElement<HTMLOutputElement>('pullTagsState');
  const prune = requireRevisionGraphElement<HTMLInputElement>('pullPrune');
  let source: RevisionGraphWebviewHostReference | undefined;
  let references: readonly string[] = [];
  let branchOptions: string[] = [];
  let active = -1;
  let tagMode: 'default' | 'all' | 'none' = 'default';
  function option(name: string): HTMLOptionElement {
    const item = document.createElement('option'); item.value = name; item.textContent = name; return item;
  }
  function closeBranches(): void {
    branches.hidden = true; active = -1;
    branch.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-expanded', 'false');
    branch.removeAttribute('aria-activedescendant');
  }
  function renderBranches(filter: string): void {
    active = -1;
    const matches = branchOptions.filter(name => name.toLocaleLowerCase().includes(filter.toLocaleLowerCase()));
    branches.replaceChildren(...matches.map((name, index) => {
      const item = document.createElement('div');
      item.id = 'pullBranchOption' + index; item.className = 'pull-branch-option'; item.textContent = name;
      item.setAttribute('role', 'option'); item.setAttribute('aria-selected', 'false');
      item.addEventListener('mousedown', event => event.preventDefault());
      item.addEventListener('click', () => { branch.value = name; closeBranches(); branch.focus(); });
      return item;
    }));
    branches.hidden = matches.length === 0;
    const expanded = String(!branches.hidden);
    branch.setAttribute('aria-expanded', expanded); toggle.setAttribute('aria-expanded', expanded);
    branch.removeAttribute('aria-activedescendant');
  }
  function updateBranches(): void {
    const prefix = remote.value + '/';
    branchOptions = references.filter(name => name.startsWith(prefix) && name !== prefix + 'HEAD')
      .map(name => name.slice(prefix.length));
    closeBranches();
  }
  function navigateBranches(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (branches.hidden) renderBranches('');
      const items = branches.children;
      if (!items.length) return;
      if (active >= 0) items[active].setAttribute('aria-selected', 'false');
      active = event.key === 'ArrowDown' ? (active + 1) % items.length : (active <= 0 ? items.length - 1 : active - 1);
      const item = items[active] as HTMLElement;
      item.setAttribute('aria-selected', 'true'); branch.setAttribute('aria-activedescendant', item.id);
      item.scrollIntoView?.({ block: 'nearest' });
    } else if (event.key === 'Enter' && !branches.hidden && active >= 0) {
      event.preventDefault(); branch.value = branches.children[active].textContent ?? ''; closeBranches();
    } else if (event.key === 'Escape' && !branches.hidden) {
      event.preventDefault(); event.stopPropagation(); closeBranches();
    }
  }
  function updateTags(): void {
    tags.indeterminate = tagMode === 'default';
    tags.checked = tagMode === 'all';
    status.textContent = '(' + graphText(tagMode === 'default' ? 'Default: Git configuration' : tagMode === 'all' ? 'All tags' : 'No tags') + ')';
  }
  function show(state: RevisionGraphWebviewHostState | null): void {
    if (!state?.remoteNames?.length || state.loading || dialog.open) return;
    source = state.references.find(ref => ref.kind === 'head' && ref.name === state.currentHeadName);
    if (!source) return;
    references = state.remoteBranches ?? state.references.filter(ref => ref.kind === 'remote').map(ref => ref.name);
    remote.replaceChildren(...state.remoteNames.map(option));
    const upstream = state.currentHeadUpstreamName;
    remote.value = state.remoteNames.find(name => upstream?.startsWith(name + '/'))
      ?? (state.remoteNames.includes('origin') ? 'origin' : state.remoteNames[0]);
    branch.value = upstream?.startsWith(remote.value + '/') ? upstream.slice(remote.value.length + 1) : source.name;
    tagMode = 'default'; prune.checked = false; updateTags(); updateBranches();
    dialog.showModal(); branch.focus(); branch.select();
  }
  function close(): void { closeBranches(); source = undefined; references = []; if (dialog.open) dialog.close(); }
  tags.addEventListener('click', () => { tagMode = tagMode === 'default' ? 'all' : tagMode === 'all' ? 'none' : 'default'; updateTags(); });
  remote.addEventListener('change', updateBranches);
  toggle.addEventListener('click', () => { if (branches.hidden) renderBranches(''); else closeBranches(); branch.focus(); });
  branch.addEventListener('input', () => renderBranches(branch.value));
  branch.addEventListener('keydown', navigateBranches);
  branch.addEventListener('blur', event => {
    if (!branches.contains(event.relatedTarget as Node | null) && event.relatedTarget !== toggle) closeBranches();
  });
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('cancel', close);
  requireRevisionGraphElement('advancedPullClose').addEventListener('click', close);
  requireRevisionGraphElement('pullCancel').addEventListener('click', close);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || !source || !branch.value.trim() || !remote.value) return;
    post({ type: 'advanced-pull', localBranch: source.name, commitHash: source.hash,
      remote: remote.value, remoteBranch: branch.value, tags: tagMode, prune: prune.checked });
    close();
  });
  return { show, close };
}
