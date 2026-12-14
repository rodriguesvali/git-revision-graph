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
  const combobox = createRemoteBranchCombobox(branch, branches, toggle);
  let tagMode: 'default' | 'all' | 'none' = 'default';
  function option(name: string): HTMLOptionElement {
    const item = document.createElement('option'); item.value = name; item.textContent = name; return item;
  }
  function updateBranches(): void { combobox.setOptions(remote.value, references); }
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
  function close(): void { combobox.close(); source = undefined; references = []; if (dialog.open) dialog.close(); }
  tags.addEventListener('click', () => { tagMode = tagMode === 'default' ? 'all' : tagMode === 'all' ? 'none' : 'default'; updateTags(); });
  remote.addEventListener('change', updateBranches);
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

function createAdvancedPullMenu(button: HTMLButtonElement, closeOtherMenus: () => void, showDialog: () => void) {
  let menu: HTMLDivElement | undefined;
  function close(): void {
    if (menu) menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
  function toggle(): void {
    if (button.disabled) return;
    if (menu && !menu.hidden) { close(); return; }
    closeOtherMenus();
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'pullModeMenu';
      menu.className = 'reload-cache-menu pull-mode-menu';
      menu.setAttribute('role', 'menu');
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'reload-cache-menu-button';
      item.textContent = graphText('Advanced Pull...');
      item.setAttribute('role', 'menuitem');
      item.addEventListener('click', event => { event.stopPropagation(); close(); button.focus(); showDialog(); });
      menu.appendChild(item);
      document.body.appendChild(menu);
    }
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    const buttonRect = button.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
    const leftLimit = Math.max(8, viewportWidth - menuRect.width - 8);
    menu.style.left = Math.min(Math.max(8, buttonRect.left), leftLimit) + 'px';
    menu.style.top = Math.max(8, buttonRect.bottom + 6) + 'px';
    menu.querySelector('button')?.focus();
  }
  return { toggle, close, closeUnlessContains: (target: Node | null) => {
    if (menu && !menu.hidden && !menu.contains(target) && !button.contains(target)) close();
  } };
}
