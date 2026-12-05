export const AI_PROMPT_WRITING_GUIDANCE = [
  'Use simple, direct language. Prefer familiar words and short sentences.',
  'Keep the text cohesive by connecting related ideas, using consistent terminology, and removing repetition.',
  'Organize information in a logical order, with the main point first and related details grouped together.'
] as const;

const englishLanguageNames = new Intl.DisplayNames('en', { type: 'language', fallback: 'none' });

export function buildAiOutputLanguageInstruction(locale = 'en'): string {
  let outputLanguage = 'English (en)';
  try {
    const tag = new Intl.Locale(locale).baseName;
    const name = englishLanguageNames.of(tag);
    if (name) outputLanguage = `${name} (${tag})`;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  }
  return `Write the response in ${outputLanguage}. Preserve code, paths, and Git identifiers verbatim.`;
}
