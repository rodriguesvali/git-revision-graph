import { API, Repository } from '../../git';
import { translateEnglish, type Translate } from '../../localization';
import { buildRepositoryPickItems, RepositoryPickItem } from '../../refCommands';
import { createDefaultFlowConfigFile } from './flowDefaults';
import { DEFAULT_FLOW_CONFIG_PATH } from './flowConfig';
import {
  RepositoryConfigPathInspection,
  resolveRepositoryConfigPath
} from './flowConfigPathSafety';

export interface FlowConfigCommandUi {
  pickRepository(items: readonly RepositoryPickItem[], placeHolder: string): Promise<Repository | undefined>;
  confirmCreateConfig(message: string, actionLabel: string): Promise<boolean>;
  showInformationMessage(message: string): void;
  showWarningMessage(message: string): void;
}

export interface FlowConfigCommandServices {
  readonly ui: FlowConfigCommandUi;
  readonly formatPath: (fsPath: string) => string;
  readonly getConfigPath: (repository: Repository) => string;
  readonly fileSystem: {
    inspectConfigPath(repositoryRootPath: string, configPath: string): Promise<RepositoryConfigPathInspection>;
    createFile(filePath: string, content: string): Promise<void>;
    openTextDocument(filePath: string): Promise<void>;
  };
}

export async function createFlowGovernanceConfig(
  git: API,
  services: FlowConfigCommandServices,
  t: Translate = translateEnglish
): Promise<void> {
  const repository = await resolveRepository(git, services, t);
  if (!repository) {
    return;
  }

  const configPath = await services.fileSystem.inspectConfigPath(
    repository.rootUri.fsPath,
    services.getConfigPath(repository)
  );
  if (!configPath.ok) {
    services.ui.showWarningMessage(t(configPath.message));
    return;
  }

  if (configPath.exists) {
    services.ui.showInformationMessage(t('Flow Governance config already exists at {0}.', configPath.relativePath));
    await services.fileSystem.openTextDocument(configPath.path);
    return;
  }

  const confirmed = await services.ui.confirmCreateConfig(
    t('Create Flow Governance config at {0}?', configPath.relativePath),
    t('Create Config')
  );
  if (!confirmed) {
    return;
  }

  const currentConfigPath = await services.fileSystem.inspectConfigPath(
    repository.rootUri.fsPath,
    services.getConfigPath(repository)
  );
  if (!currentConfigPath.ok) {
    services.ui.showWarningMessage(t(currentConfigPath.message));
    return;
  }
  if (currentConfigPath.exists) {
    services.ui.showInformationMessage(t('Flow Governance config already exists at {0}.', currentConfigPath.relativePath));
    await services.fileSystem.openTextDocument(currentConfigPath.path);
    return;
  }
  if (currentConfigPath.path !== configPath.path) {
    services.ui.showWarningMessage(t('Flow Governance config path changed before creation. Try again.'));
    return;
  }

  try {
    await services.fileSystem.createFile(configPath.path, createDefaultFlowConfigFile());
  } catch (error) {
    services.ui.showWarningMessage(t('Could not create Flow Governance config: {0}', getErrorMessage(error)));
    return;
  }
  services.ui.showInformationMessage(t('Flow Governance config created at {0}.', configPath.relativePath));
  await services.fileSystem.openTextDocument(configPath.path);
}

export function createFlowConfigCommandServices(
  overrides: Omit<FlowConfigCommandServices, 'getConfigPath'> & {
    readonly configPath?: string;
    readonly getConfigPath?: (repository: Repository) => string;
  }
): FlowConfigCommandServices {
  return {
    ...overrides,
    getConfigPath: overrides.getConfigPath ?? (() => overrides.configPath ?? DEFAULT_FLOW_CONFIG_PATH)
  };
}

export function resolveFlowConfigWritePath(
  repositoryRootPath: string,
  configPath: string
):
  | { readonly ok: true; readonly path: string; readonly relativePath: string }
  | { readonly ok: false; readonly message: string } {
  const result = resolveRepositoryConfigPath(repositoryRootPath, configPath);
  return result.ok
    ? { ok: true, path: result.value.path, relativePath: result.value.relativePath }
    : result;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function resolveRepository(
  git: API,
  services: FlowConfigCommandServices,
  t: Translate
): Promise<Repository | undefined> {
  if (git.repositories.length === 1) {
    return git.repositories[0];
  }

  if (git.repositories.length === 0) {
    services.ui.showInformationMessage(t('No Git Repository Is Open in the Workspace.'));
    return undefined;
  }

  return services.ui.pickRepository(
    buildRepositoryPickItems(git.repositories, services.formatPath),
    t('Choose a repository for Flow Governance')
  );
}
