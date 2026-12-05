import type { RefActionServices } from '../../refActions';
import { runWithRefActionProgress } from '../../refActions/shared';
import { translateEnglish } from '../../localization';

export const FLOW_REMOTE_FETCH_LOADING_LABEL = 'Fetching remotes...';

export async function withFlowRemoteFetchLoading<T>(
  services: Pick<RefActionServices, 'progress' | 'translate'>,
  operation: () => Promise<T>
): Promise<T> {
  return runWithRefActionProgress(
    services,
    (services.translate ?? translateEnglish)(FLOW_REMOTE_FETCH_LOADING_LABEL),
    'blocking',
    operation
  );
}
