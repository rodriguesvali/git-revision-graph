import test from 'node:test';
import assert from 'node:assert/strict';

import { RefActionServices } from '../src/refActions';
import {
  DEFAULT_FLOW_CONFIG,
  getFlowBranchStartSyncPolicy,
  loadFlowRemoteBranchCommit,
  prepareFlowBranchStart,
  resolveFlowBranchName,
  resolveFlowReleaseBranchName,
  startFlowBranch,
  startFlowReleaseBranch
} from '../src/revisionGraph/flow';
import { RefType } from '../src/git';
import { createBranch, createHead, createRepository } from './fakes';

test('Flow Governance release branch names follow the configured release pattern', () => {
  assert.deepEqual(
    resolveFlowReleaseBranchName('2.0.0', DEFAULT_FLOW_CONFIG),
    { ok: true, branchName: 'release/2.0.0' }
  );
  assert.deepEqual(
    resolveFlowReleaseBranchName('release/2.0.0', DEFAULT_FLOW_CONFIG),
    { ok: true, branchName: 'release/2.0.0' }
  );
  assert.deepEqual(
    resolveFlowReleaseBranchName('2026.07', {
      patterns: {
        ...DEFAULT_FLOW_CONFIG.patterns,
        release: '^releases/.+'
      }
    }),
    { ok: true, branchName: 'releases/2026.07' }
  );
  assert.equal(
    resolveFlowReleaseBranchName('bad release name', DEFAULT_FLOW_CONFIG).ok,
    false
  );
});

test('Flow Governance rejects an unsafe branch pattern supplied outside config normalization', () => {
  const config = {
    patterns: {
      ...DEFAULT_FLOW_CONFIG.patterns,
      feature: '^(a+)+$'
    }
  };

  const result = resolveFlowBranchName('feature', `${'a'.repeat(128)}!`, config);

  assert.equal(result.ok, false);
  assert.match(result.message ?? '', /nested or ambiguous repeated groups/);
});

test('Flow Governance canonicalizes configured case pairs for every startable branch kind', () => {
  const cases = [
    ['release', '^Latam/[rR]elease/.+$', 'Latam/Release/2.0.0', 'Latam/release/2.0.0'],
    ['package', '^Latam/[pP]ackage/.+$', 'Latam/Package/payment', 'Latam/package/payment'],
    ['feature', '^Latam/[fF]eature/.+$', 'Latam/Feature/payment', 'Latam/feature/payment'],
    ['task', '^Latam/[tT]ask/.+$', 'Latam/Task/4312-payment', 'Latam/task/4312-payment'],
    ['bug', '^Latam/[bB]ug/.+$', 'Latam/Bug/731-payment', 'Latam/bug/731-payment'],
    ['hotfix', '^Latam/[Hh]otfix/.+$', 'Latam/hotfix/INC-482', 'Latam/Hotfix/INC-482']
  ] as const;

  for (const [kind, pattern, input, expected] of cases) {
    const config = {
      patterns: {
        ...DEFAULT_FLOW_CONFIG.patterns,
        [kind]: pattern
      }
    };
    assert.deepEqual(
      resolveFlowBranchName(kind, input, config),
      { ok: true, branchName: expected }
    );
    assert.deepEqual(
      resolveFlowBranchName(kind, expected.slice(expected.lastIndexOf('/') + 1), config),
      { ok: true, branchName: expected }
    );
  }
});

test('Flow Governance keeps full matching names when a pattern has no deterministic prefix', () => {
  const config = {
    patterns: {
      ...DEFAULT_FLOW_CONFIG.patterns,
      feature: '^(?:feature|Feature)/.+$'
    }
  };

  assert.deepEqual(
    resolveFlowBranchName('feature', 'Feature/payment', config),
    { ok: true, branchName: 'Feature/payment' }
  );
  assert.equal(resolveFlowBranchName('feature', 'payment', config).ok, false);
});

test('Flow Governance selects synchronization policy from the governed branch source model', () => {
  assert.equal(getFlowBranchStartSyncPolicy('release'), 'exact-sync');
  assert.equal(getFlowBranchStartSyncPolicy('package'), 'exact-sync');
  assert.equal(getFlowBranchStartSyncPolicy('feature'), 'exact-sync');
  assert.equal(getFlowBranchStartSyncPolicy('hotfix'), 'exact-sync');
  assert.equal(getFlowBranchStartSyncPolicy('task'), 'not-behind');
  assert.equal(getFlowBranchStartSyncPolicy('bug'), 'not-behind');
});

test('Flow Governance opens the release form preflight immediately when main is synchronized', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 0, { remote: 'origin', name: 'main' })
  });
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'release',
    sourceBranch: 'main'
  }, createReleaseServices({ confirmations }));

  assert.equal(ready, true);
  assert.deepEqual(confirmations, []);
  assert.deepEqual(repository.calls.fetch, [{
    remote: 'origin',
    ref: 'refs/heads/main:refs/remotes/origin/main'
  }]);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance synchronizes a behind main after confirmation before opening the release form', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 2, { remote: 'origin', name: 'main' })
  });
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
  const refreshes: unknown[] = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'release',
    sourceBranch: 'main'
  }, createReleaseServices({ confirmations, confirmResult: true, refreshes }));

  assert.equal(ready, true);
  assert.match(confirmations[0]?.message ?? '', /main is not synchronized with origin\/main \(2 behind\)/);
  assert.equal(confirmations[0]?.confirmLabel, 'Synchronize and Continue');
  assert.deepEqual(repository.calls.fetch, [{
    remote: 'origin',
    ref: 'refs/heads/main:refs/remotes/origin/main'
  }]);
  assert.deepEqual(repository.calls.pull, [true]);
  assert.deepEqual(repository.calls.push, []);
  assert.equal(refreshes.length, 1);
});

test('Flow Governance keeps the release form closed when synchronization is declined', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 1, { remote: 'origin', name: 'main' })
  });

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'release',
    sourceBranch: 'main'
  }, createReleaseServices({ confirmResult: false }));

  assert.equal(ready, false);
  assert.deepEqual(repository.calls.fetch, [{
    remote: 'origin',
    ref: 'refs/heads/main:refs/remotes/origin/main'
  }]);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance keeps the release form closed when synchronization fails', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 1, { remote: 'origin', name: 'main' })
  });
  repository.pull = async () => {
    throw new Error('remote unavailable');
  };
  const errors: string[] = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'release',
    sourceBranch: 'main'
  }, createReleaseServices({ confirmResult: true, errors }));

  assert.equal(ready, false);
  assert.deepEqual(repository.calls.fetch, [{
    remote: 'origin',
    ref: 'refs/heads/main:refs/remotes/origin/main'
  }]);
  assert.match(errors[0] ?? '', /Could not synchronize the current branch.*remote unavailable/);
});

test('Flow Governance fetches before checking whether main is behind for a new feature', async () => {
  const head = createHead('main', 0, 0, { remote: 'origin', name: 'main' });
  const repository = createRepository({ root: '/workspace/repo', head });
  const originalFetch = repository.fetch.bind(repository);
  const loadingEvents: string[] = [];
  repository.fetch = async (options) => {
    loadingEvents.push('fetch');
    await originalFetch(options);
    (head as { behind: number | undefined }).behind = 2;
  };
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'feature',
    sourceBranch: 'main'
  }, createReleaseServices({ confirmations, confirmResult: true }), {
    async runWithRemoteFetchLoading(operation) {
      loadingEvents.push('show:Fetching remotes...');
      try {
        return await operation();
      } finally {
        loadingEvents.push('hide');
      }
    }
  });

  assert.equal(ready, true);
  assert.deepEqual(repository.calls.fetch, [{
    remote: 'origin',
    ref: 'refs/heads/main:refs/remotes/origin/main'
  }]);
  assert.match(confirmations[0]?.message ?? '', /2 behind.*before starting a new feature/);
  assert.deepEqual(repository.calls.pull, [true]);
  assert.deepEqual(loadingEvents, ['show:Fetching remotes...', 'fetch', 'hide']);
});

test('Flow Governance keeps the branch form closed when upstream fetch fails', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('main', 0, 1, { remote: 'origin', name: 'main' })
  });
  repository.fetch = async () => {
    throw new Error('fetch unavailable');
  };
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
  const errors: string[] = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'feature',
    sourceBranch: 'main'
  }, createReleaseServices({ confirmations, errors }));

  assert.equal(ready, false);
  assert.deepEqual(confirmations, []);
  assert.match(errors[0] ?? '', /Could not fetch origin\/main before checking main synchronization.*fetch unavailable/);
});

test('Flow Governance publishes an untracked source before opening the branch form', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo'),
    remotes: [{
      name: 'origin',
      fetchUrl: 'https://github.com/example/repository.git',
      pushUrl: 'https://github.com/example/repository.git',
      isReadOnly: false
    }]
  });
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
  const refreshes: unknown[] = [];
  const loadingEvents: string[] = [];
  const progressEvents: string[] = [];
  let publicationChecks = 0;

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'task',
    sourceBranch: 'feature/demo'
  }, createReleaseServices({
    confirmations,
    confirmResult: true,
    remoteNames: ['origin'],
    refreshes,
    progressEvents
  }), {
    async runWithRemoteFetchLoading(operation) {
      loadingEvents.push('show:Fetching remotes...');
      try {
        return await operation();
      } finally {
        loadingEvents.push('hide');
      }
    },
    async checkSourcePublication(_repository, remoteName, sourceRefName) {
      publicationChecks += 1;
      return publicationChecks === 1
        ? { status: 'unpublished', remoteName, sourceRefName }
        : { status: 'ready', remoteName, sourceRefName, localAhead: 0, remoteAhead: 0 };
    }
  });

  assert.equal(ready, true);
  assert.deepEqual(confirmations, [{
    message: 'feature/demo is not available on origin. Publish it before starting a new task?',
    confirmLabel: 'Publish and Continue'
  }]);
  assert.deepEqual(repository.calls.push, [{
    remoteName: 'origin',
    branchName: 'feature/demo',
    setUpstream: true
  }]);
  assert.deepEqual(loadingEvents, [
    'show:Fetching remotes...',
    'hide',
    'show:Fetching remotes...',
    'hide'
  ]);
  assert.deepEqual(progressEvents, [
    'start:subtle:Publishing branch feature/demo...',
    'stop'
  ]);
  assert.equal(refreshes.length, 1);
});

test('Flow Governance keeps the branch form closed when source publication is declined', async () => {
  const repository = createRepository({ root: '/workspace/repo', head: createHead('feature/demo') });

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'task',
    sourceBranch: 'feature/demo'
  }, createReleaseServices({ remoteNames: ['origin'], confirmResult: false }), {
    async runWithRemoteFetchLoading(operation) { return operation(); },
    async checkSourcePublication(_repository, remoteName, sourceRefName) {
      return { status: 'unpublished', remoteName, sourceRefName };
    }
  });

  assert.equal(ready, false);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance allows an untracked local-only source when no remote is configured', async () => {
  const repository = createRepository({ root: '/workspace/repo', head: createHead('feature/demo') });
  let sourceChecked = false;

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'task',
    sourceBranch: 'feature/demo'
  }, createReleaseServices(), {
    async runWithRemoteFetchLoading(operation) { return operation(); },
    async checkSourcePublication() {
      sourceChecked = true;
      return { status: 'unknown', remoteName: 'origin', sourceRefName: 'feature/demo' };
    }
  });

  assert.equal(ready, true);
  assert.equal(sourceChecked, false);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance blocks untracked source publication to a read-only remote', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo'),
    remotes: [{ name: 'origin', isReadOnly: true }]
  });
  const warnings: string[] = [];
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'task',
    sourceBranch: 'feature/demo'
  }, createReleaseServices({ remoteNames: ['origin'], warnings, confirmations }), {
    async runWithRemoteFetchLoading(operation) { return operation(); },
    async checkSourcePublication(_repository, remoteName, sourceRefName) {
      return { status: 'unpublished', remoteName, sourceRefName };
    }
  });

  assert.equal(ready, false);
  assert.match(warnings[0] ?? '', /origin is read-only.*cannot be published or updated/);
  assert.deepEqual(confirmations, []);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance keeps the branch form closed when source publication cannot be revalidated', async () => {
  const repository = createRepository({ root: '/workspace/repo', head: createHead('feature/demo') });
  const warnings: string[] = [];
  let publicationChecks = 0;

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'task',
    sourceBranch: 'feature/demo'
  }, createReleaseServices({
    remoteNames: ['origin'],
    confirmResult: true,
    warnings
  }), {
    async runWithRemoteFetchLoading(operation) { return operation(); },
    async checkSourcePublication(_repository, remoteName, sourceRefName) {
      publicationChecks += 1;
      return publicationChecks === 1
        ? { status: 'unpublished', remoteName, sourceRefName }
        : { status: 'unknown', remoteName, sourceRefName, detail: 'remote unavailable' };
    }
  });

  assert.equal(ready, false);
  assert.equal(repository.calls.push.length, 1);
  assert.match(warnings[0] ?? '', /was pushed, but could not be confirmed as synchronized/);
});

test('Flow Governance allows a task from an ahead-only feature after fetching', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo', 2, 0, { remote: 'origin', name: 'feature/demo' })
  });
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'task',
    sourceBranch: 'feature/demo'
  }, createReleaseServices({ confirmations }));

  assert.equal(ready, true);
  assert.deepEqual(repository.calls.fetch, [{
    remote: 'origin',
    ref: 'refs/heads/feature/demo:refs/remotes/origin/feature/demo'
  }]);
  assert.deepEqual(confirmations, []);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance synchronizes a behind-only feature before starting a task', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo', 0, 1, { remote: 'origin', name: 'feature/demo' })
  });
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'task',
    sourceBranch: 'feature/demo'
  }, createReleaseServices({ confirmations, confirmResult: true }));

  assert.equal(ready, true);
  assert.match(confirmations[0]?.message ?? '', /1 behind.*before starting a new task/);
  assert.deepEqual(repository.calls.pull, [true]);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance blocks a task when its feature has diverged from upstream', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/demo', 2, 1, { remote: 'origin', name: 'feature/demo' })
  });
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
  const warnings: string[] = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'task',
    sourceBranch: 'feature/demo'
  }, createReleaseServices({ confirmations, warnings }));

  assert.equal(ready, false);
  assert.deepEqual(confirmations, []);
  assert.match(warnings[0] ?? '', /has diverged from origin\/feature\/demo.*Reconcile the branch manually/);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance fast-forwards a behind non-current release base without switching branches', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/active'),
    refs: [
      createBranch({
        type: RefType.Head,
        name: 'main',
        behind: 1,
        upstream: { remote: 'origin', name: 'main' }
      })
    ]
  });
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
  const refreshes: unknown[] = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'release',
    sourceBranch: 'main'
  }, createReleaseServices({ confirmations, confirmResult: true, refreshes }));

  assert.equal(ready, true);
  assert.equal(confirmations[0]?.confirmLabel, 'Synchronize and Continue');
  assert.deepEqual(repository.calls.checkout, []);
  assert.deepEqual(repository.calls.pull, []);
  assert.deepEqual(repository.calls.fetch, [
    { remote: 'origin', ref: 'refs/heads/main:refs/remotes/origin/main' },
    { remote: 'origin', ref: 'refs/heads/main:refs/heads/main' }
  ]);
  assert.equal(refreshes.length, 1);
});

test('Flow Governance blocks divergent non-current release bases after confirmation', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/active'),
    refs: [
      createBranch({
        type: RefType.Head,
        name: 'main',
        ahead: 1,
        behind: 1,
        upstream: { remote: 'origin', name: 'main' }
      })
    ]
  });
  const warnings: string[] = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'release',
    sourceBranch: 'main'
  }, createReleaseServices({ confirmResult: true, warnings }));

  assert.equal(ready, false);
  assert.match(warnings[0] ?? '', /cannot be synchronized safely while another branch is checked out/);
  assert.deepEqual(repository.calls.fetch, [{
    remote: 'origin',
    ref: 'refs/heads/main:refs/remotes/origin/main'
  }]);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance keeps the release form closed when non-current fast-forward fails', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    head: createHead('feature/active'),
    refs: [
      createBranch({
        type: RefType.Head,
        name: 'main',
        behind: 1,
        upstream: { remote: 'origin', name: 'main' }
      })
    ]
  });
  const originalFetch = repository.fetch.bind(repository);
  repository.fetch = async (options) => {
    if (options?.ref?.includes(':refs/heads/')) {
      throw new Error('fetch failed');
    }
    await originalFetch(options);
  };
  const errors: string[] = [];

  const ready = await prepareFlowBranchStart(repository, {
    kind: 'release',
    sourceBranch: 'main'
  }, createReleaseServices({ confirmResult: true, errors }));

  assert.equal(ready, false);
  assert.match(errors[0] ?? '', /Could not synchronize main with origin\/main.*fetch failed/);
});

test('Flow Governance feature branch names follow the configured feature pattern', () => {
  assert.deepEqual(
    resolveFlowBranchName('feature', 'checkout-redesign', DEFAULT_FLOW_CONFIG),
    { ok: true, branchName: 'feature/checkout-redesign' }
  );
  assert.deepEqual(
    resolveFlowBranchName('feature', 'feature/checkout-redesign', DEFAULT_FLOW_CONFIG),
    { ok: true, branchName: 'feature/checkout-redesign' }
  );
  assert.equal(
    resolveFlowBranchName('feature', 'bad feature name', DEFAULT_FLOW_CONFIG).ok,
    false
  );
});

test('Flow Governance task branch names combine the Dev Task number and short name', () => {
  assert.deepEqual(
    resolveFlowBranchName('task', '4312-adjust-timeout', DEFAULT_FLOW_CONFIG),
    { ok: true, branchName: 'task/4312-adjust-timeout' }
  );
  assert.equal(
    resolveFlowBranchName('task', '4312 adjust timeout', DEFAULT_FLOW_CONFIG).ok,
    false
  );
});

test('Flow Governance hotfix branch names combine the Hotfix ID and short name', () => {
  assert.deepEqual(
    resolveFlowBranchName('hotfix', 'INC-482-login-timeout', DEFAULT_FLOW_CONFIG),
    { ok: true, branchName: 'hotfix/INC-482-login-timeout' }
  );
  assert.equal(
    resolveFlowBranchName('hotfix', 'INC 482 login timeout', DEFAULT_FLOW_CONFIG).ok,
    false
  );
});

test('Flow Governance bug branch names combine the Bug ID and short name', () => {
  assert.deepEqual(
    resolveFlowBranchName('bug', 'BUG-731-payment-rounding', DEFAULT_FLOW_CONFIG),
    { ok: true, branchName: 'bug/BUG-731-payment-rounding' }
  );
  assert.equal(
    resolveFlowBranchName('bug', 'BUG 731 payment rounding', DEFAULT_FLOW_CONFIG).ok,
    false
  );
});

test('Flow Governance starts a local release branch from main', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const informationMessages: string[] = [];
  const upstreamClears: string[] = [];
  const refreshes: unknown[] = [];
  const services = createReleaseServices({ informationMessages, upstreamClears, refreshes });

  await startFlowReleaseBranch(repository, {
    sourceBranch: 'main',
    name: '2.0.0',
    description: 'Prepare the 2.0.0 release train',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.deepEqual(repository.calls.createBranch, [{
    name: 'release/2.0.0',
    checkout: true,
    ref: 'main'
  }]);
  assert.deepEqual(upstreamClears, ['release/2.0.0']);
  assert.equal(refreshes.length, 1);
  assert.match(informationMessages[0] ?? '', /Release branch release\/2\.0\.0 was created/);
});

test('Flow Governance starts a local feature branch from main', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const informationMessages: string[] = [];
  const upstreamClears: string[] = [];
  const refreshes: unknown[] = [];
  const services = createReleaseServices({ informationMessages, upstreamClears, refreshes });

  await startFlowBranch(repository, {
    kind: 'feature',
    sourceBranch: 'main',
    name: 'checkout-redesign',
    description: 'Redesign the checkout experience',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.deepEqual(repository.calls.createBranch, [{
    name: 'feature/checkout-redesign',
    checkout: true,
    ref: 'main'
  }]);
  assert.deepEqual(upstreamClears, ['feature/checkout-redesign']);
  assert.equal(refreshes.length, 1);
  assert.match(informationMessages[0] ?? '', /Feature branch feature\/checkout-redesign was created/);
});

for (const kind of ['feature', 'bug'] as const) {
  test(`Flow Governance preserves ${kind} source synchronization guards on package`, async () => {
    for (const [ahead, behind] of [[0, 0], [2, 0], [0, 1], [2, 1]]) {
      const sourceBranch = 'package/payment-validation';
      const repository = createRepository({ root: '/workspace/repo',
        head: createHead(sourceBranch, ahead, behind, { remote: 'origin', name: sourceBranch }) });
      const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
      const ready = await prepareFlowBranchStart(repository, { kind, sourceBranch }, createReleaseServices({ confirmations }));

      assert.equal(ready, behind === 0 && (kind === 'bug' || ahead === 0));
      assert.deepEqual(repository.calls.fetch, [{ remote: 'origin', ref: `refs/heads/${sourceBranch}:refs/remotes/origin/${sourceBranch}` }]);
      assert.deepEqual(repository.calls.push, []);
      assert.deepEqual(repository.calls.createBranch, []);
      if (kind === 'feature' && ahead > 0 || behind > 0 && ahead === 0) {
        assert.equal(confirmations[0]?.confirmLabel, 'Synchronize and Continue');
      }
    }
  });

  test(`Flow Governance creates and checks out a ${kind} from the selected package`, async () => {
    const sourceBranch = 'package/payment-validation';
    const repository = createRepository({ root: '/workspace/repo' });
    const upstreamClears: string[] = [];
    const refreshes: unknown[] = [];
    const services = createReleaseServices({ upstreamClears, refreshes });
    const descriptions: unknown[] = [];

    const status = await startFlowBranch(repository, {
      kind, sourceBranch, name: '42-payment', description: 'Payment change', config: DEFAULT_FLOW_CONFIG
    }, services, { async setDescription(...args) { descriptions.push(args); } });

    assert.equal(status, 'success');
    assert.deepEqual(repository.calls.createBranch, [{ name: `${kind}/42-payment`, checkout: true, ref: sourceBranch }]);
    assert.deepEqual(upstreamClears, [`${kind}/42-payment`]);
    assert.deepEqual(descriptions, [['/workspace/repo', `${kind}/42-payment`, 'Payment change']]);
    assert.deepEqual(repository.calls.push, []);
    assert.equal(refreshes.length, 1);
  });
}

test('Flow Governance starts and checks out a local package branch from main', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const upstreamClears: string[] = [];
  const refreshes: unknown[] = [];
  const descriptions: unknown[] = [];
  const result = await startFlowBranch(repository, {
    kind: 'package', sourceBranch: 'main', name: 'payment-validation',
    description: 'Validate payments from main', config: DEFAULT_FLOW_CONFIG
  }, createReleaseServices({ upstreamClears, refreshes }), {
    async setDescription(...args) { descriptions.push(args); }
  });
  assert.equal(result, 'success');
  assert.deepEqual(repository.calls.createBranch, [{ name: 'package/payment-validation', checkout: true, ref: 'main' }]);
  assert.deepEqual(upstreamClears, ['package/payment-validation']);
  assert.deepEqual(descriptions, [['/workspace/repo', 'package/payment-validation', 'Validate payments from main']]);
  assert.deepEqual(repository.calls.push, []);
  assert.equal(refreshes.length, 1);
});

test('Flow Governance starts a local package branch from its feature', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const informationMessages: string[] = [];
  const upstreamClears: string[] = [];
  const refreshes: unknown[] = [];
  const services = createReleaseServices({ informationMessages, upstreamClears, refreshes });

  await startFlowBranch(repository, {
    kind: 'package',
    sourceBranch: 'feature/checkout-redesign',
    name: 'payment-validation',
    description: 'Consolidate payment tasks before feature promotion',
    config: DEFAULT_FLOW_CONFIG
  }, services, {
  });

  assert.deepEqual(repository.calls.createBranch, [{
    name: 'package/payment-validation',
    checkout: true,
    ref: 'feature/checkout-redesign'
  }]);
  assert.deepEqual(upstreamClears, ['package/payment-validation']);
  assert.equal(refreshes.length, 1);
  assert.match(informationMessages[0] ?? '', /Package branch package\/payment-validation was created/);
});

test('Flow Governance starts a local package branch from its release', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const services = createReleaseServices({});

  await startFlowBranch(repository, {
    kind: 'package',
    sourceBranch: 'release/2.0.0',
    name: 'release-validation',
    description: 'Validate the release package before promotion',
    config: DEFAULT_FLOW_CONFIG
  }, services, {
  });

  assert.deepEqual(repository.calls.createBranch, [{
    name: 'package/release-validation',
    checkout: true,
    ref: 'release/2.0.0'
  }]);
});

test('Flow Governance shows description persistence warnings modally and continues branch creation', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const warningRequests: Array<{ readonly message: string; readonly modal: boolean | undefined }> = [];
  const services = createReleaseServices({ warningRequests });

  await startFlowBranch(repository, {
    kind: 'feature',
    sourceBranch: 'main',
    name: 'checkout-redesign',
    description: 'Redesign the checkout experience',
    config: DEFAULT_FLOW_CONFIG
  }, services, {
    async setDescription() {
      throw new Error('description persistence failed');
    }
  });

  assert.equal(warningRequests.length, 1);
  assert.match(warningRequests[0].message, /description could not be saved/);
  assert.equal(warningRequests[0].modal, true);
  assert.deepEqual(repository.calls.createBranch, [{
    name: 'feature/checkout-redesign',
    checkout: true,
    ref: 'main'
  }]);
});

test('Flow Governance refuses any flow branch without a description before mutation', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const errors: string[] = [];
  const services = createReleaseServices({ errors });

  await startFlowReleaseBranch(repository, {
    sourceBranch: 'main',
    name: '2.0.0',
    description: '   ',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.deepEqual(repository.calls.createBranch, []);
  assert.match(errors[0] ?? '', /Description is required/);
});

test('Flow Governance offers to publish a newly created branch and sets upstream', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const getBranch = repository.getBranch.bind(repository);
  repository.getBranch = async (name) => repository.calls.push.length
    ? createHead(name, 0, 0, { remote: 'origin', name }) : getBranch(name);
  const confirmations: Array<{ readonly message: string; readonly confirmLabel: string }> = [];
  const informationMessages: string[] = [];
  const services = createReleaseServices({
    confirmations,
    confirmResult: true,
    remoteNames: ['origin'],
    informationMessages
  });

  await startFlowBranch(repository, {
    kind: 'feature',
    sourceBranch: 'main',
    name: 'checkout-redesign',
    description: 'Redesign the checkout experience',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.match(confirmations[0]?.message ?? '', /created and checked out.*Publish it to a remote now/);
  assert.equal(confirmations[0]?.confirmLabel, 'Publish Branch');
  assert.deepEqual(repository.calls.push, [{
    remoteName: 'origin',
    branchName: 'feature/checkout-redesign',
    setUpstream: true
  }]);
  assert.match(informationMessages[0] ?? '', /published to origin\/feature\/checkout-redesign/);
});

test('Flow Governance lets the user choose the publication remote', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const remotePicks: Array<{ readonly names: readonly string[]; readonly placeHolder: string }> = [];
  const services = createReleaseServices({
    confirmResult: true,
    remoteNames: ['origin', 'fork'],
    pickedRemoteName: 'fork',
    remotePicks
  });

  await startFlowReleaseBranch(repository, {
    sourceBranch: 'main',
    name: '2.0.0',
    description: 'Prepare the 2.0.0 release train',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.deepEqual(remotePicks, [{
    names: ['origin', 'fork'],
    placeHolder: 'Choose a remote for release/2.0.0'
  }]);
  assert.equal(repository.calls.push[0]?.remoteName, 'fork');
  assert.equal(repository.calls.push[0]?.setUpstream, true);
});

test('Flow Governance keeps a newly created branch local when publication is declined', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const services = createReleaseServices({ confirmResult: false, remoteNames: ['origin'] });

  await startFlowBranch(repository, {
    kind: 'task',
    sourceBranch: 'feature/checkout-redesign',
    name: '4312-adjust-timeout',
    description: 'Keep checkout requests bounded',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.equal(repository.calls.createBranch.length, 1);
  assert.deepEqual(repository.calls.push, []);
});

test('Flow Governance keeps a newly created branch local when no remote is configured', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const informationMessages: string[] = [];
  const services = createReleaseServices({
    confirmResult: true,
    remoteNames: [],
    informationMessages
  });

  await startFlowBranch(repository, {
    kind: 'feature',
    sourceBranch: 'main',
    name: 'checkout-redesign',
    description: 'Redesign the checkout experience',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.deepEqual(repository.calls.push, []);
  assert.match(informationMessages[0] ?? '', /created locally, but no Git remote is configured/);
});

test('Flow Governance preserves the local branch when publication fails', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  repository.push = async () => {
    throw new Error('remote unavailable');
  };
  const errors: string[] = [];
  const refreshes: unknown[] = [];
  const services = createReleaseServices({
    confirmResult: true,
    remoteNames: ['origin'],
    errors,
    refreshes
  });

  await startFlowBranch(repository, {
    kind: 'feature',
    sourceBranch: 'main',
    name: 'checkout-redesign',
    description: 'Redesign the checkout experience',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.equal(repository.calls.createBranch.length, 1);
  assert.equal(refreshes.length, 1);
  assert.match(errors[0] ?? '', /was created locally, but could not be published.*remote unavailable/);
});

test('Flow Governance starts a local task branch from its feature', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const informationMessages: string[] = [];
  const upstreamClears: string[] = [];
  const refreshes: unknown[] = [];
  const services = createReleaseServices({ informationMessages, upstreamClears, refreshes });

  await startFlowBranch(repository, {
    kind: 'task',
    sourceBranch: 'feature/checkout-redesign',
    name: '4312-adjust-timeout',
    description: 'Keep checkout requests bounded',
    config: DEFAULT_FLOW_CONFIG
  }, services, {
  });

  assert.deepEqual(repository.calls.createBranch, [{
    name: 'task/4312-adjust-timeout',
    checkout: true,
    ref: 'feature/checkout-redesign'
  }]);
  assert.deepEqual(upstreamClears, ['task/4312-adjust-timeout']);
  assert.equal(refreshes.length, 1);
  assert.match(informationMessages[0] ?? '', /Task branch task\/4312-adjust-timeout was created/);
});

test('Flow Governance starts a local task branch from its release', async () => {
  const repository = createRepository({ root: '/workspace/repo' });

  await startFlowBranch(repository, {
    kind: 'task',
    sourceBranch: 'release/2.0.0',
    name: '4312-validate-release',
    description: 'Validate the release before promotion',
    config: DEFAULT_FLOW_CONFIG
  }, createReleaseServices({}), {
  });

  assert.deepEqual(repository.calls.createBranch, [{
    name: 'task/4312-validate-release',
    checkout: true,
    ref: 'release/2.0.0'
  }]);
});

test('Flow Governance starts a local hotfix branch from main with a required description', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const informationMessages: string[] = [];
  const upstreamClears: string[] = [];
  const refreshes: unknown[] = [];
  const services = createReleaseServices({ informationMessages, upstreamClears, refreshes });

  await startFlowBranch(repository, {
    kind: 'hotfix',
    sourceBranch: 'main',
    name: 'INC-482-login-timeout',
    description: 'Restore login availability while the permanent fix is prepared',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.deepEqual(repository.calls.createBranch, [{
    name: 'hotfix/INC-482-login-timeout',
    checkout: true,
    ref: 'main'
  }]);
  assert.deepEqual(upstreamClears, ['hotfix/INC-482-login-timeout']);
  assert.equal(refreshes.length, 1);
  assert.match(informationMessages[0] ?? '', /Hotfix branch hotfix\/INC-482-login-timeout was created/);
});

test('Flow Governance refuses a hotfix without a description before mutation', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const errors: string[] = [];
  const services = createReleaseServices({ errors });

  await startFlowBranch(repository, {
    kind: 'hotfix',
    sourceBranch: 'main',
    name: 'INC-482-login-timeout',
    description: '   ',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.deepEqual(repository.calls.createBranch, []);
  assert.match(errors[0] ?? '', /Description is required/);
});

test('Flow Governance starts a local bug branch from release with a required description', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const informationMessages: string[] = [];
  const upstreamClears: string[] = [];
  const refreshes: unknown[] = [];
  const services = createReleaseServices({ informationMessages, upstreamClears, refreshes });

  await startFlowBranch(repository, {
    kind: 'bug',
    sourceBranch: 'release/2.0.0',
    name: 'BUG-731-payment-rounding',
    description: 'Correct rounding in the release payment summary',
    config: DEFAULT_FLOW_CONFIG
  }, services, {
  });

  assert.deepEqual(repository.calls.createBranch, [{
    name: 'bug/BUG-731-payment-rounding',
    checkout: true,
    ref: 'release/2.0.0'
  }]);
  assert.deepEqual(upstreamClears, ['bug/BUG-731-payment-rounding']);
  assert.equal(refreshes.length, 1);
  assert.match(informationMessages[0] ?? '', /Bug branch bug\/BUG-731-payment-rounding was created/);
});

test('Flow Governance refuses a bug without a description before mutation', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const errors: string[] = [];
  const services = createReleaseServices({ errors });

  await startFlowBranch(repository, {
    kind: 'bug',
    sourceBranch: 'feature/payment-summary',
    name: 'BUG-731-payment-rounding',
    description: '   ',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.deepEqual(repository.calls.createBranch, []);
  assert.match(errors[0] ?? '', /Description is required/);
});

test('Flow Governance refuses an existing release branch before mutation', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    refs: [
      createBranch({ type: RefType.Head, name: 'release/2.0.0' })
    ]
  });
  const errors: string[] = [];
  const services = createReleaseServices({ errors });

  await startFlowReleaseBranch(repository, {
    sourceBranch: 'main',
    name: '2.0.0',
    description: 'Prepare the 2.0.0 release train',
    config: DEFAULT_FLOW_CONFIG
  }, services);

  assert.deepEqual(repository.calls.createBranch, []);
  assert.match(errors[0] ?? '', /already exists/);
});

test('Flow Governance blocks case-only local branch collisions before mutation', async () => {
  const repository = createRepository({
    root: '/workspace/repo',
    refs: [
      createBranch({ type: RefType.Head, name: 'Latam/Feature/payment' })
    ]
  });
  const errors: string[] = [];

  await startFlowBranch(repository, {
    kind: 'feature',
    sourceBranch: 'main',
    name: 'payment',
    description: 'Canonical feature name',
    config: {
      ...DEFAULT_FLOW_CONFIG,
      patterns: {
        ...DEFAULT_FLOW_CONFIG.patterns,
        feature: '^Latam/[fF]eature/.+$'
      }
    }
  }, createReleaseServices({ errors }));

  assert.deepEqual(repository.calls.createBranch, []);
  assert.match(errors[0] ?? '', /Latam\/feature\/payment.*Latam\/Feature\/payment.*letter case/);
});

for (const failure of ['none', 'create', 'upstream', 'publish', 'description'] as const) {
  test(`Flow branch result distinguishes ${failure} failure for safe form retries`, async () => {
    const repository = createRepository({ root: '/workspace/repo' });
    const services = createReleaseServices({ confirmResult: failure === 'publish', remoteNames: ['origin'] });
    if (failure === 'publish') repository.push = async () => { throw new Error('Push failed'); };
    if (failure === 'create') repository.createBranch = async () => { throw new Error('Creation failed'); };
    if (failure === 'upstream') services.referenceManager.unsetBranchUpstream = async () => { throw new Error('Upstream failed'); };
    const result = await startFlowBranch(repository, {
      kind: 'release', sourceBranch: 'main', name: '2.0.0', description: 'Keep this description', config: DEFAULT_FLOW_CONFIG
    }, services, { async setDescription() { if (failure === 'description') throw new Error('Description failed'); } });
    assert.equal(result, failure === 'none' ? 'success' : failure === 'create' ? 'retry' : 'partial');
  });
}

function createReleaseServices(options: {
  readonly errors?: string[];
  readonly informationMessages?: string[];
  readonly upstreamClears?: string[];
  readonly refreshes?: unknown[];
  readonly confirmations?: Array<{ readonly message: string; readonly confirmLabel: string }>;
  readonly warnings?: string[];
  readonly warningRequests?: Array<{
    readonly message: string;
    readonly modal: boolean | undefined;
  }>;
  readonly confirmResult?: boolean;
  readonly remoteNames?: readonly string[];
  readonly pickedRemoteName?: string;
  readonly remotePicks?: Array<{ readonly names: readonly string[]; readonly placeHolder: string }>;
  readonly progressEvents?: string[];
} = {}): RefActionServices {
  return {
    loadComparisonChanges: (repository, left, right) => repository.diffBetween(left, right),
    ui: {
      async pickChange() { return undefined; },
      async pickRemoteName(names, placeHolder) {
        options.remotePicks?.push({ names: [...names], placeHolder });
        return options.pickedRemoteName;
      },
      async promptBranchName() { return undefined; },
      async promptTagName() { return undefined; },
      async promptRemoteBranchCheckout() { return undefined; },
      async confirm(confirmation) {
        options.confirmations?.push(confirmation);
        return options.confirmResult ?? false;
      },
      showInformationMessage(message) { options.informationMessages?.push(message); },
      showWarningMessage(message, messageOptions) {
        options.warnings?.push(message);
        options.warningRequests?.push({ message, modal: messageOptions?.modal });
      },
      async showErrorMessage(message) { options.errors?.push(message); },
      async showSourceControl() {}
    },
    diffPresenter: {
      async openBetweenRefs() {},
      async openWithWorktree() {}
    },
    compareResultsPresenter: {
      async showBetweenRefs() {},
      async showWithWorktree() {}
    },
    refreshController: {
      prepare() {
        return { cancel() {} };
      },
      refresh(request) {
        options.refreshes?.push(request);
      }
    },
    referenceManager: {
      async createTag() {},
      async resetBranch() {},
      async resetCurrentBranch() {},
      async getRemoteNames() { return options.remoteNames ?? []; },
      async pushCurrentBranch() { return true; },
      async pushTag() {},
      async deleteRemoteTag() {},
      async deleteRemoteBranch() {},
      async unsetBranchUpstream(_repository, branchName) {
        options.upstreamClears?.push(branchName);
      },
      async abortMerge() {},
      async stashSave() {},
      async stashApply() {},
      async stashPop() {},
      async stashDrop() {}
    },
    ancestryInspector: {
      async isRefAncestorOfHead() { return false; }
    },
    progress: options.progressEvents ? {
      async run<T>(label: string, mode: 'blocking' | 'subtle', operation: () => Promise<T>): Promise<T> {
        options.progressEvents?.push(`start:${mode}:${label}`);
        try {
          return await operation();
        } finally {
          options.progressEvents?.push('stop');
        }
      }
    } : undefined,
    formatPath(fsPath) {
      return fsPath;
    }
  };
}

for (const outcome of ['cancel-fork', 'fork', 'unknown'] as const) {
  test(`Flow creation completes with truthful publication feedback after ${outcome}`, async () => {
    const repository = createRepository({ root: '/workspace/repo' });
    const getBranch = repository.getBranch.bind(repository);
    repository.getBranch = async (name) => {
      if (!repository.calls.push.length) return getBranch(name);
      if (outcome === 'unknown') throw new Error('Could not read branch');
      return outcome === 'fork' ? createHead(name, 0, 0, { remote: 'fork', name }) : createHead(name);
    };
    const informationMessages: string[] = [];
    const status = await startFlowBranch(repository, {
      kind: 'release', sourceBranch: 'main', name: '2.0', description: 'Release', config: DEFAULT_FLOW_CONFIG
    }, createReleaseServices({ confirmResult: true, remoteNames: ['origin'], informationMessages }), {
      async setDescription() {}
    });
    assert.equal(status, 'success', 'local creation is complete even if optional publication was cancelled');
    assert.equal(repository.calls.createBranch.length, 1);
    assert.equal(repository.calls.push.length, 1);
    assert.deepEqual(repository.calls.deleteBranch, []);
    assert.match(informationMessages[0], outcome === 'fork' ? /published to fork\/release\/2.0/ : /created locally.*publication was not confirmed/);
    assert.doesNotMatch(informationMessages[0], /published to origin/);
  });
}

test('loadFlowRemoteBranchCommit checks remote branches via vscode.git fetch and local FETCH_HEAD', async () => {
  const repository = createRepository({ root: '/workspace/repo' });
  const gitCalls: readonly string[][] = [];
  const execGit = async (_path: string, args: readonly string[]) => {
    (gitCalls as string[][]).push([...args]);
    return { stdout: 'a'.repeat(40) + '\n', stderr: '' };
  };

  const found = await loadFlowRemoteBranchCommit(repository, 'origin', 'feature/demo', execGit);
  assert.deepEqual(found, { status: 'found', commit: 'a'.repeat(40) });
  assert.deepEqual(repository.calls.fetch, [{ remote: 'origin', ref: 'refs/heads/feature/demo' }]);
  assert.deepEqual(gitCalls, [['rev-parse', '--verify', 'FETCH_HEAD']]);

  repository.fetch = async () => {
    throw new Error("fatal: couldn't find remote ref refs/heads/missing");
  };
  assert.deepEqual(await loadFlowRemoteBranchCommit(repository, 'origin', 'missing', execGit), { status: 'missing' });

  repository.fetch = async () => {
    throw new Error('Could not read from remote repository');
  };
  const unknown = await loadFlowRemoteBranchCommit(repository, 'origin', 'broken', execGit);
  assert.equal(unknown.status, 'unknown');
  assert.match(unknown.detail, /Could not read from remote repository/);
});
