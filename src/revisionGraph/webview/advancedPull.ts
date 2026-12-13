import { renderAdvancePushStyles } from './advancePush';

export function renderAdvancedPullDialog(html: (text: string) => string): string {
  return `<dialog id="advancedPull" aria-labelledby="advancedPullTitle">
    <form id="advancedPullForm">
      <header><h2 id="advancedPullTitle">${html('Advanced Pull...')}</h2>
        <button type="button" id="advancedPullClose" aria-label="${html('Close')}">×</button></header>
      <fieldset><legend>${html('Remote')}</legend>
        <label class="push-field">${html('Remote:')}<select id="pullRemote" required></select></label>
        <div class="push-field remote-branch-field"><label for="pullBranch">${html('Remote Branch:')}</label>
          <div class="remote-branch-control"><input id="pullBranch" required pattern="\\S+" maxlength="8192" autocomplete="off"
              role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pullBranches" />
            <button type="button" id="pullBranchToggle" class="remote-branch-toggle" tabindex="-1" aria-label="${html('Remote Branch:')}" aria-expanded="false" aria-controls="pullBranches">▾</button>
            <div id="pullBranches" class="remote-branch-list" role="listbox" hidden></div></div>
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
  `;
}
