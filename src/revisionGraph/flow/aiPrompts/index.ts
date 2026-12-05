import { buildFlowBranchDescriptionPrompt } from './shared';
import type { FlowAiTextImprovementInput } from './types';

export function buildFlowAiPrompt(input: FlowAiTextImprovementInput, outputLocale?: string): string {
  return buildFlowBranchDescriptionPrompt(input, outputLocale);
}
