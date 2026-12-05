import type { Localization } from '../localization';
import { createWebviewLocalizer } from '../webviewLocalization';

export function renderCompareResultsStatusScript(localization: Localization): string {
  const { script } = createWebviewLocalizer(localization);
  return `
    function renderStatusFilters(items) {
      const counts = countItemsByStatus(items);
      const filters = [
        { key: 'all', count: items.length },
        { key: 'modified', count: counts.modified },
        { key: 'added', count: counts.added },
        { key: 'deleted', count: counts.deleted },
        { key: 'renamed', count: counts.renamed },
        { key: 'changed', count: counts.changed }
      ];
      return filters
        .filter((filter) => filter.key === 'all' || filter.count > 0 || filter.key === activeStatusFilter)
        .map((filter) => '<button class="status-filter" type="button" data-status-filter="' + filter.key + '" data-active="' + (activeStatusFilter === filter.key ? 'true' : 'false') + '">' + escapeHtml(getStatusLabel(filter.key)) + ' ' + filter.count + '</button>')
        .join('');
    }

    function countItemsByStatus(items) {
      const counts = { modified: 0, added: 0, deleted: 0, renamed: 0, changed: 0 };
      for (const item of items) {
        counts[normalizeStatus(item.status)] += 1;
      }
      return counts;
    }

    function normalizeStatus(status) {
      const normalized = String(status || '').toLowerCase();
      return normalized === 'modified' || normalized === 'added' || normalized === 'deleted' || normalized === 'renamed'
        ? normalized
        : 'changed';
    }

    function getStatusLabel(status) {
      switch (status) {
        case 'all': return ${script('All')};
        case 'modified': return ${script('Modified')};
        case 'added': return ${script('Added')};
        case 'deleted': return ${script('Deleted')};
        case 'renamed': return ${script('Renamed')};
        default: return ${script('Changed')};
      }
    }

    function formatFileCount(count) {
      return count === 1 ? ${script('1 file changed')} : ${script('{0} files changed')}.replace('{0}', count);
    }

    function formatSelectionSummary(totalCount, visibleCount, selectedCount) {
      if (selectedCount > 0) {
        return selectedCount === 1 ? ${script('1 selected')} : ${script('{0} selected')}.replace('{0}', selectedCount);
      }
      if (visibleCount !== totalCount) {
        return ${script('{0} of {1} visible')}.replace('{0}', visibleCount).replace('{1}', totalCount);
      }
      return '';
    }

  `;
}
