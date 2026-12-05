import {
  isNonInteractiveGitAuthenticationError,
  isRemotePermissionDeniedError,
  toErrorDetail,
  toOperationError
} from '../../errorDetail';
import { Repository } from '../../git';
import { validateGitBranchName } from '../../refActions/branchValidation';
import {
  ensureWorkspaceReadyForMutation,
  prepareFullRebuildRefresh
} from '../../refActions/shared';
import type { RefActionServices } from '../../refActions/types';
import type { FlowStartBranchKind, NormalizedFlowConfig } from './flowTypes';
import {
  findFlowBranchNameCollision,
  formatFlowBranchNameCollision
} from './flowBranchNameCollision';
import { setFlowBranchDescription } from './flowBranchDescription';
import {
  analyzeFlowPatternCanonicalPrefix,
  canonicalizeFlowPatternPrefix
} from './flowPatternCanonicalization';
import { compileFlowPattern } from './flowPatternSafety';
import { translateEnglish, type Translate } from '../../localization';

export type { FlowStartBranchKind } from './flowTypes';

export interface StartFlowBranchOptions {
  readonly kind: FlowStartBranchKind;
  readonly sourceBranch: string;
  readonly name: string;
  readonly description: string;
  readonly config: NormalizedFlowConfig;
}

export interface StartFlowBranchDependencies {
  readonly setDescription?: typeof setFlowBranchDescription;
}

export interface FlowBranchNameResult {
  readonly ok: boolean;
  readonly branchName?: string;
  readonly message?: string;
}

export function resolveFlowBranchName(
  kind: FlowStartBranchKind,
  name: string,
  config: Pick<NormalizedFlowConfig, 'patterns'>,
  t: Translate = translateEnglish
): FlowBranchNameResult {
  const trimmedName = name.trim();
  if (trimmedName.length === 0) {
    return { ok: false, message: t('Name is required.') };
  }

  const branchPattern = config.patterns[kind];
  const compilation = compileFlowPattern(branchPattern);
  if (!compilation.ok) {
    return {
      ok: false,
      message: t('Configured {0} pattern {1}', t(kind), t(compilation.message))
    };
  }
  const branchRegex = compilation.regex;
  const prefix = analyzeFlowPatternCanonicalPrefix(branchPattern);
  const canonicalizedName = canonicalizeFlowPatternPrefix(trimmedName, branchPattern);
  const candidates = getUniqueCandidates([
    canonicalizedName,
    kind === 'package' && prefix && canonicalizedName === undefined
      && !prefix.canonicalPrefix.endsWith('/')
      ? `${prefix.canonicalPrefix}/${trimmedName}`
      : undefined,
    prefix && canonicalizedName === undefined
      ? `${prefix.canonicalPrefix}${trimmedName}`
      : undefined,
    trimmedName
  ]);

  for (const candidate of candidates) {
    const validationMessage = validateGitBranchName(candidate);
    if (validationMessage) {
      continue;
    }

    if (branchRegex.test(candidate)) {
      return { ok: true, branchName: candidate };
    }
  }

  return {
    ok: false,
    message: t('{0} branch name must be a valid Git branch and match {1}.', getFlowBranchKindLabel(kind, t), branchPattern)
  };
}

export async function startFlowBranch(
  repository: Repository,
  options: StartFlowBranchOptions,
  services: RefActionServices,
  dependencies: StartFlowBranchDependencies = {}
): Promise<RevisionGraphProtocol.FlowFormStatus> {
  const { translate: t = translateEnglish } = services;
  const branchKind = t(options.kind);
  const branchKindLabel = getFlowBranchKindLabel(options.kind, t);
  const operationLabel = t('starting a new {0}', branchKind);
  if (!await ensureWorkspaceReadyForMutation(repository, operationLabel, services, { allowWorkspaceChanges: true })) {
    return 'retry';
  }

  const branchNameResult = resolveFlowBranchName(options.kind, options.name, options.config, t);
  if (!branchNameResult.ok || !branchNameResult.branchName) {
    await services.ui.showErrorMessage(t('Could not start the {0}. {1}', branchKind,
      branchNameResult.message ?? t('Invalid {0} name.', branchKind)));
    return 'retry';
  }

  if (!options.description.trim()) {
    await services.ui.showErrorMessage(t('Could not start the {0}. {1}', branchKind, t('Description is required.')));
    return 'retry';
  }

  const branchName = branchNameResult.branchName;
  const collision = await findFlowBranchNameCollision(repository, branchName);
  if (collision) {
    await services.ui.showErrorMessage(
      t('Could not start the {0}. {1}', branchKind, formatFlowBranchNameCollision(branchName, collision, t))
    );
    return 'retry';
  }

  const preparedRefresh = prepareFullRebuildRefresh(repository, services);
  let branchCreated = false;
  let descriptionSaved = true;
  try {
    await repository.createBranch(branchName, true, options.sourceBranch);
    branchCreated = true;
    await services.referenceManager.unsetBranchUpstream(repository, branchName);
    const description = options.description.trim();
    try {
      await (dependencies.setDescription ?? setFlowBranchDescription)(
        repository.rootUri.fsPath,
        branchName,
        description
      );
    } catch (error) {
      descriptionSaved = false;
      await services.ui.showWarningMessage(
        toOperationError(t('{0} branch {1} was created, but its description could not be saved.', branchKindLabel, branchName), error),
        { modal: true }
      );
    }

    const published = await offerFlowBranchPublication(repository, branchName, branchKindLabel, options.sourceBranch, services);
    services.refreshController.refresh(preparedRefresh.request);
    return published && descriptionSaved ? 'success' : 'partial';
  } catch (error) {
    if (!branchCreated) {
      preparedRefresh.cancel();
    } else {
      services.refreshController.refresh(preparedRefresh.request);
    }

    await services.ui.showErrorMessage(toOperationError(t('Could not start the {0}.', branchKind), error));
    return branchCreated ? 'partial' : 'retry';
  }
}

async function offerFlowBranchPublication(
  repository: Repository,
  branchName: string,
  branchKindLabel: string,
  sourceBranch: string,
  services: RefActionServices
): Promise<boolean> {
  const { translate: t = translateEnglish } = services;
  const publishRequested = await services.ui.confirm({
    message: t('{0} branch {1} was created and checked out. Publish it to a remote now?', branchKindLabel, branchName),
    confirmLabel: t('Publish Branch')
  });
  if (!publishRequested) {
    services.ui.showInformationMessage(
      t('{0} branch {1} was created and checked out from {2}.', branchKindLabel, branchName, sourceBranch)
    );
    return true;
  }

  try {
    const remoteNames = await services.referenceManager.getRemoteNames(repository);
    if (remoteNames.length === 0) {
      services.ui.showInformationMessage(
        t('{0} branch {1} was created locally, but no Git remote is configured.', branchKindLabel, branchName)
      );
      return true;
    }

    const remoteName = remoteNames.length === 1
      ? remoteNames[0]
      : await services.ui.pickRemoteName(remoteNames, t('Choose a remote for {0}', branchName));
    if (!remoteName) {
      services.ui.showInformationMessage(
        t('{0} branch {1} was created locally and was not published.', branchKindLabel, branchName)
      );
      return true;
    }

    await repository.push(remoteName, branchName, true);
    services.ui.showInformationMessage(await describeFlowPublicationOutcome(repository, branchName, branchKindLabel, t));
    return true;
  } catch (error) {
    const operationMessage = t('{0} branch {1} was created locally, but could not be published.', branchKindLabel, branchName);
    if (isNonInteractiveGitAuthenticationError(error)) {
      await services.ui.showErrorMessage(
        operationMessage + ' ' + t('Git authentication is unavailable for this operation.') + ' ' +
        t('Open Source Control and run "Git: Publish Branch", or configure Git credentials for command-line pushes.') + ' ' + toErrorDetail(error)
      );
      await services.ui.showSourceControl();
      return false;
    }

    await services.ui.showErrorMessage(
      toOperationError(operationMessage, error),
      isRemotePermissionDeniedError(error) ? { modal: true } : undefined
    );
    return false;
  }
}

export function resolveFlowReleaseBranchName(
  name: string,
  config: Pick<NormalizedFlowConfig, 'patterns'>
): FlowBranchNameResult {
  return resolveFlowBranchName('release', name, config);
}

export async function startFlowReleaseBranch(
  repository: Repository,
  options: Omit<StartFlowBranchOptions, 'kind'>,
  services: RefActionServices
): Promise<void> {
  await startFlowBranch(repository, { ...options, kind: 'release' }, services);
}

function getUniqueCandidates(values: readonly (string | undefined)[]): readonly string[] {
  return [...new Set(values.filter((value): value is string => !!value))];
}

function getFlowBranchKindLabel(kind: FlowStartBranchKind, t: Translate): string {
  if (kind === 'release') {
    return t('Release');
  }
  if (kind === 'feature') {
    return t('Feature');
  }
  if (kind === 'package') {
    return t('Package');
  }
  if (kind === 'task') {
    return t('Task');
  }
  return kind === 'bug' ? t('Bug') : t('Hotfix');
}

async function describeFlowPublicationOutcome(repository: Repository, branchName: string, kind: string, t: Translate): Promise<string> {
  // vscode.git push handlers can resolve normally after the user cancels a fork offer.
  try {
    const branch = await repository.getBranch(branchName);
    if (branch.upstream && branch.ahead === 0) {
      return t('{0} branch {1} was created and published to {2}.', kind, branchName, `${branch.upstream.remote}/${branch.upstream.name}`);
    }
  } catch { /* Creation succeeded; an unavailable publication check must not strand the form. */ }
  return t('{0} branch {1} was created locally. Remote publication was not confirmed.', kind, branchName) + ' '
    + t('Review Source Control before publishing the existing branch.');
}
