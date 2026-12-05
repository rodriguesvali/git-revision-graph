const revisionGraphTranslations: Readonly<Record<string, string>> = JSON.parse(
  (typeof document === 'undefined' ? null : document.body?.getAttribute?.('data-translations')) || '{}'
);

function graphText(message: string, ...args: Array<string | number>): string {
  const text = Object.hasOwn(revisionGraphTranslations, message) ? revisionGraphTranslations[message] : message;
  return text.replace(/\{(\d+)\}/g, (placeholder, index) => String(args[Number(index)] ?? placeholder));
}
