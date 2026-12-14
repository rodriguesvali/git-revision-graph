import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_WEBVIEW_MESSAGE_ARRAY_LENGTH,
  MAX_WEBVIEW_MESSAGE_STRING_LENGTH,
  isBoundedStringArray
} from '../src/webviewMessageValidation';
import {
  isRevisionGraphMessageAllowedForCurrentRepository,
  isRevisionGraphMessageAllowedForState,
  validateRevisionGraphMessage
} from '../src/revisionGraph/messageValidation';
import { validateCompareResultsWebviewMessage } from '../src/compareResults/messageValidation';
import { validateShowLogWebviewMessage } from '../src/showLog/messageValidation';
import { RevisionGraphViewState } from '../src/revisionGraphTypes';

test('Show Log validates and authorizes the exact selected reference kind', () => {
  const hash = 'a'.repeat(40);
  const state = { ...createReadyRevisionGraphState(), references: [
    { id: 'b', name: 'release', kind: 'branch' as const, hash, title: 'release' },
    { id: 't', name: 'release', kind: 'tag' as const, hash: 'b'.repeat(40), title: 'release' }
  ] };
  const source = { kind: 'target' as const, revision: 'release', label: 'release', refKind: 'branch' as const };
  const message = { type: 'show-log' as const, source };
  assert.deepEqual(validateRevisionGraphMessage(message), message);
  assert.equal(isRevisionGraphMessageAllowedForState(message, state), true);
  assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state, references: state.references.slice(1) }), false);
  assert.equal(validateRevisionGraphMessage({ type: 'show-log', source: { ...source, refKind: 'invalid' } }), undefined);
  const { refKind: _kind, ...missingKind } = source;
  assert.equal(validateRevisionGraphMessage({ type: 'show-log', source: missingKind }), undefined);
  assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, state, '/another'), false);
});

test('Apply Patch authorizes only exact clean HEAD, refusing same-hash aliases and stale targets', () => {
  const hash = 'a'.repeat(40);
  const state = { ...createReadyRevisionGraphState(), currentHeadName: 'main',
    references: [{ id: 'head', name: 'main', kind: 'head' as const, hash, title: 'main' }] };
  const message = { type: 'apply-patch' as const, refName: 'main', commitHash: hash };
  assert.deepEqual(validateRevisionGraphMessage(message), message);
  assert.equal(validateRevisionGraphMessage({ ...message, commitHash: '--bad' }), undefined);
  assert.equal(isRevisionGraphMessageAllowedForState(message, state), true);
  for (const changes of [{ isWorkspaceDirty: true }, { hasMergeConflicts: true }, { references: [] },
    { currentHeadName: undefined }, { hasUnsavedChanges: true }]) {
    assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state, ...changes }), false);
  }
  for (const kind of ['branch', 'tag', 'remote'] as const) {
    assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state,
      references: [{ ...state.references[0], kind }] }), false);
  }
  assert.equal(isRevisionGraphMessageAllowedForState({ ...message, commitHash: 'b'.repeat(40) }, state), false);
  assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, { ...state, loading: true }, state.repositoryPath), false);
  assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, state, '/another'), false);
});

test('legacy merge-visibility fields are ignored without affecting supported View options', () => {
  for (const showMergeCommits of [true, false, 'legacy']) {
    const message = validateRevisionGraphMessage({ type: 'set-projection-options',
      options: { showTags: false, showMergeCommits } });
    assert.deepEqual(message, { type: 'set-projection-options', options: { showTags: false } });
  }
});

test('Flow Governance authorizes package from main sources across form stages', () => {
  for (const sourceRefName of ['main', 'master', 'Latam/Main']) {
    const state: RevisionGraphViewState = {
      ...createReadyRevisionGraphState(),
      references: [{ id: 'main-ref', hash: 'main1', name: sourceRefName, kind: 'branch', title: sourceRefName }],
      flowGovernance: {
        enabled: true, configSource: 'repository', diagnostics: [], branchKinds: ['main'],
        references: [{ refName: sourceRefName, kind: 'main', isEphemeral: false, diagnostics: [] }]
      }
    };
    const action = { type: 'start-flow-branch', branchKind: 'package', sourceRefName, name: 'payment-validation', description: 'Validate payments' } as const;
    const messages: RevisionGraphProtocol.Message[] = [
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'package', sourceRefName },
      action,
      { type: 'preview-flow-form', requestId: 1, repositoryPath: state.repositoryPath!, action: {
        type: 'start-flow-branch', branchKind: 'package', sourceRefName, name: 'payment-validation'
      } },
      { type: 'submit-flow-form', requestId: 2, repositoryPath: state.repositoryPath!, action }
    ];
    for (const message of messages) {
      assert.deepEqual(validateRevisionGraphMessage(message), message);
      assert.equal(isRevisionGraphMessageAllowedForState(message, state), true, `${sourceRefName}: ${message.type}`);
      assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state, references: [] }), false);
      assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state, flowGovernance: { ...state.flowGovernance!, enabled: false } }), false);
      for (const kind of ['package', 'task', 'bug', 'hotfix', 'unknown'] as const) {
        assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state, flowGovernance: {
          ...state.flowGovernance!, references: [{ refName: sourceRefName, kind, isEphemeral: false, diagnostics: [] }]
        } }), false);
      }
      assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, state, '/another-repo'), false);
      if (message.type === 'preview-flow-form' || message.type === 'submit-flow-form') {
        assert.equal(isRevisionGraphMessageAllowedForState({ ...message, repositoryPath: '/another-repo' }, state), false);
      }
    }
  }
});

for (const branchKind of ['feature', 'bug'] as const) {
  test(`Flow Governance authorizes ${branchKind} from classified package sources across form stages`, () => {
    for (const sourceRefName of ['package', 'package/payment', 'Latam/Package/payment']) {
      const state: RevisionGraphViewState = {
        ...createReadyRevisionGraphState(),
        references: [{ id: 'package-ref', hash: 'package1', name: sourceRefName, kind: 'branch', title: sourceRefName }],
        flowGovernance: {
          enabled: true, configSource: 'repository', diagnostics: [], branchKinds: ['package'],
          references: [{ refName: sourceRefName, kind: 'package', isEphemeral: false, diagnostics: [] }]
        }
      };
      const action = { type: 'start-flow-branch', branchKind, sourceRefName, name: '42-payment', description: 'Payment change' } as const;
      const messages: RevisionGraphProtocol.Message[] = [
        { type: 'start-flow-branch', phase: 'prepare', branchKind, sourceRefName },
        action,
        { type: 'preview-flow-form', requestId: 1, repositoryPath: state.repositoryPath!, action: {
          type: 'start-flow-branch', branchKind, sourceRefName, name: '42-payment'
        } },
        { type: 'submit-flow-form', requestId: 2, repositoryPath: state.repositoryPath!, action },
        { type: 'improve-flow-branch-text', requestId: 3, branchKind, sourceRefName, branchName: '42-payment', text: 'Payment change' }
      ];
      for (const message of messages) {
        assert.deepEqual(validateRevisionGraphMessage(message), message);
        assert.equal(isRevisionGraphMessageAllowedForState(message, state), true, `${sourceRefName}: ${message.type}`);
        assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state, references: [] }), false);
        assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state, flowGovernance: { ...state.flowGovernance!, enabled: false } }), false);
        assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state, flowGovernance: { ...state.flowGovernance!, references: [] } }), false);
        assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, state, '/another-repo'), false);
        assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, { ...state, loading: true }, state.repositoryPath), false);
        if (message.type === 'preview-flow-form' || message.type === 'submit-flow-form') {
          assert.equal(isRevisionGraphMessageAllowedForState({ ...message, repositoryPath: '/another-repo' }, state), false);
        }
      }
      for (const otherKind of ['release', 'hotfix', 'task', 'package'] as const) {
        assert.equal(isRevisionGraphMessageAllowedForState({ ...action, branchKind: otherKind }, state), false);
      }
    }
  });
}

test('preview requests allow incomplete names but reject malformed or stale input', () => {
  const request = { type: 'preview-flow-form', requestId: 1, repositoryPath: '/workspace/repo', action: {
    type: 'start-flow-branch', branchKind: 'release', sourceRefName: 'main', name: ''
  } } as const;
  assert.deepEqual(validateRevisionGraphMessage({ ...request, action: { ...request.action, description: 'not needed' } }), request);
  for (const requestId of [0, -1, 1.5, NaN]) assert.equal(validateRevisionGraphMessage({ ...request, requestId }), undefined);
  assert.equal(validateRevisionGraphMessage({ ...request, action: { ...request.action, name: 'x'.repeat(241) } }), undefined);
  const state = { ...createReadyRevisionGraphState(), flowGovernance: {
    enabled: true, configSource: 'repository' as const, branchKinds: ['main'] as const, diagnostics: [],
    references: [{ refName: 'main', kind: 'main' as const, isEphemeral: false, diagnostics: [] }]
  } };
  assert.equal(isRevisionGraphMessageAllowedForState(request, state), true);
  assert.equal(isRevisionGraphMessageAllowedForState({ ...request, repositoryPath: '/other' }, state), false);
  assert.equal(isRevisionGraphMessageAllowedForState({ ...request, action: { ...request.action, sourceRefName: 'missing' } }, state), false);
  assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(request, { ...state, loading: true }, state.repositoryPath), false);
});

test('Flow form submissions reject malformed identities and preserve existing action authorization', () => {
  const action = { type: 'start-flow-branch', branchKind: 'release', sourceRefName: 'main', name: '2.0.0', description: 'Release' } as const;
  const message = { type: 'submit-flow-form', requestId: 1, repositoryPath: '/workspace/repo', action } as const;
  assert.deepEqual(validateRevisionGraphMessage(message), message);
  for (const requestId of [undefined, -1, 0, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(validateRevisionGraphMessage({ ...message, requestId }), undefined);
  }
  for (const badAction of [{ ...action, phase: 'prepare' }, { ...action, description: '' }, { type: 'submit-flow-form', action }, { type: 'checkout' }]) {
    assert.equal(validateRevisionGraphMessage({ ...message, action: badAction }), undefined);
  }
  const state = { ...createReadyRevisionGraphState(), flowGovernance: {
    enabled: true, configSource: 'repository' as const, branchKinds: ['main'] as const, diagnostics: [],
    references: [{ refName: 'main', kind: 'main' as const, isEphemeral: false, diagnostics: [] }]
  } };
  assert.equal(isRevisionGraphMessageAllowedForState(message, state), true);
  assert.equal(isRevisionGraphMessageAllowedForState({ ...message, repositoryPath: '/stale' }, state), false);
  assert.equal(isRevisionGraphMessageAllowedForState({ ...message, action: { ...action, sourceRefName: 'missing' } }, state), false);
});

test('Flow configuration recovery validates and scopes the requested repository', () => {
  for (const repositoryPath of [undefined, '', 42, 'x'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)]) {
    assert.equal(validateRevisionGraphMessage({ type: 'open-flow-config', repositoryPath }), undefined);
  }
  const message = { type: 'open-flow-config' as const, repositoryPath: '/workspace/repo' };
  assert.deepEqual(validateRevisionGraphMessage({ ...message, configPath: '/untrusted/path' }), message);
  const state = { ...createReadyRevisionGraphState(), flowGovernance: {
    enabled: false, configSource: 'invalid' as const, diagnostics: [], branchKinds: [], references: []
  } };
  assert.equal(isRevisionGraphMessageAllowedForState(message, state), true);
  assert.equal(isRevisionGraphMessageAllowedForState({ ...message, repositoryPath: '/other' }, state), false);
  assert.equal(isRevisionGraphMessageAllowedForState(message, { ...state, flowGovernance: { ...state.flowGovernance, saving: true } }), false);
  assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, state, '/other'), false);
  assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, { ...state, loading: true }, state.repositoryPath), false);
  assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, { ...state, viewMode: 'empty' }, state.repositoryPath), false);
});

test('validateRevisionGraphMessage rejects malformed graph messages', () => {
  assert.equal(validateRevisionGraphMessage(undefined), undefined);
  assert.equal(validateRevisionGraphMessage({}), undefined);
  assert.equal(validateRevisionGraphMessage({ type: 'open-source-control' }), undefined);
  assert.equal(validateRevisionGraphMessage({ type: 'checkout', refName: 'main', refKind: 'evil' }), undefined);
  assert.equal(validateRevisionGraphMessage({ type: 'checkout', refName: 'v1.0.0', refKind: 'tag' }), undefined);
  assert.equal(
    validateRevisionGraphMessage({ type: 'push-tag', refName: 'v1.0.0', label: 'v1.0.0', refKind: 'branch' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'publish-branch', refName: 'v1.0.0', label: 'v1.0.0', refKind: 'tag' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'delete', refName: 'stash', refKind: 'stash' }),
    undefined
  );
  assert.equal(validateRevisionGraphMessage({ type: 'set-projection-options', options: { showTags: 'yes' } }), undefined);
  assert.equal(validateRevisionGraphMessage({ type: 'set-projection-options', options: { layoutPreference: 'random' } }), undefined);
  assert.equal(
    validateRevisionGraphMessage({
      type: 'copy-commit-hash',
      commitHash: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'copy-ref-name', refName: 'main', refKind: 'commit' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'merge', refName: 'collision' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'merge', refName: 'collision', refKind: 'head', commitHash: 'head1' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'reset-to-commit', commitHash: 'tag1', label: 'v1.0.0', targetKind: 'evil', targetName: 'v1.0.0' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'reset-to-commit', commitHash: 'tag1', label: 'v1.0.0', targetKind: 'tag' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'load-trace', phase: '', durationMs: 1 }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'set-flow-governance-options', options: {} }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'start-flow-branch', phase: 'prepare', branchKind: 'release', sourceRefName: '' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'start-flow-branch', phase: 'prepare', branchKind: 'invalid', sourceRefName: 'main' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'start-flow-branch', branchKind: 'release', sourceRefName: 'main', name: '' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'start-flow-branch', branchKind: 'release', sourceRefName: '', name: '2.0.0' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'start-flow-branch', branchKind: 'task', sourceRefName: 'feature/demo', name: '' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'start-flow-branch', branchKind: 'release', sourceRefName: 'main', name: '2.0.0' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'feature',
      sourceRefName: 'main',
      name: 'checkout-redesign',
      description: '   '
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'hotfix',
      sourceRefName: 'main',
      name: 'INC-482-login-timeout'
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'bug',
      sourceRefName: 'release/1.0.0',
      name: 'BUG-731-payment-rounding'
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'feature',
      sourceRefName: 'main',
      name: '2.0.0',
      description: 'a'.repeat(2049)
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'prepare-flow-equalization',
      targetRefName: '',
      originRefName: 'main',
      description: 'Bring production forward'
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'prepare-flow-equalization',
      targetRefName: 'release/2.0.0',
      originRefName: 'main',
      description: ''
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'copy-flow-pr-context', sourceRefName: '', targetRefName: 'main' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'copy-flow-pr-context-field',
      sourceRefName: 'hotfix/INC-482-login-timeout',
      targetRefName: 'main',
      field: 'body'
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'open-flow-pr-url', sourceRefName: 'release/1.0.0', targetRefName: '' }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'set-flow-governance-options',
      options: { visibleKinds: ['main', 'evil'] }
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'set-flow-governance-options',
      options: { hideSyncBranches: 'yes' }
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({ type: 'load-trace', phase: 'webview.apply.update-state', durationMs: Infinity }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'load-trace',
      phase: 'webview.apply.update-state',
      durationMs: 1,
      detail: 'a'.repeat(2049)
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        revisionRange: {
          baseRevision: '',
          baseLabel: 'main',
          compareRevision: 'feature/demo',
          compareLabel: 'feature/demo'
        }
      }
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        revisionRange: {
          baseRevision: 'main',
          baseLabel: 'main',
          compareRevision: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1),
          compareLabel: 'feature/demo'
        }
      }
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        descendantFocus: {
          anchorRevision: '',
          anchorLabel: 'main'
        }
      }
    }),
    undefined
  );
  assert.equal(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        revisionRange: {
          baseRevision: 'main',
          baseLabel: 'main',
          compareRevision: 'feature/demo',
          compareLabel: 'feature/demo'
        },
        descendantFocus: {
          anchorRevision: 'main',
          anchorLabel: 'main'
        }
      }
    }),
    undefined
  );
});

test('validateRevisionGraphMessage accepts every revision graph layout preference', () => {
  for (const layoutPreference of ['auto', 'balanced', 'fast-two-layer', 'dfs-wide'] as const) {
    assert.deepEqual(validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: { layoutPreference }
    }), {
      type: 'set-projection-options',
      options: { layoutPreference }
    });
  }
});

test('validateRevisionGraphMessage accepts and sanitizes graph messages', () => {
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        refScope: 'local',
        showTags: false,
        unknown: 'ignored'
      }
    }),
    {
      type: 'set-projection-options',
      options: {
        refScope: 'local',
        showTags: false,
      }
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        descendantFocus: {
          anchorRevision: 'main',
          anchorLabel: 'main'
        }
      }
    }),
    {
      type: 'set-projection-options',
      options: {
        descendantFocus: {
          anchorRevision: 'main',
          anchorLabel: 'main'
        }
      }
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        descendantFocus: null
      }
    }),
    {
      type: 'set-projection-options',
      options: {
        descendantFocus: undefined
      }
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        refScope: 'remoteHead'
      }
    }),
    {
      type: 'set-projection-options',
      options: {
        refScope: 'remoteHead'
      }
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        revisionRange: {
          baseRevision: 'main',
          baseLabel: 'main',
          compareRevision: 'feature/demo',
          compareLabel: 'feature/demo'
        }
      }
    }),
    {
      type: 'set-projection-options',
      options: {
        revisionRange: {
          baseRevision: 'main',
          baseLabel: 'main',
          compareRevision: 'feature/demo',
          compareLabel: 'feature/demo'
        }
      }
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'set-projection-options',
      options: {
        revisionRange: null
      }
    }),
    {
      type: 'set-projection-options',
      options: {
        revisionRange: undefined
      }
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'checkout', refName: 'main', refKind: 'head' }),
    { type: 'checkout', refName: 'main', refKind: 'head' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'abort-merge' }),
    { type: 'abort-merge' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'refresh-with-empty-cache' }),
    { type: 'refresh-with-empty-cache' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'copy-ref-name', refName: 'main', refKind: 'head' }),
    { type: 'copy-ref-name', refName: 'main', refKind: 'head' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'merge',
      refName: 'collision',
      refKind: 'branch',
      commitHash: 'branch-collision'
    }),
    {
      type: 'merge',
      refName: 'collision',
      refKind: 'branch',
      commitHash: 'branch-collision'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'load-commit-short-stat', commitHash: 'head1' }),
    { type: 'load-commit-short-stat', commitHash: 'head1' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'open-commit-on-remote', commitHash: 'head1' }),
    { type: 'open-commit-on-remote', commitHash: 'head1' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'reset-to-commit',
      commitHash: 'tag1',
      label: 'v1.0.0',
      targetKind: 'tag',
      targetName: 'v1.0.0'
    }),
    {
      type: 'reset-to-commit',
      commitHash: 'tag1',
      label: 'v1.0.0',
      targetKind: 'tag',
      targetName: 'v1.0.0'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'reset-to-commit',
      commitHash: 'structural1',
      label: 'structural1',
      targetKind: 'commit'
    }),
    {
      type: 'reset-to-commit',
      commitHash: 'structural1',
      label: 'structural1',
      targetKind: 'commit',
      targetName: undefined
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'stash-save' }),
    { type: 'stash-save' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'stash-apply', refName: 'stash' }),
    { type: 'stash-apply', refName: 'stash' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'stash-pop', refName: 'stash' }),
    { type: 'stash-pop', refName: 'stash' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'stash-drop', refName: 'stash' }),
    { type: 'stash-drop', refName: 'stash' }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({ type: 'pull-current-head' }),
    { type: 'pull-current-head' }
  );
  assert.deepEqual(validateRevisionGraphMessage({ type: 'push-current-head', mode: 'normal' }),
    { type: 'push-current-head', mode: 'normal' });
  assert.equal(validateRevisionGraphMessage({ type: 'push-current-head', mode: 'force-with-lease' }), undefined);
  assert.equal(validateRevisionGraphMessage({ type: 'push-current-head', mode: 'force' }), undefined);
  for (const mode of ['normal', 'force-with-lease', 'force']) {
    const advanced = { type: 'advance-push', localBranch: 'main', commitHash: 'a'.repeat(40),
      remote: 'origin', remoteBranch: 'main', mode, includeTags: false, setUpstream: false };
    assert.deepEqual(validateRevisionGraphMessage(advanced), advanced);
  }
  assert.equal(validateRevisionGraphMessage({ type: 'push-current-head' }), undefined);
  assert.equal(validateRevisionGraphMessage({ type: 'push-current-head', mode: 'unsafe' }), undefined);
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'set-flow-governance-options',
      options: {
        enabled: true
      }
    }),
    {
      type: 'set-flow-governance-options',
      options: {
        enabled: true
      }
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      phase: 'prepare',
      branchKind: 'release',
      sourceRefName: 'main'
    }),
    {
      type: 'start-flow-branch',
      phase: 'prepare',
      branchKind: 'release',
      sourceRefName: 'main'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'release',
      sourceRefName: 'main',
      name: '2.0.0',
      description: 'Release train'
    }),
    {
      type: 'start-flow-branch',
      branchKind: 'release',
      sourceRefName: 'main',
      name: '2.0.0',
      description: 'Release train'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'feature',
      sourceRefName: 'main',
      name: 'checkout-redesign',
      description: 'Redesign the checkout experience'
    }),
    {
      type: 'start-flow-branch',
      branchKind: 'feature',
      sourceRefName: 'main',
      name: 'checkout-redesign',
      description: 'Redesign the checkout experience'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      phase: 'prepare',
      branchKind: 'package',
      sourceRefName: 'feature/demo'
    }),
    {
      type: 'start-flow-branch',
      phase: 'prepare',
      branchKind: 'package',
      sourceRefName: 'feature/demo'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'package',
      sourceRefName: 'feature/demo',
      name: 'payment-validation',
      description: 'Consolidate payment tasks before feature promotion'
    }),
    {
      type: 'start-flow-branch',
      branchKind: 'package',
      sourceRefName: 'feature/demo',
      name: 'payment-validation',
      description: 'Consolidate payment tasks before feature promotion'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'task',
      sourceRefName: 'feature/demo',
      name: '4312-adjust-timeout',
      description: 'Keep checkout requests bounded'
    }),
    {
      type: 'start-flow-branch',
      branchKind: 'task',
      sourceRefName: 'feature/demo',
      name: '4312-adjust-timeout',
      description: 'Keep checkout requests bounded'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'hotfix',
      sourceRefName: 'main',
      name: 'INC-482-login-timeout',
      description: 'Restore login availability'
    }),
    {
      type: 'start-flow-branch',
      branchKind: 'hotfix',
      sourceRefName: 'main',
      name: 'INC-482-login-timeout',
      description: 'Restore login availability'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'start-flow-branch',
      branchKind: 'bug',
      sourceRefName: 'release/1.0.0',
      name: 'BUG-731-payment-rounding',
      description: 'Correct payment rounding'
    }),
    {
      type: 'start-flow-branch',
      branchKind: 'bug',
      sourceRefName: 'release/1.0.0',
      name: 'BUG-731-payment-rounding',
      description: 'Correct payment rounding'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'prepare-flow-equalization',
      targetRefName: 'release/2.0.0',
      originRefName: 'release/1.9.0',
      description: 'Bring the stable fix forward'
    }),
    {
      type: 'prepare-flow-equalization',
      targetRefName: 'release/2.0.0',
      originRefName: 'release/1.9.0',
      description: 'Bring the stable fix forward'
    }
  );
  assert.deepEqual(
    validateRevisionGraphMessage({
      type: 'load-trace',
      phase: 'webview.apply.update-state',
      durationMs: 4.6,
      requestId: 7.2,
      detail: 'message=update-state; deliveryMs=3'
    }),
    {
      type: 'load-trace',
      phase: 'webview.apply.update-state',
      durationMs: 5,
      requestId: 7,
      detail: 'message=update-state; deliveryMs=3'
    }
  );
});

test('isRevisionGraphMessageAllowedForState restricts graph actions to known refs and commits', () => {
  const state = createReadyRevisionGraphState();

  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'load-trace', phase: 'webview.apply.update-state', durationMs: 1 }, state),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'checkout', refName: 'main', refKind: 'head' },
      state
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'checkout', refName: 'missing', refKind: 'branch' },
      state
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'create-branch', revision: 'structural1', label: 'structural1', refKind: 'commit' },
      state
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'copy-ref-name', refName: 'main', refKind: 'head' },
      state
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'load-commit-short-stat', commitHash: 'head1' },
      state
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'open-commit-on-remote', commitHash: 'missing' },
      state
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'copy-ref-name', refName: 'missing', refKind: 'branch' },
      state
    ),
    false
  );
  const collidingReferenceState: RevisionGraphViewState = {
    ...state,
    references: [
      ...state.references,
      {
        id: 'branch-collision::branch::collision',
        hash: 'branch-collision',
        name: 'collision',
        kind: 'branch',
        title: 'collision'
      },
      {
        id: 'tag-collision::tag::collision',
        hash: 'tag-collision',
        name: 'collision',
        kind: 'tag',
        title: 'collision'
      }
    ]
  };
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'merge',
        refName: 'collision',
        refKind: 'branch',
        commitHash: 'branch-collision'
      },
      collidingReferenceState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'merge',
        refName: 'collision',
        refKind: 'branch',
        commitHash: 'tag-collision'
      },
      collidingReferenceState
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'reset-to-commit',
        commitHash: 'tag1',
        label: 'v1.0.0',
        targetKind: 'tag',
        targetName: 'v1.0.0'
      },
      state
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'reset-to-commit',
        commitHash: 'structural1',
        label: 'structural1',
        targetKind: 'commit'
      },
      state
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'reset-to-commit',
        commitHash: 'head1',
        label: 'main',
        targetKind: 'head',
        targetName: 'main'
      },
      state
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'reset-to-commit',
        commitHash: 'tag1',
        label: 'v1.0.0',
        targetKind: 'tag',
        targetName: 'missing'
      },
      state
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'reset-to-commit',
        commitHash: 'stash1',
        label: 'stash',
        targetKind: 'stash',
        targetName: 'stash'
      },
      state
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'reset-to-commit',
        commitHash: 'head1',
        label: 'main',
        targetKind: 'branch',
        targetName: 'main'
      },
      {
        ...state,
        references: [
          ...state.references,
          { id: 'head1::branch::main', hash: 'head1', name: 'main', kind: 'branch', title: 'main' }
        ]
      }
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'push-tag', refName: 'v1.0.0', label: 'v1.0.0', refKind: 'tag' },
      state
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'abort-merge' }, state),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'abort-merge' },
      { ...state, hasMergeConflicts: true, hasConflictedMerge: false, isWorkspaceDirty: true }
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'abort-merge' },
      { ...state, hasMergeConflicts: true, hasConflictedMerge: true, isWorkspaceDirty: true }
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'stash-save' }, state),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'stash-save' }, { ...state, isWorkspaceDirty: true }),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'stash-save' },
      { ...state, isWorkspaceDirty: true, hasMergeConflicts: true }
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'stash-apply', refName: 'stash' }, state),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'stash-pop', refName: 'stash' }, state),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'stash-drop', refName: 'stash' }, state),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'stash-apply', refName: 'missing' }, state),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'pull-current-head' }, state),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({ type: 'push-current-head', mode: 'normal' }, state),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'push-current-head', mode: 'normal' },
      { ...state, currentHeadUpstreamName: undefined }
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'push-current-head', mode: 'normal' },
      { ...state, publishedLocalBranchNames: [] }
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'set-flow-governance-options', options: { enabled: false } },
      state
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'set-flow-governance-options', options: { enabled: false } },
      {
        ...state,
        flowGovernance: {
          enabled: true,
          configSource: 'workspace',
          diagnostics: [],
          branchKinds: ['main', 'sync', 'unknown'],
          references: []
        }
      }
    ),
    true
  );
  const governedFlowState: RevisionGraphViewState = {
    ...state,
    references: [
      ...state.references,
      { id: 'release1::branch::release/1.0.0', hash: 'release1', name: 'release/1.0.0', kind: 'branch', title: 'release/1.0.0' },
      { id: 'release2::branch::release/2.0.0', hash: 'release2', name: 'release/2.0.0', kind: 'branch', title: 'release/2.0.0' },
      { id: 'feature1::branch::feature/demo', hash: 'feature1', name: 'feature/demo', kind: 'branch', title: 'feature/demo' },
      { id: 'feature2::branch::feature/other', hash: 'feature2', name: 'feature/other', kind: 'branch', title: 'feature/other' },
      { id: 'package1::branch::package/payment-validation', hash: 'package1', name: 'package/payment-validation', kind: 'branch', title: 'package/payment-validation' },
      { id: 'package2::branch::package/release-validation', hash: 'package2', name: 'package/release-validation', kind: 'branch', title: 'package/release-validation' },
      { id: 'task1::branch::task/4312-adjust-timeout', hash: 'task1', name: 'task/4312-adjust-timeout', kind: 'branch', title: 'task/4312-adjust-timeout' },
      { id: 'task2::branch::task/4313-release-validation', hash: 'task2', name: 'task/4313-release-validation', kind: 'branch', title: 'task/4313-release-validation' },
      { id: 'bug1::branch::bug/BUG-731-payment-rounding', hash: 'bug1', name: 'bug/BUG-731-payment-rounding', kind: 'branch', title: 'bug/BUG-731-payment-rounding' },
      { id: 'sync1::branch::sync/demo', hash: 'sync1', name: 'sync/demo', kind: 'branch', title: 'sync/demo' }
    ],
    flowGovernance: {
      enabled: true,
      configSource: 'workspace',
      diagnostics: [],
      branchKinds: ['main', 'feature', 'package', 'task', 'bug', 'release', 'sync', 'unknown'],
      references: [
        { refName: 'main', kind: 'main', isEphemeral: false, diagnostics: [] },
        { refName: 'release/1.0.0', kind: 'release', isEphemeral: false, diagnostics: [] },
        { refName: 'release/2.0.0', kind: 'release', isEphemeral: false, diagnostics: [] },
        { refName: 'feature/demo', kind: 'feature', isEphemeral: false, diagnostics: [] },
        { refName: 'feature/other', kind: 'feature', isEphemeral: false, diagnostics: [] },
        {
          refName: 'package/payment-validation',
          kind: 'package',
          isEphemeral: false,
          diagnostics: [],
        },
        {
          refName: 'package/release-validation',
          kind: 'package',
          isEphemeral: false,
          diagnostics: [],
        },
        {
          refName: 'task/4312-adjust-timeout',
          kind: 'task',
          isEphemeral: false,
          diagnostics: [],
        },
        {
          refName: 'task/4313-release-validation',
          kind: 'task',
          isEphemeral: false,
          diagnostics: [],
        },
        {
          refName: 'bug/BUG-731-payment-rounding',
          kind: 'bug',
          isEphemeral: false,
          diagnostics: [],
        },
        {
          refName: 'sync/demo',
          kind: 'sync',
          isEphemeral: true,
          diagnostics: [],
        }
      ],
    }
  };
  assert.equal(
    isRevisionGraphMessageAllowedForState({
      type: 'improve-flow-branch-text',
      requestId: 3,
      sourceRefName: 'main',
      branchKind: 'hotfix',
      branchName: 'INC-42-payment-rounding',
      text: 'Next release'
    }, governedFlowState),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({
      type: 'improve-flow-branch-text',
      requestId: 6,
      sourceRefName: 'feature/demo',
      branchKind: 'task',
      branchName: '4312-rounding-copy',
      text: 'Adjust the payment rounding copy'
    }, governedFlowState),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({
      type: 'improve-flow-branch-text',
      requestId: 5,
      sourceRefName: 'main',
      branchKind: 'feature',
      branchName: 'payment-summary',
      text: 'Add a clearer payment summary'
    }, governedFlowState),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({
      type: 'improve-flow-branch-text',
      requestId: 4,
      sourceRefName: 'release/1.0.0',
      branchKind: 'bug',
      branchName: 'BUG-42-payment-rounding',
      text: 'Payment total is rounded incorrectly'
    }, governedFlowState),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState({
      type: 'cancel-flow-ai-text',
      requestId: 3,
      surface: 'hotfix',
      field: 'description'
    }, governedFlowState),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'release', sourceRefName: 'main' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'feature', sourceRefName: 'main' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'feature', sourceRefName: 'release/1.0.0' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'hotfix', sourceRefName: 'main' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'package', sourceRefName: 'feature/demo' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'package', sourceRefName: 'release/1.0.0' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'task', sourceRefName: 'feature/demo' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'task', sourceRefName: 'release/1.0.0' },
      governedFlowState
    ),
    true
  );
  for (const sourceRefName of ['release/1.0.0', 'feature/demo']) {
    assert.equal(
      isRevisionGraphMessageAllowedForState(
        { type: 'start-flow-branch', phase: 'prepare', branchKind: 'bug', sourceRefName },
        governedFlowState
      ),
      true
    );
  }
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', phase: 'prepare', branchKind: 'release', sourceRefName: 'release/1.0.0' },
      governedFlowState
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', branchKind: 'release', sourceRefName: 'main', name: '2.0.0', description: 'Release train' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', branchKind: 'feature', sourceRefName: 'main', name: 'checkout-redesign', description: 'Redesign checkout' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', branchKind: 'feature', sourceRefName: 'release/1.0.0', name: 'checkout-redesign', description: 'Redesign checkout' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'start-flow-branch',
        branchKind: 'package',
        sourceRefName: 'feature/demo',
        name: 'payment-validation',
        description: 'Consolidate payment tasks before feature promotion'
      },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', branchKind: 'task', sourceRefName: 'feature/demo', name: '4312-adjust-timeout', description: 'Adjust request timeout' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', branchKind: 'task', sourceRefName: 'release/1.0.0', name: '4312-adjust-timeout', description: 'Adjust release validation' },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'start-flow-branch',
        branchKind: 'hotfix',
        sourceRefName: 'main',
        name: 'INC-482-login-timeout',
        description: 'Restore login availability'
      },
      governedFlowState
    ),
    true
  );
  for (const sourceRefName of ['release/1.0.0', 'feature/demo']) {
    assert.equal(
      isRevisionGraphMessageAllowedForState(
        {
          type: 'start-flow-branch',
          branchKind: 'bug',
          sourceRefName,
          name: 'BUG-731-payment-rounding',
          description: 'Correct payment rounding'
        },
        governedFlowState
      ),
      true
    );
  }
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'start-flow-branch',
        branchKind: 'bug',
        sourceRefName: 'main',
        name: 'BUG-731-payment-rounding',
        description: 'Correct payment rounding'
      },
      governedFlowState
    ),
    false
  );
  for (const originRefName of ['main', 'release/1.0.0']) {
    assert.equal(
      isRevisionGraphMessageAllowedForState(
        {
          type: 'prepare-flow-equalization',
          targetRefName: 'release/2.0.0',
          originRefName,
          description: 'Bring the stable fix forward'
        },
        governedFlowState
      ),
      true
    );
  }
  for (const originRefName of ['main', 'release/1.0.0']) {
    assert.equal(
      isRevisionGraphMessageAllowedForState(
        {
          type: 'prepare-flow-equalization',
          targetRefName: 'feature/demo',
          originRefName,
          description: 'Bring the stable baseline into the feature'
        },
        governedFlowState
      ),
      true
    );
  }
  for (const originRefName of ['release/2.0.0', 'feature/demo']) {
    assert.equal(
      isRevisionGraphMessageAllowedForState(
        {
          type: 'prepare-flow-equalization',
          targetRefName: 'release/2.0.0',
          originRefName,
          description: 'Invalid origin'
        },
        governedFlowState
      ),
      false
    );
  }
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      {
        type: 'start-flow-branch',
        branchKind: 'package',
        sourceRefName: 'release/1.0.0',
        name: 'payment-validation',
        description: 'Invalid source'
      },
      governedFlowState
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', branchKind: 'task', sourceRefName: 'main', name: '4312-adjust-timeout', description: 'Adjust request timeout' },
      governedFlowState
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForState(
      { type: 'start-flow-branch', branchKind: 'release', sourceRefName: 'release/1.0.0', name: '2.0.0', description: 'Release train' },
      governedFlowState
    ),
    false
  );
});

test('isRevisionGraphMessageAllowedForCurrentRepository rejects stale repository-scoped graph actions', () => {
  const state = createReadyRevisionGraphState();

  assert.equal(
    isRevisionGraphMessageAllowedForCurrentRepository(
      { type: 'checkout', refName: 'main', refKind: 'head' },
      state,
      '/workspace/repo'
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForCurrentRepository(
      { type: 'checkout', refName: 'main', refKind: 'head' },
      state,
      '/workspace/other'
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForCurrentRepository(
      { type: 'load-commit-short-stat', commitHash: 'head1' },
      { ...state, loading: true, loadingLabel: 'Refreshing revision graph...' },
      '/workspace/repo'
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForCurrentRepository(
      { type: 'checkout', refName: 'main', refKind: 'head' },
      { ...state, loading: true, loadingLabel: 'Loading revision graph...' },
      '/workspace/repo'
    ),
    false
  );
  assert.equal(
    isRevisionGraphMessageAllowedForCurrentRepository(
      { type: 'refresh' },
      { ...state, loading: true, loadingLabel: 'Loading revision graph...' },
      '/workspace/other'
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForCurrentRepository(
      { type: 'refresh-with-empty-cache' },
      { ...state, loading: true, loadingLabel: 'Loading revision graph...' },
      '/workspace/other'
    ),
    true
  );
  assert.equal(
    isRevisionGraphMessageAllowedForCurrentRepository(
      { type: 'choose-repository' },
      { ...state, loading: true, loadingLabel: 'Loading revision graph...' },
      undefined
    ),
    true
  );
});

test('validateRevisionGraphMessage bounds and sanitizes Flow AI requests', () => {
  assert.deepEqual(validateRevisionGraphMessage({
    type: 'improve-flow-branch-text',
    requestId: 4,
    sourceRefName: 'main',
    branchKind: 'bug',
    branchName: 'BUG-42-payment-rounding',
    text: 'Stable release.'
  }), {
    type: 'improve-flow-branch-text',
    requestId: 4,
    sourceRefName: 'main',
    branchKind: 'bug',
    branchName: 'BUG-42-payment-rounding',
    text: 'Stable release.'
  });
  assert.deepEqual(validateRevisionGraphMessage({
    type: 'cancel-flow-ai-text',
    requestId: 4,
    surface: 'feature',
    field: 'description'
  }), {
    type: 'cancel-flow-ai-text',
    requestId: 4,
    surface: 'feature',
    field: 'description'
  });
  assert.deepEqual(validateRevisionGraphMessage({
    type: 'improve-flow-branch-text',
    requestId: 5,
    sourceRefName: 'main',
    branchKind: 'feature',
    branchName: 'payment-summary',
    text: 'Add a clearer payment summary'
  }), {
    type: 'improve-flow-branch-text',
    requestId: 5,
    sourceRefName: 'main',
    branchKind: 'feature',
    branchName: 'payment-summary',
    text: 'Add a clearer payment summary'
  });
  assert.deepEqual(validateRevisionGraphMessage({
    type: 'improve-flow-branch-text',
    requestId: 6,
    sourceRefName: 'feature/demo',
    branchKind: 'task',
    branchName: '4312-rounding-copy',
    text: 'Adjust the payment rounding copy'
  }), {
    type: 'improve-flow-branch-text',
    requestId: 6,
    sourceRefName: 'feature/demo',
    branchKind: 'task',
    branchName: '4312-rounding-copy',
    text: 'Adjust the payment rounding copy'
  });

  assert.equal(validateRevisionGraphMessage({
    type: 'improve-flow-pr-text',
    requestId: -1,
    sourceRefName: 'release/2.0.0',
    targetRefName: 'main',
    field: 'title',
    title: 'Release',
    description: 'Promotion details'
  }), undefined);
  assert.equal(validateRevisionGraphMessage({
    type: 'improve-flow-branch-text',
    requestId: 5,
    sourceRefName: 'main',
    branchKind: 'hotfix',
    branchName: 'INC-42-payment-rounding',
    text: 'x'.repeat(2049)
  }), undefined);
  assert.equal(validateRevisionGraphMessage({
    type: 'improve-flow-branch-text',
    requestId: 6,
    sourceRefName: 'main',
    branchKind: 'sync',
    branchName: 'payment-rounding',
    text: 'New payment behavior'
  }), undefined);
  assert.equal(validateRevisionGraphMessage({
    type: 'cancel-flow-ai-text',
    requestId: 5,
    surface: 'release',
    field: 'title'
  }), undefined);
});

test('validateCompareResultsWebviewMessage rejects malformed compare result messages', () => {
  assert.equal(validateCompareResultsWebviewMessage({ type: 'base' }), undefined);
  assert.equal(validateCompareResultsWebviewMessage({ type: 'copyFileName', itemIds: 'file:0' }), undefined);
  assert.equal(
    validateCompareResultsWebviewMessage({
      type: 'copyFileName',
      itemIds: Array.from({ length: MAX_WEBVIEW_MESSAGE_ARRAY_LENGTH + 1 }, (_, index) => `file:${index}`)
    }),
    undefined
  );
  assert.deepEqual(
    validateCompareResultsWebviewMessage({ type: 'copyFullPath', itemIds: ['file:0'] }),
    { type: 'copyFullPath', itemIds: ['file:0'] }
  );
  assert.deepEqual(
    validateCompareResultsWebviewMessage({ type: 'copyBriefing' }),
    { type: 'copyBriefing' }
  );
  assert.deepEqual(
    validateCompareResultsWebviewMessage({ type: 'cancelBriefing' }),
    { type: 'cancelBriefing' }
  );
  assert.deepEqual(
    validateCompareResultsWebviewMessage({ type: 'generateBriefing' }),
    { type: 'generateBriefing' }
  );
  assert.deepEqual(
    validateCompareResultsWebviewMessage({ type: 'unifiedDiff' }),
    { type: 'unifiedDiff' }
  );
});

test('validateShowLogWebviewMessage rejects malformed show log messages', () => {
  for (const commitHashes of [undefined, [], 'abc', [''], ['  '], [1], Array(1001).fill('abc')]) {
    assert.equal(validateShowLogWebviewMessage({ type: 'formatPatch', commitHashes }), undefined);
  }
  assert.deepEqual(validateShowLogWebviewMessage({ type: 'formatPatch', commitHashes: ['abc', 'def'] }),
    { type: 'formatPatch', commitHashes: ['abc', 'def'] });
  assert.equal(validateShowLogWebviewMessage({ type: 'toggleShowAllBranches', value: 'true' }), undefined);
  assert.equal(validateShowLogWebviewMessage({ type: 'openFile', commitHash: 'abc123' }), undefined);
  assert.equal(validateShowLogWebviewMessage({ type: 'revertFileToCommit', commitHash: 'abc123' }), undefined);
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'setFilterText',
      value: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1),
      sourceToken: '1'
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({ type: 'setFilterText', value: 'Ada' }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'setFilterText',
      value: 'Ada',
      sourceToken: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'openCommitDetails',
      commitHash: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'compareCommits',
      baseCommitHash: 'abc123',
      compareCommitHash: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'compareCommitWithWorktree',
      commitHash: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'resetToCommit',
      commitHash: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'checkoutCommit',
      commitHash: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'createTagFromCommit',
      commitHash: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'copyCommitHash',
      commitHash: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'copyReferenceName',
      commitHash: 'abc123',
      refName: ''
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'copyReferenceName',
      commitHash: 'abc123',
      refName: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'cherryPickCommits',
      commitHashes: []
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'cherryPickCommits',
      commitHashes: ['abc123', '']
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'cherryPickCommits',
      commitHashes: ['abc123', '   ']
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'cherryPickCommits',
      commitHashes: ['abc123', 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)]
    }),
    undefined
  );
  assert.equal(
    validateShowLogWebviewMessage({
      type: 'openCommitOnRemote',
      commitHash: 'a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)
    }),
    undefined
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'openFile', commitHash: 'abc123', changeId: 'abc123:0' }),
    { type: 'openFile', commitHash: 'abc123', changeId: 'abc123:0' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'revertFileToCommit', commitHash: 'abc123', changeId: 'abc123:1' }),
    { type: 'revertFileToCommit', commitHash: 'abc123', changeId: 'abc123:1' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'compareCommits', baseCommitHash: 'abc123', compareCommitHash: 'def456' }),
    { type: 'compareCommits', baseCommitHash: 'abc123', compareCommitHash: 'def456' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'compareCommitWithWorktree', commitHash: 'abc123' }),
    { type: 'compareCommitWithWorktree', commitHash: 'abc123' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'resetToCommit', commitHash: 'abc123' }),
    { type: 'resetToCommit', commitHash: 'abc123' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'checkoutCommit', commitHash: 'abc123' }),
    { type: 'checkoutCommit', commitHash: 'abc123' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'createTagFromCommit', commitHash: 'abc123' }),
    { type: 'createTagFromCommit', commitHash: 'abc123' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'copyCommitHash', commitHash: 'abc123' }),
    { type: 'copyCommitHash', commitHash: 'abc123' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'copyReferenceName', commitHash: 'abc123', refName: 'origin/main' }),
    { type: 'copyReferenceName', commitHash: 'abc123', refName: 'origin/main' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'cherryPickCommits', commitHashes: ['abc123', 'def456'] }),
    { type: 'cherryPickCommits', commitHashes: ['abc123', 'def456'] }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'openCommitOnRemote', commitHash: 'abc123' }),
    { type: 'openCommitOnRemote', commitHash: 'abc123' }
  );
  assert.deepEqual(
    validateShowLogWebviewMessage({ type: 'setFilterText', value: 'Ada', sourceToken: '1' }),
    { type: 'setFilterText', value: 'Ada', sourceToken: '1' }
  );
});

test('isBoundedStringArray rejects oversized items', () => {
  assert.equal(isBoundedStringArray(['ok']), true);
  assert.equal(isBoundedStringArray(['a'.repeat(MAX_WEBVIEW_MESSAGE_STRING_LENGTH + 1)]), false);
});

function createReadyRevisionGraphState(): RevisionGraphViewState {
  return {
    viewMode: 'ready',
    hasRepositories: true,
    repositoryPath: '/workspace/repo',
    currentHeadName: 'main',
    currentHeadUpstreamName: 'origin/main',
    publishedLocalBranchNames: ['main'],
    isWorkspaceDirty: false,
    hasMergeConflicts: false,
    hasConflictedMerge: false,
    projectionOptions: {
      refScope: 'all',
      layoutPreference: 'auto',
      showTags: true,
      showRemoteBranches: true,
      showStashes: true,
      showCurrentBranchDescendants: true,
      revisionRange: undefined,
      descendantFocus: undefined
    },
    mergeBlockedTargets: [],
    primaryAncestorNextByHash: {},
    scene: {
      nodes: [
        {
          hash: 'head1',
          row: 0,
          lane: 0,
          x: 0,
          refs: [{ name: 'main', kind: 'head' }],
          author: 'Ada',
          date: '2026-04-28',
          subject: 'Main'
        },
        {
          hash: 'tag1',
          row: 1,
          lane: 0,
          x: 0,
          refs: [{ name: 'v1.0.0', kind: 'tag' }],
          author: 'Ada',
          date: '2026-04-28',
          subject: 'Tag'
        },
        {
          hash: 'stash1',
          row: 2,
          lane: 0,
          x: 0,
          refs: [{ name: 'stash', kind: 'stash' }],
          author: 'Ada',
          date: '2026-04-28',
          subject: 'Stash'
        },
        {
          hash: 'structural1',
          row: 3,
          lane: 0,
          x: 0,
          refs: [],
          author: 'Ada',
          date: '2026-04-28',
          subject: 'Structural'
        }
      ],
      edges: [],
      laneCount: 1,
      rowCount: 4
    },
    nodeLayouts: [],
    references: [
      { id: 'head1::head::main', hash: 'head1', name: 'main', kind: 'head', title: 'main' },
      { id: 'tag1::tag::v1.0.0', hash: 'tag1', name: 'v1.0.0', kind: 'tag', title: 'v1.0.0' },
      { id: 'stash1::stash::stash', hash: 'stash1', name: 'stash', kind: 'stash', title: 'stash' }
    ],
    sceneLayoutKey: 'head1:0:0|tag1:0:0|stash1:0:0|structural1:0:0',
    baseCanvasWidth: 320,
    baseCanvasHeight: 480,
    emptyMessage: undefined,
    loading: false,
    loadingLabel: undefined,
    errorMessage: undefined
  };
}

test('graph file opening validates an immutable known commit and current repository', () => {
  const commitHash = 'a'.repeat(40);
  const message = { type: 'open-file-at-revision', commitHash } as const;
  assert.deepEqual(validateRevisionGraphMessage(message), message);
  for (const hash of ['', 'main', '--option', 'a'.repeat(65)]) {
    assert.equal(validateRevisionGraphMessage({ ...message, commitHash: hash }), undefined);
  }
  const base = createReadyRevisionGraphState();
  const state = { ...base, scene: { ...base.scene, nodes: base.scene.nodes.map(node => ({ ...node, hash: commitHash })) } };
  assert.equal(isRevisionGraphMessageAllowedForState(message, state), true);
  assert.equal(isRevisionGraphMessageAllowedForState({ ...message, commitHash: 'b'.repeat(40) }, state), false);
  assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, state, '/other'), false);
  assert.equal(isRevisionGraphMessageAllowedForCurrentRepository(message, { ...state, loading: true }, state.repositoryPath), false);
});
