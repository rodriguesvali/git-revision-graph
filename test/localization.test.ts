import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { renderCompareResultsWebviewHtml } from '../src/compareResultsWebview';
import { translateEnglish } from '../src/localization';
import { escapeHtml } from '../src/revisionGraph/webview/shared';
import { renderRevisionGraphShellHtml } from '../src/revisionGraphWebview';
import { renderShowLogWebviewHtml } from '../src/showLogWebview';

const translatedLocales = [
  'cs', 'de', 'es', 'fr', 'hu', 'it', 'ja', 'ko', 'pl', 'pt-br', 'ru', 'tr', 'zh-cn', 'zh-tw'
];

function readCatalog(path: string): Record<string, string> {
  return JSON.parse(readFileSync(path, 'utf8'));
}

test('the extension description, commands, and settings have texts for each supported locale', () => {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  const english = readCatalog('package.nls.json');
  const labels: string[] = [
    manifest.description,
    ...manifest.contributes.commands.map((command: { title: string }) => command.title),
    ...Object.values<{ description: string }>(manifest.contributes.configuration.properties)
      .map(setting => setting.description)
  ];
  assert.ok(labels.every(label => /^%[^%]+%$/.test(label)));
  assert.deepEqual(labels.map(label => label.slice(1, -1)).sort(), Object.keys(english).sort());
  for (const locale of translatedLocales) {
    const messages = readCatalog(`package.nls.${locale}.json`);
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(english).sort(), locale);
    for (const key of Object.keys(english)) {
      assert.ok(messages[key]?.trim(), `${locale}: ${key}`);
      assert.notEqual(messages[key], english[key], `${locale}: ${key}`);
    }
  }
});

test('the publishing documents link to a guide and 1.8.0 release notes in each translated locale', () => {
  const readme = readFileSync('README.md', 'utf8');
  const changelog = readFileSync('CHANGELOG.md', 'utf8');
  for (const locale of translatedLocales) {
    const directory = `docs/i18n/${locale}`;
    const guidePath = `${directory}/README.md`;
    const notesPath = `${directory}/1.8.0.md`;
    assert.ok(readme.includes(`(${guidePath})`), guidePath);
    assert.ok(changelog.includes(`(${notesPath})`), notesPath);
    const guide = readFileSync(guidePath, 'utf8');
    const notes = readFileSync(notesPath, 'utf8');
    assert.ok(guide.includes('(1.8.0.md)'), guidePath);
    assert.ok(guide.includes('(../../../README.md)'), guidePath);
    assert.ok(notes.includes('(README.md)'), notesPath);
    assert.ok(notes.includes('(../../../CHANGELOG.md)'), notesPath);
  }
});

test('all translated locales render graph, comparison, history, and governance text', () => {
  for (const locale of translatedLocales) {
    const messages = readCatalog(`l10n/bundle.l10n.${locale}.json`);
    const localization = {
      language: locale,
      bundle: messages,
      translate: (message: string, ...args: Array<string | number | boolean>) =>
        translateEnglish(messages[message] ?? message, ...args)
    };
    const graph = renderRevisionGraphShellHtml(undefined, localization);
    const compare = renderCompareResultsWebviewHtml(localization);
    const log = renderShowLogWebviewHtml(localization);
    const governance = JSON.stringify({ 'Start New Feature': messages['Start New Feature'] }).slice(1, -1);
    for (const html of [graph, compare, log]) assert.ok(html.includes(`<html lang="${locale}">`), locale);
    for (const key of ['Find in Graph', 'Filter files...', 'Show All Branches', 'Start New Feature']) {
      assert.ok(messages[key]?.trim(), `${locale}: ${key}`);
      assert.notEqual(messages[key], key, `${locale}: ${key}`);
    }
    assert.ok(graph.includes(`aria-label="${escapeHtml(messages['Find in Graph'])}"`), locale);
    assert.ok(compare.includes(`placeholder="${escapeHtml(messages['Filter files...'])}"`), locale);
    assert.ok(log.includes(`<span>${escapeHtml(messages['Show All Branches'])}</span>`), locale);
    assert.ok(graph.includes(escapeHtml(governance)), locale);
  }
});

test('Advance Push dialog and its dynamic labels are available in every supported locale', () => {
  const keys = ['Advance Push...', 'Close', 'Ref', 'Local:', 'Remote:', 'Destination', 'Options',
    'Force: May discard', 'known changes', 'unknown changes', 'Clear', 'Include Tags',
    'Set upstream/track remote branch', 'OK', 'Cancel', 'none', 'Upstream: {0} → {1}', 'Upstream: {0}',
    'Local branch {0} tracks {1}. The branch names differ; review the destination before pushing.', 'Fetch...', 'All branches'];
  for (const locale of translatedLocales) {
    const messages = readCatalog(`l10n/bundle.l10n.${locale}.json`);
    for (const key of keys) assert.ok(messages[key]?.trim(), `${locale}: ${key}`);
    const graph = renderRevisionGraphShellHtml(undefined, {
      language: locale, bundle: messages,
      translate: (message, ...args) => translateEnglish(messages[message] ?? message, ...args)
    });
    assert.ok(graph.includes(`<h2 id="advancePushTitle">${escapeHtml(messages['Advance Push...'])}</h2>`), locale);
    assert.ok(graph.includes(escapeHtml(messages['Set upstream/track remote branch'])), locale);
  }
});

test('the three webviews use the chosen language for visible controls and accessible names', () => {
  const messages = readCatalog('l10n/bundle.l10n.pt-br.json');
  const localization = {
    language: 'pt-br',
    bundle: messages,
    translate: (message: string, ...args: Array<string | number | boolean>) =>
      translateEnglish(messages[message] ?? message, ...args)
  };
  const graph = renderRevisionGraphShellHtml(undefined, localization);
  const compare = renderCompareResultsWebviewHtml(localization);
  const log = renderShowLogWebviewHtml(localization);

  for (const html of [graph, compare, log]) {
    assert.match(html, /<html lang="pt-br">/);
  }
  assert.match(graph, /aria-label="Buscar no grafo"/);
  assert.match(compare, /placeholder="Filtrar arquivos\.\.\."/);
  assert.match(log, />Mostrar todas as branches<\/span>/);
});

test('runtime translations cover the same messages and preserve required parameters and search syntax', () => {
  const keys = Object.keys(readCatalog('l10n/bundle.l10n.pt-br.json')).sort();
  const parameters = (message: string) => (message.match(/\{\d+\}/g) ?? []).sort();
  const literals = /change:"validateToken"|file:src(?:\/auth)?\/|refs\/heads\/|gitRevisionGraph\.flowGovernance\.configPath|mainBranches|configPath|schemaVersion|\.lock|Shift\+F10|Ctrl\/Cmd\+Enter|\bHEAD\b/g;
  for (const locale of translatedLocales) {
    const messages = readCatalog(`l10n/bundle.l10n.${locale}.json`);
    assert.deepEqual(Object.keys(messages).sort(), keys, locale);
    for (const [message, translation] of Object.entries(messages)) {
      const context = `${locale}: ${message}`;
      assert.ok(translation.trim(), context);
      assert.deepEqual(parameters(translation), parameters(message), context);
      for (const literal of message.match(literals) ?? []) {
        assert.ok(translation.includes(literal), `${context} lost ${literal}`);
      }
    }
  }
});

test('localized strings are escaped for both HTML attributes and inline scripts', () => {
  const unsafe = '</script><img src=x>"';
  const html = renderCompareResultsWebviewHtml({
    language: 'pt-br',
    translate: message => message === 'Filter files...' || message.startsWith('Run a compare')
      ? unsafe
      : message
  });
  assert.match(html, /placeholder="&lt;\/script&gt;&lt;img src=x&gt;&quot;"/);
  assert.doesNotMatch(html, /<img src=x>/);
  assert.equal(html.match(/<\/script>/g)?.length, 1);
});

test('translations embedded into Show Log menu markup preserve valid JavaScript and escaped HTML', () => {
  const html = renderShowLogWebviewHtml({
    language: 'pt-br',
    translate: message => message === 'Checkout to this' ? "</script> '\\'" : message
  });
  const script = html.match(/<script[^>]*>([\s\S]+)<\/script>/)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new Script(script));
  assert.match(script, /data-menu-action="checkoutCommit">&lt;\/script&gt; &#39;&#92;&#39;<\/button>/);
});
