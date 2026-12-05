import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { renderCompareResultsWebviewHtml } from '../src/compareResultsWebview';
import { createCompareResultsWebviewState } from '../src/compareResults/viewState';
import { createBranch, createChange, createRepository } from './fakes';
import { RefType } from '../src/git';

test('Save Patch sends one comparison-wide action despite filters and selected rows', () => {
  const view = createReviewWebview(); const state = reviewState();
  view.update(state); view.review('src/a', 'modified', ['src/a.ts']);
  view.element('savePatchButton').listeners.click[0]();
  view.element('savePatchButton').listeners.click[0]();
  assert.deepEqual(JSON.parse(JSON.stringify(view.messages)), [{ type: 'savePatch', origin: state.messageOrigin }]);
  assert.equal(view.element('savePatchButton').disabled, true);
});

test('patch scope remains explicit regardless of filters, selection and progress', () => {
  const view = createReviewWebview();
  const state = reviewState();
  const scope = view.element('patchScopeNote');
  const button = view.element('savePatchButton');
  view.update(state);
  assert.equal(scope.hidden, false);
  view.review('src/a', 'modified', ['src/a.ts']);
  assert.equal(scope.hidden, false);
  button.listeners.click[0]();
  assert.equal(scope.hidden, false);
  view.update(reviewState({ kind: 'loading', items: [] }));
  assert.equal(scope.hidden, true);
  view.update(reviewState({ kind: 'empty', items: [] }));
  assert.equal(scope.hidden, true);
});

test('Compare Results retains filters and selection through briefing progress, result and cancellation', () => {
  const view = createReviewWebview();
  const state = reviewState();
  view.update(state);
  view.review('src/', 'modified', ['src/a.ts', 'src/b.ts']);
  for (const briefing of [{ kind: 'loading' }, { kind: 'ready', content: 'Review notes' }, { kind: 'idle' }]) {
    view.update({ ...state, briefing });
    assert.deepEqual(view.snapshot(), { query: 'src/', status: 'modified', selected: ['src/a.ts', 'src/b.ts'], anchor: 'src/b.ts' });
  }
});

test('new comparisons reset review context even with identical labels and paths', () => {
  for (const comparisonId of ['repo-a/session-2', 'repo-b/session-1', undefined, '', 42]) {
    const view = createReviewWebview();
    view.update(reviewState());
    view.review('src/', 'modified', ['src/a.ts']);
    view.update(reviewState({ comparisonId }));
    assert.deepEqual(view.snapshot(), { query: '', status: 'all', selected: [] });
  }
});

test('loading and empty results clear prior filters and selection', () => {
  for (const kind of ['loading', 'empty']) {
    const view = createReviewWebview();
    view.update(reviewState());
    view.review('src/', 'modified', ['src/a.ts']);
    view.update(reviewState({ kind, items: [] }));
    assert.deepEqual(view.snapshot(), { query: '', status: 'all', selected: [] });
  }
});

test('refresh drops removed or changed IDs and reconciles the selection anchor', () => {
  const view = createReviewWebview();
  const state = reviewState();
  view.update(state);
  view.review('src/', 'modified', ['src/a.ts', 'src/b.ts']);
  view.update({ ...state, items: [state.items[0], state.items[2]] });
  assert.deepEqual(view.snapshot(), { query: 'src/', status: 'modified', selected: ['src/a.ts'], anchor: 'src/a.ts' });
  view.update({ ...state, items: [{ ...state.items[0], id: 'src/a.ts::Added', status: 'Added' }] });
  assert.deepEqual(view.snapshot(), { query: 'src/', status: 'modified', selected: [] });
  assert.match(view.element('statusFilters').innerHTML, /data-status-filter="modified"[^>]*data-active="true"/);
  assert.match(view.element('statusFilters').innerHTML, /Modified.*?0/);
  assert.match(view.element('content').innerHTML, /No files match the active filters/);
  view.element('statusFilters').listeners.click[0]({ target: { closest: () => ({ getAttribute: () => 'all' }) } });
  assert.equal(view.element('content').rows.length, 1);
  assert.equal(view.snapshot().query, 'src/');
});

test('one file is initially selected but a refresh does not select a replacement', () => {
  const view = createReviewWebview();
  const state = reviewState();
  view.update({ ...state, items: [state.items[0]] });
  assert.deepEqual(view.snapshot(), { query: '', status: 'all', selected: ['src/a.ts'], anchor: 'src/a.ts' });
  view.update({ ...state, items: [state.items[1]] });
  assert.deepEqual(view.snapshot(), { query: '', status: 'all', selected: [] });
});

test('zero text matches retain the query and the clear control returns focus', () => {
  const view = createReviewWebview();
  const state = reviewState();
  view.update(state);
  view.review('missing-file', 'all', []);
  view.update(state);
  assert.equal(view.snapshot().query, 'missing-file');
  assert.equal(view.element('clearSearchButton').disabled, false);
  assert.match(view.element('content').innerHTML, /No files match the active filters/);
  view.element('clearSearchButton').listeners.click[0]();
  assert.equal(view.element('content').rows.length, 3);
  assert.equal(view.document.activeElement, view.element('searchInput'));
});

test('same comparison restores file focus and falls back to search when that file disappears', () => {
  const view = createReviewWebview();
  const state = reviewState();
  view.update(state);
  const originalRow = view.element('content').rows[0];
  originalRow.focus();
  view.update(state);
  assert.notEqual(view.document.activeElement, originalRow);
  assert.equal(view.document.activeElement.getAttribute('data-item-id'), 'src/a.ts');
  view.update({ ...state, items: state.items.slice(1) });
  assert.equal(view.document.activeElement, view.element('searchInput'));
  for (const id of ['searchInput', 'briefingButton']) {
    view.element(id).focus();
    view.update(state);
    assert.equal(view.document.activeElement, view.element(id));
  }
});

test('refresh closes stale menus and dispatches actions only for current selected IDs', () => {
  const view = createReviewWebview();
  const state = reviewState();
  view.update(state);
  view.review('src/', 'modified', ['src/a.ts', 'src/b.ts']);
  function openMenu() {
    view.element('content').listeners.contextmenu[0]({ target: view.element('content').rows[0],
      preventDefault() {}, clientX: 20, clientY: 20 });
  }
  function copy() {
    view.element('contextMenu').listeners.click[0]({ target: { closest: () => ({ getAttribute: () => 'copyFileName' }) } });
  }
  openMenu();
  assert.equal(view.element('contextMenu').hidden, false);
  view.update({ ...state, items: [state.items[0], state.items[2]] });
  assert.equal(view.element('contextMenu').hidden, true);
  copy();
  assert.equal(view.messages.length, 0);
  openMenu();
  copy();
  assert.deepEqual(JSON.parse(JSON.stringify(view.messages)), [{ type: 'copyFileName', itemIds: ['src/a.ts'], origin: state.messageOrigin }]);
});

test('briefing generation and cancellation keep review context and send the existing actions', () => {
  const view = createReviewWebview();
  const state = reviewState();
  view.update(state);
  view.review('src/', 'modified', ['src/a.ts']);
  view.element('briefingButton').listeners.click[0]();
  view.update({ ...state, briefing: { kind: 'loading' } });
  view.element('briefingButton').listeners.click[0]();
  view.update({ ...state, briefing: { kind: 'idle' } });
  assert.deepEqual(JSON.parse(JSON.stringify(view.messages)), [{ type: 'generateBriefing', origin: state.messageOrigin }, { type: 'cancelBriefing', origin: state.messageOrigin }]);
  assert.deepEqual(view.snapshot(), { query: 'src/', status: 'modified', selected: ['src/a.ts'], anchor: 'src/a.ts' });
});

test('AI briefings render Markdown and leave HTML and links as text', () => {
  const view = createReviewWebview();
  const state = reviewState();
  view.update({ ...state, briefing: { kind: 'ready', content: [
    '**Resumo**',
    'Dois arquivos alterados.',
    '',
    '## Principais alterações',
    '1. **Cargo.lock**: Removido `egui_demo_lib`.',
    '2. **Cargo.toml**: Atualizadas as dependências.',
    '',
    '<img src="https://example.invalid/photo"> [referência](https://example.invalid)'
  ].join('\n') } });

  const body = view.element('briefingBody');
  const [summary, heading, changes, literal] = body.childNodes;
  assert.equal(summary.tagName, 'p');
  assert.equal(summary.childNodes[0].tagName, 'strong');
  assert.deepEqual(summary.childNodes[0].childNodes, ['Resumo']);
  assert.equal(heading.tagName, 'h2');
  assert.equal(changes.tagName, 'ol');
  assert.equal(changes.childNodes.length, 2);
  const firstChange = changes.childNodes[0];
  assert.equal(firstChange.tagName, 'li');
  assert.deepEqual(firstChange.childNodes[0].childNodes, ['Cargo.lock']);
  assert.equal(firstChange.childNodes[2].tagName, 'code');
  assert.deepEqual(firstChange.childNodes[2].childNodes, ['egui_demo_lib']);
  assert.deepEqual(literal.childNodes, ['<img src="https://example.invalid/photo"> [referência](https://example.invalid)']);
  assert.equal(body.innerHTML, '');

  view.update({ ...state, briefing: { kind: 'loading' } });
  assert.equal(body.textContent, 'Generating briefing...');
  assert.deepEqual(body.childNodes, []);
  view.update(state);
  assert.equal(body.textContent, '');
});

test('briefing code blocks preserve indentation and markup across line endings', () => {
  const view = createReviewWebview();
  view.update(reviewState({ briefing: { kind: 'ready', content: [
    '- A primeira alteração',
    '- A segunda alteração',
    '',
    '```text',
    '  **verbatim**',
    '</code>',
    '```'
  ].join('\r\n') } }));

  const [list, block] = view.element('briefingBody').childNodes;
  assert.equal(list.tagName, 'ul');
  assert.equal(list.childNodes.length, 2);
  assert.equal(block.tagName, 'pre');
  assert.equal(block.childNodes[0].tagName, 'code');
  assert.deepEqual(block.childNodes[0].childNodes, ['  **verbatim**\n</code>']);
});

test('Compare Results hides Revert for comparisons between references', () => {
  const view = createReviewWebview();
  for (const leftRef of ['feature', 'HEAD~1', 'refs/tags/release']) {
    const state = reviewState();
    view.update({ ...state, items: [{ ...state.items[0], worktreeRef: undefined, leftRef, rightRef: 'HEAD', canRevert: false }] });
    view.element('content').listeners.contextmenu[0]({ target: view.element('content').rows[0],
      preventDefault() {}, clientX: 20, clientY: 20 });
    assert.doesNotMatch(view.element('contextMenu').innerHTML, /data-menu-action="revert"/);
  }
});

test('reported tag-to-worktree comparison projects and renders Revert while workspace is on main', () => {
  const view = createReviewWebview();
  const repository = createRepository({ root: '/repo', head: createBranch({ name: 'main', type: RefType.Head }) });
  const state = createCompareResultsWebviewState({ kind: 'worktree', repository,
    target: { refName: 'v22.3.0-next.2', label: 'v22.3.0-next.2' },
    changes: [createChange({ uriPath: '/repo/engine.rs' })] });
  assert.equal(state.items[0].canRevert, true);
  view.update(state);
  view.element('content').listeners.contextmenu[0]({ target: view.element('content').rows[0],
    preventDefault() {}, clientX: 20, clientY: 20 });
  assert.match(view.element('contextMenu').innerHTML, /data-menu-action="revert">Revert<\/button>/);
});

test('Compare Results renders the eligible single-file action as Revert', () => {
  const view = createReviewWebview();
  const state = reviewState();
  view.update({ ...state, items: [{ ...state.items[0], canRevert: true }] });
  view.element('content').listeners.contextmenu[0]({ target: view.element('content').rows[0],
    preventDefault() {}, clientX: 20, clientY: 20 });
  assert.match(view.element('contextMenu').innerHTML, /data-menu-action="revert">Revert<\/button>/);
  assert.doesNotMatch(view.element('contextMenu').innerHTML, /Revert to this/);
});

function reviewState(overrides: Record<string, unknown> = {}) {
  return { messageOrigin: { repositoryPath: '/repo', contextId: 'repo-a/session-1' }, kind: 'results', comparisonId: 'repo-a/session-1', sourceLabel: 'main', targetLabel: 'Worktree',
    canOpenUnifiedDiff: true, canGenerateBriefing: true, briefing: { kind: 'idle' }, items: [
      { id: 'src/a.ts', path: 'src/a.ts', name: 'a.ts', directory: 'src', fullPath: '/repo/src/a.ts', status: 'Modified', worktreeRef: 'main' },
      { id: 'src/b.ts', path: 'src/b.ts', name: 'b.ts', directory: 'src', fullPath: '/repo/src/b.ts', status: 'Modified', worktreeRef: 'main' },
      { id: 'docs/readme.md', path: 'docs/readme.md', name: 'readme.md', directory: 'docs', fullPath: '/repo/docs/readme.md', status: 'Added', worktreeRef: 'main' }
    ], ...overrides };
}

function createReviewWebview() {
  const elements = new Map<string, any>();
  const messages: any[] = [];
  const windowListeners: Record<string, Array<(event: any) => void>> = {};
  const document: any = { activeElement: null, getElementById: (id: string) => element(id),
    createElement: (tagName: string) => element(`element-${nodeSequence++}`, tagName) };
  let rowSequence = 0;
  let nodeSequence = 0;
  function element(id: string, tagName?: string): any {
    if (elements.has(id)) return elements.get(id);
    let html = '';
    let text = '';
    const node: any = { id, tagName, value: '', childNodes: [], dataset: {}, attributes: {}, hidden: false,
      style: {}, rows: [], listeners: {}, disabled: false,
      append(...children: unknown[]) { this.childNodes.push(...children); },
      replaceChildren(...children: unknown[]) { text = ''; this.childNodes = children; },
      get textContent() { return text; },
      set textContent(value: string) { text = value; this.childNodes = []; },
      setAttribute(name: string, value: string) { this.attributes[name] = value; },
      getAttribute(name: string) { return this.attributes[name] ?? null; },
      toggleAttribute() {},
      addEventListener(name: string, callback: (event: any) => void) { (this.listeners[name] ??= []).push(callback); },
      focus() { document.activeElement = this; },
      closest(selector: string) { return selector.includes('data-item-id') && this.attributes['data-item-id'] ? this : null; },
      querySelectorAll() { return this.rows; },
      querySelector() { return null; },
      getBoundingClientRect() { return { left: 10, top: 10, width: 100, height: 100 }; }
    };
    Object.defineProperty(node, 'innerHTML', { get: () => html, set: (value: string) => {
      html = value;
      if (id !== 'content') return;
      if (node.rows.includes(document.activeElement)) document.activeElement = null;
      node.rows = [...value.matchAll(/data-item-id="([^"]+)"/g)].map((match) => {
        const row = element(`row-${rowSequence++}`); row.setAttribute('data-item-id', match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')); return row;
      });
    } });
    elements.set(id, node);
    return node;
  }
  const context = vm.createContext({ document, window: { innerWidth: 1200, innerHeight: 800,
    addEventListener: (name: string, callback: (event: any) => void) => (windowListeners[name] ??= []).push(callback) },
    acquireVsCodeApi: () => ({ postMessage: (message: any) => messages.push(message) }) });
  const script = renderCompareResultsWebviewHtml().match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  vm.runInContext(script, context);
  messages.length = 0; // Ignore the initial host handshake when checking user actions.
  const snapshot = () => JSON.parse(JSON.stringify(vm.runInContext(
    '({ query:searchInput.value,status:activeStatusFilter,selected:selectedItemIds,anchor:selectionAnchorItemId })', context)));
  const update = (state: any) => windowListeners.message.forEach(listener => listener({ data: { type: 'state', state } }));
  function review(query: string, status: string, selected: string[]) {
    element('searchInput').value = query;
    element('searchInput').listeners.input[0]();
    element('statusFilters').listeners.click[0]({ target: { closest: () => ({ getAttribute: () => status }) } });
    for (const id of selected) {
      const row = element('content').rows.find((row: any) => row.getAttribute('data-item-id') === id);
      assert.ok(row);
      element('content').listeners.click[0]({ target: row, button: 0, ctrlKey: true });
    }
  }
  return { update, review, snapshot, element, document, messages, context };
}
