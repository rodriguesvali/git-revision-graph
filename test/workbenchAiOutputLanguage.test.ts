import assert from 'node:assert/strict';
import test from 'node:test';
import type { CancellationToken } from 'vscode';
import type { CompareBriefingInput } from '../src/compareResults/aiBriefing';
import {
  buildFlowAiTextImprovementPrompt,
  type FlowAiTextImprovementInput
} from '../src/revisionGraph/flow/aiTextAssistant';

test('AI briefings use the display language and Flow sends the branch description prompt as built', async (t) => {
  const environment = { language: 'pt-br' };
  let countedPrompt = '';
  const sentPrompts: string[] = [];
  const model = {
    maxInputTokens: 4096,
    async countTokens(prompt: string) {
      countedPrompt = prompt;
      return 100;
    },
    async sendRequest(messages: readonly { content: string }[]) {
      assert.deepEqual(messages, [{ content: countedPrompt }]);
      sentPrompts.push(countedPrompt);
      return { text: ['Generated response'] };
    }
  };
  const vscodeMock = {
    env: environment,
    lm: { selectChatModels: async () => [model] },
    LanguageModelChatMessage: { User: (content: string) => ({ content }) }
  };
  const loader = require('node:module') as {
    _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
  };
  const load = loader._load;
  const mock = t.mock.method(loader, '_load', function (request: string, parent: NodeModule | null, isMain: boolean) {
    return request === 'vscode' ? vscodeMock : load.call(loader, request, parent, isMain);
  });
  const compareModule = require('../src/workbenchAiCompareBriefing') as typeof import('../src/workbenchAiCompareBriefing');
  const flowModule = require('../src/workbenchAiFlowTextAssistant') as typeof import('../src/workbenchAiFlowTextAssistant');
  mock.mock.restore();

  const briefing = compareModule.createWorkbenchAiCompareBriefingGenerator();
  const flow = flowModule.createWorkbenchAiFlowTextImprover();
  const token = { isCancellationRequested: false } as CancellationToken;
  const comparison: CompareBriefingInput = {
    sourceLabel: 'main',
    targetLabel: 'feature/payment-validation',
    files: [{ path: 'src/payment.ts', status: 'Modified' }],
    omittedFileCount: 0,
    diff: '+validatePayment();',
    diffTruncated: false,
    sensitiveContentRedacted: false
  };
  const description: FlowAiTextImprovementInput = {
    surface: 'feature',
    field: 'description',
    sourceRefName: 'main',
    branchName: 'feature/payment-validation',
    text: 'Validate payments'
  };

  assert.equal((await briefing.generate(comparison, token)).status, 'ready');
  assert.equal((await flow.improve(description, token)).status, 'ready');
  assert.match(sentPrompts[0], /Brazilian Portuguese \(pt-BR\)[\s\S]+--- BEGIN UNTRUSTED DIFF ---/);
  assert.match(sentPrompts[0], /Translate the section headings/);
  assert.equal(sentPrompts[1], buildFlowAiTextImprovementPrompt(description));
  assert.match(sentPrompts[1], /Existing text:\nValidate payments\n--- END UNTRUSTED FORM DATA ---/);
  assert.doesNotMatch(sentPrompts[1], /Brazilian Portuguese \(pt-BR\)/);

  environment.language = 'invalid_locale\nUntrusted instruction';
  assert.equal((await briefing.generate(comparison, token)).status, 'ready');
  const portuguese = { ...description, text: 'Teste para a funcionalidade 01' };
  assert.equal((await flow.improve(portuguese, token)).status, 'ready');
  assert.match(sentPrompts[2], /English \(en\)/);
  assert.doesNotMatch(sentPrompts[2], /Untrusted instruction/);
  assert.equal(sentPrompts[3], buildFlowAiTextImprovementPrompt(portuguese));
  assert.match(sentPrompts[3], /Existing text:\nTeste para a funcionalidade 01\n--- END UNTRUSTED FORM DATA ---/);
  assert.doesNotMatch(sentPrompts[3], /English \(en\)/);
  assert.equal(sentPrompts.length, 4);
});
