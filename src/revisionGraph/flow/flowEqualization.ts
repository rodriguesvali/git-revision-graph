import { toOperationError } from '../../errorDetail';
import { Repository } from '../../git';
import { translateEnglish } from '../../localization';
import { validateGitBranchName } from '../../refActions/branchValidation';
import {
  ensureWorkspaceReadyForMutation,
  prepareFullRebuildRefresh,
  runWithRefActionProgress,
  shouldRevealSourceControlAfterWorkspaceConflict
} from '../../refActions/shared';
import type { RefActionServices } from '../../refActions/types';
import {
  findFlowBranchNameCollision,
  formatFlowBranchNameCollision
} from './flowBranchNameCollision';
import { setFlowBranchDescription } from './flowBranchDescription';
import { DEFAULT_FLOW_CONFIG } from './flowDefaults';
import { resolveFlowEqualizationBranchName } from './flowEqualizationNaming';
import {
  prepareFlowEqualizationSources
} from './flowEqualizationPreflight';
import type { FlowBranchStartPreflightDependencies } from './flowBranchStartPreflight';
import type { NormalizedFlowConfig } from './flowTypes';

export interface PrepareFlowEqualizationOptions {
  readonly originBranch: string;
  readonly targetBranch: string;
  readonly description: string;
  readonly config?: Pick<NormalizedFlowConfig, 'patterns'>;
}

export interface FlowEqualizationDependencies {
  readonly setDescription?: typeof setFlowBranchDescription;
  readonly prepareSources?: typeof prepareFlowEqualizationSources;
  readonly sourcePreflight?: FlowBranchStartPreflightDependencies;
}

export async function prepareFlowEqualizationBranch(
  repository: Repository,
  options: PrepareFlowEqualizationOptions,
  services: RefActionServices,
  dependencies: FlowEqualizationDependencies = {}
): Promise<RevisionGraphProtocol.FlowFormStatus> {
  const { originBranch, targetBranch } = options;
  const { translate: t = translateEnglish } = services;
  if (!await ensureWorkspaceReadyForMutation(repository, t('preparing branch equalization'), services)) {
    return 'retry';
  }

  const description = await validateEqualizationRequest(options, services);
  if (!description) {
    return 'retry';
  }

  if (!await (dependencies.prepareSources ?? prepareFlowEqualizationSources)(
    repository,
    { targetBranch, originBranch },
    services,
    dependencies.sourcePreflight
  )) {
    return 'retry';
  }

  const branchName = await resolveAvailableEqualizationBranchName(
    repository,
    targetBranch,
    options.config,
    services
  );
  if (!branchName) {
    return 'retry';
  }

  const branchBaseRefName = targetBranch;
  const mergeRefName = originBranch;
  const preparedRefresh = prepareFullRebuildRefresh(repository, services);
  let branchCreated = false;
  let descriptionWarning: string | undefined;
  try {
    await runWithRefActionProgress(services, t('Preparing equalization...'), 'blocking', async () => {
      await repository.createBranch(branchName, true, branchBaseRefName);
      branchCreated = true;
      try {
        await (dependencies.setDescription ?? setFlowBranchDescription)(
          repository.rootUri.fsPath,
          branchName,
          description
        );
      } catch (error) {
        descriptionWarning = toOperationError(
          t('{0} was created, but its description could not be saved.', branchName),
          error
        );
      }
      await repository.merge(mergeRefName);
    });
    if (descriptionWarning) {
      await services.ui.showWarningMessage(descriptionWarning, { modal: true });
    }
    services.refreshController.refresh(preparedRefresh.request);
    services.ui.showInformationMessage(
      t('{0} was created locally from {1} and equalized with {2}. Review it, then publish and open a Pull Request when ready.',
        branchName, branchBaseRefName, mergeRefName)
    );
    return descriptionWarning ? 'partial' : 'success';
  } catch (error) {
    if (!branchCreated) {
      preparedRefresh.cancel();
    }

    const hasWorkspaceConflict = shouldRevealSourceControlAfterWorkspaceConflict(error, repository);
    await services.ui.showErrorMessage(
      toOperationError(
        branchCreated
          ? t('The local branch {0} was created, but equalization did not complete.', branchName)
          : t('Could not prepare the local equalization branch.'),
        error
      ),
      hasWorkspaceConflict
        ? { modal: true, detail: t('Resolve the merge conflicts in Source Control. No branch was pushed.') }
        : undefined
    );
    if (hasWorkspaceConflict) {
      await services.ui.showSourceControl();
    }
    if (branchCreated) {
      services.refreshController.refresh(preparedRefresh.request);
    }
    return branchCreated ? 'partial' : 'retry';
  }
}

async function validateEqualizationRequest(
  options: PrepareFlowEqualizationOptions,
  services: RefActionServices
): Promise<string | undefined> {
  const { translate: t = translateEnglish } = services;
  const description = options.description.trim();
  if (!description) {
    await services.ui.showErrorMessage(t('Could not prepare equalization. {0}', t('Description is required.')));
    return undefined;
  }

  if (options.originBranch === options.targetBranch) {
    await services.ui.showErrorMessage(
      t('Could not prepare equalization. {0}', t('Origin branch must differ from the target branch.'))
    );
    return undefined;
  }

  return description;
}

async function resolveAvailableEqualizationBranchName(
  repository: Repository,
  targetBranch: string,
  config: Pick<NormalizedFlowConfig, 'patterns'> | undefined,
  services: RefActionServices
): Promise<string | undefined> {
  const { translate: t = translateEnglish } = services;
  const branchNameResult = resolveFlowEqualizationBranchName(targetBranch, config ?? DEFAULT_FLOW_CONFIG, t);
  if (!branchNameResult.ok) {
    await services.ui.showErrorMessage(
      t('Could not prepare equalization. {0}', branchNameResult.message)
    );
    return undefined;
  }

  const branchName = branchNameResult.branchName;
  const validationMessage = validateGitBranchName(branchName, t);
  if (validationMessage) {
    await services.ui.showErrorMessage(t('Could not prepare equalization. {0}', validationMessage));
    return undefined;
  }

  const collision = await findFlowBranchNameCollision(repository, branchName);
  if (collision) {
    await services.ui.showErrorMessage(
      t('Could not prepare equalization. {0}', formatFlowBranchNameCollision(branchName, collision, t))
    );
    return undefined;
  }

  return branchName;
}
