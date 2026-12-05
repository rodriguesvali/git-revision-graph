import type { FlowConfigResolution } from './flowTypes';
import { translateEnglish, type Translate } from '../../localization';
import type { RefActionUi } from '../../refActions/types';

export const FLOW_GOVERNANCE_UNAVAILABLE_MESSAGE = 'Flow Governance is not available for this repository.';

export async function showFlowGovernanceUnavailableWarning(
  ui: Pick<RefActionUi, 'showWarningMessage'>,
  resolution?: FlowConfigResolution,
  t: Translate = translateEnglish
): Promise<void> {
  const message = !resolution ? t(FLOW_GOVERNANCE_UNAVAILABLE_MESSAGE)
    : !resolution.ok
      ? t('Flow Governance configuration error: {0} Open View > Flow Governance > Open Configuration to review it.',
        resolution.issues.map((issue) => `${issue.path}: ${t(issue.message)}`).join(' '))
      : t('Flow Governance is disabled. Enable it in the graph View menu to use this action.');
  await ui.showWarningMessage(message, { modal: true });
}
