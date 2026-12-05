export type Translate = (message: string, ...args: Array<string | number | boolean>) => string;

export interface Localization {
  readonly language: string;
  readonly translate: Translate;
  readonly bundle?: Readonly<Record<string, string>>;
}

export const translateEnglish: Translate = (message, ...args) =>
  message.replace(/\{(\d+)\}/g, (placeholder, index) => String(args[Number(index)] ?? placeholder));

export const englishLocalization: Localization = {
  language: 'en',
  translate: translateEnglish
};
