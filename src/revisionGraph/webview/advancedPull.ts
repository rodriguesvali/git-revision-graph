import { renderAdvancePushStyles } from './advancePush';

export function renderAdvancedPullDialog(html: (text: string) => string): string {
  return `<dialog id="advancedPull" aria-labelledby="advancedPullTitle">
    <form id="advancedPullForm">
      <header><h2 id="advancedPullTitle">${html('Advanced Pull...')}</h2>
        <button type="button" id="advancedPullClose" aria-label="${html('Close')}">×</button></header>
      <fieldset><legend>${html('Remote')}</legend>
        <label class="push-field">${html('Remote:')}<select id="pullRemote" required></select></label>
        <div class="push-field pull-branch-field"><label for="pullBranch">${html('Remote Branch:')}</label>
          <div class="pull-branch-control"><input id="pullBranch" required pattern="\\S+" maxlength="8192" autocomplete="off"
              role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pullBranches" />
            <button type="button" id="pullBranchToggle" tabindex="-1" aria-label="${html('Remote Branch:')}" aria-expanded="false" aria-controls="pullBranches">▾</button>
            <div id="pullBranches" role="listbox" hidden></div></div>
        </div>
      </fieldset>
      <fieldset><legend>${html('Options')}</legend>
        <div class="pull-tags-row"><label><input id="pullTags" type="checkbox" aria-describedby="pullTagsState" />${html('Tags')}</label>
          <output id="pullTagsState" aria-live="polite"></output></div>
        <label><input id="pullPrune" type="checkbox" />${html('Prune')}</label>
      </fieldset>
      <footer><button type="submit" id="pullSubmit">${html('OK')}</button>
        <button type="button" id="pullCancel">${html('Cancel')}</button></footer>
    </form>
  </dialog>`;
}

export function renderAdvancedPullStyles(): string {
  return renderAdvancePushStyles().replaceAll('#advancePush', '#advancedPull')
    .replaceAll('#pushSubmit', '#pullSubmit') + `
    #advancedPull .pull-tags-row { display: flex; align-items: center; gap: 7px; }
    #advancedPull .pull-tags-row output { display: inline; margin: 0; }
    #advancedPull .pull-tags-row + label { margin-top: 8px; }
    #advancedPull .pull-branch-field { display: grid; align-items: center; gap: 7px; margin-top: 8px; }
    #advancedPull .pull-branch-control { display: flex; min-width: 0; position: relative; }
    #advancedPull .pull-branch-control input { flex: 1; min-width: 0; padding-right: 32px; }
    #advancedPull #pullBranchToggle { position: absolute; right: 0; top: 0; height: 27px; width: 28px;
      padding: 0; border: 0; background: transparent; color: var(--vscode-input-foreground, var(--text)); }
    #advancedPull #pullBranches { position: absolute; top: 100%; left: 0; right: 0; z-index: 2;
      max-height: 180px; overflow-y: auto; background: var(--vscode-dropdown-background, var(--panel));
      color: var(--vscode-dropdown-foreground, var(--text)); border: 1px solid var(--vscode-focusBorder); }
    #advancedPull #pullBranches[hidden] { display: none; }
    #advancedPull .pull-branch-option { padding: 4px 8px; cursor: pointer; overflow-wrap: anywhere; }
    #advancedPull .pull-branch-option[aria-selected="true"] { background: var(--vscode-list-activeSelectionBackground);
      color: var(--vscode-list-activeSelectionForeground); }
  `;
}
