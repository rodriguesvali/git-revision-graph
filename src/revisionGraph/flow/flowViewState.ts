import { classifyFlowBranches } from './flowBranchClassifier';
import type { Translate } from '../../localization';
import { resolveFlowConfigForRepository } from './flowConfig';
import { createFlowGovernanceViewState } from './flowState';
import type {
  FlowGovernanceSettings,
  FlowGovernanceViewState
} from './flowTypes';

export async function loadFlowGovernanceViewState(
  repositoryPath: string,
  branchRefNames: readonly string[],
  settings: FlowGovernanceSettings | undefined,
  t?: Translate
): Promise<FlowGovernanceViewState | undefined> {
  const resolution = await resolveFlowConfigForRepository(repositoryPath, settings);
  const classifiedReferences = classifyFlowBranches([...new Set(branchRefNames)], resolution.config);
  return createFlowGovernanceViewState(resolution, classifiedReferences, t);
}
