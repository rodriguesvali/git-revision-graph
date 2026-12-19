import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  renderRevisionGraphShellHtml as renderRevisionGraphShellDocument
} from '../src/revisionGraphWebview';

const testAssets = {
  runtimeUri: 'vscode-webview-resource://test/revisionGraph.js',
  scriptSource: 'vscode-webview-resource:'
};

function renderRevisionGraphShellHtml(): string {
  return `${renderRevisionGraphShellDocument(testAssets)}\n${readRevisionGraphRuntimeSourceForContractAssertions()}`;
}

function readRevisionGraphRuntimeSource(): string {
  return readFileSync('out/webview/revisionGraph.js', 'utf8');
}

function readRevisionGraphRuntimeSourceForContractAssertions(): string {
  return readRevisionGraphRuntimeSource()
    .replaceAll('NODE_MIN_WIDTH', '128')
    .replaceAll('REF_LINE_HEIGHT', '25')
    .replaceAll('EDGE_VERTICAL_INSET', '6')
    .replaceAll('VIEWPORT_PADDING_TOP', '18')
    .replaceAll('VIEWPORT_PADDING_RIGHT', '0')
    .replaceAll('VIEWPORT_PADDING_BOTTOM', '18')
    .replaceAll('VIEWPORT_PADDING_LEFT', '18');
}

function createContextMenuTarget(kind: string, name: string, label = name): Record<string, string> {
  return {
    id: `${kind}:${name}`,
    hash: `${name}-hash`,
    revision: `${name}-revision`,
    label,
    name,
    kind
  };
}

function createContextMenuPlan(
  runtime: ReturnType<typeof createWebviewRuntime>,
  target: Record<string, string>,
  overrides: Record<string, unknown> = {}
): any {
  return runtime.context.createRevisionGraphWebviewContextMenuPlan({
    target,
    comparisonTargets: null,
    currentHeadName: 'main',
    publishedLocalBranchNames: new Set<string>(),
    isWorkspaceDirty: false,
    hasMergeConflicts: false,
    hasConflictedMerge: false,
    mergeBlockedTargets: new Set<string>(),
    remoteTagState: undefined,
    focusRangeActionLabel: null,
    focusDescendantsActionLabel: 'Focus Descendants',
    ...overrides
  });
}

test('localizes graph actions with reference names and falls back for missing translations', () => {
  const runtime = createWebviewRuntime({ translations: {
    'Checkout to: {0}': 'Fazer checkout de {0}',
    'Show Log': 'Mostrar histórico'
  } });
  const target = createContextMenuTarget('branch', 'feature/{0}');
  const plan = createContextMenuPlan(runtime, target);
  assert.equal(plan.items.find((item: { action: string }) => item.action === 'checkout')?.label,
    'Fazer checkout de feature/{0}');
  assert.equal(plan.items.find((item: { action: string }) => item.action === 'show-log-target')?.label,
    'Mostrar histórico');
  assert.equal(plan.items.find((item: { action: string }) => item.action === 'copy-hash')?.label,
    'Copy Hash');
});

test('selection guidance explains comparison and compares the current ordered pair', () => {
  const runtime = createWebviewRuntime();
  (globalThis as any).Element = (globalThis as any).HTMLElement;
  runtime.context.handleHostMessage({ type: 'init-state', state: createReadyGraphState() });
  const layer = runtime.elements.get('nodeLayer')!;
  const reference = (id: string) => {
    const element = (globalThis as any).document.createElement('div');
    element.setAttribute('data-ref-id', id);
    element.closest = (selector: string) => selector === '[data-ref-id]' ? element : null;
    layer.appendChild(element);
    return element;
  };
  const first = reference('head1::head::main');
  const second = reference('feature1::branch::feature/demo');
  const click = (target: any, additive = false) => layer.listeners.click[0]({ target, ctrlKey: additive, metaKey: false });
  const guide = runtime.createdElements.find(node => node.className === 'comparison-guidance');
  assert.ok(guide);
  assert.equal(guide.hidden, true);
  click(first);
  assert.equal(guide.hidden, false);
  assert.ok(guide.children.some(node => /Ctrl\/Cmd.*another revision/.test(node.textContent)));
  click(second, true);
  const compare = guide.children.find(node => node.textContent === 'Compare');
  assert.ok(compare);
  assert.equal(compare.hidden, false);
  compare.listeners.click[0]();
  const message = runtime.postedMessages.at(-1);
  assert.equal(message.type, 'compare-selected');
  assert.equal(message.baseRevision, 'head1');
  assert.equal(message.compareRevision, 'feature1');
  click(second, true);
  assert.equal(compare.hidden, true);
  const messageCount = runtime.postedMessages.length;
  compare.listeners.click[0]();
  assert.equal(runtime.postedMessages.length, messageCount, 'stale Compare cannot submit a single revision');
  const dismiss = guide.children.find(node => node.getAttribute('aria-label') === 'Dismiss comparison hint');
  assert.ok(dismiss);
  dismiss.listeners.click[0]();
  assert.equal(guide.hidden, true);
  assert.equal(runtime.activeElement(), runtime.elements.get('viewOptionsButton'));
  click(first);
  click(first);
  assert.equal(guide.hidden, true, 'dismissal lasts for the webview session');
  click(second, true);
  assert.equal(compare.hidden, false, 'dismissing the hint does not hide Compare');
});

test('Apply Patch appears only on HEAD and is disabled for dirty files or unsaved editors', () => {
  const runtime = createWebviewRuntime();
  const target = createContextMenuTarget('head', 'main');
  const action = (overrides: Record<string, unknown>) => createContextMenuPlan(runtime, target, overrides)
    .items.find((item: any) => item.action === 'apply-patch');
  assert.equal(action({}).disabled, false);
  for (const flag of ['isWorkspaceDirty', 'hasUnsavedChanges', 'hasMergeConflicts', 'hasConflictedMerge']) {
    assert.equal(action({ [flag]: true }).disabled, true);
  }
  for (const kind of ['branch', 'tag', 'remote', 'commit', 'stash']) {
    const plan = createContextMenuPlan(runtime, createContextMenuTarget(kind, 'main'));
    assert.equal(plan.items.some((item: any) => item.action === 'apply-patch'), false);
    assert.equal(plan.items.some((item: any) => item.label === 'Format Patch…'), false);
  }
  assert.equal(action({ currentHeadName: null }), undefined);
  assert.equal(action({ comparisonTargets: { base: target, compare: createContextMenuTarget('branch', 'other') } }), undefined);
});

test('Apply Patch explains every active blocker and clears explanations when ready', () => {
  const runtime = createWebviewRuntime();
  const target = createContextMenuTarget('head', 'main');
  const item = (overrides: Record<string, unknown>) => createContextMenuPlan(runtime, target, overrides)
    .items.find((entry: any) => entry.action === 'apply-patch');
  assert.equal(item({}).disabledReason, undefined);
  assert.match(item({ isWorkspaceDirty: true }).disabledReason, /workspace changes/i);
  assert.match(item({ hasUnsavedChanges: true }).disabledReason, /save.*open files/i);
  assert.match(item({ hasMergeConflicts: true }).disabledReason, /resolve.*conflicts/i);
  assert.match(item({ hasConflictedMerge: true }).disabledReason, /merge/i);
  const combined = item({ isWorkspaceDirty: true, hasUnsavedChanges: true, hasMergeConflicts: true }).disabledReason;
  assert.match(combined, /workspace changes/i);
  assert.match(combined, /save.*open files/i);
  assert.match(combined, /resolve.*conflicts/i);
});

test('Apply Patch menu presents blockers and cannot dispatch until ready', () => {
  for (const dirty of [true, false]) {
    const runtime = createWebviewRuntime();
    runtime.context.handleHostMessage({ type: 'init-state', state: createReadyGraphState({ isWorkspaceDirty: dirty }) });
    (globalThis as any).Element = (globalThis as any).HTMLElement;
    const nodeLayer = runtime.elements.get('nodeLayer')!;
    const reference = (globalThis as any).document.createElement('div');
    reference.setAttribute('data-ref-id', 'head1::head::main');
    reference.closest = (selector: string) => selector === '[data-ref-id]' ? reference : null;
    nodeLayer.appendChild(reference);
    nodeLayer.listeners.contextmenu[0]({ target: reference, clientX: 10, clientY: 10, preventDefault() {} });
    const menu = runtime.elements.get('contextMenu')!;
    const item = menu.children.find(node => node.dataset.menuKey === 'apply-patch');
    assert.ok(item);
    assert.equal(item.disabled, false);
    assert.equal(item.getAttribute('aria-disabled'), String(dirty));
    assert.equal(item.children.some(node => /workspace changes/i.test(node.textContent)), dirty);
    const before = runtime.postedMessages.length;
    item.listeners.click[0]({ detail: 1, preventDefault() {} });
    if (dirty) item.listeners.click[0]({ detail: 0, preventDefault() {} });
    assert.equal(runtime.postedMessages.length, before + (dirty ? 0 : 1));
    if (!dirty) assert.equal(runtime.postedMessages.at(-1).type, 'apply-patch');
  }
});

test('treats Bisect Commit as a commit target and centers only when the marker or repository changes', () => {
  const runtime = createWebviewRuntime();
  const reference = { id: 'a::bisect::Bisect Commit', hash: 'a', kind: 'bisect', name: 'Bisect Commit' };
  const target = runtime.context.createRevisionGraphWebviewReferenceTarget(reference);
  assert.equal(target.label, 'Bisect Commit');
  assert.equal(target.kind, 'commit');
  assert.equal(target.revision, 'a');
  assert.equal(target.name, 'a');
  const plan = createContextMenuPlan(runtime, target);
  assert.ok(plan.items.some((item: any) => item.action === 'show-log-target'));
  assert.equal(plan.items.some((item: any) => ['checkout', 'delete-ref', 'copy-ref-name', 'publish-branch', 'merge'].includes(item.action)), false);
  assert.equal(runtime.context.getRevisionGraphWebviewNodePresentationClass([reference]), 'node-bisect');
  const viewport = runtime.context.createRevisionGraphBisectMarkerViewport();
  const centered: string[] = [];
  const center = (hash: string) => centered.push(hash);
  viewport.update('/repo', [reference], center);
  viewport.update('/repo', [reference], center);
  viewport.update('/repo', [{ ...reference, hash: 'b' }], center);
  viewport.update('/other', [{ ...reference, hash: 'b' }], center);
  viewport.update('/other', [], center);
  viewport.update('/other', [{ ...reference, hash: 'b' }], center);
  assert.deepEqual(centered, ['a', 'b', 'b', 'b']);
});

test('Show Log target message preserves the selected reference kind', () => {
  const runtime = createWebviewRuntime();
  for (const kind of ['branch', 'tag', 'remote', 'head', 'stash', 'commit']) {
    const target = createContextMenuTarget(kind, 'release');
    const message = runtime.context.createRevisionGraphShowLogTargetMessage(target);
    assert.equal(message.source.revision, target.revision);
    assert.equal(message.source.refKind, kind);
  }
});

test('renders the revision graph runtime as a nonce-protected external asset', () => {
  const html = renderRevisionGraphShellDocument(testAssets);

  assert.match(html, /script-src vscode-webview-resource: 'nonce-[A-Za-z0-9_-]+'/);
  assert.match(
    html,
    /<script nonce="[A-Za-z0-9_-]+" src="vscode-webview-resource:\/\/test\/revisionGraph\.js"><\/script>/
  );
  assert.doesNotMatch(html, /<script nonce="[A-Za-z0-9_-]+">[\s\S]+<\/script>/);
});

test('encapsulates the revision graph runtime in a named ownership boundary', () => {
  const runtimeSource = readRevisionGraphRuntimeSource();
  const sourceMap = JSON.parse(
    readFileSync('out/webview/revisionGraph.js.map', 'utf8')
  ) as { readonly mappings?: string; readonly x_revisionGraphRuntimeWrapped?: boolean };

  assert.match(runtimeSource, /^\(function initializeRevisionGraphWebviewRuntime\(\) \{/);
  assert.match(runtimeSource, /\n\}\)\(\);\n\/\/# sourceMappingURL=revisionGraph\.js\.map\s*$/);
  assert.equal(sourceMap.x_revisionGraphRuntimeWrapped, true);
  assert.match(sourceMap.mappings ?? '', /^;/);
});

test('does not publish revision graph runtime internals on the global object', () => {
  createWebviewRuntime();
  const runtimeModulePath = require.resolve('../../out/webview/revisionGraph.js');
  delete require.cache[runtimeModulePath];
  require(runtimeModulePath);

  assert.equal(Object.prototype.hasOwnProperty.call(globalThis, 'handleHostMessage'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(globalThis, 'currentState'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(globalThis, 'renderVirtualScene'), false);
});

test('renders a persistent shell for the revision graph webview', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /id="viewControls" class="view-controls"/);
  assert.match(html, /<select id="scopeSelect">/);
  assert.match(html, /<option value="remoteHead">origin\/HEAD<\/option>/);
  assert.match(html, /<select id="layoutSelect"[^>]*>/);
  assert.match(html, /<option id="layoutAutomaticOption" value="auto">Automatic<\/option>/);
  assert.match(html, /<option value="balanced">Balanced<\/option>/);
  assert.match(html, /<option value="fast-two-layer">Faster<\/option>/);
  assert.match(html, /<option value="dfs-wide">Wide Graph<\/option>/);
  assert.match(html, /id="viewOptionsButton"/);
  assert.match(html, /id="viewOptionsMenu"/);
  assert.doesNotMatch(html, /Show Branchings &amp; Merges/);
  assert.doesNotMatch(html, /id="showBranchingsToggle"/);
  assert.match(html, /id="showRemoteBranchesToggle"/);
  assert.match(html, /Show Remote Branches/);
  assert.match(html, /id="showStashesToggle"/);
  assert.match(html, /Show Stash/);
  assert.doesNotMatch(html, /id="showMergeCommitsToggle"/);
  assert.doesNotMatch(html, /Show Merge Commits/);
  assert.match(html, /id="showMinimapToggle"/);
  assert.match(html, /Show Minimap/);
  assert.match(html, /id="flowGovernanceOptions"/);
  assert.match(html, /id="flowGovernanceEnabledToggle"/);
  assert.match(html, /Flow Governance/);
  assert.doesNotMatch(html, /id="flowGovernanceDetailOptions"/);
  assert.doesNotMatch(html, /id="hideSyncBranchesToggle"/);
  assert.doesNotMatch(html, /Hide Sync Branches/);
  assert.doesNotMatch(html, /id="highlightProductionTrunkToggle"/);
  assert.doesNotMatch(html, /Highlight Production Trunk/);
  assert.doesNotMatch(html, /id="showUnknownBranchesToggle"/);
  assert.doesNotMatch(html, /Show Unknown Branches/);
  assert.doesNotMatch(html, /id="flowKindOptions"/);
  assert.doesNotMatch(html, /showCurrentBranchDescendantsToggle/);
  assert.doesNotMatch(html, /Show Current Branch Descendants/);
  assert.match(html, /id="searchInput"/);
  assert.match(html, /id="searchButton"[\s\S]*?aria-controls="searchPanel"/);
  assert.match(html, /id="searchButtonBadge"[^>]*hidden/);
  assert.match(html, /id="searchPanel" class="search-panel" role="search"[^>]*hidden/);
  assert.match(html, /Find in graph\.\.\./);
  assert.match(html, /id="searchResultBadge"/);
  assert.match(html, /id="searchPrevButton"/);
  assert.match(html, /id="searchNextButton"/);
  assert.match(html, /id="searchCloseButton"/);
  assert.match(html, /id="searchPrevButton"[\s\S]*?data-icon="arrow-up"/);
  assert.match(html, /id="searchNextButton"[\s\S]*?data-icon="arrow-down"/);
  assert.match(html, /id="searchCloseButton"[\s\S]*?data-icon="close"/);
  assert.match(html, /id="rangeFilter"/);
  assert.match(html, /id="rangeFilter"[\s\S]*?role="group"[\s\S]*?aria-label="Focus Range active"/);
  assert.match(html, /class="range-filter-icon"[\s\S]*?data-icon="focus-range"/);
  assert.match(html, /class="range-filter-caption">Focus<\/span>/);
  assert.match(html, /id="rangeFilterLabel"/);
  assert.match(html, /id="rangeFilterClearButton"[\s\S]*?title="Exit Focus Range"[\s\S]*?aria-label="Exit Focus Range and show all revisions"[\s\S]*?data-icon="close"/);
  assert.match(html, /id="descendantFilter"/);
  assert.match(html, /id="descendantFilter"[\s\S]*?role="group"[\s\S]*?aria-label="Focus Descendants active"/);
  assert.match(html, /class="range-filter-caption">Descendants<\/span>/);
  assert.match(html, /id="descendantFilterLabel"/);
  assert.match(html, /id="descendantFilterClearButton"[\s\S]*?title="Exit Focus Descendants"[\s\S]*?aria-label="Exit Focus Descendants and show all revisions"[\s\S]*?data-icon="close"/);
  assert.ok(
    html.indexOf('id="rangeFilter"') > html.indexOf('class="toolbar-actions"'),
    'expected the Focus Range indicator after the graph actions at the end of the toolbar'
  );
  assert.match(html, /id="fetchAllButton"/);
  assert.doesNotMatch(html, /id="fetchButton"/);
  assert.match(html, /id="reloadButton"/);
  assert.match(html, /id="reloadMenuButton"/);
  assert.doesNotMatch(html, />\s*<span>Reload<\/span>/);
  assert.match(html, /id="pullButton"/);
  assert.match(html, /id="pushButton"/);
  assert.match(html, /id="pushMenuButton"/);
  assert.match(html, /id="syncButton"/);
  assert.match(html, /id="centerHeadButton"[\s\S]*?data-icon="target"/);
  assert.match(html, /id="syncButton"[\s\S]*?data-icon="sync"/);
  assert.match(html, /id="pullButton"[\s\S]*?data-icon="repo-pull"/);
  assert.match(html, /id="pushButton"[\s\S]*?data-icon="repo-push"/);
  assert.match(html, /id="pushMenuButton"[\s\S]*?data-icon="chevron-down"/);
  assert.match(html, /id="fetchAllButton"[\s\S]*?data-icon="cloud-download"/);
  assert.match(html, /id="reloadButton"[\s\S]*?data-icon="refresh"/);
  assert.match(html, /id="reloadMenuButton"[\s\S]*?data-icon="chevron-down"/);
  assert.match(html, /class="toolbar-split-button" role="group" aria-label="Push actions"/);
  assert.match(html, /class="toolbar-split-button" role="group" aria-label="Reload actions"/);
  assert.match(html, /\.view-controls \.toolbar-icon \{\s*position: static;\s*inset: auto;/);
  assert.doesNotMatch(html, /workspace-led/);
  assert.doesNotMatch(html, /id="workspaceLed"/);
  assert.match(html, /<div class="toolbar-actions repository-toolbar-actions" aria-label="Repository actions">[\s\S]*?<div class="toolbar-action-slot" aria-label="Repository actions">[\s\S]*?id="centerHeadButton"[\s\S]*?id="syncButton"[\s\S]*?id="pullButton"[\s\S]*?id="pushButton"[\s\S]*?id="pushMenuButton"[\s\S]*?id="fetchAllButton"[\s\S]*?id="reloadButton"[\s\S]*?id="reloadMenuButton"/);
  assert.doesNotMatch(html, /id="abortMergeButton"/);
  assert.match(html, /id="zoomOutButton"/);
  assert.match(html, /id="zoomResetButton"/);
  assert.match(html, /id="zoomInButton"/);
  assert.match(html, /<div class="toolbar-actions zoom-toolbar-actions" aria-label="Zoom controls">[\s\S]*?<div class="toolbar-action-slot zoom-action-slot">[\s\S]*?id="zoomOutButton"[\s\S]*?id="zoomResetButton"[\s\S]*?id="zoomInButton"/);
  assert.match(html, /id="zoomOutButton"[\s\S]*?data-icon="minus"/);
  assert.match(html, /id="zoomResetButton"[\s\S]*?data-icon="reset"/);
  assert.match(html, /data-icon="reset"[\s\S]*?<g stroke="currentColor" stroke-width="1\.35" stroke-linecap="round" stroke-linejoin="round">[\s\S]*?<path d="M3\.1 5\.2 4\.25 4\.3V11\.7"><\/path>[\s\S]*?<path d="M3\.25 11\.7h2"><\/path>[\s\S]*?<path d="M7\.85 6\.35h\.01"><\/path>[\s\S]*?<path d="M7\.85 9\.65h\.01"><\/path>[\s\S]*?<path d="M10\.6 5\.2 11\.75 4\.3V11\.7"><\/path>[\s\S]*?<path d="M10\.75 11\.7h2"><\/path>/);
  assert.match(html, /id="zoomInButton"[\s\S]*?data-icon="plus"/);
  assert.match(html, /id="graphSvg"/);
  assert.match(html, /id="edgeLayer"/);
  assert.match(html, /id="nodeLayer"/);
  assert.match(html, /id="statusCard"/);
  assert.match(html, /id="statusMessage"/);
  assert.match(html, /id="statusActionButton"/);
  assert.match(html, /id="referenceTooltip" role="dialog" aria-label="Reference details" hidden/);
  assert.match(html, /id="graphMinimap"/);
  assert.match(html, /id="minimapZoomOutButton"/);
  assert.match(html, /id="minimapZoomResetButton"/);
  assert.match(html, /id="minimapZoomInButton"/);
  assert.match(html, /id="minimapEdgeLayer"/);
  assert.match(html, /id="minimapNodeLayer"/);
  assert.match(html, /id="minimapViewport"/);
  assert.match(html, /window\.addEventListener\('message'/);
  assert.match(html, /isRevisionGraphWebviewHostState\(value\.state\)/);
  assert.match(html, /function createRevisionGraphWebviewReadyMessage\(\) \{\s*return \{ type: 'webview-ready' \};\s*\}/s);
  assert.match(html, /vscode\.postMessage\(createRevisionGraphWebviewReadyMessage\(\)\);/);
  assert.match(html, /case 'init-state'/);
  assert.match(html, /case 'update-state'/);
  assert.match(html, /case 'update-repository-status'/);
  assert.doesNotMatch(html, /case 'patch-metadata'/);
  assert.doesNotMatch(html, /case 'patch-workspace-state'/);
  assert.match(html, /function applyTracedHostMessage\(message, phase, apply\)/);
  assert.match(html, /function traceWebviewPhase\(phase, work, detail = ''\)/);
  assert.match(html, /webview\.canvas-layout\.sync-size/);
  assert.match(html, /webview\.canvas-layout\.scene-placement/);
  assert.match(html, /webview\.render-scene\.viewport-precenter/);
  assert.match(html, /webview\.viewport-frame\.scroll/);
  assert.match(html, /webview\.render-scene\.virtual-html/);
  assert.match(html, /webview\.render-scene\.virtual-frame/);
  assert.match(html, /webview\.apply\.viewport-frame/);
  assert.match(html, /function createRevisionGraphLoadTraceMessage\(phase, durationMs, detail, requestId\)/);
  assert.match(html, /function createRevisionGraphFlowGovernanceOptionsMessage\(options\) \{\s*return \{ type: 'set-flow-governance-options', options \};\s*\}/s);
  assert.match(html, /function createRevisionGraphPrepareFlowEqualizationMessage\(targetRefName, originRefName, description\)/);
  assert.match(html, /function createRevisionGraphStartFlowBranchMessage\(target, branchKind, name, description\)/);
  assert.match(html, /function createRevisionGraphImproveFlowBranchTextMessage\(/);
  assert.match(html, /function createRevisionGraphCancelFlowAiTextMessage\(/);
  assert.match(html, /function createRevisionGraphPrepareStartFlowBranchMessage\(target, branchKind\)/);
  assert.match(html, /Start New Release/);
  assert.match(html, /Start New Feature/);
  assert.match(html, /Start New Package/);
  assert.match(html, /Start New Task/);
  assert.match(html, /Start New Hot Fix/);
  assert.match(html, /Start New Bug/);
  assert.match(html, /id="referenceTooltip" role="dialog" aria-label="Reference details" hidden/);
  assert.doesNotMatch(html, /Validate Release Promotion/);
  assert.match(html, /Prepare Equalization/);
  assert.doesNotMatch(html, /Prepare Production Equalization/);
  assert.match(html, /case 'show-flow-branch-form':\s*showRevisionGraphWebviewFlowBranchForm\(message, getSelectableTargets\(\), showFlowBranchForm\);\s*return;/s);
  assert.match(html, /createRevisionGraphWebviewFlowAiTextButton\(graphText\('Improve with AI'\)\)/);
  assert.match(html, /descriptionAiButton\.hidden = !isRevisionGraphWebviewFlowAiBranchKind\(nextBranchKind\);/);
  assert.match(html, /button\.setAttribute\('aria-label', label\);/);
  assert.match(html, /const label = busy \? graphText\('Cancel AI text improvement'\) : graphText\('Improve with AI'\);/);
  assert.match(html, /button\.disabled = !enabled && !busy;/);
  assert.match(html, /class="flow-ai-text-stop-icon"[\s\S]*?<rect x="4" y="4" width="8" height="8" rx="1"><\/rect>/);
  assert.match(
    html,
    /function toggleBranchTextImprovement\(\)[\s\S]*?cancelPendingImprovement\(\);[\s\S]*?syncAiAction\(\);[\s\S]*?return;[\s\S]*?improveBranchText\(\);/
  );
  assert.match(html, /\.flow-ai-text-action \{[\s\S]*?padding: 2px 8px;/s);
  assert.match(html, /\.flow-ai-text-action\[hidden\] \{ display: none; \}/);
  assert.match(html, /\.flow-ai-text-action svg \{\s*position: static;\s*flex: 0 0 auto;\s*width: 14px;\s*height: 14px;\s*fill: currentColor;/s);
  assert.match(html, /type: 'load-trace'/);
  assert.match(html, /case 'set-loading'/);
  assert.match(html, /case 'set-error'/);
  assert.match(html, /--node-branch: #19d60f;/);
  assert.match(html, /--node-stash: #8c8f97;/);
  assert.match(html, /--toolbar-top-offset: 0px/);
  assert.match(html, /--toolbar-safe-height: 56px/);
  assert.match(html, /--graph-top-offset: calc\(var\(--toolbar-safe-height\) \+ 1px\)/);
  assert.doesNotMatch(html, /--toolbar-safe-height: (?:96|120)px/);
  assert.match(html, /\.view-controls \{\s*position: fixed;\s*top: var\(--toolbar-top-offset\);\s*left: 0;\s*right: 0;[\s\S]*?border-radius: 0;[\s\S]*?box-shadow: none;/);
  assert.match(html, /\.view-controls \.toolbar-actions \{\s*display: flex;[\s\S]*?justify-content: flex-start;/);
  assert.doesNotMatch(html, /\.view-controls \.toolbar-actions \{[\s\S]*?flex-wrap: wrap;[\s\S]*?\}/);
  assert.doesNotMatch(html, /\.view-controls \.toolbar-actions \{[\s\S]*?margin-left: auto;[\s\S]*?\}/);
  assert.match(html, /\.view-controls \.toolbar-button \{[\s\S]*?border-radius: 0;/);
  assert.match(html, /\.flow-badge \{/);
  assert.doesNotMatch(html, /\.flow-kind-options \{/);
  assert.match(html, /top: var\(--graph-top-offset\);/);
  assert.match(html, /right: 0;/);
  assert.match(html, /bottom: 0;/);
  assert.match(html, /left: 0;/);
  assert.match(html, /syncRevisionGraphWebviewToolbarSafeHeight\(root, toolbar\)/);
  assert.match(html, /observeRevisionGraphWebviewToolbarSafeHeight\([\s\S]*?scheduleVirtualSceneRender\('toolbar-resize', true\)/);
  assert.match(html, /window\.addEventListener\('pagehide', \(\) => observer\.disconnect\(\), \{ once: true \}\)/);
});

test('synchronizes the toolbar safe height from its rendered border box', () => {
  const runtime = createWebviewRuntime();
  const toolbar = runtime.elements.get('viewControls')!;

  toolbar.clientHeight = 95.2;
  assert.equal(runtime.context.calculateRevisionGraphWebviewToolbarSafeHeight(95.2), 96);
  assert.equal(runtime.context.calculateRevisionGraphWebviewToolbarSafeHeight(0), null);
  assert.equal(runtime.context.calculateRevisionGraphWebviewToolbarSafeHeight(Number.NaN), null);
  assert.equal(
    runtime.context.syncRevisionGraphWebviewToolbarSafeHeight(runtime.documentElement, toolbar),
    true
  );
  assert.equal(runtime.documentElement.style.getPropertyValue('--toolbar-safe-height'), '96px');
  assert.equal(
    runtime.context.syncRevisionGraphWebviewToolbarSafeHeight(runtime.documentElement, toolbar),
    false
  );
});

test('rehydrates the webview after the shell is recreated', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(
    html,
    /window\.addEventListener\('message', \(event\) => \{\s*if \(isRevisionGraphWebviewHostMessage\(event\.data\)\) \{\s*handleHostMessage\(event\.data\);\s*\}\s*\}\);\s*vscode\.postMessage\(createRevisionGraphWebviewReadyMessage\(\)\);/s
  );
});

test('keeps loading and error primitives in the shell runtime', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /<body class="loading" aria-busy="true">/);
  assert.match(html, /id="loadingOverlay" aria-hidden="false"/);
  assert.match(html, /Opening revision graph\.\.\./);
  assert.match(html, /function setToolbarBusy\(isBusy, pendingControl = null\)/);
  assert.match(html, /function showLoading\(label, pendingControl = null, mode = 'blocking'\)/);
  assert.match(html, /function runWithLoading\(label, work, pendingControl = null, mode = 'blocking'\)/);
  assert.match(html, /function hideLoading\(\)/);
  assert.match(html, /function showError\(message\)/);
  assert.match(
    html,
    /if \(nextState\.loading\) \{\s*hideStatus\(\);\s*showLoading\(nextState\.loadingLabel \|\| graphText\('Loading revision graph\.\.\.'\), null, 'blocking'\);\s*\}\s*else \{\s*hideLoading\(\);\s*\}/s
  );
  assert.match(html, /data-pending="true"/);
  assert.match(html, /class="loading-overlay"/);
  assert.match(html, /showRevisionGraphWebviewLoading\(\s*\{\s*body: document\.body,\s*overlay: loadingOverlay,\s*message: loadingMessage\s*\},\s*label,\s*mode\s*\);/s);
  assert.match(html, /elements\.body\.classList\.remove\('loading', 'loading-subtle'\);/);
  assert.match(html, /elements\.overlay\.setAttribute\('data-mode', mode\);/);
  assert.match(html, /body\.loading-subtle \.loading-overlay/);
});

test('shows loading feedback while centering the graph on HEAD', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(
    html,
    /centerHeadButton\.addEventListener\('click', async \(\) => \{\s*await runWithLoading\('Centering on HEAD\.\.\.', async \(\) => \{\s*centerGraphInViewport\(\);\s*\}, centerHeadButton, 'subtle'\);/s
  );
  assert.doesNotMatch(html, /autoArrangeLayout\(\)/);
  assert.doesNotMatch(html, /fetchButton\.addEventListener\('click'/);
});

test('reloads the graph from the webview toolbar', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /function createRevisionGraphWebviewDom\(\) \{/);
  assert.match(html, /reloadButton: requireRevisionGraphElement\('reloadButton'\)/);
  assert.match(html, /reloadMenuButton: requireRevisionGraphElement\('reloadMenuButton'\)/);
  assert.match(html, /fetchAllButton: requireRevisionGraphElement\('fetchAllButton'\)/);
  assert.match(html, /pullButton: requireRevisionGraphElement\('pullButton'\)/);
  assert.match(html, /pushButton: requireRevisionGraphElement\('pushButton'\)/);
  assert.match(html, /pushMenuButton: requireRevisionGraphElement\('pushMenuButton'\)/);
  assert.match(html, /syncButton: requireRevisionGraphElement\('syncButton'\)/);
  assert.match(html, /\} = createRevisionGraphWebviewDom\(\);/);
  assert.match(
    html,
    /reloadButton\.addEventListener\('click', \(\) => \{\s*reloadRevisionGraph\(\);\s*\}\);/s
  );
  assert.match(
    html,
    /reloadMenuButton\.addEventListener\('click', \(event\) => \{\s*event\.stopPropagation\(\);\s*if \(reloadCacheMenu && !reloadCacheMenu\.hidden\) \{\s*closeReloadCacheMenu\(\);\s*\}\s*else \{\s*showReloadCacheMenu\(\);\s*\}\s*\}\);/s
  );
  assert.match(
    html,
    /function reloadRevisionGraph\(\) \{\s*closeReloadCacheMenu\(\);\s*postMessageWithLoading\(createRevisionGraphRefreshMessage\(\), 'Reloading revision graph\.\.\.', reloadButton\);/s
  );
  assert.match(
    html,
    /function reloadRevisionGraphWithEmptyCache\(\) \{\s*closeReloadCacheMenu\(\);\s*postMessageWithLoading\(\s*createRevisionGraphRefreshWithEmptyCacheMessage\(\),\s*'Reloading revision graph with empty cache\.\.\.',\s*reloadButton\s*\);/s
  );
  assert.match(html, /createRevisionGraphRefreshWithEmptyCacheMessage\(\)/);
  assert.match(html, /reloadCacheMenu\.id = 'reloadCacheMenu';/);
  assert.match(html, /emptyCacheButton\.textContent = 'With Empty Cache';/);
  assert.match(html, /reloadMenuButton\.setAttribute\('aria-expanded', 'true'\);/);
  assert.match(html, /reloadMenuButton\.setAttribute\('aria-expanded', 'false'\);/);
  assert.match(html, /const buttonRect = reloadMenuButton\.getBoundingClientRect\(\);/);
  assert.match(html, /\.reload-cache-menu/);
  assert.match(html, /fetchAllButton\.addEventListener\('click', \(\) => \{\s*if \(currentState\?\.remoteNames\?\.length\)\s*fetchDialog\.show\(currentState\);/s);
  assert.doesNotMatch(html, /postMessageWithLoading\(\{ type: 'fetch-current-repository' \}/);
  assert.match(
    html,
    /pullButton\.addEventListener\('click', \(\) => \{\s*vscode\.postMessage\(createRevisionGraphPullCurrentHeadMessage\(\)\);/s
  );
  assert.match(
    html,
    /pushButton\.addEventListener\('click', \(\) => \{\s*runRevisionGraphWebviewPrimaryPushAction\([\s\S]*?postPublishBranch, pushCurrentHead/s
  );
  assert.match(
    html,
    /pushMenuButton\.addEventListener\('click', \(event\) => \{\s*event\.stopPropagation\(\);\s*if \(pushModeMenu && !pushModeMenu\.hidden\) \{\s*closePushModeMenu\(\);\s*\}\s*else \{\s*showPushModeMenu\(\);\s*\}\s*\}\);/s
  );
  assert.match(html, /menu\.id = 'pushModeMenu';/);
  assert.doesNotMatch(html, /label: 'Push with Force With Lease', mode:/);
  assert.doesNotMatch(html, /label: 'Push with Force', mode:/);
  assert.match(html, /pushMenuButton\.setAttribute\('aria-expanded', 'true'\);/);
  assert.match(html, /pushMenuButton\.setAttribute\('aria-expanded', 'false'\);/);
  assert.match(html, /const buttonRect = pushMenuButton\.getBoundingClientRect\(\);/);
  assert.match(html, /pushModeMenu\.style\.top = Math\.max\(8, buttonRect\.bottom \+ 6\) \+ 'px';/);
  assert.match(
    html,
    /function pushCurrentHead\(mode\) \{\s*closePushModeMenu\(\);\s*vscode\.postMessage\(createRevisionGraphPushCurrentHeadMessage\(mode\)\);/s
  );
  assert.match(html, /syncButton\.addEventListener\('click', \(\) => \{\s*vscode\.postMessage\(createRevisionGraphSyncCurrentHeadMessage\(\)\);/s);
  assert.match(html, /syncRevisionGraphWebviewBasicToolbarUi\(\s*\{ scopeSelect, viewOptionsButton, reloadButton, reloadMenuButton, fetchAllButton \}/s);
  assert.match(html, /function syncRevisionGraphWebviewRemoteToolbarUi\(/);
  assert.match(html, /searchButton,\s*searchInput,\s*searchPrevButton,\s*searchNextButton,\s*searchCloseButton,\s*rangeFilterClearButton,\s*descendantFilterClearButton,\s*reloadButton,\s*reloadMenuButton,\s*fetchAllButton,\s*pullButton,\s*pushButton,\s*pushMenuButton,\s*syncButton,\s*centerHeadButton,/s);
  assert.match(html, /zoomOutButton,\s*zoomResetButton,\s*zoomInButton,/s);
  assert.match(html, /minimapZoomOutButton,\s*minimapZoomResetButton,\s*minimapZoomInButton,/s);
  assert.doesNotMatch(html, /TOOLBAR_LONG_PRESS_DELAY_MS/);
  assert.doesNotMatch(html, /scheduleReloadLongPressMenu/);
  assert.doesNotMatch(html, /schedulePushLongPressMenu/);
});

test('preserves the current viewport when zooming or resetting from toolbar buttons', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /const REVISION_GRAPH_WEBVIEW_ZOOM_LEVELS = \[0\.1, 0\.2, 0\.3, 0\.4, 0\.5, 0\.6, 0\.8, 1, 1\.25, 1\.5\];/);
  assert.match(html, /const zoomLevels = REVISION_GRAPH_WEBVIEW_ZOOM_LEVELS;/);
  assert.match(html, /function getNextRevisionGraphWebviewZoomLevel\(levels, currentZoom\)/);
  assert.match(html, /function getPreviousRevisionGraphWebviewZoomLevel\(levels, currentZoom\)/);
  assert.match(
    html,
    /function setZoom\(zoom, options = \{\}\) \{\s*const shouldPreserveViewport = options\.preserveViewport !== false;\s*const scenePlacementSnapshot = shouldPreserveViewport \? captureScenePlacementSnapshot\(\) : null;\s*const viewportSnapshot = shouldPreserveViewport \? captureViewportSnapshot\(\) : null;[\s\S]*?restoreViewportSnapshot\(viewportSnapshot\);/s
  );
  assert.match(html, /function calculateRevisionGraphWebviewViewportScrollPosition\(/);
  assert.match(html, /function captureRevisionGraphWebviewViewportSceneCenter\(/);
  assert.match(
    html,
    /zoomOutButton\.addEventListener\('click', \(\) => \{\s*zoomOut\(\);\s*\}\);/s
  );
  assert.match(
    html,
    /zoomInButton\.addEventListener\('click', \(\) => \{\s*zoomIn\(\);\s*\}\);/s
  );
  assert.match(
    html,
    /zoomResetButton\.addEventListener\('click', \(\) => \{\s*resetZoom\(\);\s*\}\);/s
  );
  assert.match(html, /function resetZoom\(\) \{\s*setZoom\(1\);\s*\}/s);
  assert.match(html, /setZoom\(1, \{ preserveViewport: false \}\);/);
});

test('does not recenter the graph when zooming from toolbar buttons', () => {
  const html = renderRevisionGraphShellHtml();

  assert.doesNotMatch(
    html,
    /zoomInButton\.addEventListener\('click', \(\) => \{\s*zoomIn\(\);\s*centerGraphInViewport\(\);/s
  );
  assert.doesNotMatch(
    html,
    /zoomOutButton\.addEventListener\('click', \(\) => \{\s*zoomOut\(\);\s*centerGraphInViewport\(\);/s
  );
});

test('center HEAD button does not crash when refs are grouped by families', async () => {
  const runtime = createWebviewRuntime();

  runtime.context.handleHostMessage({
    type: 'update-state',
    state: {
      viewMode: 'ready',
      hasRepositories: true,
      repositoryPath: '/workspace/repo',
      currentHeadName: 'main',
      currentHeadUpstreamName: 'origin/main',
      publishedLocalBranchNames: ['main'],
      isWorkspaceDirty: false,
      hasMergeConflicts: false,
      hasConflictedMerge: false,
      projectionOptions: {
        refScope: 'all',
        showTags: true,
        showRemoteBranches: true,
        showStashes: true,
        showCurrentBranchDescendants: true,
        revisionRange: undefined,
        descendantFocus: undefined
      },
      mergeBlockedTargets: [],
      primaryAncestorNextByHash: {},
      scene: {
        nodes: [
          {
            hash: 'head1',
            row: 0,
            refs: [{ name: 'main', kind: 'head' }],
            author: 'Ada',
            date: '2026-04-08',
            subject: 'Bootstrap'
          },
          {
            hash: 'branch1',
            row: 1,
            refs: [{ name: 'feature/demo', kind: 'branch' }],
            author: 'Ada',
            date: '2026-04-09',
            subject: 'Feature work'
          },
          {
            hash: 'remote1',
            row: 2,
            refs: [{ name: 'origin/feature/demo', kind: 'remote' }],
            author: 'Ada',
            date: '2026-04-10',
            subject: 'Remote update'
          }
        ],
        edges: [
          { from: 'head1', to: 'branch1' },
          { from: 'branch1', to: 'remote1' }
        ],
        laneCount: 2,
        rowCount: 3
      },
      nodeLayouts: [
        { hash: 'head1', lane: 0, row: 0, x: 0, width: 120, height: 40, defaultLeft: 26, defaultTop: 88 },
        { hash: 'branch1', lane: 1, row: 1, x: 180, width: 120, height: 40, defaultLeft: 206, defaultTop: 176 },
        { hash: 'remote1', lane: 1, row: 2, x: 240, width: 120, height: 40, defaultLeft: 266, defaultTop: 264 }
      ],
      references: [
        { id: 'head1::head::main', hash: 'head1', name: 'main', kind: 'head' },
        { id: 'branch1::branch::feature/demo', hash: 'branch1', name: 'feature/demo', kind: 'branch' },
        { id: 'remote1::remote::origin/feature/demo', hash: 'remote1', name: 'origin/feature/demo', kind: 'remote' }
      ],
      sceneLayoutKey: 'head1:0:0|branch1:1:180|remote1:2:240',
      baseCanvasWidth: 900,
      baseCanvasHeight: 500,
      emptyMessage: undefined,
      loading: false,
      loadingLabel: undefined,
      errorMessage: undefined
    }
  });

  const centerHead = runtime.elements.get('centerHeadButton')?.listeners.click?.[0];
  assert.ok(centerHead);
  await assert.doesNotReject(async () => {
    await centerHead();
  });
});

test('renders checkout menu actions with the destination branch name', () => {
  const runtime = createWebviewRuntime();
  const target = createContextMenuTarget('branch', 'feature/demo', 'Feature Demo');
  const plan = createContextMenuPlan(runtime, target, { currentHeadName: 'main' });
  const currentHeadPlan = createContextMenuPlan(runtime, target, {
    currentHeadName: 'feature/demo'
  });

  assert.deepEqual(
    plan.items.find((item: any) => item.action === 'checkout'),
    {
      section: 'Branch Operations',
      label: 'Checkout to: Feature Demo',
      action: 'checkout'
    }
  );
  assert.equal(currentHeadPlan.items.some((item: any) => item.action === 'checkout'), false);
});

test('renders structural commit actions for compare and branch creation', () => {
  const html = renderRevisionGraphShellHtml();
  const runtime = createWebviewRuntime();
  const plan = createContextMenuPlan(
    runtime,
    createContextMenuTarget('commit', 'abc12345', 'abc12345')
  );

  assert.deepEqual(
    plan.items.map((item: any) => item.action),
    [
      'show-log-target',
      'open-file-at-revision',
      'find-bug',
      'copy-hash',
      'compare-with-worktree',
      'focus-descendants',
      'reset-to-commit',
      'create-branch',
      'create-tag'
    ]
  );

  assert.match(html, /function createCommitSelectionId\(hash\) \{/);
  assert.match(html, /function formatShortCommitHash\(hash\) \{\s*return String\(hash \|\| ''\)\.slice\(0, 8\);\s*\}/s);
  assert.match(html, /function getStructuralNodeTarget\(hash\) \{/);
  assert.match(html, /label: formatShortCommitHash\(hash\)/);
  assert.match(html, /label: formatShortCommitHash\(node\.hash\)/);
  assert.match(html, /formatShortCommitHash\(node\.hash\),/);
  assert.match(html, /function createRevisionGraphShowLogTargetMessage\(target\)/);
  assert.match(html, /function createRevisionGraphShowLogRangeMessage\(base, compare\)/);
  assert.match(html, /function postShowLogTarget\(target\) \{\s*vscode\.postMessage\(createRevisionGraphShowLogTargetMessage\(target\)\);/s);
  assert.match(html, /function postShowLogRange\(base, compare\) \{\s*vscode\.postMessage\(createRevisionGraphShowLogRangeMessage\(base, compare\)\);/s);
  assert.match(html, /base\.hash === target\.hash/);
  assert.match(html, /compare\.hash === target\.hash/);
  assert.match(html, /function postCompareWithWorktree\(target\) \{\s*vscode\.postMessage\(createRevisionGraphCompareWithWorktreeMessage\(target\)\);/s);
  assert.match(html, /'copy-hash': \(\) => vscode\.postMessage\(createRevisionGraphCopyCommitHashMessage\(target\.hash\)\)/);
  assert.doesNotMatch(html, /Copy Commit Hash/);
  assert.match(html, /function postCopyRefName\(target\) \{\s*vscode\.postMessage\(createRevisionGraphCopyRefNameMessage\(target\)\);/s);
  assert.doesNotMatch(html, /Copy ref name to clipboard/);
  assert.match(html, /function createRevisionGraphResetToCommitMessage\(target\)/);
  assert.match(html, /type: 'reset-to-commit',\s*commitHash: target\.hash,\s*label: target\.label,\s*targetKind: target\.kind/s);
  assert.match(html, /if \(target\.kind !== 'commit'\) \{\s*message\.targetName = target\.name;\s*\}/s);
  assert.match(html, /function createRevisionGraphCreateBranchMessage\(target\)/);
  assert.match(
    html,
    /function createRevisionGraphMergeMessage\(target\)[\s\S]*?type: 'merge',[\s\S]*?refName: target\.name,[\s\S]*?refKind: target\.kind,[\s\S]*?commitHash: target\.hash/
  );
  assert.match(html, /function postCreateTag\(target\) \{\s*vscode\.postMessage\(createRevisionGraphCreateTagMessage\(target\)\);/s);
  assert.match(html, /let publishedLocalBranchNames = new Set\(\);/);
  assert.match(html, /const stateModel = createRevisionGraphWebviewRuntimeStateModel\(nextState, currentProjectionOptions\);/);
  assert.match(html, /publishedLocalBranchNames = new Set\(stateModel\.publishedLocalBranchNames\);/);
  assert.doesNotMatch(html, /appendMenuSubmenu\('Remote'/);
  assert.match(html, /function getCurrentHeadRemoteActionState\(\)/);
  assert.match(html, /function syncRevisionGraphWebviewRemoteToolbarButton\(/);
  assert.match(html, /graphText\('Pull from \{0\}', upstreamLabel\)/);
  assert.match(html, /graphText\('More push options for \{0\}', upstreamLabel\)/);
  assert.match(html, /function postPullCurrentHead\(\) \{\s*vscode\.postMessage\(createRevisionGraphPullCurrentHeadMessage\(\)\);/s);
  assert.match(html, /function createRevisionGraphPushCurrentHeadMessage\(mode\) \{\s*return \{ type: 'push-current-head', mode: mode \};/s);
  assert.match(html, /function postResetToCommit\(target\) \{\s*vscode\.postMessage\(createRevisionGraphResetToCommitMessage\(target\)\);/s);
  assert.doesNotMatch(html, /appendMenuItem\('Reset Workspace to HEAD'/);
  assert.doesNotMatch(html, /appendMenuItem\('Reset Workspace and Remove Untracked Files'/);
  assert.match(html, /let hasMergeConflicts = false;/);
  assert.match(html, /hasMergeConflicts = stateModel\.hasMergeConflicts;/);
  assert.match(html, /function createRevisionGraphStashSaveMessage\(\) \{\s*return \{ type: 'stash-save' \};\s*\}/s);
  assert.match(html, /function createRevisionGraphStashApplyMessage\(target\) \{\s*return \{ type: 'stash-apply', refName: target\.name \};\s*\}/s);
  assert.match(html, /function createRevisionGraphStashPopMessage\(target\) \{\s*return \{ type: 'stash-pop', refName: target\.name \};\s*\}/s);
  assert.match(html, /function createRevisionGraphStashDropMessage\(target\) \{\s*return \{ type: 'stash-drop', refName: target\.name \};\s*\}/s);
  assert.match(html, /function postStashSave\(\) \{\s*vscode\.postMessage\(createRevisionGraphStashSaveMessage\(\)\);/s);
  assert.match(html, /function postStashApply\(target\) \{\s*vscode\.postMessage\(createRevisionGraphStashApplyMessage\(target\)\);/s);
  assert.match(html, /function postStashPop\(target\) \{\s*vscode\.postMessage\(createRevisionGraphStashPopMessage\(target\)\);/s);
  assert.match(html, /function postStashDrop\(target\) \{\s*vscode\.postMessage\(createRevisionGraphStashDropMessage\(target\)\);/s);
  assert.match(html, /appendFlowGovernanceActions\(getFlowBranchInfo\(target\.name\), target\);/);
  assert.match(html, /if \(flowBranch\.kind === 'main'\) \{\s*entries\.push\(\s*\{ label: graphText\('Start New Release'\), onClick: \(\) => vscode\.postMessage\(createRevisionGraphPrepareStartFlowBranchMessage\(target, 'release'\)\) \},\s*\{ label: graphText\('Start New Feature'\), onClick: \(\) => vscode\.postMessage\(createRevisionGraphPrepareStartFlowBranchMessage\(target, 'feature'\)\) \},\s*\{ label: graphText\('Start New Package'\), onClick: \(\) => vscode\.postMessage\(createRevisionGraphPrepareStartFlowBranchMessage\(target, 'package'\)\) \},\s*\{ label: graphText\('Start New Hot Fix'\), onClick: \(\) => vscode\.postMessage\(createRevisionGraphPrepareStartFlowBranchMessage\(target, 'hotfix'\)\) \}\s*\);/s);
  assert.match(html, /flowBranch\.kind === 'feature'[\s\S]*?Start New Task[\s\S]*?createRevisionGraphPrepareStartFlowBranchMessage\(target, 'task'\)/);
  assert.match(html, /flowBranch\.kind === 'feature'[\s\S]*?Start New Package[\s\S]*?createRevisionGraphPrepareStartFlowBranchMessage\(target, 'package'\)/);
  assert.match(html, /flowBranch\.kind === 'feature'[\s\S]*?Start New Bug[\s\S]*?createRevisionGraphPrepareStartFlowBranchMessage\(target, 'bug'\)/);
  assert.match(html, /flowBranch\.kind === 'feature'[\s\S]*?Prepare Equalization[\s\S]*?showFlowEqualizationForm\(target\)/);
  assert.match(html, /flowBranch\.kind === 'release'[\s\S]*?Start New Feature[\s\S]*?createRevisionGraphPrepareStartFlowBranchMessage\(target, 'feature'\)[\s\S]*?Start New Package[\s\S]*?createRevisionGraphPrepareStartFlowBranchMessage\(target, 'package'\)[\s\S]*?Start New Task[\s\S]*?createRevisionGraphPrepareStartFlowBranchMessage\(target, 'task'\)[\s\S]*?Start New Bug[\s\S]*?createRevisionGraphPrepareStartFlowBranchMessage\(target, 'bug'\)/);
  assert.match(html, /flowBranch\.kind === 'release'[\s\S]*?Prepare Equalization[\s\S]*?showFlowEqualizationForm\(target\)/);
  assert.match(html, /appendMenuSubmenu\('Flow Governance', entries\);/);
  assert.match(html, /flowBranch\.kind === 'package'\) \{\s*entries\.push\(\s*\{ label: graphText\('Start New Feature'\), onClick: \(\) => vscode\.postMessage\(createRevisionGraphPrepareStartFlowBranchMessage\(target, 'feature'\)\) \},\s*\{ label: graphText\('Start New Bug'\), onClick: \(\) => vscode\.postMessage\(createRevisionGraphPrepareStartFlowBranchMessage\(target, 'bug'\)\) \}\s*\);\s*\}/s);
  assert.match(html, /let remoteTagPublicationState = new Map\(\);/);
  assert.match(html, /let pendingRemoteTagStateRequests = new Set\(\);/);
  assert.match(html, /case 'set-remote-tag-state':\s*setRemoteTagState\(message\.tagName, message\.state\);/);
  assert.match(html, /remoteTagPublicationState\.set\(tagName, normalizedState\);/);
  assert.match(html, /case 'update-state':\s*applyTracedHostMessage\(message, 'webview\.apply\.update-state', \(\) => \{\s*applyState\(message\.state, false, \{ invalidateRemoteTagState: true \}\);/s);
  assert.match(html, /syncRemoteTagStateCache\(stateModel\.state, previousRepositoryPath, !!options\.invalidateRemoteTagState\);/);
  assert.match(html, /if \(previousRepositoryPath !== nextRepositoryPath \|\| invalidateRemoteTagState\) \{\s*remoteTagPublicationState\.clear\(\);\s*pendingRemoteTagStateRequests\.clear\(\);\s*return;/s);
  assert.match(html, /const currentTagNames = new Set\(\(\(nextState && nextState\.references\) \|\| \[\]\)\s*\.filter\(\(ref\) => ref\.kind === 'tag'\)\s*\.map\(\(ref\) => ref\.name\)\);/s);
  assert.match(html, /function retryRemoteTagState\(target\) \{\s*if \(!target \|\| target\.kind !== 'tag'\) \{\s*return;\s*\}\s*remoteTagPublicationState\.delete\(target\.name\);\s*requestRemoteTagState\(target\);/s);
  assert.match(html, /function requestRemoteTagState\(target\) \{\s*if \(\s*!target \|\|\s*target\.kind !== 'tag' \|\|\s*remoteTagPublicationState\.has\(target\.name\) \|\|\s*pendingRemoteTagStateRequests\.has\(target\.name\)/s);
  assert.match(html, /function createRevisionGraphResolveRemoteTagStateMessage\(target\)/);
  assert.match(html, /function postDeleteRemoteTag\(target\) \{\s*vscode\.postMessage\(createRevisionGraphDeleteRemoteTagMessage\(target\)\);/s);
  assert.match(html, /function syncRevisionGraphWebviewSelectionHighlightsUi\(/);
  assert.match(html, /element\.classList\.toggle\('base-target', baseHash === hash\);/);
  assert.match(html, /syncRevisionGraphWebviewSelectionHighlightsUi\(\s*Array\.from\(document\.querySelectorAll\('\[data-ref-id\]'\)\),\s*nodeElements,/s);
  assert.match(html, /<span class="node-base-badge">\(Base\)<\/span>/);
  assert.match(html, /\.node\.base-target\.has-compare \.node-base-badge/);
  assert.match(html, /right: -10px;/);
  assert.match(html, /transform: translate\(100%, -50%\);/);
  assert.doesNotMatch(html, /base-suffix/);
});

test('main Flow Governance menu starts Package and retains existing actions', () => {
  for (const sourceRefName of ['main', 'master', 'Latam/Main']) {
    const runtime = createWebviewRuntime();
    runtime.context.handleHostMessage({ type: 'init-state', state: createReadyGraphState() });
    runtime.context.appendFlowGovernanceActions({ refName: sourceRefName, kind: 'main' }, createContextMenuTarget('head', sourceRefName));
    const actions = runtime.createdElements.filter(element => element.attributes.get('role') === 'menuitem' && element.textContent);
    assert.deepEqual(actions.map(element => element.textContent), ['Start New Release', 'Start New Feature', 'Start New Package', 'Start New Hot Fix']);
    actions.find(element => element.textContent === 'Start New Package')!.listeners.click[0]({ detail: 1 });
    assert.deepEqual(runtime.postedMessages.at(-1), { origin: createReadyGraphState().messageOrigin, type: 'start-flow-branch', phase: 'prepare', branchKind: 'package', sourceRefName });
  }
});

test('package Flow Governance menu offers Feature and Bug and routes the selected source', () => {
  for (const sourceRefName of ['package', 'package/payment', 'Latam/Package/payment']) {
    const runtime = createWebviewRuntime();
    runtime.context.handleHostMessage({ type: 'init-state', state: createReadyGraphState() });
    const target = createContextMenuTarget('branch', sourceRefName);
    runtime.context.appendFlowGovernanceActions({ refName: sourceRefName, kind: 'package' }, target);
    const actions = runtime.createdElements.filter(element => element.attributes.get('role') === 'menuitem' && element.textContent);
    assert.deepEqual(actions.map(element => element.textContent), ['Start New Feature', 'Start New Bug']);
    for (const action of actions) {
      action.listeners.click[0]({ detail: 1 });
    }
    assert.deepEqual(runtime.postedMessages.slice(-2), [
      { origin: createReadyGraphState().messageOrigin, type: 'start-flow-branch', phase: 'prepare', branchKind: 'feature', sourceRefName },
      { origin: createReadyGraphState().messageOrigin, type: 'start-flow-branch', phase: 'prepare', branchKind: 'bug', sourceRefName }
    ]);
  }
});

test('builds context menu policies for branches, stashes, and remote tags', () => {
  const runtime = createWebviewRuntime();
  const branch = createContextMenuTarget('branch', 'feature/demo');
  const branchPlan = createContextMenuPlan(runtime, branch);
  const protectedBranchPlan = createContextMenuPlan(runtime, branch, {
    publishedLocalBranchNames: new Set(['feature/demo']),
    mergeBlockedTargets: new Set(['branch::feature/demo'])
  });
  const stashPlan = createContextMenuPlan(
    runtime,
    createContextMenuTarget('stash', 'stash@{0}')
  );
  const dirtyHeadPlan = createContextMenuPlan(
    runtime,
    createContextMenuTarget('head', 'main'),
    { isWorkspaceDirty: true }
  );
  const conflictedHeadPlan = createContextMenuPlan(
    runtime,
    createContextMenuTarget('head', 'main'),
    { isWorkspaceDirty: true, hasMergeConflicts: true }
  );
  const tag = createContextMenuTarget('tag', 'v2.0.0');
  const loadingTagPlan = createContextMenuPlan(runtime, tag);
  const publishedTagPlan = createContextMenuPlan(runtime, tag, {
    remoteTagState: 'published'
  });
  const unpublishedTagPlan = createContextMenuPlan(runtime, tag, {
    remoteTagState: 'unpublished'
  });
  const unknownTagPlan = createContextMenuPlan(runtime, tag, {
    remoteTagState: 'unknown'
  });

  assert.deepEqual(
    ['checkout', 'publish-branch', 'delete-ref', 'merge'].map((action) =>
      branchPlan.items.some((item: any) => item.action === action)
    ),
    [true, true, true, true]
  );
  assert.deepEqual(
    branchPlan.items
      .filter((item: any) => item.submenu === 'Copy')
      .map((item: any) => item.action),
    ['copy-hash', 'copy-ref-name']
  );
  assert.deepEqual(
    branchPlan.items
      .filter((item: any) => item.submenu === 'Create')
      .map((item: any) => item.action),
    ['create-branch', 'create-tag']
  );
  assert.equal(
    createContextMenuPlan(runtime, branch, { hasSelection: true }).items.some(
      (item: any) => item.action === 'clear-selection'
    ),
    false
  );
  assert.equal(
    createContextMenuPlan(runtime, createContextMenuTarget('commit', 'abc123')).items.find(
      (item: any) => item.action === 'copy-hash'
    )?.submenu,
    undefined
  );
  assert.equal(
    protectedBranchPlan.items.some((item: any) => item.action === 'publish-branch'),
    false
  );
  assert.equal(protectedBranchPlan.items.some((item: any) => item.action === 'merge'), false);
  assert.deepEqual(
    stashPlan.items
      .filter((item: any) => item.action.startsWith('stash-'))
      .map((item: any) => item.action),
    ['stash-apply', 'stash-pop', 'stash-drop']
  );
  assert.equal(stashPlan.items.some((item: any) => item.action === 'create-branch'), false);
  assert.equal(dirtyHeadPlan.items.some((item: any) => item.action === 'stash-save'), true);
  assert.equal(conflictedHeadPlan.items.some((item: any) => item.action === 'stash-save'), false);
  assert.equal(loadingTagPlan.shouldRequestRemoteTagState, true);
  assert.equal(
    loadingTagPlan.items.find((item: any) => item.action === 'remote-tag-loading')?.disabled,
    true
  );
  assert.equal(
    publishedTagPlan.items.some((item: any) => item.action === 'delete-remote-tag'),
    true
  );
  assert.equal(unpublishedTagPlan.items.some((item: any) => item.action === 'push-tag'), true);
  assert.equal(
    unknownTagPlan.items.some((item: any) => item.action === 'retry-remote-tag-state'),
    true
  );
});

test('places context submenus with an overlap on either side of the parent menu', () => {
  const runtime = createWebviewRuntime();
  const place = runtime.context.calculateRevisionGraphWebviewContextSubmenuPlacement;

  assert.deepEqual(place({
    anchorLeft: 100,
    anchorRight: 350,
    anchorTop: 100,
    submenuWidth: 220,
    submenuHeight: 120,
    viewportWidth: 1000,
    viewportHeight: 800
  }), { left: 349, top: 94 });
  assert.deepEqual(place({
    anchorLeft: 300,
    anchorRight: 550,
    anchorTop: 100,
    submenuWidth: 220,
    submenuHeight: 120,
    viewportWidth: 600,
    viewportHeight: 800
  }), { left: 81, top: 94 });
});

test('delays context submenu closure and cancels it on re-entry', () => {
  const runtime = createWebviewRuntime();
  let scheduled: (() => void) | undefined;
  let scheduledDelay = 0;
  const clearedTimers: number[] = [];
  const timer = {
    setTimeout(callback: () => void, delay: number) {
      scheduled = callback;
      scheduledDelay = delay;
      return 17;
    },
    clearTimeout(timerId: number) {
      clearedTimers.push(timerId);
    }
  };
  const scheduler = runtime.context.createRevisionGraphWebviewContextSubmenuCloseScheduler(timer);
  const group = {} as any;
  const anotherGroup = {} as any;
  let closeCount = 0;

  scheduler.schedule(group, () => { closeCount += 1; });
  scheduler.cancel(anotherGroup);
  assert.deepEqual(clearedTimers, []);
  scheduler.cancel(group);
  assert.deepEqual(clearedTimers, [17]);
  assert.equal(scheduledDelay, 120);

  scheduler.schedule(group, () => { closeCount += 1; });
  scheduled?.();
  assert.equal(closeCount, 1);
});

test('renders grouped graph context menus', () => {
  const html = renderRevisionGraphShellHtml();
  const runtime = createWebviewRuntime();
  const base = createContextMenuTarget('branch', 'main');
  const compare = createContextMenuTarget('branch', 'feature/demo');
  const comparisonTargets = runtime.context.getRevisionGraphWebviewContextMenuComparisonTargets(
    [base, compare],
    compare
  );
  const comparisonPlan = createContextMenuPlan(runtime, compare, {
    comparisonTargets,
    focusRangeActionLabel: 'Focus Range',
    focusDescendantsActionLabel: null
  });

  assert.deepEqual(
    comparisonPlan.items.map((item: any) => item.action),
    [
      'compare-selected',
      'show-log-range',
      'unified-diff',
      'focus-range',
      'find-bug',
      'copy-hash',
      'copy-ref-name',
      'reset-to-commit',
      'clear-selection'
    ]
  );

  assert.match(html, /function appendMenuSubmenu\(label, entries\)/);
  assert.match(html, /\.reference-tooltip \{[\s\S]*?position: fixed;[\s\S]*?width: min\(360px, calc\(100vw - 24px\)\);/s);
  assert.match(html, /function showReferenceTooltip\(refElement\)/);
  assert.equal(html.match(/function showReferenceTooltip\(refElement\)/g)?.length, 1);
  assert.match(html, /reference\.description[\s\S]*?reference-tooltip-description/);
  assert.match(html, /formatWebviewTooltipDate\(node\.date, 'Unknown date'\)/);
  assert.match(html, /function formatWebviewTooltipDate\(value, fallbackText\)/);
  assert.match(html, /new Intl\.DateTimeFormat\('en-US', options\)\.format\(date\)/);
  assert.match(html, /reference-tooltip-kind/);
  assert.match(html, /\.reference-tooltip-kind \{[\s\S]*?display: inline-flex;[\s\S]*?min-height: 19px;[\s\S]*?padding: 3px 5px 2px;/s);
  assert.match(html, /\.ref-line \{[\s\S]*?gap: 7px;/s);
  assert.match(html, /\.flow-badge \{[\s\S]*?width: 18px; min-width: 18px;[\s\S]*?border: 0;[\s\S]*?background: color-mix\(in srgb, currentColor 12%, transparent\);[\s\S]*?color: inherit;/s);
  assert.match(html, /\.flow-badge-icon \{[\s\S]*?position: static;[\s\S]*?inset: auto; width: 12px; height: 12px;/s);
  assert.match(html, /\.flow-badge-icon\[data-icon="tasklist"\] \{ width: 11px; height: 11px; \}/);
  assert.match(html, /body\.vscode-high-contrast \.flow-badge,[\s\S]*?body\.vscode-high-contrast-light \.flow-badge \{[\s\S]*?--vscode-contrastBorder/s);
  assert.match(html, /function renderReferenceTooltipKind\(flowKind, referenceKind\)/);
  assert.match(html, /getRevisionGraphWebviewReferenceKindLabel\(referenceKind\)/);
  assert.match(html, /renderRevisionGraphWebviewReferenceKindIcon\(referenceKind\)/);
  assert.match(html, /reference-tooltip-kind-badge flow-badge/);
  assert.match(html, /escapeHtml\(referenceKindLabel\)[\s\S]*?reference/);
  assert.match(html, /flowKind !== 'unknown'/);
  assert.match(html, /reference-tooltip-flow-badge flow-badge flow-kind-/);
  assert.match(html, /role="img" aria-label="[\s\S]*?branch type/);
  assert.match(html, /reference-tooltip-unknown-kind/);
  assert.match(html, /reference-tooltip-unknown-kind[\s\S]*?aria-hidden="true"/);
  assert.match(html, /reference-tooltip-unknown-label[\s\S]*?escapeHtml\(graphText\('\{0\} branch', kindLabel\)\)/);
  assert.match(html, /\.reference-tooltip-unknown-label \{[\s\S]*?color: var\(--muted\);[\s\S]*?font-size: 10px;[\s\S]*?white-space: nowrap;/s);
  assert.match(html, /renderRevisionGraphWebviewFlowKindIcon\(flowKind\)/);
  assert.doesNotMatch(html, /--flow-kind-accent/);
  assert.doesNotMatch(html, /\.flow-badge\.flow-kind-(?:main|release|feature|task)/);
  assert.match(html, /getRevisionGraphWebviewFlowKindLabel\(flowKind\)/);
  assert.match(html, /reference-tooltip-kind">/);
  assert.match(html, /pointer-events: auto;/);
  assert.match(html, /function bindReferenceTooltipEvents\(\)/);
  assert.match(html, /const TOOLTIP_SHOW_DELAY_MS = 1000;/);
  assert.match(html, /function scheduleShowReferenceTooltip\(refElement\)/);
  assert.match(html, /createRevisionGraphWebviewDelayedActionScheduler\(window, TOOLTIP_SHOW_DELAY_MS\)/);
  assert.match(html, /referenceTooltipShowScheduler\.schedule\(refElement, \(\) => showReferenceTooltip\(refElement\)\);/);
  assert.match(html, /nodeLayer\.addEventListener\('mouseover',[\s\S]*?scheduleShowReferenceTooltip\(refElement\);/s);
  assert.match(html, /nodeLayer\.addEventListener\('focusin',[\s\S]*?scheduleShowReferenceTooltip\(refElement\);/s);
  assert.match(html, /function scheduleHideReferenceTooltip\(\) \{\s*cancelShowReferenceTooltip\(\);[\s\S]*?referenceTooltipHideScheduler\.schedule\(referenceTooltip, hideReferenceTooltip\);/s);
  assert.match(html, /nodeLayer\.addEventListener\('contextmenu', \(event\) => \{\s*hideReferenceTooltip\(\);/s);
  assert.match(html, /referenceTooltip\.addEventListener\('mouseenter', cancelHideReferenceTooltip\)/);
  assert.match(html, /referenceTooltip\.addEventListener\('mouseleave', scheduleHideReferenceTooltip\)/);
  assert.match(html, /referenceTooltip\.addEventListener\('focusin', cancelHideReferenceTooltip\)/);
  assert.match(html, /referenceTooltip\.addEventListener\('focusout', handleReferenceTooltipFocusOut\)/);
  assert.match(html, /nodeLayer\.addEventListener\('focusout', handleReferenceTooltipReferenceFocusOut\)/);
  assert.match(html, /isReferenceTooltipFocusTarget\(event && event\.relatedTarget\)/);
  assert.match(html, /function clearReferenceTooltipCommitStats\(\)/);
  assert.match(html, /clearReferenceTooltipCommitStats\(\);\s*hideReferenceTooltip\(\);/s);
  assert.match(html, /renderCopyHashIconButton\('reference-tooltip-action reference-tooltip-action-icon', 'data-reference-tooltip-action', 'copy-commit-hash', node\.hash\)/);
  assert.match(html, /\.reference-tooltip-hash \{[\s\S]*?color: var\(--vscode-textLink-foreground, var\(--accent\)\);/s);
  assert.match(html, /\.reference-tooltip-action-icon \{[\s\S]*?width: 22px;[\s\S]*?min-width: 22px;/s);
  assert.match(html, /data-reference-tooltip-action="open-commit-on-remote"/);
  assert.match(html, /createRevisionGraphLoadCommitShortStatMessage\(commitHash\)/);
  assert.match(html, /case 'set-commit-short-stat':/);
  assert.match(html, /reference-tooltip-insertions/);
  assert.match(html, /reference-tooltip-deletions/);
  assert.match(html, /function placeReferenceTooltip\(refElement\)/);
  assert.match(html, /tabindex="0" aria-controls="referenceTooltip" aria-haspopup="dialog"/);
  assert.match(html, /const nodeTitle = visibleReferences\.length === 0/);
  assert.match(html, /\.context-menu \{[^}]*min-width: min\(250px, calc\(100vw - 16px\)\);/s);
  assert.match(html, /\.context-submenu \{[^}]*min-width: min\(220px, calc\(100vw - 16px\)\);/s);
  assert.match(html, /\.context-menu, \.context-submenu \{[^}]*width: max-content;[^}]*max-width: min\(480px, calc\(100vw - 16px\)\);[^}]*max-height: calc\(100vh - 16px\);[^}]*overflow-x: hidden;[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;/s);
  assert.match(html, /\.context-menu-item \{[^}]*white-space: normal;[^}]*overflow-wrap: anywhere;/s);
  assert.match(html, /\.context-menu-label \{[^}]*white-space: normal;[^}]*overflow-wrap: anywhere;/s);
  assert.match(html, /\.context-menu-item:not\(:disabled\):hover,[\s\S]*?background: color-mix\(in srgb, var\(--accent\) 12%, transparent\);/);
  assert.match(html, /\.context-menu-submenu \{\s*position: relative;\s*\}/s);
  assert.match(html, /\.context-submenu-trigger \{[^}]*justify-content: space-between;/s);
  assert.match(html, /\.context-submenu \{\s*position: fixed;\s*z-index: 61;/s);
  assert.match(html, /\.context-menu-submenu\.open > \.context-submenu \{\s*display: block;\s*\}/s);
  assert.match(html, /\.flow-dialog-backdrop \{\s*position: fixed;\s*inset: 0;\s*z-index: 75;/s);
  assert.match(html, /\.flow-form-input \{[^}]*border: 1px solid var\(--vscode-input-border, var\(--border\)\);/s);
  assert.match(html, /\.flow-form-field\[hidden\] \{\s*display: none;\s*\}/s);
  assert.match(html, /\.reference-tooltip \{[\s\S]*?position: fixed;[\s\S]*?width: min\(360px, calc\(100vw - 24px\)\);/s);
  assert.match(html, /function showReferenceTooltip\(refElement\)/);
  assert.match(html, /reference\.description[\s\S]*?reference-tooltip-description/);
  assert.match(html, /function placeReferenceTooltip\(refElement\)/);
  assert.match(html, /tabindex="0" aria-controls="referenceTooltip" aria-haspopup="dialog"/);
  assert.match(html, /const nodeTitle = visibleReferences\.length === 0/);
  assert.match(html, /button\.className = 'context-menu-item';/);
  assert.match(html, /button\.className = 'context-menu-item context-submenu-trigger';/);
  assert.doesNotMatch(html, /context-menu-group/);
  assert.match(html, /context-submenu/);
  assert.match(html, /context-menu-chevron/);
  assert.match(html, /function appendMenuSection\(label\)/);
  assert.match(html, /const submenu = item\.submenu;[\s\S]*?appendMenuSubmenu\(submenu, entries\);/);
  assert.match(html, /appendMenuSection\('Flow Governance'\);\s*appendMenuSubmenu\('Flow Governance', entries\);/s);
  assert.match(html, /function openContextSubmenu\(group\)/);
  assert.match(html, /function placeContextSubmenu\(group, submenu\)/);
  assert.match(html, /group\.addEventListener\('mouseleave', \(\) => contextSubmenuCloseScheduler\.schedule\(group, \(\) => closeContextSubmenu\(group\)\)\);/);
  assert.match(html, /submenu\.addEventListener\('mouseenter', keepSubmenuOpen\);/);
  assert.match(html, /createRevisionGraphWebviewContextSubmenuCloseScheduler\(\)/);
  assert.match(html, /contextSubmenuCloseScheduler\.cancel\(group\);\s*openContextSubmenu\(group\);/s);
  assert.doesNotMatch(html, /anchorRect\.right \+ 6|anchorRect\.left - width - 6/);
  assert.match(html, /function showFlowBranchForm\(target, branchKind\)/);
  assert.match(html, /function showRevisionGraphWebviewFlowBranchForm\(message, targets, showForm\)/);
  assert.match(html, /createRevisionGraphWebviewFlowBranchTextField\('flowBranchTaskDevInput', graphText\('Dev Task \*'\), 40\)/);
  assert.match(html, /createRevisionGraphWebviewFlowBranchTextField\('flowBranchShortNameInput', graphText\('Short name \*'\), 199\)/);
  assert.match(html, /nextBranchKind === 'bug'[\s\S]*?graphText\('Bug ID \*'\)[\s\S]*?nextBranchKind === 'hotfix' \? graphText\('Hotfix ID \*'\) : graphText\('Dev Task \*'\)/);
  assert.match(html, /if \(!description\)/);
  assert.match(html, /taskDev \+ '-' \+ shortName/);
  assert.match(html, /!\/\^\[0-9\]\+\$\/\.test\(taskDev\)/);
  assert.match(html, /function getRevisionGraphWebviewFlowBranchDialogCopy\(branchKind\)/);
  assert.match(html, /if \(branchKind === 'package'\) \{\s*return \{ title: graphText\('Start New Package'\), submitLabel: graphText\('Create Package'\) \};\s*\}/s);
  assert.match(html, /createRevisionGraphWebviewFlowBranchTextField\('flowBranchNameInput', graphText\('Name \*'\), 240\)/);
  assert.match(html, /input\.setAttribute\('aria-required', 'true'\);/);
  assert.match(html, /descriptionText\.textContent = graphText\('Description \*'\);/);
  assert.match(html, /descriptionInput\.required = true;/);
  assert.match(html, /descriptionInput\.setAttribute\('aria-required', 'true'\);/);
  assert.match(html, /flowFormBridge\.submit\(createRevisionGraphStartFlowBranchMessage\(target, branchKind, name, description\)\)/);
  assert.match(html, /function showFlowEqualizationForm\(target\)/);
  assert.match(html, /originText\.textContent = graphText\('Origin branch \*'\);/);
  assert.match(html, /descriptionText\.textContent = graphText\('Description \*'\);/);
  assert.match(html, /reference\.kind === 'main' \|\| reference\.kind === 'release'/);
  assert.match(html, /reference\.refName !== targetRefName/);
  assert.match(html, /function postPrepareFlowEqualization\(targetRefName, originRefName, description\)/);
  assert.match(html, /function postPrepareFlowEqualization\(targetRefName, originRefName, description\) \{\s*return flowFormBridge\.submit\(/s);
  assert.doesNotMatch(html, /postMessageWithLoading\(\s*createRevisionGraphPrepareFlowEqualizationMessage/s);
  assert.match(html, /context-separator/);
  assert.match(html, /function createRevisionGraphFocusRangeMessage\(base, compare\)/);
  assert.match(html, /function createRevisionGraphFocusDescendantsMessage\(target\)/);
  assert.match(html, /function createRevisionGraphFocusRangeMessage\(base, compare\) \{[\s\S]*?descendantFocus: null,[\s\S]*?revisionRange:/s);
  assert.match(html, /function createRevisionGraphFocusDescendantsMessage\(target\) \{[\s\S]*?revisionRange: null,[\s\S]*?descendantFocus:/s);
  assert.match(html, /function getFocusRangeActionLabel\(base, compare, activeRange = currentProjectionOptions\.revisionRange\)/);
  assert.match(html, /function postFocusRange\(base, compare\)/);
  assert.match(html, /function getFocusDescendantsActionLabel\(target, activeFocus = currentProjectionOptions\.descendantFocus\)/);
  assert.match(html, /function postFocusDescendants\(target\)/);
  assert.match(html, /placeContextMenu\(clientX, clientY\);/);
  assert.doesNotMatch(html, /contextMenu\.querySelector\('\\.context-menu-item'\)\?\.focus\(\);/);
  assert.doesNotMatch(html, /selectionActionBar/);
  assert.doesNotMatch(html, /appendSelectionAction/);
});

test('renders keyboard reference menus with scoped navigation and focus lifecycle', () => {
  const html = renderRevisionGraphShellHtml();
  assert.match(html, /createRevisionGraphContextMenuKeyboard/);
  assert.match(html, /contextMenuKeyboard\.referenceKeydown/);
  assert.match(html, /contextMenuKeyboard\.beforeRender/);
  assert.match(html, /contextMenuKeyboard\.afterRender/);
  assert.match(html, /id="contextMenu" role="menu"/);
  const layer = (selector: string) => Number(html.match(new RegExp(selector + '\\s*\\{[^}]*z-index:\\s*(\\d+)', 's'))?.[1]);
  assert.ok(layer('\\.context-menu') > layer('\\.view-controls'), 'focused actions must appear above the toolbar');
  assert.ok(layer('\\.context-menu') < layer('\\.loading-overlay'), 'menus stay below the loading overlay');
});

test('keyboard reference menus open beside the reference without executing or changing selection', () => {
  const fixture = createMenuKeyboardFixture();
  const shortcut = fixture.event('F10', fixture.reference, { shiftKey: true });
  fixture.controller.referenceKeydown(shortcut);
  assert.equal(shortcut.prevented, true);
  assert.deepEqual(fixture.opened, [[28, 45, fixture.target]]);
  assert.equal(fixture.active(), fixture.first);
  assert.deepEqual(fixture.selections, []);
  fixture.controller.referenceKeydown(fixture.event('Enter', fixture.reference, { ctrlKey: true }));
  assert.deepEqual(fixture.selections, [['branch:feature/demo', true]]);
  const unrelated = fixture.event('F10', fixture.reference);
  fixture.controller.referenceKeydown(unrelated);
  assert.equal(unrelated.prevented, false);
  assert.equal(fixture.opened.length, 1);
});

test('keyboard reference menus navigate only the active level and skip disabled actions', () => {
  const f = createMenuKeyboardFixture();
  f.first.focus();
  f.key('ArrowDown');
  assert.equal(f.active(), f.trigger);
  f.key('End');
  assert.equal(f.active(), f.last);
  assert.equal(f.last.scrolled, true);
  f.key('ArrowDown');
  assert.equal(f.active(), f.first);
  f.key('ArrowUp');
  assert.equal(f.active(), f.last);
  f.key('Home');
  assert.equal(f.active(), f.first);
  assert.equal(f.key('a').prevented, false);
});

test('keyboard menus can focus a disabled action with an explanation', () => {
  const f = createMenuKeyboardFixture();
  const explained = f.element('button', 'context-menu-item');
  explained.setAttribute('aria-disabled', 'true');
  explained.textContent = 'Apply Patch… Clear workspace changes.';
  f.menu.children.splice(1, 0, explained);
  explained.parentElement = f.menu;
  f.first.focus();
  f.key('ArrowDown');
  assert.equal(f.active(), explained);
  assert.match(f.active().textContent, /workspace changes/i);
});

test('keyboard reference menus close submenus before the parent and restore reference focus', () => {
  const f = createMenuKeyboardFixture();
  f.controller.setInvoker(f.reference);
  f.trigger.focus();
  f.key('ArrowRight');
  assert.equal(f.active(), f.copy);
  assert.equal(f.group.classList.contains('open'), true);
  f.key('End');
  assert.equal(f.active(), f.copyName);
  f.key('ArrowLeft');
  assert.equal(f.active(), f.trigger);
  assert.equal(f.group.classList.contains('open'), false);
  f.key('Enter');
  assert.equal(f.active(), f.copy);
  f.key('Escape');
  assert.equal(f.active(), f.trigger);
  assert.equal(f.closes(), 0);
  f.key('Escape');
  assert.equal(f.active(), f.reference);
  assert.equal(f.closes(), 1);
});

test('keyboard reference menus preserve logical submenu focus across rebuilding', () => {
  const f = createMenuKeyboardFixture();
  f.controller.setInvoker(f.reference, true);
  f.controller.beforeRender();
  f.copyName.focus();
  const snapshot = f.controller.beforeRender();
  const replacement = f.element('button', 'context-menu-item');
  replacement.dataset.menuKey = f.copyName.dataset.menuKey;
  f.submenu.children.splice(1, 1, replacement);
  replacement.parentElement = f.submenu;
  f.controller.afterRender(snapshot);
  assert.equal(f.active(), replacement);
  assert.equal(f.group.classList.contains('open'), true);
  replacement.disabled = true;
  f.controller.afterRender(snapshot);
  assert.equal(f.active(), f.first);
});

test('pointer opening and menu dismissal never steal focus from other controls or action dialogs', () => {
  const f = createMenuKeyboardFixture();
  f.last.focus();
  f.controller.setInvoker(f.reference);
  assert.equal(f.controller.beforeRender(), null, 'a new pointer invocation is not an async rebuild');
  f.reference.focus();
  f.controller.afterRender(null);
  assert.equal(f.active(), f.reference);
  f.first.focus();
  f.controller.beforeAction({ detail: 1 });
  assert.equal(f.active(), f.first, 'pointer activation does not restore focus');
  f.controller.beforeAction({ detail: 0 });
  assert.equal(f.active(), f.reference, 'keyboard activation restores before the action opens UI');
  const dialog = f.element('input');
  dialog.focus();
  f.controller.closed();
  assert.equal(f.active(), dialog);
  f.controller.afterRender(null);
  assert.equal(f.active(), dialog);
});

test('keyboard reference menus allow native Tab exit and handle replaced or removed references', () => {
  const f = createMenuKeyboardFixture();
  f.controller.setInvoker(f.reference);
  f.first.focus();
  const tab = f.key('Tab');
  assert.equal(tab.prevented, false);
  assert.equal(tab.stopped, true);
  assert.equal(f.active(), f.reference);
  assert.equal(f.closes(), 1);
  f.controller.setInvoker(f.reference);
  f.reference.isConnected = false;
  const replacement = f.element('div');
  replacement.setAttribute('data-ref-id', 'branch:feature/demo');
  f.references.children.splice(0, 1, replacement);
  replacement.parentElement = f.references;
  f.first.focus();
  f.key('Escape');
  assert.equal(f.active(), replacement);
  f.controller.setInvoker(replacement);
  replacement.isConnected = false;
  f.references.children.splice(0);
  f.first.focus();
  assert.doesNotThrow(() => f.key('Escape'));
});

test('keyboard menu shortcuts ignore conflicting modifiers and navigation tolerates empty menus', () => {
  const f = createMenuKeyboardFixture();
  const shortcut = f.runtime.context.isRevisionGraphContextMenuShortcut;
  assert.equal(shortcut(f.event('ContextMenu')), true);
  assert.equal(shortcut(f.event('F10', null, { shiftKey: true })), true);
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    assert.equal(shortcut(f.event('F10', null, { shiftKey: true, [modifier]: true })), false);
  }
  const index = f.runtime.context.getRevisionGraphMenuNavigationIndex;
  assert.equal(index('ArrowDown', 0, 0), null);
  assert.equal(index('Tab', 0, 3), null);
  f.menu.children.splice(0);
  f.controller.setInvoker(f.reference, true);
  assert.doesNotThrow(() => f.controller.afterRender(null));
});

function createMenuKeyboardFixture() {
  const runtime = createWebviewRuntime();
  const document = (globalThis as any).document;
  function element(tag: string, classes = ''): any {
    const node: any = document.createElement(tag);
    const classNames = new Set(classes.split(' ').filter(Boolean));
    node.classList = { ...createClassList(classNames), add: (name: string) => classNames.add(name), contains: (name: string) => classNames.has(name) };
    const matches = (candidate: any, selector: string) => selector.startsWith('.')
      ? candidate.classList.contains(selector.slice(1)) : candidate.getAttribute('data-ref-id') !== null;
    node.closest = (selector: string) => {
      for (let current = node; current; current = current.parentElement) if (matches(current, selector)) return current;
      return null;
    };
    node.contains = (candidate: any) => {
      for (let current = candidate; current; current = current.parentElement) if (current === node) return true;
      return false;
    };
    node.querySelectorAll = (selector?: string): any[] => node.children.flatMap((child: any) =>
      [child, ...child.querySelectorAll()]).filter((child: any) => !selector || matches(child, selector));
    node.querySelector = (selector: string) => node.querySelectorAll(selector)[0] ?? null;
    node.scrollIntoView = () => { node.scrolled = true; };
    return node;
  }
  const menu = element('div', 'context-menu');
  const references = element('div');
  const reference = element('div');
  reference.setAttribute('data-ref-id', 'branch:feature/demo');
  reference.getBoundingClientRect = () => ({ left: 20, bottom: 45 });
  references.appendChild(reference);
  const first = element('button', 'context-menu-item'); first.dataset.menuKey = 'show-log';
  const disabled = element('button', 'context-menu-item'); disabled.disabled = true;
  const group = element('div', 'context-menu-submenu');
  const trigger = element('button', 'context-menu-item context-submenu-trigger'); trigger.dataset.menuKey = 'Copy';
  const submenu = element('div', 'context-submenu');
  const copy = element('button', 'context-menu-item'); copy.dataset.menuKey = 'Copy Hash';
  const copyName = element('button', 'context-menu-item'); copyName.dataset.menuKey = 'Copy Ref Name';
  const last = element('button', 'context-menu-item'); last.dataset.menuKey = 'delete';
  submenu.append(copy, copyName); group.append(trigger, submenu); menu.append(first, disabled, group, last);
  const target = createContextMenuTarget('branch', 'feature/demo');
  const opened: any[] = [], selections: any[] = [];
  let closeCount = 0;
  const controller: any = runtime.context.createRevisionGraphContextMenuKeyboard({
    menu, references, getReference: (event: any) => event.target, getTarget: () => target,
    select: (id: string, additive: boolean) => selections.push([id, additive]),
    open: (x: number, y: number, target: any) => { opened.push([x, y, target]); controller.afterRender(controller.beforeRender()); },
    close: () => { closeCount++; }, hideTooltip() {},
    openSubmenu: (group: any) => group.classList.add('open'),
    closeSubmenu: (group: any) => group.classList.remove('open')
  });
  function event(key: string, target: any = null, modifiers: Record<string, boolean> = {}): any {
    return { key, target, ...modifiers, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } };
  }
  return { runtime, controller, element, menu, references, reference, first, last, trigger, group, submenu, copy, copyName,
    target, opened, selections, event, active: () => document.activeElement, closes: () => closeCount,
    key: (key: string) => { const e = event(key, document.activeElement); menu.listeners.keydown[0](e); return e; } };
}

test('renders a graph minimap overview with viewport navigation handlers', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /class="graph-minimap"/);
  assert.match(html, /viewBox="0 0 180 240"/);
  assert.match(html, /class="minimap-controls"/);
  assert.match(html, /const REVISION_GRAPH_WEBVIEW_MINIMAP_ZOOM_LEVELS = \[\s*0\.75, 1, 1\.35, 1\.75, 2\.25, 3, 4, 5, 6\.5, 8, 10, 12\.5, 15, 18, 22, 26, 30\s*\];/s);
  assert.match(html, /const minimapZoomLevels = REVISION_GRAPH_WEBVIEW_MINIMAP_ZOOM_LEVELS;/);
  assert.match(html, /let minimapEnabled = initialWebviewState\.showMinimap === true;/);
  assert.match(html, /function syncMinimapPreference\(\)/);
  assert.match(html, /function syncRevisionGraphWebviewMinimapPreferenceUi\(/);
  assert.match(html, /function setMinimapEnabled\(enabled\)/);
  assert.match(html, /showMinimapToggle\.addEventListener\('change'/);
  assert.match(html, /minimapToggle\.checked = enabled;/);
  assert.match(html, /persistRevisionGraphMinimapPreference\(vscode, minimapEnabled\);/);
  assert.match(html, /!minimapEnabled/);
  assert.match(html, /persistRevisionGraphNodeOffsets\(vscode, sceneLayoutKey, normalizedOffsets\);/);
  assert.match(html, /function zoomInMinimap\(\)/);
  assert.match(html, /function zoomOutMinimap\(\)/);
  assert.match(html, /function resetMinimapZoom\(\) \{\s*setMinimapZoom\(1\);\s*\}/s);
  assert.match(
    html,
    /minimapZoomResetButton\.addEventListener\('click', \(event\) => \{\s*event\.stopPropagation\(\);\s*resetMinimapZoom\(\);\s*\}\);/s
  );
  assert.match(html, /graphMinimap\.addEventListener\('mousedown'/);
  assert.match(html, /function syncMinimap\(mode = 'full'\)/);
  assert.match(html, /pendingMinimapSyncFrame = requestAnimationFrame/);
  assert.match(html, /function renderMinimap\(mode = 'full'\)/);
  assert.match(html, /const shouldRenderContent = mode === 'full' \|\| minimapNodeLayer\.innerHTML\.length === 0;/);
  assert.match(html, /viewport\.addEventListener\('scroll', \(\) => \{\s*scheduleVirtualSceneRender\('scroll'\);\s*syncMinimap\('viewport'\);\s*\}\);/);
  assert.match(html, /function renderRevisionGraphWebviewMinimapContent\(/);
  assert.match(html, /renderRevisionGraphWebviewMinimapContent\(\s*graphEdges,/s);
  assert.match(html, /function syncMinimapViewport\(transform\)/);
  assert.match(html, /function syncRevisionGraphWebviewMinimapViewportUi\(/);
  assert.match(html, /function ensureRevisionGraphWebviewMinimapViewportVisibleUi\(/);
  assert.match(html, /function centerViewportFromMinimapEvent\(event\)/);
  assert.match(html, /function getMinimapTransform\(\)/);
  assert.match(html, /const height = 240;/);
  assert.match(html, /const baseScale = Math\.min\(/);
  assert.match(html, /const scale = baseScale \* minimapZoom;/);
  assert.match(html, /graphMinimap\.scrollTop/);
  assert.match(html, /getNodeWidth\(hash\) \* transform\.scale/);
  assert.doesNotMatch(html, /transform\.scaleX/);
  assert.doesNotMatch(html, /const baseScale = Math\.max\(/);
  assert.match(html, /class="minimap-edge"/);
  assert.match(html, /const nodeClass = hash === headNodeHash \? 'minimap-node head' : 'minimap-node';/);
});

test('uses a default cursor on the empty graph viewport', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /\.viewport \{[\s\S]*?cursor: default;/);
  assert.match(html, /\.viewport\.dragging \{[\s\S]*?cursor: grabbing;/);
  assert.match(html, /\.node-grip \{[\s\S]*?cursor: grab;/);
});

test('clears graph drag state when mouse release is missed', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /function endPointerDrivenInteractions\(\) \{\s*endMinimapDrag\(\);\s*endNodeDrag\(true\);\s*endViewportDrag\(\);\s*\}/s);
  assert.match(html, /window\.addEventListener\('mouseup', \(\) => \{\s*endPointerDrivenInteractions\(\);\s*\}\);/s);
  assert.match(html, /window\.addEventListener\('blur', endPointerDrivenInteractions\);/);
  assert.match(html, /window\.addEventListener\('dragstart', endPointerDrivenInteractions\);/);
  assert.match(html, /if \(typeof document\.addEventListener === 'function'\) \{\s*document\.addEventListener\('mouseleave', endPointerDrivenInteractions\);\s*\}/s);
  assert.match(html, /if \(event\.buttons !== undefined && \(event\.buttons & 1\) === 0\) \{\s*endViewportDrag\(\);\s*return;\s*\}/s);
  assert.match(html, /function createRevisionGraphWebviewViewportDragState\(/);
  assert.match(html, /function calculateRevisionGraphWebviewViewportDrag\(/);
  assert.match(html, /function calculateRevisionGraphWebviewNodeDragOffset\(/);
  assert.match(html, /function endViewportDrag\(\) \{[\s\S]*?viewport\.classList\.remove\('dragging'\);[\s\S]*?dragState = null;[\s\S]*?return true;\s*\}/s);
});

test('uses principal path highlight for single selection and compare-only highlight for two selections', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /createRevisionGraphWebviewRelationshipHighlights\(/);
  assert.match(html, /if \(highlights\.isComparison\) \{/);
  assert.match(html, /element\.classList\.toggle\('selected', highlights\.selectedHashes\.has\(hash\)\);/);
  assert.match(html, /element\.classList\.remove\('related', 'ancestor-related', 'descendant-related'\);/);
  assert.match(html, /element\.classList\.remove\('related', 'ancestor-path', 'descendant-path', 'muted'\);/);
  assert.match(html, /const ancestorPath = baseHash && !compareHash \? getPrimaryAncestorPath\(baseHash\) : \[\];/);
  assert.match(html, /function getRevisionGraphWebviewPrimaryAncestorPath\(startHash, context\)/);
  assert.match(html, /function buildRevisionGraphWebviewPrimaryAncestorPath\(startHash, primaryAncestorNextByHash\)/);
  assert.match(html, /const nextHash = primaryAncestorNextByHash\[currentHash\];/);
  assert.match(html, /let queueIndex = 0;\s*while \(queueIndex < queue\.length\) \{\s*const hash = queue\[queueIndex\];\s*queueIndex \+= 1;/s);
  assert.match(html, /element\.classList\.toggle\('selected', highlights\.anchorHash === hash\);/);
  assert.match(html, /element\.classList\.toggle\(\s*'related',\s*highlights\.anchorHash !== null\s*&& highlights\.anchorHash !== hash\s*&& highlights\.relatedHashes\.has\(hash\)\s*\);/s);
  assert.match(html, /element\.classList\.toggle\('muted', highlights\.anchorHash !== null && !isRelated\);/);
});

test('renders single-bend edges and compact structural node styling in the shell runtime', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /stroke-width="1\.8"/);
  assert.match(html, /function describeRevisionGraphWebviewRoutedEdgePath\(edge, sourceLayout, targetLayout, verticalInset\)/);
  assert.match(html, /const bendY = targetY - direction \* approachLength;/);
  assert.match(html, /return routedPath;/);
  assert.match(html, /min-width: 78px;/);
});

test('uses estimated node dimensions before layout reads in the shell runtime', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /return Number\(element\.dataset\.nodeWidth \|\| 0\) \|\| element\.offsetWidth \|\| 128;/);
  assert.match(html, /return Number\(element\.dataset\.nodeHeight \|\| 0\) \|\| element\.offsetHeight \|\| 25;/);
});

test('uses cached viewport dimensions for render-time canvas sizing', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /let viewportClientWidth = 0;/);
  assert.match(html, /let viewportClientHeight = 0;/);
  assert.match(html, /function readViewportLayoutSize\(\)/);
  assert.match(html, /function getVisibleViewportSize\(\)/);
  assert.match(
    html,
    /window\.addEventListener\('resize', \(\) => \{\s*readViewportLayoutSize\(\);\s*syncCanvasSize\(\);/s
  );
  assert.match(
    html,
    /function syncCanvasSize\(\) \{[\s\S]*?const visibleSize = getVisibleViewportSize\(\);[\s\S]*?calculateRevisionGraphWebviewCanvasSize\(\{[\s\S]*?visibleWidth: visibleSize\.width,[\s\S]*?zoom: currentZoom/s
  );
  assert.doesNotMatch(
    html,
    /function syncCanvasSize\(\) \{[\s\S]*?viewport\.clientWidth[\s\S]*?\n    \}/s
  );
});

test('does not keep the legacy client-side auto-arrange routine in the shell runtime', () => {
  const html = renderRevisionGraphShellHtml();

  assert.doesNotMatch(html, /function autoArrangeLayout\(\)/);
  assert.doesNotMatch(html, /function canAutoArrangeGraph\(\)/);
  assert.doesNotMatch(html, /function autoArrangeTortoiseLayout\(\)/);
  assert.doesNotMatch(html, /function buildNodeFamilyAssignments\(neighborMap\)/);
  assert.doesNotMatch(html, /function buildFamilyAnchorMap\(familyAssignments\)/);
});

test('recenters on initial graph state and exposes a center HEAD action', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /id="centerHeadButton"/);
  assert.match(html, /Center on HEAD/);
  assert.match(html, /const shouldPrecenterViewport = shouldRecenter && !hasRestoredNodeOffsets;/);
  assert.match(html, /renderScene\(nextState, \{ precenterViewport: shouldPrecenterViewport \}\)/);
  assert.match(html, /updateScenePlacement\(\{ source: 'layout' \}\);/);
  assert.match(html, /centerGraphInViewport\(\{ source: 'layout', syncMinimap: false \}\);/);
  assert.match(html, /shouldPrecenterViewport \? 'action=precentered'/);
  assert.match(html, /centerHeadButton\.disabled = toolbarBusy \|\| !hasHeadInGraph;/);
});

test('disables Center on HEAD when filtering removes HEAD and restores it with HEAD', () => {
  const runtime = createWebviewRuntime();
  const state = createReadyGraphState();
  const button = runtime.elements.get('centerHeadButton');
  assert.ok(button);
  runtime.context.handleHostMessage({ type: 'update-state', state });
  assert.equal(button.disabled, false);
  assert.equal(button.title, 'Center on HEAD');

  const filteredState = createReadyGraphState({
    scene: {
      ...state.scene,
      nodes: state.scene.nodes.filter((node) => node.hash !== 'head1'),
      edges: state.scene.edges.filter((edge) => edge.from !== 'head1' && edge.to !== 'head1')
    },
    nodeLayouts: state.nodeLayouts.filter((node) => node.hash !== 'head1'),
    sceneLayoutKey: 'filtered-without-head'
  });
  // Retain HEAD metadata: availability must depend on projected nodes.
  runtime.context.handleHostMessage({ type: 'update-state', state: filteredState });
  assert.equal(button.disabled, true);
  assert.equal(button.title, 'HEAD is not available in the current graph');
  runtime.context.handleHostMessage({ type: 'update-state', state: { ...filteredState, references: [] } });
  assert.equal(button.disabled, true);

  runtime.context.handleHostMessage({ type: 'update-state', state });
  assert.equal(button.disabled, false);
  assert.equal(button.title, 'Center on HEAD');
  runtime.context.handleHostMessage({ type: 'update-state', state: { ...state, loading: true } });
  assert.equal(button.disabled, true);
  runtime.context.handleHostMessage({ type: 'update-state', state });
  assert.equal(button.disabled, false);
});

test('keeps Center on HEAD available when HEAD has no mounted DOM element', () => {
  const runtime = createWebviewRuntime();
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState() });
  // The mock DOM does not materialize nodes from innerHTML.
  assert.equal(runtime.elements.has('node-head1'), false);
  assert.equal(runtime.elements.get('centerHeadButton')?.disabled, false);
});

test('omits incremental revision graph patch handlers', () => {
  const html = renderRevisionGraphShellHtml();

  assert.doesNotMatch(html, /function applyMetadataPatch\(patch\)/);
  assert.doesNotMatch(html, /function applyReferenceMetadataPatch\(patch\)/);
  assert.doesNotMatch(html, /function applyWorkspaceStatePatch\(patch\)/);
  assert.doesNotMatch(html, /renderVirtualScene\(\{ force: true, reason: 'metadata-patch' \}\);/);
  assert.match(html, /function renderVirtualScene\(options = \{\}\)/);
  assert.match(html, /function rebuildVirtualSceneIndexes\(\)/);
  assert.doesNotMatch(html, /VIRTUAL_RENDER_BUCKET_SIZE_PX/);
  assert.match(html, /selectRevisionGraphWebviewVirtualScene\(\{\s*nodeCandidates: collectVirtualNodeCandidates\(viewportBounds\)/s);
  assert.match(html, /edgeCandidates: collectVirtualEdgeCandidates\(viewportBounds\)/);
  assert.doesNotMatch(html, /visibleLayouts = graphNodes\.filter/);
  assert.doesNotMatch(html, /visibleEdges = graphEdges\.filter/);
  assert.match(html, /data-node-render-key="/);
  assert.match(html, /nodeLayer\.addEventListener\('click',/);
  assert.match(html, /nodeLayer\.addEventListener\('contextmenu',/);
  assert.match(html, /nodeLayer\.addEventListener\('mousedown',/);
  assert.match(html, /if \(sceneEventHandlersBound \|\| !nodeLayer\) \{/);
  assert.doesNotMatch(html, /for \(const element of document\.querySelectorAll\('\\[data-ref-id\\]'\)\) \{\s*element\.addEventListener\('click'/);
  assert.doesNotMatch(html, /function applyReferenceMetadataPatch\(patch\)[\s\S]*?renderScene[\s\S]*?function applyWorkspaceStatePatch/);
  assert.doesNotMatch(html, /function applyReferenceMetadataPatch\(patch\)[\s\S]*?edgeLayer\.innerHTML[\s\S]*?function applyWorkspaceStatePatch/);
});

test('updates repository status without rebuilding revision graph structure', () => {
  const html = renderRevisionGraphShellHtml();
  const statusUpdateStart = html.indexOf('function applyRepositoryStatusUpdate');
  const statusUpdateEnd = html.indexOf('function setZoom', statusUpdateStart);
  assert.ok(statusUpdateStart >= 0 && statusUpdateEnd > statusUpdateStart);
  const statusUpdateSource = html.slice(statusUpdateStart, statusUpdateEnd);
  assert.doesNotMatch(
    statusUpdateSource,
    /renderScene|rebuildVirtualSceneIndexes|syncSelection|syncSearch|requestAnimationFrame|innerHTML/
  );

  const runtime = createWebviewRuntime();
  const state = createReadyGraphState();
  runtime.context.handleHostMessage({ type: 'update-state', state });
  const nodeLayer = runtime.elements.get('nodeLayer');
  const edgeLayer = runtime.elements.get('edgeLayer');
  const minimapNodeLayer = runtime.elements.get('minimapNodeLayer');
  const pullButton = runtime.elements.get('pullButton');
  assert.ok(nodeLayer && edgeLayer && minimapNodeLayer && pullButton);
  const structuralMarkup = {
    nodes: nodeLayer.innerHTML,
    edges: edgeLayer.innerHTML,
    minimap: minimapNodeLayer.innerHTML
  };
  assert.equal(pullButton.disabled, false);

  runtime.context.handleHostMessage({
    type: 'update-repository-status',
    status: {
      repositoryPath: '/workspace/repo',
      sceneLayoutKey: state.sceneLayoutKey,
      currentHeadName: 'main',
      currentHeadUpstreamName: undefined,
      publishedLocalBranchNames: [],
      isWorkspaceDirty: true,
      hasMergeConflicts: false,
      hasConflictedMerge: false
    }
  });

  assert.deepEqual({
    nodes: nodeLayer.innerHTML,
    edges: edgeLayer.innerHTML,
    minimap: minimapNodeLayer.innerHTML
  }, structuralMarkup);
  assert.equal(pullButton.disabled, true);

  runtime.context.handleHostMessage({
    type: 'update-repository-status',
    status: {
      repositoryPath: '/workspace/other',
      sceneLayoutKey: state.sceneLayoutKey,
      currentHeadName: 'main',
      currentHeadUpstreamName: 'origin/main',
      publishedLocalBranchNames: ['main'],
      isWorkspaceDirty: false,
      hasMergeConflicts: false,
      hasConflictedMerge: false
    }
  });
  assert.equal(pullButton.disabled, true);

  runtime.context.handleHostMessage({
    type: 'update-repository-status',
    status: {
      repositoryPath: '/workspace/repo',
      sceneLayoutKey: `${state.sceneLayoutKey}:stale`,
      currentHeadName: 'main',
      currentHeadUpstreamName: 'origin/main',
      publishedLocalBranchNames: ['main'],
      isWorkspaceDirty: false,
      hasMergeConflicts: false,
      hasConflictedMerge: false
    }
  });
  assert.equal(pullButton.disabled, true);
});

test('keeps graph topology cache rebuilding out of virtual viewport frames', () => {
  const html = renderRevisionGraphShellHtml();
  const virtualRenderStart = html.indexOf('function renderVirtualScene');
  const virtualRenderEnd = html.indexOf('function getVirtualViewportBounds', virtualRenderStart);
  assert.ok(virtualRenderStart >= 0 && virtualRenderEnd > virtualRenderStart);
  const virtualRenderSource = html.slice(virtualRenderStart, virtualRenderEnd);

  assert.match(
    html,
    /'webview\.render-scene\.topology-caches'[\s\S]*?createRevisionGraphWebviewTopologyCaches\(/
  );
  assert.match(
    virtualRenderSource,
    /refreshRenderedElementCaches:\s*refreshRenderedGraphElementCaches/
  );
  assert.doesNotMatch(virtualRenderSource, /createRevisionGraphWebviewTopologyCaches\(/);
  assert.doesNotMatch(virtualRenderSource, /buildRevisionGraphWebviewDirectionalMap/);
  assert.doesNotMatch(virtualRenderSource, /buildRevisionGraphWebviewDistanceMap/);
});

test('keeps full minimap and duplicate search refreshes out of virtual viewport commits', () => {
  const html = renderRevisionGraphShellHtml();
  const virtualRenderStart = html.indexOf('function renderVirtualScene');
  const virtualRenderEnd = html.indexOf('function getVirtualViewportBounds', virtualRenderStart);
  assert.ok(virtualRenderStart >= 0 && virtualRenderEnd > virtualRenderStart);
  const virtualRenderSource = html.slice(virtualRenderStart, virtualRenderEnd);

  assert.match(
    virtualRenderSource,
    /syncRenderedHighlights:\s*\(\) => syncSelection\(\{ syncMinimap: false \}\)/
  );
  assert.doesNotMatch(virtualRenderSource, /syncMinimap\(/);
  assert.doesNotMatch(virtualRenderSource, /syncSearchHighlights[,:]/);
});

test('renders client-side graph search controls and runtime handlers', () => {
  const html = renderRevisionGraphShellHtml();

  assert.match(html, /bindRevisionGraphSearchPanelEvents\(\{/);
  assert.match(html, /showRemoteBranchesToggle\.addEventListener\('change'/);
  assert.match(html, /showStashesToggle\.addEventListener\('change'/);
  assert.doesNotMatch(html, /showMergeCommitsToggle/);
  assert.doesNotMatch(html, /fetchButton\.addEventListener\('click'/);
  assert.match(html, /function handleRevisionGraphSearchKeyboardEvent\(/);
  assert.match(html, /rangeFilterClearButton\.addEventListener\('click'/);
  assert.match(html, /createRevisionGraphProjectionOptionsMessage\(\{ revisionRange: null \}\)/);
  assert.match(html, /'Exiting Focus Range\.\.\.'/);
  assert.match(html, /descendantFilterClearButton\.addEventListener\('click'/);
  assert.match(html, /createRevisionGraphProjectionOptionsMessage\(\{ descendantFocus: null \}\)/);
  assert.match(html, /'Exiting Focus Descendants\.\.\.'/);
  assert.match(html, /const options = \{\s*refScope: nextRefScope,\s*revisionRange: null,\s*descendantFocus: null\s*\};/s);
  assert.match(html, /function setSearchQuery\(nextQuery\)/);
  assert.match(html, /function syncSearchResults\(options = \{\}\)/);
  assert.match(html, /function syncSearchHighlights\(\)/);
  assert.match(html, /function focusNextSearchResult\(\)/);
  assert.match(html, /function focusPreviousSearchResult\(\)/);
  assert.match(html, /function focusSearchInput\(selectText = false\)/);
  assert.match(html, /createRevisionGraphSearchPanelController\(/);
  assert.match(html, /event\.key\.toLowerCase\(\) === 'f'/);
  assert.match(html, /currentState\.scene\.nodes/);
  assert.match(html, /centerNodeInViewport\(activeHash\)/);
});

test('opens the floating graph search from its button and keyboard while preserving active queries', () => {
  const runtime = createWebviewRuntime();
  const button = runtime.elements.get('searchButton');
  const panel = runtime.elements.get('searchPanel');
  const input = runtime.elements.get('searchInput');
  const closeButton = runtime.elements.get('searchCloseButton');
  assert.ok(button && panel && input && closeButton);

  button.listeners.click[0]();
  assert.equal(panel.hidden, false);
  assert.equal(button.getAttribute('aria-expanded'), 'true');

  input.value = 'release';
  input.listeners.input[0]();
  closeButton.listeners.click[0]();
  assert.equal(panel.hidden, true);
  assert.equal(input.value, 'release');

  let prevented = false;
  runtime.windowListeners.keydown[0]({
    key: 'f',
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    preventDefault: () => { prevented = true; }
  });
  assert.equal(prevented, true);
  assert.equal(panel.hidden, false);
  assert.equal(input.value, 'release');

  runtime.windowListeners.keydown[0]({
    key: 'Escape',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    preventDefault: () => {}
  });
  assert.equal(input.value, '');
  assert.equal(panel.hidden, false);

  runtime.windowListeners.keydown[0]({
    key: 'Escape',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    preventDefault: () => {}
  });
  assert.equal(panel.hidden, true);
});

test('presents the active Focus Range as a descriptive toolbar state', () => {
  const runtime = createWebviewRuntime();
  const rangeFilter = runtime.elements.get('rangeFilter');
  const rangeFilterLabel = runtime.elements.get('rangeFilterLabel');
  assert.ok(rangeFilter);
  assert.ok(rangeFilterLabel);

  runtime.context.syncRangeFilter({
    baseLabel: 'main',
    compareLabel: 'feature/focus-range'
  });

  assert.equal(rangeFilter.hidden, false);
  assert.equal(rangeFilterLabel.textContent, 'main → feature/focus-range');
  assert.equal(rangeFilterLabel.title, 'Focused range: main → feature/focus-range');
  assert.equal(
    rangeFilter.getAttribute('aria-label'),
    'Focus Range active from main to feature/focus-range'
  );

  runtime.context.syncRangeFilter(null);

  assert.equal(rangeFilter.hidden, true);
  assert.equal(rangeFilterLabel.textContent, '');
  assert.equal(rangeFilterLabel.title, '');
  assert.equal(rangeFilter.getAttribute('aria-label'), 'Focus Range inactive');
});

test('adapts the Focus Range context action to the active interval', () => {
  const runtime = createWebviewRuntime();
  const base = { revision: 'main' };
  const compare = { revision: 'feature/focus-range' };

  assert.equal(runtime.context.getFocusRangeActionLabel(base, compare, undefined), 'Focus Range');
  assert.equal(
    runtime.context.getFocusRangeActionLabel(base, compare, {
      baseRevision: 'release/1.5',
      compareRevision: 'feature/other'
    }),
    'Update Focus Range'
  );
  assert.equal(
    runtime.context.getFocusRangeActionLabel(base, compare, {
      baseRevision: 'main',
      compareRevision: 'feature/focus-range'
    }),
    null
  );
  assert.equal(
    runtime.context.getFocusRangeActionLabel(base, compare, {
      baseRevision: 'feature/focus-range',
      compareRevision: 'main'
    }),
    'Update Focus Range'
  );
});

test('comparison actions send the selected commit hashes for namesake references', () => {
  const runtime = createWebviewRuntime();
  const branch = { hash: 'a'.repeat(40), revision: 'release', label: 'release', kind: 'branch' };
  const tag = { hash: 'b'.repeat(40), revision: 'release', label: 'release', kind: 'tag' };
  const compared = runtime.context.createRevisionGraphCompareSelectedMessage(branch, tag);
  const unified = runtime.context.createRevisionGraphUnifiedDiffMessage(branch, tag);
  const worktree = runtime.context.createRevisionGraphCompareWithWorktreeMessage(branch);
  assert.equal(compared.baseRevision, branch.hash);
  assert.equal(compared.compareRevision, tag.hash);
  assert.equal(unified.baseRevision, branch.hash);
  assert.equal(unified.compareRevision, tag.hash);
  assert.equal(worktree.revision, branch.hash);
});

test('presents active Focus Descendants as a descriptive toolbar state', () => {
  const runtime = createWebviewRuntime();
  const descendantFilter = runtime.elements.get('descendantFilter');
  const descendantFilterLabel = runtime.elements.get('descendantFilterLabel');
  assert.ok(descendantFilter);
  assert.ok(descendantFilterLabel);

  runtime.context.syncDescendantFilter({
    anchorLabel: 'feature/focus-descendants'
  });

  assert.equal(descendantFilter.hidden, false);
  assert.equal(descendantFilterLabel.textContent, 'feature/focus-descendants');
  assert.equal(
    descendantFilterLabel.title,
    'Focused descendants from: feature/focus-descendants'
  );
  assert.equal(
    descendantFilter.getAttribute('aria-label'),
    'Focus Descendants active from feature/focus-descendants'
  );

  runtime.context.syncDescendantFilter(null);

  assert.equal(descendantFilter.hidden, true);
  assert.equal(descendantFilterLabel.textContent, '');
  assert.equal(descendantFilterLabel.title, '');
  assert.equal(descendantFilter.getAttribute('aria-label'), 'Focus Descendants inactive');
});

test('adapts the Focus Descendants context action to the active anchor', () => {
  const runtime = createWebviewRuntime();
  const target = { revision: 'feature/focus-descendants', hash: 'focus1234' };

  assert.equal(
    runtime.context.getFocusDescendantsActionLabel(target, undefined),
    'Focus Descendants'
  );
  assert.equal(
    runtime.context.getFocusDescendantsActionLabel(target, {
      anchorRevision: 'release/other'
    }),
    'Update Focus Descendants'
  );
  assert.equal(
    runtime.context.getFocusDescendantsActionLabel(target, {
      anchorRevision: 'focus1234'
    }),
    null
  );
});

test('builds mutually exclusive range and descendant focus messages', () => {
  const runtime = createWebviewRuntime();
  const descendantMessage = runtime.context.createRevisionGraphFocusDescendantsMessage({
    hash: 'focus1234',
    revision: 'feature/focus-descendants',
    label: 'feature/focus-descendants'
  });
  const rangeMessage = runtime.context.createRevisionGraphFocusRangeMessage(
    { revision: 'main', label: 'main' },
    { revision: 'feature/demo', label: 'feature/demo' }
  );

  assert.equal(descendantMessage.type, 'set-projection-options');
  assert.equal(descendantMessage.options.revisionRange, null);
  assert.equal(descendantMessage.options.descendantFocus.anchorRevision, 'focus1234');
  assert.equal(descendantMessage.options.descendantFocus.anchorLabel, 'feature/focus-descendants');
  assert.equal(rangeMessage.options.descendantFocus, null);
  assert.equal(rangeMessage.options.revisionRange.baseRevision, 'main');
  assert.equal(rangeMessage.options.revisionRange.compareRevision, 'feature/demo');
});

test('renders merge abort as a HEAD context menu action only for conflicted merge state', () => {
  const html = renderRevisionGraphShellHtml();
  const runtime = createWebviewRuntime();
  const head = createContextMenuTarget('head', 'main');
  const branch = createContextMenuTarget('branch', 'feature/demo');
  const conflictedHeadPlan = createContextMenuPlan(runtime, head, {
    hasConflictedMerge: true
  });
  const cleanHeadPlan = createContextMenuPlan(runtime, head);
  const conflictedBranchPlan = createContextMenuPlan(runtime, branch, {
    hasConflictedMerge: true
  });

  assert.doesNotMatch(html, /abortMergeButton/);
  assert.deepEqual(
    conflictedHeadPlan.items.find((item: any) => item.action === 'abort-merge'),
    {
      section: 'Destructive',
      label: 'Abort Merge',
      action: 'abort-merge',
      destructive: true
    }
  );
  assert.equal(cleanHeadPlan.items.some((item: any) => item.action === 'abort-merge'), false);
  assert.equal(conflictedBranchPlan.items.some((item: any) => item.action === 'abort-merge'), false);
  assert.match(html, /function postAbortMerge\(\) \{\s*vscode\.postMessage\(createRevisionGraphAbortMergeMessage\(\)\);/s);
  assert.doesNotMatch(html, /\.view-controls \.toolbar-button\.destructive/);
  assert.doesNotMatch(html, /open-source-control/);
});

test('does not render a current branch descendants view option', () => {
  const html = renderRevisionGraphShellHtml();

  assert.doesNotMatch(html, /showCurrentBranchDescendantsOption/);
  assert.doesNotMatch(html, /current branch descendants/);
});

test('renders Flow Governance badges without hiding branch refs in the webview', () => {
  const runtime = createWebviewRuntime();

  runtime.context.handleHostMessage({
    type: 'update-state',
    state: createReadyGraphState({
      flowGovernance: {
        enabled: true,
        configSource: 'repository',
        diagnostics: [],
        branchKinds: ['main', 'release', 'sync', 'feature', 'unknown'],
        references: [
          {
            refName: 'main',
            kind: 'main',
            isEphemeral: false,
            diagnostics: []
          },
          {
            refName: 'sync/generated',
            kind: 'sync',
            isEphemeral: true,
            diagnostics: []
          },
          {
            refName: 'feature/demo',
            kind: 'feature',
            isEphemeral: false,
            diagnostics: []
          }
        ]
      }
    })
  });

  const flowOptions = runtime.elements.get('flowGovernanceOptions');
  const nodeLayer = runtime.elements.get('nodeLayer');
  assert.ok(flowOptions);
  assert.ok(nodeLayer);

  assert.equal(flowOptions.hidden, false);
  assert.match(nodeLayer.innerHTML, /flow-badge flow-kind-main/);
  assert.match(nodeLayer.innerHTML, /feature\/demo/);
  assert.match(nodeLayer.innerHTML, /sync\/generated/);
});

test('keeps Flow Governance controls visible when repository config is invalid', () => {
  const runtime = createWebviewRuntime();

  runtime.context.handleHostMessage({
    type: 'update-state',
    state: createReadyGraphState({
      flowGovernance: {
        enabled: false,
        configSource: 'invalid',
        diagnostics: [
          {
            code: 'invalid-config',
            severity: 'error',
            message: 'Flow Governance config is invalid.'
          }
        ],
        branchKinds: ['main', 'release', 'sync', 'feature', 'unknown'],
        references: []
      }
    })
  });

  const flowOptions = runtime.elements.get('flowGovernanceOptions');
  assert.ok(flowOptions);

  const flowGovernanceEnabledToggle = runtime.elements.get('flowGovernanceEnabledToggle');
  assert.ok(flowGovernanceEnabledToggle);
  assert.equal(flowOptions.hidden, false);
  assert.equal(flowGovernanceEnabledToggle.checked, false);
});

test('keeps Flow Governance toggle visible when disabled from the webview', () => {
  const runtime = createWebviewRuntime();

  runtime.context.handleHostMessage({
    type: 'update-state',
    state: createReadyGraphState({
      flowGovernance: {
        enabled: false,
        configSource: 'repository',
        diagnostics: [],
        branchKinds: ['main', 'release', 'sync', 'feature', 'unknown'],
        references: []
      }
    })
  });

  const flowOptions = runtime.elements.get('flowGovernanceOptions');
  const flowGovernanceEnabledToggle = runtime.elements.get('flowGovernanceEnabledToggle');
  assert.ok(flowOptions);
  assert.ok(flowGovernanceEnabledToggle);

  assert.equal(flowOptions.hidden, false);
  assert.equal(flowGovernanceEnabledToggle.checked, false);
});

test('renders Flow Governance badges immediately after re-enabling without reopening the graph', () => {
  const runtime = createWebviewRuntime();

  const disabledFlowGovernance = {
    enabled: false,
    configSource: 'repository',
    diagnostics: [],
    branchKinds: ['main', 'feature'],
    references: [
      {
        refName: 'main',
        kind: 'main',
        isEphemeral: false,
        diagnostics: []
      },
      {
        refName: 'feature/demo',
        kind: 'feature',
        isEphemeral: false,
        diagnostics: []
      }
    ]
  };

  runtime.context.handleHostMessage({
    type: 'update-state',
    state: createReadyGraphState({
      flowGovernance: disabledFlowGovernance
    })
  });

  let nodeLayer = runtime.elements.get('nodeLayer');
  assert.ok(nodeLayer);
  assert.doesNotMatch(nodeLayer.innerHTML, /flow-badge flow-kind-main/);

  runtime.context.handleHostMessage({
    type: 'update-state',
    state: createReadyGraphState({
      flowGovernance: {
        ...disabledFlowGovernance,
        enabled: true
      }
    })
  });

  nodeLayer = runtime.elements.get('nodeLayer');
  assert.ok(nodeLayer);
  assert.match(nodeLayer.innerHTML, /flow-badge flow-kind-main/);
});

test('Flow configuration diagnostics are safe text and recovery follows the displayed repository', () => {
  const runtime = createWebviewRuntime();
  const status = runtime.elements.get('flowConfigStatus')!;
  const details = runtime.elements.get('flowConfigDetails')!;
  const button = runtime.elements.get('flowConfigOpenButton')!;
  const flow = { enabled: false, configSource: 'invalid', diagnostics: [
    { code: 'invalid-config', message: 'patterns.task: <img src=x onerror=alert(1)>' }
  ], branchKinds: [], references: [] };
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({ repositoryPath: '/repo/a', flowGovernance: flow }) });
  assert.match(status.textContent, /Configuration error/);
  assert.match(details.textContent, /<img/);
  assert.equal(details.innerHTML, '');
  assert.equal(button.hidden, false);
  button.onclick?.();
  assert.deepEqual(runtime.postedMessages.at(-1), { type: 'open-flow-config', repositoryPath: '/repo/a', origin: createReadyGraphState({ repositoryPath: '/repo/a' }).messageOrigin });
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({ repositoryPath: '/repo/b', flowGovernance: { ...flow, configSource: 'repository', diagnostics: [] } }) });
  assert.match(status.textContent, /Disabled/);
  assert.equal(details.textContent, '');
  button.onclick?.();
  assert.equal(runtime.postedMessages.at(-1).repositoryPath, '/repo/b');
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({ flowGovernance: { ...flow, configSource: 'defaults', diagnostics: [] } }) });
  assert.match(status.textContent, /No repository configuration/);
  assert.equal(button.hidden, true);
});

test('Flow dialogs localize controls without rewriting ref names or description values', () => {
  const translations = JSON.parse(readFileSync('l10n/bundle.l10n.pt-br.json', 'utf8')) as Record<string, string>;
  const runtime = createWebviewRuntime({ translations });
  const preview = { update() {}, reset() {} };
  const branch = runtime.context.createRevisionGraphWebviewFlowBranchDialogController({
    preview, closeContextMenu() {}, submit() {}, improveBranchText() { return 1; }, cancelImprovement() {}
  });
  branch.show({ name: 'main', kind: 'head' }, 'feature');
  assert.equal(runtime.createdElements.find((element) => element.id === 'flowBranchDialogTitle')?.textContent, 'Iniciar nova funcionalidade');
  const description = runtime.createdElements.find((element) => element.id === 'flowBranchDescriptionInput')!;
  description.value = 'Validate payments';
  assert.equal(description.value, 'Validate payments');
  branch.close();

  const equalization = runtime.context.createRevisionGraphWebviewFlowEqualizationDialogController({
    preview, closeContextMenu() {}, getOrigins: () => ['origin/Release'], prepare() {}
  });
  equalization.show({ name: 'release/2', kind: 'branch' });
  assert.equal(runtime.createdElements.find((element) => element.id === 'flowEqualizationDialogTitle')?.textContent, 'Preparar equalização');
  const origin = runtime.createdElements.find((element) => element.id === 'flowEqualizationOriginInput')!;
  assert.equal(origin.children[0].textContent, 'origin/Release');
  assert.ok(runtime.createdElements.some((element) => element.textContent === 'Descrição *'));
});

for (const kind of ['branch', 'equalization'] as const) {
  test(`Flow ${kind} form retains fields on failure, blocks duplicates, and closes only on success`, async () => {
    const runtime = createWebviewRuntime();
    const completions: Array<(result: { status: string; message: string }) => void> = [];
    const submit = () => new Promise((resolve) => completions.push(resolve));
    const previewRequests: unknown[] = [];
    const preview = { update(action: unknown) { previewRequests.push(action); }, reset() {} };
    const controller = kind === 'branch'
      ? runtime.context.createRevisionGraphWebviewFlowBranchDialogController({
        preview, closeContextMenu() {}, submit, improveBranchText() { return 1; }, cancelImprovement() {}
      })
      : runtime.context.createRevisionGraphWebviewFlowEqualizationDialogController({
        preview, closeContextMenu() {}, getOrigins: () => ['main'], prepare: submit
      });
    const opener = runtime.elements.get('viewOptionsButton')!;
    opener.focus();
    controller.show({ name: 'release/2', kind: 'branch' }, 'feature');
    const prefix = kind === 'branch' ? 'flowBranch' : 'flowEqualization';
    const backdrop = runtime.createdElements.find((element) => element.id === prefix + 'Dialog')!;
    const form = backdrop.children[0];
    const description = runtime.createdElements.find((element) => element.id === prefix + 'DescriptionInput')!;
    const name = runtime.createdElements.find((element) => element.id === (kind === 'branch' ? 'flowBranchNameInput' : 'flowEqualizationOriginInput'))!;
    name.value = kind === 'branch' ? 'payment' : 'main';
    description.value = 'Preserve this description';
    name.listeners[kind === 'branch' ? 'input' : 'change'][0]({});
    assert.deepEqual(previewRequests.at(-1), kind === 'branch'
      ? { type: 'start-flow-branch', branchKind: 'feature', sourceRefName: 'release/2', name: 'payment' }
      : { type: 'prepare-flow-equalization', targetRefName: 'release/2', originRefName: 'main' });
    const submitEvent = () => form.listeners.submit[0]({ preventDefault() {} });
    submitEvent(); submitEvent();
    assert.equal(completions.length, 1);
    assert.equal(backdrop.hidden, false);
    assert.equal(description.disabled, true);
    assert.equal((globalThis as any).document.activeElement, form);
    let trapped = false;
    form.listeners.keydown[0]({ key: 'Tab', preventDefault() { trapped = true; }, stopPropagation() {} });
    assert.equal(trapped, true);
    assert.equal((globalThis as any).document.activeElement, form);
    controller.close();
    assert.equal(backdrop.hidden, false, 'Escape/close cannot discard an in-flight form');
    completions[0]({ status: 'retry', message: 'Branch already exists' });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(description.value, 'Preserve this description');
    assert.equal(description.disabled, false);
    assert.equal(backdrop.hidden, false);
    assert.ok(runtime.createdElements.some((element) => element.textContent === 'Branch already exists'));
    submitEvent();
    completions[1]({ status: 'success', message: '' });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(backdrop.hidden, true);
    assert.equal((globalThis as any).document.activeElement, opener);
  });
}

for (const kind of ['branch', 'equalization'] as const) {
  test(`Flow ${kind} traps keyboard focus, skips hidden controls, restores focus and resets safely`, () => {
    const runtime = createWebviewRuntime();
    const preview = { update() {}, reset() {} };
    const controller = kind === 'branch'
      ? runtime.context.createRevisionGraphWebviewFlowBranchDialogController({
        preview, closeContextMenu() {}, submit: async () => ({ status: 'success' }), improveBranchText() {}, cancelImprovement() {}
      })
      : runtime.context.createRevisionGraphWebviewFlowEqualizationDialogController({
        preview, closeContextMenu() {}, getOrigins: () => ['main'], prepare: async () => ({ status: 'success' })
      });
    const opener = runtime.elements.get('reloadButton')!;
    const active = () => (globalThis as any).document.activeElement;
    opener.focus();
    controller.show({ name: 'release/2', kind: 'branch' }, 'task');
    const backdrop = runtime.createdElements.find((element) => element.id === (kind === 'branch' ? 'flowBranchDialog' : 'flowEqualizationDialog'))!;
    const form = backdrop.children[0];
    const first = runtime.createdElements.find((element) => element.id === (kind === 'branch' ? 'flowBranchTaskDevInput' : 'flowEqualizationOriginInput'))!;
    const last = form.children.at(-1)!.children.at(-1)!;
    assert.equal(active(), first);
    function key(key: string, shiftKey = false): boolean {
      let prevented = false;
      let stopped = false;
      form.listeners.keydown[0]({ key, shiftKey, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
      assert.equal(stopped, true, 'dialog keystrokes must not trigger graph shortcuts');
      return prevented;
    }
    const closeButton = runtime.createdElements.find((element) => element.className === 'flow-dialog-close')!;
    closeButton.focus();
    assert.equal(key('Tab', true), true);
    assert.equal(active(), last);
    key('Tab');
    assert.equal(active(), closeButton);
    assert.equal(key('Tab'), false, 'ordinary forward traversal remains native');
    last.disabled = true;
    key('Tab', true);
    assert.equal(active(), form.children.at(-1)!.children[0], 'disabled submit is excluded');
    assert.equal(key('Enter'), false, 'normal form submission is preserved');
    key('Escape');
    assert.equal(backdrop.hidden, true);
    assert.equal(active(), opener);
    controller.show({ name: 'release/2', kind: 'branch' }, 'feature');
    opener.isConnected = false;
    controller.close();
    assert.equal(active(), runtime.elements.get('viewOptionsButton'), 'removed opener falls back to View');
    opener.isConnected = true;
    opener.focus();
    controller.show({ name: 'release/2', kind: 'branch' }, 'package');
    const outside = runtime.elements.get('scopeSelect')!;
    outside.focus();
    controller.reset();
    assert.equal(active(), outside, 'repository reset must not steal focus');
    assert.equal(backdrop.hidden, true);
  });
}

test('partial Flow form completion retains data but blocks a second creation; reset ignores late results', async () => {
  const runtime = createWebviewRuntime();
  const error = runtime.elements.get('flowConfigDetails')!;
  const button = runtime.elements.get('flowConfigOpenButton')!;
  const input = { disabled: false, value: 'Keep me' };
  const backdrop = { querySelectorAll: () => [button, input], setAttribute() {}, removeAttribute() {} };
  let closed = false;
  const ui = runtime.context.createRevisionGraphFlowSubmissionUi(() => ({ backdrop, submitButton: button, error }), () => { closed = true; });
  await ui.run(async () => ({ status: 'partial', message: 'Branch created; resolve merge conflicts.' }));
  assert.equal(button.disabled, true);
  assert.equal(input.value, 'Keep me');
  assert.equal(closed, false);
  await ui.run(async () => { assert.fail('partial completion must not be retried'); });
  ui.reset();
  let finish!: (result: unknown) => void;
  const pending = ui.run(() => new Promise((resolve) => { finish = resolve; }));
  ui.reset();
  finish({ status: 'success', message: '' });
  await pending;
  assert.equal(closed, false, 'late result must not close a newer form');
});

test('Flow previews debounce edits, ignore old replies and render host text safely', () => {
  const runtime = createWebviewRuntime();
  const timers = new Map<number, () => void>();
  let timerId = 0;
  const windowMock = (globalThis as unknown as { window: { setTimeout: (callback: () => void) => number; clearTimeout: (id?: number) => void } }).window;
  windowMock.setTimeout = (callback) => { timers.set(++timerId, callback); return timerId; };
  windowMock.clearTimeout = (id) => { if (id !== undefined) timers.delete(id); };
  const flush = () => { const callbacks = [...timers.values()]; timers.clear(); callbacks.forEach((callback) => callback()); };
  let repositoryPath = '/repo/a';
  const messages: any[] = [];
  const preview = runtime.context.createRevisionGraphFlowPreviewController(() => repositoryPath, (message: unknown) => messages.push(message));
  const element = runtime.elements.get('flowConfigDetails')!;
  const action = { type: 'start-flow-branch', branchKind: 'release', sourceRefName: 'main', name: '2.0' };
  preview.update(action, element); flush();
  preview.update({ ...action, name: '2.1' }, element);
  preview.receive({ ...messages[0], type: 'flow-form-preview', status: 'ready', text: 'Old name' });
  assert.equal(element.textContent, 'Loading operation preview…');
  flush();
  preview.receive({ type: 'flow-form-preview', requestId: messages[1].requestId, repositoryPath, status: 'ready', text: '<img src=x> release/2.1' });
  assert.equal(element.textContent, '<img src=x> release/2.1');
  assert.equal(element.innerHTML, '');
  preview.update({ ...action, name: '2.1' }, element);
  assert.equal(timers.size, 0, 'description-only changes should not request the same preview again');
  preview.update({ ...action, name: '2.2' }, element);
  assert.equal(element.textContent, '<img src=x> release/2.1', 'keep the last preview visible while editing');
  assert.equal(element.getAttribute('aria-busy'), 'true');
  preview.update({ ...action, name: '2.3' }, element);
  assert.equal(timers.size, 1, 'rapid edits share a single pending update');
  assert.equal(element.textContent, '<img src=x> release/2.1');
  preview.receive({ ...messages[1], status: 'ready', text: 'Stale preview' });
  assert.equal(element.textContent, '<img src=x> release/2.1');
  preview.reset();
  preview.receive({ requestId: messages[1].requestId, repositoryPath, status: 'ready', text: 'Late reply' });
  assert.equal(element.textContent, '<img src=x> release/2.1');
  assert.equal(element.getAttribute('aria-busy'), null);
  preview.update(action, element);
  assert.equal(element.textContent, 'Loading operation preview…', 'reopening must not reuse an old form preview');
  repositoryPath = '/repo/b'; flush();
  assert.equal(messages.length, 2, 'stale scheduled request must not cross repositories');
});

test('form result guards reject malformed status and correlation fields', () => {
  const runtime = createWebviewRuntime();
  const result = { type: 'flow-form-result', requestId: 1, repositoryPath: '/repo', status: 'retry', message: 'Keep draft' };
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage(result), true);
  const summary = { branchName: 'release/2', context: 'From: main', effects: 'Create locally', validation: 'Enter name', validationState: 'neutral', details: 'Known refs only' };
  const preview = { ...result, type: 'flow-form-preview', status: 'ready', text: 'Preview', summary };
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage(preview), true);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({ ...preview, summary: { ...summary, branchName: null } }), false);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({ ...preview, summary: { ...summary, validationState: 'guaranteed' } }), false);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({ ...result, type: 'flow-form-preview', status: 'ready', text: 'Expected branch: release/2' }), true);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({ ...result, type: 'flow-form-preview', status: 'ready', text: null }), false);
  for (const invalid of [{ ...result, requestId: 0 }, { ...result, requestId: 1.5 }, { ...result, status: 'done' }, { ...result, message: null }]) {
    assert.equal(runtime.context.isRevisionGraphWebviewHostMessage(invalid), false);
  }
});

test('Flow form result bridge correlates requests and rejects stale repository results', async () => {
  const runtime = createWebviewRuntime();
  let repositoryPath = '/repo/a';
  const messages: any[] = [];
  const bridge = runtime.context.createRevisionGraphFlowFormBridge(() => repositoryPath, (message: unknown) => messages.push(message));
  const pending = bridge.submit({ type: 'prepare-flow-equalization', targetRefName: 'release/2', originRefName: 'main', description: 'Keep me' });
  let settled = false;
  void pending.then(() => { settled = true; });
  bridge.receive({ type: 'flow-form-result', requestId: messages[0].requestId, repositoryPath: '/other', status: 'success', message: '' });
  await Promise.resolve();
  assert.equal(settled, false);
  repositoryPath = '/repo/b';
  bridge.reset();
  assert.equal((await pending).status, 'retry');
});

test('Flow Governance saving disables the toggle and suppresses duplicate submissions', () => {
  const runtime = createWebviewRuntime();
  const flowGovernance = {
    enabled: false, saving: true, configSource: 'repository', diagnostics: [], branchKinds: ['main'], references: []
  };
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({ flowGovernance }) });
  const toggle = runtime.elements.get('flowGovernanceEnabledToggle');
  assert.ok(toggle);
  assert.equal(toggle.disabled, true);
  assert.equal(toggle.checked, false);
  const count = runtime.postedMessages.length;
  runtime.context.updateFlowGovernanceOptions({ enabled: true });
  assert.equal(runtime.postedMessages.length, count);
  runtime.context.handleHostMessage({
    type: 'update-state', state: createReadyGraphState({ flowGovernance: { ...flowGovernance, saving: false, enabled: true } })
  });
  assert.equal(toggle.disabled, false);
  assert.equal(toggle.checked, true);
});

test('posts Flow Governance option updates from the webview runtime', () => {
  const runtime = createWebviewRuntime();

  runtime.context.handleHostMessage({
    type: 'update-state',
    state: createReadyGraphState({
      flowGovernance: {
        enabled: true,
        configSource: 'repository',
        diagnostics: [],
        branchKinds: ['main', 'sync'],
        references: []
      }
    })
  });
  runtime.context.updateFlowGovernanceOptions({ enabled: false });

  const lastMessage = runtime.postedMessages.at(-1);
  assert.equal(lastMessage.type, 'set-flow-governance-options');
  assert.deepEqual(lastMessage.options, { enabled: false });
});

test('posts and synchronizes revision graph layout preferences from the webview runtime', () => {
  const runtime = createWebviewRuntime();
  const layoutSelect = runtime.elements.get('layoutSelect');
  const automaticOption = runtime.elements.get('layoutAutomaticOption');
  assert.ok(layoutSelect && automaticOption);

  runtime.context.handleHostMessage({
    type: 'update-state',
    state: createReadyGraphState({
      automaticLayoutProfile: 'fast-two-layer',
      projectionOptions: {
        ...createReadyGraphState().projectionOptions,
        layoutPreference: 'auto'
      }
    })
  });
  assert.equal(automaticOption.textContent, 'Automatic (Faster)');
  assert.equal(layoutSelect.title, 'Automatic currently selects Faster');

  runtime.context.handleHostMessage({
    type: 'update-state',
    state: createReadyGraphState({
      projectionOptions: {
        ...createReadyGraphState().projectionOptions,
        layoutPreference: 'dfs-wide'
      }
    })
  });
  assert.equal(layoutSelect.value, 'dfs-wide');

  layoutSelect.value = 'fast-two-layer';
  layoutSelect.listeners.change[0]();

  assert.deepEqual(runtime.postedMessages.at(-1), {
    type: 'set-projection-options',
    options: { layoutPreference: 'fast-two-layer' }, origin: createReadyGraphState().messageOrigin
  });
});

test('lists main and other active releases as equalization origins', () => {
  const runtime = createWebviewRuntime();
  runtime.context.handleHostMessage({
    type: 'update-state',
    state: createReadyGraphState({
      flowGovernance: {
      enabled: true,
      branchKinds: ['main', 'release', 'feature'],
      references: [
        { refName: 'release/2.0.0', kind: 'release' },
        { refName: 'release/1.9.0', kind: 'release' },
        { refName: 'main', kind: 'main' },
        { refName: 'release/1.9.0', kind: 'release' },
        { refName: 'feature/payment', kind: 'feature' }
      ]
      }
    })
  });

  assert.deepEqual(
    Array.from(runtime.context.getFlowEqualizationOrigins('release/2.0.0')),
    ['main', 'release/1.9.0']
  );
  assert.deepEqual(
    Array.from(runtime.context.getFlowEqualizationOrigins('feature/payment')),
    ['main', 'release/1.9.0', 'release/2.0.0']
  );
});

test('keeps Flow Governance dialog rules in pure runtime helpers', () => {
  const runtime = createWebviewRuntime();

  assert.deepEqual(
    runtime.context.getRevisionGraphWebviewFlowBranchValidationError('task', 'ABC', 'work', 'ABC-work', 'Description'),
    { message: 'Dev Task must be a number.', input: 'taskDevInput' }
  );
  assert.deepEqual(
    runtime.context.getRevisionGraphWebviewFlowBranchValidationError(
      'task',
      '123456',
      'Task 123456',
      '123456-Task 123456',
      'Description'
    ),
    {
      message: 'Short name must be valid in a Git branch name and cannot contain spaces or Git ref characters.',
      input: 'shortNameInput'
    }
  );
  assert.deepEqual(
    runtime.context.getRevisionGraphWebviewFlowBranchValidationError(
      'bug',
      'BUG-123',
      'fix.lock',
      'BUG-123-fix.lock',
      'Description'
    ),
    {
      message: 'Short name must be valid in a Git branch name and cannot contain spaces or Git ref characters.',
      input: 'shortNameInput'
    }
  );
  assert.equal(
    runtime.context.getRevisionGraphWebviewFlowBranchValidationError(
      'task',
      '123456',
      'task-123456',
      '123456-task-123456',
      'Description'
    ),
    null
  );
  assert.deepEqual(
    runtime.context.getRevisionGraphWebviewFlowBranchValidationError('feature', '', '', 'feature-name', 'Description'),
    null
  );
  assert.deepEqual(
    runtime.context.getRevisionGraphWebviewFlowBranchValidationError('package', '', '', 'payment-validation', 'Description'),
    null
  );
  assert.deepEqual(
    Array.from(runtime.context.getRevisionGraphWebviewFlowEqualizationOrigins(
      true,
      [
        { refName: 'release/2.0.0', kind: 'release' },
        { refName: 'main', kind: 'main' },
        { refName: 'release/1.9.0', kind: 'release' }
      ],
      'release/2.0.0'
    )),
    ['main', 'release/1.9.0']
  );
  assert.equal(runtime.context.isRevisionGraphWebviewFlowAiBranchKind('bug'), true);
  assert.equal(runtime.context.isRevisionGraphWebviewFlowAiBranchKind('hotfix'), true);
  assert.equal(runtime.context.isRevisionGraphWebviewFlowAiBranchKind('release'), true);
  assert.equal(runtime.context.isRevisionGraphWebviewFlowAiBranchKind('feature'), true);
  assert.equal(runtime.context.isRevisionGraphWebviewFlowAiBranchKind('task'), true);
  assert.equal(runtime.context.isRevisionGraphWebviewFlowAiBranchKind('package'), false);
  const branchFields = {
    nameInput: { value: '' },
    taskDevInput: { value: 'BUG-42' },
    shortNameInput: { value: 'payment-rounding' }
  };
  assert.equal(
    runtime.context.getRevisionGraphWebviewFlowAiBranchName(branchFields, 'bug'),
    'BUG-42-payment-rounding'
  );
  assert.equal(
    runtime.context.getRevisionGraphWebviewFlowAiBranchName({
      ...branchFields,
      nameInput: { value: 'payment-summary' }
    }, 'feature'),
    'payment-summary'
  );
  assert.equal(
    runtime.context.getRevisionGraphWebviewFlowAiBranchName({
      ...branchFields,
      taskDevInput: { value: '4312' },
      shortNameInput: { value: 'rounding-copy' }
    }, 'task'),
    '4312-rounding-copy'
  );
  assert.equal(
    runtime.context.getRevisionGraphWebviewFlowAiBranchName(branchFields, 'task'),
    ''
  );
});

test('creates explicit Flow AI field requests with stable ids and cancellation messages', () => {
  const runtime = createWebviewRuntime();
  const messages: unknown[] = [];
  const interactions = runtime.context.createRevisionGraphWebviewFlowAiTextInteractions(
    (message: unknown) => messages.push(message)
  );

  const branchId = interactions.branchDependencies.improveBranchText(
    'feature/payment-summary', 'task', '4312-rounding-copy', 'Adjust the payment rounding copy'
  );
  interactions.branchDependencies.cancelImprovement(branchId, 'task');

  assert.deepEqual(messages, [
    {
      type: 'improve-flow-branch-text', requestId: 1, sourceRefName: 'feature/payment-summary',
      branchKind: 'task', branchName: '4312-rounding-copy',
      text: 'Adjust the payment rounding copy'
    },
    { type: 'cancel-flow-ai-text', requestId: 1, surface: 'task', field: 'description' }
  ]);
});

test('keeps the Flow AI stop action enabled while a request is active', () => {
  const runtime = createWebviewRuntime();
  const attributes = new Map<string, string>();
  const button = {
    dataset: {} as Record<string, string>,
    disabled: false,
    innerHTML: '',
    title: '',
    setAttribute(name: string, value: string) {
      attributes.set(name, value);
    }
  };

  runtime.context.setRevisionGraphWebviewFlowAiTextButtonState(button, true, true);

  assert.equal(button.disabled, false);
  assert.equal(button.title, 'Cancel AI text improvement');
  assert.equal(attributes.get('aria-label'), 'Cancel AI text improvement');
  assert.equal(attributes.get('aria-busy'), 'true');
  assert.equal(button.dataset.loading, 'true');
  assert.match(button.innerHTML, /class="flow-ai-text-stop-icon"/);
  assert.match(button.innerHTML, /<rect x="4" y="4" width="8" height="8" rx="1"><\/rect>/);

  runtime.context.setRevisionGraphWebviewFlowAiTextButtonState(button, false, false);

  assert.equal(button.disabled, true);
  assert.equal(button.title, 'Improve with AI');
  assert.equal(button.dataset.loading, 'false');
  assert.match(button.innerHTML, /class="flow-ai-text-sparkle-icon"/);
});

test('validates exact Flow AI host result shapes before applying them', () => {
  const runtime = createWebviewRuntime();
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
    type: 'set-flow-ai-text-result', requestId: 2, surface: 'release',
    field: 'description', status: 'unavailable'
  }), true);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
    type: 'set-flow-ai-text-result', requestId: 3, surface: 'bug',
    field: 'description', status: 'ready', content: 'Improved bug description'
  }), true);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
    type: 'set-flow-ai-text-result', requestId: 4, surface: 'feature',
    field: 'description', status: 'ready', content: 'Improved feature description'
  }), true);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
    type: 'set-flow-ai-text-result', requestId: 5, surface: 'task',
    field: 'description', status: 'ready', content: 'Improved task description'
  }), true);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
    type: 'set-flow-ai-text-result', requestId: 6, surface: 'hotfix',
    field: 'title', status: 'ready', content: 'Invalid release title'
  }), false);
});

test('rejects malformed host state before applying it to the webview runtime', () => {
  const runtime = createWebviewRuntime();
  const validMessage = {
    type: 'update-state',
    state: createReadyGraphState()
  };

  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage(validMessage), true);
  for (const messageOrigin of [null, [], {}, { repositoryPath: '/other', contextId: 'test-render' },
    { repositoryPath: '/workspace/repo', contextId: '' }]) {
    assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
      ...validMessage, state: createReadyGraphState({ messageOrigin })
    }), false);
  }
  const validStatusMessage = {
    type: 'update-repository-status',
    status: {
      repositoryPath: '/workspace/repo',
      sceneLayoutKey: 'layout',
      currentHeadName: 'main',
      currentHeadUpstreamName: 'origin/main',
      publishedLocalBranchNames: ['main'],
      isWorkspaceDirty: true,
      hasMergeConflicts: false,
      hasConflictedMerge: false
    }
  };
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage(validStatusMessage), true);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
    ...validStatusMessage,
    status: { ...validStatusMessage.status, isWorkspaceDirty: 'yes' }
  }), false);
  assert.equal(
    runtime.context.isRevisionGraphWebviewHostMessage({
      ...validMessage,
      state: createReadyGraphState({ baseCanvasWidth: '900' })
    }),
    false
  );
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
    type: 'show-flow-branch-form',
    branchKind: 'release',
    sourceRefName: 'main'
  }), true);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
    type: 'show-flow-branch-form',
    branchKind: 'package',
    sourceRefName: 'feature/demo'
  }), true);
  assert.equal(runtime.context.isRevisionGraphWebviewHostMessage({
    type: 'show-flow-branch-form',
    branchKind: 'invalid',
    sourceRefName: 'main'
  }), false);
});

test('normalizes validated host state into the runtime model', () => {
  const runtime = createWebviewRuntime();
  const state = createReadyGraphState({
    currentHeadName: undefined,
    currentHeadUpstreamName: undefined,
    baseCanvasWidth: 0,
    baseCanvasHeight: 0
  });
  const model = runtime.context.createRevisionGraphWebviewRuntimeStateModel(
    state,
    state.projectionOptions
  );

  assert.equal(model.state, state);
  assert.equal(model.currentHeadName, null);
  assert.equal(model.currentHeadUpstreamName, null);
  assert.equal(model.baseCanvasWidth, 880);
  assert.equal(model.baseCanvasHeight, 480);
  assert.deepEqual(Array.from(model.graphEdges), state.scene.edges);
  assert.deepEqual(Array.from(model.references), state.references);
});

test('updates and clears the webview status surface through the typed adapter', () => {
  const runtime = createWebviewRuntime();
  const card = runtime.elements.get('statusCard');
  const message = runtime.elements.get('statusMessage');
  const actionButton = runtime.elements.get('statusActionButton');
  assert.ok(card && message && actionButton);

  runtime.context.showRevisionGraphWebviewStatus(
    { card, message, actionButton },
    'No repository selected.',
    false,
    { action: 'choose-repository', label: 'Choose Repository' }
  );

  assert.equal(card.hidden, false);
  assert.equal(message.textContent, 'No repository selected.');
  assert.equal(actionButton.hidden, false);
  assert.equal(actionButton.textContent, 'Choose Repository');
  assert.equal(actionButton.dataset.action, 'choose-repository');

  runtime.context.hideRevisionGraphWebviewStatus({ card, message, actionButton });
  assert.equal(card.hidden, true);
  assert.equal(message.textContent, '');
  assert.equal(actionButton.hidden, true);
  assert.equal(actionButton.textContent, '');
  assert.equal(actionButton.dataset.action, undefined);
});

test('updates loading accessibility through the typed loading adapter', () => {
  const runtime = createWebviewRuntime();
  const overlay = runtime.elements.get('loadingOverlay');
  const message = runtime.elements.get('loadingMessage');
  assert.ok(overlay && message);
  const bodyAttributes = new Map<string, string>();
  const body = {
    classList: {
      add: () => {},
      remove: () => {}
    },
    setAttribute(name: string, value: string) {
      bodyAttributes.set(name, value);
    },
    removeAttribute(name: string) {
      bodyAttributes.delete(name);
    }
  };
  const elements = { body, overlay, message };

  runtime.context.showRevisionGraphWebviewLoading(elements, 'Reloading revision graph...', 'blocking');
  assert.equal(message.textContent, 'Reloading revision graph...');
  assert.equal(overlay.getAttribute('aria-hidden'), 'false');
  assert.equal(overlay.getAttribute('data-mode'), 'blocking');
  assert.equal(bodyAttributes.get('aria-busy'), 'true');

  runtime.context.showRevisionGraphWebviewLoading(elements, undefined, 'subtle');
  assert.equal(overlay.getAttribute('data-mode'), 'subtle');
  assert.equal(bodyAttributes.get('aria-busy'), undefined);

  runtime.context.hideRevisionGraphWebviewLoading(elements);
  assert.equal(overlay.getAttribute('aria-hidden'), 'true');
  assert.equal(overlay.getAttribute('data-mode'), null);
});

test('marks only the pending toolbar control through the typed adapter', () => {
  const runtime = createWebviewRuntime();
  const pendingControl = runtime.elements.get('reloadButton');
  const otherControl = runtime.elements.get('pushButton');
  assert.ok(pendingControl && otherControl);

  runtime.context.applyRevisionGraphWebviewToolbarBusyState(
    [pendingControl, otherControl],
    true,
    pendingControl
  );
  assert.equal(pendingControl.getAttribute('data-pending'), 'true');
  assert.equal(pendingControl.getAttribute('aria-busy'), 'true');
  assert.equal(otherControl.getAttribute('data-pending'), null);
  assert.equal(otherControl.getAttribute('aria-busy'), null);

  runtime.context.applyRevisionGraphWebviewToolbarBusyState(
    [pendingControl, otherControl],
    false,
    null
  );
  assert.equal(pendingControl.getAttribute('data-pending'), null);
  assert.equal(pendingControl.getAttribute('aria-busy'), null);
});

test('finds visible revision graph search results through the typed query module', () => {
  const runtime = createWebviewRuntime();
  const nodes = [
    {
      hash: 'ff00112233445566',
      row: 2,
      subject: 'Release candidate',
      author: 'Ada Lovelace',
      refs: [{ name: 'release/2.0', kind: 'branch' }]
    },
    {
      hash: 'aa00112233445566',
      row: 1,
      subject: 'Prepare migration',
      author: 'Grace Hopper',
      refs: [{ name: 'hidden/legacy', kind: 'branch' }]
    }
  ];

  assert.equal(runtime.context.normalizeRevisionGraphWebviewSearchQuery('  RELEASE  '), 'release');
  assert.deepEqual(Array.from(runtime.context.getRevisionGraphWebviewSearchResultHashes(
    nodes,
    'release',
    (_hash: string, reference: { name: string }) => reference.name !== 'hidden/legacy'
  )),
    ['ff00112233445566']
  );
  assert.deepEqual(
    Array.from(runtime.context.getRevisionGraphWebviewSearchResultHashes(nodes, 'grace', () => true)),
    ['aa00112233445566']
  );
  assert.deepEqual(
    Array.from(runtime.context.getRevisionGraphWebviewSearchResultHashes(nodes, '', () => true)),
    []
  );
  assert.equal(
    runtime.context.getRevisionGraphWebviewSearchActiveResultIndex(
      ['first', 'second', 'third'],
      'second'
    ),
    1
  );
  assert.equal(
    runtime.context.getRevisionGraphWebviewSearchActiveResultIndex(['first'], 'missing'),
    0
  );
  assert.equal(runtime.context.getRevisionGraphWebviewSearchActiveResultIndex([], 'first'), -1);
  assert.equal(
    runtime.context.normalizeRevisionGraphWebviewSearchResultIndex(['first', 'second', 'third'], -1),
    2
  );
  assert.equal(runtime.context.normalizeRevisionGraphWebviewSearchResultIndex([], 4), -1);
  assert.equal(
    runtime.context.getRevisionGraphWebviewActiveSearchResultHash(['first', 'second'], 1),
    'second'
  );
  assert.equal(runtime.context.getRevisionGraphWebviewActiveSearchResultHash(['first'], 2), null);
});

test('synchronizes revision graph search controls through the typed DOM adapter', () => {
  const runtime = createWebviewRuntime();
  const input = runtime.elements.get('searchInput');
  const button = runtime.elements.get('searchButton');
  const buttonBadge = runtime.elements.get('searchButtonBadge');
  const panel = runtime.elements.get('searchPanel');
  const resultBadge = runtime.elements.get('searchResultBadge');
  const previousButton = runtime.elements.get('searchPrevButton');
  const nextButton = runtime.elements.get('searchNextButton');
  const closeButton = runtime.elements.get('searchCloseButton');
  assert.ok(button && buttonBadge && panel && input && resultBadge && previousButton && nextButton && closeButton);

  runtime.context.syncRevisionGraphWebviewSearchUi(
    { button, buttonBadge, panel, input, resultBadge, previousButton, nextButton, closeButton },
    {
      isPanelOpen: true,
      query: 'release',
      isQueryActive: true,
      resultCount: 2,
      activeResultIndex: 1,
      isToolbarBusy: false
    }
  );
  assert.equal(input.value, 'release');
  assert.equal(panel.hidden, false);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(buttonBadge.textContent, '2/2');
  assert.equal(buttonBadge.hidden, false);
  assert.equal(resultBadge.textContent, '2/2');
  assert.equal(previousButton.disabled, false);
  assert.equal(nextButton.disabled, false);
  assert.equal(closeButton.disabled, false);
  assert.equal(input.disabled, false);

  runtime.context.syncRevisionGraphWebviewSearchUi(
    { button, buttonBadge, panel, input, resultBadge, previousButton, nextButton, closeButton },
    {
      isPanelOpen: false,
      query: '',
      isQueryActive: false,
      resultCount: 0,
      activeResultIndex: -1,
      isToolbarBusy: true
    }
  );
  assert.equal(resultBadge.textContent, '0 results');
  assert.equal(panel.hidden, true);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(buttonBadge.hidden, true);
  assert.equal(previousButton.disabled, true);
  assert.equal(nextButton.disabled, true);
  assert.equal(closeButton.disabled, true);
  assert.equal(input.disabled, true);
});

test('synchronizes revision graph search highlights through the typed DOM adapter', () => {
  const runtime = createWebviewRuntime();
  const firstClasses = new Set<string>();
  const secondClasses = new Set<string>();
  const nodeElements = new Map([
    ['first', { classList: createClassList(firstClasses) }],
    ['second', { classList: createClassList(secondClasses) }]
  ]);

  runtime.context.syncRevisionGraphWebviewSearchHighlights(nodeElements, ['first'], 'first');
  assert.equal(firstClasses.has('search-match'), true);
  assert.equal(firstClasses.has('search-active'), true);
  assert.equal(secondClasses.has('search-match'), false);
  assert.equal(secondClasses.has('search-active'), false);

  runtime.context.syncRevisionGraphWebviewSearchHighlights(nodeElements, ['second'], null);
  assert.equal(firstClasses.has('search-match'), false);
  assert.equal(firstClasses.has('search-active'), false);
  assert.equal(secondClasses.has('search-match'), true);
  assert.equal(secondClasses.has('search-active'), false);
});

test('calculates revision graph relationship highlights through the typed module', () => {
  const runtime = createWebviewRuntime();
  const singleSelection = runtime.context.createRevisionGraphWebviewRelationshipHighlights(
    'selected',
    null,
    ['selected', 'parent'],
    ['selected', 'child']
  );
  assert.equal(singleSelection.isComparison, false);
  assert.equal(singleSelection.anchorHash, 'selected');
  assert.equal(singleSelection.selectedHashes.has('selected'), true);
  assert.equal(singleSelection.relatedHashes.has('parent'), true);
  assert.equal(singleSelection.relatedHashes.has('child'), true);
  assert.equal(singleSelection.ancestorEdgeKeys.has('selected->parent'), true);
  assert.equal(singleSelection.descendantEdgeKeys.has('child->selected'), true);

  const comparisonSelection = runtime.context.createRevisionGraphWebviewRelationshipHighlights(
    'base',
    'compare',
    [],
    []
  );
  assert.equal(comparisonSelection.isComparison, true);
  assert.equal(comparisonSelection.anchorHash, null);
  assert.equal(comparisonSelection.selectedHashes.has('base'), true);
  assert.equal(comparisonSelection.selectedHashes.has('compare'), true);
  assert.equal(comparisonSelection.relatedHashes.size, 0);
});

test('synchronizes revision graph relationship classes through the typed DOM adapter', () => {
  const runtime = createWebviewRuntime();
  const selectedClasses = new Set<string>();
  const parentClasses = new Set<string>();
  const childClasses = new Set<string>();
  const ancestorEdgeClasses = new Set<string>();
  const descendantEdgeClasses = new Set<string>();
  const nodeElements = new Map([
    ['selected', { classList: createClassList(selectedClasses) }],
    ['parent', { classList: createClassList(parentClasses) }],
    ['child', { classList: createClassList(childClasses) }]
  ]);
  const edgeElements = [
    createRelationshipEdge('selected', 'parent', ancestorEdgeClasses),
    createRelationshipEdge('child', 'selected', descendantEdgeClasses)
  ];
  const singleSelection = runtime.context.createRevisionGraphWebviewRelationshipHighlights(
    'selected',
    null,
    ['selected', 'parent'],
    ['selected', 'child']
  );

  runtime.context.syncRevisionGraphWebviewRelationshipHighlightsUi(
    nodeElements,
    edgeElements,
    singleSelection
  );
  assert.equal(selectedClasses.has('selected'), true);
  assert.equal(parentClasses.has('related'), true);
  assert.equal(parentClasses.has('ancestor-related'), true);
  assert.equal(childClasses.has('related'), true);
  assert.equal(childClasses.has('descendant-related'), true);
  assert.equal(ancestorEdgeClasses.has('ancestor-path'), true);
  assert.equal(descendantEdgeClasses.has('descendant-path'), true);

  const comparisonSelection = runtime.context.createRevisionGraphWebviewRelationshipHighlights(
    'selected',
    'parent',
    [],
    []
  );
  runtime.context.syncRevisionGraphWebviewRelationshipHighlightsUi(
    nodeElements,
    edgeElements,
    comparisonSelection
  );
  assert.equal(selectedClasses.has('selected'), true);
  assert.equal(parentClasses.has('selected'), true);
  assert.equal(parentClasses.has('related'), false);
  assert.equal(childClasses.has('related'), false);
  assert.equal(ancestorEdgeClasses.has('related'), false);
  assert.equal(descendantEdgeClasses.has('related'), false);
});

test('synchronizes primary revision graph selection classes through the typed DOM adapter', () => {
  const runtime = createWebviewRuntime();
  const baseReferenceClasses = new Set<string>();
  const compareReferenceClasses = new Set<string>();
  const otherReferenceClasses = new Set<string>();
  const baseNodeClasses = new Set<string>();
  const compareNodeClasses = new Set<string>();
  const otherNodeClasses = new Set<string>();
  const referenceElements = [
    createSelectionElement('base-ref', baseReferenceClasses),
    createSelectionElement('compare-ref', compareReferenceClasses),
    createSelectionElement('other-ref', otherReferenceClasses)
  ];
  const nodeElements = new Map([
    ['base-hash', { classList: createClassList(baseNodeClasses) }],
    ['compare-hash', { classList: createClassList(compareNodeClasses) }],
    ['other-hash', { classList: createClassList(otherNodeClasses) }]
  ]);

  runtime.context.syncRevisionGraphWebviewSelectionHighlightsUi(
    referenceElements,
    nodeElements,
    'base-ref',
    'compare-ref',
    'base-hash',
    'compare-hash',
    true
  );

  assert.equal(baseReferenceClasses.has('base'), true);
  assert.equal(baseReferenceClasses.has('has-compare'), true);
  assert.equal(compareReferenceClasses.has('compare'), true);
  assert.equal(otherReferenceClasses.has('base'), false);
  assert.equal(baseNodeClasses.has('base-target'), true);
  assert.equal(baseNodeClasses.has('has-compare'), true);
  assert.equal(compareNodeClasses.has('compare-target'), true);
  assert.equal(otherNodeClasses.has('base-target'), false);

  runtime.context.syncRevisionGraphWebviewSelectionHighlightsUi(
    referenceElements,
    nodeElements,
    'base-ref',
    null,
    'base-hash',
    null,
    false
  );

  assert.equal(baseReferenceClasses.has('has-compare'), false);
  assert.equal(compareReferenceClasses.has('compare'), false);
  assert.equal(baseNodeClasses.has('has-compare'), false);
  assert.equal(compareNodeClasses.has('compare-target'), false);
});

test('synchronizes revision graph minimap viewport through the typed DOM adapter', () => {
  const runtime = createWebviewRuntime();
  const attributes = new Map<string, string>();
  const minimapViewport = {
    setAttribute(name: string, value: string): void {
      attributes.set(name, value);
    },
    getAttribute(name: string): string | null {
      return attributes.get(name) ?? null;
    }
  };
  const transform = {
    bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 },
    scale: 2,
    mapX: (value: number) => value * 2,
    mapY: (value: number) => value * 2
  };

  runtime.context.syncRevisionGraphWebviewMinimapViewportUi(minimapViewport, transform, {
    visibleWidth: 80,
    visibleHeight: 60,
    visibleLeft: 40,
    visibleTop: 50
  });

  assert.equal(attributes.get('x'), '80');
  assert.equal(attributes.get('y'), '100');
  assert.equal(attributes.get('width'), '120');
  assert.equal(attributes.get('height'), '100');

  attributes.set('x', '200');
  attributes.set('y', '300');
  attributes.set('width', '20');
  attributes.set('height', '20');
  const graphMinimap = {
    scrollLeft: 0,
    scrollTop: 0,
    clientWidth: 100,
    clientHeight: 100
  };

  runtime.context.ensureRevisionGraphWebviewMinimapViewportVisibleUi(graphMinimap, minimapViewport);

  assert.equal(graphMinimap.scrollLeft, 130);
  assert.equal(graphMinimap.scrollTop, 230);
});

test('synchronizes revision graph minimap preference through the typed DOM adapter', () => {
  const runtime = createWebviewRuntime();
  const minimapToggle = { checked: false };
  const graphMinimap = { hidden: false };

  assert.equal(
    runtime.context.syncRevisionGraphWebviewMinimapPreferenceUi(minimapToggle, graphMinimap, true),
    false
  );
  assert.equal(minimapToggle.checked, true);
  assert.equal(graphMinimap.hidden, false);

  assert.equal(
    runtime.context.syncRevisionGraphWebviewMinimapPreferenceUi(minimapToggle, graphMinimap, false),
    true
  );
  assert.equal(minimapToggle.checked, false);
  assert.equal(graphMinimap.hidden, true);
});

test('calculates revision graph viewport dragging through the typed module', () => {
  const runtime = createWebviewRuntime();
  const initialState = runtime.context.createRevisionGraphWebviewViewportDragState(10, 20, 100, 200);

  assert.deepEqual(
    { ...runtime.context.calculateRevisionGraphWebviewViewportDrag(initialState, 12, 23) },
    { scrollLeft: 98, scrollTop: 197, moved: false, shouldSuppressNodeClick: false }
  );
  assert.deepEqual(
    { ...runtime.context.calculateRevisionGraphWebviewViewportDrag(initialState, 15, 18) },
    { scrollLeft: 95, scrollTop: 202, moved: true, shouldSuppressNodeClick: true }
  );
  assert.deepEqual(
    { ...runtime.context.calculateRevisionGraphWebviewViewportDrag(
      { ...initialState, moved: true },
      16,
      18
    ) },
    { scrollLeft: 94, scrollTop: 202, moved: true, shouldSuppressNodeClick: false }
  );
});

test('calculates revision graph viewport positions through the typed module', () => {
  const runtime = createWebviewRuntime();
  const position = runtime.context.calculateRevisionGraphWebviewViewportScrollPosition({
    centerX: 50,
    centerY: 60,
    zoom: 2,
    visibleWidth: 100,
    visibleHeight: 80,
    paddingLeft: 18,
    paddingTop: 18
  });
  assert.deepEqual({ ...position }, { scrollLeft: 68, scrollTop: 98 });

  const sceneCenter = runtime.context.captureRevisionGraphWebviewViewportSceneCenter({
    scrollLeft: position.scrollLeft,
    scrollTop: position.scrollTop,
    zoom: 2,
    visibleWidth: 100,
    visibleHeight: 80,
    paddingLeft: 18,
    paddingTop: 18,
    layoutOffsetX: 5,
    layoutOffsetY: 7
  });
  assert.deepEqual({ ...sceneCenter }, { sceneCenterX: 45, sceneCenterY: 53 });
});

test('scrolls the revision graph viewport through the typed module', () => {
  const runtime = createWebviewRuntime();
  const calls: Array<{ left: number; top: number; behavior: string }> = [];
  const viewport = {
    scrollLeft: 10,
    scrollTop: 20,
    scrollTo(options: { left: number; top: number; behavior: 'auto' }): void {
      calls.push(options);
    }
  };
  assert.equal(
    runtime.context.shouldScrollRevisionGraphWebviewViewport(viewport, 10.4, 20.4),
    false
  );
  assert.equal(
    runtime.context.scrollRevisionGraphWebviewViewportTo(viewport, 100, 200),
    true
  );
  assert.deepEqual(calls.map((call) => ({ ...call })), [{ left: 100, top: 200, behavior: 'auto' }]);
  const fallbackViewport = { scrollLeft: 0, scrollTop: 0 };
  assert.equal(
    runtime.context.scrollRevisionGraphWebviewViewportTo(fallbackViewport, 10, 20),
    true
  );
  assert.deepEqual(fallbackViewport, { scrollLeft: 10, scrollTop: 20 });
});

test('calculates revision graph virtual viewport visibility through the typed module', () => {
  const runtime = createWebviewRuntime();
  const bounds = runtime.context.createRevisionGraphWebviewVirtualViewportBounds({
    scrollLeft: 118,
    scrollTop: 18,
    zoom: 1,
    visibleWidth: 100,
    visibleHeight: 80,
    paddingLeft: 18,
    paddingTop: 18,
    layoutOffsetX: 0,
    layoutOffsetY: 0,
    overscanPx: 20
  });
  assert.deepEqual({ ...bounds }, { left: 80, top: 0, right: 220, bottom: 100 });

  const visibleLayout = { hash: 'visible', defaultLeft: 205, defaultTop: 50, width: 20, height: 10 };
  assert.equal(
    runtime.context.isRevisionGraphWebviewVirtualLayoutVisible(visibleLayout, -10, bounds),
    true
  );
  assert.equal(
    runtime.context.isRevisionGraphWebviewVirtualLayoutVisible(
      { hash: 'hidden', defaultLeft: 230, defaultTop: 50, width: 20, height: 10 },
      0,
      bounds
    ),
    false
  );

  const layouts = new Map([
    ['from', { hash: 'from', defaultLeft: 0, defaultTop: 50, width: 10, height: 10 }],
    ['to', { hash: 'to', defaultLeft: 300, defaultTop: 50, width: 10, height: 10 }]
  ]);
  assert.equal(
    runtime.context.isRevisionGraphWebviewVirtualEdgeVisible(
      { from: 'from', to: 'to' },
      bounds,
      new Set(),
      layouts,
      {}
    ),
    true
  );
  assert.equal(
    runtime.context.isRevisionGraphWebviewVirtualEdgeVisible(
      { from: 'missing', to: 'to' },
      bounds,
      new Set(),
      layouts,
      {}
    ),
    false
  );
});

test('builds and queries the revision graph virtual candidate index through the typed module', () => {
  const runtime = createWebviewRuntime();
  const entries = [
    { id: 'spanning', top: 0, bottom: 1_200_000 },
    { id: 'near-start', top: 1_800, bottom: 1_810 },
    { id: 'middle', top: 600_000, bottom: 600_010 },
    { id: 'near-end', top: 1_199_000, bottom: 1_199_010 },
    { id: 'invalid', top: Number.NaN, bottom: 10 }
  ];
  const index = runtime.context.buildRevisionGraphWebviewVirtualIndex(
    entries,
    (entry: { top: number; bottom: number }) => ({ top: entry.top, bottom: entry.bottom })
  );
  assert.equal(index.size, 4);
  const countStoredEntries = (node: {
    overlappingByTop: readonly unknown[];
    left: unknown;
    right: unknown;
  } | null): number => node
    ? node.overlappingByTop.length
      + countStoredEntries(node.left as typeof node)
      + countStoredEntries(node.right as typeof node)
    : 0;
  assert.equal(countStoredEntries(index.root), 4);
  assert.deepEqual(
    (Array.from(runtime.context.collectRevisionGraphWebviewVirtualIndexCandidates(
      index,
      { top: 1_000, bottom: 1_900 },
      (entry: { id: string }) => entry.id
    )) as Array<{ id: string }>).map((entry) => entry.id),
    ['spanning', 'near-start']
  );
  assert.deepEqual(
    (Array.from(runtime.context.collectRevisionGraphWebviewVirtualIndexCandidates(
      index,
      { top: 599_900, bottom: 600_100 },
      (entry: { id: string }) => entry.id
    )) as Array<{ id: string }>).map((entry) => entry.id),
    ['spanning', 'middle']
  );
  assert.deepEqual(
    (Array.from(runtime.context.collectRevisionGraphWebviewVirtualIndexCandidates(
      index,
      { top: 1_198_900, bottom: 1_199_100 },
      (entry: { id: string }) => entry.id
    )) as Array<{ id: string }>).map((entry) => entry.id),
    ['spanning', 'near-end']
  );
  assert.deepEqual(runtime.context.collectRevisionGraphWebviewVirtualIndexCandidates(
    index,
    { top: 1_200_100, bottom: 1_200_200 },
    (entry: { id: string }) => entry.id
  ), []);
  assert.deepEqual(runtime.context.collectRevisionGraphWebviewVirtualIndexCandidates(
    index,
    { top: Number.NaN, bottom: 10 },
    (entry: { id: string }) => entry.id
  ), []);
});

test('calculates revision graph virtual scene bounds and keys through the typed module', () => {
  const runtime = createWebviewRuntime();
  const layouts = new Map([
    ['from', { defaultTop: 100, height: 30 }],
    ['to', { defaultTop: 40, height: 20 }]
  ]);
  assert.deepEqual(
    { ...runtime.context.getRevisionGraphWebviewVirtualEdgeVerticalBounds({ from: 'from', to: 'to' }, layouts) },
    { top: 40, bottom: 130 }
  );
  assert.equal(
    runtime.context.getRevisionGraphWebviewVirtualEdgeVerticalBounds({ from: 'missing', to: 'to' }, layouts),
    null
  );
  assert.equal(
    runtime.context.createRevisionGraphWebviewVirtualEdgeKey({ from: 'from', to: 'to' }),
    'from->to'
  );
  assert.equal(
    runtime.context.createRevisionGraphWebviewVirtualSceneKey(
      new Set(['second', 'first']),
      [{ from: 'second', to: 'first' }, { from: 'first', to: 'third' }]
    ),
    'first,second|first->third,second->first'
  );
});

test('selects the revision graph virtual scene through the typed module', () => {
  const runtime = createWebviewRuntime();
  const selection = runtime.context.selectRevisionGraphWebviewVirtualScene({
    nodeCandidates: [
      { hash: 'visible' },
      { hash: 'hidden' },
      { hash: 'missing-from-scene' }
    ],
    containsSceneNode: (hash: string) => hash !== 'missing-from-scene',
    isLayoutVisible: (layout: { hash: string }) => layout.hash !== 'hidden',
    edgeCandidates: [
      { id: 'visible-edge', from: 'visible' },
      { id: 'hidden-edge', from: 'hidden' }
    ],
    isEdgeVisible: (edge: { id: string; from: string }, visibleHashes: ReadonlySet<string>) =>
      edge.id === 'visible-edge' && visibleHashes.has(edge.from)
  });
  assert.deepEqual(selection.visibleLayouts.map((layout: { hash: string }) => layout.hash), ['visible']);
  assert.deepEqual([...selection.visibleHashes], ['visible']);
  assert.deepEqual(selection.visibleEdges.map((edge: { id: string }) => edge.id), ['visible-edge']);
});

test('renders revision graph edge markup through the typed module', () => {
  const runtime = createWebviewRuntime();
  const layouts = new Map([
    ['parent', { defaultLeft: 0, defaultTop: 0, width: 20, height: 20 }],
    ['child', { defaultLeft: 0, defaultTop: 100, width: 20, height: 20 }]
  ]);
  assert.equal(
    runtime.context.renderRevisionGraphWebviewEdgeMarkup({ from: 'child', to: 'parent' }, layouts, 6),
    '<path class="graph-edge" data-edge-from="child" data-edge-to="parent" d="M 10 14 L 10 106" fill="none" stroke="var(--edge)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#arrowhead)"></path>'
  );
  assert.equal(
    runtime.context.renderRevisionGraphWebviewEdgeMarkup({ from: 'missing', to: 'parent' }, layouts, 6),
    ''
  );
  assert.equal(
    runtime.context.describeRevisionGraphWebviewFallbackEdgePath(0, 0, 100, 100),
    'M 0 0 L 100 62 L 100 100'
  );
});

test('builds revision graph node presentation through the typed module', () => {
  const runtime = createWebviewRuntime();
  const node = {
    hash: 'abcdef0123456789',
    refs: [
      { kind: 'branch', name: 'main' },
      { kind: 'remote', name: 'origin/main' }
    ],
    author: 'Ada',
    date: '2026-07-12',
    subject: 'Typed webview runtime'
  };
  const visibleReferences = runtime.context.getRevisionGraphWebviewVisibleNodeReferences(
    node,
    (reference: { id: string }) => reference.id === 'abcdef0123456789::branch::main'
  );
  assert.deepEqual(visibleReferences, [{ kind: 'branch', name: 'main' }]);
  assert.equal(runtime.context.getRevisionGraphWebviewNodePresentationClass(visibleReferences), 'node-branch');
  assert.equal(runtime.context.formatRevisionGraphWebviewNodeSummary(node), 'abcdef01');
  assert.equal(
    runtime.context.formatRevisionGraphWebviewNodeTitle(node, visibleReferences),
    'Refs:\nmain\n\nabcdef0123456789\nTyped webview runtime\nAda on 2026-07-12'
  );
  assert.deepEqual(
    JSON.parse(runtime.context.createRevisionGraphWebviewNodeRenderKey(
      node,
      { width: 100, height: 40, defaultLeft: 10, defaultTop: 20 },
      visibleReferences,
      { enabled: true }
    )),
    {
      hash: 'abcdef0123456789',
      className: 'node-branch',
      width: 100,
      height: 40,
      defaultLeft: 10,
      defaultTop: 20,
      refs: [['branch', 'main']],
      flowGovernance: { enabled: true },
      title: 'Refs:\nmain\n\nabcdef0123456789\nTyped webview runtime\nAda on 2026-07-12',
      summary: ''
    }
  );
});

test('renders revision graph node markup through the typed module', () => {
  const runtime = createWebviewRuntime();
  const branchNode = {
    hash: 'abcdef0123456789',
    refs: [{ kind: 'branch', name: 'release/<next>' }],
    author: 'Ada',
    date: '2026-07-12',
    subject: 'Typed webview runtime'
  };
  const branchMarkup = runtime.context.renderRevisionGraphWebviewNodeMarkup({
    node: branchNode,
    layout: { width: 100, height: 40, defaultLeft: 10, defaultTop: 20 },
    nodeRenderKey: 'key<one>',
    visibleReferences: branchNode.refs,
    getFlowKind: () => 'release'
  });
  assert.match(branchMarkup, /data-node-render-key="key&lt;one&gt;"/);
  assert.match(branchMarkup, /flow-badge flow-kind-release" role="img" aria-label="Release branch type"/);
  assert.match(branchMarkup, /flow-badge-icon" data-icon="rocket"/);
  assert.doesNotMatch(branchMarkup, />rel<\/span>/);
  assert.match(branchMarkup, /data-ref-name="release\/&lt;next&gt;"/);

  const structuralMarkup = runtime.context.renderRevisionGraphWebviewNodeMarkup({
    node: { hash: 'abcdef0123456789', refs: [], subject: 'A < B & "C"' },
    layout: { width: 60, height: 24, defaultLeft: 0, defaultTop: 0 },
    nodeRenderKey: 'structural',
    visibleReferences: [],
    getFlowKind: () => null
  });
  assert.match(structuralMarkup, /class="node node-structural"/);
  assert.match(structuralMarkup, /node-summary">abcdef01<\/div>/);
  assert.match(structuralMarkup, /title="abcdef0123456789\nA &lt; B &amp; &quot;C&quot;/);
});

test('maps every Flow Governance kind to an accessible Codicon presentation', () => {
  const runtime = createWebviewRuntime();
  const expectedPresentations = {
    main: ['Main', 'home'],
    release: ['Release', 'rocket'],
    sync: ['Sync', 'sync'],
    package: ['Package', 'package'],
    feature: ['Feature', 'lightbulb'],
    task: ['Task', 'tasklist'],
    bug: ['Bug', 'bug'],
    hotfix: ['Hotfix', 'flame'],
    unknown: ['Unknown', 'question']
  };

  for (const [flowKind, [label, iconName]] of Object.entries(expectedPresentations)) {
    assert.equal(runtime.context.getRevisionGraphWebviewFlowKindLabel(flowKind), label);
    const iconMarkup = runtime.context.renderRevisionGraphWebviewFlowKindIcon(flowKind);
    assert.match(iconMarkup, new RegExp(`data-icon="${iconName}"`));
    assert.match(iconMarkup, /aria-hidden="true" focusable="false" fill="currentColor"/);
  }
});

test('maps every neutral reference kind to the established Show Log icon language', () => {
  const runtime = createWebviewRuntime();
  const expectedPresentations = {
    head: ['HEAD', 'target'],
    branch: ['Branch', 'branch'],
    remote: ['Remote', 'cloud'],
    tag: ['Tag', 'tag'],
    stash: ['Stash', 'archive']
  };

  for (const [referenceKind, [label, iconName]] of Object.entries(expectedPresentations)) {
    assert.equal(runtime.context.getRevisionGraphWebviewReferenceKindLabel(referenceKind), label);
    const iconMarkup = runtime.context.renderRevisionGraphWebviewReferenceKindIcon(referenceKind);
    assert.match(iconMarkup, new RegExp(`data-icon="${iconName}"`));
    assert.match(iconMarkup, /aria-hidden="true" focusable="false" fill="none" stroke="currentColor"/);
  }

  assert.equal(runtime.context.getRevisionGraphWebviewReferenceKindLabel('unexpected'), null);
  assert.equal(runtime.context.renderRevisionGraphWebviewReferenceKindIcon('unexpected'), '');

  const branchIconMarkup = runtime.context.renderRevisionGraphWebviewReferenceKindIcon('branch');
  assert.equal(branchIconMarkup.match(/<circle /g)?.length, 3);
  assert.match(branchIconMarkup, /<circle cx="4\.5" cy="3" r="1\.5"><\/circle>/);
  assert.match(branchIconMarkup, /<circle cx="4\.5" cy="13" r="1\.5"><\/circle>/);
  assert.match(branchIconMarkup, /<circle cx="11\.5" cy="5\.5" r="1\.5"><\/circle>/);
  assert.match(branchIconMarkup, /<path d="M4\.5 4\.5v7M4\.5 10h2\.3a4\.7 4\.7 0 0 0 4\.7-3"><\/path>/);
});

test('renders neutral reference tooltip icons without overriding Flow Governance kinds', () => {
  const runtime = createWebviewRuntime();

  const tagMarkup = runtime.context.renderReferenceTooltipKind(null, 'tag');
  assert.match(tagMarkup, /class="reference-tooltip-kind-badge flow-badge" role="img" aria-label="Tag reference"/);
  assert.match(tagMarkup, /data-icon="tag"/);

  const fallbackMarkup = runtime.context.renderReferenceTooltipKind(null, 'custom<kind>');
  assert.equal(fallbackMarkup, '  <span class="reference-tooltip-kind">custom&lt;kind&gt;</span>');

  const releaseMarkup = runtime.context.renderReferenceTooltipKind('release', 'branch');
  assert.match(releaseMarkup, /reference-tooltip-flow-badge flow-badge flow-kind-release/);
  assert.match(releaseMarkup, /aria-label="Release branch type"/);
  assert.doesNotMatch(releaseMarkup, /reference-tooltip-kind-badge/);

  const unknownMarkup = runtime.context.renderReferenceTooltipKind('unknown', 'branch');
  assert.match(unknownMarkup, /reference-tooltip-unknown-label">Unknown branch/);
});

test('commits revision graph virtual scene markup through the typed module', () => {
  const runtime = createWebviewRuntime();
  const markup = runtime.context.createRevisionGraphWebviewVirtualSceneMarkup({
    visibleLayouts: ['first', 'second'],
    visibleEdges: ['edge'],
    renderNodeMarkup: (layout: string) => `<node>${layout}</node>`,
    renderEdgeMarkup: (edge: string) => `<edge>${edge}</edge>`
  });
  assert.deepEqual({ ...markup }, {
    nodeMarkup: '<node>first</node><node>second</node>',
    edgeMarkup: '<edge>edge</edge>'
  });

  const nodeLayer = { innerHTML: 'stale nodes' };
  const edgeLayer = { innerHTML: 'stale edges' };
  runtime.context.commitRevisionGraphWebviewVirtualSceneDom({ nodeLayer, edgeLayer }, markup);
  assert.equal(nodeLayer.innerHTML, '<node>first</node><node>second</node>');
  assert.equal(edgeLayer.innerHTML, '<edge>edge</edge>');
  runtime.context.clearRevisionGraphWebviewVirtualSceneDom({ nodeLayer, edgeLayer });
  assert.equal(nodeLayer.innerHTML, '');
  assert.equal(edgeLayer.innerHTML, '');
});

test('coordinates revision graph virtual scene lifecycle through the typed module', () => {
  const runtime = createWebviewRuntime();
  assert.deepEqual(
    { ...runtime.context.createRevisionGraphWebviewVirtualSceneRenderDecision(false, 'same', 'same') },
    { shouldCommit: false, nextSceneKey: 'same' }
  );
  assert.deepEqual(
    { ...runtime.context.createRevisionGraphWebviewVirtualSceneRenderDecision(true, 'same', 'same') },
    { shouldCommit: true, nextSceneKey: 'same' }
  );

  const effects: string[] = [];
  runtime.context.completeRevisionGraphWebviewVirtualSceneCommit({
    sceneKey: 'next',
    setSceneKey: (sceneKey: string) => effects.push(`key:${sceneKey}`),
    refreshRenderedElementCaches: () => effects.push('dom-caches'),
    applyNodeLayout: () => effects.push('layout'),
    syncRenderedHighlights: () => effects.push('highlights')
  });
  assert.deepEqual(effects, ['key:next', 'dom-caches', 'layout', 'highlights']);
  runtime.context.resetRevisionGraphWebviewVirtualSceneKey(
    (sceneKey: string) => effects.push(`reset:${sceneKey}`)
  );
  assert.equal(effects.at(-1), 'reset:');
});

test('schedules revision graph virtual scene renders through the typed module', () => {
  const runtime = createWebviewRuntime();
  const events: string[] = [];
  let frameCallback: (() => void) | undefined;
  const scheduled = runtime.context.scheduleRevisionGraphWebviewVirtualSceneRender({
    force: true,
    pendingFrame: 0,
    setSceneKey: (sceneKey: string) => events.push(`key:${sceneKey}`),
    setPendingFrame: (frame: number) => events.push(`pending:${frame}`),
    requestFrame: (callback: () => void) => {
      frameCallback = callback;
      return 42;
    },
    render: () => events.push('render')
  });
  assert.equal(scheduled, true);
  assert.deepEqual(events, ['key:', 'pending:42']);
  assert.ok(frameCallback);
  frameCallback();
  assert.deepEqual(events, ['key:', 'pending:42', 'pending:0', 'render']);

  assert.equal(
    runtime.context.scheduleRevisionGraphWebviewVirtualSceneRender({
      force: true,
      pendingFrame: 42,
      setSceneKey: (sceneKey: string) => events.push(`blocked-key:${sceneKey}`),
      setPendingFrame: (frame: number) => events.push(`blocked-pending:${frame}`),
      requestFrame: () => 99,
      render: () => events.push('blocked-render')
    }),
    false
  );
  assert.deepEqual(events.slice(-1), ['blocked-key:']);
});

test('coordinates revision graph scene rendering through the typed lifecycle', () => {
  const runtime = createWebviewRuntime();
  const readyEvents: string[] = [];
  runtime.context.runRevisionGraphWebviewSceneRenderLifecycle({
    isReady: true,
    shouldPrecenterViewport: true,
    prepareGeometry: () => readyEvents.push('geometry'),
    clearScene: () => readyEvents.push('clear'),
    refreshRenderedElementCaches: () => readyEvents.push('dom-caches'),
    syncCanvasAndPlacement: () => readyEvents.push('canvas'),
    prepareIndexes: () => readyEvents.push('indexes'),
    precenterViewport: () => readyEvents.push('precenter'),
    renderVirtualScene: () => readyEvents.push('render'),
    bindSceneEventHandlers: () => readyEvents.push('bind')
  });
  assert.deepEqual(readyEvents, [
    'geometry', 'indexes', 'precenter', 'render', 'bind', 'canvas'
  ]);

  const emptyEvents: string[] = [];
  runtime.context.runRevisionGraphWebviewSceneRenderLifecycle({
    isReady: false,
    shouldPrecenterViewport: true,
    prepareGeometry: () => emptyEvents.push('geometry'),
    clearScene: () => emptyEvents.push('clear'),
    refreshRenderedElementCaches: () => emptyEvents.push('dom-caches'),
    syncCanvasAndPlacement: () => emptyEvents.push('canvas'),
    prepareIndexes: () => emptyEvents.push('indexes'),
    precenterViewport: () => emptyEvents.push('precenter'),
    renderVirtualScene: () => emptyEvents.push('render'),
    bindSceneEventHandlers: () => emptyEvents.push('bind')
  });
  assert.deepEqual(emptyEvents, ['geometry', 'clear', 'dom-caches', 'canvas']);
});

test('refreshes rendered element caches once during the first ready scene render', () => {
  const runtime = createWebviewRuntime();
  let sceneLifecycleRefreshes = 0;
  let virtualCommitRefreshes = 0;

  runtime.context.runRevisionGraphWebviewSceneRenderLifecycle({
    isReady: true,
    shouldPrecenterViewport: false,
    prepareGeometry: () => undefined,
    clearScene: () => undefined,
    refreshRenderedElementCaches: () => {
      sceneLifecycleRefreshes += 1;
    },
    syncCanvasAndPlacement: () => undefined,
    prepareIndexes: () => undefined,
    precenterViewport: () => undefined,
    renderVirtualScene: () => {
      runtime.context.completeRevisionGraphWebviewVirtualSceneCommit({
        sceneKey: 'initial',
        setSceneKey: () => undefined,
        refreshRenderedElementCaches: () => {
          virtualCommitRefreshes += 1;
        },
        applyNodeLayout: () => undefined,
        syncRenderedHighlights: () => undefined
      });
    },
    bindSceneEventHandlers: () => undefined
  });

  assert.equal(sceneLifecycleRefreshes, 0);
  assert.equal(virtualCommitRefreshes, 1);
  assert.equal(sceneLifecycleRefreshes + virtualCommitRefreshes, 1);
});

test('applies revision graph scene geometry through the typed DOM adapter', () => {
  const runtime = createWebviewRuntime();
  const canvas = runtime.elements.get('canvas');
  const sceneLayer = runtime.elements.get('sceneLayer');
  const graphSvg = runtime.elements.get('graphSvg');
  assert.ok(canvas && sceneLayer && graphSvg);
  runtime.context.applyRevisionGraphWebviewSceneGeometry(
    { canvas, sceneLayer, graphSvg },
    900,
    500
  );
  assert.equal(canvas.style.width, '900px');
  assert.equal(canvas.style.height, '500px');
  assert.equal(sceneLayer.style.width, '900px');
  assert.equal(sceneLayer.style.height, '500px');
  assert.equal(graphSvg.getAttribute('viewBox'), '0 0 900 500');
});

test('calculates revision graph responsive canvas size through the typed module', () => {
  const runtime = createWebviewRuntime();
  const size = runtime.context.calculateRevisionGraphWebviewCanvasSize({
    baseWidth: 900,
    baseHeight: 500,
    visibleWidth: 1_200,
    visibleHeight: 600,
    zoom: 2
  });
  assert.deepEqual({ ...size }, { width: 900, height: 500 });
  const expandedSize = runtime.context.calculateRevisionGraphWebviewCanvasSize({
    baseWidth: 900,
    baseHeight: 500,
    visibleWidth: 2_400,
    visibleHeight: 1_500,
    zoom: 1
  });
  assert.deepEqual({ ...expandedSize }, { width: 2_400, height: 1_500 });
  const canvas = runtime.elements.get('canvas');
  assert.ok(canvas);
  runtime.context.applyRevisionGraphWebviewCanvasSize(canvas, expandedSize);
  assert.equal(canvas.style.width, '2400px');
  assert.equal(canvas.style.height, '1500px');
});

test('calculates revision graph scene placement through the typed module', () => {
  const runtime = createWebviewRuntime();
  const placement = runtime.context.calculateRevisionGraphWebviewScenePlacement({
    bounds: { minX: 100, maxX: 300, minY: 50, maxY: 250 },
    headAnchor: { centerX: 250, centerY: 200 },
    canvasWidth: 1_200,
    canvasHeight: 800,
    baseCanvasWidth: 900,
    baseCanvasHeight: 500
  });
  assert.deepEqual({ ...placement }, { offsetX: 300, offsetY: 200 });
  const sceneLayer = runtime.elements.get('sceneLayer');
  assert.ok(sceneLayer);
  runtime.context.applyRevisionGraphWebviewScenePlacement(sceneLayer, placement);
  assert.equal(sceneLayer.style.transform, 'translate(300px, 200px)');
});

test('calculates revision graph node drag bounds through the typed module', () => {
  const runtime = createWebviewRuntime();

  assert.equal(
    runtime.context.calculateRevisionGraphWebviewNodeLeft(100, 50, 80, 300),
    150
  );
  assert.equal(
    runtime.context.calculateRevisionGraphWebviewNodeOffset(100, -200, 80, 300),
    -100
  );
  assert.equal(
    runtime.context.calculateRevisionGraphWebviewNodeDragOffset(10, 10, 30, 2, 100, 80, 300),
    20
  );
  assert.equal(
    runtime.context.calculateRevisionGraphWebviewNodeDragOffset(10, 10, 800, 1, 100, 80, 300),
    120
  );
});

test('synchronizes revision graph remote toolbar through the typed DOM adapter', () => {
  const runtime = createWebviewRuntime();
  const pullButton = runtime.elements.get('pullButton');
  const pushButton = runtime.elements.get('pushButton');
  const pushMenuButton = runtime.elements.get('pushMenuButton');
  const syncButton = runtime.elements.get('syncButton');
  assert.ok(pullButton && pushButton && pushMenuButton && syncButton);

  runtime.context.syncRevisionGraphWebviewRemoteToolbarUi(
    { pullButton, pushButton, pushMenuButton, syncButton },
    false,
    true,
    'origin/main', false, true
  );
  assert.equal(pullButton.disabled, false);
  assert.equal(pushButton.title, 'Push to origin/main');
  assert.equal(pushMenuButton.getAttribute('aria-label'), 'More push options for origin/main');
  assert.equal(syncButton.title, 'Sync with origin/main');

  runtime.context.syncRevisionGraphWebviewRemoteToolbarUi(
    { pullButton, pushButton, pushMenuButton, syncButton },
    true,
    true,
    'origin/main'
  );
  assert.equal(pullButton.disabled, true);
  assert.equal(pushButton.disabled, true);
  assert.equal(pushMenuButton.disabled, true);
  assert.equal(syncButton.disabled, true);
});

test('toolbar publishes the current branch and switches back to push after publication', () => {
  const runtime = createWebviewRuntime();
  const push = runtime.elements.get('pushButton')!;
  const menu = runtime.elements.get('pushMenuButton')!;
  const update = (overrides: Record<string, unknown>) => runtime.context.handleHostMessage({
    type: 'update-state', state: createReadyGraphState(overrides)
  });
  update({ currentHeadUpstreamName: undefined, publishedLocalBranchNames: [] });
  assert.equal(push.disabled, false);
  assert.equal(push.title, 'Publish Branch to Remote');
  assert.equal(push.getAttribute('data-push-action'), 'publish');
  assert.equal(push.getAttribute('aria-label'), 'Publish Branch to Remote');
  assert.equal(menu.hidden, true);
  assert.equal(menu.disabled, true);
  push.listeners.click[0]();
  assert.equal(runtime.postedMessages.at(-1).type, 'publish-branch');
  assert.equal(runtime.postedMessages.at(-1).refName, 'main');
  assert.equal(runtime.postedMessages.at(-1).refKind, 'head');

  update({ remoteNames: ['origin'] });
  assert.equal(push.title, 'Push to origin/main');
  assert.equal(push.getAttribute('data-push-action'), 'push');
  assert.equal(menu.hidden, false);
  assert.equal(menu.disabled, false);
  push.listeners.click[0]();
  assert.deepEqual(runtime.postedMessages.at(-1), { type: 'push-current-head', mode: 'normal', origin: createReadyGraphState().messageOrigin });
  menu.listeners.click[0]({ stopPropagation() {} });
  assert.equal(menu.getAttribute('aria-expanded'), 'true');

  update({ repositoryPath: '/repo/b', currentHeadUpstreamName: 'origin/base', publishedLocalBranchNames: [] });
  assert.equal(push.title, 'Publish Branch to Remote');
  assert.equal(push.getAttribute('data-push-action'), 'publish');
  assert.equal(menu.hidden, true);
  assert.equal(menu.getAttribute('aria-expanded'), 'false');
  push.listeners.click[0]();
  assert.equal(runtime.postedMessages.at(-1).type, 'publish-branch');

  for (const overrides of [
    { currentHeadName: undefined },
    { references: [] },
    { viewMode: 'empty' }
  ]) {
    update(overrides);
    assert.equal(push.disabled, true);
    const count = runtime.postedMessages.length;
    push.listeners.click[0]();
    assert.equal(runtime.postedMessages.length, count);
  }
});

test('primary publish opens Advance Push for a branch without upstream when a remote exists', () => {
  const runtime = createWebviewRuntime();
  const get = (id: string) => runtime.elements.get(id)!;
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({
    currentHeadName: 'main_copy', currentHeadUpstreamName: undefined, currentHeadUpstreamRemote: undefined,
    publishedLocalBranchNames: [], remoteNames: ['lab', 'origin'],
    references: [{ id: 'head', kind: 'head', name: 'main_copy', hash: 'head1' }]
  }) });
  const count = runtime.postedMessages.length;
  get('pushButton').listeners.click[0]();
  assert.equal(runtime.postedMessages.length, count);
  assert.equal(get('advancePush').open, true);
  assert.equal(get('pushLocal').value, 'main_copy');
  assert.equal(get('pushBranch').value, 'main_copy');
  assert.equal(get('pushRemote').value, 'origin');
  assert.equal(get('pushTrack').checked, true);
  assert.equal(get('pushUpstreamWarning').hidden, true);
  assert.equal(get('pushPreview').textContent, 'Upstream: none → origin/main_copy');
  get('pushCancel').listeners.click[0]();
  assert.equal(runtime.postedMessages.length, count);
  get('pushButton').listeners.click[0]();
  get('advancePushForm').listeners.submit[0]({ preventDefault() {} });
  assert.deepEqual(runtime.postedMessages.at(-1), {
    type: 'advance-push', localBranch: 'main_copy', commitHash: 'head1', remote: 'origin',
    remoteBranch: 'main_copy', mode: 'normal', includeTags: false, setUpstream: true,
    origin: createReadyGraphState().messageOrigin
  });
});

test('busy toolbar disables publication without exposing force push', () => {
  const runtime = createWebviewRuntime();
  const pushButton = runtime.elements.get('pushButton')!;
  const pushMenuButton = runtime.elements.get('pushMenuButton')!;
  runtime.context.syncRevisionGraphWebviewRemoteToolbarUi(
    { pushButton, pushMenuButton, pullButton: null, syncButton: null }, true, false, 'upstream', true
  );
  assert.equal(pushButton.disabled, true);
  assert.equal(pushButton.title, 'Publish Branch to Remote');
  assert.equal(pushMenuButton.hidden, true);
  assert.equal(pushMenuButton.disabled, true);
});

test('renders revision graph minimap SVG content through the typed module', () => {
  const runtime = createWebviewRuntime();
  const geometry = {
    getNodeCenterX(hash: string): number {
      return hash === 'head' ? 10 : 30;
    },
    getNodeTop(hash: string): number {
      return hash === 'head' ? 20 : 40;
    },
    getNodeLeft(hash: string): number {
      return hash === 'head' ? 5 : 25;
    },
    getNodeWidth(): number {
      return 12;
    },
    getNodeHeight(hash: string): number {
      return hash === 'head' ? 8 : 10;
    },
    offsetX: 1,
    offsetY: 2
  };
  const content = runtime.context.renderRevisionGraphWebviewMinimapContent(
    [
      { from: 'head', to: 'child' },
      { from: 'head', to: 'missing' }
    ],
    ['head', 'child'],
    new Set(['head', 'child']),
    'head',
    {
      scale: 0.1,
      mapX: (value: number) => value * 2,
      mapY: (value: number) => value * 2
    },
    geometry
  );

  assert.equal(
    content.edgeMarkup,
    '<line class="minimap-edge" x1="22" y1="52" x2="62" y2="94"></line>'
  );
  assert.match(content.nodeMarkup, /<rect class="minimap-node head" x="12" y="44" width="2" height="2" rx="1\.5"><\/rect>/);
  assert.match(content.nodeMarkup, /<rect class="minimap-node" x="52" y="84" width="2" height="2" rx="1\.5"><\/rect>/);
});

test('traces revision graph primary paths through the typed graph module', () => {
  const runtime = createWebviewRuntime();
  const nodes = [
    { hash: 'head', lane: 0, row: 0, defaultLeft: 0 },
    { hash: 'parent', lane: 0, row: 1, defaultLeft: 0 },
    { hash: 'grandparent', lane: 0, row: 2, defaultLeft: 0 },
    { hash: 'alternate', lane: 2, row: 1, defaultLeft: 100 }
  ];
  const edges = [
    { from: 'head', to: 'parent' },
    { from: 'parent', to: 'grandparent' },
    { from: 'head', to: 'alternate' }
  ];
  const topology = runtime.context.createRevisionGraphWebviewTopologyCaches(
    nodes,
    edges,
    'head',
    (edge: { from: string; to: string }) => `${edge.from}->${edge.to}`
  );
  assert.equal(topology.headNodeHash, 'head');
  assert.equal(topology.edgeByKey.get('head->parent'), edges[0]);
  assert.deepEqual(topology.parentMap.get('head'), ['parent', 'alternate']);
  assert.deepEqual(topology.childMap.get('parent'), ['head']);
  assert.equal(topology.headDistanceByHash.get('grandparent'), 2);
  const emptyTopology = runtime.context.createEmptyRevisionGraphWebviewTopologyCaches();
  assert.equal(emptyTopology.headNodeHash, null);
  assert.equal(emptyTopology.edgeByKey.size, 0);
  const context = {
    primaryAncestorNextByHash: {},
    parentMap: topology.parentMap,
    childMap: topology.childMap,
    headDistanceByHash: topology.headDistanceByHash,
    nodesByHash: new Map(nodes.map((node) => [node.hash, node]))
  };

  assert.deepEqual(
    Array.from(runtime.context.getRevisionGraphWebviewPrimaryAncestorPath('head', context)),
    ['head', 'parent', 'grandparent']
  );
  assert.deepEqual(
    Array.from(runtime.context.traceRevisionGraphWebviewPrimaryPath('grandparent', 'descendant', context)),
    ['grandparent', 'parent', 'head']
  );
  assert.deepEqual(
    Array.from(runtime.context.getRevisionGraphWebviewPrimaryAncestorPath('head', {
      ...context,
      primaryAncestorNextByHash: { head: 'alternate' }
    })),
    ['head', 'alternate']
  );
});

function createClassList(classes: Set<string>) {
  return {
    toggle(name: string, enabled: boolean): void {
      if (enabled) {
        classes.add(name);
        return;
      }
      classes.delete(name);
    },
    remove(...names: string[]): void {
      for (const name of names) {
        classes.delete(name);
      }
    }
  };
}

function createRelationshipEdge(fromHash: string, toHash: string, classes: Set<string>) {
  return {
    classList: createClassList(classes),
    getAttribute(name: string): string | null {
      if (name === 'data-edge-from') {
        return fromHash;
      }
      if (name === 'data-edge-to') {
        return toHash;
      }
      return null;
    }
  };
}

function createSelectionElement(referenceId: string, classes: Set<string>) {
  return {
    classList: createClassList(classes),
    getAttribute(name: string): string | null {
      return name === 'data-ref-id' ? referenceId : null;
    }
  };
}

function createReadyGraphState(overrides: Record<string, unknown> = {}) {
  return {
    messageOrigin: { repositoryPath: overrides.repositoryPath ?? '/workspace/repo', contextId: 'test-render' },
    viewMode: 'ready',
    hasRepositories: true,
    repositoryPath: '/workspace/repo',
    currentHeadName: 'main',
    currentHeadUpstreamName: 'origin/main',
    publishedLocalBranchNames: ['main'],
    isWorkspaceDirty: false,
    hasMergeConflicts: false,
    hasConflictedMerge: false,
    projectionOptions: {
      refScope: 'all',
      showTags: true,
      showRemoteBranches: true,
      showStashes: true,
      showCurrentBranchDescendants: false,
      revisionRange: undefined,
      descendantFocus: undefined
    },
    mergeBlockedTargets: [],
    primaryAncestorNextByHash: {},
    scene: {
      nodes: [
        {
          hash: 'head1',
          row: 0,
          refs: [{ name: 'main', kind: 'head' }],
          author: 'Ada',
          date: '2026-04-08',
          subject: 'Bootstrap'
        },
        {
          hash: 'sync1',
          row: 1,
          refs: [{ name: 'sync/generated', kind: 'branch' }],
          author: 'Ada',
          date: '2026-04-09',
          subject: 'Generated sync'
        },
        {
          hash: 'feature1',
          row: 2,
          refs: [{ name: 'feature/demo', kind: 'branch' }],
          author: 'Ada',
          date: '2026-04-10',
          subject: 'Feature work'
        }
      ],
      edges: [
        { from: 'head1', to: 'sync1' },
        { from: 'sync1', to: 'feature1' }
      ],
      laneCount: 2,
      rowCount: 3
    },
    nodeLayouts: [
      { hash: 'head1', lane: 0, row: 0, x: 0, width: 140, height: 40, defaultLeft: 26, defaultTop: 88 },
      { hash: 'sync1', lane: 1, row: 1, x: 180, width: 160, height: 40, defaultLeft: 206, defaultTop: 176 },
      { hash: 'feature1', lane: 1, row: 2, x: 240, width: 160, height: 40, defaultLeft: 266, defaultTop: 264 }
    ],
    references: [
      { id: 'head1::head::main', hash: 'head1', name: 'main', kind: 'head' },
      { id: 'sync1::branch::sync/generated', hash: 'sync1', name: 'sync/generated', kind: 'branch' },
      { id: 'feature1::branch::feature/demo', hash: 'feature1', name: 'feature/demo', kind: 'branch' }
    ],
    sceneLayoutKey: 'head1:0:0|sync1:1:180|feature1:2:240',
    baseCanvasWidth: 900,
    baseCanvasHeight: 500,
    emptyMessage: undefined,
    loading: false,
    loadingLabel: undefined,
    errorMessage: undefined,
    ...overrides
  };
}

function createWebviewRuntime(options: { deferFrames?: boolean; translations?: Record<string, string> } = {}) {
  let nextFrame = 1;
  const frames = new Map<number, (timestamp: number) => void>();

  class MockElement {
    readonly listeners: Record<string, Array<(...args: any[]) => unknown>> = {};
    readonly styleProperties = new Map<string, string>();
    readonly style = {
      width: '',
      height: '',
      left: '',
      top: '',
      transform: '',
      setProperty: (name: string, value: string) => this.styleProperties.set(name, value),
      getPropertyValue: (name: string) => this.styleProperties.get(name) ?? ''
    };
    readonly dataset: Record<string, string> = {};
    readonly classList = {
      add: () => {},
      remove: () => {},
      toggle: () => {},
      contains: () => false
    };
    readonly attributes = new Map<string, string>();
    className = '';
    innerHTML = '';
    hidden = false;
    disabled = false;
    checked = false;
    value = '';
    textContent = '';
    title = '';
    onclick: (() => void) | null = null;
    offsetWidth = 120;
    offsetHeight = 40;
    clientWidth = 1200;
    clientHeight = 800;
    scrollLeft = 0;
    scrollTop = 0;

    readonly children: MockElement[] = [];
    parentElement: MockElement | null = null;
    isConnected = true;
    readonly tagName: string;
    constructor(readonly id: string) { this.tagName = id.toUpperCase(); }
    get tabIndex(): number { return Number(this.attributes.get('tabindex') ?? (['INPUT', 'BUTTON', 'TEXTAREA', 'SELECT'].includes(this.tagName) ? 0 : -1)); }
    set tabIndex(value: number) { this.attributes.set('tabindex', String(value)); }
    matches(selector: string): boolean { return selector === ':disabled' && this.disabled; }
    getClientRects(): unknown[] {
      if (this.hidden || (this.parentElement && this.parentElement.getClientRects().length === 0)) return [];
      return [{}];
    }
    appendChild(child: MockElement): void { child.parentElement = this; this.children.push(child); }
    append(...children: MockElement[]): void { children.forEach((child) => this.appendChild(child)); }
    replaceChildren(...children: MockElement[]): void {
      this.children.forEach((child) => { child.parentElement = null; });
      this.children.length = 0;
      this.append(...children);
    }

    addEventListener(type: string, listener: (...args: any[]) => unknown): void {
      if (!this.listeners[type]) {
        this.listeners[type] = [];
      }
      this.listeners[type].push(listener);
    }

    setAttribute(name: string, value: string): void {
      this.attributes.set(name, value);
    }

    removeAttribute(name: string): void {
      this.attributes.delete(name);
    }

    getAttribute(name: string): string | null {
      return this.attributes.get(name) ?? null;
    }

    contains(node: unknown): boolean {
      return this === node || this.children.some(child => child.contains(node));
    }

    focus(): void {
      (document as any).activeElement = this;
    }

    blur(): void {
      if ((document as any).activeElement === this) {
        (document as any).activeElement = null;
      }
    }

    open = false;
    showModal(): void { this.open = true; }
    close(): void { this.open = false; }
    select(): void {}

    closest(): null {
      return null;
    }

    querySelector(selector: string): MockElement | null {
      return this.querySelectorAll().find((element) => element.tagName === selector.toUpperCase()) ?? null;
    }

    querySelectorAll(selector?: string): MockElement[] {
      const descendants = this.children.flatMap((child) => [child, ...child.querySelectorAll()]);
      return selector === 'button, input, select, textarea, [tabindex]'
        ? descendants.filter((child) => ['INPUT', 'BUTTON', 'TEXTAREA', 'SELECT'].includes(child.tagName) || child.attributes.has('tabindex'))
        : descendants;
    }

    getBoundingClientRect(): { left: number; top: number; width: number; height: number } {
      return {
        left: 0,
        top: 0,
        width: this.clientWidth,
        height: this.clientHeight
      };
    }
  }

  const ids = [
    'viewControls',
    'viewport',
    'canvas',
    'sceneLayer',
    'graphSvg',
    'edgeLayer',
    'nodeLayer',
    'statusCard',
    'statusMessage',
    'statusActionButton',
    'contextMenu',
    'referenceTooltip',
    'graphMinimap',
    'minimapSvg',
    'minimapEdgeLayer',
    'minimapNodeLayer',
    'minimapViewport',
    'minimapZoomOutButton',
    'minimapZoomResetButton',
    'minimapZoomInButton',
    'loadingOverlay',
    'loadingMessage',
    'reloadButton',
    'reloadMenuButton',
    'fetchAllButton',
    'fetchDialog', 'fetchForm', 'fetchClose', 'fetchRemote', 'fetchAllBranches', 'fetchBranch', 'fetchBranches', 'fetchBranchToggle', 'fetchTags', 'fetchTagsState', 'fetchPrune', 'fetchCancel',
    'pullButton',
    'pushButton',
    'advancedPull', 'advancedPullForm', 'advancedPullClose', 'pullRemote', 'pullBranch', 'pullBranches', 'pullBranchToggle', 'pullTags', 'pullTagsState', 'pullPrune', 'pullCancel', 'pullMenuButton',
    'advancePush', 'advancePushForm', 'pushLocal', 'pushBranch', 'pushBranches', 'pushBranchToggle', 'pushRemote',
    'pushKnown', 'pushUnknown', 'pushClear', 'pushTags', 'pushTrack', 'pushPreview', 'pushUpstreamWarning', 'pushCancel', 'advancePushClose',
    'pushMenuButton',
    'syncButton',
    'scopeSelect',
    'layoutSelect',
    'layoutAutomaticOption',
    'viewOptions',
    'viewOptionsButton',
    'viewOptionsMenu',
    'showTagsToggle',
    'showRemoteBranchesToggle',
    'showStashesToggle',
    'showMinimapToggle',
    'flowGovernanceOptions',
    'flowGovernanceEnabledToggle',
    'flowConfigStatus',
    'flowConfigDetails',
    'flowConfigOpenButton',
    'searchButton',
    'searchButtonBadge',
    'searchPanel',
    'searchInput',
    'searchResultBadge',
    'searchPrevButton',
    'searchNextButton',
    'searchCloseButton',
    'rangeFilter',
    'rangeFilterLabel',
    'rangeFilterClearButton',
    'descendantFilter',
    'descendantFilterLabel',
    'descendantFilterClearButton',
    'centerHeadButton',
    'zoomOutButton',
    'zoomResetButton',
    'zoomInButton'
  ] as const;
  const elements = new Map<string, MockElement>(ids.map((id) => [id, new MockElement(id)]));
  elements.get('viewControls')!.clientHeight = 56;
  const documentElement = new MockElement('documentElement');
  const createdElements: MockElement[] = [];
  const document = {
    documentElement,
    body: {
      appendChild() {},
      getAttribute: (name: string) => name === 'data-translations' && options.translations
        ? JSON.stringify(options.translations)
        : null,
      classList: {
        add: () => {},
        remove: () => {},
        toggle: () => {}
      },
      setAttribute: () => {},
      removeAttribute: () => {}
    },
    activeElement: null,
    getElementById(id: string) {
      return elements.get(id) ?? null;
    },
    querySelectorAll() {
      return [];
    },
    createElement(tagName: string) {
      const element = new MockElement(tagName);
      createdElements.push(element);
      return element;
    }
  };
  const windowListeners: Record<string, Array<(...args: any[]) => unknown>> = {};
  const windowObject = {
    setTimeout, clearTimeout,
    addEventListener(type: string, listener: (...args: any[]) => unknown) {
      if (!windowListeners[type]) {
        windowListeners[type] = [];
      }
      windowListeners[type].push(listener);
    }
  };
  const vscodeState: Record<string, unknown> = {};
  const postedMessages: any[] = [];
  const context = {
    console,
    HTMLElement: MockElement,
    window: windowObject,
    document,
    requestAnimationFrame: (callback: (timestamp: number) => void) => {
      if (options.deferFrames) {
        const id = nextFrame++;
        frames.set(id, callback);
        return id;
      }
      callback(0);
      return 1;
    },
    acquireVsCodeApi: () => ({
      postMessage: (message: any) => {
        postedMessages.push(message);
      },
      setState: (value: Record<string, unknown>) => {
        Object.assign(vscodeState, value);
      },
      getState: () => vscodeState
    }),
    setTimeout,
    clearTimeout,
    Map,
    Set
  } as Record<string, unknown>;

  Object.assign(globalThis, context);
  const runtimeModulePath = require.resolve('../revisionGraphRuntime.cjs');
  delete require.cache[runtimeModulePath];
  const runtimeApi = require(runtimeModulePath) as Record<string, any>;

  return {
    activeElement: () => document.activeElement as MockElement | null,
    flushFrames() {
      for (let turn = 0; frames.size && turn < 20; turn++) {
        const pending = [...frames.values()];
        frames.clear();
        pending.forEach(callback => callback(turn));
      }
      assert.equal(frames.size, 0, 'viewport frames must settle');
    },
    context: runtimeApi,
    documentElement,
    createdElements,
    elements,
    postedMessages,
    windowListeners
  };
}

function createCompactBisectRuntime() {
  const runtime = createWebviewRuntime();
  runtime.context.handleHostMessage({ type: 'init-state', state: createReadyGraphState() });
  const state = { id: 'compact-test', version: 1, repositoryPath: '/workspace/repo', status: 'preparing',
    selected: { hash: 'a'.repeat(40), subject: 'Good endpoint' }, original: { hash: 'b'.repeat(40), subject: 'Bad endpoint' },
    swapped: false, candidates: [], history: [], mergeBaseCheck: false, busy: false };
  const banner = runtime.createdElements.find(node => node.className === 'bisect-banner')!;
  const backdrop = runtime.createdElements.find(node => node.className === 'bisect-backdrop')!;
  const button = (key: string, parent = banner) => parent.querySelectorAll().find(node => node.dataset.bisectAction === key);
  const click = (key: string, parent = banner) => {
    const target = button(key, parent); assert.ok(target, key);
    if (!target.disabled) target.listeners.click[0]();
  };
  const send = (extra: Record<string, unknown> = {}) => runtime.context.handleHostMessage({ type: 'bisect-state',
    repositoryPath: state.repositoryPath, state: { ...state, ...extra }, reveal: false });
  send();
  return { runtime, state, banner, backdrop, button, click, send,
    text: () => banner.querySelectorAll().map(node => node.textContent).join(' ') };
}

test('starting a bug search minimizes the dialog and keeps progress and recovery available', () => {
  for (const swapped of [false, true]) {
    const ui = createCompactBisectRuntime();
    assert.equal(ui.backdrop.hidden, false, 'initial confirmation is visible');
    if (swapped) ui.click('swap', ui.backdrop);
    ui.click('start', ui.backdrop);
    assert.equal(ui.runtime.postedMessages.at(-1).action, swapped ? 'start-swapped' : 'start');
    assert.equal(ui.backdrop.hidden, true);
    assert.equal(ui.banner.hidden, false);
    assert.match(ui.text(), /Starting search/);
    assert.doesNotMatch(ui.text(), /ready to start/i);
    ui.send({ status: 'preparing', version: 2, error: 'Resolve changes before starting' });
    assert.match(ui.text(), /Search blocked.*Resolve changes before starting/);
    assert.doesNotMatch(ui.text(), /ready to start/i);
    ui.click('expand');
    assert.equal(ui.backdrop.hidden, false);
    assert.ok(ui.button(swapped ? 'start-swapped:' : 'start:', ui.backdrop), 'retry remains available');
  }
  const ui = createCompactBisectRuntime();
  ui.click('start', ui.backdrop);
  ui.send({ status: 'testing', version: 2, current: ui.state.selected });
  assert.equal(ui.backdrop.hidden, true);
  assert.match(ui.text(), /Step 1.*Test this commit.*aaaaaaa.*Good endpoint/);
  assert.equal(ui.button('good:')?.disabled, false);
  assert.notEqual(ui.runtime.activeElement(), ui.button('good:'));
});

test('compact bisect controls appear only for a current test revision and use Minimize and Expand labels', () => {
  const ui = createCompactBisectRuntime();
  assert.equal(ui.button('hide', ui.backdrop)?.textContent, 'Minimize');
  ui.click('hide', ui.backdrop);
  assert.equal(ui.button('expand')?.textContent, 'Expand');
  assert.equal(ui.button('stop:')?.textContent, 'Cancel');
  assert.equal(ui.button('good:'), undefined);
  ui.send({ status: 'testing' });
  assert.equal(ui.button('good:'), undefined, 'no answer is possible without a current commit');
  ui.send({ status: 'testing', current: ui.state.selected });
  assert.equal(ui.button('good:')?.disabled, false);
  assert.equal(ui.button('bad:')?.disabled, false);
  assert.equal(ui.button('skip:'), undefined, 'skip stays in the expanded dialog');
  assert.match(ui.text(), /Step 1.*aaaaaaa/);
});

test('compact bisect answers bind the displayed question, block duplicate submissions and retain neutral focus on updates', () => {
  const ui = createCompactBisectRuntime();
  ui.send({ status: 'testing', current: ui.state.selected }); ui.click('hide', ui.backdrop);
  const oldAnswer = ui.button('good:')!; oldAnswer.focus();
  ui.click('good:');
  assert.equal(ui.runtime.postedMessages.at(-1).action, 'good');
  assert.equal(ui.runtime.postedMessages.at(-1).version, 1);
  assert.equal(ui.button('good:')?.disabled, true);
  assert.equal(ui.button('bad:')?.disabled, true);
  assert.match(ui.text(), /Updating search/);
  assert.equal(ui.runtime.activeElement(), ui.button('expand'));
  oldAnswer.listeners.click[0]();
  assert.equal(ui.runtime.postedMessages.filter(message => message.type === 'bisect-control').length, 1);
  ui.send({ version: 2, status: 'testing', current: ui.state.original });
  assert.equal(ui.backdrop.hidden, true, 'the next step stays minimized');
  assert.match(ui.text(), /bbbbbbb/);
  oldAnswer.listeners.click[0]();
  assert.equal(ui.runtime.postedMessages.filter(message => message.type === 'bisect-control').length, 1, 'a detached old answer must not classify the new question');
  assert.notEqual(ui.runtime.activeElement(), ui.button('good:'));
  ui.click('bad:');
  assert.equal(ui.runtime.postedMessages.at(-1).action, 'bad');
  assert.equal(ui.runtime.postedMessages.at(-1).version, 2);
});

test('compact bisect shows host progress and bounds long commit subjects', () => {
  const ui = createCompactBisectRuntime();
  ui.click('hide', ui.backdrop);
  ui.send({ busy: true });
  assert.match(ui.text(), /Starting search/);
  assert.doesNotMatch(ui.text(), /ready to start/i);
  const subject = 'Long commit subject '.repeat(20);
  ui.send({ status: 'testing', current: { ...ui.state.selected, subject } });
  assert.match(ui.text(), /Test this commit.*aaaaaaa.*Long commit subject/);
  assert.ok(ui.text().length < 300);
  const label = ui.banner.querySelectorAll().find(node => node.getAttribute('aria-label')?.includes('Test this commit'));
  assert.match(label?.getAttribute('aria-label') ?? '', new RegExp(subject.trim()));
});

test('compact bisect bounds error summaries and keeps full recovery details', () => {
  const ui = createCompactBisectRuntime();
  ui.click('start', ui.backdrop);
  const error = 'Resolve changes before switching revisions. ' + 'details '.repeat(60) + '\nFull diagnostic';
  ui.send({ status: 'testing', current: ui.state.selected, error });
  assert.match(ui.text(), /Search blocked.*Resolve changes before switching revisions/);
  assert.doesNotMatch(ui.text(), /Full diagnostic/);
  assert.ok(ui.text().length < 400, 'compact feedback remains bounded');
  assert.equal(ui.button('good:')?.disabled, true);
  ui.click('expand');
  assert.ok(ui.backdrop.querySelectorAll().some(node => node.textContent === error));
});

test('compact bisect exposes blocking feedback while leaving expanded recovery accessible', () => {
  const ui = createCompactBisectRuntime();
  ui.send({ status: 'testing', current: ui.state.selected }); ui.click('hide', ui.backdrop);
  ui.send({ status: 'testing', current: ui.state.selected, busy: true });
  assert.equal(ui.button('good:')?.disabled, true);
  assert.equal(ui.button('expand')?.disabled, false);
  assert.match(ui.text(), /Updating search/);
  ui.send({ status: 'testing', current: ui.state.selected, error: 'Resolve changes before switching revisions' });
  assert.equal(ui.button('bad:')?.disabled, true);
  assert.match(ui.text(), /Search blocked/);
  ui.click('expand');
  assert.equal(ui.backdrop.hidden, false);
  assert.ok(ui.button('retry:', ui.backdrop));
});

test('compact bisect expands each completed search once after busy state settles and removes the banner at session end', () => {
  for (const status of ['found', 'inconclusive', 'outside']) {
    const ui = createCompactBisectRuntime();
    ui.send({ status: 'testing', current: ui.state.selected }); ui.click('hide', ui.backdrop);
    ui.send({ status, busy: true, candidates: [ui.state.original] });
    assert.equal(ui.backdrop.hidden, true);
    assert.equal(ui.button('good:'), undefined);
    ui.send({ status, candidates: [ui.state.original] });
    assert.equal(ui.backdrop.hidden, false, 'completion opens the result');
    ui.click('hide', ui.backdrop); ui.send({ status, version: 2, candidates: [ui.state.original] });
    assert.equal(ui.backdrop.hidden, true, 'ordinary result updates must not reopen it');
    ui.send({ status: 'testing', version: 3, current: ui.state.selected });
    ui.send({ status, version: 4, candidates: [ui.state.original] });
    assert.equal(ui.backdrop.hidden, false, 'a result after undo is a new completion');
    ui.runtime.context.handleHostMessage({ type: 'bisect-state', repositoryPath: ui.state.repositoryPath, state: null, reveal: false });
    assert.equal(ui.banner.hidden, true);
    assert.equal(ui.backdrop.hidden, true);
  }
});

test('renders a programmatically centered offscreen commit without waiting for native scroll events', () => {
  const runtime = createWebviewRuntime({ deferFrames: true });
  const original = createReadyGraphState();
  const state = createReadyGraphState({ baseCanvasWidth: 20000, baseCanvasHeight: 45000,
    nodeLayouts: original.nodeLayouts.map(node => node.hash === 'feature1'
      ? { ...node, defaultLeft: 16000, defaultTop: 40000 } : node) });
  runtime.context.handleHostMessage({ type: 'init-state', state });
  runtime.flushFrames();
  assert.ok(!runtime.elements.get('nodeLayer')!.innerHTML.includes('data-node-hash="feature1"'));
  runtime.context.centerNodeInViewport('feature1');
  runtime.flushFrames();
  assert.ok(runtime.elements.get('viewport')!.scrollLeft > 10000);
  assert.ok(runtime.elements.get('nodeLayer')!.innerHTML.includes('data-node-hash="feature1"'), 'the new viewport must mount the centered commit without a scroll gesture');
});

test('renders each distant Bisect Commit step after the viewport settles while scroll events are absent', () => {
  const runtime = createWebviewRuntime({ deferFrames: true });
  const original = createReadyGraphState();
  const layouts = original.nodeLayouts.map(node => node.hash === 'head1' ? node : {
    ...node, defaultLeft: node.hash === 'sync1' ? 8000 : 16000, defaultTop: node.hash === 'sync1' ? 20000 : 40000
  });
  const step = (hash: string) => createReadyGraphState({ baseCanvasWidth: 20000, baseCanvasHeight: 45000,
    sceneLayoutKey: hash, nodeLayouts: layouts,
    scene: { ...original.scene, nodes: original.scene.nodes.map(node => node.hash === hash
      ? { ...node, refs: [{ name: 'Bisect Commit', kind: 'bisect' }] } : node) },
    references: [...original.references.filter(ref => ref.hash !== hash), { id: `${hash}::bisect::Bisect Commit`, hash, name: 'Bisect Commit', kind: 'bisect' }]
  });
  for (const hash of ['sync1', 'feature1', 'sync1']) {
    runtime.context.handleHostMessage({ type: 'update-state', state: step(hash) });
    runtime.flushFrames();
    const markup = runtime.elements.get('nodeLayer')!.innerHTML;
    assert.ok(markup.includes(`data-node-hash="${hash}"`), `test revision ${hash} must be mounted after automatic centering`);
    assert.ok(markup.includes('Bisect Commit'));
  }
});

test('keeps the checked-out bisect revision centered through repeated layout updates and preserves manual scrolling on stable updates', () => {
  const runtime = createWebviewRuntime({ deferFrames: true });
  const original = createReadyGraphState();
  const marker = { id: 'feature1::bisect::Bisect Commit', hash: 'feature1', name: 'Bisect Commit', kind: 'bisect' };
  const state = createReadyGraphState({ baseCanvasWidth: 20000, baseCanvasHeight: 45000,
    currentHeadName: undefined,
    nodeLayouts: original.nodeLayouts.map(node => node.hash === marker.hash
      ? { ...node, defaultLeft: 16000, defaultTop: 40000 } : node),
    scene: { ...original.scene, nodes: original.scene.nodes.map(node => node.hash === marker.hash
      ? { ...node, refs: [marker] } : node) },
    references: [...original.references, marker]
  });
  const update = (sceneLayoutKey: string) => runtime.context.handleHostMessage({ type: 'update-state', state: { ...state, sceneLayoutKey } });
  const viewport = runtime.elements.get('viewport')!;
  update('step'); runtime.flushFrames();
  const centered = { left: viewport.scrollLeft, top: viewport.scrollTop };
  assert.ok(centered.left > 10000 && centered.top > 30000);
  for (const key of ['reloaded-layout', 'next-layout']) {
    update(key); runtime.flushFrames();
    assert.deepEqual({ left: viewport.scrollLeft, top: viewport.scrollTop }, centered, 'layout refresh must use the test revision instead of another HEAD reference');
    assert.ok(runtime.elements.get('nodeLayer')!.innerHTML.includes('Bisect Commit'));
  }
  update('pending-layout'); update('latest-layout'); runtime.flushFrames();
  assert.deepEqual({ left: viewport.scrollLeft, top: viewport.scrollTop }, centered);
  viewport.scrollLeft = 8000; viewport.scrollTop = 20000;
  update('latest-layout'); runtime.flushFrames();
  assert.equal(viewport.scrollLeft, 8000, 'ordinary updates must retain manual scrolling');
  assert.equal(viewport.scrollTop, 20000);
});


test('Flow preview summary keeps hierarchy, safe full-name disclosure and a separate live validation region', () => {
  const runtime = createWebviewRuntime();
  const root = runtime.context.createRevisionGraphFlowPreviewElement('summaryTest');
  const [header, nameRow, meta, toggle, details] = root.children;
  const [label, status] = header.children;
  const nameBox = nameRow.children[1];
  const name = nameBox.children[0];
  const [context, effects] = meta.children;
  const summary = { branchName: 'hotfix/' + 'long-name-'.repeat(30) + '<img>', context: 'From: main',
    effects: 'Creates locally. Publication is optional.', validation: 'No conflicts in known branches', validationState: 'valid', details: 'Rechecked on submission.' };
  runtime.context.renderRevisionGraphFlowPreview(root, { status: 'ready', text: 'legacy', summary });
  assert.equal(label.textContent, 'New branch');
  assert.equal(name.textContent, summary.branchName);
  assert.equal(nameBox.dataset.empty, 'false');
  assert.equal(name.innerHTML, '');
  assert.equal(context.textContent, summary.context);
  assert.equal(effects.textContent, summary.effects);
  assert.equal(root.getAttribute('aria-live'), null);
  assert.equal(root.dataset.state, 'valid');
  assert.equal(status.getAttribute('role'), 'status');
  assert.equal(status.textContent, summary.validation);
  assert.equal(details.hidden, true);
  toggle.listeners.click[0]();
  assert.equal(details.hidden, false);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.ok(details.textContent.includes(summary.branchName));
  runtime.context.setRevisionGraphFlowPreviewPending(root, true);
  assert.equal(name.textContent, summary.branchName);
  assert.equal(status.textContent, 'Checking updated name…');
  assert.equal(status.dataset.state, 'neutral');
  assert.equal(root.dataset.state, 'neutral');
  runtime.context.renderRevisionGraphFlowPreview(root, { status: 'unavailable', text: 'legacy', summary: { ...summary, validation: 'Branch already exists.', validationState: 'invalid' } });
  assert.equal(status.dataset.state, 'invalid');
  assert.equal(root.dataset.state, 'invalid');
  assert.equal(status.getAttribute('aria-busy'), 'false');
  assert.equal(details.hidden, false, 'updates preserve explicit expansion');
  runtime.context.setRevisionGraphFlowPreviewPending(root, false);
  assert.equal(nameBox.dataset.empty, 'true');
  assert.equal(details.hidden, true);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
});


test('Flow preview retries unavailable responses without editing and clears retries on close or repository switch', () => {
  const runtime = createWebviewRuntime();
  const timers = new Map<number, () => void>();
  let timerId = 0;
  const windowMock = (globalThis as any).window;
  windowMock.setTimeout = (callback: () => void) => { timers.set(++timerId, callback); return timerId; };
  windowMock.clearTimeout = (id: number) => timers.delete(id);
  const flush = () => { const callbacks = [...timers.values()]; timers.clear(); callbacks.forEach((callback) => callback()); };
  let repositoryPath = '/repo/a';
  const messages: any[] = [];
  const preview = runtime.context.createRevisionGraphFlowPreviewController(() => repositoryPath, (message: unknown) => messages.push(message));
  const root = runtime.context.createRevisionGraphFlowPreviewElement('retryPreview');
  const retry = root.children.at(-1);
  const action = { type: 'start-flow-branch', branchKind: 'release', sourceRefName: 'main', name: '2.0' };
  const fail = () => preview.receive({ ...messages.at(-1), type: 'flow-form-preview', status: 'unavailable', text: 'Reload the graph' });
  preview.update(action, root); flush(); fail();
  assert.equal(retry.hidden, false);
  retry.onclick();
  assert.equal(retry.hidden, true);
  flush();
  assert.equal(messages.length, 2);
  assert.deepEqual(messages[1].action, action);
  assert.notEqual(messages[1].requestId, messages[0].requestId);
  preview.receive({ ...messages[0], type: 'flow-form-preview', status: 'unavailable', text: 'Old reply' });
  assert.equal(retry.hidden, true);
  fail();
  repositoryPath = '/repo/b';
  retry.onclick(); flush();
  assert.equal(messages.length, 2);
  preview.reset();
  assert.equal(retry.hidden, true);
  assert.equal(retry.onclick, null);
  preview.update(action, root); flush();
  preview.receive({ ...messages.at(-1), type: 'flow-form-preview', status: 'unavailable', text: 'Invalid name', summary: {
    branchName: 'Invalid', context: 'From main', effects: 'Create locally', validation: 'Fix name', validationState: 'invalid', details: 'Pattern'
  } });
  assert.equal(retry.hidden, true, 'name validation requires correction rather than retry');
});

test('deferred graph actions retain the render origin from the click before the next animation frame', () => {
  const runtime = createWebviewRuntime({ deferFrames: true });
  const original = createReadyGraphState();
  runtime.context.handleHostMessage({ type: 'init-state', state: original });
  runtime.flushFrames();
  const select = runtime.elements.get('layoutSelect')!;
  select.value = 'fast-two-layer';
  select.listeners.change[0]();
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({
    messageOrigin: { repositoryPath: '/workspace/repo', contextId: 'replacement-render' }
  }) });
  runtime.flushFrames();
  const message = runtime.postedMessages.filter(message => message.type === 'set-projection-options').at(-1);
  assert.deepEqual(message.origin, original.messageOrigin);
});

test('single graph targets expose historical file opening in the inspection menu', () => {
  const runtime = createWebviewRuntime();
  for (const kind of ['head', 'branch', 'remote', 'tag', 'commit']) {
    const target = createContextMenuTarget(kind, 'example');
    const plan = createContextMenuPlan(runtime, target);
    assert.ok(plan.items.some((item: { action: string; label: string; section: string }) =>
      item.action === 'open-file-at-revision' && item.label === 'Open File at Revision…' && item.section === 'Inspect'));
  }
});

test('Advance Push reviews one branch and configured remotes, resets options and discards stale dialogs', () => {
  const runtime = createWebviewRuntime();
  const get = (id: string) => runtime.elements.get(id)!;
  const update = (repositoryPath: string) => runtime.context.handleHostMessage({ type: 'update-state',
    state: createReadyGraphState({ repositoryPath, remoteNames: ['lab', 'origin'],
      currentHeadUpstreamName: 'origin/base', publishedLocalBranchNames: [] }) });
  const open = () => {
    get('pushMenuButton').listeners.click[0]({ stopPropagation() {} });
    const menu = runtime.createdElements.find(item => item.className.includes('push-mode-menu'))!;
    assert.deepEqual(menu.children.map(item => item.textContent), ['Advance Push...']);
    menu.children[0].listeners.click[0]({ stopPropagation() {} });
    assert.equal(get('advancePush').open, true);
  };
  update('/workspace/repo');
  open();
  assert.equal(get('pushLocal').value, 'main');
  assert.equal(get('pushBranch').value, 'main');
  assert.deepEqual(get('pushRemote').children.map(item => item.value), ['lab', 'origin']);
  assert.equal(get('pushRemote').value, 'origin');
  assert.equal(get('pushPreview').textContent, 'Upstream: origin/base → origin/main');
  assert.equal(get('pushTrack').checked, true);
  get('pushUnknown').checked = get('pushTags').checked = true;
  const count = runtime.postedMessages.length;
  get('pushCancel').listeners.click[0]();
  assert.equal(runtime.postedMessages.length, count);
  open();
  assert.equal(get('pushUnknown').checked || get('pushTags').checked || get('pushKnown').checked, false);
  get('pushBranch').value = 'review/main';
  get('pushRemote').value = 'lab';
  get('pushTrack').checked = false;
  get('pushKnown').checked = get('pushTags').checked = true;
  get('advancePushForm').listeners.submit[0]({ preventDefault() {} });
  assert.deepEqual(runtime.postedMessages.at(-1), { type: 'advance-push', localBranch: 'main', commitHash: 'head1',
    remote: 'lab', remoteBranch: 'review/main', mode: 'force-with-lease', includeTags: true,
    setUpstream: false, origin: createReadyGraphState().messageOrigin });
  open();
  update('/other');
  assert.equal(get('advancePush').open, false);

  const untracked = createReadyGraphState({ remoteNames: ['lab'], currentHeadUpstreamName: undefined, publishedLocalBranchNames: [] });
  runtime.context.handleHostMessage({ type: 'update-state', state: untracked });
  open();
  runtime.context.handleHostMessage({ type: 'update-repository-status', status: { ...untracked, isWorkspaceDirty: true } });
  assert.equal(get('advancePush').open, true);
  get('pushUnknown').checked = true;
  get('pushClear').listeners.click[0]();
  get('advancePushForm').listeners.submit[0]({ preventDefault() {} });
  assert.equal(runtime.postedMessages.at(-1).mode, 'normal');
  assert.equal(runtime.postedMessages.at(-1).remote, 'lab');

  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({ remoteNames: ['origin'] }) });
  get('pushMenuButton').listeners.click[0]({ stopPropagation() {} });
  const menu = runtime.createdElements.find(item => item.className.includes('push-mode-menu'))!;
  assert.deepEqual(menu.children.map(item => item.textContent),
    ['Advance Push...']);
});

test('Advance Push localizes the menu and the upstream preview', () => {
  const runtime = createWebviewRuntime({ translations: {
    'Advance Push...': 'Push avançado...',
    'none': 'nenhum',
    'Upstream: {0} → {1}': 'Rastreamento: {0} → {1}',
    'Upstream: {0}': 'Rastreamento: {0}'
  } });
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({
    remoteNames: ['origin'], currentHeadUpstreamName: undefined, publishedLocalBranchNames: []
  }) });
  runtime.elements.get('pushMenuButton')!.listeners.click[0]({ stopPropagation() {} });
  const menu = runtime.createdElements.find(item => item.className.includes('push-mode-menu'))!;
  assert.equal(menu.children[0].textContent, 'Push avançado...');
  menu.children[0].listeners.click[0]({ stopPropagation() {} });
  assert.equal(runtime.elements.get('pushPreview')!.textContent, 'Rastreamento: nenhum → origin/main');
});

test('primary Push reviews a mismatched upstream without sending a push', () => {
  const runtime = createWebviewRuntime();
  const get = (id: string) => runtime.elements.get(id)!;
  const update = (overrides: Record<string, unknown>) => runtime.context.handleHostMessage({
    type: 'update-state', state: createReadyGraphState(overrides)
  });
  update({ currentHeadUpstreamName: 'team/origin/base', currentHeadUpstreamRemote: 'team/origin',
    publishedLocalBranchNames: [], remoteNames: ['team', 'team/origin'] });
  assert.equal(get('pushButton').getAttribute('data-push-action'), 'push');
  const count = runtime.postedMessages.length;
  get('pushButton').listeners.click[0]();
  assert.equal(runtime.postedMessages.length, count);
  assert.equal(get('advancePush').open, true);
  assert.equal(get('pushUpstreamWarning').hidden, false);
  assert.match(get('pushUpstreamWarning').textContent, /main.*team\/origin\/base/);
  assert.equal(get('pushRemote').value, 'team/origin');
  assert.equal(get('pushBranch').value, 'main');
  assert.equal(get('pushPreview').textContent, 'Upstream: team/origin/base → team/origin/main');
  get('pushCancel').listeners.click[0]();
  assert.equal(runtime.postedMessages.length, count);
  get('pushMenuButton').listeners.click[0]({ stopPropagation() {} });
  runtime.createdElements.find(item => item.className.includes('push-mode-menu'))!
    .children[0].listeners.click[0]({ stopPropagation() {} });
  assert.equal(get('pushUpstreamWarning').hidden, true);
  get('pushBranch').value = 'base';
  get('advancePushForm').listeners.submit[0]({ preventDefault() {} });
  assert.equal(runtime.postedMessages.at(-1).remoteBranch, 'base');
});

test('Fetch selects all branches by default and supports a specific branch without a local HEAD', () => {
  const runtime = createWebviewRuntime();
  const get = (id: string) => runtime.elements.get(id)!;
  const state = createReadyGraphState({ currentHeadName: undefined, currentHeadUpstreamName: undefined,
    references: [], remoteNames: ['origin', 'lab'], remoteBranches: ['origin/main', 'origin/topic', 'lab/other'] });
  runtime.context.handleHostMessage({ type: 'update-state', state });
  const count = runtime.postedMessages.length;
  get('fetchAllButton').listeners.click[0]();
  assert.equal(get('fetchDialog').open, true);
  assert.equal(get('fetchAllBranches').checked, true);
  assert.equal(get('fetchBranch').disabled, true);
  assert.equal(get('fetchPrune').checked, true);
  get('fetchCancel').listeners.click[0]();
  assert.equal(runtime.postedMessages.length, count);
  get('fetchAllButton').listeners.click[0]();
  get('fetchForm').listeners.submit[0]({ preventDefault() {} });
  assert.deepEqual(runtime.postedMessages.at(-1), { type: 'fetch-selected', remote: 'origin', remoteBranch: undefined,
    tags: 'default', prune: true, origin: state.messageOrigin });
  get('fetchAllButton').listeners.click[0]();
  get('fetchAllBranches').checked = false; get('fetchAllBranches').listeners.change[0]();
  get('fetchBranchToggle').listeners.click[0]();
  assert.deepEqual(get('fetchBranches').children.map(item => item.textContent), ['main', 'topic']);
  get('fetchBranches').children[1].listeners.click[0]();
  get('fetchTags').listeners.click[0]();
  get('fetchPrune').checked = false;
  get('fetchForm').listeners.submit[0]({ preventDefault() {} });
  assert.deepEqual(runtime.postedMessages.at(-1), { type: 'fetch-selected', remote: 'origin', remoteBranch: 'topic',
    tags: 'all', prune: false, origin: state.messageOrigin });
});

test('Advanced Pull cycles tag selection and submits the selected remote branch', () => {
  const runtime = createWebviewRuntime();
  const get = (id: string) => runtime.elements.get(id)!;
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({ remoteNames: ['origin', 'lab'], remoteBranches: ['origin/base', 'origin/hidden', 'lab/topic'],
    currentHeadUpstreamName: 'origin/base', publishedLocalBranchNames: [] }) });
  get('pullMenuButton').listeners.click[0]({ stopPropagation() {} });
  const pullMenu = runtime.createdElements.find(item => item.className.includes('pull-mode-menu'))!;
  assert.deepEqual(pullMenu.children.map(item => item.textContent), ['Advanced Pull...']);
  assert.equal(get('advancedPull').open, false);
  assert.equal(get('pullMenuButton').getAttribute('aria-expanded'), 'true');
  pullMenu.children[0].listeners.click[0]({ stopPropagation() {} });
  assert.equal(get('pullMenuButton').getAttribute('aria-expanded'), 'false');
  assert.equal(get('advancedPull').open, true);
  assert.equal(get('pullBranch').value, 'base');
  get('pullBranchToggle').listeners.click[0]();
  assert.deepEqual(get('pullBranches').children.map(item => item.textContent), ['base', 'hidden']);
  assert.equal(get('pullBranch').getAttribute('aria-expanded'), 'true');
  get('pullBranch').listeners.keydown[0]({ key: 'ArrowDown', preventDefault() {}, stopPropagation() {} });
  assert.equal(get('pullBranch').getAttribute('aria-activedescendant'), 'pullBranchesOption0');
  assert.equal(get('pullTagsState').textContent, '(Default: Git configuration)');
  get('pullTags').listeners.click[0]();
  assert.equal(get('pullTagsState').textContent, '(All tags)');
  get('pullTags').listeners.click[0]();
  assert.equal(get('pullTagsState').textContent, '(No tags)');
  get('pullTags').listeners.click[0]();
  assert.equal(get('pullTagsState').textContent, '(Default: Git configuration)');
  get('pullTags').listeners.click[0]();
  get('pullBranches').children[1].listeners.click[0]();
  assert.equal(get('pullBranch').value, 'hidden');
  get('pullRemote').value = 'lab'; get('pullRemote').listeners.change[0]();
  get('pullBranchToggle').listeners.click[0]();
  assert.deepEqual(get('pullBranches').children.map(item => item.textContent), ['topic']);
  get('pullBranch').value = 'feature/new'; get('pullPrune').checked = true;
  get('pullBranch').listeners.input[0]();
  assert.equal(get('pullBranches').hidden, true);
  get('advancedPullForm').listeners.submit[0]({ preventDefault() {} });
  assert.deepEqual(runtime.postedMessages.at(-1), { type: 'advanced-pull', localBranch: 'main', commitHash: 'head1',
    remote: 'lab', remoteBranch: 'feature/new', tags: 'all', prune: true, origin: createReadyGraphState().messageOrigin });
});

test('Advance Push and Advanced Pull share remote branch choices and editable keyboard navigation', () => {
  const runtime = createWebviewRuntime();
  const get = (id: string) => runtime.elements.get(id)!;
  runtime.context.handleHostMessage({ type: 'update-state', state: createReadyGraphState({
    remoteNames: ['origin', 'lab'], remoteBranches: ['origin/main', 'origin/review', 'lab/other', 'lab/HEAD'],
    currentHeadUpstreamName: 'origin/main', publishedLocalBranchNames: ['main']
  }) });
  get('pullMenuButton').listeners.click[0]({ stopPropagation() {} });
  runtime.createdElements.find(item => item.className.includes('pull-mode-menu'))!
    .children[0].listeners.click[0]({ stopPropagation() {} });
  get('pullBranchToggle').listeners.click[0]();
  const pullOptions = get('pullBranches').children.map(item => item.textContent);
  get('pullCancel').listeners.click[0]();
  get('pushMenuButton').listeners.click[0]({ stopPropagation() {} });
  const menu = runtime.createdElements.find(item => item.className.includes('push-mode-menu'))!;
  menu.children[0].listeners.click[0]({ stopPropagation() {} });
  get('pushBranchToggle').listeners.click[0]();
  assert.deepEqual(get('pushBranches').children.map(item => item.textContent), pullOptions);
  assert.deepEqual(pullOptions, ['main', 'review']);
  get('pushBranch').value = 'rev';
  get('pushBranch').listeners.input[0]();
  assert.deepEqual(get('pushBranches').children.map(item => item.textContent), ['review']);
  const event = (key: string) => ({ key, preventDefault() {}, stopPropagation() {} });
  get('pushBranch').listeners.keydown[0](event('ArrowDown'));
  get('pushBranch').listeners.keydown[0](event('Enter'));
  assert.equal(get('pushBranch').value, 'review');
  assert.equal(get('pushPreview').textContent, 'Upstream: origin/main → origin/review');
  get('pushRemote').value = 'lab'; get('pushRemote').listeners.change[0]();
  get('pushBranchToggle').listeners.click[0]();
  assert.deepEqual(get('pushBranches').children.map(item => item.textContent), ['other']);
  get('pushBranch').value = 'custom/name'; get('pushBranch').listeners.input[0]();
  assert.equal(get('pushBranches').hidden, true);
  get('advancePushForm').listeners.submit[0]({ preventDefault() {} });
  assert.equal(runtime.postedMessages.at(-1).remoteBranch, 'custom/name');
});
