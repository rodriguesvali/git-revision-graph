import { createWebviewMessageOrigin, type WebviewMessageOrigin } from '../webviewMessageOrigin';
import { getShowLogFileActions } from './fileOpen';
import { getRepositoryRelativeChangePath, getStatusLabel } from '../changePresentation';
import type { RevisionLogEntry, RevisionLogSource } from '../revisionGraphTypes';
import { REVISION_LOG_FILTER_SCAN_MAX_COMMITS } from '../revisionGraph/revisionLogTypes';
import type { ShowLogFileFilterState, ShowLogState } from '../showLogShared';
import { buildShowLogLaneRows, type ShowLogLaneRow } from './showLogLanes';
import { englishLocalization, translateEnglish, type Localization, type Translate } from '../localization';

export interface ShowLogWebviewChangeItem {
  readonly fileOpenActions?: readonly import('../fileOpen').FileOpenAction[];
  readonly id: string;
  readonly path: string;
  readonly status: string;
}

export interface ShowLogWebviewReferenceItem {
  readonly name: string;
  readonly label: string;
  readonly kind: RevisionLogEntry['references'][number]['kind'];
}

export interface ShowLogWebviewCommitItem {
  readonly hash: string;
  readonly shortHash: string;
  readonly subject: string;
  readonly message: string;
  readonly author: string;
  readonly date: string;
  readonly isMerge: boolean;
  readonly refs: readonly ShowLogWebviewReferenceItem[];
  readonly stats: string | undefined;
  readonly topology: ShowLogLaneRow;
  readonly expanded: boolean;
  readonly loadingChanges: boolean;
  readonly changeError: string | undefined;
  readonly changes: readonly ShowLogWebviewChangeItem[];
  readonly fileFilter?: ShowLogFileFilterState;
}

export interface ShowLogWebviewState {
  readonly messageOrigin?: WebviewMessageOrigin;
  readonly kind: 'hidden' | 'visible';
  readonly sourceToken: string;
  readonly loading: boolean;
  readonly loadingLabel?: string;
  readonly loadingMore: boolean;
  readonly summary: string;
  readonly summaryCount: string;
  readonly showAllBranches: boolean;
  readonly canToggleAllBranches: boolean;
  readonly filterText: string;
  readonly emptyMessage: string | undefined;
  readonly searchNotice: string | undefined;
  readonly errorMessage: string | undefined;
  readonly commits: readonly ShowLogWebviewCommitItem[];
  readonly hasMore: boolean;
}

export interface ShowLogWebviewAppendPatch {
  readonly sourceToken: string;
  readonly previousCommitCount: number;
  readonly summaryCount: string;
  readonly loadingMore: boolean;
  readonly errorMessage: string | undefined;
  readonly commits: readonly ShowLogWebviewCommitItem[];
  readonly hasMore: boolean;
}

export function getShowLogSourceLabel(source: RevisionLogSource | undefined, t: Translate = translateEnglish): string {
  if (!source) {
    return '';
  }

  switch (source.kind) {
    case 'target':
      return source.label;
    case 'range':
      return t('Base: {0} -> Compare: {1}', source.baseLabel, source.compareLabel);
  }
}

export function buildShowLogCommitLabel(commitCount: number, hasMore: boolean, t: Translate = translateEnglish): string {
  return commitCount === 1 && !hasMore ? t('1 commit') : t('{0} commits', `${commitCount}${hasMore ? '+' : ''}`);
}

export function buildShowLogEmptyMessage(state: ShowLogState, localization: Localization = englishLocalization): string | undefined {
  const { language, translate: t } = localization;
  if (state.kind === 'hidden' || !state.source) {
    return t('Use Show Log from the graph context menu to load a commit stack or range here.');
  }

  if (state.loading) {
    return t('Loading log...');
  }
  if (state.errorMessage) return undefined;

  const query = state.filterText.trim();
  if (query) {
    if (state.searchTruncated) {
      const limit = REVISION_LOG_FILTER_SCAN_MAX_COMMITS.toLocaleString(language);
      return t('No commits found matching "{0}" in the first {1} commits. Older history was not searched.', query, limit);
    }
    return t('No commits found matching "{0}".', query);
  }

  switch (state.source.kind) {
    case 'target':
      return t('No commits found for {0}.', state.source.label);
    case 'range':
      return t('No commits found between {0} and {1}.', state.source.baseLabel, state.source.compareLabel);
  }
}

export function buildShowLogSearchNotice(state: ShowLogState, localization: Localization = englishLocalization): string | undefined {
  if (state.entries.length === 0) {
    return undefined;
  }

  const notices: string[] = [];
  if (state.filterText.trim()) {
    notices.push(localization.translate('Commit ancestry lines are hidden while filtering. Clear the filter to see the graph.'));
  }
  if (state.searchTruncated) {
    const limit = REVISION_LOG_FILTER_SCAN_MAX_COMMITS.toLocaleString(localization.language);
    notices.push(localization.translate('Showing matches from the first {0} commits. Older history was not searched.', limit));
  }
  return notices.length ? notices.join(' ') : undefined;
}

export function buildShowLogWebviewState(state: ShowLogState, localization: Localization = englishLocalization): ShowLogWebviewState {
  if (state.kind === 'hidden') {
    return {
      kind: 'hidden',
      sourceToken: '',
      loading: false,
      loadingLabel: undefined,
      loadingMore: false,
      summary: '',
      summaryCount: '',
      showAllBranches: false,
      canToggleAllBranches: false,
      filterText: '',
      emptyMessage: buildShowLogEmptyMessage(state, localization),
      searchNotice: undefined,
      errorMessage: undefined,
      commits: [],
      hasMore: false
    };
  }

  const filtered = !!state.filterText.trim();
  const topologyByHash = filtered ? undefined : buildShowLogLaneRows(state.entries);

  return {
    kind: 'visible',
    messageOrigin: getShowLogMessageOrigin(state),
    sourceToken: state.sourceToken,
    loading: state.loading,
    loadingLabel: state.loadingLabel,
    loadingMore: state.loadingMore,
    summary: getShowLogSourceLabel(state.source, localization.translate),
    summaryCount: buildShowLogCommitLabel(state.entries.length, state.hasMore, localization.translate),
    showAllBranches: state.showAllBranches,
    canToggleAllBranches: state.source?.kind === 'target',
    filterText: state.filterText,
    emptyMessage: state.entries.length === 0 ? buildShowLogEmptyMessage(state, localization) : undefined,
    searchNotice: buildShowLogSearchNotice(state, localization),
    errorMessage: state.errorMessage,
    commits: state.entries.map((entry) => {
      const changes = state.cachedChanges[entry.hash] ?? [];
      return {
        hash: entry.hash,
        shortHash: entry.shortHash,
        subject: entry.subject,
        message: entry.message,
        author: entry.author,
        date: entry.date,
        isMerge: entry.parentHashes.length > 1,
        refs: entry.references.map((ref) => ({
          name: ref.name,
          label: formatShowLogRef(ref.name, ref.kind),
          kind: ref.kind
        })),
        stats: formatShortStat(entry.shortStat),
        topology: topologyByHash?.get(entry.hash) ?? {
          laneCount: 1,
          nodeLane: 0,
          continuingLanes: filtered ? [] : [0],
          secondaryParentLanes: [],
          mergeStartLanes: [],
          convergingLanes: [],
          colorByLane: { 0: 0 }
        },
        expanded: state.expandedCommitHash === entry.hash,
        loadingChanges: state.loadingCommitHash === entry.hash,
        changeError: state.expandedCommitHash === entry.hash ? state.expandedCommitError : undefined,
        fileFilter: state.expandedCommitHash === entry.hash && state.fileFilter?.commitHash === entry.hash
          ? state.fileFilter : undefined,
        changes: state.expandedCommitHash === entry.hash
          ? changes.map((change, index) => ({
            fileOpenActions: getShowLogFileActions(change, entry),
            id: `${entry.hash}:${index}`,
            path: getRepositoryRelativeChangePath(state.repository?.rootUri.fsPath ?? '', change),
            status: localization.translate(getStatusLabel(change.status))
          }))
          : []
      };
    }),
    hasMore: state.hasMore
  };
}

export function buildShowLogWebviewAppendPatch(
  state: ShowLogState,
  previousCommitCount: number,
  localization: Localization = englishLocalization
): ShowLogWebviewAppendPatch | undefined {
  if (state.kind !== 'visible') {
    return undefined;
  }

  const safePreviousCommitCount = Math.max(0, Math.min(previousCommitCount, state.entries.length));
  const webviewState = buildShowLogWebviewState(state, localization);
  return {
    sourceToken: webviewState.sourceToken,
    previousCommitCount: safePreviousCommitCount,
    summaryCount: webviewState.summaryCount,
    loadingMore: webviewState.loadingMore,
    errorMessage: webviewState.errorMessage,
    commits: webviewState.commits.slice(safePreviousCommitCount),
    hasMore: webviewState.hasMore
  };
}

function formatShowLogRef(name: string, kind: RevisionLogEntry['references'][number]['kind']): string {
  switch (kind) {
    case 'head':
      return `HEAD → ${name}`;
    case 'tag':
      return `tag:${name}`;
    default:
      return name;
  }
}

function formatShortStat(shortStat: RevisionLogEntry['shortStat']): string | undefined {
  if (!shortStat) {
    return undefined;
  }

  const parts = [`${shortStat.files} files`];
  if (shortStat.insertions > 0) {
    parts.push(`+${shortStat.insertions}`);
  }
  if (shortStat.deletions > 0) {
    parts.push(`-${shortStat.deletions}`);
  }

  return parts.join(' • ');
}

export function getShowLogMessageOrigin(state: ShowLogState): WebviewMessageOrigin | undefined {
  return state.kind === 'visible' ? createWebviewMessageOrigin(state.repository?.rootUri.fsPath, state.sourceToken) : undefined;
}
