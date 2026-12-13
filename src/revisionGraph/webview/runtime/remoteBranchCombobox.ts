function createRemoteBranchCombobox(
  branch: HTMLInputElement,
  branches: HTMLDivElement,
  toggle: HTMLButtonElement,
  onSelect: () => void = () => undefined
) {
  let options: string[] = [];
  let active = -1;
  function close(): void {
    branches.hidden = true; active = -1;
    branch.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-expanded', 'false');
    branch.removeAttribute('aria-activedescendant');
  }
  function render(filter: string): void {
    active = -1;
    const matches = options.filter(name => name.toLocaleLowerCase().includes(filter.toLocaleLowerCase()));
    branches.replaceChildren(...matches.map((name, index) => {
      const item = document.createElement('div');
      item.id = branches.id + 'Option' + index; item.className = 'remote-branch-option'; item.textContent = name;
      item.setAttribute('role', 'option'); item.setAttribute('aria-selected', 'false');
      item.addEventListener('mousedown', event => event.preventDefault());
      item.addEventListener('click', () => { branch.value = name; close(); onSelect(); branch.focus(); });
      return item;
    }));
    branches.hidden = matches.length === 0;
    const expanded = String(!branches.hidden);
    branch.setAttribute('aria-expanded', expanded); toggle.setAttribute('aria-expanded', expanded);
    branch.removeAttribute('aria-activedescendant');
  }
  function setOptions(remote: string, references: readonly string[]): void {
    const prefix = remote + '/';
    options = references.filter(name => name.startsWith(prefix) && name !== prefix + 'HEAD')
      .map(name => name.slice(prefix.length));
    close();
  }
  function navigate(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (branches.hidden) render('');
      const items = branches.children;
      if (!items.length) return;
      if (active >= 0) items[active].setAttribute('aria-selected', 'false');
      active = event.key === 'ArrowDown' ? (active + 1) % items.length : (active <= 0 ? items.length - 1 : active - 1);
      const item = items[active] as HTMLElement;
      item.setAttribute('aria-selected', 'true'); branch.setAttribute('aria-activedescendant', item.id);
      item.scrollIntoView?.({ block: 'nearest' });
    } else if (event.key === 'Enter' && !branches.hidden && active >= 0) {
      event.preventDefault(); branch.value = branches.children[active].textContent ?? ''; close(); onSelect();
    } else if (event.key === 'Escape' && !branches.hidden) {
      event.preventDefault(); event.stopPropagation(); close();
    }
  }
  toggle.addEventListener('click', () => { if (branches.hidden) render(''); else close(); branch.focus(); });
  branch.addEventListener('input', () => render(branch.value));
  branch.addEventListener('keydown', navigate);
  branch.addEventListener('blur', event => {
    if (!branches.contains(event.relatedTarget as Node | null) && event.relatedTarget !== toggle) close();
  });
  return { setOptions, close };
}
