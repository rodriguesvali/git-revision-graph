import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';

import { createSharedGitFixture } from './gitFixture';
import { execGit } from '../src/gitExec';
import { DefaultRevisionGraphBackend } from '../src/revisionGraph/backend';
import { DefaultRevisionGraphDocumentBackend } from '../src/revisionGraph/backendServices/document';
import {
  buildRevisionGraphGitLogArgs,
  parseRevisionGraphLog
} from '../src/revisionGraph/source/graphGit';
import { createDefaultRevisionGraphProjectionOptions } from '../src/revisionGraphTypes';
import { createRepository } from './fakes';

const execFile = promisify(execFileCallback);

test('shared Git fixture covers unusual paths, content, rename, and parser controls', async () => {
  const fixture = await createSharedGitFixture();
  try {
    const names = (await execFile(
      'git',
      ['-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', fixture.initialCommit],
      { cwd: fixture.repositoryPath }
    )).stdout;
    assert.match(names, /space name\.txt/);
    assert.match(names, /unicodé-文件\.txt/);
    assert.match(names, /-option-like\.txt/);
    assert.match(names, /binary\.bin/);
    assert.match(names, /empty\.txt/);

    const rename = (await execFile(
      'git',
      ['diff', '--name-status', '-M', fixture.initialCommit, fixture.renameCommit],
      { cwd: fixture.repositoryPath }
    )).stdout;
    assert.match(rename, /R100\s+nested\/old name\.txt\s+nested\/new name\.txt/);
    assert.deepEqual(
      [...await fs.readFile(`${fixture.repositoryPath}/binary.bin`)],
      [0, 255, 1, 254]
    );

    const output = await execGit(
      fixture.repositoryPath,
      buildRevisionGraphGitLogArgs(10, createDefaultRevisionGraphProjectionOptions()),
      { timeoutMs: 15_000, maxOutputBytes: 1024 * 1024 }
    );
    const commits = parseRevisionGraphLog(output);
    assert.ok(commits.some((commit) => commit.subject.includes('\u001e record \u001f field')));
  } finally {
    await fixture.dispose();
  }
});

test('history queries exclude agent checkpoint refs and retain commits reachable from user refs', async (t) => {
  const fixture = await createSharedGitFixture();
  try {
    const cwd = fixture.repositoryPath;
    const git = async (...args: string[]) => (await execFile('git', args, { cwd })).stdout.trim();
    const tree = await git('rev-parse', 'HEAD^{tree}');
    const headTime = Number(await git('show', '-s', '--format=%ct', 'HEAD'));
    const makeCommit = async (subject: string, offset: number, parents: string[] = []) => {
      const date = new Date((headTime + offset) * 1000).toISOString();
      const { stdout } = await execFile('git', ['commit-tree', tree, ...parents, '-m', subject], {
        cwd,
        env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }
      });
      return stdout.trim();
    };
    const checkpointRefs = [
      'refs/agents/agent/checkpoints/turn/0',
      'refs/sessions/legacy/checkpoints/turn/0',
      'refs/cline/checkpoints/session/1',
      'refs/codex/turn-diffs/checkpoints/session/0'
    ];
    const checkpoints: string[] = [];
    for (const [index, ref] of checkpointRefs.entries()) {
      const hash = await makeCommit(ref, index === 0 ? 30 : -30);
      await git('update-ref', ref, hash);
      checkpoints.push(hash);
    }
    const shared = await makeCommit('A published branch tip', 10, ['-p', fixture.renameCommit]);
    const custom = await makeCommit('A user-managed ref', -40);
    await git('update-ref', 'refs/agents/agent/checkpoints/turn/1', shared);
    await git('update-ref', 'refs/heads/codex/review', shared);
    await git('update-ref', 'refs/sessions/user/pinned', custom);

    const backend = new DefaultRevisionGraphBackend();
    const repository = createRepository({ root: cwd });

    await t.test('the graph excludes checkpoint roots before applying its commit limit', async () => {
      const options = createDefaultRevisionGraphProjectionOptions();
      const policy = { initialLimit: 1, steppedLimits: [], minVisibleNodes: 1, graphCommandTimeoutMs: 15_000 };
      const { graph: limited } = await backend.loadGraphSnapshot(repository, options, policy);
      assert.equal(limited.orderedCommits[0]?.hash, shared);

      const { graph } = await backend.loadGraphSnapshot(repository, { ...options, showTags: false }, {
        ...policy, initialLimit: 30
      });
      assert.ok(graph.commitsByHash.has(shared));
      assert.ok(graph.commitsByHash.has(custom));
      for (const hash of checkpoints) assert.ok(!graph.commitsByHash.has(hash), hash);
    });

    await t.test('Show All Branches captures and pages the filtered history', async () => {
      const source = { kind: 'target' as const, revision: shared, label: 'codex/review' };
      const first = await backend.loadRevisionLog(repository, source, 1, 0, true, undefined, undefined, 'capture');
      assert.deepEqual(first.entries.map((entry) => entry.hash), [shared]);
      assert.equal(first.snapshot?.anchorOffset, 0);
      assert.ok(first.snapshot?.refSnapshot);
      const tips = first.snapshot.refSnapshot.split('\n');
      const next = await backend.loadRevisionLog(repository, source, 30, 1, true, undefined, undefined, first.snapshot);
      const hashes = next.entries.map((entry) => entry.hash);
      assert.ok(hashes.includes(fixture.renameCommit));
      assert.ok(hashes.includes(custom));
      for (const hash of checkpoints) {
        assert.ok(!tips.includes(hash), hash);
        assert.ok(!hashes.includes(hash), hash);
      }
    });
  } finally {
    await fixture.dispose();
  }
});

test('worktree unified diff aggregates unusual untracked paths without changing the real index', async () => {
  const fixture = await createSharedGitFixture();
  try {
    const untrackedPaths = [
      '-untracked-option.txt',
      'untracked space.txt',
      'unicodé-untracked.txt',
      'untracked-binary.bin'
    ];
    await Promise.all([
      fs.writeFile(path.join(fixture.repositoryPath, untrackedPaths[0]), 'option-like\n'),
      fs.writeFile(path.join(fixture.repositoryPath, untrackedPaths[1]), 'space\n'),
      fs.writeFile(path.join(fixture.repositoryPath, untrackedPaths[2]), 'unicode\n'),
      fs.writeFile(
        path.join(fixture.repositoryPath, untrackedPaths[3]),
        Buffer.from([0, 255, 1, 254])
      )
    ]);
    const cachedBefore = (await execFile(
      'git',
      ['diff', '--cached', '--name-only'],
      { cwd: fixture.repositoryPath }
    )).stdout;
    const backend = new DefaultRevisionGraphDocumentBackend();
    const repository = createRepository({ root: fixture.repositoryPath });

    const diff = await backend.loadUnifiedDiffWithWorktree(
      repository,
      fixture.renameCommit,
      untrackedPaths
    );
    const cachedAfter = (await execFile(
      'git',
      ['diff', '--cached', '--name-only'],
      { cwd: fixture.repositoryPath }
    )).stdout;

    assert.match(diff, /diff --git a\/-untracked-option\.txt b\/-untracked-option\.txt/);
    assert.match(diff, /diff --git a\/untracked space\.txt b\/untracked space\.txt/);
    assert.match(diff, /\+unicode/);
    assert.match(diff, /Binary files \/dev\/null and b\/untracked-binary\.bin differ/);
    assert.equal(cachedBefore, '');
    assert.equal(cachedAfter, '');
  } finally {
    await fixture.dispose();
  }
});

test('revision tree lists the snapshot, including unchanged files and the historical rename path', async () => {
  const { loadRevisionTreeFiles } = await import('../src/revisionGraph/source/revisionTreeFiles');
  const fixture = await createSharedGitFixture();
  try {
    const before = (await execFile('git', ['status', '--porcelain=v1'], { cwd: fixture.repositoryPath })).stdout;
    const controller = new AbortController();
    const files = await loadRevisionTreeFiles(fixture.repositoryPath, fixture.initialCommit, controller.signal);
    assert.ok(files.includes('nested/old name.txt'));
    assert.equal(files.includes('nested/new name.txt'), false);
    for (const file of ['space name.txt', 'unicodé-文件.txt', 'empty.txt', 'binary.bin', '-option-like.txt']) assert.ok(files.includes(file));
    const after = await loadRevisionTreeFiles(fixture.repositoryPath, fixture.renameCommit, controller.signal);
    assert.ok(after.includes('nested/new name.txt'));
    assert.equal(after.includes('nested/old name.txt'), false);
    assert.equal((await execFile('git', ['rev-parse', 'HEAD'], { cwd: fixture.repositoryPath })).stdout.trim(), fixture.renameCommit);
    assert.equal((await execFile('git', ['status', '--porcelain=v1'], { cwd: fixture.repositoryPath })).stdout, before);
  } finally { await fixture.dispose(); }
});
