import type { Repository } from '../../git';
import { translateEnglish } from '../../localization';
import type { RefActionServices } from '../../refActions/types';
import {
  prepareFlowBranchSource,
  type FlowBranchStartPreflightDependencies
} from './flowBranchStartPreflight';

export interface PrepareFlowEqualizationSourcesOptions {
  readonly targetBranch: string;
  readonly originBranch: string;
}

const EQUALIZATION_SOURCE_OPTIONS = {
  syncPolicy: 'not-behind' as const,
  actionLabel: 'preparing equalization',
  failureMessage: 'Equalization was not started.'
};

export async function prepareFlowEqualizationSources(
  repository: Repository,
  options: PrepareFlowEqualizationSourcesOptions,
  services: RefActionServices,
  dependencies?: FlowBranchStartPreflightDependencies
): Promise<boolean> {
  const { translate: t = translateEnglish } = services;
  for (const sourceBranch of [options.targetBranch, options.originBranch]) {
    if (!await prepareFlowBranchSource(repository, {
      ...EQUALIZATION_SOURCE_OPTIONS,
      actionLabel: t(EQUALIZATION_SOURCE_OPTIONS.actionLabel),
      failureMessage: t(EQUALIZATION_SOURCE_OPTIONS.failureMessage),
      sourceBranch
    }, services, dependencies)) {
      return false;
    }
  }
  return true;
}
