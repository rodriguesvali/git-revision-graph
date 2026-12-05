type RevisionGraphLayoutPreferencePost = (
  message: RevisionGraphWebviewMessage,
  label: string,
  control: HTMLElement
) => void;

function bindRevisionGraphLayoutPreferenceSelect(
  select: HTMLSelectElement,
  postWithLoading: RevisionGraphLayoutPreferencePost
): void {
  select.addEventListener('change', () => {
    const layoutPreference = select.value as NonNullable<RevisionGraphWebviewProjectionOptions['layoutPreference']>;
    postWithLoading(
      createRevisionGraphProjectionOptionsMessage({ layoutPreference }),
      graphText('Rearranging graph...'),
      select
    );
  });
}

function syncRevisionGraphLayoutPreferenceSelect(
  select: HTMLSelectElement,
  automaticOption: HTMLOptionElement,
  layoutPreference: RevisionGraphWebviewProjectionOptions['layoutPreference'],
  automaticLayoutProfile: RevisionGraphWebviewHostState['automaticLayoutProfile']
): void {
  const automaticProfileLabel = automaticLayoutProfile === 'fast-two-layer'
    ? graphText('Faster')
    : automaticLayoutProfile === 'dfs-wide'
      ? graphText('Wide Graph')
      : automaticLayoutProfile === 'balanced'
        ? graphText('Balanced')
        : '';
  automaticOption.textContent = automaticProfileLabel
    ? graphText('Automatic ({0})', automaticProfileLabel)
    : graphText('Automatic');
  select.title = automaticProfileLabel
    ? graphText('Automatic currently selects {0}', automaticProfileLabel)
    : graphText('Choose how commit lanes are arranged');
  select.value = layoutPreference || 'auto';
}
