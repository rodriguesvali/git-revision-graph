export function renderAdvancePushDialog(html: (text: string) => string): string {
  return `<dialog id="advancePush" aria-labelledby="advancePushTitle">
    <form id="advancePushForm">
      <header>
        <h2 id="advancePushTitle">${html('Advance Push...')}</h2>
        <button type="button" id="advancePushClose" aria-label="${html('Close')}">×</button>
      </header>
      <p id="pushUpstreamWarning" class="push-upstream-warning" role="alert" hidden></p>
      <fieldset>
        <legend>${html('Ref')}</legend>
        <label class="push-field">${html('Local:')}<input id="pushLocal" readonly /></label>
        <div class="push-field remote-branch-field"><label for="pushBranch">${html('Remote:')}</label>
          <div class="remote-branch-control"><input id="pushBranch" required pattern="\\S+" maxlength="8192" spellcheck="false" autocomplete="off" autofocus
              role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pushBranches" />
            <button type="button" id="pushBranchToggle" class="remote-branch-toggle" tabindex="-1" aria-label="${html('Remote:')}" aria-expanded="false" aria-controls="pushBranches">▾</button>
            <div id="pushBranches" class="remote-branch-list" role="listbox" hidden></div></div>
        </div>
      </fieldset>
      <fieldset>
        <legend>${html('Destination')}</legend>
        <label class="push-field">${html('Remote:')}<select id="pushRemote" required></select></label>
      </fieldset>
      <fieldset>
        <legend>${html('Options')}</legend>
        <div class="push-force" role="radiogroup" aria-labelledby="pushForceLabel">
          <span id="pushForceLabel">${html('Force: May discard')}</span>
          <label title="--force-with-lease"><input type="radio" name="force" id="pushKnown" />${html('known changes')}</label>
          <label title="--force"><input type="radio" name="force" id="pushUnknown" />${html('unknown changes')}</label>
          <button type="button" id="pushClear" hidden>${html('Clear')}</button>
        </div>
        <label><input type="checkbox" id="pushTags" />${html('Include Tags')}</label>
        <label><input type="checkbox" id="pushTrack" checked />${html('Set upstream/track remote branch')}</label>
        <output id="pushPreview" for="pushRemote pushBranch pushTrack"></output>
      </fieldset>
      <footer>
        <button type="submit" id="pushSubmit">${html('OK')}</button>
        <button type="button" id="pushCancel">${html('Cancel')}</button>
      </footer>
    </form>
  </dialog>`;
}

export function renderAdvancePushStyles(): string {
  return `
    #advancePush {
      width: min(548px, 96vw);
      max-width: 96vw;
      max-height: 96vh;
      padding: 0;
      color: var(--vscode-foreground, var(--text));
      background: var(--vscode-editorWidget-background, var(--panel));
      border: 1px solid var(--vscode-widget-border, var(--border));
      border-radius: 5px;
      box-shadow: 0 12px 40px var(--vscode-widget-shadow, #0005);
      font: inherit;
      font-size: var(--vscode-font-size, 13px);
    }
    #advancePush::backdrop { background: #0005; }
    #advancePush form { padding: 0 14px 14px; }
    #advancePush header, #advancePush footer, #advancePush label, .push-force {
      display: flex; align-items: center; gap: 7px;
    }
    #advancePush header {
      margin: 0 -14px 12px; padding: 4px 6px 4px 14px;
      justify-content: space-between;
      background: var(--vscode-titleBar-activeBackground, var(--panel-strong));
      color: var(--vscode-titleBar-activeForeground, var(--text));
      border-bottom: 1px solid var(--border);
    }
    #advancePush h2 { font-size: 1em; font-weight: 600; margin: 0; }
    #advancePush .push-upstream-warning { color: var(--vscode-editorWarning-foreground, var(--text)); margin: 10px 0; overflow-wrap: anywhere; }
    #advancePush .push-upstream-warning[hidden] { display: none; }
    #advancePush fieldset {
      min-width: 0; margin: 0 0 12px; padding: 10px 12px 12px;
      border: 1px solid color-mix(in srgb, currentColor 24%, transparent);
    }
    #advancePush legend { padding: 0 4px; margin-left: -4px; }
    #advancePush label + label, #advancePush .push-force + label { margin-top: 8px; }
    #advancePush .push-field { display: grid; grid-template-columns: 22% minmax(0, 1fr); }
    #advancePush input, #advancePush select, #advancePush button { font: inherit; border-radius: 2px; }
    #advancePush .push-field :is(input, select) {
      width: 100%; padding: 4px 7px; height: 27px;
      background: var(--vscode-input-background, var(--bg));
      color: var(--vscode-input-foreground, var(--text));
      border: 1px solid var(--vscode-input-border, var(--border));
    }
    .remote-branch-field { display: grid; align-items: center; gap: 7px; margin-top: 8px; }
    .remote-branch-control { display: flex; min-width: 0; position: relative; }
    #advancePush .remote-branch-control input { flex: 1; min-width: 0; padding-right: 32px; }
    .remote-branch-control .remote-branch-toggle { position: absolute; right: 0; top: 0; height: 27px; width: 28px;
      padding: 0; border: 0; background: transparent; color: var(--vscode-input-foreground, var(--text)); }
    .remote-branch-list { position: absolute; top: 100%; left: 0; right: 0; z-index: 2;
      max-height: 180px; overflow-y: auto; background: var(--vscode-dropdown-background, var(--panel));
      color: var(--vscode-dropdown-foreground, var(--text)); border: 1px solid var(--vscode-focusBorder); }
    .remote-branch-list[hidden] { display: none; }
    .remote-branch-option { padding: 4px 8px; cursor: pointer; overflow-wrap: anywhere; }
    .remote-branch-option[aria-selected="true"] { background: var(--vscode-list-activeSelectionBackground);
      color: var(--vscode-list-activeSelectionForeground); }
    #advancePush .push-field input[readonly] { background: var(--panel-strong); }
    #advancePush .push-force { flex-wrap: wrap; gap: 6px 16px; min-height: 22px; }
    #advancePush .push-force label { margin: 0; }
    #advancePush :is([type=radio], [type=checkbox]) {
      accent-color: var(--vscode-button-background); margin: 0; cursor: pointer;
    }
    #advancePush output { display: block; margin: 7px 0 0 20px; color: var(--muted); overflow-wrap: anywhere; }
    #advancePush footer { justify-content: flex-end; gap: 10px; margin-top: 14px; }
    #advancePush footer button {
      min-width: 86px; padding: 5px 12px;
      background: var(--vscode-button-secondaryBackground, var(--panel-strong));
      color: var(--vscode-button-secondaryForeground, var(--text));
    }
    #advancePush #pushSubmit { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
    #advancePush #pushClear, #advancePush #advancePushClose {
      padding: 2px 5px; background: transparent; color: inherit; border: 0;
    }
    #advancePush #pushClear { color: var(--vscode-textLink-foreground); text-decoration: underline; }
    #advancePush #advancePushClose { width: 30px; font-size: 19px; }
    #advancePush button:hover { filter: brightness(1.12); outline: 1px solid var(--accent); }
    @media (max-width: 420px) {
      #advancePush .push-field { grid-template-columns: 1fr; }
      #advancePush .push-force { display: grid; }
    }
  `;
}
