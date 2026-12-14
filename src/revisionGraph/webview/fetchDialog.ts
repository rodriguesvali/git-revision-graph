import { renderAdvancedPullStyles } from './advancedPull';

export function renderFetchDialog(html: (text: string) => string): string {
  return `<dialog id="fetchDialog" aria-labelledby="fetchTitle">
    <form id="fetchForm">
      <header><h2 id="fetchTitle">${html('Fetch...')}</h2>
        <button type="button" id="fetchClose" aria-label="${html('Close')}">×</button></header>
      <fieldset><legend>${html('Remote')}</legend>
        <label class="push-field">${html('Remote:')}<select id="fetchRemote" required></select></label>
        <label><input id="fetchAllBranches" type="checkbox" checked />${html('All branches')}</label>
        <div class="push-field remote-branch-field"><label for="fetchBranch">${html('Remote Branch:')}</label>
          <div class="remote-branch-control"><input id="fetchBranch" pattern="\\S+" maxlength="8192" autocomplete="off"
              role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="fetchBranches" />
            <button type="button" id="fetchBranchToggle" class="remote-branch-toggle" tabindex="-1" aria-label="${html('Remote Branch:')}" aria-expanded="false" aria-controls="fetchBranches">▾</button>
            <div id="fetchBranches" class="remote-branch-list" role="listbox" hidden></div></div>
        </div>
      </fieldset>
      <fieldset><legend>${html('Options')}</legend>
        <div class="pull-tags-row"><label><input id="fetchTags" type="checkbox" aria-describedby="fetchTagsState" />${html('Tags')}</label>
          <output id="fetchTagsState" aria-live="polite"></output></div>
        <label><input id="fetchPrune" type="checkbox" />${html('Prune')}</label>
      </fieldset>
      <footer><button type="submit" id="fetchSubmit">${html('OK')}</button>
        <button type="button" id="fetchCancel">${html('Cancel')}</button></footer>
    </form>
  </dialog>`;
}

export function renderFetchDialogStyles(): string {
  return renderAdvancedPullStyles().replaceAll('#advancedPull', '#fetchDialog').replaceAll('#pullSubmit', '#fetchSubmit')
    .replaceAll('#fetchDialogClose', '#fetchClose');
}
