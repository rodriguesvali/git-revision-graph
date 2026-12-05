import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { renderCompareResultsWebviewHtml } from '../src/compareResultsWebview';
import { translateEnglish } from '../src/localization';
import { renderRevisionGraphShellHtml } from '../src/revisionGraphWebview';
import { renderShowLogWebviewHtml } from '../src/showLogWebview';

function readCatalog(path: string): Record<string, string> {
  return JSON.parse(readFileSync(path, 'utf8'));
}

test('every contributed command and setting description has an English and Brazilian Portuguese label', () => {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  const english = readCatalog('package.nls.json');
  const portuguese = readCatalog('package.nls.pt-br.json');
  const labels: string[] = [
    ...manifest.contributes.commands.map((command: { title: string }) => command.title),
    ...Object.values<{ description: string }>(manifest.contributes.configuration.properties)
      .map(setting => setting.description)
  ];
  for (const placeholder of labels) {
    assert.match(placeholder, /^%[^%]+%$/);
    const key = placeholder.slice(1, -1);
    assert.ok(english[key], key);
    assert.ok(portuguese[key], key);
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

test('the Portuguese catalog keeps the parameters required by the English messages', () => {
  const messages = readCatalog('l10n/bundle.l10n.pt-br.json');
  const parameters = (message: string) => new Set(message.match(/\{\d+\}/g));
  for (const [message, translation] of Object.entries(messages)) {
    assert.deepEqual(parameters(translation), parameters(message), message);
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
