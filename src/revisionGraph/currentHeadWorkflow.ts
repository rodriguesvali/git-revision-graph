import { advancedPull } from '../refActions/advancedPull';
import { advancePush } from '../refActions/advancePush';
import { Repository } from '../git';
import {
  pullCurrentBranchFromUpstream,
  pushCurrentBranchToUpstream,
  RefActionServices,
  syncCurrentHeadWithUpstream
} from '../refActions';
import type { RepositoryMutationRunner } from '../repositoryMutationCoordinator';
import { withCurrentStateBeforeBlockingMessage } from './blockingMessageState';

export interface RevisionGraphCurrentHeadWorkflowHost extends Partial<RepositoryMutationRunner> {
  readonly actionServices: RefActionServices;
  getCurrentRepository(): Repository | undefined;
  postCurrentState(): void;
}

export interface RevisionGraphCurrentHeadWorkflowDependencies {
  syncCurrentHeadWithUpstream?(repository: Repository, services: RefActionServices): Promise<boolean>;
  pullCurrentBranchFromUpstream?(repository: Repository, services: RefActionServices): Promise<boolean>;
  pushCurrentBranchToUpstream?(
    repository: Repository,
    services: RefActionServices,
    mode?: 'normal' | 'force-with-lease' | 'force'
  ): Promise<boolean>;
}

export class RevisionGraphCurrentHeadWorkflow {
  private readonly syncCurrentHeadWithUpstream: NonNullable<
    RevisionGraphCurrentHeadWorkflowDependencies['syncCurrentHeadWithUpstream']
  >;
  private readonly pullCurrentBranchFromUpstream: NonNullable<
    RevisionGraphCurrentHeadWorkflowDependencies['pullCurrentBranchFromUpstream']
  >;
  private readonly pushCurrentBranchToUpstream: NonNullable<
    RevisionGraphCurrentHeadWorkflowDependencies['pushCurrentBranchToUpstream']
  >;

  constructor(
    private readonly host: RevisionGraphCurrentHeadWorkflowHost,
    dependencies: RevisionGraphCurrentHeadWorkflowDependencies = {}
  ) {
    this.syncCurrentHeadWithUpstream =
      dependencies.syncCurrentHeadWithUpstream ?? syncCurrentHeadWithUpstream;
    this.pullCurrentBranchFromUpstream =
      dependencies.pullCurrentBranchFromUpstream ?? pullCurrentBranchFromUpstream;
    this.pushCurrentBranchToUpstream =
      dependencies.pushCurrentBranchToUpstream ?? pushCurrentBranchToUpstream;
  }

  async syncCurrentHead(): Promise<void> {
    await this.runCurrentHeadAction((repository, services) =>
      this.syncCurrentHeadWithUpstream(repository, services)
    );
  }

  async pullCurrentHead(): Promise<void> {
    await this.runCurrentHeadAction((repository, services) =>
      this.pullCurrentBranchFromUpstream(repository, services)
    );
  }

  async advancedPull(message: RevisionGraphProtocol.MessageOf<'advanced-pull'>): Promise<void> {
    await this.runCurrentHeadAction((repository, services) => advancedPull(repository, services, message));
  }

  async advancePush(message: RevisionGraphProtocol.MessageOf<'advance-push'>): Promise<void> {
    await this.runCurrentHeadAction((repository, services) => advancePush(repository, services, message));
  }

  async pushCurrentHead(mode: 'normal' | 'force-with-lease' | 'force' = 'normal'): Promise<void> {
    await this.runCurrentHeadAction((repository, services) =>
      this.pushCurrentBranchToUpstream(repository, services, mode)
    );
  }

  private async runCurrentHeadAction(
    action: (repository: Repository, services: RefActionServices) => Promise<boolean>
  ): Promise<void> {
    const repository = this.host.getCurrentRepository();
    const actionServices = withCurrentStateBeforeBlockingMessage(
      this.host.actionServices,
      () => this.host.postCurrentState()
    );
    const didScheduleRefresh = repository && this.host.runRepositoryMutation
      ? await this.host.runRepositoryMutation(repository, (currentRepository, services) =>
        action(
          currentRepository,
          withCurrentStateBeforeBlockingMessage(services, () => this.host.postCurrentState())
        ))
      : repository
        ? await action(repository, actionServices)
        : false;
    if (!didScheduleRefresh) {
      this.host.postCurrentState();
    }
  }
}
